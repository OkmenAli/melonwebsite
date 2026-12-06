import "server-only";
import { cookies } from "next/headers";
import { createMarketplaceAdminClient } from "../supabase/admin";
import { sellerEnabled, requireSellerEnabled } from "../seller-server";
import {
  browseSchema,
  defaultContent,
  type BrowseData,
  type BrowseQuery,
  type PublicListing,
} from "./browse";

export async function marketQuery(
  raw: Record<string, string | string[] | undefined>,
) {
  const saved = (await cookies()).get("melon-marketplace-country")?.value;
  return browseSchema.parse({
    ...raw,
    country: raw.country ?? (saved === "US" ? "US" : "CA"),
  });
}
export async function browseMarket(query: BrowseQuery): Promise<BrowseData> {
  if (!sellerEnabled())
    return {
      products: [],
      total: 0,
      categories: [],
      featured: [],
      recent: [],
      businesses: [],
      producers: [],
      claims: [],
      content: defaultContent(query.country),
    };
  requireSellerEnabled();
  const r = await createMarketplaceAdminClient().rpc("marketplace_browse", {
    p_query: query,
  });
  if (r.error) throw r.error;
  return r.data as BrowseData;
}
export async function publicListing(
  slug: string,
  country: string,
): Promise<PublicListing | null> {
  if (!sellerEnabled() || !["CA", "US"].includes(country)) return null;
  requireSellerEnabled();
  const r = await createMarketplaceAdminClient()
    .rpc("marketplace_public_rows", { p_country: country })
    .eq("slug", slug)
    .maybeSingle();
  if (r.error) throw r.error;
  return r.data as PublicListing | null;
}
