# Blob to Marketplace Supabase: approval-gated migration plan

## Production cutover completed (December 4, 2026)

Production now runs on Supabase at `www.themelon.app`, deployment
`dpl_FQhYBdr62ddwQGsozY458nwpm15c` (`melonwebsite-el2h50l59-okmenalis-projects.vercel.app`).
The production project settings are `WAITLIST_STORAGE=supabase` and
`WAITLIST_MAINTENANCE=false`. Existing admin credentials, Blob credentials, and the
mobile app database were not changed. No Git commit or push was made.

The live waitlist was first frozen using maintenance deployment
`dpl_4pmMLdjyuhDfZcqRRU2SsWXy8bUt`. Public aliases returned 503 (or redirected to
the canonical domain), while other deployment aliases remained protected by Vercel.
The Marketplace page continued returning 200. There were no stored sessions or
used challenges, and the newest source rate write was already over one hour old;
therefore old challenges and rate windows had expired without an additional hour
of downtime. Final snapshot: `.migration-private/cutover-final-20261204-01`.

Final import and verification preserved the single original registration exactly.
The candidate was built without assigning domains, passed a readiness check, then
was promoted. The temporary automation bypass created by Vercel CLI verification
was revoked afterward; Vercel Authentication remains enabled.

Live checks passed for pages, buyer/seller signup, duplicate rejection, concurrent
create-only writes, consent, unsubscribe, origin checks, rate limiting, existing
admin login, secure cookies, dashboard, filters, CSV export and logout. Three
clearly labeled `@example.com` test registrations remain UNSUBSCRIBED for audit;
their identifiers are in the ignored `.migration-private/cutover-live-*.json` report.
No emails were sent and no original registration was changed.

Post-cutover verification confirmed all 4 Blob objects match their backup checksums,
the original registration is identical in Supabase, and the 3 test records are
unsubscribed (4 Supabase registrations total at verification time).

IMPORTANT: Supabase is now authoritative and has accepted writes. Do not promote
an old Blob deployment or rerun snapshot imports as a rollback. Freeze both sides,
back up Supabase, reconcile newer registrations and unsubscribe preferences into
Blob under explicit approval, and verify before switching back. Keep the source
store and variables intact during the monitoring window. Review/commit the local
changes separately before future Git-triggered deployments so an older checkout
does not restore the Blob-only implementation.

The sections below retain the preparation history and operator procedures.

Status (December 4, 2026): approved migrations APPLIED; registration copy STAGED.
The public key, server key and verified-TLS database connection target the same
marketplace project (`numdnllmjjklhmuajynq`). The supplied connection string's
surrounding password-placeholder brackets were removed locally after verifying
the correction. The actual database password and admin credentials were not changed.
Both SQL migrations were applied transactionally; their recorded SHA256 checksums
were verified on rerun. All six buckets and the restrictive storage policy exist.
Bucket privacy/MIME/size settings and anonymous upload rejection were verified.
No probe objects were created.

Latest full local backup: `.migration-private/approved-preflight-20261204-03`,
4 objects: 1 active buyer registration and 3 rate-limit records. One registration
was copied create-only to Supabase and verified field-for-field against the source,
including original IDs, signup/consent timestamps, consent text and unsubscribe state.
A second staged import passed without duplicates. Transient records remain archived
in the full snapshot and in Blob, not reactivated in Supabase.

Hosted rollback-only tests passed: anon/authenticated denial, RLS, storage policy,
buyer/seller registration, duplicates, unsubscribe, consent, filters, CSV and rate
limiting. The existing admin password, secure cookie attributes, dashboard route,
role filters, authenticated CSV and logout passed against a temporary local website
connected to hosted Supabase. No test registrations were retained. Only temporary
login rate counters were persisted in the new state table; they expire normally.
Production remains on Blob. No deployment, deletion of existing data or traffic switch.

