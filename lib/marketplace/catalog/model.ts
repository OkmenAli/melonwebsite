import { z } from "zod";
import { applicationSchema } from "../phase1.ts";

export const countries = ["CA", "US"] as const;
export const states = [
  "draft",
  "pending_review",
  "additional_information_required",
  "approved",
  "rejected",
  "published",
  "archived",
  "suspended",
] as const;
const text = (max: number) => z.string().trim().max(max);
const link = text(500).refine(
  (v) =>
    !v ||
    (() => {
      try {
        const u = new URL(v);
        return u.protocol === "https:" && !u.username && !u.password;
      } catch {
        return false;
      }
    })(),
  "Use an HTTPS link.",
);
export const marketSchema = z
  .object({
    country: z.enum(countries),
    currency: z.enum(["CAD", "USD"]),
    price_minor: z.number().int().min(0).max(100000000),
    compare_at_minor: z.number().int().min(0).max(100000000).nullable(),
    inventory: z.number().int().min(0).max(10000000),
    available: z.boolean(),
  })
  .strict()
  .refine(
    (v) => v.currency === (v.country === "CA" ? "CAD" : "USD"),
    "Currency must match country.",
  )
  .refine(
    (v) => v.compare_at_minor === null || v.compare_at_minor >= v.price_minor,
    "Compare-at price must not be lower than the price.",
  );
export const productSchema = z
  .object({
    name: text(160),
    brand: text(160),
    category: text(100),
    subcategory: text(100),
    description: text(5000),
    size: text(120),
    barcode: text(40),
    sku: text(80),
    comingSoon: z.boolean().default(false),
    hidePrice: z.boolean().default(false),
    blurImages: z.boolean().default(false),
    images: z
      .array(z.uuid())
      .max(3)
      .refine((a) => new Set(a).size === a.length),
    ingredients: text(5000),
    allergens: text(2000),
    nutrition: text(3000),
    serving: text(120),
    storage: text(1000),
    origin: text(160),
    claims: z
      .array(
        z.enum([
          "Halal",
          "Kosher",
          "Organic",
          "Non-GMO",
          "Gluten-free",
          "Vegan",
          "Vegetarian",
        ]),
      )
      .max(7),
    markets: z
      .array(marketSchema)
      .max(2)
      .refine((a) => new Set(a.map((m) => m.country)).size === a.length),
    weight: text(100),
    dimensions: text(150),
    shippingOrigin: text(200),
    refrigerated: z.boolean(),
    frozen: z.boolean(),
    shelfStable: z.boolean(),
    pickup: z.boolean(),
  })
  .strict();
export type Product = z.infer<typeof productSchema>;
export const emptyProduct: Product = {
  name: "",
  brand: "",
  category: "",
  subcategory: "",
  description: "",
  size: "",
  barcode: "",
  sku: "",
  comingSoon: false,
  hidePrice: false,
  blurImages: false,
  images: [],
  ingredients: "",
  allergens: "",
  nutrition: "",
  serving: "",
  storage: "",
  origin: "",
  claims: [],
  markets: [],
  weight: "",
  dimensions: "",
  shippingOrigin: "",
  refrigerated: false,
  frozen: false,
  shelfStable: false,
  pickup: false,
};
export const storefrontSchema = z
  .object({
    name: text(160),
    description: text(3000),
    about: text(5000),
    website: link,
    social: z.array(link).max(5),
    publicLocation: text(200),
    logo: z.uuid().nullable(),
    banner: z.uuid().nullable(),
    products: z.array(z.uuid()).max(100),
    featured: z.array(z.uuid()).max(12),
  })
  .strict();
