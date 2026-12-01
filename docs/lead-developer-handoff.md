# VITAL Lead Developer Handoff Tracker

Last updated: 2026-12-02 (Asia/Singapore)

This repository copy is a release snapshot of the shared workspace master `outputs/VITAL_Lead_Developer_Handoff.md`. Update the master first for future additions, then refresh the repository copies when publishing.

This is the shared tracker for VITAL work requiring the lead developer's deployed logs, infrastructure access, configuration, migration execution, or live acceptance testing. Append future handoffs here rather than creating a separate file for every issue. Keep resolved entries and their evidence.

## Working rules

- Give each item a permanent `VITAL-HO-###` ID; never renumber existing items.
- Use statuses: **Open**, **In Progress**, **Blocked**, **Ready for Verification**, or **Resolved**.
- Separate observed failures, suspected causes, source changes, and deployed verification. A passing mock test does not establish a deployed fix.
- Record deployed commit/image references, verification date, and sanitized evidence before marking an item Resolved.
- Keep secrets, tokens, complete checkout URLs, clinical text, and patient names out of this file. Share sensitive diagnostics privately.
- This file records requested work; it does not itself approve deployment, migrations, data resets, or changes to real appointments/payments.

## Index

| ID | Handoff | Status | Needed from lead developer |
| --- | --- | --- | --- |
| [VITAL-HO-001](#vital-ho-001--f2f-mark-no-show-returns-http-500) | F2F Mark No-Show failure | Open | Sanitized deployed error and database/runtime checks |
| [VITAL-HO-002](#vital-ho-002--patient-search-projection-rollout) | Patient-name search migration and worker | Blocked | Approved release, Core migration/grants, initial worker population |
| [VITAL-HO-003](#vital-ho-003--deployed-portal-and-performance-acceptance) | Portal and performance acceptance | Blocked | Compatible deployment and live/synthetic acceptance evidence |

## Current source and release state

- Affected repositories: **vital-web** and **vital-services** only.
- Current feature branch in both: `fix/vital/booking-identity-performance`.
- Delivery authorized: commit and publish these feature branches only. No development/staging promotion, deployment or migration execution is included.
- Detailed source notes: [Services implementation status](https://github.com/CJ-Zurc/vital-services/blob/fix/vital/booking-identity-performance/docs/booking-identity-performance-status.md) and [Web implementation status](https://github.com/CJ-Zurc/vital-web/blob/fix/vital/booking-identity-performance/docs/booking-identity-performance-status.md).
- Existing older handoffs remain historical references; their payment/provider assumptions must not be treated as current instructions.

## VITAL-HO-001 — F2F Mark No-Show returns HTTP 500

**Status:** Open

**Reported test:** `VITAL-F2F-07`

**Owner:** Lead developer for deployed diagnostics; VITAL developer for the resulting code fix

**Root cause:** Not confirmed

### Observed failure

An overdue, Confirmed in-person appointment fails when its assigned doctor chooses **Mark No-Show**. The UI displays “This service is temporarily unavailable. Please try again later.” and continues showing Confirmed.

```text
PATCH https://bgh-one.life:3001/api/doctor/appointments/49625101-9da4-4dd9-9b1f-0c4038f0325e/no-show
HTTP 500 Internal Server Error
```

```json
{
  "success": false,
  "code": "EDA_UPSTREAM_REJECTED",
  "errorCode": "EDA_UPSTREAM_REJECTED",
  "message": "This service is temporarily unavailable. Please try again later."
}
```

The browser response hides the underlying Services exception. It does not establish whether the database enum, grants, a lifecycle statement, or another operation caused the failure. The reported request timestamp and correlation ID were not supplied.

### Required diagnostics

1. Record the Web/API/worker deployed commit or image references and the request timestamp/time zone. Correlate Web and Services logs using the same request/correlation ID.
2. Inspect the relevant Services exception privately. Return the SQLSTATE or exception type and the failing operation/stage, without credentials, SQL parameters, or clinical information.
3. Trace command preparation, membership/ownership checks, appointment locking/version checks, pending reschedule checks, status update, access revocation, appointment log insertion, outbox/audit events, and notification creation. Identify the failing stage before proposing a repair.
4. Verify migration `202611180001_f2f_booking` is installed in the **actual Core database used by the failing API**. Verify `AppointmentStatus` includes `no_show`; do not assume it is missing.
5. Check API runtime-role permissions on the tables/functions involved in the failing stage. Test the actual runtime role; successful access with a database owner is not sufficient evidence.
6. Check whether the transaction rolled back and whether the browser was showing stale data. Inspect privately; do not repair status manually or reset real appointments.

Read-only enum diagnostic:

```sql
SELECT n.nspname AS schema_name, t.typname, e.enumlabel
FROM pg_type t
JOIN pg_enum e ON e.enumtypid = t.oid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE t.typname = 'AppointmentStatus'
ORDER BY n.nspname, e.enumsortorder;
```

Use the owning deployment's log commands and container names. Repository documentation identifies the Services API and worker as `vital-eda-api` and `vital-eda-worker`; verify the deployed names first.

### Source work already prepared

- Existing in-memory tests pass for doctor-only outcomes, scheduled-end/overnight timing, pending-proposal denial, rollback, and replay behavior. These do **not** reproduce the deployed failure.
- A PostgreSQL owner regression was added to `vital-services/test/helpers/appointment-live.ts` in the existing isolated integration runner. It verifies one committed No-Show, replay, one outcome log, and no billing intent. It has not run locally because the required isolated infrastructure is unavailable.
- New unhandled-error diagnostics in `vital-services/src/eda/http/app.ts` record `event=vital.request.failed`, a safe correlation ID, allowlisted SQLSTATE, and operation class. This code is **not assumed deployed**. Do not expect these fields in current logs until an approved build containing them is deployed.
- Web now treats HTTP 202 as unresolved and retains a verified successful F2F outcome if its subsequent refresh fails. This is a UI-state correction, not a confirmed repair of the HTTP 500.

### Acceptance

- Reproduce using synthetic data in an approved test environment, then demonstrate Confirmed → No-Show after the scheduled end, including overnight Philippine-time visits.
- Repeated/concurrent commands cannot create duplicate outcomes or notifications; stale versions and pending reschedules remain denied.
- Unauthorized doctors and patients remain denied. Early attempts remain denied.
- No payment, refund, EHR case, clinical-record unlock, or patient acknowledgment is introduced.
- Record the proven cause, repair commit, migration/grant action if applicable, and deployed verification evidence here.

**Latest result:** Awaiting sanitized deployed diagnostics. No No-Show root-cause fix is claimed.

## VITAL-HO-002 — Patient search projection rollout

**Status:** Blocked — awaiting completed review and approved release

**Owner:** Lead developer / database and deployment owner

### Prepared change

Global patient-name search for doctor appointment pages uses a Services-owned projection, populated through existing trusted Auth profile APIs. Displayed names still use selected-page Auth enrichment; the projection is used for filtering before database pagination.

Supplied migration:

```text
vital-services/prisma/core/migrations/202612020001_patient_directory/migration.sql
```

It creates `patient_directory_state` and `patient_directory_entries`. Entries contain Core patient ID, Auth ID, name and generation; **no email or clinical history** is stored. This migration has not been executed.

### Required release sequence

1. Review and approve compatible Web/Services revisions; record their eventual commit/image references.
2. Use the established Core tools/migration procedure. Inspect all pending migrations before execution; this handoff does not authorize unrelated migrations.
3. Apply the owning post-migration API/worker grants. The repository script is `vital-services/docker/eda/postgres/grants.sql`; follow the deployment runbook for its correct database and role parameters.
4. Deploy compatible API, worker and Web builds together. **The new Core tables must exist before the new API starts serving appointment reads**, because its SQL references them.
5. Verify the worker has the existing trusted Auth profile configuration/credentials. No new secret or feature flag is introduced by this projection.
6. Verify initial generation publication and search against patients outside the first appointment page.

### Expected behavior

- Worker enrichment uses batches of 100 current Core patient members, refreshing approximately every five minutes.
- Failed refreshes retain the last published generation. Search before initial population returns retryable `PATIENT_DIRECTORY_INITIALIZING` rather than an empty result.
- Names in search can lag Auth edits by one refresh interval. Current selected-page names are still enriched from Auth.
- Patient names are visible to assigned doctors from booking; EHR records, clinical identifiers and writes remain under existing access-code rules.

### Acceptance

Verify initial population, global name search, membership scoping, Auth outage recovery, worker restart, and the absence of patient emails or clinical text in the projection/logs. Record migration state, runtime-role verification and published-generation evidence.

**Latest result:** Source and worker regressions pass; migration and live worker acceptance remain pending.

## VITAL-HO-003 — Deployed portal and performance acceptance

**Status:** Blocked — awaiting approved compatible deployment

**Owner:** Lead developer / QA with VITAL developer

### Checks to perform

- **Doctor appointments:** 20 per page, maximum 50 per request; global search and date/status filters apply before pagination. Verify Previous/Next, filter resets, stale-cursor recovery, deep links to appointments outside the loaded page, browser back/forward and refresh.
- **Schedule:** fetch the visible Philippine-time calendar month; include overnight visits crossing the boundary. Verify fast month changes discard stale responses and slot controls remain usable when appointment reads fail.
- **Performance:** use synthetic seeded data and representative runtime roles. Measure response times, returned row counts, owner/Auth calls and query plans. No measured database performance improvement or additional performance index is claimed from local mocks alone.
- **Names and records:** pending requests, acceptance, appointments, schedules, messages and notices show authorized patient names. Unrelated doctors remain denied. Code replacement/withdrawal/expiry still relock clinical access without hiding the name.
- **Messaging:** View Appointment opens the correct role's detail page; date/type are correct; back navigation restores conversation selection. Test uncertain-send replay and independent history failures.
- **Booking:** missing/whitespace required inputs show field-specific errors; conditional symptom fields and keyboard focus work. In-person summaries omit virtual fees and say Booking Only — No Payment Through VITAL.
- **F2F outcomes:** verify actual No-Show behavior after VITAL-HO-001 is diagnosed; distinguish failed writes from successful writes followed by failed refreshes.
- Inspect desktop/mobile layouts and real session restoration/expiry. Use synthetic appointments for mutations; do not alter real visits without separate authorization.

### Available local evidence

- 103 focused Services regression/route tests and 47 focused Web tests passed: **150 total**.
- Seven **mocked** Chromium messaging journeys passed, including desktop/mobile layouts.
- Type checks, Services production build, Web webpack production build and BFF ownership checks passed. Static inventory reviewed 191 routes; this is not deployed contract parity.
- Isolated PostgreSQL integration execution, measured query plans and full deployed acceptance remain pending.

**Latest result:** Local source/mocked verification only. Not yet verified against deployed services.

## Template for future handoffs

Copy this section, assign the next unused ID, and add it to the index:

```markdown
## VITAL-HO-004 — Short actionable title

**Status:** Open
**Owner:** Responsible developer/service owner
**Reported test / feature:** If applicable
**Dependencies:** Release, configuration, owner API or another handoff

### Observed behavior or requested outcome

### Evidence and confirmed findings

### Required lead-developer actions

### Acceptance and verification evidence

### Resolution

Cause, repair/release references, verification date and remaining limitations.
```
