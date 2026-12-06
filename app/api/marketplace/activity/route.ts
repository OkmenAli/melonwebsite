import { z } from "zod";
import { publicEntry } from "../../../../lib/marketplace/catalog/server";
import { createMarketplaceAdminClient } from "../../../../lib/marketplace/supabase/admin";
import { requireSellerEnabled } from "../../../../lib/marketplace/seller-server";
import {
  body,
  sameOrigin,
  clientIp,
  service,
  noCache,
  failure,
} from "../../../../lib/waitlist/server";
import { WaitlistError } from "../../../../lib/waitlist/core";
export async function POST(request: Request) {
  try {
    requireSellerEnabled();
    sameOrigin(request);
    const v = z
      .object({
        slug: z.string().max(201),
        country: z.enum(["CA", "US"]),
        interest: z.boolean(),
      })
      .strict()
      .parse(await body(request));
    const entry = await publicEntry(v.slug, v.country);
    if (!entry) throw new WaitlistError(404, "Listing unavailable.");
    await service().limit(
      `catalog-activity:${clientIp(request)}:${entry.id}:${v.interest}`,
      1,
      3600000,
    );
    const r = await createMarketplaceAdminClient().rpc(
      "marketplace_catalog_activity_add",
      { p_id: entry.id, p_country: v.country, p_interest: v.interest },
    );
    if (r.error) throw r.error;
    return Response.json({ ok: true }, { headers: noCache });
  } catch (e) {
    if (e instanceof z.ZodError)
      return failure(new WaitlistError(422, "Invalid activity."));
    return failure(e);
  }
}
