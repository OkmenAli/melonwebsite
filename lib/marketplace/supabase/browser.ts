"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getMarketplaceSupabaseConfig, marketplaceCookieOptions } from "./config";

export function createMarketplaceBrowserClient() {
  const { url, publishableKey } = getMarketplaceSupabaseConfig();
  return createBrowserClient(url, publishableKey, {
    cookieOptions: marketplaceCookieOptions,
  });
}
