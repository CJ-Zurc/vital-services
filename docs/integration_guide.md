> **2026-10-28 superseding scope:** Specialty recommendation endpoints are retired (410). The 19-specialty TRACE lookup remains for manual selection. Booking is doctor/slot first, with NLP confirmation in final review. Appointment identity and record access require the separate six-digit-code policy, independently of AI flags. Deploy paired Web/Services contracts and provision dedicated access keys before cutover. See [the current implementation brief](vital-ai-implementation.md).

# VITAL integration contracts

AI recommendation delegation now includes trusted `verifiedDepartments` ID/name/category rows from the authenticated Gateway clinical-specialty lookup rather than only UUIDs. Browser-supplied authority fields are rejected. Private Python candidates include `sourceSpecialtyIds` and `versions.candidateProvenance=bodhi-specialty-ids-v1`; older interactive results require reanalysis. See [department mapping](department-mapping.md) and deploy paired Web, Services and Python versions.

- VITAL browser workflows call same-origin Web BFF `/api/...` routes. Web
  delegates VITAL domain operations directly to Services over private mTLS and
  signed actor assertions. Gateway remains the cross-system boundary for
  Auth/SSO, EHR, Notifications and other owners; session/RBAC checks still use
  canonical Gateway/Auth claims. Existing `/vital/integrations/v1/*` cross-system contracts remain; all
  `/vital/bff/*` browser compatibility routes are retired. No local-only exposure is
  required. Unknown generic paths are rejected.
- Web/API transport uses mTLS and signed assertions bound to actor, method, path,
  request hash, resource and correlation ID. Plain `X-User-*` headers do not grant
  API access.
- Auth owns identities, login/refresh/OTP and system access. Backend profile and
  stale-control requests call protected Auth internal contracts directly with
  distinct directional keys. No VITAL process connects to Auth's database.
- EHR owns hospital patient IDs/MRNs, clinical persistence, signed Records
  evidence and doctor mirrors. TRACE owns department UUIDs and names.
- Baseline seed commands exchange a credential-free manifest containing resolved
  owner IDs. EHR patient IDs, Auth IDs and VITAL user IDs are not interchangeable.
- API mutations write Core outbox events. Worker delivery uses durable RabbitMQ,
  inbox protection and receipt-aware Audit/Notification clients. Notification
  email/SMS providers remain disabled in staging.
- Auth-facing VITAL roles are served by Web delegating to Core ownership.
  Analytics reads only the authenticated submitted-preconsultation export.
- Gateway diagnostics calls Web's protected `/api/internal/vital/readiness`;
  Web checks API `/internal/readiness` over mTLS without impersonating a user.

## Capstone document contract release

Doctor honorific has been removed from Profile, appointment and portal doctor DTOs. Deploy the paired Web schema after Core/Integrations migrations. New self-scoped signature and patient/admin acknowledgment routes, snapshot versions and QR retrieval are detailed in [Capstone documents](capstone-documents.md). EHR evidence endpoints are unchanged; no EHR-owned tables are modified.


## S6-005 patient monitoring and S6-009 messaging

Patient Monitoring is `/admin/dashboard/patients`, backed by read-only admin
`GET /api/admin/patients`. Auth owns identity, verification and VITAL access;
Core owns role membership and onboarding. The BFF checks current Core admin
membership before Auth directory reads, combines search/status filters with the
patient membership set before pagination, and enriches only the displayed page.
Core `GET /internal/v1/profile/admin/patients?authIds=<comma-separated UUIDs>`
requires self-bound `profile.admin.read`, current admin membership and 1-100
UUIDs. Its strict response contains only `authId` and `isOnboardingComplete`.
The browser projection excludes clinical data, signatures, secrets and global
administrative privileges. Account mutations remain in User Management;
patient/doctor links initialize its role and email search. Doctor identity
lookup consumes every role-filtered directory page rather than the first 100.

Messaging uses scheduled intervals in Core: ordinary appointments open at
approval and close at scheduled end +24 hours. Accepted follow-ups (including
accepted reschedule replacements of follow-ups) open at start -24 hours and
close at end +24 hours. Completed same-patient/same-doctor linked conversations
reopen only within qualifying follow-up windows; overlaps merge, gaps remain
closed. Cancellation immediately closes that conversation and removes its
window; superseded rescheduled conversations remain read-only. Missing or
invalid schedule ends deny new sends. Schedule-slot ends take precedence over
stored proposed ends, including Philippine overnight slots. Completion time
does not move the deadline. Opening is inclusive; closing is exclusive.

