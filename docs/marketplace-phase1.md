# Marketplace Phase 1: local implementation and release review

## Scope and current state

Local work only. No hosted migration, account creation, customer-data transfer,
secret rotation, commit, push or deployment is part of this change. The mobile
app and its `/auth/callback` deep-link route remain unchanged. Existing customer
and historical business waitlist registrations, consent, unsubscribe and CSV
handling remain in the existing Supabase-backed waitlist implementation.

`MARKETPLACE_SELLER_ENABLED` defaults to false. It controls the new seller entry
points, backend and replacement of the Seller waitlist choice with Become a
Seller. Keep it false until the approval workflow, authentication and release
checks below have passed. This is not a mock signup form: unavailable services
return an explicit error and never report a successful save.

## Pages and behavior

- `/marketplace`: existing content, mascot and navigation retained. Adds a small
  CA/CAD or US/USD selector. A same-origin, uncached endpoint suggests a country
  from Vercel's approximate country header, only when actually running on Vercel.
  No IP or location is stored. Unsupported locations get a manual choice.
  Manual choice is persisted locally and synchronized with the buyer waitlist.
  Existing waitlist storage values `Canada` and `US` are not rewritten.
- `/sell`: introductory offer, proposed pricing (explicitly not finalized per
  currency), commission, seller-managed fulfillment and application terms.
- `/seller/register`, `/seller/login`, `/seller/forgot-password`,
  `/seller/reset-password`, `/seller/confirm`: Supabase email/password auth,
  verification, resend, recovery, restricted callback destinations and logout.
- `/seller/apply`: four application steps after account creation. Draft saving,
  private optional logo, self-reported certifications, separate registration
  country and shipping countries, review and versioned consent.
- `/seller/application-status`: all seven statuses and administrator feedback.
- `/seller/dashboard`: server checks the business's current approved state on
  every request. Overview, read-only profile, membership and password settings;
  future storefront/products/orders/analytics/payment items are unavailable.
- `/admin/marketplace-waitlist`: same URL, same login and existing session system.
  Adds business review and marketplace settings beside existing waitlist tools.
  Review includes optimistic concurrency, reasons for rejection/suspension/
  information requests, search, country/status filters, pagination and audit log.

All existing website navigation and unrelated page layouts are retained.

## New migration

Review `supabase/migrations/202612040003_marketplace_phase1.sql`. It adds:

- `marketplace_profiles`: verified account profile, no editable role attribute.
- `marketplace_applications`: owner, private details, status, logo pointer,
  optimistic version, submission/approval times and terms consent.
- `marketplace_businesses`: approved owner identity and current access state.
- `marketplace_memberships`: prelaunch/free status, free dates, extension fields,
  future subscription reference; paid automatic enrollment is prohibited.
- `marketplace_settings`: independent country/currency settings, nullable draft
  billing amounts, 200 basis-point commission, three-month free period, launch.
- `marketplace_admin_events`: private decision/settings audit records.
- `marketplace_storefronts`, `marketplace_products`,
  `marketplace_product_markets`: locked foundations only. No purchasing or
  publication APIs. Explicit CAD/CA and USD/US checks; no conversion.

Every new table enables RLS. Authenticated sellers can only select their own
profile, application, business and membership. They have no direct insert,
update, delete, approval, settings or private-audit privileges. Server-only
functions save applications, review them transactionally and update settings.
Only `service_role` may execute these functions. The website verifies the
seller through `auth.getUser()` and confirmed email before a write; admin routes
use the existing server-verified admin session before privileged operations.

No existing waitlist table, RPC, storage bucket or policy is changed. Seller
logo processing uses the private `pending-uploads` bucket. Existing restrictive
storage policy continues to deny direct client access. The server bounds upload
bytes to 4 MiB, decodes only PNG/JPEG/WebP (16M pixel limit), strips metadata,
normalizes to a maximum 1600px PNG and assigns an immutable random path. Signed
read URLs expire in 60 seconds and require ownership or administrator access.
Logos remain private even after approval. SVG and animated images are rejected.
Failed concurrent pointer updates can leave a private orphan; do not delete
these automatically until a separate retention/cleanup policy is approved.

