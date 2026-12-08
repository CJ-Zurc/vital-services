# Bounded portal reads

In v13, the established Web screens use legacy collection responses. Doctor
Patients retains complaint search through the existing authorized Records read.
The bounded shapes documented here remain opt-in. The existing Request stream
can emit revision frames independently of the collection format.

Prepared on `perf/vital/portal-fetching`. Deploy matching Web/Services builds after normal review; this change adds no configuration, database table, index, migration or cache. Old detail reads and mutations retain their authorization and version checks.

## Appointment lists

`GET /internal/v1/appointments?summary=true&limit=20` returns `{summary:true,items,meta,timing}`. Requests use the same projection at `/internal/v1/appointments/requests?summary=true`. Both retain signed actor delegation and current membership checks. Rows contain scheduling/status metadata, name-enrichment Auth references, and a matching Core payment status; they contain no intake, clinical grant, history, meeting resource or checkout URL.

- Default 20, maximum 50; opaque cursors bind actor, filters and result revision. Interactive summary cursors expire after 15 minutes. A changed result or filter requires restarting from page one.
- Search, date/status/view filtering and existing updated/created-time ordering (created-time for Pending Requests), with UUID tie breaks run before pagination. Doctor search uses the patient directory; patient search uses the doctor directory. Missing directory publication is a retryable initialization error.
- Views: `all`, `active`, `logs`, `history`, `schedule`. `history` uses Philippine calendar days. `schedule` excludes cancelled, rejected and completed visits and orders by scheduled time/UUID before pagination, so selected-day pages remain chronological.
- `doctorId` and patient-only `eligibleOnly=true` support bounded rating eligibility. Missing/mismatched payment evidence is unknown, and cannot establish eligibility. Feedback uniqueness and mutation authorization remain authoritative.
- Payment projection joins require both billing lineage and association version; review-held evidence is not presented as verified payment.
- Full details use the existing exact `appointmentId` read. History and related records are composed only on that path, not on summary lists.

`summary=calendar` requires a range of at most 31 days and returns `{summary:"calendar",ownerAuthId,days,timing}`. Counts group the complete authorized period and never derive from a page. Overnight intervals intersecting the Philippine window are included. The Web owner check strips the Auth reference before responding to the browser.

## Doctor Schedule

`GET /internal/v1/schedules?view=calendar&dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD` returns owner-bound daily slot counts by state, Core doctor display metadata and the range. It runs one aggregate query, with membership checked before and after.

`view=page` uses the same bounded date range plus `limit`/`cursor`. It returns one slot page, page metadata and at most one primary occupied/pending appointment reference per returned slot. Global pending/booking counts are retained; references are fetched in one batch. Other requests for a slot remain discoverable through Pending Requests. No per-slot HTTP read, appointment history, meeting resource, intake decryption or access-plan preparation occurs.

The Web enriches only selected booking references using the existing trusted Auth batch endpoint. It does not present the scheduling preview as a full clinical record. An unavailable aggregate is displayed as unavailable rather than a count calculated from the visible rows.

## Patient booking and rescheduling

`GET /internal/v1/appointments/doctors/:id/availability` adds:

- `view=calendar`, month bounds: complete daily published-slot counts, including own pending requests and occupied/expired states.
- `view=page`, day or month bounds, 20/max50: slot rows and metadata. `availableOnly=true&consultationType=virtual|in_person` applies bookability/mode filtering before paging for rescheduling.

The doctor must still be a current onboarded Core member. New Web views validate that the response doctor is the requested doctor and do not repeat an Auth name lookup already performed for the doctor card. Revision validation for bounded slot reads is limited to the requested date window, including overnight intersections.

Date-block writes and their UI were already retired (`DATE_BLOCKS_RETIRED`). The compatibility `dateBlocks` array remains empty; this optimization does not reactivate old blocks or silently alter the existing booking policy.

## Doctor Patients

`GET /internal/v1/records/patients?summary=true&limit=20&q=...` returns `{summary:true,ownerAuthId,items,meta}`. The Records owner checks doctor membership on both sides of the read. SQL chooses the latest relevant episode, prioritizing a currently live episode, and applies consent, grant, name/reference search and ordering before paging. Payment status uses the matching Core projection.

This is navigation metadata, not an access grant. It contains no EHR ID, snapshot body, complaint text or clinical permissions. The browser prompts the doctor to open the patient to see the visit complaint and current access. Opening a profile uses the bounded `patientId` directory lookup and the existing episode/Records workflow. Saved complaints continue to come from the authorized matching saved record; unavailable evidence is never replaced with another visit's complaint.

## Request change stream

Services request-stream frames now contain `{contractVersion:2,doctorAuthId,revision}` instead of full request snapshots. The revision hashes pending appointment IDs/versions inside Services; only the hash leaves the BFF. Membership and stream deadlines are still rechecked. Web emits `requests-changed`, suppresses unchanged frames, and refreshes the current bounded page. Legacy version-1 frames remain readable during a paired rollout. The browser keeps non-overlapping visible-page HTTP recovery and does not construct a list from a partial stream snapshot.

## Verification boundaries

See the paired Web `docs/portal-fetching-audit.md` and route inventory for evidence and unresolved measurements. Query-plan diagnostics are read-only and do not prove application latency. Isolated PostgreSQL fixture execution and full authenticated deployed acceptance are separate gates. No historical records, payment state, provider calls, clinical deadlines, demo settings or CI/CD workflows are changed by this feature.
