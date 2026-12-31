# Dashboard restructure — design

Date: 2026-12-31 · Scope: `be/apps/dashboard` (tenant pages only; `/superadmin` untouched) plus the backend endpoints those pages need in `be/apps/core`.

Decisions come from two artboards (Artideck, local project `afilmory`):

- `artboard/dashboard-structure`: product-structure audit. Picks: grouped **sidebar** navigation (`opt-nav-b`), Home leads with **"Needs you"** (`opt-home-a`), upload runs in a **background tray** (`opt-upload-a`), photos needing attention live **in Photos** as a filter + side sheet worded as outcomes (`opt-status-a`). All 20 defects on its Findings board are in scope.
- `artboard/dashboard-design-system`: the existing system (Pastel tokens, dark only, `agents.md` rules) applied to every page. Picks: **drawer** below 768px (`narrow-drawer`), **keep today's light label on accent buttons** (`label-base`). Every page board on its `Pages · …` canvas pages is accepted as the target.

The app is unreleased in the project's sense (root AGENTS.md): no redirects or shims for old dashboard routes.

## Navigation and routes

Sidebar (240px, `components/common/Sidebar.tsx`), groups in order — board `spec-nav`:

| Group | Entry | Route | Was |
| --- | --- | --- | --- |
| — | Home | `/` | Overview |
| Content | Photos (count: photos needing attention, orange) | `/photos` | Photos › Library |
| Content | Comments (count: new since last visit, grey) | `/comments` | Comments |
| Insights | Analytics | `/analytics` | Analytics |
| Site | Appearance | `/appearance` | Settings › Site Settings |
| Site | Domain | `/domain` | Settings › Custom Domain |
| Account | Plan & usage | `/plan` | /plan (+ Photos › Usage events as History) |
| Account | Storage | `/storage` | Photos › Storage |
| Account | Sign-in & profile | `/account` | Settings › User Profile + Account & Login + Data Management's delete |

Top of sidebar: workspace name + host, switcher (`WorkspaceSwitcher`). Footer: "View gallery ↗" (new tab, gallery root of the current workspace), user name + role + plan, language switch, log out (in a menu). Removed: the top `Header`, `/settings/*`, `/photos/:tab`, `Settings › Data Management` stats. Below 768px the sidebar becomes a drawer opened from a 52px top bar with the page title and the page's primary action (board `narrow-drawer`).

## Pages (boards on `dashboard-design-system`)

