import "server-only";
import { createMarketplaceAdminClient } from "../supabase/admin";
import { sellerUser } from "../seller-server";
import { WaitlistError } from "../../waitlist/core";
import { validateSubmission, type ApplicationInput } from "../phase1";
export async function allRows<T>(
  page: (
    start: number,
    end: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  for (let start = 0; ; start += 500) {
    const r = await page(start, start + 499);
    if (r.error) throw r.error;
    rows.push(...(r.data ?? []));
    if (!r.data || r.data.length < 500) return rows;
  }
}
import {
  assetIds,
  parsePayload,
  validateProduct,
  type Category,
  type Product,
  type Kind,
  type Payload,
} from "./model";
export async function approvedSeller() {
  const { user } = await sellerUser();
  const db = createMarketplaceAdminClient();
  const { data: business, error } = await db
    .from("marketplace_businesses")
    .select("*")
    .eq("owner_id", user.id)
    .eq("status", "approved")
    .maybeSingle();
  if (error) throw error;
  if (!business)
    throw new WaitlistError(403, "An approved business is required.");
  return { db, user, business };
}
export async function categories() {
  const { data, error } = await createMarketplaceAdminClient()
    .from("marketplace_categories")
    .select("*")
    .order("sort_order");
  if (error) throw error;
  return data as Category[];
}
export async function validateEntry(
  kind: Kind,
  raw: unknown,
  business: { id: string; approved_countries: string[] },
  submit: boolean,
) {
  let payload: Payload;
  try {
    payload = parsePayload(kind, raw);
    if (kind === "product")
      validateProduct(
        payload as Product,
        business.approved_countries,
        await categories(),
        submit,
      );
  } catch (e) {
    throw new WaitlistError(
      422,
      e instanceof Error && !e.message.startsWith("[")
        ? e.message
        : "Check the product or business fields.",
    );
  }
  if (submit && kind === "profile") {
    const issue = validateSubmission(payload as ApplicationInput);
    if (issue) throw new WaitlistError(422, issue);
  }
  if (
    submit &&
    kind === "storefront" &&
    (!(payload as { name: string }).name ||
      !(payload as { description: string }).description)
  )
    throw new WaitlistError(422, "Add a storefront name and description.");
  const ids = assetIds(kind, payload);
  if (ids.length) {
    const { data, error } = await createMarketplaceAdminClient()
      .from("marketplace_catalog_assets")
      .select("id")
      .eq("business_id", business.id)
      .in("id", ids);
    if (error) throw error;
    if (data.length !== new Set(ids).size)
      throw new WaitlistError(422, "Use images uploaded by your business.");
  }
  return payload;
}
export async function catalogBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new WaitlistError(400, "Missing request.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 60000) {
      await reader.cancel();
      throw new WaitlistError(413, "Request too large.");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new WaitlistError(400, "Invalid request.");
  }
}
export async function publicEntry(slug: string, country: string) {
  const { publicListing } = await import("./public-server");
  return publicListing(slug, country);
}
