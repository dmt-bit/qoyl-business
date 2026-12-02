import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { sendEmail } from "@/lib/email";
import { hairSellerWelcomeEmail } from "@/lib/emailTemplates";
import { firstNameOf, generateSignInLink, siteUrl } from "@/lib/brandSignup";

// Hair seller subscription webhook (Payment Links from /join → Stripe).
// On successful checkout:
//   1. Create auth user (email confirmed, no password — magic link only)
//   2. Upsert fake_hair_brand_accounts with status 'active'
//   3. Send welcome email with dashboard magic link
//
// Products are uploaded after login; each new product lands with
// product_status='pending_review' and surfaces in matches only after
// admin approval (see /api/business/hair-seller/catalog).
//
// Verify signature with STRIPE_HAIR_SELLER_WEBHOOK_SECRET.
// Return 500 on anything that leaves the account unpaid so Stripe retries;
// once active, failures (email, analytics) are logged but return 200.

export const dynamic = "force-dynamic";

async function createOrFindAuthUser(email: string, companyName: string): Promise<string | null> {
  const admin = getSupabaseAdmin();
  // Try to create; if the email already has an auth user, that's fine.
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { brand_name: companyName, account_type: "hair_seller" },
  });
  if (data?.user) return data.user.id;
  if (error && /already|registered|exists/i.test(error.message)) {
    // Look up the existing user.
    const { data: list } = await admin.auth.admin.listUsers();
    const existing = list?.users?.find((u) => u.email === email);
    return existing?.id ?? null;
  }
  console.error("[hair-seller-stripe] createUser failed:", error?.message);
  return null;
}

async function sendWelcomeEmail(account: {
  email: string;
  contact_name: string;
  company_name: string;
}) {
  const loginUrl = `${siteUrl()}/login`;
  let magicLinkUrl = loginUrl;
  try {
    magicLinkUrl = await generateSignInLink(account.email, "/fake-hair-brand/dashboard");
  } catch (err) {
    console.error("[hair-seller-stripe] magic link failed:", err instanceof Error ? err.message : err);
  }

  try {
    const mail = hairSellerWelcomeEmail({
      firstName: firstNameOf(account.contact_name),
      companyName: account.company_name,
      magicLinkUrl,
      loginUrl,
    });
    const result = await sendEmail({ to: account.email, ...mail });
    if (!result.sent) console.error("[hair-seller-stripe] welcome email failed:", result.error);
  } catch (err) {
    console.error("[hair-seller-stripe] welcome email error:", err);
  }
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_HAIR_SELLER_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook secret not configured." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  }

  const rawBody = await request.text();
  let event: Stripe.Event;
  try {
    event = Stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch (err) {
    console.error("[hair-seller-stripe] signature verification failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  console.log("[hair-seller-stripe] webhook received:", event.type);

  try {
    return await handleEvent(event);
  } catch (err) {
    console.error("[hair-seller-stripe] handler error:", err);
    return NextResponse.json({ error: "Webhook handler error." }, { status: 500 });
  }
}

async function handleEvent(event: Stripe.Event): Promise<NextResponse> {
  const admin = getSupabaseAdmin();

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const email = session.customer_details?.email?.toLowerCase();
      const name = session.customer_details?.name ?? "";

      if (!email) {
        console.error("[hair-seller-stripe] checkout without customer email:", session.id);
        return NextResponse.json({ received: true, skipped: "no_email" });
      }

      // Check if an account already exists (e.g. double-fire).
      const { data: existing } = await admin
        .from("fake_hair_brand_accounts")
        .select("id, status, company_name, contact_name")
        .eq("email", email)
        .maybeSingle();

      if (existing?.status === "active") {
        console.log("[hair-seller-stripe] account already active, skipping:", email);
        return NextResponse.json({ received: true, skipped: "already_active" });
      }

      // Derive company and contact names from Stripe customer name or email.
      const fallback = name || email.split("@")[0];
      const companyName = existing?.company_name ?? fallback;
      const contactName = existing?.contact_name ?? fallback;

      // 1. Create auth user (idempotent).
      const userId = await createOrFindAuthUser(email, companyName);

      // 2. Upsert the account row.
      const accountFields = {
        email,
        company_name: companyName,
        contact_name: contactName,
        status: "active" as const,
        stripe_customer_id:
          typeof session.customer === "string" ? session.customer : session.customer?.id ?? null,
        stripe_subscription_id:
          typeof session.subscription === "string"
            ? session.subscription
            : (session.subscription as Stripe.Subscription | null)?.id ?? null,
        approved_at: new Date().toISOString(),
        ...(userId ? { user_id: userId } : {}),
      };

      let accountId: string;
      if (existing) {
        const { error } = await admin
          .from("fake_hair_brand_accounts")
          .update(accountFields)
          .eq("id", existing.id);
        if (error) {
          console.error("[hair-seller-stripe] account update failed:", error.message);
          return NextResponse.json({ error: "Account update failed." }, { status: 500 });
        }
        accountId = existing.id;
      } else {
        const { data: inserted, error } = await admin
          .from("fake_hair_brand_accounts")
          .insert(accountFields)
          .select("id")
          .single();
        if (error || !inserted) {
          console.error("[hair-seller-stripe] account insert failed:", error?.message);
          return NextResponse.json({ error: "Account creation failed." }, { status: 500 });
        }
        accountId = inserted.id;
      }

      console.log("[hair-seller-stripe] account active:", accountId, email);

      // 3. Welcome email — non-fatal.
      await sendWelcomeEmail({ email, contact_name: contactName, company_name: companyName });

      // 4. Best-effort analytics.
      await admin.from("ml_events").insert({
        event_type: "hair_seller_subscription_activated",
        user_id: null,
        metadata: {
          hair_seller_account_id: accountId,
          stripe_session_id: session.id,
          amount_cents: session.amount_total,
        },
      }).then(({ error }) => {
        if (error) console.error("[hair-seller-stripe] ml_event failed:", error.message);
      });

      return NextResponse.json({ received: true });
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const { data: account, error } = await admin
        .from("fake_hair_brand_accounts")
        .update({ status: "suspended" })
        .eq("stripe_subscription_id", sub.id)
        .select("id, email, contact_name, company_name")
        .maybeSingle();

      if (error) {
        console.error("[hair-seller-stripe] cancellation update failed:", error.message);
        return NextResponse.json({ error: "Cancellation update failed." }, { status: 500 });
      }
      if (account) {
        const mail = {
          subject: "your qoyl subscription has ended",
          text: `Hi ${account.contact_name},

Your qoyl business subscription for ${account.company_name} has ended, so dashboard access is paused.

Your catalog data is kept. If you want to come back, reply to this email and we'll set you up again.

D
Founder, Qoyl`,
        };
        const result = await sendEmail({ to: account.email, ...mail });
        if (!result.sent) console.error("[hair-seller-stripe] cancellation email failed:", result.error);
      }
      return NextResponse.json({ received: true });
    }

    default:
      return NextResponse.json({ received: true });
  }
}
