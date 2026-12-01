# Xendit Implementation and Verification Status

## Delivered source

Web and Services deliver this work on `feat/vital/xendit-checkout` branches from
fetched development. Feature commits/publication are authorized for review. No PRs,
runtime migrations, credential edits or deployment are included.

Implemented: hosted PHP Cards/GCash checkout; test-only mounted credential loading;
durable attempt evidence and safe replay; capture verification; notification inbox,
token validation and worker delivery; additive migration and scoped grants; Web
callback/return/URL contracts; provider-aware reporting; Maya callback retirement;
manual cancellation bookkeeping; operator sandbox proof and deployment handoff.

## Passing checks

- Services production build (`npm run build`, including Prisma client generation).
- Services and Web TypeScript checks.
- Full Web unit/regression run: **384 passed**, no failures.
- Payment/association/receipt/appointment-consumer focused regressions passed.
- Final Xendit provider/runtime/inbox tests: **7 passed**; durable payment workflow
  tests: **4 passed**, including timeout recovery and historical-attempt protection.
- Final paired route review: **191 routes, zero unreviewed**; the route plus provider/
  inbox regression run passed **15 tests** before the additional runtime test.
- Web BFF ownership check and final callback/checkout regressions passed.
- Mocked Chromium journeys at **390px** and **1440px** passed **2 tests**, using the
  dedicated `playwright.xendit.config.ts` with synthetic runtime configuration.
  These verify same-tab checkout, unresolved returns, refresh feedback and paid UI;
  provider and VITAL API responses are mocked, not live merchant integration.

## Broad Services run and unrelated failure

The broader run reported **575 passed, 3 failed, 6 skipped**. Two failures were
source-fingerprint assertions during active editing; fingerprints were refreshed
and the full route-contract suite subsequently passed. The remaining failure is
`publisher vocabulary stays in parity with the scoped BGH Audit receiver` in
`test/eda-audit.test.ts`: Services includes `vital.appointment.appeal_started` and
`vital.appointment.invalid`, which the adjacent Audit receiver vocabulary lacks.
Those sources were not changed by this payment feature. No Audit repository edits
or test suppression were made.

## Required deployed verification / local limits

- No actual Xendit credentials were read or used. Both Cards and GCash account
  capabilities, actual webhook delivery and final appointment confirmation remain
  to be verified by the lead using the handoff.
- No schema migration ran against a runtime database. The isolated Xendit migration
  test was explicitly skipped: no isolated DB was supplied, and Docker's Linux
  engine is unavailable locally. The regression is supplied with strict isolated
  database-name guards for the lead to run.
- Default Next/Turbopack build failed locally in its CSS worker process; webpack
  production build was used successfully instead. This is not evidence that the
  default Turbopack command passes in the deployment environment.
- Initial browser attempts had local server/configuration issues. The final
  dedicated production-browser configuration uses synthetic settings and passes;
  it does not certify Gateway, CSP/ingress, merchant or full live deployment behavior.

See [the lead handoff](xendit-checkout-migration.md) for exact secret-file mounts,
webhook topics, rollout order, safe recovery, sandbox proof and rollback.
