import { createServerClient } from "@supabase/ssr";
import { randomBytes } from "node:crypto";
import { contentSecurityPolicy } from "./lib/content-security";
import { NextResponse, type NextRequest } from "next/server";
import { previewEnvironmentAllowed } from "./lib/marketplace/environment";
import {
  getMarketplaceSupabaseConfig,
  marketplaceCookieOptions,
} from "./lib/marketplace/supabase/config";
export async function proxy(request: NextRequest) {
  const nonce = randomBytes(32).toString("base64");
  const csp = contentSecurityPolicy(nonce, process.env.NODE_ENV !== "production");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const finish = () => {
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  if (!/^\/(?:seller(?:\/|$)|api\/seller(?:\/|$))/.test(request.nextUrl.pathname)) return finish();
  if (process.env.MARKETPLACE_SELLER_ENABLED !== "true") return finish();
  if (!previewEnvironmentAllowed(process.env)) return finish();
  const { url, publishableKey } = getMarketplaceSupabaseConfig();
  const client = createServerClient(url, publishableKey, {
    cookieOptions: marketplaceCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set("cookie", request.cookies.toString());
        response = NextResponse.next({ request: { headers: requestHeaders } });
        values.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  await client.auth.getClaims();
  return finish();
}
export const config = { matcher: ["/((?!api|_next/static|_next/image|images/|fonts/|favicon|icon.png|apple-icon.png).*)", "/api/seller/:path*"] };
