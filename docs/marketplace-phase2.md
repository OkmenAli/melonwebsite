# Marketplace Phase 2: local implementation and review

## Status and boundaries

Phase 2 is implemented locally for review. No hosted migrations, commits, pushes or deployments were performed. The mobile app, its database, customer waitlist records, existing administrator credentials and Blob rollback store were not changed.

The standalone demonstration is available at `http://127.0.0.1:3106/?view=dashboard`. It uses temporary in-memory records, not Supabase, and needs no account or password. It refuses production execution, binds only to loopback, checks the Host header and rejects cross-origin mutations. It is not a Next.js route and cannot enable a production authorization bypass. Reset clears demo records only; restarting also clears them.

## Direct demo navigation

- Overview: `http://127.0.0.1:3106/?view=dashboard&section=Overview`
- Products: `http://127.0.0.1:3106/?view=dashboard&section=Products`
- Storefront: `http://127.0.0.1:3106/?view=dashboard&section=Storefront`
- Business profile: `http://127.0.0.1:3106/?view=dashboard&section=Business%20Profile`
- Orders: `http://127.0.0.1:3106/?view=dashboard&section=Orders`
- Analytics: `http://127.0.0.1:3106/?view=dashboard&section=Analytics`
- Membership: `http://127.0.0.1:3106/?view=dashboard&section=Membership`
- Payment account: `http://127.0.0.1:3106/?view=dashboard&section=Payment%20Account`
- Settings: `http://127.0.0.1:3106/?view=dashboard&section=Settings`
- Help: `http://127.0.0.1:3106/?view=dashboard&section=Help%20%26%20Support`
- Existing admin plus new catalog review tabs: `http://127.0.0.1:3106/?view=admin`

Public preview URLs are generated per record. After publishing, use the product's Public page link or the storefront's Open published storefront link. The immutable unique slugs use a kind prefix and UUID; they cannot collide with another seller's requested display name.

## Implementation

### Seller Central

The existing guarded seller dashboard now renders Seller Central. Its sidebar covers all ten requested sections. Overview counts come from the seller's records and recorded activity, never sales estimates. Products support search, status filtering, creation, editing, duplicate, archive, draft save, preview and submission. The six-step editor includes basic/category information, sanitized images, category-specific food details, separate country pricing/inventory, shipping metadata and review.

CAD and USD values are entered independently and converted to integer minor units without exchange-rate conversion. Only approved served countries can be used. Categories can require food fields; non-food categories do not. Dietary and certification claims are explicitly seller-reported. No Melon health scores are generated.

Business Profile starts from the original application. Contact, representative and address fields remain private. Profile changes are reviewed as a separate private catalog record. The public Storefront editor contains only deliberately public fields. Logo, banner, product ordering and featured product selection are supported. Private previews use the same presentation component as public pages.

Orders and Payment Account are coming-soon states. Membership explains pre-launch access, three free commercial months, no payment details, no automatic enrollment, the proposed membership amounts and 2% commission excluding taxes/shipping. The existing country-specific approval caveat remains. No Stripe, checkout, shipping-rate calculations, payouts or order processing were added.

### Administration

The same administrator login and dashboard are retained. Existing applications, business suspension, waitlist/export and marketplace settings remain in place. Additional tabs cover Storefronts (including private profile reviews), Products, Categories, Memberships and Activity logs. Catalog review supports approval, publication, rejection, correction requests, suspension, unpublication and featuring. Required adverse-decision explanations are shown to sellers. Membership extensions require an established commercial free period, a later expiry and a reason; they cannot start a pre-launch countdown.

### Database migration

New migration: `supabase/migrations/202612040004_marketplace_catalog.sql`.

Apply only after separately approving hosted Phase 1 and Phase 2 migrations. Migration 004 depends on 003 and is additive:

- Adds approved served countries to existing businesses; backfills from approved applications and initializes future approvals.
- `marketplace_categories`: administrator-controlled categories/subcategories and food-field requirements.
- `marketplace_catalog`: private profiles, storefronts and products with separate draft/published JSON snapshots, immutable slugs, review status, visibility, optimistic version, feature flag and review explanation.
- `marketplace_catalog_assets`: business-owned private storage object references and sanitized file metadata.
- `marketplace_catalog_events`: actor, action, listing/version, explanation and timestamp for changes and review history.
- `marketplace_catalog_activity`: daily country-specific aggregate views/interest; no customer identities or waitlist addresses.
- Privileged transaction functions handle save/submit/archive/duplicate, review/publication, category edits, membership extensions and activity increments.

The typed product snapshot contains images in display order, seller-reported certifications, category details, shipping metadata and separate country price/inventory records. This prevents edits to any of these values from leaking into a published version. Phase 1's empty product/storefront/market foundation tables are preserved but are not the Phase 2 catalog source of truth. No existing records are copied or deleted.

The migration runner retains the original default scope. Explicit `phase2-approved` includes 003 and 004 after verifying the earlier migration checksums. It still validates the approved Supabase project reference, uses verified TLS, takes an advisory lock and applies each migration transactionally. It was NOT run against a hosted database for this phase.

### Authorization and storage

