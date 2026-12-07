# VITAL fetching audit and implementation

Date: 2026-12-08. Scope: Web and Services on `perf/vital/portal-fetching`. Source baselines: Web `0621e64208952d656b34a95bd245df91973313fe`; Services `dc0a1619ab2f29398eeb829fe40e5078ae11da55`. Implementation is uncommitted and not deployed.

## Evidence and scope

[The route inventory](../../vital-web/docs/portal-fetching-route-inventory.md) covers all 60 page entry points, their inherited layouts and reachable local imports. Its [JSON](../../vital-web/docs/portal-fetching-route-inventory.json) includes request expressions, source lines, polling sites and explicit nulls for unmeasured runtime fields. Reachable call sites include optional forms and callbacks; they are not initial request counts.

Evidence classes remain separate:

1. **Source-confirmed:** exhaustive BFF composition, per-row owners, dependencies, paging and poll behavior.
2. **Automated mocked:** Services/BFF owner fixtures, cursor/security regressions and production-browser UI with synthetic responses. These do not measure real owner/database latency.
3. **Read-only staging:** bounded logs, container metrics, counts and five-second-timeout query plans. No staging writes, seeding, load tests, restarts or configuration changes were performed.
4. **Unverified:** isolated small/medium/large PostgreSQL workloads and authenticated acceptance of deployed changes. Local Docker was unavailable; these are not replaced with in-memory timing claims.

No Redis, completed-response cache, browser month cache, virtualization, new index or migration was introduced. Existing content stays visible during refresh; skeletons are a usability measure and are not claimed as a speed increase.

## Confirmed work removed

| Surface | Before: source-confirmed excessive work | Prepared behavior | Status |
|---|---|---|---|
| Doctor Schedule | Drained 10-row slot pages, queried bookings per occupied slot, hydrated appointment collections, and waited for unrelated reads. Calendar revision covered lifetime data. | Independent full-period daily counts plus selected-day 20-row page. One booking-reference batch; names only for selected references. Calendar rows retain original-date/24-hour chronological ordering, including overnight intersections. No clinical/provider/history composition. | Resolved in code; mocked production checked; live acceptance unresolved. |
| Doctor appointments/date/history views | Web already requested 20 rows, but Services hydrated payment/video/access/intake state for each. | Bounded advisory metadata projection; complete global filters/search before page selection. Full authorized detail only when opened. | Resolved in code; owner fixtures checked; deployed latency unresolved. |
| Pending Requests | Exhaustive HTTP and full hydrated SSE snapshots every 10 seconds; fallback polls could overlap. | 20-row pages with URL filters, revision-only stream, unchanged-frame suppression and non-overlapping visible-page refresh. Acceptance reads exact request separately. | Resolved in code; stream/ownership fixtures checked; deployed acceptance unresolved. |
| Doctor Patients | Drained patients and each patient's episodes, prepared access plans and loaded saved/live records during list composition. | Services-owned 20-row metadata read and one selected-page Auth batch. Clinical preparation and complaint/snapshot retrieval deferred until opening a patient. | Resolved in code; metadata fixtures checked; authenticated acceptance unresolved. |
| Patient appointment list | Unbounded collection composition; opening a deep link could still fetch the entire list. | Server-filtered 20-row summary page; exact `appointmentId` detail read. Filter/page context is retained on return links. | Resolved in code; exact-link mock checked; live acceptance unresolved. |
| Patient Schedule | Loaded lifetime appointment data to build a month. | Independent whole-month counts and selected-day 20-row pages; overnight intersections retained. Counts are not inferred from displayed rows. | Resolved in code; deployed acceptance unresolved. |
| Profile history | Unbounded appointment read and browser-only history filtering. | Philippine-day history filtering before 20-row pagination, loaded only when that tab is opened. | Resolved in code; deployed acceptance unresolved. |
| Booking/rescheduling availability | Drained all slots/date-block compatibility pages regardless of requested month. | Monthly count read, selected-day rows, and bounded mode/bookability-filtered rescheduling pages. No redundant doctor Auth lookup on availability reads. | Resolved in code; owner query plans checked; booking acceptance unresolved. |
| Doctor ratings modal | Loaded all patient appointments to find reviewable visits. | Server-filtered eligible consultations for the requested doctor, 20 per page; existing review-page size retained. | Resolved in code; authoritative feedback checks unchanged; live acceptance unresolved. |
| Trusted Auth enrichment | One request per identity, including selected-page identities. | Deduplicated `/internal/users/profiles/batch`, at most 100 subjects per request, bounded body/deadline, exact response associations and no per-row fallback. | Resolved in code; malformed/substitution/no-cache fixtures checked; deployed key admission unresolved. |
| Health Records | Record bundle, files and allergen catalog shared a blocking `Promise.all`. | Independent record, paginated file and form-catalog loads with separate failures. Files/catalogs load on their section/form. | Partial: independent loading resolved; section-sized EHR reads remain owner-contract limited. |
| Notifications/messaging | Focus, visibility, stream and polling could overlap identical reads. | Notifications abort obsolete reads and avoid overlapping background loads. Chat/list reads coalesce only while in flight; results are immediately evicted and session-separated. Security/access revalidation is unchanged. | Resolved overlap paths in code; live subscription/latency measurements unresolved. |
| Doctor Dashboard | Metrics aggregate the complete population, but the existing ten-card hydration still uses legacy owner/detail composition. | Retained bounded five-today/five-request behavior; no unmeasured rewrite of dashboard semantics. | Unresolved owner-latency measurement and possible further optimization. |
| Admin/public/auth/onboarding/other routes | No blanket inefficiency assumption. Existing directory/dispute/document sizes and independent reporting panels retained. | Source inventory only where no confirmed expensive path was found; no speculative rewrite. | Unresolved runtime measurement; no measured bottleneck established. |

