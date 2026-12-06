// This is the marketplace project reference, not a credential or the mobile project.
export const productionMarketplaceHost = "numdnllmjjklhmuajynq.supabase.co";

export function previewEnvironmentAllowed(env: {
  [key: string]: string | undefined;
  VERCEL_ENV?: string;
  MARKETPLACE_PREVIEW_ISOLATED?: string;
  NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL?: string;
  WAITLIST_STORAGE?: string;
}) {
  if (env.VERCEL_ENV !== "preview") return true;
  if (env.MARKETPLACE_PREVIEW_ISOLATED !== "true" || env.WAITLIST_STORAGE !== "supabase") return false;
  try {
    const url = new URL(env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL ?? "");
    return url.protocol === "https:" && url.hostname.endsWith(".supabase.co") && url.hostname !== productionMarketplaceHost;
  } catch {
    return false;
  }
}