- Seller endpoints use verified Supabase identity and an approved business lookup on every request.
- Existing opaque administrator sessions protect every admin endpoint; client role flags cannot grant authority.
- Mutations require same-origin requests, bounded bodies and existing server rate limits.
- Direct anon/authenticated database mutations and privileged RPC execution are revoked. RLS permits only owner reads of catalog/assets. Audit and aggregate tables are not browser-readable.
- Save operations lock the approved business and record, enforce ownership and version matching, validate country/currency and asset ownership, and cannot publish.
- Admin reviews check the expected revision. Material edits preserve the prior approved snapshot. Suspension/unpublication removes public access.
- Public lookups require publication, approved business, approved served country, active category/subcategory and available country pricing. They never return drafts, review notes or private profiles. Inventory, internal SKU and shipping-origin details are withheld from public DTOs.
- All new images are uploaded by the server into the existing PRIVATE `pending-uploads` bucket. PNG/JPEG/WebP only, 4 MB input/output cap, 16-megapixel decode cap, single frame, metadata stripped, resized and encoded as PNG.
- Image requests authorize the owner/admin, or confirm that the exact asset belongs to a currently published eligible snapshot. The server issues a signed URL lasting 60 seconds. Previously issued bearer URLs may remain usable for that short interval after unpublication; already downloaded images cannot be recalled.
- The existing restrictive reserved-bucket policy remains unchanged. No browser direct upload, no new public bucket and no seller-document access were introduced. Orphaned uploads are retained privately, not deleted automatically.
- Image optimization is deliberately bypassed for authenticated image routes to avoid shared-cache disclosure of private previews.
- Seller analytics expose aggregate recorded counts only. Production event recording uses per-IP/listing/event rate limits with the existing HMAC-keyed limiter; demo counters count actual demo interactions without external services.

## Verification

Final local results: 33/33 unit tests passed; both database suites passed; the existing form/demo suites and new catalog browser journey passed; lint completed with no warnings or errors; the production build passed. Desktop, mobile and tablet screenshots were captured and inspected. The repository safety scan found no known sensitive values in Git-eligible files or history.

Local checks include:

- All unit tests: existing waitlist validation, concurrent duplicates, rate limiting, failure handling, unsubscribe, admin signatures/CSV, Supabase adapter, seller auth/application and new catalog money/schema/publication tests.
- Existing Phase 1 in-memory PostgreSQL tests: verified accounts, isolation, admin-only review, membership launch calculation and pricing constraints.
- New in-memory PostgreSQL tests: migration execution, cross-business catalog/asset isolation, forbidden direct mutation/review, ownership, optimistic conflicts, publication snapshots, rejection/suspension, country restrictions, aggregate activity, category constraints/audit and pre-launch extension protection.
- Existing storage guard tested against a deliberately broad permissive policy: anon/authenticated reads/writes to private documents and pending uploads remain denied.
- Existing desktop/mobile form tests and password-free interactive registration/application/admin approval demo tests.
- New full browser journey: every seller section, product creation/image upload, CAD/USD prices, submission, correction request/resubmission, product/storefront publication, public country prices and preservation of the old published version after edits. Desktop, mobile and tablet overflow checks and screenshots are included.
- TypeScript, lint and production build.
- Repository safety audit: known private values and sensitive customer data compared without printing secrets.

Tests use in-memory PostgreSQL and local browser fixtures. They do NOT certify hosted Supabase Auth delivery, real Storage signed downloads or a deployed end-to-end flow. Those require explicit approval to apply migrations and configure an isolated hosted preview. No real accounts, emails or production records were created by the demo tests.

Screenshots are ignored local artifacts under `.migration-private/phase2-ui/`:

- `product-desktop.png`
- `public-desktop.png`
- `products-mobile.png`
- `public-mobile.png`
- `overview-tablet.png`

To restart the demo after building: `node scripts/preview-marketplace.mjs 3106` from this repository. Do not load an environment file for this command.

## Required manual release steps

1. Resolve the previously documented Blob, admin authentication and waitlist-secret rotation requirements with overlap/rollback where necessary. Do not revoke credentials blindly or lose existing administrator access.
2. Configure marketplace-only hosted Supabase Auth email delivery and allowed seller verification/recovery redirects. Never change the mobile app project or callback.
3. Establish an isolated preview database/storage/auth environment. Do not set the preview-isolation flag unless the environment is actually isolated.
4. Review and explicitly approve migrations 003 and 004. Back up the marketplace database, verify the target reference, then use the versioned runner with `phase2-approved`.
5. Confirm the existing six bucket configurations and restrictive policies, particularly private `pending-uploads` and `seller-documents`. No additional secret or public-write policy is needed.
6. Run hosted acceptance checks with two seller accounts and an administrator: verification/recovery, ownership, approval, private uploads, signed URL access/expiry, publication isolation, country filtering, rate limits and audit records. Re-test the unchanged waitlist and old admin login.
7. Review country-specific membership pricing and commercial launch configuration. Do not start the countdown or enable purchasing during pre-launch.
8. Only after separate deployment approval, deploy to the isolated preview, repeat acceptance checks and plan production release.

## Rollback

Do not drop the new tables or delete files. Roll back to the previous reviewed application deployment and retain the additive data. Disabling `MARKETPLACE_SELLER_ENABLED` closes seller/catalog services, but also closes Phase 1 seller access; use the previous deployment when Phase 1 must remain available. Existing waitlist/admin functionality and its Supabase storage remain independent. Keep the existing Blob rollback store and credentials available under the earlier migration rollback procedure; do not reactivate Blob or overwrite registrations as part of Phase 2 rollback.