`sharp` 0.35.5 was already installed by Next.js; it is now an explicit pinned
dependency for safe server-side image decoding. No package version was upgraded.

## Membership behavior

Prices start null and `pricing_approved=false` for both countries. Draft values
can be configured but are never billed. The proposed $4.99/month and $34.99/year
are not assigned to CAD or USD until approved. No Stripe calls or payment data.

Approval creates a business and membership atomically. With no commercial
launch date, free commercial dates remain null. Setting launch fills dates for
existing memberships; approvals afterward use the later of launch and first
approval, plus the configured number of calendar months. Reapproval never
restarts the benefit. Existing free periods are not shortened when defaults
change. Launch cannot be casually changed after being established. Extension
fields are reserved for a future audited administrative procedure; there is no
automatic subscription at expiration. Membership state refresh and paid access
enforcement must be implemented before commercial launch, not in pre-launch.

## Manual Supabase configuration (after approval)

1. Verify the URL, publishable key, secret key and migration connection all point
   exclusively to `melon-marketplace`, never the mobile app project.
2. Review/apply migration 003 with the existing checksum migration tooling. The
   runner requires an extra final argument `phase1-approved` to include it;
   old commands continue to apply only the original two migrations. Run
   its schema/privilege checks first in an isolated local database. Confirm the
   service role can read `auth.users.email_confirmed_at`, which the save function
   checks. Do not weaken client grants to make a test pass.
3. Enable email/password auth and **require email confirmation**. Set password
   length to at least 12, rate limits, custom SMTP and abuse controls. Confirm
   provider limits and deliverability. The website adds an IP rate limit and
   honeypot but Supabase Auth is publicly reachable and needs its own controls.
4. Set the approved canonical site URL and exact seller callback allowlist, e.g.
   `https://www.themelon.app/seller/confirm` and the recovery `?next=reset`
   variant. Explicitly add approved local test origins; avoid wildcard previews.
5. Prefer token-hash templates that work across devices:
   signup link `{{ .SiteURL }}/seller/confirm?token_hash={{ .TokenHash }}&type=signup`
   and recovery link ending `&type=recovery`. The handler also accepts PKCE
   codes from standard Supabase email redirects. Test both desired flows before
   enabling public registration. Do not change the mobile project's templates.
6. Have the seller application terms and existing privacy notice reviewed for
   the new private business data, retention and IP-derived country suggestion.
   Commercial terms must be separate and accepted before selling begins.

## Release blockers: security and preview isolation

Follow `security-rotation-and-rollback.md` before production release. Rotation
has NOT been performed here. In particular, do not blindly replace
`WAITLIST_DATA_SECRET`: record identifiers and unsubscribe tokens depend on it.
First implement and review the documented compatibility transition. Rotate
exposed admin and Blob credentials without resetting admin access or deleting
the rollback store.

The seller backend refuses preview operation unless
`MARKETPLACE_PREVIEW_ISOLATED=true`. This flag is an operator assertion, NOT
isolation itself. Keep it false until previews have no production customer-data
or production admin credentials. With the instruction not to create another
hosted project, keep previews disabled or use an isolated local Supabase stack;
do not point public previews at production and claim them to be isolated.
Existing preview waitlist credentials also need the separate remediation in
the rotation guide. No Vercel environment values were changed in this phase.

Only after security, hosted QA and owner approval: apply migration 003, configure
email, verify private buckets, and set `MARKETPLACE_SELLER_ENABLED=true` on the
approved environment. Rebuild, because the public marketplace/sell pages are
prerendered using the feature flag. Keep `WAITLIST_STORAGE=supabase` explicit.

## Verification and limitations

Latest local results (December 4, 2026):

- 28 automated tests passed, including simulated-provider authentication flows,
  input validation, image sanitization and all existing waitlist tests.
