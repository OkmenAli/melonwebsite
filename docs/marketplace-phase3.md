# Marketplace Phase 3 implementation and review

## Local review

The customer-facing marketplace is implemented locally. Open `http://127.0.0.1:3106/marketplace?country=CA`. Testing tools in the bottom-right corner link to Seller Central, registration, applications and administration. No real account is needed. The demo uses temporary memory and local sample photographs, never Supabase or production waitlist records.

The seller-to-customer browser journey creates a product, uploads a photograph, submits it, requests and resolves corrections, publishes it through administration, publishes its storefront, and verifies public discovery and separate CAD/USD pricing. The resulting sample product remains available for exploration. Reset demo data or restarting clears temporary records and restores the sample catalog.

No hosted migrations, commits, pushes or deployments were performed. No mobile app files/database, existing customer registrations, subscription rules or payment functionality were changed. No purchasing, checkout, orders, billing, payouts, Shopify integration or Stripe integration was enabled.

## Customer experience

- `/marketplace`: country selector, product/brand/ingredient search, category navigation, photographic hero, category links, featured products/businesses, recent products, independent producers, seller CTA and existing customer waitlist.
- `/marketplace/category/[slug]`: category and subcategory results using administrator-managed category IDs as stable URL slugs.
- `/marketplace/product/[slug]`: image gallery, country price, description, applicable product information, seller-reported claims, shipping availability, storefront link, related-category products and launch waitlist.
- `/marketplace/brand/[slug]`: approved banner/logo, public location, business introduction, seller-reported certifications, public links, featured selection and searchable product collection.
- Filters cover category/subcategory, relevant dietary claims, price, stock availability, farms/ranches and small businesses. Sorting supports relevance, newest and ascending/descending price. Results are paginated in batches of 24.
- Canada and US choices persist in the existing local preference plus a non-sensitive same-site cookie for server rendering. URLs preserve the country. Prices are seller-entered amounts, never currency conversions.

Production reads approved published snapshots only; sample records are isolated in the standalone demo. Pending revisions do not replace the previously approved public version. Categories, country availability, business approval, suspension and publication are checked server-side. Empty states do not invent products or businesses. Certification claims remain explicitly seller-reported, not verified by Melon. No Melon health scores are produced.

## Administrative controls

The existing authenticated dashboard gains Marketplace content and Marketplace statistics tabs. Each country has its own marketplace visibility, hero headline/description and section visibility. The customer waitlist remains active when browsing is disabled. Published products and storefronts can be featured without publishing pending changes; version checks prevent overwriting conflicting administrator edits. Existing category ordering, publication, suspension, applications, membership and waitlist administration are retained.

Statistics aggregate actual recorded listing views and launch-interest button actions by listing/country. They are not sales, unique visitors or confirmed signup conversions. Existing analytics rate limiting remains in place. Optional product-specific interest is represented by the existing listing event counter; email addresses are not attached to browsing analytics, and no marketing emails are sent.

## Security and performance

Public pages use server-side data queries and the existing isolated marketplace client. Browser code does not receive a privileged key or access private catalog tables directly. New public reads preserve the existing `MARKETPLACE_SELLER_ENABLED`, storage-backend and isolated-preview guards.

Migration 005 adds a service-only public projection and paginated search function, with publication/category/search/market indexes. The public projection exposes no private representative, address, email, internal SKU, shipping origin, review notes, draft snapshots or other-country stock quantities. RLS and revoked anonymous/authenticated grants remain in force. The new configuration table and management functions are service-only. Existing owner isolation is unchanged.

Product images are now streamed as bounded WebP variants after authorization on every request instead of returning a reusable signed storage URL. Public image checks use the selected country. Owner/admin previews retain authorized private access. Responses and dynamic public data are not shared-cacheable, so suspension and unpublication apply on subsequent requests. Previously downloaded image bytes cannot be recalled. Lazy loading and fixed image dimensions limit initial work and layout movement. This prioritizes revocation over CDN caching; production-scale latency and image transformation costs should be measured during the approved preview rollout.

