import { z } from "zod";
import { createMarketplaceAdminClient } from "../../../../lib/marketplace/supabase/admin";
import { requireSellerEnabled } from "../../../../lib/marketplace/seller-server";
import {
  catalogBody,
  validateEntry,
  categories,
  allRows,
} from "../../../../lib/marketplace/catalog/server";
import { reviewSchema } from "../../../../lib/marketplace/catalog/model";
import {
  requireAdmin,
  sameOrigin,
  service,
  clientIp,
  noCache,
  failure,
} from "../../../../lib/waitlist/server";
import { WaitlistError } from "../../../../lib/waitlist/core";
import { contentSchema } from "../../../../lib/marketplace/catalog/browse";
export async function GET() {
  try {
    await requireAdmin();
    requireSellerEnabled();
    const db = createMarketplaceAdminClient();
    const result: Record<string, unknown> = {};
    for (const [key, table] of [
      ["entries", "marketplace_catalog"],
      ["businesses", "marketplace_businesses"],
      ["memberships", "marketplace_memberships"],
      ["events", "marketplace_catalog_events"],
      ["content", "marketplace_home_content"],
      ["statistics", "marketplace_catalog_activity"],
    ]) {
      result[key] = await allRows((start, end) =>
        db
          .from(table)
          .select("*")
          .order(key === "memberships" ? "business_id" : key === "content" ? "country" : key === "statistics" ? "entry_id" : "id")
          .range(start, end),
      );
    }
    return Response.json(
      { ...result, categories: await categories() },
      { headers: noCache },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    await requireAdmin();
    requireSellerEnabled();
    sameOrigin(request);
    await service().limit(`catalog-admin:${clientIp(request)}`, 60);
    const value = await catalogBody(request);
    const db = createMarketplaceAdminClient(),
      actor = process.env.WAITLIST_ADMIN_EMAIL!;
    if (value.action === "feature") {
      const v=z.object({action:z.literal("feature"),id:z.uuid(),version:z.number().int().positive(),featured:z.boolean()}).strict().parse(value);
      const r=await db.rpc("marketplace_feature",{p_id:v.id,p_version:v.version,p_featured:v.featured,p_actor:actor});
      if(r.error)throw new WaitlistError(409,"Refresh the published listing before updating.");
    } else if (value.action === "homepage") {
      const v = contentSchema.parse(value.content);
      const r = await db.rpc("marketplace_home_save", { p_value:v, p_actor:actor });
      if(r.error) throw r.error;
    } else if (value.action === "review") {
      const v = reviewSchema.parse(value);
      const r = await db
        .from("marketplace_catalog")
        .select("*")
        .eq("id", v.id)
        .single();
      if (r.error) throw r.error;
      if (["approve", "publish"].includes(v.decision)) {
        const b = await db
          .from("marketplace_businesses")
          .select("*")
          .eq("id", r.data.business_id)
          .single();
        if (b.error) throw b.error;
        await validateEntry(r.data.kind, r.data.draft, b.data, true);
      }
      const result = await db.rpc("marketplace_catalog_review", {
        p_id: v.id,
        p_version: v.version,
        p_decision: v.decision,
        p_note: v.note,
        p_featured: v.featured,
        p_actor: actor,
      });
      if (result.error)
        throw new WaitlistError(
          409,
          "Refresh and review the current submitted version.",
        );
    } else if (value.action === "membership") {
      const v = z
        .object({
          action: z.literal("membership"),
          id: z.uuid(),
          until: z.iso.datetime(),
          note: z.string().trim().min(1).max(2000),
        })
        .strict()
        .parse(value);
      const r = await db.rpc("marketplace_membership_extend", {
        p_id: v.id,
        p_until: v.until,
        p_note: v.note,
        p_actor: actor,
      });
      if (r.error)
        throw new WaitlistError(
          422,
          "Extend an established free period to a later date.",
        );
    } else if (value.action === "category") {
      const v = z
        .object({
          action: z.literal("category"),
          category: z
            .object({
              id: z.string().regex(/^[a-z0-9-]{1,100}$/),
              name: z.string().trim().min(1).max(100),
              parent_id: z.string().nullable(),
              food: z.boolean(),
              active: z.boolean(),
              sort_order: z.number().int().min(0).max(10000),
            })
            .strict(),
        })
        .strict()
        .parse(value);
      const cats = await categories();
      if (
        v.category.parent_id &&
        (v.category.parent_id === v.category.id ||
          !cats.some((c) => c.id === v.category.parent_id && !c.parent_id) ||
          cats.some((c) => c.parent_id === v.category.id))
      )
        throw new WaitlistError(
          422,
          "Subcategories must have a top-level parent.",
        );
      const r = await db.rpc("marketplace_category_save", {
        p_value: v.category,
        p_actor: actor,
      });
      if (r.error) throw r.error;
    } else throw new WaitlistError(422, "Unknown action.");
    return Response.json({ ok: true }, { headers: noCache });
  } catch (e) {
    if (e instanceof z.ZodError)
      return failure(new WaitlistError(422, "Check the required fields."));
    return failure(e);
  }
}
