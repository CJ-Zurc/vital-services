# Symptom Recognition and Patient Corrections

## Behavior and contracts

The two Symptom Trends tabs use `GET /api/admin/analytics/symptoms` with `view=recognition|corrections`, `from`, `to`, and `interval=daily|weekly|monthly`. Dates are Philippine calendar dates, limited to 366 inclusive days. Default is the latest 30 days with weekly buckets starting Monday; first/last buckets are clipped to the selected range. The tab query key is `symptomsView`; the shared period stays in the URL. Complete calendar months are supported with Custom Range.

`GET /api/admin/analytics/symptoms/export` downloads both report sections for the same filters. Web delegates signed admin-only actions `admin/symptoms` and `admin/symptoms/export`. Services rechecks current Core admin membership and both `VITAL_AI_ENABLED` and `VITAL_AI_ANALYTICS_ENABLED`. Web owns no analytics database. The old v2 dashboard read remains compatible with `clusters: null`; Complaint Patterns keeps its existing processing and feature inputs.

Recognition counts only original `method=nlp`, `assertion=present` concepts, deduplicated by stable concept ID. Patient-selected main symptoms are excluded. Successful zero-match results count as analyzed and no-match. Failed, pending-at-confirmation, skipped and unavailable original results stay distinct. Later worker success does not invent an original reviewed baseline.

Corrections compare the complete original review list with the final submitted list by stable ID and assertion sets. Final additions, removals and status changes count once per booking/concept; reverted intermediate edits do not count. Correction rate divides corrected bookings by comparable bookings, including successful zero-match originals. Recognition percentages divide by successfully analyzed bookings, not positive matches. These metrics describe submitted bookings and review differences, not unique patients, diagnoses or clinical accuracy.

## Evidence and privacy

Each interactive analysis has an immutable run identity. Its result can transition once from pending to a terminal outcome. The worker commits the encrypted original and draft projection atomically under draft/lease checks; patient edits are never fed into that original run. Draft edits and reanalysis clear confirmation. Confirmation includes the displayed run ID or explicit manual continuation; booking includes a server-returned confirmation fingerprint to detect intervening reviews in another tab.

The booking transaction copies original analysis/model versions and final review into encrypted immutable evidence and writes unique derived symptom facts. Submission and evidence commit or roll back together. Draft-run data expires with its draft; submitted evidence/facts expire with the existing 12-month submission retention. Reprocessing cannot update the immutable evidence. Reschedules preserve the submission; cancellations remain submitted bookings. Old bookings have no inferred baseline, and excluded/synthetic records never enter the new reads.

Counts 1–4 are withheld. Hidden symptom categories are omitted without revealing their labels. Related totals, denominators, rates and positive trend values are conservatively withheld together if a small complementary cell could be reconstructed; actual zeroes remain zero. CSV uses the same disclosure result as the dashboard and escapes spreadsheet formulas. No patient IDs, appointment IDs, individual evidence or complaint text are exported. Original model versions are report context, never invented for missing baselines.

## Deployment and rollback

1. Before releasing, inspect/apply Core migration `202612030001_symptom_recognition_evidence` through the owning tools lifecycle. It adds analysis runs, immutable submitted evidence/facts and nullable draft/job binding columns. No historical data is rewritten.
2. Reapply Services-owned `docker/eda/postgres/grants.sql`. API gets SELECT/INSERT on new tables; worker gets SELECT and only the run-result UPDATE columns. Evidence UPDATE is rejected even for privileged application writers. The existing worker deletes expiring parent rows, cascading private evidence cleanup.
3. Deploy compatible Services API/worker and Web builds together. New Web requires the confirmation fingerprint/run-binding contract; old unbound reviews must refresh. Keep existing AI enable flags, encryption key files, private-runtime and signing/mTLS settings. No additional environment settings are introduced.
4. Verify the enabled patient/analytics flags, normal AI worker health and the `ai_settings` symptom-analytics activation marker before testing newly captured bookings. Test unchanged review, addition, removal and status change using synthetic bookings; confirm captured originals survive retries/reprocessing. Small cohorts will correctly display Hidden for Privacy.
5. Roll back to the recorded compatible Web/Services pair, retaining additive tables and historical evidence. Do not reset databases, backfill imaginary originals or alter shared analytics systems.

## Verification

Source verification completed on 2026-12-03:

- Web: 401 tests passed; TypeScript, BFF ownership, targeted ESLint and production webpack build passed.
- Services: 594 tests passed, seven opt-in integration skips; full ESLint and production build passed.
- Paired route/ownership review: 9/9 passed, including the two new routes (193 total Web routes).
- Mocked production browser: 3/3 passed at 393/1440 widths, covering URL/filter persistence, keyboard focus, CSV downloads, independent panel failures, privacy/legacy/disabled states, retry and sanitized malformed-response errors.
- One initial full Services run hit the existing PDF artifact test's ARTIFACT_CANONICAL_OUTPUT_CONFLICT. Its isolated rerun (28/28) and subsequent full suites passed; no artifact-rendering code was changed.
- Local Docker was unavailable. The new disposable PostgreSQL scenario and other configured opt-in integration scenarios were skipped, not passed. No migration was executed and no live NLP-model/EHR/staging acceptance is claimed.

Both dashboard tabs, booking evidence, SQL aggregation and CSV are implemented; production acceptance remains a separate rollout gate. Browser fixtures mock the owning APIs and are not deployed acceptance. The optional PostgreSQL scenario requires the explicitly isolated localhost `vital_ai_implementation_test` database and uses a disposable transaction/schema; it never uses public patient tables. No workspace or staging migrations are executed as part of source implementation.
