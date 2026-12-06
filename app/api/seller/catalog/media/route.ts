import { saveSellerImage } from "../../../../../lib/marketplace/uploads";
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
    const { db, user } = await approvedSeller();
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
    const { id } = await saveSellerImage(db, user.id, "catalog", png);
    return Response.json({ id }, { headers: noCache });
  } catch (e) {
    return failure(e);
  }
}
