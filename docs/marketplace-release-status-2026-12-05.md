# Marketplace release status - December 5, 2026

## Deployment gate

Not launched. No commit or push. The public domain still serves security-only
deployment `dpl_BTUmrZbY5om6RAh4gKrHcR7BCwPq`.

The owner declined an additional isolated Supabase project. Testing uses the
existing marketplace database with rollback-only SQL checks and a Vercel-protected
candidate. This is NOT isolated infrastructure. The mobile application and its
database have not been accessed or changed.

Protected candidate: `dpl_AirGbNFrSf35qDjggM5hqQmC1kFn`,
https://melonwebsite-fxy9etjau-okmenalis-projects.vercel.app . It was built with
seller features enabled only for that deployment and with live-domain assignment
skipped. Public seller registration remains absent. Do not promote until all gates
below pass. No Melon business account or products have been created.

## Completed

- Official PostgreSQL 17.12 portable tools downloaded from the vendor and SHA256
  verified. Encrypted logical backup covers all 40 existing tables in public, auth,
  storage and marketplace_migration_audit schemas, including schema definitions,
  policies, data and grants in the archive. It is not a cluster-global roles or
  Supabase dashboard/SMTP configuration export.
- Backup decrypted and fully restored into disposable loopback-only PostgreSQL;
  all 40 table counts and row hashes matched. Restore used local role stubs and
  skipped original ownership/grants; hosted permissions were tested separately.
  Temporary local servers were stopped and plaintext restore copies removed.
- Auth had zero users and Storage had zero files; Storage metadata is included and
  the empty object inventory was checked again. Seven existing waitlist records
  were preserved. Backup and DPAPI-protected key remain in the ignored, ACL-restricted
  `.migration-private/release-pre-migrations-20261205-01` folder.
- Reviewed and applied migrations 003, 004 and 005 in order. Checksums of 001, 002
  and 006 verified. No business/product seed records were added.
- Hosted testing found service_role cannot SELECT auth.users. Migration 007 fixes
  the verified-account application function with SECURITY DEFINER and an empty
  search_path, preserving qualified references and service-only EXECUTE. No Auth
  table grants were added for browser/API roles. Migration applied and retested.
- Hosted transaction-only tests pass for verified-only application creation,
  approval, publication, draft/public snapshot separation, cross-business RLS,
  asset ownership, administrator RPC restrictions, CA/US visibility and zero-stock
  product visibility. Synthetic rows were rolled back and waitlist checksum verified.
- Hosted waitlist regression passes for consent, duplicates, unsubscribe, CSV,
  rate limiting and v2 rotation compatibility, with all test writes rolled back.
- Protected candidate smoke tests pass for public/auth pages, unauthenticated API
  denial, existing admin login, CSV export, logout and cross-origin rejection.
- Paid pricing remains unapproved, launch dates are NULL, memberships remain
  prelaunch, and checkout/payment/demo endpoints are absent. No countdown started.
- 40 unit tests, four local database suites and six browser regression suites pass.
  The initial browser run used a stale local demo bundle; restarting that local-only
  server from current source resolved it. Final local demo reset to an empty market.
- TypeScript passes; hosted production build passes; dependency audit is zero.

## Email test checkpoint

The owner corrected the test inbox to `support+marketplace@themelon.app`.
The two mistakenly created `@melon.app` test identities were matched by their saved
IDs and test metadata and disabled (not deleted). No other accounts were changed.
A fresh registration for the corrected address succeeded through the protected
candidate; its verification email was requested and unverified login/access were
rejected. Actual inbox delivery and verification remain pending. Only this corrected
address is authorized now; a second distinct test address still needs confirmation.

Historical checkpoint before the address correction:

The owner confirmed the temporary redirect URLs and email templates were saved.
Both approved support inbox aliases were then registered through the protected
candidate's real `/api/seller/auth` endpoint. Both Auth records exist and remain
unverified at the current checkpoint. Password login and protected application
access both returned 401 before verification. No administrator autoconfirm was used.
Inbox delivery and user-driven callback completion remain pending; an accepted
registration request is not proof of delivery. Test passwords/cookies are retained
only in the ACL-restricted, ignored `marketplace-release-testing/auth-accounts.json`.
No application, business, storefront or product has been created for these accounts.

## Callback configuration reference

