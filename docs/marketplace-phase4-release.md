# Phase 4 soft launch - December 6, 2026

This checkpoint supersedes earlier pending items in the December 5 release log.

## Verified before promotion

- Migrations 001-008 applied only to the marketplace project.
- Real email verification and password recovery completed in protected testing;
  password-change regression fixed and user-confirmed login passed.
- Seller applications, administrator approval, catalog publication, ownership,
  private uploads, recovery replay and ended-session denial verified.
- Coming Soon price redaction and server-side image blur verified on the hosted
  candidate, including attempts to bypass blur. Three images per product supported.
- 45 automated tests, lint, TypeScript and production build pass; dependency audit
  reports zero vulnerabilities. Hosted RLS checks pass without persistent fixtures.
- Owner confirmed private Auth configuration backup and removal of temporary
  authentication redirects, retaining production URLs.
- Final pre-cleanup backup restored all 55 tables with matching counts/checksums.
  Both uploaded objects were encrypted and verified. Only four known test users,
  two applications, four catalog records and two assets were removed.
- Seven waitlist registrations and consent preferences remain byte-for-byte
  unchanged. Existing administrator access and export verified after cleanup.
- Clean-launch encrypted backup restored all 55 tables with matching checksums.
  No seller accounts or uploaded assets remain; the owner will register normally.

## Release constraints

Only seller access is enabled. Purchasing, checkout, Stripe, subscriptions,
commissions, fulfillment, demo mode and membership countdown remain disabled.
Pricing is planned; launch dates are NULL and pricing approval is false.
No official Melon storefront was created. Mobile code/database were not modified.

## Rollback

If post-release checks fail, promote security-only deployment
`dpl_CFFH3nPoCKLkWbFCoywWRmxcHaa5` and set the production
`MARKETPLACE_SELLER_ENABLED` variable to false for subsequent builds.
Do not restore an old database over new registrations. Schema changes are additive;
keep the current database and waitlist running. Preserve encrypted backups and
the existing Blob store as rollback evidence. Never commit backup files or keys.

## Deployment record

Protected candidate `dpl_FTBKANc5kGD2bEbWuBDEAV2e8MTR` passed final smoke tests.
Release commit `ec7e1a5` was pushed to the existing main branch. Vercel production
deployment `dpl_9N6Tohv1iSaWhGu8TzN9cZK16H6f` reached READY and was assigned
`www.themelon.app` and `themelon.app`.

Live verification passed for public pages, registration/login/recovery routes,
administrator login/export/logout, anonymous access denial, CSRF, security headers,
disabled commerce/demo routes and null membership countdown settings. Both country
catalogs returned no test products. Waitlist challenge and required-field validation
passed. Mobile country switching and registration rendering were observed; mobile
and desktop document widths showed no horizontal overflow. No additional real
account was created during live smoke checks. Real email and seller workflow tests
were completed before release on the protected candidate.

The temporary Vercel automation bypass was revoked. Three seller support links were
corrected to the owner's confirmed support address during final UI inspection.