History/conversation DTOs now require `nextOpenAt` and `availabilityReason`
(`open`, `before_follow_up`, `window_closed`, `cancelled`, `rescheduled`,
`schedule_unavailable`, `processing`, `purged`). `sendUntil` is the current
continuous open window's end. Deploy compatible Web and Services together.
Web displays Philippine time, refreshes at boundaries/focus/visibility and polls
at 30-second intervals, while Core rechecks every new send under lifecycle
locks. Clock-skew retries are bounded. Previously committed same-ID retries
return their original message; sending never grants history to another actor.
Stream read authorization remains independent of send-window availability.
Closing does not delete messages or change retention/legal-hold behavior.
No database migration, data reset or additional environment variable is needed.


## S6-011–S6-014 contracts

See [appointment revisions](eda/sprint6-appointment-revisions.md) for local Core/Web contracts and the shared Notification connection through Gateway. Deploy compatible sources together. Core owns migration `202610210001_s6_appointment_revisions`; EHR schemas remain unchanged. Notification delivery is durable metadata-only in-app intent with recipient-scoped VITAL reads; no producer URLs or clinical text are accepted.

## VITAL intelligence prototype

[Intelligent intake and analytics](intelligence.md) documents the new Core-owned AI tables, private Python/Node job runtimes, scoped APIs, encryption keys, feature flags, clinical-review gates and root Compose overlay. Existing runtime behavior stays unchanged with AI disabled. No legacy data is imported.

See [VITAL audit integration](audit-integration.md) for universal metadata, admin history, bounded CSV export and coordinated rollout.


See [portal consistency and clinical review](portal-consistency.md) for appointment review, name masking, batch slots and the merged dashboard.


See [portal consistency v2](portal-consistency-v2.md) for anonymous patient ratings and the screenshot-aligned portal changes.

See [face-to-face booking](f2f-booking.md) for booking-only acceptance, doctor outcomes, acknowledgment routes and paired rollout.


Manual Google Meet links replace the retired connection/generation feature. See [manual meeting workflow](manual-meet-links.md).


See [dashboard and doctor discovery redesign](dashboard-redesign.md) for chart scopes, monthly highlights, privacy and paired reporting contracts.

## Native TRACE disputes

See [the implemented contract and rollout ledger](integrations/trace/patient-feedback/VITAL_TRACE_Implementation_Changes_and_Verification.md). All native cross-system delivery uses Gateway; callbacks enter after JSON parsing and the existing Web mTLS/signed assertion boundary. `VITAL_TRACE_DISPUTES_ENABLED` defaults off. Complete resumes original payment/clinical checks; refund issuance is separate.


See [doctor profiles, criterion ratings and directory pagination](doctor-profiles-ratings-pagination.md) for updated forms, rating eligibility, the trusted search projection, worker configuration and paired rollout.


See [EHR lifecycle integration](ehr-lifecycle-integration.md) for the new scoped routes, Core migration, worker delivery/recovery, signing/key configuration and paired rollout.
\n\nSee [capstone dashboard and portal refinements](capstone-dashboard-experience.md) for interval-aware reporting, Dashboard tabs, code replacement, loading states, and verification limits.\n

See [portal loading, complaints and session dialogs](portal-loading-modals.md) for the required patient complaint, retired doctor edits/brief approvals, and paired portal release.

See [credential, checkout and schedule recovery](credentials-checkout-schedule.md).


See [Maya Checkout sandbox migration and lead-developer setup](maya-checkout-migration.md) for the new provider contract, webhook trust boundary, additive migration and rollout configuration.


See [RTP scheduling, access and loading corrections](rtp-scheduling-portal.md) for SCH-05/SCH-10, the paired Auth fixes and verification limits.


## Xendit Test Checkout

See [Xendit setup and lead handoff](xendit-checkout-migration.md) for the primary
Cards/GCash test checkout, callback authentication, additive persistence and paired
rollout. Maya callback admission is retired (410). Existing history is preserved;
refund automation and live activation remain excluded.

See [v6 PDF-only fixes](v6-portal-records.md) for retired features, duplicate-request state, immutable document corrections and the Records media configuration handoff.

## TRACE workflow alignment — 3 December 2026

See [the workflow handoff](integrations/trace/patient-feedback/VITAL_TRACE_Dispute_Workflow_Handoff.md) for the owned reporting-time read, early-submission error contract and source versus paired acceptance evidence.

## Records episode status metadata

The existing doctor-owned episode read includes `consultationType`, nullable `paymentStatus`, and `paperworkClosed`. Payment data is projected only for the current appointment/lineage/association and without a review hold; missing data remains unknown. It grants no additional record or issuance permission. See [completion and patient badges](patient-status-completion-modal.md).