- In-memory PostgreSQL migration/security suite passed.
- Desktop 1440px and mobile 390px component interaction tests passed. Real local
  `/sell`, `/seller/register`, `/marketplace` pages also passed width and asset
  loading checks after scrolling to load the existing lazy footer images.
- Anonymous local admin/application API calls returned 401; the seller dashboard
  redirected to login. No authenticated hosted flows were attempted.
- Lint and production build passed. Git safety scan found no private credentials
  or customer data in eligible files.
- Production dependency audit: zero reported vulnerabilities. Full development
  audit: 11 existing findings (2 low, 7 moderate, 2 high), primarily lint-tool
  dependencies. No unrelated dependency upgrades or force fixes were performed.

Local preview: `http://127.0.0.1:3105/sell`. It runs with a dummy project URL and
without private credentials, so it is for design review, not real signups.
The full application/admin screenshots use synthetic fixtures and are available
under `.migration-private/phase1-ui`. Starting Next's development server also
generates `AGENTS.md` and updates `next-env.d.ts` to its development type paths.

Automated commands:

```text
npx tsx --test tests/*.test.ts
node scripts/test-marketplace-phase1-db.mjs <local-pglite-dist/index.js>
node scripts/test-marketplace-ui.mjs <playwright-module-path> [chrome-executable]
npm run lint
npm run build
node scripts/audit-git-safety.mjs
```

The database script creates a new in-memory PostgreSQL database with a minimal
Supabase auth-role fixture. It verifies migration execution, verified account
checks, draft saves, submission/consent, version conflicts, owner-only reads,
direct write and self-approval denial, approval/rejection/suspension, country
currency settings and membership dates. It never loads an environment file.

Browser component tests use explicit mock API responses and synthetic
`example.com` records. They test form interactions, country persistence,
desktop/mobile overflow and generate screenshots under the ignored directory
`.migration-private/phase1-ui`. They are NOT proof of hosted auth/email delivery.

Hosted registration, email delivery, cross-device verification, expired/reused
recovery links, refresh/logout, actual storage signing and end-to-end admin
authorization must be verified after migrations/configuration are approved.
No real seller or test account was created in hosted Supabase. Docker is not
installed here, so a full local Supabase Auth/Storage stack was not available.

## Interactive local review

The navigable demo runs at `http://127.0.0.1:3106`, started with
`node scripts/preview-marketplace.mjs 3106` after a local build. It reuses the
actual account/application/admin forms and the extracted seller dashboard view.
Registration in this explicitly labelled demo asks for no password and creates
only a temporary sample profile. Draft saving, submission, admin decisions,
status and dashboard navigation work against an in-memory local HTTP server.
No environment file is loaded, no Supabase client is imported and no email is
sent. Restarting the demo or selecting Reset demo data clears its sample state.
Use sample details only. It binds exclusively to 127.0.0.1, validates Host and
mutation Origin, and refuses to start in Vercel or production mode. No real
seller/admin authorization endpoint has been weakened to allow demo access.

`scripts/test-marketplace-demo.mjs` verifies the complete demo journey, mobile
navigation, absence of external network requests and cross-origin write denial.
The normal local seller pages show a demo link only in development when using
the dummy local project URL. Production pages do not show that link.

## Safe rollback procedure

Before launch, keep the seller flag off to preserve the current waitlist CTA.
After an approved release, disabling the flag and rebuilding stops seller writes
and restores the previous business waitlist entry without deleting any seller
or waitlist data. Keep the additive Phase 1 tables intact for investigation.
This does not switch the waitlist back to Blob. For a full storage rollback,
follow the existing final-sync/maintenance procedure, not a stale deployment
alias. Never restore an exposed authentication or waitlist secret.

## References

- Supabase SSR clients and verified server identity:
  https://supabase.com/docs/guides/auth/server-side/creating-a-client
- Supabase Next.js email confirmation example:
  https://supabase.com/docs/guides/getting-started/tutorials/with-nextjs
