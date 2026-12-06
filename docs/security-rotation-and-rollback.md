# Post-cutover security, rotation and rollback

## December 5 execution status (supersedes the historical plan below)

Security-only production deployment `dpl_BTUmrZbY5om6RAh4gKrHcR7BCwPq` is live.
Blob, administrator password and waitlist key rotations are complete and verified.
The retired Blob token, administrator password/session and waitlist signatures are
rejected. Existing registration IDs, data and consent preferences are unchanged.
See `security-audit-2026-12-05.md` for evidence, scope and outstanding launch gates.

Production uses Supabase and v2 purpose-separated keys. Migration
`202612050006_waitlist_rotation.sql` is applied; marketplace migrations 003-005 are
NOT applied. Legacy unsubscribe links now require the displayed support recovery
path; never re-enable their compromised signing key. No marketing emails were sent.

IMPORTANT: the historical Blob rollback steps below are NOT executable with v2.
The current v2 implementation deliberately requires Supabase and fails closed for
Blob. Keep Blob as a read-only recovery source. Recover by deploying the verified
security-only source with current credentials and Supabase, or forward-fixing it.
Never promote a historical build containing the retired keys. A future Blob runtime
rollback requires separately reviewed compatibility work, data reconciliation,
backup and tests before changing the storage selection. Keep all stores intact.

Temporary test-created deployment bypass access was revoked. Old deployment URLs
remain protected. Local current operator credentials have been synchronized;
retired credentials are restricted archival evidence only, not recovery settings.
The new password is in the private `security-rotation/admin-password.txt` file.
Move it to the owner's password manager without copying it into Git or chat.

The rest of this document is the December 4 historical plan, not current status.

Prepared December 4, 2026. This is an execution plan, NOT a record that credentials
have been rotated. Treat the previously exposed credentials as compromised even
if Git scans are clean. Do not print credentials, attach environment files to tickets,
or place new secrets in source control. No mobile app project is in scope.

## Verified implementation and remaining Blob dependency

The 110 uploaded source files of production deployment
`dpl_FQhYBdr62ddwQGsozY458nwpm15c` match local content hashes byte-for-byte.
Additional SQL migrations, tests, operator scripts and documentation are excluded
from deployment by `.vercelignore`. The existing untracked hero image is already
present in the deployment and is included in the implementation commit for parity.

Production has `WAITLIST_STORAGE=supabase` and `WAITLIST_MAINTENANCE=false`.
Registrations, unsubscribe updates, replay protection, rate counters and admin
sessions use Supabase. No active request path requires a Blob API call when that
selection is in place. Website images are repository assets, not Blob objects.

Residual dependency is intentional: `lib/waitlist/server.ts` still imports the Blob
SDK and retains a rollback adapter. Missing `WAITLIST_STORAGE` defaults to Blob;
the presence of the production setting is therefore a release prerequisite.
`scripts/migrate-waitlist.ts` and `verify-production-cutover.ts` also read Blob.
The package is still installed/bundled and must continue receiving security fixes.
There is no automatic fallback to Blob when Supabase fails.

## Preconditions for all rotations

1. Inventory Production, Preview, Development, local operator files, CI and any
   other projects consuming the affected credential. Do not assume an environment
   variable update changes already-built deployments.
2. Export current Supabase registrations and exact consent/unsubscribe fields to a
   restricted encrypted backup. Retain Blob and the prior full snapshot separately.
   Check counts and checksums. Never log record contents. Document who can access
   backups and the retention/deletion approvals required.
3. Keep owner access to Vercel, Supabase and a password manager available. Prepare
   an operator recovery path independent of the website admin session.
4. Keep old deployment URLs behind Vercel Authentication, remove obsolete aliases
   and revoke unused automation-bypass tokens. Do not make old builds public.
5. Rotate one credential family at a time. Verify the replacement before revoking
   the old credential where the provider permits overlap; keep the overlap short.
   If active misuse is detected, prioritize containment and a maintenance window.

## Priority 1: Blob read/write credential

Supabase is authoritative, so Blob token rotation need not interrupt the waitlist.
Keeping the Blob STORE does not require keeping a compromised token valid.

