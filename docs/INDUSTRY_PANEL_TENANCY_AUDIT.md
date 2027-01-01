# Industry panel and tenant-boundary audit

Audit baseline: `main` at the time this document was prepared, plus the polyglot foundation branch.

## Verified repository facts

- `industry-profile.js` accepts 12 profile values: `general`, `restaurant`, `retail`, `manufacturing`, `services`, `clinic`, `education`, `apparel`, `watch`, `mobile`, `supermarket`, and `autoparts`.
- `industry-workspaces.js` defines 10 `WORKSPACES` entries. Its own module header describes these as industry-specific page tabs over the shared business section, not separate application shells.
- The current workspace tests explicitly assert that there are 10 guild workspaces and that `restaurant` is not one of those workspace keys. Restaurant therefore follows a separate path from the ten guild configurations.
- The business operations module persists many domain collections through `hesabyar_*` storage keys. Examples include invoices, stock, payments, recipes, production, employees, CRM leads, education enrollments, work orders, routes, and clinic appointments.
- `vault-bootstrap.js` selects an encrypted IndexedDB envelope by `workspace:<UUID>` when an authenticated user and a valid active workspace UUID are present; otherwise it selects `primary`. The encrypted envelope stores the `hesabyar_*` values for that selected vault.
- `role-access.js` explicitly describes its UI restrictions as a usability guard only; it is not a substitute for server-side authorization. Supabase RLS remains the security boundary for cloud data.

## What this does and does not establish

The per-workspace vault key is a meaningful local separation mechanism. It does **not**, by itself, prove end-to-end tenant isolation. The full path still needs verification across sign-in/sign-out, workspace switching, vault unlock/refresh, queued writes, exports/backups, background sync, cloud queries, and every RLS-protected table.

Likewise, industry profiles and filtered navigation do not prove that each industry has a dedicated panel. The present guild implementation classifies existing shared business headings into industry-specific pages. This is useful navigation, but it is not yet the target architecture of distinct shells, workflows, forms, dashboards, reports, and capability sets.

## Required implementation gates

1. **Tenant lifecycle:** test two users and multiple workspaces through create, switch, reload, sign-out, sign-in, offline edits, and recovery. Prove no local or cloud record crosses workspace boundaries.
2. **Storage inventory:** enumerate every persistent key and classify it as account-global, device-global, or tenant-owned. Reject tenant-owned writes when the active tenant context is absent or stale.
3. **Cloud authorization:** verify RLS for every tenant-owned table and storage bucket; browser role filtering must never be treated as authorization.
4. **Industry manifest:** define a typed manifest for every supported industry, including its route/shell, navigation, workflows, forms, KPIs, reports, permissions, and required modules. Mark unimplemented capabilities explicitly.
5. **Dedicated shells:** introduce the new shell incrementally alongside the current PWA. Do not replace the current runtime or service worker until routing, offline behavior, migration, and deployment compatibility are tested.
6. **Release evidence:** require unit/regression tests, real Postgres RLS tests, browser E2E, and offline/service-worker tests on the exact commit before merge.

## Explicit non-claims

This audit does not claim that all industry panels are implemented, that every local storage operation is tenant-safe, that subscription entitlements are enforced end-to-end, or that the SaaS is production-ready. Those claims require the gates above and evidence from the corresponding tests.
