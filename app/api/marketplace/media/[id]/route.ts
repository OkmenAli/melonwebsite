import { createMarketplaceAdminClient } from "../../../../../lib/marketplace/supabase/admin";
import {
  sellerUser,
  requireSellerEnabled,
} from "../../../../../lib/marketplace/seller-server";
import {
  assetIds,
  type Entry,
  type Product,
} from "../../../../../lib/marketplace/catalog/model";
import {
  publicEntry,
  allRows,
} from "../../../../../lib/marketplace/catalog/server";
import {
  requireAdmin,
  noCache,
  failure,
} from "../../../../../lib/waitlist/server";
import { WaitlistError } from "../../../../../lib/waitlist/core";
import { renderCatalogImage } from "../../../../../lib/marketplace/catalog/media";
import { limitPublicCatalog } from "../../../../../lib/marketplace/public-rate";
import { imageCache } from "../../../../../lib/marketplace/catalog/image-cache";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    requireSellerEnabled();
    await limitPublicCatalog(request, "media");
    const { id } = await params;
    const country = new URL(request.url).searchParams.get("country") || "CA";
    if (!/^[a-f0-9-]{36}$/.test(id))
      throw new WaitlistError(404, "Image unavailable.");
    const db = createMarketplaceAdminClient();
    const asset = await db
      .from("marketplace_catalog_assets")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (asset.error) throw asset.error;
    if (!asset.data) throw new WaitlistError(404, "Image unavailable.");
    let allowed = false;
    let blurPublicImage = false;
    try {
      await requireAdmin();
      allowed = true;
    } catch {
      /* Public and seller access are checked separately. */
    }
    if (!allowed)
      try {
        const { user } = await sellerUser();
        const b = await db
          .from("marketplace_businesses")
          .select("id")
          .eq("id", asset.data.business_id)
          .eq("owner_id", user.id)
          .eq("status", "approved")
          .maybeSingle();
        allowed = !!b.data;
      } catch {
        /* No seller session. */
      }
    if (!allowed) {
      blurPublicImage = true;
      const rows = await allRows((start, end) =>
        db
          .from("marketplace_catalog")
          .select("*")
          .eq("business_id", asset.data.business_id)
          .eq("visible", true)
          .neq("kind", "profile")
          .order("id")
          .range(start, end),
      );
      for (const e of rows as Entry[]) {
        if (
          e.published &&
          assetIds(e.kind, e.published).includes(id) &&
          (await publicEntry(e.slug, country))
        ) {
          allowed = true;
          const p = e.published as Product;
          if (!(e.kind === "product" && p.comingSoon && p.blurImages)) {
            blurPublicImage = false;
            break;
          }
        }
      }
    }
    if (!allowed) throw new WaitlistError(404, "Image unavailable.");
    const requested = Number(new URL(request.url).searchParams.get("width") || 1000);
    const width = [160, 200, 640, 1000, 1400].includes(requested) ? requested : 1000;
    // Cache only transformed bytes, after current owner/public authorization above.
    const image = await imageCache.get(`${id}:${width}:${blurPublicImage}`, async () => {
      const file = await db.storage.from("pending-uploads").download(asset.data.object_path);
      if (file.error) throw file.error;
      return renderCatalogImage(Buffer.from(await file.data.arrayBuffer()), width, blurPublicImage);
    });
    return new Response(new Uint8Array(image), {
      headers: { ...noCache, "Content-Type":"image/webp", "X-Content-Type-Options":"nosniff" },
    });
  } catch (e) {
    return failure(e);
  }
}
