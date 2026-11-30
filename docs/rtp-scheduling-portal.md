# RTP Scheduling, Access and Loading Corrections

## Reported defects

- VITAL-SCH-05 / REQ-SCH-05: the doctor calendar excluded an unpublished slot without bookings. The overlap rejection was valid; the draft was hidden.
- VITAL-SCH-10 / REQ-SCH-10: Services supported `q` and `doctorId`, but Web's signed transport query allowlist rejected them before delegation.
- VITAL-PF-08 search: Auth searched the complete phrase within each individual name field. Multiword names spanning fields did not match.
- VITAL-PF-08 admission: Auth's normal OTP flow checked VITAL access only at verification. A revoked account could reach the MFA page.

The supplied workbook records PF-08 as Passed. The PDF's search and pre-MFA defects are separate follow-up findings, not a rewritten execution result. The supplied PDFs and workbook remain unchanged.

## Behavior and boundaries

Web admits existing `q` and `doctorId` discovery filters while retaining exact scope/role/resource delegation, duplicate-query rejection and the 12-card cursor page. Doctor calendar reads include all owned drafts; patients cannot book unpublished slots. Draft has an explicit calendar/list/overview label. Edit Slot publishes the existing slot with its current version, never by creating a duplicate interval.

Slot creation uses a brief accessible published/draft notification instead of a permanent message. The specialty card remains. Patient appointment summary metrics are removed; filters and details remain. The action is **Manage Appointment**.

Doctor appointment lists have an initial skeleton, bounded request timeout, failure/retry and success-only empty state. Refresh retains existing results; aborted or superseded reads cannot replace current state. Route boundaries share appointment-shaped placeholders. Patient document routes retain document skeletons, while genuine session/agreement verification uses content-free neutral skeletons. No authorization or agreement check is skipped to improve loading presentation.

Auth's paired change evaluates all normalized name words across first/middle/last/extension fields before count/pagination and retains email matching. VITAL alone checks system access after valid password/account checks and before OTP send/reuse. Existing verification and refresh checks remain authoritative. A shared VITAL access modal consumes the existing `NO_SYSTEM_ACCESS` error on login and old MFA pages. Revocation does not disable the global account or other authorized SSO systems.

## Compatibility and verification

No endpoint, response version, environment setting or migration is added. Deploy compatible Web and Services after reviewing the paired Auth change; no payment changes or data operations are part of this branch.

Focused Node tests cover discovery delegation and bounded pages, safe Auth errors, draft serialization/ownership and existing batch overlap/idempotency/overnight behavior. Browser journeys deliberately mock APIs and do not certify deployed Auth/Gateway/Services integration. Auth's new SQLite/Redis regression cases are supplied in its PR; local execution is unavailable because its dependencies are absent and installation was declined. See PR verification notes for final command results.

Live acceptance: replay SCH-05 (create draft, reload, patient cannot select, publish same ID), SCH-10 (name search, no match, reset, page/back), and both PDF PF-08 findings (full-name search and revoked VITAL login without an OTP while other SSO login remains available).

## Verification record

- Web: 43 focused Node tests passed; TypeScript, focused ESLint and the BFF ownership check passed. The final production build passed.
- Services: 70 focused appointment/read/batch/profile-schedule tests plus 9 paired route-contract tests passed. TypeScript and the production build passed. The 190-route inventory has no unreviewed routes.
- Initial production-build mocked browser run: 4 of 7 journeys passed (doctor fetch/failure/retry/background refresh and repeated document navigation at 390px/1440px). Two publication checks exposed a missing displayed slot version; the modal check exposed missing return focus. Both code defects were corrected and the final build/type/lint checks passed. The browser rerun was declined, so corrected publication/focus journeys and two newly added toast journeys remain unexecuted. Desktop/mobile loading and draft-state screenshots were inspected.
- Auth: Python syntax and six isolated stdlib checks of the actual OTP verification function passed. Full Auth pytest/Ruff and database integration tests remain unexecuted locally; dependency installation was declined. These are review gates, not claimed passing integration checks.
- No live Gateway/Auth/Services journey, migration, deployment or payment operation was executed.
