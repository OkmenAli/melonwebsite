# Marketplace Supabase foundation

This is an isolated Next.js App Router connection layer for the separate `melon-marketplace` project. The mobile app callback and current UI are unchanged. An inactive, server-only waitlist storage adapter now uses this connection layer; Blob remains the default until the approval-gated plan in `blob-to-supabase-migration.md` is completed.

## Configuration

Set these values from the Marketplace project only:

- `NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL`
- `NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY`

Use Vercel environment settings and a Git-ignored local environment file. No default project, generic Supabase-variable fallback, admin key, or service-role key is used. Configuration is validated when a client is requested, not when the module is imported, so unrelated pages do not require it to build.

The publishable key and URL are intentionally browser-visible, not secrets. Future tables must have appropriate RLS policies before browser access is enabled. No tables or policies are created in this step.

## Clients

- `lib/marketplace/supabase/browser.ts`: `createMarketplaceBrowserClient()` uses the official SSR browser client and cookie storage.
- `lib/marketplace/supabase/server.ts`: `await createMarketplaceServerClient()` creates a request-specific server-only client using Next.js cookies. It is read-only with respect to cookies by default for Server Components. In future Server Actions or Route Handlers, pass `{ writableCookies: true }` when session writes are required.
- Both use the dedicated `melon-marketplace-auth` cookie namespace, separate from waitlist admin authentication.

These clients do not authorize access by themselves. Before adding authenticated Marketplace pages, implement Marketplace-scoped session refresh with Next.js Proxy, verify users server-side, and configure new Marketplace-specific auth redirects in Supabase. Do not reuse or change the existing mobile `/auth/callback`. Authenticated responses must not be publicly cached. No middleware/Proxy or auth flows are activated now because doing so would change existing request behavior.

## Checks

```sh
npx tsx --test tests/marketplace-supabase.test.ts
npx tsx scripts/test-marketplace-connection.ts .env.marketplace-development.local
npm run build
```

The connection script reads Auth settings and uses the official SDK to request zero rows from a deliberately nonexistent resource (`__melon_connection_check_no_table__`). The expected Data API result is HTTP 404 / PGRST205, proving the request reached PostgREST without creating a table or reading rows. OpenAPI metadata requires a secret key and is deliberately not used. The script prints status results, not keys or returned settings. It does not verify future table permissions, RLS policies, or user sign-in, which are out of scope.

For local app development, put only the two Marketplace values into your ignored `.env.local`, or load the ignored downloaded environment explicitly before running commands. The downloaded test file is not automatically loaded by Next.js. Do not copy unrelated waitlist credentials into new files or source code.

No deployment or push is required for these local checks. On a later authorized deployment, Next.js embeds the public variables at build time, so use the correct Vercel environment before building.
