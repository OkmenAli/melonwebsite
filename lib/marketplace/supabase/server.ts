import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getMarketplaceSupabaseConfig, marketplaceCookieOptions } from "./config";
import { previewEnvironmentAllowed } from "../environment";

// Enable cookie writes only in a Server Action or Route Handler, never a Server Component.
export async function createMarketplaceServerClient({ writableCookies = false } = {}) {
  if (!previewEnvironmentAllowed(process.env)) throw new Error("Marketplace preview isolation is required.");
  const { url, publishableKey } = getMarketplaceSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    cookieOptions: marketplaceCookieOptions,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        if (!writableCookies) return;
        for (const { name, value, options } of cookiesToSet) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });
}
