# Xendit Test Checkout — Lead Developer Handoff

## Release status and boundaries

Implemented in VITAL Web and Services on `feat/vital/xendit-checkout`.
Xendit replaces the active Maya integration. This is a Test Mode integration,
not activation for real money. No keys have been read or committed, actual env files
changed, migrations executed, webhooks registered, or services deployed. Feature
branch commits/publication are for review only and do not activate the integration.

Cards and GCash are the only enabled checkout channels. Refund APIs, refund UI,
live activation, root deployment edits and other service repositories are excluded.
Existing paid-cancellation eligibility and manual `refund_pending` bookkeeping remain.
F2F remains booking-only. A virtual payment never bypasses consultation-code access.

## Credentials and exact settings

Create a **Test Mode secret API key** with **Money-in Write** (includes Read);
all other API permissions None. Obtain the separate webhook verification token
from Settings → Webhooks. No public API key is needed. Confirm the account's
actual test merchant Business ID with its dashboard; do not guess it from an API key.

Services API and worker, using read-only mounted files:

```dotenv
VITAL_EDA_ENABLED=true
VITAL_EDA_PAYMENT_ENABLED=true
VITAL_PAYMENT_PROVIDER=xendit
VITAL_XENDIT_ENVIRONMENT=test
VITAL_XENDIT_SECRET_KEY_FILE=/run/vital-config/xendit-secret-key
VITAL_XENDIT_BUSINESS_ID=<test-business-id>
VITAL_XENDIT_WEBHOOK_TOKEN_FILE=/run/vital-config/xendit-webhook-token
VITAL_XENDIT_WEBHOOK_ENABLED=true
VITAL_PAYMENT_APP_ORIGIN=https://bgh-one.life:3001
```

Worker additionally:

```dotenv
VITAL_EDA_PAYMENT_RECONCILE_ENABLED=true
```

Web:

```dotenv
VITAL_EDA_ENABLED=true
VITAL_EDA_PAYMENT_ENABLED=true
VITAL_XENDIT_WEBHOOK_ENABLED=true
```

The current shared Services runtime reads both files in API and worker, so mount
both files into both containers. Web receives neither secret. Mount files readable
only by the required container identities; never use `NEXT_PUBLIC_*` for secrets.
Keep existing origins, mTLS, actor signing, BFF service identity, database, broker,
Gateway and session configuration. Update root-owned env schemas/templates and
Compose mounts through their owner; repository examples do not deploy settings.

Xendit uses `https://api.xendit.co` for both modes. The adapter requires explicit
`test` configuration and `xnd_development_` credentials; the hostname is not proof
of sandbox access. V3 payment retrieval pins `api-version: 2024-11-11`.

Remove active Maya env requirements/mounts from the owning deployment after cutover.
`VITAL_PAYMENT_PROVIDER=maya` is retired and fails startup. Maya POST callbacks return
410. Keep historical migration files and payment/snapshot data. No PayMongo secret
is required when Xendit is selected; keep legacy webhook admission disabled unless
its historical operator explicitly needs it. Do not rewrite old provider lineages.

## Exact webhook registration

**Public URL:** `https://bgh-one.life/vital/webhooks/xendit`

**Web destination:** `POST /api/webhooks/xendit`

**Private Services destination:** `POST /internal/v1/payments/provider-webhook`

The public URL has NOT been deployed or tested by this work. Configure exact-path
HTTPS port-443 ingress to VITAL Web; rewrite the public path to its Web destination.
Preserve the JSON body and `x-callback-token` header. Do not forward to the homepage,
Gateway login, or expose private Services directly. Exempt this exact route from
interactive login/connection challenges, while retaining protections elsewhere.
Keep tokens out of request-body/header/access logs. Apply bounded ingress limits.

In Xendit's **Test Mode Webhooks** page, set the same URL on:

- **Payment Session Completed**
- **Payment Session Expired**
- **Payments API → Payment Status**

Leave Payment Token Status, Payment Request Status, Payment Verified, refunds and
legacy invoice callbacks unset for this integration. Do not switch to the legacy
webhook page. Use Test & Save only after routing and compatible builds are ready.
The supported events are `payment_session.completed`, `payment_session.expired`,
`payment.capture`, `payment.authorization`, and `payment.failure`.

Web bounds JSON to 32 KiB and reading to 3 seconds, strips unrelated provider data,
and signs the private relay. Services verifies the callback token in constant time
and the merchant before inserting reconciliation identifiers. No patient session
is required. HTTP 200 means durable acceptance, not a paid appointment. Database or
private transport failures must return a retryable failure. Duplicate notifications
are deduplicated; expired leases and out-of-order delivery are safe to retry.

## Migration, permissions and rollout

1. Preserve current image pins and inventory any uncertain historical attempts.
2. Apply Services Integrations migration **202612010001_xendit_checkout** using the
   tools/migrator process, never runtime database roles. It adds Xendit provider
   support, separate payment-request/capture identifiers, and a durable notification
   inbox. It does not reset data or modify historical snapshots.
3. Run the checked-in post-migration grants. API has SELECT/INSERT on the Xendit
   inbox; worker has SELECT/UPDATE. No runtime role needs DDL or migration ownership.
4. Configure API/worker/Web flags and secret mounts. Build/deploy compatible Web
   and Services revisions together; verify image digests and worker configuration.
