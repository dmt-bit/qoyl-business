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

// Two founding tiers. Rates are locked for life for early brands.
export const PRICING_TIERS: PricingTier[] = [
  {
    name: "Starter",
    price: "$99",
    priceNote: "founding rate · locked for life",
    audience: "Up to 5 products",
    includes: [
      "Full product score matrix across 6 hair profiles",
      "Segment breakdown by curl type and porosity",
      "Ingredient flag analysis",
      "Reformulation signals",
      "Geographic demand data",
      "Style match placement tracking",
    ],
    bestFor: "Brands testing 1–5 formulas and want ingredient-level insight",
    cta: "Apply for brand access →",
    ctaHref: "/apply",
  },
  {
    name: "Growth",
    price: "$149",
    priceNote: "founding rate · locked for life",
    audience: "Up to 20 products · fulfillment included",
    includes: [
      "Everything in Starter",
      "Up to 20 products scored",
      "Fulfillment included",
      "Priority scoring queue",
      "Early access to new data features",
    ],
    bestFor: "Brands scaling their line and wanting fulfillment handled",
    cta: "Contact us for Growth access →",
    ctaHref: "mailto:hey@qoyl.live?subject=Growth%20plan",
    highlight: true,
  },
];
