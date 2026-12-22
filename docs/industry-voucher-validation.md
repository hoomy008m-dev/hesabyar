# Industry voucher integration validation

This validation branch mirrors the stacked industry-voucher feature branch at the same application source revision. It exists only to trigger the repository push-based Quality Gate and Continuous Monitor workflows for a feature branch that is stacked on PR #143. Do not merge this validation branch; the review branch is `feat/industry-vouchers-branch-dimensions-20261222-r2`.

The application changes under test add the centralized industry-voucher adapter, branch-aware posting dimensions, chart accounts for retention receivables and customer advances, the correct output VAT account mapping, and their regression tests. The parent revision includes the inventory carrying-value rounding fix from PR #143.