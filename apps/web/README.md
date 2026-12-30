# HesabYar Next.js application foundation

This isolated App Router application is the first executable boundary for the approved migration to Next.js, React, TypeScript, and Tailwind CSS.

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