The owner reports SMTP, verification and candidate-compatible templates configured.
Actual inbox delivery and verification still need to be demonstrated.

In the marketplace project only, retain the production Site URL and four production
redirects and add:

```
https://melonwebsite-fxy9etjau-okmenalis-projects.vercel.app/seller/confirm
https://melonwebsite-fxy9etjau-okmenalis-projects.vercel.app/seller/confirm?next=reset
```

Use `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=signup` for the
confirmation button and `{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=recovery`
for password recovery. The current recovery request always includes `?next=reset`.
Do not substitute the mobile app's callback. Remove the temporary candidate URLs
after testing and release. No private link or token should be pasted into chat.

## Remaining release tests

Use `support+marketplace@themelon.app` for the active test. The earlier two wrong-domain
accounts are disabled and must not be reused. Confirm a second distinct controlled
address with the owner before creating another identity:

1. Register both labeled test sellers through the protected candidate. Prove real
   delivery and unverified-login denial, then user-driven email verification.
2. Test login, recovery delivery, password update, expired/reused links, logout and
   session revocation through actual hosted endpoints, not administrator autoconfirm.
3. Complete application/admin approval/storefront/image-upload/product-publication
   workflows with both identities. Verify RLS and cross-business API/storage denial
   with real user sessions and anonymous requests. Archive/suspend only newly created
   test listings before release, preserving all original data.
4. Verify actual image bytes, pending/private object denial, published image access,
   CA/US pricing, Coming Soon behavior and the customer waitlist through hosted UI.
5. Rerun regression, secret scan, build and live protection checks. Revoke temporary
   automation bypasses. Back up again before final release.
6. Review and commit only sanitized implementation; preserve current admin secrets,
   waitlist v2 keys and production Supabase settings. Git push may deploy, so prepare
   production feature flags and verify all gates BEFORE pushing. Keep paid features,
   countdown and demo disabled. Verify public domain after launch.

The current release must remain blocked until these real-email and hosted workflow
checks pass. Existing backups, Blob store and rotated rollback credential remain.

## Latest protected candidate checkpoint

- Candidate: `https://melonwebsite-lm2s3hewk-okmenalis-projects.vercel.app`, deployment
  `dpl_AW3zwKqYpACejVdmjVxzQdyk7LZW`. Unpromoted; public domains remain unchanged.
- Owner confirmed real email recovery and successful new-password login for test A
  on the preceding password-fix candidate. Test B verified and automated password
  change/new login/old-password denial passed. The owner's password is not retained.
- Test B hosted API workflow passed draft, consent rejection, submission, admin
  approval, PNG upload, private media denial, product/storefront publication and
  Canada-only product visibility. Test listings were archived, not deleted.
- Invalid SVG uploads were rejected but incorrectly returned 503. Fixed to 422;
  hosted validation retest passed on the latest candidate.
- Hosted transactional RLS/cross-business/approval/publication/country tests passed.
  Hosted waitlist consent, duplicate, unsubscribe, CSV, rate and rotation tests passed;
  synthetic waitlist writes were rolled back.
- 43 unit tests, lint, production build/type checking and full dependency audit passed.
- Encrypted backup `release-after-hosted-tests-20261205-01`: 55 tables, 4 Auth users,
  7 waitlist registrations, 1 encrypted Storage object. Local restore matched all
  table counts/checksums. Object decryption and repeated-source checksum passed.
- Still required: two-real-session cross-business API/browser checks, browser-level
  image/publication/Coming Soon checks, recovery-link replay/session checks, final
  sanitized Git review and Auth dashboard configuration backup. Do not promote yet.

## December 6 browser checks and requested changes

### Coming Soon release gate update

### Phase 4 preparation checkpoint

- Owner confirmed private Auth settings backup saved.
- Fresh encrypted backup phase4-prelaunch-20261206-01: 55 tables, four Auth
  users, seven waitlist registrations and one Storage object; full restore counts
  and checksums matched. Created before migration 008 and new Coming Soon fixture.
- Migration 008 permanently applied after local/hosted rollback tests, recovery and
  approved-seller isolation passed. Previous migration checksums verified.
- Candidate https://melonwebsite-ijf9pof38-okmenalis-projects.vercel.app
  (dpl_FTBKANc5kGD2bEbWuBDEAV2e8MTR) includes corrected admin email and latest code;
  protected, skip-domain, NOT promoted. Public stays on email-correction release
  dpl_CFFH3nPoCKLkWbFCoywWRmxcHaa5.
