// Single source of truth for the B2B account types: prices and Stripe links.
export type AccountType = "brand" | "hair_seller";

// One brand plan: $99/month.
export const BRAND_PLAN = {
  label: "Brand account",
  price: "$99/month",
  cents: 9900,
  dbTier: "early_stage" as const,
  // Stripe Payment Link — append prefilled_email and client_reference_id as
  // query params (Payment Links accept both natively).
  stripeUrl: "https://buy.stripe.com/8x27sM6ux18H7YA6Qc3ks0g",
};

// Legacy aliases kept so callers that imported STARTER_PLAN don't break.
export const STARTER_PLAN = BRAND_PLAN;

// Hair sellers use the same $99/month plan and Stripe link as brands.
export const HAIR_SELLER_PLAN = {
  label: "Business account",
  price: "$99/month",
  stripeUrl: BRAND_PLAN.stripeUrl,
};

export type PaymentOption = { label: string; price: string; url: string };

// Payment Link for a hair seller approval email, with prefilled email.
export function paymentOptionsFor(type: "hair_seller", email: string): PaymentOption[] {
  try {
    const url = new URL(HAIR_SELLER_PLAN.stripeUrl);
    url.searchParams.set("prefilled_email", email);
    return [{ label: HAIR_SELLER_PLAN.label, price: HAIR_SELLER_PLAN.price, url: url.toString() }];
  } catch {
    return [];
  }
}

// paymentLink kept for any callers that still reference it via env var.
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

// The brand's Payment Link, with prefilled email and client_reference_id.
export function brandPaymentUrl(email: string, brandAccountId: string): string | null {
  try {
    const url = new URL(BRAND_PLAN.stripeUrl);
    url.searchParams.set("prefilled_email", email);
    url.searchParams.set("client_reference_id", brandAccountId);
    return url.toString();
  } catch {
    return null;
  }
}
