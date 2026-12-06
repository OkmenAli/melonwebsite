import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { WaitlistError } from "../waitlist/core";

export async function cleanFailedUploads(db: SupabaseClient, user: string, id: string | null = null) {
  const claimed = await db.rpc("marketplace_upload_cleanup_claim", { p_user: user, p_id: id });
  if (claimed.error) throw claimed.error;
  for (const item of claimed.data ?? []) {
    const removed = await db.storage.from("pending-uploads").remove([item.object_path]);
    if (removed.error) continue; // Retain both the retry record and its quota charge.
    const finished = await db.rpc("marketplace_upload_cleanup_finish", { p_user: user, p_id: item.id });
    if (finished.error) throw finished.error;
  }
}

export async function saveSellerImage(db: SupabaseClient, user: string, purpose: "catalog" | "logo", png: Buffer, version: number | null = null) {
  await cleanFailedUploads(db, user);
  const id = randomUUID();
  const reserved = await db.rpc("marketplace_upload_reserve", { p_user: user, p_id: id, p_purpose: purpose, p_bytes: png.length });
  if (reserved.error) throw new WaitlistError(reserved.error.code === "P0002" ? 413 : 409,
    reserved.error.code === "P0002" ? "Your upload storage limit has been reached. Contact support for help." : "Save or reload your editable record before uploading.");
  try {
    const upload = await db.storage.from("pending-uploads").upload(reserved.data, png, { contentType: "image/png", upsert: false });
    if (upload.error) throw upload.error;
    const saved = await db.rpc("marketplace_upload_finalize", { p_user: user, p_id: id, p_version: version });
    if (saved.error) throw new WaitlistError(409, "Your record changed while uploading. Reload and try again.");
    return { id, version: saved.data as number };
  } catch (error) {
    // A successful but ambiguously acknowledged finalize cannot be claimed/deleted.
    await cleanFailedUploads(db, user, id).catch(() => {});
    throw error;
  }
}
