import type { MetadataRoute } from "next";
import { sellerEnabled, requireSellerEnabled } from "../../lib/marketplace/seller-server";
import { createMarketplaceAdminClient } from "../../lib/marketplace/supabase/admin";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!sellerEnabled()) return [];
  requireSellerEnabled();
  const db = createMarketplaceAdminClient(),
    urls: MetadataRoute.Sitemap = [];
  for (const country of ["CA", "US"]) {
    const content = await db
      .from("marketplace_home_content")
      .select("enabled")
      .eq("country", country)
      .single();
    if (content.error) throw content.error;
    if (!content.data.enabled) continue;
    const cats = await db
      .from("marketplace_categories")
      .select("id,parent_id,active");
    if (cats.error) throw cats.error;
    for (const c of cats.data.filter(
      (c) =>
        c.active &&
        (!c.parent_id ||
          cats.data.some((p) => p.id === c.parent_id && p.active)),
    ))
      urls.push({
        url: `https://themelon.app/marketplace/category/${c.id}?country=${country}`,
        changeFrequency: "daily",
      });
    for (let offset = 0; ; offset += 500) {
      const r = await db
        .rpc("marketplace_public_rows", { p_country: country })
        .select("slug,kind,updated_at")
        .order("id")
        .range(offset, offset + 499);
      if (r.error) throw r.error;
      const rows = r.data as {
        slug: string;
        kind: string;
        updated_at: string;
      }[];
      for (const e of rows)
        urls.push({
          url: `https://themelon.app/marketplace/${e.kind === "product" ? "product" : "brand"}/${e.slug}?country=${country}`,
          lastModified: e.updated_at,
          changeFrequency: "daily",
        });
      if (rows.length < 500) break;
    }
  }
  return urls;
}
