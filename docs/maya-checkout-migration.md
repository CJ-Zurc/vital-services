> Superseded by [Xendit Test Checkout](xendit-checkout-migration.md). This document records the historical Maya integration, not current runtime configuration.

# Maya Checkout Sandbox — Lead Developer Setup and Rollout

## Status and ownership

Implemented on `feat/vital/maya-checkout` in VITAL Web and Services. New checkout uses Maya when explicitly selected. Existing PayMongo records, identifiers, issued PDFs and uncertain operations remain intact. No real keys are in source. Actual environment files, root deployment configuration, Gateway/Auth/EHR/Audit repositories, webhook registration and deployed services were not modified.

**Public webhook to register after deployment:**

`https://bgh-one.life/vital/webhooks/maya`

**Web handler:** POST `/api/webhooks/maya`. This document does not certify that the public URL is currently reachable. The application form may store the planned URL now, but notification delivery will fail until routing and applications are deployed.

## Configuration: set these on the server

Services API **and** worker environment files:

```dotenv
VITAL_EDA_ENABLED=true
VITAL_EDA_PAYMENT_ENABLED=true
VITAL_PAYMENT_PROVIDER=maya
VITAL_MAYA_ENVIRONMENT=sandbox
VITAL_MAYA_PUBLIC_KEY_FILE=/run/vital-config/maya-public-key
VITAL_MAYA_SECRET_KEY_FILE=/run/vital-config/maya-secret-key
VITAL_MAYA_WEBHOOK_ENABLED=true
VITAL_PAYMENT_APP_ORIGIN=https://bgh-one.life:3001
```

Worker additionally:

```dotenv
VITAL_EDA_PAYMENT_RECONCILE_ENABLED=true
```

Web environment file:

```dotenv
VITAL_EDA_ENABLED=true
VITAL_EDA_PAYMENT_ENABLED=true
VITAL_MAYA_WEBHOOK_ENABLED=true
VITAL_MAYA_WEBHOOK_INGRESS_SECRET_FILE=/run/secrets/maya_webhook_ingress
```

Keep the existing valid `VITAL_BFF_SERVICE_AUTH_ID`, mTLS certificates, signing configuration, Gateway/session settings and database/broker configuration. The application origin remains the current patient-facing origin; change it only if that UI moves to a different origin. It is separate from the port-443 webhook origin.

### Secret files and mounts

- Create `maya-public-key` and `maya-secret-key` with the keys generated in Maya **Sandbox**, each containing only its key. Mount both read-only at the paths above into API and worker. Web receives neither provider key.
- Generate a separate 32-byte random ingress secret encoded as hex. The root staging overlay mounts it in Web at `/run/secrets/maya_webhook_ingress`. Configure the same value in the trusted HTTPS ingress.
- Restrict file permissions to required service identities. Do not put keys in `NEXT_PUBLIC_*`, Git, screenshots, URLs, shell command history or this handoff. Key prefixes alone do not prove sandbox access; verify the account dashboard and the sandbox endpoint.
- When Maya is selected, Services no longer requires `PAYMONGO_SECRET_KEY` or a PayMongo webhook secret to start. Set `VITAL_PAYMONGO_WEBHOOK_ENABLED=false` in Web and Services. Remove old mounts only after checking no legacy consumer still needs them; historical data must not be deleted.
- New .env.example entries are documentation, not active secrets or deployment changes.

### Root deployment work required from the lead

