# Security audit and security-only release - December 5, 2026

## Release decision

The owner separately approved a security-only deployment. It is live on
https://www.themelon.app, deployment `dpl_BTUmrZbY5om6RAh4gKrHcR7BCwPq`.
It was assembled from production baseline
`ee5efaa76f57e5907310acca405ef59cd40702a6` and nine security overlays recorded in
the restricted release manifest. Existing public pages and waitlist were retained.
New seller, catalogue, demo, payment and checkout interfaces were NOT released.
There has been no commit or push of the pending marketplace implementation.

The full marketplace launch remains BLOCKED on the hosted integration gates below.
Passing local or mocked tests is not evidence of real email delivery or complete
hosted seller isolation. This report is not a blanket security certification.

## Findings and remediation

- Compromised Blob credential: owner rotated it at Vercel; the replacement was
  retrieved into a Git-ignored file. Only the Blob value was initially changed in
  the migration environment, preserving Supabase credentials. Old token rejected;
  replacement can read all four objects, with original SHA256 checksums unchanged.
- Compromised admin credential: generated a new random password and compatible
  scrypt hash. Existing admin email retained. Production login and CSV access work;
  old password and previously captured session rejected. Password stored only in
  the restricted local rotation folder and current ignored operator password file.
- Compromised waitlist key: introduced versioned, independent challenge,
  unsubscribe and rate-limit secrets. Existing IDs are preserved. New IDs are
  random; private normalized email/role lookup plus the unique constraint prevents
  duplicates. Old signatures are rejected, not retained indefinitely. Existing
  legacy unsubscribe links explain support recovery. No emails were sent.
- Admin sessions remain opaque, hashed in storage and bound to the current admin
  credential version, with Secure, HttpOnly, SameSite=Strict cookies. New login,
  protected reads, CSV and logout verified on production.
- Preview isolation: production secret bindings removed from nonproduction scope;
  new guards reject production marketplace database and Blob access in Preview,
  including when an isolation flag is incorrectly enabled. A separate Preview
  Supabase project still needs configuring before hosted feature previews.
- Unverified seller login now signs out any provider session before rejection.
  This is tested locally and NOT part of the public security-only deployment.
- Added security headers, including frame protection, MIME sniffing protection and
  restrictive object/base/frame CSP directives. This is not a complete script CSP.
- Dependency audit found 11 tooling advisories (two high, seven moderate, two low).
  Targeted ESLint 9 and transitive lint-package fixes resolved them without a forced
  framework upgrade. Current audit reports zero known advisories. ESLint 9's support
  lifecycle should be addressed in a separately scoped compatibility upgrade.
- Lint now excludes private generated backup/release artifacts. Application source,
  scripts and tests remain in scope.

## Data and hosted changes

Only marketplace project `numdnllmjjklhmuajynq.supabase.co` was used. No mobile app
code, credentials or database was modified.

Applied `202612050006_waitlist_rotation.sql`: private service-role-only lookup.
Existing migrations 001 and 002 remain; 003, 004 and 005 are still unapplied.
Before the change, an encrypted application-table snapshot and relevant database
metadata were backed up and verified. Its key is Windows-user protected. This is
NOT a full PostgreSQL, Auth or Storage-files backup. Blob backups remain separate.

Final verification: four Blob objects unchanged; one original registration matches
its exact backup payload, including consent/unsubscribe fields; seven current
Supabase registrations comprise that original and six unsubscribed audit records
from both cutover test runs. Three of those test records were created during this
security release. No original data deleted, no real signup invented, no marketing
email sent. Tests are explicitly labeled and suppressed from future contact.

Open legacy forms were deliberately invalidated at cutover. Rate counters moved
to the new key namespace, resetting their current window once; live enforcement of
the limit was then verified. No old signing key is accepted in v2 production.

## Verification results

- Unit tests: 40/40 pass, including concurrency, replay, consent preservation,
  revoked signatures, key separation, preview isolation, input validation, malicious
  logo rejection, role/status injection and CSV formula neutralization.
- Isolated database suites: waitlist migration, seller phase 1, catalogue and public
  browsing pass. Hosted waitlist/rotation permission tests pass with transaction
  rollback. Six hosted bucket configurations and anonymous upload rejection pass.
- Browser suites: demo registration/application/approval, seller onboarding,
  catalogue/moderation, country visibility, public browsing/waitlist and empty
  marketplace pass. These use local/demo or mocked data, not real seller email.
- Production checks: public pages, buyer/seller signup, duplicate/concurrent create
  prevention, server validation, origin rejection, rate limiting, unsubscribe,
  admin authorization, role/search filtering, CSV, secure cookie and logout pass.
- Protected candidate: replacement admin login works; old password fails. Temporary
  test-created protection bypasses revoked afterwards; historical URLs protected.
- Live revocation evidence confirms old password, session and waitlist signature
  rejection. Live seller registration, demo-reset and checkout endpoints are absent.
- TypeScript and production builds pass (local full implementation: 38 generated
  pages; isolated security release: 26). Dependency audit: zero vulnerabilities.
- Git safety scan: no known secret/customer-value findings in 228 eligible files,
  the index and 227 reachable historical blobs at the final pre-report scan. It
  includes current and retired private values without displaying them. This cannot
  prove no unknown secret was ever exposed outside Git.

## Required before full marketplace deployment

1. Confirm SMTP delivery and supported production redirect allowlist in the new
   Supabase project. Email verification is enabled; delivery has NOT been proven.
   Run verification, recovery, expired/reused-link and session revocation flows
   using the owner's support@melon.app inbox. Confirm production abuse protections.
2. Create an isolated hosted Preview database/environment; do not bind production
   secrets to Preview. Keep demo, payments, checkout and paid subscriptions disabled.
3. Obtain and verify a sufficiently complete marketplace backup, including Auth
   and any existing Storage objects, before applying seller/catalogue migrations.
4. Apply and test migrations 003-005 only against the marketplace project after
   backup. Verify two distinct real seller accounts cannot read or mutate each
   other's applications, storefronts, products, files or pending uploads; test
   anonymous and non-admin access to every privileged endpoint.
5. Complete hosted registration, email verification, application, admin approval,
   storefront, upload, moderation/publication, USA/Canada pricing/visibility,
   Coming Soon and customer waitlist workflows. Local successes do not replace this.
6. Resolve all failures, rerun checks and review the sanitized diff before a
   marketplace commit/push/deployment. A Git push may auto-deploy, so do not push the
   pending whole worktree while these launch gates remain open.

## Recovery and private evidence

Keep Blob and its new credential available as a read-only recovery source. Do not
switch back to the old Blob runtime: v2 intentionally requires Supabase. Prefer a
forward fix using the isolated security release, current keys and unchanged data.
If writes need pausing, redeploy compatible code with maintenance enabled, verify
write rejection, back up and reconcile before reopening. Never restore old keys.

Private evidence is under `.migration-private/security-rotation/`: Blob checksum
verification, protected candidate checks, release manifest, live revocation and
finalization records. The original and encrypted snapshots are in the adjacent
private backup directories. These folders and environment files must never be
committed, uploaded with deployment sources or attached to support tickets.

Provider references:
- https://vercel.com/docs/environment-variables/rotating-secrets
- https://supabase.com/docs/guides/security/production-checklist
- https://supabase.com/docs/guides/auth/auth-smtp
