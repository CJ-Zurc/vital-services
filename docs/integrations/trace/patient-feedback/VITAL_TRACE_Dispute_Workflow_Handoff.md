# VITAL–TRACE dispute workflow handoff

This handoff covers the patient-facing dispute timeline, the Step 4 completion event, and the patient response and timeout contracts. VITAL implements the Step 2 labels and accepts an immediate Stage 3 snapshot on approval. TRACE implements that snapshot in its reviewed `feat/vital-dispute-workflow-handoff` branch at `d1c8d45`. The Step 4 and Step 5 behavior below is present in the reviewed source. Paired deployment verification is pending. See [remaining TRACE actions](VITAL_TRACE_Workflow_Review_and_Remaining_Actions.md).

## 1. Step 2 acknowledgement and rejection

| TRACE admin decision | VITAL timeline | TRACE action |
| --- | --- | --- |
| Approve the intake | Mark Step 2 **Ticket Acknowledged** and advance immediately to Step 3 **Dispute in Progress**. | Create the ticket and enter investigation as part of the same approval action. |
| Reject the intake | Show **Ticket Rejected** at Step 2 and show the admin’s rejection reason. | Record the rejection and send `stage: 2`, `intake_status: "rejected"`, and `rejection_reason`. |

TRACE's reviewed branch at `d1c8d45` creates the ticket and publishes `stage: 3`, `intake_status: "in_process"` in the approval transaction. VITAL marks Step 2 as acknowledged when it applies that snapshot, including when it is the first update after Step 1. An older sender can still publish Stage 2 approval before its first staff update; render it as **Ticket Acknowledged** and wait for the explicit Stage 3 event. [Current intake and ticket workflow](VITAL_TRACE_Implementation_Changes_and_Verification.md#changes-by-owner)

## 2. Step 4 completion API and payload

The TRACE admin submits the proposed outcome at `POST /api/telemedicine/disputes/{case_id}/resolve-tag` on TRACE, or `POST /trace/api/telemedicine/disputes/{case_id}/resolve-tag` via Gateway. TRACE marks the ticket `Completed` and queues a full snapshot to **`POST /vital/integrations/v1/trace-disputes/events`** via Gateway. The VITAL Web adapter forwards it to the private Services endpoint `POST /internal/v1/trace-disputes/events`.

The staff form requires an outcome and an explanation. TRACE requires at least 5 characters and VITAL accepts up to 5,000. VITAL displays the explanation to the patient. Include every field in the callback, using JSON `null` for nullable values that do not apply.

| Fields | Expected Step 4 values |
| --- | --- |
| `contract_version`, `stage`, `intake_status` | `1`, `4`, `"completed"`. |
| `event_id`, `state_version`, `correlation_id`, `occurred_at` | Event UUID, strictly increasing positive integer per case, correlation UUID, and UTC ISO 8601 timestamp. Retry the original event with the same ID and payload. |
| `report_id`, `case_id`, `appointment_id` | UUIDs for the VITAL report, TRACE case, and VITAL appointment. They must match the existing dispute. |
| `ticket_id`, `ticket_number`, `dispute_seq` | The existing TRACE ticket UUID, display number, and integer dispute sequence. The schema allows `null` when a value is unavailable. Preserve any ticket UUID already known to VITAL. |
| `decided_by_admin_id`, `decided_at` | TRACE deciding admin UUID and UTC decision timestamp. |
| `decision_id`, `supersedes_decision_id` | Fresh decision UUID. Use `null` for the first proposal and the prior active decision UUID for a revised proposal. |
| `outcome_tag`, `outcome_explanation` | `"reschedule"`, `"invalidate"`, or `"complete"`, plus a nonempty patient-facing explanation. Any of the three outcomes can enter Step 4. |
| `fault_classification`, `refund_approved` | Fault can be `"doctor_fault"`, `"patient_fault"`, `"mutual_absence"`, `"other"`, or `null`. Approval must be a boolean. `true` requires `"doctor_fault"` and an eligible complaint category. Mutual absence is ineligible for refund approval. |
| `rejection_reason`, `resolution_method`, `refund_reference`, `refund_issued_at` | `null` for a new Step 4 proposal. |

