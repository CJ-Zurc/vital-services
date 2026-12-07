# Runtime flows

Gateway session → Web adapter → mTLS API assertion verification → domain transaction.
The transaction writes its owned data and outbox event atomically. Worker delivery
uses RabbitMQ with inbox deduplication, operation receipts, retry and quarantine.
Unknown external outcomes require receipt lookup rather than repeated mutations.

Auth owns credentials; EHR owns clinical records; TRACE owns department UUIDs.
See [integration contracts](integration_guide.md) and [architecture](architecture.md).


Sprint 6 patient administration adds a separate read-only patient-monitoring
view and bounded admin summary route. Messaging now follows scheduled 24-hour
appointment/follow-up windows with retained read-only history. See
[integration contracts](integration_guide.md#s6-005-patient-monitoring-and-s6-009-messaging)
for routes, ownership, response fields and boundary behavior.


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

See [Maya Checkout sandbox migration and lead-developer setup](maya-checkout-migration.md) for the new provider contract, webhook trust boundary, additive migration and rollout configuration.


See [RTP scheduling, access and loading corrections](rtp-scheduling-portal.md) for SCH-05/SCH-10, the paired Auth fixes and verification limits.


## Xendit Test Checkout

See [Xendit setup and lead handoff](xendit-checkout-migration.md) for the primary
Cards/GCash test checkout, callback authentication, additive persistence and paired
rollout. Maya callback admission is retired (410). Existing history is preserved;
refund automation and live activation remain excluded.


## TRACE workflow alignment — 3 December 2026

See [the workflow handoff](integrations/trace/patient-feedback/VITAL_TRACE_Dispute_Workflow_Handoff.md) for the owned reporting-time read, early-submission error contract and source versus paired acceptance evidence.


## Immutable symptom reporting

See [Symptom Recognition and Patient Corrections](symptom-recognition-corrections.md) for the paired admin reads/CSV, pinned run confirmation, immutable booking evidence, privacy rules and rollout. The existing v2 dashboard and Complaint Patterns remain compatible.


V10: overdue pending rejection retains authorization, version and operation locks but is permitted after start; expiry maintenance becomes due at start for requests. New bgh-capstone-v3 PDFs align signing details and certificates carry authenticated retrieval QR links. Historical templates are retained.


See [doctor-first completion](doctor-first-completion.md): virtual patient acknowledgment and automatic completion require prior doctor confirmation. Existing early acknowledgments remain valid. Role-specific completion metadata does not grant clinical access.
