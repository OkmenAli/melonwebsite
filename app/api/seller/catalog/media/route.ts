import { randomUUID } from "node:crypto";
import { approvedSeller } from "../../../../../lib/marketplace/catalog/server";
import { sellerMutation } from "../../../../../lib/marketplace/seller-server";
import {
  sanitizeLogo,
  maxLogoBytes,
} from "../../../../../lib/marketplace/logo";
import { failure, noCache } from "../../../../../lib/waitlist/server";
import { WaitlistError } from "../../../../../lib/waitlist/core";
export async function POST(request: Request) {
  try {
    const { db, user, business } = await approvedSeller();
    await sellerMutation(request, user.id);
    const reader = request.body?.getReader();
    if (!reader) throw new WaitlistError(400, "Choose an image.");
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxLogoBytes) {
        await reader.cancel();
        throw new WaitlistError(413, "Images must be under 4 MB.");
      }
      chunks.push(value);
    }
    let png: Buffer;
    try {
      png = await sanitizeLogo(
        Buffer.concat(chunks),
        request.headers.get("content-type") ?? "",
      );
    } catch (error) {
      throw new WaitlistError(422, error instanceof Error ? error.message : "Invalid image.");
    }
    const id = randomUUID(),
      path = `catalog/${business.id}/${id}.png`;
    const upload = await db.storage
      .from("pending-uploads")
      .upload(path, png, { contentType: "image/png", upsert: false });
    if (upload.error) throw upload.error;
    const record = await db.from("marketplace_catalog_assets").insert({
      id,
      business_id: business.id,
      object_path: path,
      bytes: png.length,
      mime: "image/png",
    });
    if (record.error) throw record.error;
    return Response.json({ id }, { headers: noCache });
  } catch (e) {
    return failure(e);
  }
}
