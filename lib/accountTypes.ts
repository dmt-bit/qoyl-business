// Single source of truth for the B2B account types: prices (keep in sync with
// public/marketing/*.html), and the Stripe Payment Link env var each plan's
// emails point at.
export type AccountType = "brand" | "hair_seller";

// Starter: founding rate, 5 products.
export const STARTER_PLAN = {
  label: "Starter",
  price: "$99/month",
  cents: 9900,
  dbTier: "early_stage" as const,
  envVar: "STRIPE_LINK_BRAND_STARTER",
  // Fall back to old key while the new link is being set up in Vercel.
  legacyEnvVar: "STRIPE_LINK_BRAND_EARLY_STAGE",
};

// Growth: founding rate, 20 products + fulfillment included. Apply flow
// will add a Growth path once an upgrade UX is designed; for now only
// STARTER is used in the apply form.
export const GROWTH_PLAN = {
  label: "Growth",
  price: "$149/month",
  cents: 14900,
  dbTier: "growth" as const,
  envVar: "STRIPE_LINK_BRAND_GROWTH",
};

// Legacy alias used in alert emails and anywhere else still referencing BRAND_PLAN.
export const BRAND_PLAN = STARTER_PLAN;

export const HAIR_SELLER_PLAN = { label: "Hair seller listing", price: "$50/month", envVar: "STRIPE_LINK_HAIR_SELLER" };

// Stripe Payment Links accept ?prefilled_email= so the applicant doesn't
// retype it. Returns null when the env var isn't configured.
// client_reference_id ties the payment to a brand_accounts row for the Stripe
// webhook (app/api/webhooks/brand-stripe); Payment Links accept it as a URL param.
export function paymentLink(envVar: string, email: string, clientReferenceId?: string | null): string | null {
  const base = process.env[envVar];
  if (!base) return null;
  try {
    const url = new URL(base);
    url.searchParams.set("prefilled_email", email);
    if (clientReferenceId) url.searchParams.set("client_reference_id", clientReferenceId);
    return url.toString();
  } catch {
    return null;
  }
}

export type PaymentOption = { label: string; price: string; url: string };

// Payment Link for a hair seller approval email. Empty when the env var isn't set.
export function paymentOptionsFor(type: "hair_seller", email: string): PaymentOption[] {
  const url = paymentLink(HAIR_SELLER_PLAN.envVar, email);
  return url ? [{ label: HAIR_SELLER_PLAN.label, price: HAIR_SELLER_PLAN.price, url }] : [];
}

// The brand's Starter Payment Link, with client_reference_id = brand_accounts.id.
// Falls back to the legacy env var while the new link is being configured.
export function brandPaymentUrl(email: string, brandAccountId: string): string | null {
  return (
    paymentLink(STARTER_PLAN.envVar, email, brandAccountId) ??
    paymentLink(STARTER_PLAN.legacyEnvVar, email, brandAccountId)
  );
}
