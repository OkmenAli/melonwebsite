import { notFound } from "next/navigation";
import {
  browseMarket,
  marketQuery,
  publicListing,
} from "../../../lib/marketplace/catalog/public-server";
import Shop from "./Shop";
import type { Metadata } from "next";
import type { Product } from "../../../lib/marketplace/catalog/model";
type Raw = Record<string, string | string[] | undefined>;
export async function listingMetadata(
  slug: string,
  kind: "product" | "storefront",
  raw: Raw,
): Promise<Metadata> {
  const query = await marketQuery(raw),
    entry = await publicListing(slug, query.country);
  if (!entry || entry.kind !== kind)
    return {
      title: "Listing unavailable",
      robots: { index: false, follow: false },
    };
  return {
    title: entry.payload.name,
    description: entry.payload.description.slice(0, 160),
    alternates: {
      canonical: `/marketplace/${kind === "product" ? "product" : "brand"}/${slug}?country=${query.country}`,
    },
    robots: { index: true, follow: true },
  };
}
export default async function ShopPage({
  raw,
  slug,
  kind,
  category,
}: {
  raw: Raw;
  slug?: string;
  kind?: "product" | "storefront";
  category?: string;
}) {
  let query = await marketQuery({
    ...raw,
    ...(category ? { category } : {}),
    ...(kind === "storefront" ? { brand: slug } : {}),
  });
  const entry = slug ? await publicListing(slug, query.country) : undefined;
  if (slug && (!entry || entry.kind !== kind)) notFound();
  let data = await browseMarket(
    entry?.kind === "product"
      ? { ...query, category: (entry.payload as Product).category }
      : query,
  );
  const selected = data.categories.find((c) => c.id === query.category);
  if (selected?.parent_id) {
    query = {
      ...query,
      category: selected.parent_id,
      subcategory: selected.id,
    };
    data = await browseMarket(query);
  }
  if (category && !data.categories.some((c) => c.id === category)) notFound();
  return <Shop data={data} query={query} entry={entry ?? undefined} />;
}