1. Confirm a usable restricted backup and list of every consumer of this store's
   token. Inspect store access/activity for unexpected changes.
2. Through the store's supported token-management interface, create/regenerate a
   replacement for the SAME store. If regeneration immediately revokes the old
   token, schedule the operator-only rollback-access interruption accordingly.
3. Store the replacement as server-only `BLOB_READ_WRITE_TOKEN` in the password
   manager, necessary Vercel environments, and ignored operator environment. Do not
   remove the store or overwrite any objects. Avoid new integrations with this token.
4. Use the replacement for read-only list/get and compare the original object
   checksums. Test rollback access without putting production back on Blob.
5. Revoke the exposed token at the provider. Test that the old token is rejected
   without displaying it. Reverify production signup readiness/admin access and
   Supabase selection. Redeploy current code if changed runtime variables must be
   reflected, never merely promote a historical deployment with the old credential.
6. Old Blob deployments will no longer be a direct rollback destination. A rollback
   must use current sanitized code plus current credentials and reconciled data.
   Do not restore an exposed token to make an old deployment work.

## Priority 2: Admin authentication credential

Current admin auth uses a scrypt password hash and a random opaque session token.
The database stores a SHA256 hash of that token, not the cookie value. Each session
is bound to `SHA256(admin email + ':' + password hash)` and expires after one hour.
`WAITLIST_DATA_SECRET` is NOT the session-signing key; it does affect login counters.

1. Generate a strong new password and independent random salt locally, store the
   password in the owner's password manager, and derive the existing compatible
   scrypt hash format (16-byte salt hex, colon, 64-byte derived hash hex).
2. Replace ONLY `WAITLIST_ADMIN_PASSWORD_HASH` in the intended environments. Keep
   `WAITLIST_ADMIN_EMAIL` unchanged unless an email change is separately requested.
   Never rerun `setup-waitlist-admin.mjs` to accomplish this: it also generates a
   new data secret, which is unsafe without the separate migration below.
3. Build a protected production candidate with the new hash. Verify the new password
   can log in, role filters/CSV work, and incorrect passwords fail. No raw password
   or session token may appear in logs or command arguments.
4. Promote after verification. The changed credential version rejects old sessions
   on the new build; an intentional re-login is required. Confirm login and logout
   through the public domain and that the previous password no longer works there.
5. Block all historical endpoints that still accept the old hash. If explicit
   invalidation is needed, expire the old session-state rows after backing them up;
   do not modify registrations. Keep the replacement recovery password available.
6. Never recover access by restoring a compromised hash. Use Vercel owner access to
   set another fresh hash and redeploy the current release if necessary.

## Priority 3: Waitlist data secret (requires a compatibility change FIRST)

DO NOT simply replace `WAITLIST_DATA_SECRET`. Today one secret derives registration
IDs (`HMAC(role:email)`), rate-limit paths, challenge signatures, and unsubscribe
signatures. A blind replacement breaks historical unsubscribe links and changes
deduplication paths even though the database unique constraint still prevents
duplicate `(role,email)` rows. It can also reset counters and invalidate open forms.

Before rotation, implement and test a separately approved, narrowly scoped security
migration (not part of this commit):

1. Preserve every existing registration ID/path and `(role,email)` unique constraint.
   Introduce lookup by normalized role/email independent of the old HMAC, and generate
   new opaque IDs with a fresh mechanism. Never recompute all existing primary keys
   or overwrite records. Preserve timestamps, consent wording and unsubscribe state.
2. Split credentials by purpose: challenge signing, unsubscribe capability signing,
   and any keyed lookup. Give signed tokens explicit versions/key IDs. Keep session
   authentication separate. Avoid continuing to depend on an exposed ID-derivation
   key after lookup migration.
3. Challenges: issue only a fresh key version, drain old forms for at most their
   one-hour lifetime or invalidate them during maintenance with a refresh response.
   Preserve/expire rate state deliberately; do not silently reset abuse controls.
