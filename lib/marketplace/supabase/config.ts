export function getMarketplaceSupabaseConfig() {
  // Keep direct env references so Next.js can inline these public values in browser builds.
  const url = process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    throw new Error("Marketplace Supabase requires NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL and NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY.");
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Marketplace Supabase URL must be a valid HTTPS project URL.");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") {
    throw new Error("Marketplace Supabase URL must be a valid HTTPS project URL without credentials, paths, or query parameters.");
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new Error("Marketplace Supabase requires a publishable key, not a secret, service-role, or legacy JWT key.");
  }

  return { url: parsed.origin, publishableKey };
}

export const marketplaceCookieOptions = {
  name: "melon-marketplace-auth",
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
};
