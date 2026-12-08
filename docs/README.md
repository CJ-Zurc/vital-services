# VITAL documentation

- [Architecture](architecture.md): ownership, requests, events and storage.
- [Deployment](deployment.md): default Compose and process lifecycle.
- [Configuration](configuration.md): env/secret ownership.
- [Integration](integration_guide.md): Gateway/Auth/EHR/TRACE/Audit/Notification boundaries.
- [Testing](testing.md): source suites and staging verification.
- [Security](security.md): trusted identity and transport requirements.
- [Capstone documents](capstone-documents.md): S6 signing, controlled medicines,
  acknowledgments, migrations and verification limits.
- [File inspection and historical evidence](capstone-file-validation.md):
  required antivirus for new writes and compatibility with the temporary demo policy.

The root [VM runbook](../../docs/deployment/single-contabo-vm.md) is authoritative
for server provisioning and manual staging deployment. Feature contract documents
describe implemented interfaces; source tests do not certify a deployed workflow.


- [S6 appointment revisions](eda/sprint6-appointment-revisions.md): ratings, complaint history, calendar review, quotas and VITAL inbox contracts.

- [VITAL intelligent intake and symptom analytics](intelligence.md): gated prototype, contracts, privacy, evaluation and rollout.
- [AI status and completion report](vital-ai-status-and-completion-report.md): current evidence, deployment requirements and remaining operational steps.
- [TRACE-aligned 19-specialty mapping](department-mapping.md): accepted BODHI specialties, exact TRACE resolution, unresolved UUIDs and reanalysis compatibility.

See [department and specialty contracts](department_catalog.md).

See the [production configuration reference](configuration-reference.md) for every service example variable, feature dependencies and the activation sequence.

See [VITAL audit integration](audit-integration.md) for universal metadata, admin history, bounded CSV export and coordinated rollout.

See [face-to-face booking](f2f-booking.md) for booking-only acceptance, doctor outcomes, acknowledgment routes and paired rollout.


See [dashboard and doctor discovery redesign](dashboard-redesign.md) for chart scopes, monthly highlights, privacy and paired reporting contracts.

- [VITAL–TRACE in-system dispute proposal for TRACE review](integrations/trace/patient-feedback/VITAL_Feedback_on_TRACE_Integration_Plan.md).
- [VITAL–TRACE in-system dispute execution plan](integrations/trace/patient-feedback/VITAL_TRACE_In_System_Dispute_Execution_Plan.md).
- [Historical TRACE Google Forms implementation ledger](integrations/trace/trace-integration-changes.md).

- [Native TRACE implementation changes, contracts and verification](integrations/trace/patient-feedback/VITAL_TRACE_Implementation_Changes_and_Verification.md).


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

See [booking, names, pagination and F2F investigation](booking-identity-performance-status.md).

- [TRACE workflow handoff and doctor-absence reporting](integrations/trace/patient-feedback/VITAL_TRACE_Dispute_Workflow_Handoff.md).

- [TRACE workflow review and remaining TRACE actions](integrations/trace/patient-feedback/VITAL_TRACE_Workflow_Review_and_Remaining_Actions.md).

See [v6 PDF-only fixes](v6-portal-records.md) for retired features, duplicate-request state, immutable document corrections and the Records media configuration handoff.

See [QA records, messaging, and responsive dashboard](qa-records-messaging-dashboard.md) for the current fixes and unresolved acceptance checks.

See [patient status and completion confirmation](patient-status-completion-modal.md) for episode payment projection and the VITAL completion modal.

See [v12 portal and demo timing](v12-demo-experience.md) for background recognition, manual walkthrough configuration, migration prerequisites and rollback. Delivery remains on hold.

See [portal fetching audit](portal-fetching-audit.md) for bounded list/calendar reads, the complete route inventory, evidence classifications and outstanding runtime measurements.
See [bounded portal read contracts](eda/portal-fetching.md) for opt-in summary/page shapes and the revision-only request stream.
