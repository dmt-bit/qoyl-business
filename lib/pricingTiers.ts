export type PricingTier = {
  name: string;
  price: string;
  priceNote: string;
  audience: string;
  includes: string[];
  bestFor: string;
  cta: string;
  ctaHref: string;
  highlight?: boolean;
};

// One brand plan: $99/month. Everything included.
export const PRICING_TIERS: PricingTier[] = [
  {
    name: "Brand account",
    price: "$99",
    priceNote: "cancel any time",
    audience: "For any brand selling hair products",
    includes: [
      "Full product score matrix across 6 hair profiles",
      "Segment breakdown by curl type and porosity",
      "Ingredient flag analysis",
      "Reformulation signals",
      "Geographic demand data",
      "Style match placement tracking",
      "Unlimited products",
    ],
    bestFor: "Brands that want to know how their formulas perform across real hair types",
    cta: "Apply for brand access →",
    ctaHref: "/apply",
  },
];
