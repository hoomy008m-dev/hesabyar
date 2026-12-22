# Hesabyar Commercialization Plan

Status: foundation / decision document  
Product model: monthly and annual subscriptions  
Target customers: individuals and businesses

## Product direction

Hesabyar will be offered as one product with two customer workspaces:
- **Personal**: one person's private finances, accounts, transactions, budgets, debts, loans, reports and encrypted backup.
- **Business**: a business workspace with organization ownership, multiple members, roles, shared accounts/records, business reporting and an auditable activity history.

Both customer groups can choose monthly or annual billing. Launch market: Iran. Primary display currency: toman; payment integration amounts must be normalized to the gateway's required rial unit at the server boundary. Legal seller/entity, tax treatment and payment provider remain to be confirmed.

## Current baseline and constraints

- The current application is a static PWA hosted on GitHub Pages.
- Existing financial data and security flows are primarily device/local-storage oriented.
- GitHub Pages is static hosting; it is not an authentication, subscription, database or payment backend.
- Existing local users must not lose data during any migration.
- A green CI run proves only the automated checks that ran; it does not certify production security, legal compliance, payment handling or physical-device compatibility.

## Zero-budget launch decision

The owner has approved a **0 toman upfront budget** for commercialization. Treat this as a hard constraint until the owner changes it.

- Keep the existing GitHub Pages PWA and current production deployment; do not purchase a domain, hosting, SMS credits, ads or paid development tools.
- Use free-tier tools only where their current limits and terms are suitable. Do not promise unlimited capacity or production-grade availability from a free tier.
- Start with product polish, local-first improvements, automated tests, customer interviews and a clearly non-binding interest list. Do not collect sensitive financial data or accept payments through an improvised workaround.
- Use the existing GitHub Pages address temporarily. A custom domain is deferred, not a blocker for product validation.
- Do not implement live authentication, cloud financial-data storage or payment processing until a suitable backend, privacy/security design and funding path are available. Mock billing may be used for development only and must be visibly non-live.
- Any unavoidable provider, legal, tax or infrastructure charge must be disclosed and approved by the owner before it is incurred. Never create a paid service or subscription on the owner's behalf.

## Release gates

### Gate 0 — Product and market decisions

- [x] Confirm first launch country/market: Iran.
- [x] Set customer-facing currency convention: toman; store integer amounts with an explicit currency/unit and convert to rials only at the payment adapter boundary.
- [ ] Confirm legal seller/entity, required tax/invoice rules and eligibility to obtain a payment gateway. **Blocking: merchant acceptance is not yet available; individual seller eligibility and activity-specific obligations still require provider/authority confirmation.**
- [ ] Evaluate Iranian payment providers only after seller eligibility is clarified; compare onboarding requirements, API reliability, refund/verification flow and recurring-payment capability.
- [ ] Do not assume automatic card charging is available. If a provider does not offer a compliant recurring mandate, implement monthly/annual subscriptions with renewal reminders and a fresh user-authorized payment each cycle.
- [ ] Confirm SMS provider and phone-number verification/recovery flow.
- [ ] Define cancellation, refund, failed-payment grace period and data-retention policies.
- [ ] Validate willingness to pay with individual users and small businesses before setting prices.

### Gate 1 — Product packaging

Create a server-controlled entitlement catalogue. Initial proposed packaging (not yet implemented):

| Capability | Personal | Business |
|---|---|---|
| Private financial workspace | Included | Included in organization workspace |
| Accounts, transactions, debts and loans | Included | Included |
| Personal financial reports | Included | Included |
| Multiple team members | Not included | Planned |
| Roles and permissions | Owner only | Planned |
| Shared business workspace | Not included | Planned |
| Activity/audit history | Personal security events | Planned business audit trail |
| Monthly/annual subscription | Yes | Yes |

Do not enforce paid access only in client-side JavaScript. Entitlements must be checked by the trusted backend.

### Gate 2 — Backend and identity architecture

Before adding cloud sync or billing, choose and document:
- Authentication provider and account recovery.
- Relational database and migration strategy.
- Tenant model: personal workspace and organization workspace.
- Authorization rules enforced server-side for every read/write.
- Encryption model, key ownership, backups and recovery.
- Data export, account deletion and retention.
- Rate limits, abuse protection, audit logs and operational monitoring.

Suggested minimum domain entities:
- users
- workspaces (personal or business)
- workspace_memberships
- roles / permissions
- subscriptions
- subscription_events (provider webhook ledger, idempotent)
- entitlements
- invoices / payment references (store provider references; do not store card data)
- audit_events

