# Doctor-first consultation completion

## Contract

New patient completion acknowledgments require doctorConfirmedAt. Services rejects premature calls under the appointment lock with HTTP 409 APPOINTMENT_DOCTOR_CONFIRMATION_REQUIRED before confirmation timestamps, deadlines, snapshots, clinical writes or events change. Ownership, current membership, versions, payment association, holds and proposals remain enforced. Existing early acknowledgments and matching historical operation replays remain valid; the doctor can complete those visits after diagnosis and snapshot prerequisites succeed.

Appointment collection snapshots now include optional completion metadata: canConfirmDone (viewer-specific) and awaitingDoctorCompletion. Web validates it, honors owner denials, and conservatively requires doctor confirmation for patients when speaking to an older owner. Patients also guard the button locally against stale server UI flags. Doctor readiness and capture remain authoritative on writes; permission metadata does not unlock clinical records.

Automatic completion selects and rechecks doctor confirmation. Missing doctor confirmation leaves the visit Confirmed and awaiting doctor completion. The existing completion and clinical-access deadlines are unchanged. Legitimate expiry maintenance remains separate; this change cannot extend grants or reopen paperwork.

## Access investigation

The inspected live access predicates use the redeemed grant, revocation, consent, appointment status, doctorConfirmedAt, paperworkLockedAt and existing deadlines. They do not close access merely because patientConfirmedAt is populated. Patient-first acknowledgment was permitted by both the former mutation path and shared UI eligibility. The ordering flaw is fixed; the exact reported appointment's immediate access loss has not been correlated to a live transition. No patient data or historical snapshots were changed.

## Verification and delivery

Source tests and mocked browser journeys are separate from signed deployed integration and dedicated PostgreSQL acceptance. No migration is required. Deploy paired builds through normal release procedures; no rollout or staging promotion is included here. CI workflows are unchanged.

## Local verification and delivery status

- Web full regressions: 405 passed. Services full regressions: 601 passed, 7 skipped. A subsequently added forged-field/foreign-actor/stale-version denial case passed in the focused appointment suite (58 tests).
- Both production builds passed. Web TypeScript and BFF ownership passed. Changed Web files had zero lint errors with existing warnings.
- Paired static route review: 195 reviewed routes; route contract tests passed (9). This is not deployed compatibility evidence.
- Mocked production browser completion checks: 9 passed at phone/tablet/desktop sizes, including waiting for doctor, cancellation/focus, stale/202 responses, duplicate protection and refresh failures for both roles.
- Dedicated PostgreSQL and deployed account-specific EHR access-loss reproduction were not performed. Existing skipped infrastructure checks are not counted as passes. Unchanged clinical authorization remains independently enforced.
- Development delivery is on hold at the user's request. No commit, branch publication, PR, merge, migration, environment change or deployment has been performed for this fix.