Use the companion root deployment revision for the API/worker/Web environment templates, staging ingress mount and Caddy routing. Follow the root [staging maintenance runbook](../../docs/deployment/staging-server-maintenance-cheatsheet.md#vital-maya-sandbox-cutover) for preflight, legacy inventory, rollout and recovery.

## Port-443 webhook routing

Configure the trusted HTTPS ingress to:

1. Accept POST `https://bgh-one.life/vital/webhooks/maya` on port **443**, with a valid certificate.
2. Rewrite/proxy this exact path to VITAL Web `/api/webhooks/maya`; preserve the request body and JSON content type. Do not route to the homepage, Gateway login, or the private Services API directly.
3. Restrict caller IPs to Maya's documented Sandbox IPs: `13.229.160.234` and `3.1.199.75`. Confirm the actual trusted proxy chain; never accept an arbitrary browser-supplied forwarded IP as proof.
4. Remove any inbound `X-Vital-Maya-Ingress` value and inject the configured ingress secret. The Web handler checks it in constant time. It does not trust session cookies or forwarded-IP headers for webhook authorization.
5. Preserve delivery without redirecting. Do not apply an interactive login, challenge page, or CSRF browser flow to this exact provider endpoint. Keep normal protection on all other routes.

Web accepts at most 32 KiB JSON and relays only the provider payment ID, request reference and supported status to Services over signed mTLS. Services persists an idempotent notification inbox before Web returns 200. Database/transport failure returns retryable 503. Unknown notifications never create payments or appointments; race conditions are retried by the worker with a bounded attempt count.

Enable Maya events `PAYMENT_SUCCESS`, `PAYMENT_FAILED`, `PAYMENT_EXPIRED`, `PAYMENT_CANCELLED` for that URL. Current Payment payloads use `status`; the relay also accepts the documented `paymentStatus` alias and rejects conflicting values. Do not send fake production/customer payloads to test this registration.

## Schema and rollout order

Supply/apply the additive Integrations migration `202611300001_maya_checkout` using the existing tools/migrator process. **It has not been executed by this implementation.** It adds provider-neutral payment IDs/current checkout operation linkage and `maya_webhook_notifications`; existing PayMongo IDs are backfilled into the neutral field without changing original fields or PDFs.

Run the existing post-migration grant provisioning so API can insert notifications and worker can read/update the inbox and payment state. Runtime roles must not get migration/DDL ownership. Rebuild compatible Web/Services images, deploy API and worker with Maya files/configuration, deploy Web with ingress-secret configuration, and configure the edge route. Verify exact image revisions/digests, not just branch tags. Then update the Maya webhook and run the sandbox journey below.

No live payment-mode switch is implemented. Non-sandbox Maya configuration is rejected. Default provider remains PayMongo unless `VITAL_PAYMENT_PROVIDER=maya` is explicitly set.

## Behavioral changes and compatibility

- Internal ledger arithmetic remains integer PHP centavos. Maya receives the corresponding decimal amount and a stable operation UUID as `requestReferenceNumber`.
- Create Checkout uses the public key. Retrieval uses the secret key. Hosted checkout URLs must use HTTPS on either `payments-web-sandbox.paymaya.com` or `payments-web-sandbox.maya.ph`. Verify payment through the Maya API.
- Authoritative retrieval must match the stored reference, payment/session ID, amount and currency. Appointment ownership/lineage/version checks remain in place. Only verified success advances payment-dependent appointment behavior; authorization/processing states do not count as paid.
- Ambiguous creation is recovered through retrieval by reference, not another blind POST or PayMongo's idempotency policy. Multiple/no reference matches remain unresolved. A pending transaction whose original redirect URL was lost is not given a fabricated URL; verified paid outcomes can still reconcile. Persistent ambiguity needs investigation before another attempt.
- Explicit retry after a definitive creation rejection with no provider session, or a verified closed/failed attempt, creates a new operation and retains the earlier reference. Unknown attempts continue through retrieval using their original reference. Known checkout IDs use ordinary retrieval.
- Notifications are hints to reconcile, never authority to mark paid. Duplicate/out-of-order notifications cannot create additional payments or regress verified success.
- New return page: `/payment/return`; historical `/payment/paymongo/return` remains compatible. HTTP 202 stays unresolved. Checkout navigation uses the current tab. No dedicated staff-review page was introduced.
- Inventory legacy attempts with the root read-only PayMongo inventory. Confirm a legacy payment is closed and unpaid before using the existing cancellation flow and booking a new appointment for Maya. Preserve historical payments, uncertain operations, and their holds.
- Receipts and completion checks use provider-neutral identifiers. Previously saved PDF bytes/hashes remain authoritative. Collections include verified Maya and historical PayMongo activity with a provider breakdown; externally confirmed refunds remain excluded.
- F2F remains booking-only. Existing virtual acceptance, payment eligibility, cancellation/rescheduling policies, and signed transport stay in effect.

## Refunds deferred

Maya void/refund API calls are deliberately not enabled. Existing cancellation eligibility is preserved: eligible Maya refunds become `refund_pending` for manual resolution; ineligible cancellations remain non-refundable. Nothing is marked refunded from a request alone. Existing verified external-resolution controls remain available. Recheck merchant capabilities before a future automatic-refund phase.

## Sandbox acceptance checklist

1. Confirm API/worker/Web start successfully with the correct mounted files, provider selector, flags and least-privilege grants. Confirm no provider keys are in Web.
2. Test the port-443 endpoint: missing/wrong ingress authentication must be rejected; valid Maya delivery must be queued before acknowledgment. Verify receipt in Services inbox and worker scheduling.
3. Use a **new** eligible virtual booking. Create checkout, verify the PHP amount and sandbox URL, and complete a simulated payment using Maya's documented sandbox card/wallet.
4. Verify notification or explicit status retrieval advances the correct appointment. A cancelled browser return or forged callback must not mark paid.
5. Exercise failure, expiry, duplicate clicks, duplicate notifications, delayed notification before response persistence, worker restart and timeout-after-provider-success. Confirm only one uncertain creation and stable reference recovery.
6. Test explicit retry only after verified expiry/failure, amount/reference mismatches, historical PayMongo reads/PDFs, and an eligible cancellation remaining refund-pending.
7. Compare collections/receipt identifiers against verified provider records. Verify patient and assigned-doctor permissions and F2F boundaries.

Capture sanitized correlation/operation IDs, status codes and `payment.operation_unresolved` diagnostic codes (`MAYA_*`), never keys, clinical intake, card/customer details or full checkout URLs. Confirm Maya account capabilities: developer-generated application keys do not automatically establish merchant-linked UAT access, webhook delivery or refund permissions.

### Rollback

Keep the additive migration/data. If rollout fails, disable new checkout/Web webhook admission and stop Maya reconciliation before rolling back application images. Preserve inbox/attempt/payment history and image pins. Do not switch existing Maya lineages to PayMongo, reset holds, or relabel transactions paid/refunded. Reconcile outstanding Maya attempts with a compatible build before re-enabling payment-dependent workflows.

## Verification record

Local automated checks use mocked provider transports and transactional memory fixtures. Static migration/schema checks do not execute migrations. The final implementation report records passing suites/builds and any skipped checks. Live Maya calls, key installation, webhook registration, edge configuration, migration execution and deployed sandbox acceptance remain with the lead developer.

References: [Checkout integration](https://developers.maya.ph/reference/accept-one-time-payment-using-maya-checkout), [Maya webhook configuration](https://developers.maya.ph/reference/configuring-your-webhook-for-maya-checkout), [Retrieve by reference](https://developers.maya.ph/reference/getpaymentviarequestreferencenumber-1).


### Checks completed in this implementation

- Web focused payment/ownership/read/webhook suites: 46 passed. Additional webhook alias tests passed after normalization changes.
- Services focused payment/provider/receipt/reporting/schema suites: 73 passed, one existing PostgreSQL-dependent webhook test skipped. Added Maya runtime-file startup and mismatched-evidence regressions passed; targeted replay/checkout regressions also passed.
- Paired route contract checks: nine passed; inventory covers 190 API routes. Static source fingerprints were refreshed for the new relay and changed shared contracts.
- Web TypeScript checks and webpack production build passed. Services production build and final emitted TypeScript compilation passed. Focused Web ESLint check passed.
- Two mocked production-build Chromium journeys passed at 390px and 1440px. They check current-tab Maya navigation, unresolved browser return/refresh, and the verified appointment display. Screenshots were inspected for layout. Browser APIs/provider pages were intercepted; this is not live Maya acceptance. The local server also reported missing unrelated production Auth/TRACE configuration on preloaded routes; this environment is not a complete production integration setup.
- No database migration was executed, including on an isolated database. The migration-history/schema test is static; real PostgreSQL inbox/lease/rollback behavior still needs the isolated deployment test environment. No live Maya/provider calls, real keys, environment-file edits, webhook registration, commits, pushes or deployment were performed.
