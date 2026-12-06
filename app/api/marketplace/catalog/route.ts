import { publicEntry } from "../../../../lib/marketplace/catalog/server";
import { requireSellerEnabled } from "../../../../lib/marketplace/seller-server";
import { failure, noCache } from "../../../../lib/waitlist/server";
export async function GET(request: Request) {
  try {
    requireSellerEnabled();
    const p = new URL(request.url).searchParams;
    const entry = await publicEntry(
      p.get("slug") ?? "",
      p.get("country") ?? "CA",
    );
    return Response.json(
      { entry },
      { status: entry ? 200 : 404, headers: noCache },
    );
  } catch (e) {
    return failure(e);
  }
}
