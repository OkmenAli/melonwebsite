import { z } from "zod";
import type { Category, Product, Storefront } from "./model";

export const browseSchema = z
  .object({
    country: z.enum(["CA", "US"]).default("CA"),
    q: z.string().trim().max(120).default(""),
    category: z.string().max(100).default(""),
    subcategory: z.string().max(100).default(""),
    claim: z
      .enum([
        "",
        "Halal",
        "Kosher",
        "Organic",
        "Non-GMO",
        "Gluten-free",
        "Vegan",
        "Vegetarian",
      ])
      .default(""),
    min: z.coerce.number().min(0).max(1000000).default(0),
    max: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.coerce.number().min(0).max(1000000).default(1000000),
    ),
    available: z.enum(["", "in_stock", "out_of_stock"]).default(""),
    producer: z.enum(["", "farm", "small_business"]).default(""),
    sort: z
      .enum(["relevance", "newest", "price_asc", "price_desc"])
      .default("relevance"),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    brand: z.string().max(201).default(""),
  })
  .refine(
    (v) => v.min <= v.max,
    "Minimum price must not exceed maximum price.",
  );
export type BrowseQuery = z.infer<typeof browseSchema>;
export const sectionNames = [
  "hero",
  "categories",
  "featured",
  "businesses",
  "recent",
  "producers",
] as const;
export const contentSchema = z
  .object({
    country: z.enum(["CA", "US"]),
    enabled: z.boolean(),
    title: z.string().trim().min(1).max(90),
    description: z.string().trim().min(1).max(260),
    sections: z.array(z.enum(sectionNames)).max(6),
  })
  .strict();
export type MarketContent = z.infer<typeof contentSchema>;
export function defaultContent(country: "CA" | "US"): MarketContent {
  return {
    country,
    enabled: true,
    title: "Food, wellness & everyday essentials.",
    description:
      "Meet the independent makers bringing more care to your everyday essentials. Explore food, wellness and more, all in one place.",
    sections: [...sectionNames],
  };
}
export type PublicListing = {
  id: string;
  slug: string;
  kind: "product" | "storefront";
  featured: boolean;
  updated_at: string;
  in_stock: boolean;
  business_type: string;
  business_claims?: string[];
  store_slug: string | null;
  store_name: string;
  payload: Product | Storefront;
};
export type BrowseData = {
  products: PublicListing[];
  total: number;
  categories: Category[];
  featured: PublicListing[];
  recent: PublicListing[];
  businesses: PublicListing[];
  producers: PublicListing[];
  content: MarketContent;
  claims: string[];
};
export function priceLabel(p: Product, country: string) {
  if (p.comingSoon && p.hidePrice) return "Price coming soon";
  const m = p.markets.find((m) => m.country === country && m.available);
  return m
    ? new Intl.NumberFormat("en-CA", {
        style: "currency",
        currency: m.currency,
        currencyDisplay: "code",
      }).format(m.price_minor / 100)
    : "Unavailable";
}
export function browseHref(query: Partial<BrowseQuery>, path = "/marketplace") {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query))
    if (value !== "" && value !== undefined) params.set(key, String(value));
  return `${path}?${params}`;
}