## Bounded work budgets

These are source/fixture-verified bounds, not production timings. Let `S` be matching slots, `O` occupied slots and `P` patients. Legacy slot composition required at least `ceil(S/10)+1` page/validation reads plus booking reads per occupied slot, before appointment/history composition. Legacy patient composition added episode and access/snapshot work per patient.

| Initial surface | New Web → Services reads | Clinical/provider owner calls | Auth HTTP work | Returned list rows |
|---|---:|---:|---:|---:|
| Doctor Schedule | 1 aggregate + 1 selected-day page | 0 | 0–1 batch for selected booking names | 20 default / 50 max slots; at most one primary reference per slot |
| Appointment/request list | 1 page | 0 | 0–1 selected-page batch | 20 / 50 |
| Doctor Patients | 1 metadata page | 0 access-plan preparations or snapshot fetches | 0–1 selected-page batch | 20 / 50 |
| Patient Schedule | 1 aggregate + 1 day page | 0 | 0–1 selected-page batch | 20 / 50 |
| Booking calendar | 1 aggregate; day page on selection | 0 | 0 | Counts cover complete window; rows 20 / 50 |

Core list paging uses a count/revision query and a selected-page query in a repeatable-read transaction, plus membership checks. It no longer executes extra per-row clinical queries. Complete count/revision scans remain proportional to the filtered population; pagination does not make counting constant-time. No index was added without representative evidence.

## Read-only staging sample

The inspected database contained **6,125 schedules and 6,138 appointments across 21 doctors**. VITAL containers were healthy. One resource snapshot showed Web 0.02% CPU/102.4 MiB, API 0.00%/153.9 MiB, worker 3.80%/95.05 MiB and PostgreSQL 2.34%/128.7 MiB. This single snapshot does not rule out intermittent contention.

The bounded log tail contained 85 request records. **54 history GETs shared one correlation ID**, confirming the source's history-composition fan-out. The following numbers measure response-header time in that sample, not complete browser navigation or after-change performance:

| Existing Services route | Samples | Median header ms | Sample p95 header ms |
|---|---:|---:|---:|
| Appointment history | 54 | 36 | 75 |
| Appointment collection | 4 | 678.5 | 946 |
| Doctor discovery | 4 | 303.5 | 351 |
| Doctor availability | 4 | 145.5 | 514 |

One bounded monthly grouping plan took 9.072 ms. Source-captured new read statements also parsed/executed under read-only, five-second timeouts: list 10.967 ms, appointment aggregate 8.728 ms, slot aggregate 5.973 ms, slot page 9.926 ms, patient metadata 6.301 ms. **Those particular filtered plans returned zero rows**; they are schema/type checks, not representative large-result benchmarks or speed claims. No new performance index is justified by this evidence.

## Production-browser measurements

Synthetic global populations: 8, 1,000 and 20,000 slots; widths 393, 1024 and 1440. One cold and four repeated navigations per workload record presentation median/p95, response bytes, request counts and returned rows. The fake owner responds with real date filtering and at most 20 selected rows. Monthly counts remain complete even after changing the visible page. Production CSP is used; API responses and canonical session are mocked.