- **Home** (`home`): header "Home" + description, actions Import from storage (secondary) / Upload photos (primary). Panels: **Needs you** (rows from: photos in conflict → `/photos?filter=attention`; comments since last visit → `/comments?filter=new`; managed storage / photos on managed storage at near/reached/over → `/plan`; domain pending or disabled → `/domain`; subscription `cancel_scheduled`/`grace_period`/`billing_retry` → `/plan`; pending content reports → `/comments?tab=reports`; order red → orange → info, max 5, empty = "Nothing needs you"), **Just published** (latest 6 photos, "View on gallery ↗"), **Library** (photos, this month vs last, comments count) and **Plan** (the most-used limited meter + link). Rules on board `spec-status`.
- **Photos** (`photos`, `photos-attention`): chips All / Needs attention (n) / Tag / Camera, sort. Card badge only for File missing / Changed in storage / New (this session). Click opens the **photo sheet** (420px): problem notice first (conflict photos), photo, title, "On your gallery ↗", facts (tags, camera, exposure, comments link), Edit tags, Technical details (storage key, ETag, hashes), Delete. Conflict actions by type: missing-in-storage → **Keep showing** (`prefer-database`) / **Remove from gallery** (`prefer-storage`, confirm); metadata-mismatch → **Use the new file** (`prefer-storage`) / **Keep the published version** (`prefer-database`); photo-id-conflict → same two, worded with both keys. Multi-select with bulk Edit tags / Delete stays.
- **Upload** (`upload-review`, `upload-tray`, `upload-done`, `spec-tray`): Review stays a modal (tags = folder, explained; files over the plan's upload size flagged "will be skipped" before sending). After Upload the modal closes and a **tray** bottom-right shows sending → processing → done / done-with-skips / failed on every page; leaving the dashboard while sending asks first. Done shows N live, each skipped/failed file with the limit that stopped it (quota reason), "View on gallery ↗", "Show in Photos" (new photos get a "New" badge for the session).
- **Import from storage** (`photos-import`): a sheet on Photos replacing the Sync tab: Preview (dry run counts: new / changed / missing, quota skips), Import N photos (live run, runs while the user keeps working; the tray shows its progress), history of runs from `photo_sync_run`.
- **Comments** (`comments`, `comments-reports`): newest first; each row has the photo thumbnail + title; chips All / New since last visit / Photo picker; actions always visible (open photo on gallery, delete with confirm). **Reports** tab lists pending content reports with Dismiss / Delete comment (→ `dismissed` / `actioned`).
- **Analytics** (`analytics`): same four panels, formatted with the UI language.
- **Appearance** (`appearance`): the site settings schema form in panels, Save in header, unsaved-changes guard.
- **Domain** (`domain`): one panel per domain with status badge (Waiting for DNS / Issuing certificate / Active / Disabled), CNAME record with copy, Check now for pending **and disabled**, Remove with confirm; Free shows the Pro upsell enabled without typing.
- **Plan & usage** (`plan`, `plan-pro`): current plan with status line from the subscription (renews / ends on date, renewal off, payment retrying, grace period) and provider-specific manage action (card → Creem portal; App Store → "Manage in iPhone Settings" text); four meters each with an action when not neutral; Photo Pack; History (billing usage events). Returning from checkout shows a notice confirming what changed.
- **Storage** (`storage`): one panel per provider (In use badge, photos count when known, Test connection, Edit, Remove with confirm) and the managed storage panel; the managed-storage modal explains why plans are disabled on Free.
- **Sign-in & profile** (`signin`): Author fields, sign-in methods, Delete workspace (existing three-step confirm).

## Defects (structure Findings board) — all fixed

D1 workspace switch / login / root hop land on `/platform/` of the target · D2 brand and ErrorElement reload stay in the dashboard · D3 suspended → "Space suspended" page, inactive → notice, never the wizard · D4 only route-permission 403s leave the page; action 403s are inline errors · D5 Home stats show an error state, never zeros · D6 Photos / import / history errors show a red notice with Try again · D7 upload completion summary + links · D8 upload survives closing the review (tray) and leaving asks · D9 outcome wording · D10 delete prompt says a file left in your storage comes back on the next import (and defaults the checkbox on for own storage) · D11 drop never-produced comment statuses · D12 Reports view + endpoints · D13 comment emails link to the photo on the tenant host · D14 newest first · D15 subscription status + App Store manage · D16 checkout return confirmation · D17 disabled domain recovery + confirm delete · D18 remove provider · D19 managed-storage modal says why · D20 upload copy and number/month formatting localized.

## Backend changes (`be/apps/core`)

- `GET /comments/all`: order by `createdAt desc, id desc`; include photo title + thumbnail per comment (from `photo_assets.manifest`); accept `since` (ISO) for "new since".
- Content reports: `GET /content-reports?status=pending` (tenant admin) with comment snapshot, reason, photo title/thumbnail; `POST /content-reports/:id/resolve` `{ action: 'dismiss' | 'delete-comment' }` → `dismissed` / `actioned` (delete-comment soft-deletes the comment).
- Comment notification email: photo URL on `<slug>.<baseDomain>` like the report email.
- `GET /billing/overview`: add `subscription: { provider, status, currentPeriodEnd, cancelAtPeriodEnd } | null` from the newest `billing_subscriptions` row.
- `GET /data-sync/runs` (latest 20 from `photo_sync_run`).
- Tenant status in session: expose `requestedWorkspace.status` so the dashboard can tell placeholder (`pending`) from `suspended`/`inactive`.

## Landing (design system)

- **Tokens**: unchanged source — Pastel (`@pastel-palette/tailwindcss`, dark, `index.html data-theme="dark"`) via `src/styles/tailwind.css`. Status colours use Pastel `green / orange / red / accent` (`bg-green/14 text-green` …), never Tailwind ramps (`emerald-*`, `amber-*`, `red-500`, `gray-*`). Remove the unused shadcn `--sidebar-*` vars.
- **Shared components** (`src/components/ui-kit/`): `Sidebar`, `PageHeader` (title 24/32 semibold, description 14/20 secondary, actions right), `Panel` (LinearBorderPanel + title row), `StatusBadge` (tones ok / warn / bad / info / neutral), `Notice` (warn / bad / info, error variant with Try again), `Meter`, `FilterChip`, `SideSheet` (420px), `UploadTray`.
- **Layout**: content max 1120px, padding 28/40, panels 20 padding 16 apart; photo grid 4 columns (3 with a sheet open).
- **Docs**: `be/apps/dashboard/agents.md` UI section rewritten as rules for the above (it is the project's design doc for the dashboard); no new DESIGN.md.
- **Guard**: an ESLint `no-restricted-syntax`/class pattern rule (or a vitest scan) failing on Tailwind colour ramps in `be/apps/dashboard/src` outside `superadmin`.
- **i18n**: every new string in `locales/dashboard/en.json` + `zh-CN.json`, flat dotted keys, no leaf/parent collisions.

## Verify

`pnpm --filter @afilmory/dashboard build` (type-checks via vite-plugin-checker), `pnpm lint` on touched paths, `pnpm --filter core exec vitest run` for backend changes with new tests, and a run of the dashboard against local core compared with the page boards above.

## Implementation notes

Verify page: Artideck `artboard/dashboard-design-system`, page "Verify" (groups `v-home` … `v-narrow`).

Differences from this spec:
- Appearance keeps the shared `SchemaFormRenderer` panels (shared with welcome, builder, superadmin) instead of ui-kit `Panel`; wrong if Appearance must match the board's flat panels.
- Storage shows Test connection (new `POST /storage/settings/test`) but no per-provider photo count: no field holds it.
- Bulk conflict resolution runs one request per selected photo (no batch endpoint); slow for hundreds of photos.
- Checkout always returns to `/plan?checkout=…`, so a Photo Pack bought from Storage confirms on Plan.
- Home's Library panel shows "Storage used" instead of a comment total: no endpoint returns one.

Settled where the spec was silent:
- "New since last visit" is a per user + workspace timestamp in localStorage; the count reads one page of 50 ("50+").
- Non-owner admins get no billing sources (billing endpoints are owner-only).
- Naive server timestamps are read as UTC in the dashboard (`lib/server-date.ts`); the new admin comment/report endpoints return ISO with `Z`.
- Narrow top bar shows the page title and icon-only actions.

Pitfalls:
- A lint autofix rewrote `value == null ? (switch ? false : '') : value` into an expression that never returns `value`; caught in review, now a tested pure function.
- `timestamp without time zone` columns serialize without an offset; browsers read them as local time (8 h off in UTC+8). Other public endpoints still do this.
- Parallel agents plus lint-staged: one commit picked up another agent's concurrent file changes.
- Fresh databases cannot run `db:migrate` in one go (0013 adds an enum value that 0016 uses in the same transaction) — pre-existing, not fixed here.
