# Credential, checkout, and scheduling recovery

## Ownership and rollout

Web and Services ship together. No schema migration or other repository changes
are required. This batch does not reset payments, reissue real credentials, or
repair the reported sandbox transaction. Source/mocked tests cannot establish the
original deployed provider failure; its sanitized server diagnostics are still needed.

## Credentials

POST `/api/admin/doctors/[authId]/credentials` is target-mode admitted. Web requires
same origin, canonical admin identity, current Core admin membership and a bounded
Core doctor lookup by **Auth ID** (separate from Core user ID). The private directory
read accepts `doctorAuthId`; public directory filters do not. The lookup works
without waiting for the searchable directory projection. Auth through Gateway
retains ownership of credential eligibility, temporary passwords and email.
Web forwards rotation/cookies and correlation, times out at 15 seconds, never
returns a password and prevents concurrent UI submissions.

## Checkout recovery

New checkout operations retain canonical adapter inputs in the existing requestBody
JSON, their provider operation UUID, original first-attempt time, and a SHA-256
credential/adapter-context fingerprint. No provider secrets are persisted there.
Identical provider retries use that original key, request and credential context.
Recovery has a conservative 23-hour cutoff inside PayMongo's documented 24-hour
idempotency window, at most five execution attempts, and exponential retry delays from 60 to 900 seconds.
An operation lease serializes worker and explicit refresh. Receipt validation still
checks sandbox mode, amount, currency and appointment/lineage bindings; authorization
is rechecked before a URL is exposed. Unknown is never interpreted as paid.

Pending/unknown browser commands are not frozen as completed results, including
legacy cached unfinished results. Responses add recoveryState and retryAfterSeconds;
Web distinguishes preparing/retrying, staff review, ready and failed. A 202 refresh
is not reported as complete. Checkout navigation stays in the current tab.

Configure the existing worker's VITAL_EDA_PAYMENT_RECONCILE_ENABLED=true for delivery.
Older attempts lacking exact request evidence, changed credential contexts, expired
windows and exhausted retries stay under review. Do not delete their operations or
clear holds just to obtain another checkout. Known sessions use ordinary retrieval.

### Staff recovery using existing tools

A current authorized payment-review admin inspects the existing private reviews
and review-detail operations through trusted tooling. Locate the original sandbox
session in the owning PayMongo account using its appointment and billing-lineage
metadata and original attempt details. Submit its provider session ID and current
payment version to the existing receipt-link operation over signed private transport.
Services retrieves that session and verifies provider bindings before linking it.
The tools are GET `/internal/v1/payments/admin/reviews`, GET
`/internal/v1/payments/admin/reviews/:paymentId`, and POST
`/internal/v1/payments/admin/reviews/:paymentId/receipt`. The receipt command
requires a current payment version and verified provider session reference.
The browser cannot supply authoritative payment facts. If no session can be verified,
leave the item unresolved and escalate; do not create a replacement blindly.
No admin recovery screen is introduced. This procedure has not been executed against
the reported appointment.

## Meetings and calendar

Appointment projections expose meetingAvailability: not_required, not_created,
processing, ready or needs_attention. Prepared resources never expose their link.
Missing resources no longer break an entire calendar; accepted appointments with
missing resources remain marked for reconciliation. Slot loading and appointment
loading fail independently, with a separate detail retry. Permissions and write-side
resource validation remain enforced. F2F stays booking-only. Reads never finalize
workflows or fabricate links; existing committed receipt recovery runs in the video
worker with VITAL_EDA_VIDEO_MAINTENANCE_ENABLED=true.

## Verification limits

### Rescheduled appointments and privacy-filtered relationship pagination

Doctor appointment lists omit relationship-load hints while identity access is
locked. Direct relationship reads apply the same visibility predicate before
calculating rows, totals, snapshots and cursors. A hidden relationship collection
therefore returns empty items, total zero and no next cursor; Web retains its
strict response validation. This fixes `APPOINTMENT_READ_RESPONSE_INVALID` after
rescheduling without unlocking identity or changing historical appointments.
The cursor binds the visibility state, and access is checked again after reading;
an access change during the read returns a snapshot conflict instead of stale
relationship data. Patient and currently authorized doctor reads retain their
existing relationships. No migration or Web change is needed. Source regressions
cover hidden totals, cursor validation, authorized rows and access closing during
a read; deployed verification still requires reproducing the reschedule journey.

Use focused credential, checkout, appointment-read and video regressions, paired
route review, type checks, builds and isolated mocked browser journeys. Live provider
recovery and real credential delivery require separate authorized acceptance.
The previously observed external Audit catalog parity mismatch is unrelated and
must not be hidden or repaired in the Audit repository as part of this work.


### Verification performed

- Web: 37 focused credential, checkout, appointment-read and BFF ownership tests
  passed; the credential rotation test also verifies the returned token and cookie.
- Services: payment/video/appointment-read suite (48), provider/profile suites (62),
  plus added association, bounded Auth-ID lookup, altered-evidence and interrupted
  execution regressions passed. Concurrent worker/refresh recovery reuses one key.
- Paired route tests: 8 passed; inventory reviews all 189 existing routes with no
  outstanding source-review gaps. Static review is not live contract parity.
- Web and Services type checks passed. Services production build passed. Web
  production webpack build passed; default Turbopack failed locally starting its
  CSS worker, including outside the sandbox. No unrelated CSS source was changed.
- Mocked Chromium desktop/mobile journeys passed for independent calendar loading
  and 202/retrying/staff-review payment feedback (four journeys). APIs were mocked;
  these do not verify actual Gateway, email, databases, workers or PayMongo traffic.
- No migrations, live payment recovery, credential delivery, commits, pushes or
  deployment were performed. The existing external Audit-contract mismatch remains
  outside this batch and was not revalidated against a deployed Audit service.