Use `scripts/apply-marketplace-migrations.mjs <env-file> <temporary-pg-driver-path>
check|apply <approved-project-ref>` for database execution. It verifies project
matching and TLS, records SQL checksums in a private audit schema, and applies each
migration transactionally. `scripts/test-marketplace-storage.ts <env-file>
<approved-project-host>` checks hosted bucket settings and anonymous upload denial.
The custom migration ledger must be reconciled with any future Supabase CLI migration
history before adopting CLI database pushes; do not blindly reapply the SQL.

The `stage` mode is an initial, create-only copy while Blob remains live. It validates
the source both before and after the copy but is NOT authorization or proof of a
safe cutover. `import` still requires a verified write freeze. Before switching,
take another final snapshot and run `import` and `verify`; stop for manual review if
an existing staged row differs (especially unsubscribe preferences). Do not set the
freeze acknowledgement merely to bypass this gate.

Hosted verification commands (driver path points to the temporary operator install):

```powershell
npx tsx scripts/test-hosted-marketplace.mjs .env.migration.local PG_DRIVER_PATH numdnllmjjklhmuajynq
npx tsx scripts/test-marketplace-admin-local.mjs .env.migration.local
npx tsx scripts/test-marketplace-storage.ts .env.migration.local numdnllmjjklhmuajynq.supabase.co
```

The first rolls back its synthetic database writes. The second starts/stops a local
server, uses the unchanged admin password, and logs out its own newly created session.
It never submits signup/unsubscribe actions for real customers. No fixture documents
were uploaded; real private-file downloads and future seller upload/review workflows
must be tested with approved fixtures when those features are implemented.

## Inventory (read-only, December 4, 2026)

The connected production store contains 4 objects, 466 bytes: 1 active buyer
registration and 3 rate counters. There are no seller registrations, images or
other files in this store at inspection time. Counts can change while live.
This inventory covers the store referenced by the website's production Blob token,
not every store in the Vercel account. Check that Preview/other deployments do not
point at a different store before approving cutover.

- `lib/waitlist/server.ts` is the only application file importing `@vercel/blob`.
  It reads/writes registration JSON, admin sessions, rate counters and used challenges.
- `lib/waitlist/core.ts` depends on atomic create and compare-and-swap semantics.
- Routes affected: `/api/marketplace-waitlist` (GET/POST),
  `/api/marketplace-waitlist/unsubscribe` (POST),
  `/api/admin/marketplace-waitlist` (GET), `/export` (GET), `/session` (POST/DELETE).
- Features: buyer/seller signup, deduplication by email AND role, consent retention,
  unsubscribe, spam protection, login throttling, expiring admin sessions, dashboard
  search/filter/pagination and CSV export. The interface remains unchanged.
- Dependencies: `@vercel/blob -> @vercel/oidc -> @vercel/cli-exec -> execa -> cross-spawn`.
  Blob stays installed for the current backend, source export and rollback window.
  ESLint independently uses cross-spawn. The prior security fix is preserved.
- `scripts/test-waitlist-live.mjs` and `test-waitlist-concurrency.mjs` operate on a
  deployed preview and persist test records. Their Blob labels are historical.
- `docs/marketplace-waitlist.md` describes the currently active Blob deployment.
- `components/waitlist/Admin.tsx` uses browser `Response.blob()` for CSV downloads;
  that is NOT Vercel Blob and must remain.
- Website images live under `public/images` (38 files at inspection), not Blob.
  They remain unchanged. No image URLs need migrating and no file uploads currently
  exist. Moving repository assets to a new CDN would be an unrelated behavior change.

## Replacement and authorization

Set `WAITLIST_STORAGE=supabase` only after verified cutover. Unset or `blob` retains
the existing backend. Unknown values fail closed. There is no automatic fallback
from Supabase to Blob, which would split registrations between stores.

`202612040001_waitlist.sql` creates two private RLS-enabled tables:

- `marketplace_waitlist_registrations`: lossless JSONB records with generated,
  queryable columns for identity, role, email, business information, signup/consent
  timestamps and unsubscribe status; unique `(role,email)` and stable original ID.
- `marketplace_waitlist_state`: short-lived counters/challenges/sessions with expiry
  and a version UUID. Expired rows are not readable; arrange daily deletion of only
  expired rows in this NEW table through an operator job when activated.

