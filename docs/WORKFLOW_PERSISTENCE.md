# Workflow persistence

The workflow domain engine is loaded after the encrypted vault and business modules. Its persistence adapter stores each workflow transition as a separate snapshot in `hesabyar_workflow_instances_v1`.

## API

- `HesabyarWorkflowPersistence.create(definition, request, { id, idempotencyKey, now? })`
- `HesabyarWorkflowPersistence.decide(workflowId, { actor, decision, idempotencyKey, note?, now? })`
- `HesabyarWorkflowPersistence.cancel(workflowId, { actor, idempotencyKey, note?, now? })`
- `get(workflowId)`, `list()`, and `history(workflowId)` return cloned snapshots.
- Every write goes through `HesabyarVault.withSharedBusinessOperation`; a browser without the shared lock/vault support fails closed.

## Data and safety contract

- A new row is appended for every successful transition. Existing snapshots are not updated or deleted by this API.
- Reusing an idempotency key with changed request content is rejected.
- The collection is validated at startup and during encrypted-backup restore.
- The collection is capped at 5,000 snapshots. The adapter does not compact or delete audit history.
- The adapter only persists local encrypted-vault state. It does not provide cross-device synchronization or server-authoritative authorization.
- Actor roles and permissions passed to the domain engine are client-side policy inputs, not a security boundary. Do not use this module alone to authorize cloud or multi-user accounting operations.
- This phase does not create accounting vouchers. A later integration must validate approval server-side and then use `HesabyarFinancialPosting.post` with an idempotent operation identity.

<!-- CI validation mirror: same source snapshot as the stacked workflow-persistence PR. -->
