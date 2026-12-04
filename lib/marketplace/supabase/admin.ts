import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getMarketplaceSupabaseConfig } from "./config";

export function createMarketplaceAdminClient() {
  const { url } = getMarketplaceSupabaseConfig();
  const key = process.env.MARKETPLACE_SUPABASE_SECRET_KEY;
  if (!key?.startsWith("sb_secret_")) throw new Error("Marketplace server secret is not configured.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
