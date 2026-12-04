import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { getMarketplaceSupabaseConfig } from "../lib/marketplace/supabase/config";

async function main() {
  const envFile = process.argv[2];
  if (envFile) loadEnvFile(envFile);
  const { url, publishableKey } = getMarketplaceSupabaseConfig();

  // Read public Auth configuration, never accounts or session data.
  const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });
  if (!response.ok) {
    throw new Error(`Auth connection failed (HTTP ${response.status}). Check the Marketplace URL and publishable key.`);
  }
  await response.json();
  console.log(`PASS: Auth settings reachable with the Marketplace publishable key (HTTP ${response.status}).`);

  // OpenAPI metadata requires a secret key. Probe a nonexistent resource instead, requesting zero rows.
  const client = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15_000) }) },
  });
  const { status, error } = await client.from("__melon_connection_check_no_table__").select("*").limit(0);
  if (status !== 404 || error?.code !== "PGRST205") {
    throw new Error(`Data API probe returned an unexpected response (HTTP ${status}). Expected a missing-resource response; check project configuration.`);
  }
  console.log("PASS: SDK Data API connection authenticated; nonexistent resource returned expected HTTP 404 / PGRST205.");
  console.log("Read-only connection checks complete. No database rows, users, or settings were changed.");
}

main().catch((error: unknown) => {
  // Never print request headers, credentials, response bodies, or the environment file.
  console.error(error instanceof Error ? error.message : "Marketplace connection check failed.");
  process.exitCode = 1;
});
