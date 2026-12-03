# VITAL–TRACE workflow review and remaining actions

Reviewed 3 December 2026 against TRACE's `feat/vital-dispute-workflow-handoff` at `d1c8d4557369abeacd2456992820f3376d133163`. This supplements the [full workflow contract](VITAL_TRACE_Dispute_Workflow_Handoff.md).

## Alignment confirmed in source

- TRACE approves the report, creates its ticket, assigns the deciding Admin and emits Stage 3 in the same transaction. VITAL marks Step 2 Ticket Acknowledged complete when applying that snapshot. Legacy Stage 2 approval remains supported.
- Intake rejection stays at Step 2 Ticket Rejected with its patient-visible reason.
- Admin-reviewed Reschedule, Invalidate or Complete proposals enter Step 4. VITAL supplies availability and the 72-hour deadline; duplicate delivery retains them.
- The original patient's acknowledgment or rejection travels through the durable Gateway response route. TRACE resolves the ticket or reopens investigation, records the reason and clears the countdown. Pending delivery is not confirmed acknowledgment.
- Automatic resolution requires VITAL timeout confirmation. Timely responses remain valid despite delayed delivery.
- Doctor-absence timing is VITAL-owned: scheduled start +15 minutes, using existing VITAL endpoints. No new TRACE endpoint is required.

## Required TRACE fix before activation

`DisputeResolutionTagRequest.outcome_explanation` currently has `min_length=5` without trimming or a maximum. VITAL requires trimmed length 5–5,000. Whitespace-only or oversized explanations can therefore be saved and queued by TRACE but rejected by VITAL, leaving the patient without the Step 4 proposal.

TRACE must trim and validate 5–5,000 characters before committing the proposal or its outbound event. Match those limits in the staff form. Invalid input must leave ticket/case state unchanged. Cover whitespace-only, four trimmed characters, exactly five, exactly 5,000 and 5,001 characters.

Source: [TRACE resolution validator](https://github.com/Oeubx/TRACE_Backend/blob/d1c8d4557369abeacd2456992820f3376d133163/app/modules/telemedicine/schemas.py#L247).

## TRACE configuration and joint acceptance

- Confirm the deployed status catalog contains `COMPLETED`. The tag handler updates the main ticket but silently skips the employee-ticket status if that lookup fails. Surface missing configuration before accepting a proposal rather than retaining contradictory statuses.
- Verify the TRACE Ticket Properties completion form and role restrictions. TRACE Frontend was unavailable locally; UI claims have not been independently accepted.
- Run paired isolated Gateway/mTLS acceptance: immediate Stage 3 approval, rejection reason, all three Step 4 tags, stable duplicate deadlines, patient rejection and renewed decision, confirmed acknowledgment, timely response delivered late, and timeout/response ordering.
- Keep external Accounting issuance separate from invalidation/refund approval and mutual absence ineligible. Keep activation settings unchanged until acceptance is recorded.

## VITAL delivery and verification

VITAL Web and Services are delivered from `feat/appointment/trace-dispute-workflow` into their respective `development` branches. Release compatible versions together: the owned appeal-status DTO now includes reporting eligibility and UTC timing fields consumed by Web.

After incorporating Services development `6075fec` and Web development `eea494d`, repeated local verification passed: Services 581 passed / 7 skipped (588 total), Web 391 passed, and both production builds. Web's BFF ownership check also passed. The full workflow handoff records verification methods and limits. No new testing dependency, API route, migration, activation setting or TRACE source change is included in this VITAL delivery.

No browser or live round-trip acceptance is claimed. Existing VM logs diagnose only the deployed revision and cannot certify visual countdown behavior or another source revision. No VM container was created, rebuilt or restarted for this work.
