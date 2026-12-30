# HesabYar Next.js application foundation

This is the new application foundation for the **entire HesabYar product** migration to Next.js, React, TypeScript, and Tailwind CSS—not a separate product and not the final scope. The migration covers the complete accounting core, every existing business module and industry panel, authentication, workspaces and roles, subscriptions and payments, tenant-safe PostgreSQL data, encrypted storage and sync, backups and restore, reports, printing, and PWA/offline behavior. The café/restaurant panel is the first delivery priority; it is not the product boundary.

This app is currently only the first isolated foundation. The legacy root application remains operational until feature parity, data integrity, security, and end-to-end tests prove each migration stage.

## Run

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

## Migration safety rules

- The existing root-level PWA remains the production entry point during the migration.
- This app does not import, rewrite, or migrate financial data from the legacy application yet.
- Do not point production traffic at this app until authentication, tenant isolation, financial parity, offline behavior, and restore tests pass.
- Migrate one bounded workflow at a time behind an explicit route boundary; preserve the existing visual theme and RTL behavior.
- PostgreSQL access must be server-side and tenant-scoped. Never expose service-role credentials to client components.