Product/category/storefront metadata and canonical URLs are generated from eligible data. A dynamic `/marketplace/sitemap.xml` includes country-eligible categories and listings and is advertised in robots metadata. Private seller/admin/API/auth pages and email preferences are excluded from crawling. Unavailable listings return not-found responses rather than private data.

## Required migration and configuration

New migration: `supabase/migrations/202612040005_marketplace_browsing.sql`. It requires the existing waitlist/storage setup and Phase 1 migration 003 plus Phase 2 migration 004. It adds `marketplace_home_content`, indexes and service-only functions for browsing, public projections, homepage updates and featuring. It updates the aggregate-activity function to use the same publication boundary. It does not delete or overwrite waitlist/customer records or storage objects.

The existing migration runner accepts an explicit `phase3-approved` scope, validates the approved project reference against the connection URL, verifies TLS, checks migration checksums and applies each unapplied migration transactionally. It was not run against hosted Supabase. Do not run apply mode until the hosted plan is separately approved.

Before an approved rollout:

1. Confirm the target is only `melon-marketplace`; take a database backup and record current migration checksums.
2. Review 003, 004 and 005. Apply only missing approved migrations in order using the controlled runner. Existing recorded migrations must match their checksums; do not edit or blindly replay them.
3. Keep existing marketplace Supabase URL/publishable key/server-only secret, waitlist secrets and admin authentication intact. No additional credentials or storage buckets are required.
4. Enable seller/catalog functionality only in the intended environment. Any Vercel preview with seller functionality requires the existing `MARKETPLACE_PREVIEW_ISOLATED=true` safeguard and an approved isolated data plan. Do not point a public demo at production data.
5. Confirm server-side admin login and grants, test approved/unapproved products and private images through a hosted preview, check existing waitlist consent/unsubscribe behavior, inspect query plans against realistic catalog volume, and check generated metadata/sitemaps.
6. Review both country homepage settings and approve real listings before public launch. Empty production data produces honest empty states. Obtain separate deployment approval.

Rollback: restore the prior application deployment/configuration. Retain migration 005 and its data unless a separately reviewed rollback requires changes; the new table/indexes/functions are additive and the revised analytics function remains compatible with earlier callers. Do not delete products, customers, assets or the Blob rollback store. Keep marketplace visibility disabled during any investigation that could affect publication checks.

## Local reproduction and verification

Run `node scripts/prepare-marketplace-demo-assets.mjs`, then `npm run build`, then `node scripts/preview-marketplace.mjs 3106`. The server refuses production execution, binds to loopback, checks Host/origin and never loads environment files. The demo must be restarted after code/build changes.

Verification includes 37 unit tests; Phase 1, Phase 2 and Phase 3 temporary PostgreSQL suites; registration/onboarding browser checks; mocked form/admin checks; seller catalog creation/approval/publication journey; and customer browsing/country/filter/waitlist/admin-control checks. The database suite covers pagination, private projections, approved snapshot preservation, anonymous permission denial, suspended businesses, category visibility and conflicting feature edits. Lint and production build pass. The repository safety scan reported zero sensitive findings.

These are local tests, not certification of hosted Auth delivery, live Storage transport or deployed end-to-end behavior. Hosted checks remain pending approval. Browser screenshots cover marketplace home, category, search, product and storefront at 1440px desktop, 768px tablet and 390px mobile, plus administration. Open `.migration-private/phase3-ui/gallery.html` for comparisons.

## Photography

The real market hero reuses the existing Kate Asplin Unsplash photograph: https://unsplash.com/photos/a-variety-of-vegetables-are-on-display-at-a-market-Kljrykekuwo.

Demo-only product imagery is downloaded to ignored `.migration-private/demo-assets`: honey (Pexels 9477268), oatmeal by Beyzaa (19102024) and soap by Antoni Shkraba (6187540), under the Pexels license. These are illustrative sample photos, not evidence of real seller inventory. Sources:

- https://www.pexels.com/photo/clear-glass-jar-with-honey-on-a-wooden-surface-9477268/
- https://www.pexels.com/photo/close-up-of-a-person-holding-a-bowl-of-oats-with-fruits-and-nuts-19102024/
- https://www.pexels.com/photo/bars-of-natural-soap-6187540/