export type Storefront = z.infer<typeof storefrontSchema>;
export const emptyStorefront: Storefront = {
  name: "",
  description: "",
  about: "",
  website: "",
  social: [],
  publicLocation: "",
  logo: null,
  banner: null,
  products: [],
  featured: [],
};
export const profileSchema = applicationSchema.extend({
  logo: z.uuid().nullable(),
});
export type Kind = "product" | "storefront" | "profile";
export type Payload = Product | Storefront | z.infer<typeof profileSchema>;
export type Entry = {
  id: string;
  business_id: string;
  kind: Kind;
  slug: string;
  draft: Payload;
  published: Payload | null;
  status: (typeof states)[number];
  visible: boolean;
  version: number;
  note: string;
  featured: boolean;
  updated_at: string;
};
export type Category = {
  id: string;
  name: string;
  parent_id: string | null;
  food: boolean;
  active: boolean;
  sort_order: number;
};
export const seedCategories: Category[] = [
  "Food & Beverages",
  "Health & Wellness",
  "Vitamins & Supplements",
  "Personal Care",
  "Farm & Fresh Products",
  "Pantry Essentials",
].map((name, i) => ({
  id: `category-${i + 1}`,
  name,
  parent_id: null,
  food: [0, 4, 5].includes(i),
  active: true,
  sort_order: i,
}));
export function parsePayload(kind: Kind, value: unknown): Payload {
  return (
    kind === "product"
      ? productSchema
      : kind === "storefront"
        ? storefrontSchema
        : profileSchema
  ).parse(value);
}
export function assetIds(kind: Kind, value: Payload): string[] {
  if (kind === "product") return (value as Product).images;
  const v = value as Storefront;
  return [v.logo, kind === "storefront" ? v.banner : null].filter(
    (id): id is string => !!id,
  );
}
export function validateProduct(
  p: Product,
  approved: string[],
  categories: Category[],
  submit: boolean,
) {
  if (p.markets.some((m) => !approved.includes(m.country)))
    throw new Error("You are not approved to serve that country.");
  const category = categories.find(
    (c) => c.id === p.category && c.active && !c.parent_id,
  );
  if (p.category && !category) throw new Error("Choose an active category.");
  if (
    p.subcategory &&
    !categories.some(
      (c) => c.id === p.subcategory && c.parent_id === p.category && c.active,
    )
  )
    throw new Error("Choose a matching subcategory.");
  if (
    submit &&
    (!p.name ||
      !p.brand ||
      !p.description ||
      !p.size ||
      !category ||
      !p.images.length ||
      !p.markets.some((m) => m.available && (m.price_minor > 0 || (p.comingSoon && p.hidePrice))))
  )
    throw new Error(
      "Add product details, an image and an available country price before submitting.",
    );
  if (
    submit &&
    category?.food &&
    (!p.ingredients || !p.allergens || !p.nutrition || !p.serving)
  )
    throw new Error(
      "Complete ingredients, allergens, nutrition and serving size for this food product.",
    );
}
export function minorUnits(value: string): number {
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(value))
    throw new Error("Enter a price with up to two decimal places.");
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export function membershipLabel(
  m: {
    free_starts_at: string | null;
    free_expires_at: string | null;
    extension_until: string | null;
  } | null,
  now: number,
) {
  if (!m?.free_starts_at || Date.parse(m.free_starts_at) > now)
    return "Free throughout pre-launch";
  const end = m.extension_until ?? m.free_expires_at;
  return end && Date.parse(end) > now
    ? "Commercial free period"
    : "Free period ended";
}
export function publicPayload(entry: Entry): Payload | null {
  return entry.kind !== "profile" &&
    entry.visible &&
    entry.published &&
    !["archived", "suspended"].includes(entry.status)
    ? entry.published
    : null;
}
export const saveSchema = z
  .object({
    action: z.enum(["save", "submit", "archive", "duplicate"]),
    id: z.uuid().optional(),
    kind: z.enum(["product", "storefront", "profile"]),
    version: z.number().int().nonnegative(),
    payload: z.unknown(),
  })
  .strict();
export const reviewSchema = z
  .object({
    action: z.literal("review"),
    id: z.uuid(),
    version: z.number().int().positive(),
    decision: z.enum([
      "approve",
      "publish",
      "reject",
      "corrections",
      "suspend",
      "unpublish",
    ]),
    note: text(2000),
    featured: z.boolean(),
  })
  .strict()
  .refine(
    (v) =>
      !["reject", "corrections", "suspend"].includes(v.decision) || !!v.note,
    "Add a reason for the seller.",
  );