- Hosted Coming Soon test passed price/compare-price redaction, CA-only visibility,
  rendered hidden-price label, server-side blur despite blur=false query, clear
  owner image and archive denial. New fixture product archived, uploaded fixture
  asset retained privately pending final cleanup. Evidence in ignored private folder.
- Protected Chrome marketplace rendering observed. 45 unit tests and dependency
  audit passed again. Temporary automation bypass revoked after checks.
- Still required before public promotion: final test-account/asset cleanup and
  post-cleanup backup, temporary redirect removal, final visual checks and sanitized
  commit/push review. No payments, countdown or checkout activated.

- First seller test application submitted in Chrome with explicit owner consent,
  approved through existing authenticated admin API, and approved Seller Central
  observed. Saved owner-only draft through UI. Approved A could not access B's
  private image. Approved B API session could not read, overwrite or archive A's
  draft; complete original row comparison was unchanged.
- Updated candidate: https://melonwebsite-ltxwky9fy-okmenalis-projects.vercel.app
  (dpl_97rgewY3euu4nthVHXqswrFEQYMf). Built with skip-domain, not promoted.
  Includes Coming Soon controls, three-image cap and planned-price wording.
  Candidate smoke/admin/export/CSRF/disabled commerce checks passed. Public seller
  registration remains disabled. Migration 008 still NOT permanently applied.
- Remaining gates: latest candidate Coming Soon hosted visual/end-to-end checks,
  Auth settings backup confirmation, cleanup/final backup and sanitized release review.

- Hosted recovery callback first-use, replay rejection, tampered-token rejection,
  no-store and no-referrer checks passed using a provider-generated token for the
  already-verified second test seller. Passwords were unchanged; this was not a new
  email-delivery test. Prior user-confirmed delivery remains separate evidence.
- Hosted seller logout and copied-session denial passed. Protected candidate admin
  login/export, anonymous authorization denial, CSRF and disabled commerce checks
  passed again. Temporary automation bypass revoked after testing.
- Chrome's previously open dashboard was stale: a fresh protected request correctly
  rejected its ended session. First seller sign-in is requested for remaining UI checks.

- Added Coming Soon, hidden-price and optional server-rendered image blur controls.
  Membership and commission pricing are explicitly planned, not active billing.
- Migration 008 passed local browsing tests and a hosted transaction that was
  rolled back. It has NOT been permanently applied; do not deploy its dependent UI yet.
- 45 unit tests passed, including pixel-level blur verification. Hosted waitlist
  duplicate, consent, unsubscribe, CSV, rate limiting and retired-token checks passed.
- Application and catalog SQL suites passed ownership, RLS, approval, suspension,
  private storage, concurrency and country checks. Git scan found zero sensitive findings.
- Backup release-before-coming-soon-20261206-01 contains 55 tables, four Auth
  accounts, seven registrations and one encrypted Storage object. Restore matched
  every table count and checksum.
- Still required: Auth dashboard configuration backup confirmation, two approved
  real-session write-isolation checks, recovery replay/session checks, latest UI and
  hosted image-route verification, final cleanup and release review. Keep production
  unchanged, purchasing disabled and migration 008 unapplied until all gates pass.

- Observed test A sign in in Chrome; unapproved catalog and admin access denied.
  Test B's private image returned "Image unavailable" to A. Browser sign-out
  then protected application access correctly returned an authentication error.
- Observed test B's approved dashboard and the same private image rendering for
  its owner. These checks do not replace approved-to-approved write-isolation tests.
- Product image UI and server schema now cap images at three. Public gallery
  already supports selecting multiple images. Three accepted/four rejected unit
  coverage added. Storefront product ordering and featured-product checkboxes
  removed without deleting existing saved associations or test records.
- Owner requested carrier/company and tracking number per customer order,
  visible only to that order's customer, with seller edits restricted to the owning
  business. Not implemented: orders, customer order access and fulfillment storage
  do not yet exist. Do not misrepresent product-level fields as shipment tracking.
  Checkout, payments and paid membership remain disabled.
- New image/UI changes require protected deployment and visual verification before
  public release. No public promotion or Git push was performed for these changes.
