import { z } from "zod";
import { createMarketplaceAdminClient } from "../../../../lib/marketplace/supabase/admin";
import { settingsSchema, statuses } from "../../../../lib/marketplace/phase1";
import {
  body,
  failure,
  noCache,
  requireAdmin,
  sameOrigin,
  service,
  clientIp,
} from "../../../../lib/waitlist/server";
import { requireSellerEnabled } from "../../../../lib/marketplace/seller-server";
import { WaitlistError } from "../../../../lib/waitlist/core";
export async function GET(request: Request) {
  try {
    await requireAdmin();
    requireSellerEnabled();
    const db = createMarketplaceAdminClient();
    const params = new URL(request.url).searchParams;
    const country = params.get("country");
    const status = params.get("status");
    const served = params.get("served");
    const servedCountries =
      served === "both"
        ? ["CA", "US"]
        : served === "CA" || served === "US"
          ? [served]
          : null;
    const q = (params.get("q") ?? "").slice(0, 160).replace(/[%,_\\]/g, "");
    const page = Math.max(
      1,
      Math.min(10000, Math.floor(Number(params.get("page"))) || 1),
    );
    let query = db
      .from("marketplace_applications")
      .select(
        servedCountries
          ? "*,marketplace_businesses!inner(approved_countries)"
          : "*",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range((page - 1) * 30, page * 30 - 1);
    if (country === "CA" || country === "US")
      query = query.eq("country", country);
    if (status && statuses.includes(status as (typeof statuses)[number]))
      query = query.eq("status", status);
    if (q) query = query.ilike("details->>businessName", `%${q}%`);
    if (servedCountries)
      query = query.contains(
        "marketplace_businesses.approved_countries",
        servedCountries,
      );
    const result = await query;
    const settings = await db
      .from("marketplace_settings")
      .select("*")
      .order("country");
    if (result.error || settings.error) throw result.error ?? settings.error;
    const totals: Record<string, number> = {};
    for (const state of statuses) {
      let count = db
        .from("marketplace_applications")
        .select(
          servedCountries
            ? "id,marketplace_businesses!inner(approved_countries)"
            : "id",
          { count: "exact", head: true },
        )
        .eq("status", state);
      if (country === "CA" || country === "US")
        count = count.eq("country", country);
      if (servedCountries)
        count = count.contains(
          "marketplace_businesses.approved_countries",
          servedCountries,
        );
      const r = await count;
      if (r.error) throw r.error;
      totals[state] = r.count ?? 0;
    }
    return Response.json(
      {
        applications: result.data,
        total: result.count,
        page,
        settings: settings.data,
        totals,
      },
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
    await service().limit(`marketplace-admin:${clientIp(request)}`, 60);
    const value = await body(request);
    const db = createMarketplaceAdminClient();
    const actor = process.env.WAITLIST_ADMIN_EMAIL!;
    const review = z
      .object({
        action: z.literal("review"),
        id: z.uuid(),
        version: z.number().int().positive(),
        status: z.enum(statuses).exclude(["draft", "submitted"]),
        note: z.string().trim().max(2000),
      })
      .strict()
      .safeParse(value);
    if (review.success) {
      const v = review.data;
      if (
        ["rejected", "suspended", "additional_information_required"].includes(
          v.status,
        ) &&
        !v.note
      )
        throw new WaitlistError(422, "Add a reason for the seller.");
      const { error } = await db.rpc("marketplace_review_application", {
        p_id: v.id,
        p_version: v.version,
        p_status: v.status,
        p_note: v.note,
        p_actor: actor,
      });
      if (error) {
        if (error.code === "40001")
          throw new WaitlistError(
            409,
            "Application changed. Refresh and review again.",
          );
        throw new WaitlistError(422, "This status change is not allowed.");
      }
    } else {
      const settings = z
        .object({ action: z.literal("settings"), settings: settingsSchema })
        .strict()
        .safeParse(value);
      if (!settings.success)
        throw new WaitlistError(422, "Check your settings.");
      const v = settings.data.settings;
      const { error } = await db.rpc("marketplace_update_settings", {
        p_country: v.country,
        p_monthly: v.monthly_minor,
        p_annual: v.annual_minor,
        p_commission: v.commission_bps,
        p_months: v.free_months,
        p_launch: v.launch_at,
        p_actor: actor,
      });
      if (error) {
        if (error.code === "P0001")
          throw new WaitlistError(
            422,
            "The commercial launch date is already established and cannot be changed here.",
          );
        throw error;
      }
    }
    return Response.json({ ok: true }, { headers: noCache });
  } catch (e) {
    return failure(e);
  }
}
