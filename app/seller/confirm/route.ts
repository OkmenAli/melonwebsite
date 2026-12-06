import { NextResponse } from "next/server";
import { createMarketplaceServerClient } from "../../../lib/marketplace/supabase/server";
import { requireSellerEnabled } from "../../../lib/marketplace/seller-server";
export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    requireSellerEnabled();
    const client = await createMarketplaceServerClient({
      writableCookies: true,
    });
    const code = url.searchParams.get("code");
    const token = url.searchParams.get("token_hash");
    const type = url.searchParams.get("type");
    const result = code
      ? await client.auth.exchangeCodeForSession(code)
      : token && (type === "signup" || type === "recovery")
        ? await client.auth.verifyOtp({ token_hash: token, type })
        : null;
    if (!result || result.error) throw new Error("Invalid link");
    const target =
      type === "recovery" || url.searchParams.get("next") === "reset"
        ? "/seller/reset-password"
        : "/seller/application-status";
    const response = NextResponse.redirect(new URL(target, url.origin));
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    const response = NextResponse.redirect(
      new URL("/seller/login?verification=failed", url.origin),
    );
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
}