4. Unsubscribe links: do NOT indefinitely trust signatures under a known-compromised
   key. An attacker with it can forge unsubscribes. Safest approach is to revoke old
   capabilities and provide a verified-email/support recovery path for legitimate
   users. Existing links should explain how to obtain a fresh valid link, not fail
   silently. Deliver new links only through a separately approved transactional
   workflow; this plan sends no email and does not enable marketing.
5. If the owner chooses a short dual-key transition to keep old links working,
   explicitly accept the forgery risk, set a firm expiry and log abuse indicators
   without PII. Never accept an old key indefinitely. Do not reactivate anyone who
   unsubscribed, regardless of which valid key version was used.
6. Test existing and new records, same-email duplicate submissions, original IDs,
   consent fields, all token versions, revoked tokens, concurrent writes and rollback.
   Deploy compatibility code first, then rotate secrets, then retire the old key
   after the agreed transition. Keep an encrypted migration map if needed.
7. Rollback must retain the compatible lookup/token implementation and new secrets.
   Do not roll back to the old single-secret code or resurrect an exposed key.

## Current rollback procedure (Supabase has accepted writes)

An instant alias rollback to the historical Blob build is NOT safe.

1. Announce maintenance and deploy CURRENT code with `WAITLIST_MAINTENANCE=true`.
   Verify 503 on waitlist writes across all public domains; block/protect older
   deployments and Preview writers. Drain in-flight requests.
2. Back up Supabase registrations AND transient state with exact original payloads,
   IDs, timestamps, consent text/version and unsubscribe state. Back up Blob again.
   Record counts/checksums privately; keep both originals. Do not drop either store.
3. Compare the union of registrations by stable ID and normalized `(role,email)`.
   Add Supabase-only rows to Blob with create-only writes. Update an existing row
   only after conflict review using its current Blob ETag (compare-and-swap).
   Preserve original signup/consent dates; never change unsubscribed to subscribed.
   Unexpected ID collisions, different business details, or unknown changes stop
   the rollback for review. Include audit test records as unsubscribed.
4. Verify exact field equality, total counts, active/unsubscribed counts, role counts
   and CSV contents. A count-only comparison is insufficient. Keep a reconciliation
   manifest containing source/destination checksums in restricted backup storage.
5. Use current rotated Blob/admin credentials, not credentials baked into old builds.
   Build a protected candidate from the current committed implementation with
   `WAITLIST_STORAGE=blob`. Verify storage, admin login, CSV and error handling.
6. Preserve or expire transient state deliberately. If resetting it, drain the
   one-hour challenge/session lifetime and 15-minute rate windows, or implement
   verified invalidation first. Do not revive expired sessions/challenges.
7. Promote the verified candidate, reopen traffic and test with controlled accounts.
   Set the project's persistent environment selection to match. Monitor counts and
   errors. Keep Supabase unchanged as a second recovery source.

No reverse merge is automated yet: it is a separately approved, operator-reviewed
data reconciliation. Do not use the Blob-to-Supabase import script backwards.
Preferred incident recovery is a forward fix on Supabase when possible.

## Git and deployment hygiene

- `.env*` and `.migration-private/` remain ignored; backups are also excluded from
  Vercel packaging. Do not force-add them. SQL migration definitions are code, not
  database dumps, and contain no records or credentials.
- Run `node scripts/audit-git-safety.mjs` before committing. It scans Git-eligible
  files and reachable history for known local private values, customer values from
  backups, forbidden environment/backup paths and common credential formats.
  It reports filenames/counts, never matching values. This is defense in depth,
  not proof that an unknown historical secret or external log was never exposed.
- GitHub pushes can trigger Vercel production builds. Before pushing, verify the
  persisted production selection remains Supabase and maintenance is off.
- Keep Preview isolated: it must not receive the production Blob fallback credential
  or production Supabase write credentials for routine development. Audit current
  bindings and make a separately approved isolation change before further features.
- Do not remove the Blob store until a retention window, verified backups and a
  separately approved deletion decision. Rotating its token is not deleting data.

References:
- https://vercel.com/docs/environment-variables/rotating-secrets
- https://vercel.com/docs/environment-variables/managing-environment-variables
- https://vercel.com/docs/vercel-blob/using-blob-sdk
