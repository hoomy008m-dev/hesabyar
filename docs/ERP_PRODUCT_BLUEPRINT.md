# Hesabyar — ERP Product Blueprint

## Vision
Evolve Hesabyar from a reliable financial-management application into an integrated, modular business platform for individuals, shops, and small-to-medium businesses. The product must prioritize correctness, data ownership, security, and usability over breadth.

## Product principles
- One coherent platform, not disconnected mini-apps.
- Financial records are the source of truth; operational modules post traceable effects to finance.
- Modular activation: users see and use only modules relevant to their plan and workspace.
- Multi-workspace architecture: personal and business data are isolated.
- Every consequential action is auditable and reversible where accounting rules permit.
- Offline-friendly workflows where safe; synchronization must never silently overwrite user data.
- No paid infrastructure or service is introduced without explicit owner approval.
- Never claim integrations, compliance, or automation until implemented and tested.

## Product domains and dependency order

### Foundation — Financial core
- Accounts, categories, transactions, transfers, receivables, payables, debts, loans.
- Double-entry-ready ledger model and immutable audit trail for posted financial events.
- Reconciliation, period filters, cash-flow views, exports, backups, restore validation.
- Currency, precision, date/time, and rounding rules documented and tested.

### Operations
1. Sales and invoicing: quotes, orders, invoices, returns, discounts, taxes, customer balances.
2. Purchasing: suppliers, purchase orders, bills, returns, landed cost.
3. Inventory: products, variants, warehouses, stock movements, reservations, valuation, low-stock alerts.
4. Treasury: cash and bank accounts, payment instruments, settlement matching, cash forecasting.

### Customer and organization management
5. CRM: leads, customers, contacts, activities, follow-ups, consent and communication preferences.
6. Workforce: staff profiles, roles, attendance, shifts, leave, payroll preparation and approvals.
7. Production (later, where demanded): bills of materials, work orders, material consumption, output and costing.

### Intelligence and connectivity
8. Management dashboards: role-based KPIs with drill-down to source records.
9. AI assistant: explain reports, answer questions over authorized workspace data, flag anomalies, draft actions for human approval. AI must not silently post financial transactions.
10. Integrations: online stores, marketplaces, point-of-sale systems, banking/payment providers, tax systems. Each integration requires documented API scope, consent, error handling, retries, reconciliation and monitoring.

## Architecture gates
- Do not add business modules by storing unrelated data in the existing transaction model.
- Define a domain model, ownership boundaries, validation rules, and migration strategy before each module.
- Server-side authorization and tenant isolation are mandatory before multi-user business workspaces or cloud sync.
- Entitlements and subscription state must be validated server-side before paid features are enforced.
- Payment credentials and secrets must never be shipped to browser code.
- External integrations must use server-side secrets and signed/verified callbacks where applicable.
- AI access must inherit the same workspace permissions as the user and must not train on private business data by default.

## Delivery sequence
- Phase 0: stabilize current financial core; document current behavior and baseline tests.
- Phase 1: complete finance workflows, reconciliation, exports, backup/restore and accessibility.
- Phase 2: introduce a versioned domain/data layer and migration-safe persistence.
- Phase 3: sales, invoices, customers and supplier workflows.
- Phase 4: inventory and treasury, linked to sales and purchasing.
- Phase 5: secure accounts, business workspaces, roles and audit history.
- Phase 6: CRM and workforce; production only after validated customer demand.
- Phase 7: management dashboards and permission-aware AI assistant.
- Phase 8: integrations and subscription commercialization, after legal/provider readiness.

## Definition of done for every module
- Requirements and user flows documented.
- Data model and migration/rollback plan reviewed.
- Input validation and permission checks implemented.
- Empty, loading, error, offline and recovery states designed.
- Unit/regression tests plus browser-level critical-path tests pass.
- Financial totals reconcile to source records.
- Backup/export behavior documented and tested.
- No regressions in existing workflows.
- Release notes and known limitations recorded.

## Initial scope guard
The immediate next development milestone is not the full ERP. It is an audit of the existing app and a prioritized, test-backed improvement plan for the financial core. No production architecture rewrite, paid service, live payment, or claimed integration is authorized by this roadmap alone.
