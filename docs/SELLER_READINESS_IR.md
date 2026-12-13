# Seller and payment readiness — Iran

Status: **blocked for live payments**  
Current owner decision: no registered business/seller file and no merchant acceptance are available yet. This is a planning checklist, not legal or tax advice.

## 1. What this means today

- Do not enable live checkout, publish payment instructions, or accept customer funds through an unapproved personal or third-party account.
- Do not promise automatic monthly/yearly card charging. Plan for a fresh, user-authorized renewal payment each billing period unless a selected provider confirms a compliant recurring mandate in writing.
- Keep the existing public PWA usable; GitHub Pages is not a trusted billing or identity backend.
- It is safe to continue product development, conduct interviews, collect non-binding interest, and test pricing hypotheses. Make it explicit that no purchase is available yet.

## 2. Seller-readiness workstream

Complete these in order, confirming the current requirements with the relevant official authority and the chosen payment provider:

1. **Choose the seller of record.** Decide whether sales will be made by an eligible individual/sole proprietor or a registered legal entity. Consider liability, co-founders/partners, invoicing, support obligations and future business customers before choosing. Do not assume incorporation is always mandatory or that an individual is automatically eligible.
2. **Confirm tax and invoicing obligations.** Ask a qualified Iranian accountant/tax adviser which registrations, tax records, invoice format and reporting duties apply to this seller and this digital subscription product.
3. **Prepare identity and banking evidence.** Confirm the provider's current KYC requirements and whether the settlement bank account must be held in the seller's own name. Never use another person's identity or bank account as a workaround.
4. **Check online-business requirements.** Ask the provider and relevant official portals whether an e-commerce trust mark (نماد اعتماد), tax-system registration or other authorization is required for this exact sales channel and seller type. Record the answer and source; requirements can vary and change.
5. **Compare payment providers.** Only shortlist providers for which the chosen seller is eligible. Obtain written confirmation of onboarding documents, fees, settlement timing, refund/dispute handling, API/webhook documentation, sandbox access, and whether recurring mandates are actually supported.
6. **Complete provider onboarding.** Keep credentials in server-side secrets only. Never put merchant secrets in browser JavaScript, the static PWA bundle, GitHub Pages or the repository.
7. **Run sandbox and controlled verification.** Test successful, failed, abandoned, duplicate and delayed payments; verify webhook signatures; reconcile gateway references and toman/rial conversion. Enable live mode only after all release gates are signed off.

## 3. Product work that can proceed before acceptance

- Define Personal and Business plans and their entitlements without setting unvalidated prices.
- Build authentication, workspace membership, server-side authorization and subscription records on a backend.
- Implement a mock payment adapter for automated tests; it must be impossible to mistake it for a live payment.
- Build monthly/annual subscription states and renewal reminders. Until recurring billing is contractually confirmed, renewal requires a new explicit payment by the customer.
- Build a non-binding waitlist / early-access interest flow. Collect only necessary contact data, explain its purpose, protect it, and provide deletion/support contact details.
- Interview individual users and small businesses; record segment, key pain point, expected usage and price sensitivity. Do not represent an expression of interest as an order or paid subscription.
- Keep financial data export, local use and account deletion independent of subscription payment status.

## 4. Go-live blockers

Live payments must remain disabled until all are true:

- [ ] Seller of record and legal form selected.
- [ ] Applicable tax, invoicing and online-business requirements confirmed with qualified sources.
- [ ] Seller identity and settlement account accepted by the provider.
- [ ] Merchant account / acceptance contract approved.
- [ ] Provider's current API and webhook specifications reviewed.
- [ ] Backend deployed with secrets management, authenticated checkout creation and verified, idempotent webhooks.
- [ ] Amounts are stored as integer values with explicit currency unit; toman-to-rial conversion is tested at the gateway boundary.
- [ ] Refund, cancellation, failed renewal, grace period, data retention and customer support policies published.
- [ ] Sandbox tests and reconciliation pass; live credentials are not exposed to clients.
- [ ] Security and privacy review completed.

## 5. Decision log

| Item | Current state |
|---|---|
| Launch market | Iran |
| Customer groups | Individuals and businesses |
| Billing periods | Monthly and annual |
| Seller/business registration | Not available yet |
| Merchant acceptance | Not available yet |
| Payment provider | Not selected |
| Live payment | Blocked |
| Renewal method | Fresh customer-authorized payment unless recurring mandate is confirmed |
| Prices | Not set; validate with customer research |

## 6. Next decision required

The product owner must choose the intended seller route before provider comparison can become concrete:

- Eligible individual / sole proprietor, if permitted for this product and confirmed by the provider and tax adviser; or
- Registered legal entity.

This choice is not being made on the owner's behalf. Until it is made, work continues on provider-independent product foundations and non-binding market validation only.
