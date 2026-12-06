import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { previewEnvironmentAllowed } from "./lib/marketplace/environment";
import {
  getMarketplaceSupabaseConfig,
  marketplaceCookieOptions,
} from "./lib/marketplace/supabase/config";
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (process.env.MARKETPLACE_SELLER_ENABLED !== "true") return response;
  if (!previewEnvironmentAllowed(process.env)) return response;
  const { url, publishableKey } = getMarketplaceSupabaseConfig();
  const client = createServerClient(url, publishableKey, {
    cookieOptions: marketplaceCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  await client.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = { matcher: ["/seller/:path*", "/api/seller/:path*"] };