Four service-role-only RPCs implement reads, atomic create/conditional update,
keyset pagination and session deletion. The runtime deletion RPC cannot delete
registrations. Existing challenge signatures and unsubscribe links retain their
meaning because `WAITLIST_DATA_SECRET` and registration IDs MUST NOT change.

No anonymous/authenticated table grants or RPC grants are provided. Existing admin
password checks, same-origin checks, HttpOnly secure cookies, credential-version
binding, one-hour sessions and server-side endpoint authorization remain in place.
The server secret bypasses RLS: it must never reach client components, logs or Git.

## Storage preparation

`202612040002_storage_guard.sql` adds a restrictive policy denying anon/authenticated
access to reserved buckets, even if another permissive policy is added. Storage
bucket creation is done through the Storage API, not direct metadata-table writes.

| Bucket | Download access | Limit | Types |
| --- | --- | --- | --- |
| website-assets | Public, approved assets only | 10 MiB | PNG/JPEG/WebP/AVIF/GIF |
| marketplace-product-images | Public, approved assets only | 10 MiB | PNG/JPEG/WebP/AVIF |
| business-logos | Public, approved assets only | 5 MiB | PNG/JPEG/WebP/AVIF |
| storefront-banners | Public, approved assets only | 10 MiB | PNG/JPEG/WebP/AVIF |
| seller-documents | Private | 10 MiB | PDF/PNG/JPEG |
| pending-uploads | Private | 10 MiB | PDF/PNG/JPEG/WebP/AVIF |

Public means ANYONE with an asset URL can download it. Only privileged server
operations may write or publish. No seller uploads, signed URLs or new interfaces
are enabled yet. Future upload development must authenticate the seller, validate
ownership, sniff file contents, scan documents, enforce quotas and keep all pending
material private until review. Never place pending documents in a public bucket.
SVG/HTML/script uploads are not allowed. Private signed URLs should only be minted
after admin/owner authorization with short expiries; no such endpoint exists now.

## Manual configuration required (after approval)

1. Confirm the project hostname belongs to **melon-marketplace**, not the mobile app.
2. Supply `MARKETPLACE_SUPABASE_SECRET_KEY` (a project `sb_secret_...` key) in a
   protected ignored environment file and later Vercel server environments. Do not
   paste it into chat or use a `NEXT_PUBLIC_` name. Existing public keys cannot do
   this migration. Preserve all existing waitlist admin/data-secret variables.
3. Use a separate disposable database/store for preview integration tests. Preview
   must not mutate production registrations. Existing live scripts write records.
4. Review and approve this plan, both SQL files and the exact target project.
5. Apply the two migrations once through the project's migration tooling/SQL editor
   and record them as applied. The migration scripts deliberately fail on existing
   conflicting schema instead of overwriting it. Do not rerun CREATE migrations.
6. Check Supabase global upload limit is at least 10 MiB, then run:

```powershell
npx tsx scripts/prepare-marketplace-storage.ts .env.migration.local check APPROVED_PROJECT_HOST
npx tsx scripts/prepare-marketplace-storage.ts .env.migration.local apply APPROVED_PROJECT_HOST
```

The bucket script is idempotent: matching buckets are verified, missing ones are
created only in apply mode, conflicting configuration stops without changing it.

## Data migration and verification

The `.env.migration.local` file must combine the original Blob token/data secret and
the separate marketplace URL/public/server keys. Keep it ignored. Snapshots are
written only to `.migration-private/`, excluded from Git AND Vercel packaging.
Restrict this folder to your Windows account; store an encrypted offline backup.
It contains private customer records and possibly session hashes; do not share it.

1. Before any cutover, take a read-only snapshot with a unique name:

```powershell
npx tsx scripts/migrate-waitlist.ts .env.migration.local snapshot preflight-001
```

This exports ALL Blob objects in known namespaces with byte-level SHA256 checksums.
Unknown files stop the process for classification rather than being skipped or
published. No files were found in the current inventory. If a future inventory finds
files, extend this plan with explicit source-to-bucket mapping, privacy review,
byte-checksum verification and no-overwrite upload before continuing.

