# V12 test registry excerpt

Canonical workspace registry: docs/backlogs/UHSE_Automated_Unit_Tests.md. This copy accompanies the service delivery.

## VITAL v12 — demo timing and background recognition

Feature mapping: VITAL-M0-F0. Browser journeys use synthetic API fixtures; they do not establish live authorization or provider acceptance.

| Feature | Executable test name | Purpose | Source |
|---|---|---|---|
| VITAL-M0-F0 | `demo timing preserves normal defaults and rejects production activation` | Master-off defaults; production and missing environment refusal. | `vital-services/test/eda-demo-timing.test.ts` |
| VITAL-M0-F0 | `each demo timing switch is independent and bounded settings reject malformed input` | Every independent flag, invalid boolean and duration bounds. | `vital-services/test/eda-demo-timing.test.ts` |
| VITAL-M0-F0 | `walkthrough relaxes time without patient-first completion or automatic transitions and rollback restores checks` | Payment, frozen/locked records and doctor-first safeguards; actual Records expiry and maintenance write nothing; rollback retains deadlines. | `vital-services/test/eda-demo-timing.test.ts` |
| VITAL-M0-F0 | `role-specific completion permissions require doctor first without granting clinical access` | Normal timing metadata and existing role/hold/closure assertions. | `vital-services/test/eda-doctor-first-permissions.test.ts` |
| VITAL-M0-F0 | `demo F2F outcome gates remain doctor owned idempotent and booking only` | Actual early Complete/No-Show, replay, foreign role denial and no billing/Records effects. | `vital-services/test/eda-appointment.test.ts` |
| VITAL-M0-F0 | `demo code window permits early redemption only with the assigned doctor valid code and paid visit` | Actual code command window configuration and terminal/owner safeguards; shared fixture configuration support. | `vital-services/test/eda-appointment-access.test.ts` |
| VITAL-M0-F0 | `symptom report aggregates on one readonly snapshot and CSV uses the same disclosure` | Recognition-only v2 and CSV preserve privacy and formula safety, without correction metrics. | `vital-services/test/eda-symptom-report.test.ts` |
| VITAL-M0-F0 | `background originals finalize once without patient review and preserve legacy evidence` | Encrypted original/model identity, not-reviewed status, deduplicated facts and immutable replay/legacy evidence. | `vital-services/test/eda-symptom-report.test.ts` |
| VITAL-M0-F0 | `isolated PostgreSQL symptom evidence is immutable atomic unique and reportable without reprocessing` | Disposable migration fixture verifies pending finalization once, preserved historical corrections and retention. Requires dedicated test URL; skipped locally. | `vital-services/test/eda-symptom-postgres.test.ts` |
| VITAL-M0-F0 | `ordinary patient interactive analysis and correction writes are retired without jobs while raw drafts remain separate` | Authenticated retirement creates no jobs; background and synthetic preview stay separate. | `vital-services/test/eda-intelligence.test.ts` |
| VITAL-M0-F0 | `server timing metadata relaxes meeting time without bypassing paid or finalized meeting requirements` | Temporal display override retains payment/resource/status prerequisites. | `vital-web/tests/demo-timing.test.ts` |
| VITAL-M0-F0 | `symptom BFF reads and CSV enforce admin queries flags and preserve rotated session cookies` | Updated recognition-only export name with retained role/query/cookie handling. | `vital-web/tests/symptom-report-bff.test.ts` |
| VITAL-M0-F0 | `recognition report preserves monthly period and CSV without patient correction UI at 393/1024/1440` | Mocked phone/tablet/desktop filters, removed correction UI, keyboard exact-value tooltips and CSV. | `vital-web/playwright/portal-refinements/symptom-analytics.spec.ts` |
| VITAL-M0-F0 | `symptom reporting distinguishes privacy legacy disabled and retry states` | Updated recognition-only privacy and legacy presentation. | `vital-web/playwright/portal-refinements/symptom-analytics.spec.ts` |
| VITAL-M0-F0 | `v12 patient FAQ menu aligns with VITAL typography at 393/1024/1440` | Mocked FAQ icon alignment and responsive overflow. | `vital-web/playwright/portal-refinements/v12-portal.spec.ts` |
| VITAL-M0-F0 | `v12 doctor settings removes profile mockup at 393/1024/1440` | Mocked removal of obsolete section and responsive layout. | `vital-web/playwright/portal-refinements/v12-portal.spec.ts` |
