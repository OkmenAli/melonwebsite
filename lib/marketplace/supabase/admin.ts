import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getMarketplaceSupabaseConfig } from "./config";
import { previewEnvironmentAllowed } from "../environment";

export function createMarketplaceAdminClient() {
  if (!previewEnvironmentAllowed(process.env)) throw new Error("Marketplace preview isolation is required.");
  const { url } = getMarketplaceSupabaseConfig();
  const key = process.env.MARKETPLACE_SUPABASE_SECRET_KEY;
  if (!key?.startsWith("sb_secret_")) throw new Error("Marketplace server secret is not configured.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
