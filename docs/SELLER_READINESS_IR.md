# Seller and payment readiness — Iran

Status: **blocked for live payments**  
Current owner decision: start as an individual seller in the owner's own name; no registered business/seller file and no merchant acceptance are available yet. Eligibility is not yet verified. This is a planning checklist, not legal or tax advice.

## 1. What this means today

- Do not enable live checkout, publish payment instructions, or accept customer funds through an unapproved personal or third-party account.
- Do not promise automatic monthly/yearly card charging. Plan for a fresh, user-authorized renewal payment each billing period unless a selected provider confirms a compliant recurring mandate in writing.
- Keep the existing public PWA usable; GitHub Pages is not a trusted billing or identity backend.
- It is safe to continue product development, conduct interviews, collect non-binding interest, and test pricing hypotheses. Make it explicit that no purchase is available yet.

## 2. Seller-readiness workstream

Complete these in order, confirming the current requirements with the relevant official authority and the chosen payment provider:

1. **Seller route selected: individual in the owner's own name.** Do not create a company solely as an assumed prerequisite. First verify that the owner's identity, tax status, bank account, business address and activity qualify for an individual e-commerce acceptance. If any provider or authority requires a legal entity for this exact activity, pause and reassess rather than borrowing another person's identity or bank account.
2. **Confirm tax and invoicing obligations.** Review/create the owner's individual income-tax business file through the official tax portal and ask a qualified Iranian accountant/tax adviser which registrations, tax records, invoice format and reporting duties apply to this digital subscription product. The required tax activity classification must match the actual software subscription activity.
3. **Prepare identity and banking evidence.** Check the provider's current KYC list for the individual seller: identity verification, mobile number ownership, bank account/IBAN in the seller's own name, address/postal code and any required business permit. Confirm each item directly with the provider. Never use another person's identity or bank account as a workaround.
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
| Seller route | Individual in owner's own name (selected; eligibility pending) |\n| Seller/business registration | Not available yet |
| Merchant acceptance | Not available yet |
| Payment provider | Not selected |
| Live payment | Blocked |
| Renewal method | Fresh customer-authorized payment unless recurring mandate is confirmed |
| Prices | Not set; validate with customer research |

The owner confirms that they are currently resident in Iran. This is self-reported; practical onboarding and KYC still depend on the selected provider's current rules.

The owner confirms having an individual tax file / tax account. This is self-reported; activity classification, filing status and obligations for software subscriptions still need confirmation with the tax portal or a qualified Iranian tax adviser.

The owner confirms having a verifiable address and postal code available for seller onboarding. This is self-reported; the payment provider must still accept the address evidence and confirm whether it must match a specific registered activity location.

The owner confirms that no dedicated domain has been registered for Hesabyar yet. Domain selection and registration are therefore an outstanding launch task; do not assume a domain or eNAMAD approval exists.

The owner confirms that they do not yet have an IRNIC account / NIC handle. Creating and verifying an IRNIC account, then checking and registering an available domain in the owner's own name, remains pending. Do not represent hesabyar.ir as available or registered until verified in IRNIC.

## 6. Owner-provided readiness update

The owner reports having both an Iranian mobile number and an Iranian bank account. This is self-reported and still needs provider-side verification that the mobile number and settlement account are registered to the same individual seller and meet current KYC requirements.

Still to confirm:
- Individual tax file / taxpayer workbench status.
- Verifiable seller address and postal code.
- Whether a suitable domain and eNAMAD (or another applicable authorization) are available or required for the chosen provider.
- Current country of residence and practical ability to complete Iranian seller KYC and onboarding.

## 7. Next decision required

The product owner must choose the intended seller route before provider comparison can become concrete:

- Eligible individual / sole proprietor, if permitted for this product and confirmed by the provider and tax adviser; or
- Registered legal entity.

This choice is not being made on the owner's behalf. Until it is made, work continues on provider-independent product foundations and non-binding market validation only.