2. For final cutover, schedule a short maintenance window. Freeze ALL writers,
   including production and preview deployments, signup, unsubscribe, login/session
   and GET challenge requests. The prepared `WAITLIST_MAINTENANCE=true` gate supports
   this once deployed with approval. Drain in-flight requests; confirm older deployment
   URLs and scripts cannot write. A flag in your local terminal alone is NOT a freeze.
3. Take a NEW final snapshot while frozen. Confirm its count against Blob and admin
   CSV, including every consent/unsubscribe field. Preserve the previous backup.
4. Set `WAITLIST_MIGRATION_WRITES_FROZEN=true` in the local migration environment only
   after this freeze is independently confirmed. With explicit transfer approval:

```powershell
npx tsx scripts/migrate-waitlist.ts .env.migration.local import final-001 APPROVED_PROJECT_HOST
npx tsx scripts/migrate-waitlist.ts .env.migration.local verify final-001 APPROVED_PROJECT_HOST
```

The importer verifies checksums and original HMAC identity, checks the current Blob
registrations before AND after import, creates only missing records, verifies exact
field equality and exact counts, and rejects divergent or unexpected destination
records. It is rerunnable after partial failure: matching rows are skipped. It never
upserts, overwrites, deletes or silently merges registrations. Resolve conflicts by
review, never by deleting either side. No dual writes are used.

Transient rate/challenge/session data is preserved in the private full snapshot, not
reactivated in Supabase. Invalidate old sessions and refresh forms at cutover; wait
at least one hour after freezing so old challenges and admin sessions expire before
unfreezing. This also drains the 15-minute rate windows. All persistent registration,
consent and unsubscribe data is retained exactly. Approve this deliberate transient
state reset as part of the plan.

5. Verify anonymous and ordinary authenticated access cannot read tables/RPCs/private
   buckets. Confirm bucket limits. In an isolated preview run full signup, duplicate,
   concurrent signup, unsubscribe, admin login/logout/denial, filtering and CSV tests.
6. Approve deployment separately. Select Supabase, run read-only admin comparisons
   while frozen, then unfreeze only after checks pass. Do not remove old variables,
   SDK or the Blob store during this window. No emails are sent by migration.

## Rollback

Before enabling writes on Supabase: freeze, select `WAITLIST_STORAGE=blob`, verify
the original snapshot still matches Blob, invalidate sessions, then reopen. Leave
the new tables intact for diagnosis; never drop them to roll back.

After Supabase accepts ANY writes: DO NOT simply toggle back (that loses newer
signups or unsubscribe choices). Freeze both backends and export ALL destination
registrations plus consent/unsubscribe fields to a new private backup. Compare by
stable ID and `(role,email)` against Blob. With separate approval, copy new records
using create-only writes and reconcile changed unsubscribe status using Blob ETag
conditional writes; never reactivate an unsubscribed person. Preserve original signup
and consent timestamps. Abort on other conflicts. Verify equality, counts and CSV
before switching. A reverse merge is intentionally an operator-reviewed step, not
an automatic destructive rollback script. Retain both stores until reconciliation.

Only after a successful monitoring/backup window and explicit approval should we
remove the Blob adapter/package/env variables and eventually delete the Blob store.

## Local verification

```powershell
npx tsx --test tests/marketplace-supabase.test.ts tests/waitlist.test.ts tests/waitlist-supabase.test.ts
npm run lint
npm run build
```

`scripts/test-marketplace-migration.mjs` runs both SQL migrations in a temporary
PGlite PostgreSQL engine (installed outside the website), checking data preservation,
deduplication, stale/concurrent writes, expiry, logout, registration-delete rejection,
table/RPC permissions and restrictive storage policy behavior. Pass the absolute
path to the temporary `@electric-sql/pglite/dist/index.js` as its argument.
This is a local SQL test, NOT proof of hosted Storage API or deployment behavior.
Hosted migration/import/storage tests remain pending your approval and secret key.

References: https://supabase.com/docs/guides/storage/security/access-control
and https://supabase.com/docs/guides/storage/buckets/fundamentals