No before/after end-to-end latency ratio is claimed: a comparable isolated database/owner baseline was unavailable.

| Synthetic global slots | Width | Cold ms | Median ms (5 navigations) | Sample p95 ms | Domain GETs | Maximum page bytes |
|---:|---:|---:|---:|---:|---:|---:|
| 8 | 393 | 821 | 411 | 821 | 10 | 2715 |
| 8 | 1024 | 835 | 495 | 835 | 10 | 2715 |
| 8 | 1440 | 732 | 511 | 732 | 10 | 2715 |
| 1000 | 393 | 702 | 699 | 1005 | 12 | 6520 |
| 1000 | 1024 | 809 | 809 | 1254 | 12 | 6520 |
| 1000 | 1440 | 757 | 607 | 757 | 12 | 6520 |
| 20000 | 393 | 699 | 462 | 2126 | 12 | 6520 |
| 20000 | 1024 | 879 | 797 | 1306 | 12 | 6520 |
| 20000 | 1440 | 718 | 480 | 718 | 12 | 6520 |

GET counts above cover the schedule domain only, not session/navigation/shared requests. Every initial navigation used one complete monthly aggregate and one selected-day page. Five navigations account for 10 GETs; medium/large workloads add Next/Previous for 12. Page bodies include the JSON envelope: 2,715 bytes/8 rows or at most 6,520 bytes/20 rows. The synthetic global populations are not database fixtures; the same selected month/day naturally contains fewer rows than the global dataset. Five samples are descriptive, not a statistically reliable tail-latency benchmark. Phone and desktop screenshots were inspected; calendar ordering, pagination and horizontal bounds were checked at all three widths.

## Verification results

- Web: `npm test` **429 passed**, no skips; focused new helper/BFF tests **7 passed** after the final contract changes.
- Services: `npm test` **620 passed, 7 gated checks skipped**; focused portal owner regressions **5 passed** after the final ordering change.
- Both production builds passed, including TypeScript. Services lint passed; Web lint completed with **0 errors and 81 warnings**, which remain outstanding rather than being concealed as a clean lint run.
- Signed route inventory: **195 reviewed, 0 requiring review**. Web BFF ownership check and both `git diff --check` checks passed. No CI/CD files were changed.
- Production Playwright: **39 journeys passed in the final batch**. One additional retention test initially used an ambiguous alert locator (the actual page alert and Next route announcer); the locator was scoped and that test was rerun separately. The final retry result is recorded below. APIs/session were mocked throughout; this is not deployed integration acceptance.
- Shared automated-test registry updated for the new and modified tests. Route inventory regenerated for all 60 pages.

The scoped retention retry passed: **1 passed**. All 40 selected journeys have passing evidence across the final batch and this focused rerun; this is not represented as a single uninterrupted 40-pass run.


## Contract and rollout notes

See [bounded portal read contracts](eda/portal-fetching.md) for the signed query/response shapes. New reads are opt-in on existing endpoints; full detail/mutation authorization remains authoritative. Clinical access is not inferred from names or summary badges. Payment status remains unknown when the matched projection is missing or under review. Historical complaints still load through the authorized saved record.

Request streams send version-2 content-free revisions. New Web accepts legacy snapshots during the paired transition; deploy the reviewed matching pair through the ordinary process. No CI/CD steps, environment values, staging demo settings, credentials, saved deadlines or real records were changed. Old date blocking remains retired, with an empty compatibility array.

EHR currently supplies one authenticated `/patients/:id/record` bundle. Downloading that bundle again for every UI section would increase work. This batch separates files/catalogs and retains the bundle; truly section-sized owner reads need an EHR contract change outside this scope.

## Remaining acceptance

- Run isolated PostgreSQL small/medium/large workloads with the same fixtures before/after: median/p95 endpoint latency, full payload bytes, query count, downstream calls and render time. Seven gated Services checks were skipped in the full run, including isolated PostgreSQL fixtures; they are not passing integration evidence.
- Verify the deployed Auth batch credential and current profile fields; there is no per-person fallback on batch failure.
- After a compatible deployment, exercise authenticated calendars, global search, cursor expiry/reset, deep links/back navigation, clinical denial, month/overnight boundaries, mutation refresh, real session expiry and both portals' messaging. No real appointments/payment records were changed for this audit.
- Measure the Doctor Dashboard's existing ten-card hydration separately from its aggregate query before changing that remaining legacy composition.
- Finish runtime measurements for the other page entries listed as unverified in the route inventory. Source inspection is not proof of performance at every route.