5. Configure public ingress, register the three Test Mode callback topics and test
   token rejection plus durable acceptance. Do not enable live credentials.
6. Use fresh eligible virtual bookings for Cards and GCash acceptance. An old
   PayMongo/Maya attempt must not silently become a Xendit payment.

## Payment and recovery behavior

Checkout is one-time PAY / PAYMENT_LINK with automatic capture, PHP/PH and saving
payment methods DISABLED. Only the two configured test hosts are allowed:
`checkout-staging.xendit.co` and `dev.xen.to`. VITAL navigates in the current tab.

The canonical provider request and stable operation UUID are saved before the
external POST. Sessions, request IDs, payments and capture IDs are separate evidence.
The ledger remains integer centavos. Capture verification checks the merchant,
session/request chain, reference, appointment/lineage, currency, exact captured amount
and timestamp. Redirects, initiation, authorization and HTTP 202 cannot mark paid.

Repeated clicks reuse an active session. An ambiguous creation is never blindly
repeated: Xendit reference IDs are not treated as an idempotency guarantee. A verified
session notification can recover a lost creation response through its saved operation
reference and authoritative retrieval. Unknown notifications cannot create payments.
Without sufficient evidence the operation remains unresolved; preserve its history
and investigate provider diagnostics instead of clearing holds or resetting payment.

A verified closed/unpaid session or definitive creation rejection permits a new,
retained attempt. A failed channel attempt inside an ACTIVE session does not expire
it. Cancellation invalidates an active session through the provider and rechecks
its authoritative status, including races with successful payment. A paid historical
attempt is recorded and held for reconciliation rather than overwriting the current
checkout or silently confirming another appointment. No new staff-review page exists.

Worker delivery checks historical operation linkage as well as the current attempt.
The inbox retries up to ten deliveries with bounded backoff; payment reconciliation
also uses existing bounded leases/backoff. Inspect exhausted deliveries and provider
state explicitly. Do not rotate credential context during an ambiguous attempt
without retaining the original recovery evidence.

Receipts and collections support Xendit alongside historical provider data. Existing
PDF bytes remain immutable. Refund calls are never made for Xendit; a cancellation
cannot be displayed as refunded solely because it was requested.

## Standalone provider proof before application acceptance

Inside a trusted tools environment with the above test env and mounted secret files:

```sh
node --import tsx scripts/eda/xendit-sandbox-smoke.ts create /private/xendit-card-proof.json
node --import tsx scripts/eda/xendit-sandbox-smoke.ts verify /private/xendit-card-proof.json
```

Create writes synthetic references and its canonical request before contacting
Xendit. It refuses to overwrite an existing proof file, so ambiguous creates cannot
be accidentally retried. Open the checkout URL stored in the private file and use
Xendit's documented test payment procedure. Then run verify; it must report captured
success. If a creation response was lost, recover its session ID from the provider
and pass it as the last verify argument. Verification still checks the original
saved reference and amount. This proof never accesses VITAL databases or confirms an
actual appointment; a full application journey is required separately.

Repeat with a separate proof file and choose GCash. Never use real cards or wallets
for a sandbox demonstration. If either channel is unavailable, report the merchant/
channel restriction instead of changing the channel set silently.

## Acceptance and verification record

Required deployed journey, for BOTH Cards and GCash:

**Doctor accepts → Pay Consultation Fee → Xendit simulated checkout → authenticated
notification/retrieval → correct appointment confirmed → existing telemedicine access.**

Verify duplicate clicks, declined attempt with active session, expiry, explicit
retry, timeout-after-success, worker restart, delayed/duplicate notifications,
forged tokens, wrong merchant/amount, cancelled browser return, reschedule linkage,
manual paid-cancellation bookkeeping, receipt download and collections. Confirm
F2F makes no provider calls. No actual merchant credentials were available to this
implementation, so deployed provider acceptance remains the lead's responsibility.

Local results and remaining limits are recorded in `docs/xendit-implementation-status.md`.
The isolated migration regression requires `EDA_TEST_ISOLATED=yes` and an explicit
`EDA_TEST_XENDIT_DATABASE_URL` whose database name starts `vital_xendit_test_`.
It never imports dotenv or uses a runtime database. No isolated DB test ran here
because Docker's Linux engine is unavailable and no isolated database was supplied.

## Diagnostics and rollback

Use correlation IDs, operation IDs, allowlisted `XENDIT_*` codes, safe status codes
and inbox attempts. Never log key/token values, patient details, full provider
payloads or complete checkout URLs. Expected failures include missing mounts,
wrong merchant, live key, incorrect token, route/challenge interception and missing
worker grants; diagnose these separately from an actual unpaid/expired checkout.

For rollback, stop new checkout admission and callback intake, quiesce the worker,
retain migrations/inbox/attempt history, and restore compatible image/configuration
pins. Never reset uncertain payment records, silently switch a lineage's provider,
or roll back data by dropping the new columns/tables. Maya is not a working fallback.

## Provider references

- [Payment Sessions](https://docs.xendit.co/apidocs/create-session)
- [Session retrieval](https://docs.xendit.co/apidocs/get-session)
- [Payment retrieval](https://docs.xendit.co/apidocs/get-payment)
- [Session cancellation](https://docs.xendit.co/apidocs/cancel-session)
- [Webhook authentication and retries](https://docs.xendit.co/docs/handling-webhooks/)
