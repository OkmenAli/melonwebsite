import {
  approvedSeller,
  catalogBody,
  categories,
  validateEntry,
  allRows,
} from "../../../../lib/marketplace/catalog/server";
import { saveSchema } from "../../../../lib/marketplace/catalog/model";
import { sellerMutation } from "../../../../lib/marketplace/seller-server";
import { failure, noCache } from "../../../../lib/waitlist/server";
import { WaitlistError } from "../../../../lib/waitlist/core";
export async function GET() {
  try {
    const { db, business } = await approvedSeller();
    const records = await allRows((start, end) =>
      db
        .from("marketplace_catalog")
        .select("*")
        .eq("business_id", business.id)
        .order("id")
        .range(start, end),
    );
    const application = await db
      .from("marketplace_applications")
      .select("details")
      .eq("id", business.id)
      .single();
    const membership = await db
      .from("marketplace_memberships")
      .select("*")
      .eq("business_id", business.id)
      .maybeSingle();
    const activity = await allRows((start, end) =>
      db
        .from("marketplace_catalog_activity")
        .select(
          "entry_id,country,day,views,interest,marketplace_catalog!inner(business_id)",
        )
        .eq("marketplace_catalog.business_id", business.id)
        .order("entry_id")
        .order("country")
        .order("day")
        .range(start, end),
    );
    if (application.error || membership.error)
      throw application.error ?? membership.error;
    return Response.json(
      {
        entries: records,
        categories: await categories(),
        business,
        profile: application.data.details,
        membership: membership.data,
        activity,
      },
      { headers: noCache },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    const { db, user, business } = await approvedSeller();
    await sellerMutation(request, user.id);
    const parsed = saveSchema.safeParse(await catalogBody(request));
    if (!parsed.success) throw new WaitlistError(422, "Check your changes.");
    const v = parsed.data;
    const payload =
      v.action === "archive"
        ? {}
        : await validateEntry(
            v.kind,
            v.payload,
            business,
            v.action === "submit",
          );
    const { data, error } = await db.rpc("marketplace_catalog_save", {
      p_user: user.id,
      p_id: v.id ?? null,
      p_kind: v.kind,
      p_version: v.version,
      p_payload: payload,
      p_action: v.action,
    });
    if (error)
      throw new WaitlistError(
        error.code === "40001" ? 409 : 422,
        error.code === "40001"
          ? "This record changed. Reload before saving."
          : "Unable to save this change. Check ownership and review status.",
      );
    return Response.json({ entry: data }, { headers: noCache });
  } catch (e) {
    return failure(e);
  }
}
