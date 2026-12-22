# Billing Plans & Quota Strategy

This document tracks the current subscription plans, quota knobs, and the design approach that backs the enforcement code in `be/apps/core`.

## Goals

- Offer predictable resource guarantees (library size, upload size, sync object size, monthly processing) per plan.
- Decouple plan defaults from tenant-specific overrides so superadmins can hotfix limits without redeploys.
- Keep room for future self-serve subscriptions while allowing manual override flows during private beta.

## Plan Catalog (2026-12-22)

| Plan ID  | Label             | Availability          | Custom Domains | Monthly Process Limit | Library Items | Upload Size (MB) | Sync Object (MB) | Notes                                                                   |
| -------- | ----------------- | --------------------- | -------------- | --------------------- | ------------- | ---------------- | ---------------- | ----------------------------------------------------------------------- |
| `free`   | Free              | Default for new orgs  | 0              | 60                    | 30            | 5                | 5                | Uses an Afilmory workspace subdomain. Starts with 100 MB of managed storage. |
| `pro`    | Pro               | Public paid tier      | 1              | 1,000                 | 1,000         | 50               | 50               | One branded domain with managed HTTPS and 10 GB of managed storage.     |
| `friend` | Friend (Internal) | Manual via superadmin | Unlimited      | Unlimited (null)      | Unlimited     | Unlimited        | Unlimited        | Private plan for friends/internal testers; never exposed in product UI. |

> `Unlimited` == `null` in the DB schema, meaning enforcement is skipped for that quota dimension.

## Photo Packs

A pack is a storage plan whose catalog entry sets `extraPhotos` (default entry: `photo-pack`, 1,000 photos and 10 GB). Each pack raises the library limit, the monthly process limit and the managed storage of a workspace, and several can be owned at once (`PhotoPackService`).

- **Pro only.** `CreemCheckoutService` refuses the checkout on the server and `AppStoreBillingService` refuses the purchase context, for packs and for every other storage plan. A plan with `isActive: false` cannot be bought any more; workspaces that own it keep it.
- **When a subscription is cancelled mid-period** the workspace keeps its plan until the period is over. Creem reports the cancellation at once and sends nothing on the last day, so `SubscriptionExpiryService` ends such subscriptions every hour.
- **When Pro ends** packs stop counting and `PhotoPackRenewalService` cancels them at the end of the paid period, retrying every hour if Creem refuses. It waits while a failed Pro payment is still being retried.
- **Web only.** The App Store cannot sell the same subscription twice, so packs have no App Store product.
- A pack is shown once `system.storage.planProducts` holds its Creem product id. Price and sizes are edited under Superadmin → Plans → Storage plans.

## Global Hard Caps (system guardrails)

These apply to every plan (including `friend`) to protect the service from pathological requests. Plan-specific limits are enforced first, then clipped by these ceilings:

- Max file size: **1 GB** (`ABSOLUTE_MAX_FILE_SIZE_BYTES`)
- Max request payload: **5 GB** (`ABSOLUTE_MAX_REQUEST_SIZE_BYTES`)
- Max files per batch: **128** (`MAX_UPLOAD_FILES_PER_BATCH`)
- Max text fields per request: **256** (`MAX_TEXT_FIELDS_PER_REQUEST`)

> Effectively: `resolvedFileLimit = min(plan.uploadLimit, 1 GB)` and `resolvedBatchLimit = min(resolvedFileLimit * 128, 5 GB)`.

## Design Notes

1. **Plan definitions** live in `billing-plan.constants.ts`. Each entry carries human-friendly metadata for the super-admin dashboard plus a `quotas` object.
2. **Overrides** are stored under `system.billing.planOverrides`. This is a JSON blob keyed by plan id. It is parsed through zod (`SystemSettingService.getBillingPlanOverrides`) and merged in the billing plan service.
3. **Payment product mapping** lives in `system.billing.planProducts`. Each plan id can map to provider specific identifiers (e.g. `creemProductId`). Plans that require checkout (like `pro`) stay hidden until a product id is configured, which prevents exposing upgrade buttons in environments that are not ready.
4. **Tenant assignment** is tracked via `tenant.plan_id` and can only be changed by superadmins (see `/super-admin/tenants` backend+dashboard). The Friend plan is intentionally absent from any public selector.
5. **Quota enforcement** is performed in:
   - `TenantDomainService` (custom domain count before Cloudflare provisioning)
   - `PhotoAssetService` (manual upload size + library limit + monthly process allowance)
   - `DataSyncService` (sync object size, library headroom, monthly process allowance). Sync never fails on a plan limit: it imports what fits and reports the rest as `noop` actions carrying a `quotaReason`.
   - `AuthRegistrationService` (one free gallery per account; paid galleries do not count)
   - `fitUploadsToLimit` (photos over the per-file limit are re-encoded to fit instead of rejected, accepting originals up to 50 MB; an oversized Live Photo video is left out and the photo is kept as a still)
   - `StaticWebService` (injects `showBadge` so free galleries carry the "Made with Afilmory" link)
6. **Usage accounting** leverages `billing_usage_event` rows, so adding new quota dimensions is mostly a matter of emitting/aggregating the corresponding events.

Future ideas: surface plan metadata in the dashboard, wire plans to Stripe/Billing provider, and allow per-tenant overrides directly in the admin UI.