Use `Content-Type: application/json`, the directional `X-Dispute-Service-Key`, and `X-Correlation-ID` on cross-system Gateway requests. VITAL supplies the signed internal actor assertion through its Web adapter. [Event schema](../../../../src/eda/modules/appointment/native-dispute.ts#L16) · [Gateway and service routes](VITAL_TRACE_Implementation_Changes_and_Verification.md#gateway-routes-and-authorization)

## 3. Synchronize the 72-hour countdown

**Yes. TRACE should use VITAL’s countdown, and the reviewed native flow already synchronizes it.**

1. VITAL records when it applies the proposal as `resolution_available_at` and sets `acknowledgment_deadline_at` to that instant plus 72 hours. The callback response returns both values under `data` with `applied: true`. TRACE stores them for the active `decision_id` and uses the deadline for its scheduler. A retry returns the same timestamps.
2. At or after the stored deadline, TRACE calls `POST /vital/integrations/v1/trace-disputes/timeout` with `report_id`, `case_id`, `appointment_id`, and `decision_id`. The private VITAL endpoint is `POST /internal/v1/trace-disputes/timeout`. VITAL checks the active decision under the appointment lock. A timely patient response blocks automatic resolution even if it is still in transit to TRACE.
3. On `data.confirmed: true`, TRACE rechecks the same decision and state version, marks the ticket `Resolved`, and queues `stage: 5`, `intake_status: "auto_resolved"`, and `resolution_method: "auto_resolved_72h"`. With no confirmation, the scheduler leaves the case eligible for rechecking as appropriate. [Timeout and response ordering](VITAL_TRACE_Implementation_Changes_and_Verification.md#response-window-and-timeout-race)

## 4. Patient response API from VITAL to TRACE

VITAL sends **both rejection and acknowledgment** to `POST /trace/api/integrations/v1/vital-disputes/response` via Gateway. The worker sends the response after VITAL durably accepts it from the original patient.

| Field | Value |
| --- | --- |
| `contract_version` | `1` |
| `operation_id` | UUID for the patient response. VITAL reuses it with the original payload on retries. |
| `report_id`, `case_id`, `appointment_id` | Matching VITAL report, TRACE case, and VITAL appointment UUIDs. |
| `reporter_auth_id` | Original reporting patient’s Auth account UUID. |
| `decision_id` | UUID of the active Step 4 proposal. |
| `action` | `"reject"` for **Issue Not Resolved** or `"acknowledge"` for **Acknowledge resolution**. |
| `feedback_reason` | Trimmed text of 5–2,000 characters for `"reject"` and `null` for `"acknowledge"`. |
| `accepted_at` | UTC ISO 8601 timestamp when VITAL accepted the response. TRACE checks `resolution_available_at <= accepted_at < acknowledgment_deadline_at`. |

TRACE replies with `success: true` and `data` containing the `operation_id` and the resulting `event`. TRACE also queues that event for reliable callback delivery. [VITAL response producer](../../../../src/eda/modules/appointment/native-dispute.ts#L77) · [VITAL delivery worker](../../../../src/eda/modules/appointment/dispute-delivery.ts#L11)

## 5. Reopen or resolve the TRACE ticket

| Patient action | TRACE ticket and case | VITAL result |
| --- | --- | --- |
| `reject` | Move the ticket from Completed to Open (`Ticket.status = "Active"`, employee ticket status `OPEN`). Record the patient’s reason on the ticket timeline, clear the active proposal and countdown, and publish `stage: 3`, `intake_status: "in_process"`, `resolution_method: null`. | Return to **Dispute in Progress** under the appointment review hold. A new admin proposal gets a new decision ID and a fresh 72-hour window. |
| `acknowledge` | Mark the ticket `Resolved` and publish `stage: 5`, `intake_status: "resolved"`, `resolution_method: "patient_acknowledged"`. | Show **Acknowledged** and apply the accepted appointment outcome. |

## 6. TRACE capability and acceptance checks

**TRACE can receive both patient actions in source.** The native `/response` handler checks the linked case and original reporter, the active decision, the VITAL acceptance timestamp, and the operation ID. The reviewed TRACE feature ref `origin/feat/vital-dispute-workflow-handoff` (`d1c8d45`) implements the handler in `app/modules/telemedicine/native_dispute.py` and immediate Stage 3 approval. This is source review, not a claim that the branch is deployed. Live Gateway delivery still requires paired acceptance.

- Approve a new report and confirm VITAL marks Step 2 **Ticket Acknowledged** and shows Step 3 without a separate staff edit. Reject a different report and confirm **Ticket Rejected** and the reason at Step 2.
- Submit a Step 4 outcome. Check that VITAL shows the tag and explanation, that both systems have the same deadline, and that retrying the callback preserves it.
- Reject a proposal. Check that TRACE records the patient’s reason once, reopens the ticket, and VITAL returns to Step 3. Submit a revised proposal and confirm a fresh window.
- Acknowledge a proposal. Check that TRACE records the patient response once and both systems show Step 5.
- Deliver a response after the deadline with a VITAL `accepted_at` before the deadline. Confirm automatic resolution is blocked. Then test a separate case with no response through the full timeout handshake.


## 7. VITAL implementation update — 3 December 2026

The patient timeline labels Step 2 Ticket Acknowledged or Ticket Rejected. A direct Stage 1 → Stage 3 snapshot marks Step 2 complete; a legacy Stage 2 approved snapshot stays at Step 2 until TRACE sends investigation. This does not synthesize a TRACE event or create staff acknowledgment locally.

Doctor Absence / Tardiness has a live MM:SS countdown in appointment details and the report modal. The boundary is scheduled start plus 15 minutes. Opening, reopening and waiting have no write effect. Other concern types are not subject to this additional wait. The modal checks current owned appointment eligibility on open/focus and immediately before evidence upload or submission; waiting submissions are blocked before either write. The countdown uses server time plus monotonic browser elapsed time rather than the device wall clock.

The existing owned `GET /api/patient/appointments/{appointmentId}/appeal-status` response now includes `data.reporting: { canReport, eligibleAt, serverNow }`. The private read supplies the same fields. `canReport` checks the native flag, appointment owner, virtual confirmed state, original completion deadline and absence of an existing report. It describes general report eligibility; doctor absence additionally requires `serverNow >= eligibleAt`. Both timestamps are UTC. The new Web reader requires this field: release compatible Web and Services together.

An early doctor-absence POST returns HTTP 409 with `code: "APPOINTMENT_NO_SHOW_TOO_EARLY"` and `data: { eligibleAt, serverNow }`. Web permits only those validated timing fields through its private transport and BFF. The modal preserves the draft/evidence references and corrects its countdown without presenting the early submission as a generic failure. Services checks the same threshold under appointment command/eligibility guards; doctor completion is not required.

Step 4 callback validation requires a decision, outcome and trimmed explanation of 5–5,000 characters. Patient responses retain their existing durable/pending behavior and 5–2,000-character rejection reason. No routes, database migration, runtime flags or Gateway credentials were added or activated. No TRACE repository was changed.

### Verification and remaining acceptance

Local verification completed:

- Services: `npm test` — 588 total, 581 passed, 7 skipped, 0 failed. The focused appointment suite passed 53 tests, including the new absence/timing and native response regressions.
- Web: `npm test` — 391 passed, 0 failed. The focused lifecycle/transport checks passed 25 tests.
- Services: `npm run build` passed, including generation of both existing Prisma clients and TypeScript compilation.
- Web: `npm run build -- --webpack` passed, including TypeScript and 173 generated pages. Webpack was used with the isolated worktree's linked existing dependencies.
- Web: `npm run check:bff` passed; whitespace/conflict-marker checks passed for both worktrees.
- The initial sandbox run denied Services' local HTTP fixture connections and Web's build-directory writes; the permitted local reruns passed. No test dependencies or lockfiles were changed.
- Regression tests use existing SQL fixtures and injected transport responses; they do not prove real database concurrency, Gateway/mTLS delivery or provider behavior. Test cases were registered in the workspace test catalog.

Browser interaction verification was stopped at the owner's request; no browser acceptance or live TRACE round trip is claimed. Existing VM container logs verify only their deployed revision, not another local or unpublished release revision. No containers are created, rebuilt or restarted for this change.

TRACE's reviewed source publishes Stage 3 immediately; confirm the deployed revision does the same. Paired acceptance must exercise the existing Gateway → Web → private Services boundary, a delayed timely patient response, stable duplicate proposal receipts, a rejected proposal with a renewed decision, and both timeout/response lock orderings. Keep integration enablement unchanged until those checks are recorded.

### Development delivery verification — 3 December 2026

Incorporated Services development `6075fec` and Web development `eea494d`, retaining the portal/records fixes. Repeated both full suites on the combined sources: Services 581 passed / 7 skipped (588 total), Web 391 passed, with zero failures. Both production builds passed again, including Web TypeScript and 173 generated pages. Source publication does not imply activation, staging deployment, browser acceptance or a live TRACE round trip.