Every financial record must be scoped to a workspace. Never rely on a workspace ID supplied by the browser without checking the authenticated user's membership and permission on the server.

### Gate 3 — Safe migration and synchronization

- [ ] Keep the existing local-only app usable while backend work is developed.
- [ ] Build an explicit, previewable import from current local data.
- [ ] Validate imported data and totals before committing.
- [ ] Make migration idempotent and recoverable; never silently overwrite local data.
- [ ] Provide encrypted export and restore independent of subscription status.
- [ ] Test two devices, offline edits, conflict handling and account recovery.

### Gate 4 — Subscription lifecycle

- [ ] Checkout is created server-side.
- [ ] Provider webhook signature is verified server-side.
- [ ] Webhook processing is idempotent and replay-safe.
- [ ] Subscription states cover trial (if offered), active, past_due, canceled, expired and refunded.
- [ ] Access changes only from trusted provider events / server reconciliation.
- [ ] Users can see plan, renewal date, payment state and cancellation controls.
- [ ] Failed payment and grace-period behavior is explicit.
- [ ] Payment card data is handled only by the payment provider.

### Gate 5 — Business readiness

- [ ] Organization creation and owner transfer.
- [ ] Invite, remove and role-change members.
- [ ] Enforce least-privilege roles.
- [ ] Audit sensitive actions and exports.
- [ ] Verify tenant isolation with automated cross-workspace access tests.
- [ ] Provide clear business onboarding and data ownership guidance.

### Gate 6 — Launch readiness

- [ ] Privacy notice, terms, subscription terms and refund/cancellation policy reviewed for launch market.
- [ ] Support contact and incident-response process.
- [ ] Monitoring for uptime, API errors, payment webhook failures and suspicious access.
- [ ] Restore drill from production backup.
- [ ] Independent security review / penetration test before handling real customer financial data.
- [ ] Closed beta with real users and explicit feedback loop.

## Non-negotiable acceptance criteria

1. A user cannot read or modify another user's or another organization's data, even by changing request IDs.
2. Subscription state cannot be forged by editing browser storage or JavaScript.
3. Canceling a subscription never silently deletes a customer's financial records.
4. Customers can export their data in a documented format.
5. Existing local data remains recoverable during and after migration.
6. Financial totals reconcile before and after import, sync and restore.
7. No payment card number or security code is stored by Hesabyar.
8. Automated tests cover personal and business tenant isolation, permissions, webhook replay, subscription expiry and migration rollback.

## Immediate implementation sequence

1. Keep production main stable; use feature branches and reviewed pull requests.
2. Keep seller/legal readiness on a no-cost research track; do not apply for paid services or accept money until costs and eligibility are confirmed. See `SELLER_READINESS_IR.md`.
3. Use `docs/LAUNCH_VALIDATION_KIT.md` to validate demand with 10 interviews (5 individuals, 5 small businesses), sample data and non-binding interest only; no payment collection.
4. Build backend identity, workspace and authorization foundation before cloud sync.
5. Build subscription lifecycle and server-side entitlements with a mock payment adapter; keep live checkout disabled.
6. After seller eligibility is confirmed, select a provider and implement its verified server-side checkout/webhook adapter.
7. Add personal migration/sync, then business collaboration.
8. Run closed beta, operational checks and security review before public paid launch.

## Decisions still required from product owner

- First launch market/country: **Iran**.
- Primary customer-facing currency: **Toman** (gateway adapters must handle rial conversion explicitly).
- Legal seller / business entity: **Individual seller in owner's own name selected; no business or merchant-acceptance file currently exists, and eligibility remains to be verified. Live payment activation is blocked.**
- Payment provider available to that seller: **Not yet selected; verify eligibility and recurring-payment terms directly with providers**.
- Subscription renewal: **Monthly and annual plans; automatic recurring debit is not assumed. Manual renewal is the safe fallback unless a compliant recurring mandate is confirmed**.
- SMS provider: **Not yet selected**.
- Whether businesses need multiple staff accounts at launch: **Not yet confirmed**.
- Whether offline-first operation is mandatory: **Recommended, with safe sync/conflict handling**.
- Proposed prices (to be validated, not guessed): **Not yet set**.


## Owner-approved budget constraint

- Commercialization budget: **0 toman** until the owner explicitly approves a change.
- Custom domain / IRNIC account: deferred; neither is represented as purchased or registered.
- Hosting, SMS, payment gateway and paid marketing: no paid commitments authorized.
