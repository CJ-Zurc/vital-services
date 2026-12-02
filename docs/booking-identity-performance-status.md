# Booking, patient names and bounded doctor reads

Lead-developer handoffs are tracked centrally in [VITAL Lead Developer Handoff Tracker](lead-developer-handoff.md). Append future lead-only actions there and preserve existing handoff IDs and resolutions.


Feature branch: `fix/vital/booking-identity-performance` in Web and Services. Delivery is limited to committing and publishing this feature branch. No development/staging promotion, deployment or migration execution is included.

## Behavior

Assigned doctors can see patient names from booking, including pending requests and authorized appointment history. `canViewPatientName` and the private `patientNameAuthId` enrichment reference are independent of `access.identityUnlocked`. Web resolves the name through bounded Auth lookups and does not expose the enrichment reference. Clinical patient identifiers, EHR records and writes retain their existing six-digit-code authorization. Replacement, withdrawal and expiry relock clinical content without masking the visible name. Anonymous references remain internal. Messaging history, previews and repeated sends retain readable text; sender identifiers keep their existing restrictions. Conversation headers include a Philippine-time date, visit type and View Appointment link; selected conversation is retained in the URL.

Booking errors use inline chief-complaint and symptom-field messages. An in-person slot does not display the virtual fee; final review says Booking Only — No Payment Through VITAL. Virtual review displays its configured fee.

## Read contracts and loading

Doctor appointments use `GET /api/doctor/appointments?limit=20`, maximum 50, with opaque `cursor`, `q`, `view=all|logs|active`, `status`, `dateFrom` and `dateTo`. Filters and patient-name search apply in Services before pagination; responses include `meta.total` and `meta.nextCursor`. Lists do not fetch individual histories/relationships. `appointmentId=<uuid>` selects an owned single appointment for full composition, so a detail deep link does not depend on the loaded page. Owner predicates always apply. Existing unpaged callers remain compatible.

Doctor page cursors bind actor, filters and snapshot and expire after 15 minutes; stale pages restart at the first matching page. Calendar requests pass visible-month bounds to slots and appointments. `overlap=true` includes overnight appointments intersecting the range. Month selection is retained in the URL, older requests are cancelled, and refreshes retain content with an updating indicator. Unoccupied slots skip unnecessary booking-detail requests.

## Migration and worker rollout

Apply the supplied Core migration `202612020001_patient_directory` through the owning tools container, then the existing post-migration API/worker grants, before deploying these compatible Services/Web builds. This was NOT executed here. The API SQL references the new tables, so migration-before-API deployment is mandatory.

The Services worker builds a patient-name search generation through existing trusted Auth profile reads in batches of 100 every five minutes. It stores Core patient ID, Auth ID and name only, never email. Authoritative Core patient membership limits the projection. Failed refreshes preserve the last published generation; initial search returns retryable `PATIENT_DIRECTORY_INITIALIZING` until population completes. Display names still come from current selected-page Auth enrichment. No Auth repository or database is changed. Preserve existing internal Auth/profile credentials and worker configuration; no new secrets or flags are introduced. Search names may lag Auth updates by one refresh interval. Verify initial generation publication after deployment.

## F2F-07 No-Show investigation

No root-cause repair is claimed for the deployed HTTP 500. In-memory No-Show timing, ownership and replay tests pass. A new actual-PostgreSQL owner regression is included in the existing isolated integration runner; it was not executed because the local Docker engine is unavailable.

Unhandled Services errors now log only `event=vital.request.failed`, safe correlation ID, allowlisted SQLSTATE and operation class. They exclude SQL text, parameters, patient details, credentials and exception messages. Obtain the error at the matching No-Show request. Verify the installed `202611180001_f2f_booking` enum migration and runtime grants; do not assume either is missing. Do not reset or change real appointments. Preserve the scheduled-end boundary, overnight timing, pending-proposal restrictions and atomic rollback. Web treats 202 as unresolved and preserves a verified successful F2F outcome even when the following refresh fails.

## Verification and limits

Focused Web and Services tests cover privacy separation, paging without eager children, filtered owner SQL, calendar bounds, directory refresh/recovery and messaging. Both repositories passed type checks. The Web webpack production build passed after retrying a Windows build-output permission failure; final build validation is recorded in the delivery response. BFF ownership checks passed. Seven mocked Chromium messaging journeys passed, including 1280px and 390px layouts; the history-failure expectation was corrected to the safe public error plus retry action instead of upstream exception text.

The isolated database/integration runner was skipped. No measured PostgreSQL query plans, deployed reschedule/No-Show acceptance or full live booking/calendar browser journey is claimed. No speculative performance indexes were added. Hospital records, external services and payment data were not modified.

### Final source verification

- 103 focused Services regression/route tests and 47 focused Web tests passed (150 total).
- Seven mocked messaging Chromium journeys passed, including desktop/mobile layout, uncertain-send replay, safe error display and separate history retry.
- Services production build, Web webpack production build, type checks and BFF ownership checks passed. Windows Web build-output permission failure required an escalated retry.
- The isolated integration test runner was skipped because its local database/broker infrastructure is unavailable. PostgreSQL No-Show regression, measured query plans and deployed acceptance remain pending. No claim is made that the reported No-Show 500 is repaired.

### No-Show repair prepared; dedicated audit retirement

Migration `202612020002_allow_no_show_command_preparation` and the signed PostgreSQL regression remain prepared and unexecuted locally because Docker is unavailable. The previous Audit-owner hold is superseded by the user's decision to retire only the two dedicated `appeal_started` and `invalid` centralized Audit intents/catalog entries. TRACE delivery, local status history, domain events and all other Audit behavior remain intact. Existing persisted events are unchanged; BGH Audit Logs remains unchanged.

Focused Services tests: 55 passed, including strict Audit parity. Web lint: zero errors (67 existing warnings). Eight mocked Chromium checks passed, including calendar month navigation/restoration and messaging at desktop/mobile widths. Full-suite/build results are recorded in the paired PRs. The calendar PR check was repaired without lint suppression. Isolated PostgreSQL execution, migrations and deployed acceptance remain pending. No merges, promotions or server changes occurred in this repair.

Full repair verification: Services 579 passed / 6 integration skips, production build and lint passed; Web 388 passed. Default Web Turbopack build failed locally while starting its PostCSS child process on Windows; webpack build is checked separately. No isolated PostgreSQL success is claimed.

Final checks: Web webpack production build passed; all nine paired route-contract tests passed. Default Turbopack remains a local Windows tooling limitation.
