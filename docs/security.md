> **2026-12-02 identity update:** Assigned doctors see patient names from booking. Six-digit codes still protect clinical records and writes. See [current workflow and rollout](booking-identity-performance-status.md). This supersedes older name-masking statements below.

> **2026-10-28 superseding scope:** Specialty recommendation endpoints are retired (410). The 19-specialty TRACE lookup remains for manual selection. Booking is doctor/slot first, with NLP confirmation in final review. Appointment identity and record access require the separate six-digit-code policy, independently of AI flags. Deploy paired Web/Services contracts and provision dedicated access keys before cutover. See [the current implementation brief](vital-ai-implementation.md).

# VITAL security boundaries

Gateway owns browser session verification, refresh and canonical claims. Web
validates its inbound Gateway credential before using trusted headers. Web sends
short-lived signed actor assertions over mTLS to the API. The API requires the
authorized Web peer, verifies signatures/request bindings and checks domain authority.
Readiness is a separate authenticated machine check, never a fabricated user.

Core and Integrations use separate databases and API/worker/migrator principals.
Only tools receive schema privileges. Worker delivery uses directional Auth, EHR,
Audit and Notification credentials. No service reads another owner's database.

Staging allows only explicitly named Docker-network HTTP infrastructure endpoints.
Public traffic and Web/API transport retain HTTPS. Records/profile storage has
scoped principals and file validation. The current capstone build deliberately
disables antivirus through its server-owned [inspection policy](capstone-file-validation.md),
retains file parsing/normalization, and never claims unscanned content is clean.
Secrets stay outside the checkout and
Web never receives database, broker, storage or provider credentials.

Payment/provider creation, email/SMS delivery and retention deletion require their
separate explicit controls. Source test results do not establish staging acceptance.

## VITAL intelligence prototype

[Intelligent intake and analytics](intelligence.md) documents the new Core-owned AI tables, private Python/Node job runtimes, scoped APIs, encryption keys, feature flags, clinical-review gates and root Compose overlay. Existing runtime behavior stays unchanged with AI disabled. No legacy data is imported.

## Native TRACE disputes

See [the implemented contract and rollout ledger](integrations/trace/patient-feedback/VITAL_TRACE_Implementation_Changes_and_Verification.md). All native cross-system delivery uses Gateway; callbacks enter after JSON parsing and the existing Web mTLS/signed assertion boundary. `VITAL_TRACE_DISPUTES_ENABLED` defaults off. Complete resumes original payment/clinical checks; refund issuance is separate.


See [Maya Checkout sandbox migration and lead-developer setup](maya-checkout-migration.md) for the new provider contract, webhook trust boundary, additive migration and rollout configuration.
