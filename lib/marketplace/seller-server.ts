import "server-only";
import { previewEnvironmentAllowed } from "./environment";
import { createMarketplaceServerClient } from "./supabase/server";
import { WaitlistError } from "../waitlist/core";
import { clientIp, sameOrigin, service } from "../waitlist/server";
export function sellerEnabled() {
  return process.env.MARKETPLACE_SELLER_ENABLED === "true";
}
export function requireSellerEnabled() {
  if (!sellerEnabled())
    throw new WaitlistError(
      503,
      "Seller registration is not open yet. Please check back soon.",
    );
  if (process.env.WAITLIST_STORAGE !== "supabase")
    throw new WaitlistError(
      503,
      "Seller services require the marketplace database.",
    );
  if (
    !previewEnvironmentAllowed(process.env)
  )
    throw new WaitlistError(503, "Seller access is disabled in this preview.");
}
export async function sellerUser(writableCookies = false) {
  requireSellerEnabled();
  const client = await createMarketplaceServerClient({ writableCookies });
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user || !user.email_confirmed_at)
    throw new WaitlistError(
      401,
      "Sign in with a verified seller account to continue.",
    );
  return { client, user };
}
export async function sellerMutation(request: Request, userId: string) {
  sameOrigin(request);
  await service().limit(`seller:${userId}:${clientIp(request)}`, 40);
}
