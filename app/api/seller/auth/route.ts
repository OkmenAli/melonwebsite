import { createMarketplaceServerClient } from "../../../../lib/marketplace/supabase/server";
import { requireSellerEnabled } from "../../../../lib/marketplace/seller-server";
import { authenticateSeller } from "../../../../lib/marketplace/seller-auth";
import {
  body,
  clientIp,
  failure,
  noCache,
  sameOrigin,
  service,
} from "../../../../lib/waitlist/server";
export async function POST(request: Request) {
  try {
    requireSellerEnabled();
    sameOrigin(request);
    await service().limit(`seller-auth:${clientIp(request)}`, 15);
    const client = await createMarketplaceServerClient({
      writableCookies: true,
    });
    const result = await authenticateSeller(
      client.auth,
      await body(request),
      new URL(request.url).origin,
    );
    return Response.json(result, { headers: noCache });
  } catch (error) {
    return failure(error);
  }
}
