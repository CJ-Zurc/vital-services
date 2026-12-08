# Sprint 6 capstone documents

Current capstone build: the [validation-only policy](capstone-file-validation.md)
replaces antivirus scanning for signatures and file processing. Scanning
requirements and outage results below describe the earlier ClamAV mode, retained
for restoration. All other clinical and access checks remain.

This release is for development, testing and presentation. It issues demonstration
prescriptions, medical certificates and payment acknowledgments. It makes no
external license, pharmacy, dispensing or tax-invoice verification claim.

## Doctor credentials

v13 requires a Professional Tax Receipt (PTR) number for first-time onboarding.
Doctors who previously completed onboarding supply it at their next sign-in.
The Core migration adds a nullable field so existing doctors stay discoverable
and bookable. VITAL Services gates protected doctor operations when a completed
profile lacks PTR. The self Profile read and update remain available to complete it.

The doctor Profile contract has no `title`/honorific. Completing onboarding requires
PRC, PTR, a saved signature, an assigned specialty, availability and accepted terms.
Legacy S-2 values remain optional as a complete credential with ordered validity
dates. Fictional demonstration credentials are accepted.

`GET/POST /internal/v1/records/signing-profile` accepts only an active doctor with
`records.signature.read/write` scoped to their own Auth ID. POST requires an
operation UUID and a strict `{base64,mimeType}` body. Only actual PNG/JPEG up to
32 KiB passes; original and normalized bytes are scanned with the existing ClamAV
policy. Normalized PNG is bounded to 600 by 240, encrypted with the Records
keyring and bound to owner/asset/schema. Replacement adds a version and moves the
doctor pointer. Prior versions remain available for immutable issuance evidence.
No public Profile endpoint returns reusable signature bytes.

## Clinical issuance

Existing Records prepare/evidence/issue workflows retain membership, assignment,
consent, payment, appointment version and paperwork-window checks. Commands require
PRC, a saved prescriber signature and explicit signing confirmation. Every
prescription line needs an EHR medicine ID, its catalog name from the active catalog. Only entries marked non-controlled can be issued. Strength,
form, dosage, frequency, route, duration, quantity and instructions remain editable.

Encrypted canonical documents use `payloadSchemaVersion:2` and
`templateVersion:bgh-capstone-v1`. Patient/prescriber identity, issue time, PRC,
signature bytes/hash/asset ID and clinical content are snapshotted at issue.
`contentHash` covers the canonical issuance fields before adding the hash itself.
PDFs use only that snapshot. Profile/signature edits cannot change prior output.
Historical documents render using their original templates and S-2 values when present.

New prescriptions use `bgh-capstone-rx-v4`. Records validates the saved PTR at
issuance and hashes it with the other signing fields. The template lists the
medicine name, brand, quantity and directions, and prints the prescriber's
signature, PRC license and PTR in the lower-right block. Medical certificates
continue to use their existing template.

Apply the Core migration before rolling out compatible Services API, worker and
Web builds. The prior template remains available for pending historical artifacts.

Corrections specify `supersedesId` and a nonempty `correctionReason`. The previous
document must have the same patient, doctor, appointment and kind. Locking and a
unique replacement index prevent competing successors. The new canonical records
the reason, signing actor and timestamp; old documents are retained. Reads identify
superseded versions rather than silently replacing historical content.

PDFs are A4 with the landing-page BGH logo, embedded Unicode fonts, numbered pages,
saved signature and the prominent capstone/not-for-dispensing marking. Controlled
lines are marked individually. Certificates include purpose, findings, consultation,
rest and recommendation fields. No general health-record export is introduced.
The runtime image packages the logo and DejaVu fonts; existing configured font paths
remain supported.

The prescription QR contains only
`VITAL_PAYMENT_APP_ORIGIN/documents/prescription/<opaque UUID>`. It contains no token,
patient or medication information. The Web page continues through login and reads
the authorized Records document/file APIs. Owning patients and the issuing doctor
can retrieve it; doctors retain consent checks. UUID possession grants no access.
References use `VITAL-RX`/`VITAL-MC`, with no PhilHealth UPSC claim. Document access,
file access/download and issuance use existing metadata-only audit outbox delivery.

## Payment acknowledgment

The existing `completeInvoice` lifecycle requires the committed consultation
completion, a verified paid payment and no unresolved financial review. No second
ledger is created. The invoice stores the immutable acknowledgment snapshot, names,
PHP centavos, payment facts, completion date, template and unique `VITAL-ACK`
reference. Original payment facts are retained after refunds; subsequent refund
status is returned separately. Replays reuse the same snapshot; the first PDF is
persisted under an invoice row lock, hashed and reused on downloads.

`GET /internal/v1/payments/appointments/:appointmentId/acknowledgment[/file]`
requires `payments.acknowledgment.read` scoped to that appointment. Patient ownership
is checked in both Core billing authority and Integrations. Administrators require
current admin membership. Missing snapshots return 409 instead of manufacturing a
receipt for an old or ineligible invoice. The file envelope includes base64/sha256;
Web verifies the hash and emits private, non-cacheable PDF responses.

The PDF says Payment Acknowledgment and explicitly does not replace a BIR-authorized
invoice. Sandbox snapshots print TEST — NO ACTUAL PAYMENT. No invented tax details
are used. Existing historical invoices without a snapshot remain unavailable.

## Migrations and deployment

Core migration `202610200001_signed_documents` creates signature versions, adds S2
and document correction fields, removes doctor title and resets existing doctors
to onboarding-incomplete without manufacturing credentials. Integrations migration
`202610200001_payment_acknowledgments` adds snapshot/PDF/hash columns to invoices.
VITAL Web validates the selected IDs and names against the current EHR catalog.
Services verifies signed EHR classifications for the exact ID set across
appointment and patient-record issuance and corrections. A missing, controlled
or unavailable line blocks issuance. Deploy compatible VITAL Services and Web together.

Use matching API/worker/tools/Web images for this coordinated contract release.
The existing deployment runner acquires the lock, selects images, provisions scoped
infrastructure, runs both Prisma migration owners through the separate tools image,
then starts schema-dependent API/worker and checks readiness before compatible Web.
A failed migration stops that sequence. Routine rebuilds never reset databases.
No deployment or database reset was performed for this implementation.

## Verification

The temporary S6 document, acknowledgment and migration suites were executed
successfully during implementation, then their standalone files were removed at
the user's request. Their completed results below are historical evidence, not
currently runnable coverage. Records, Profile, Billing and Payment regression
suites remain. The removed migration test executed actual Core/Integrations SQL
on empty and previous-schema isolated databases and reran its ledger; it did not
verify a tools-image Prisma deployment.

Full backend tests: 439 passed, 2 skipped; subsequent focused Profile onboarding suite: 31 passed.
Full Web tests: 277 passed. Backend and Web production builds passed. Final focused
results and remaining live acceptance are recorded in the saved Sprint 6 checklist.
Generated fictional PDF samples were rendered and visually inspected, including
long Filipino names, multiple medicines/pages, signature, QR and sandbox labeling.
Docker is unavailable on this host, so actual container migration/readiness and
authenticated multi-service browser acceptance still require the running stack.

## Signature scanner failure handling (2026-10-22)

Signature uploads still require clean original and normalized image scans. A retryable
scanner failure returns `503 SIGNATURE_SERVICE_UNAVAILABLE` with Retry-After;
invalid image bytes return `400 SIGNATURE_INVALID`. Server diagnostics contain
only an allowlisted code, correlation ID and processing stage. They never include
image/base64 data, credentials, SQL or raw exception messages. Protected reads and
immutable prior versions remain unchanged. No migration is required.

Staging upload currently fails on the prior code. Root's configuration generator
previously omitted settings required by the scanner-policy verifier; its corrected
default now uses the reviewed daemon policy. Existing mounted files are preserved
and require administrator review/apply and scanner restart, not a database reset.
The exact deployed cause remains unconfirmed without container/config access.


## Historical visit complaints and prescription corrections

Records snapshot reads include an optional `visitComplaint` projection with `state`
(`recorded`, `not_recorded`, `unavailable`) and nullable `text`. Services derives it
only from one saved encounter matching the snapshot EHR patient and case. Empty
saved complaint lists establish absence; missing, ambiguous or mismatched evidence
is unavailable. Existing encrypted snapshots are unchanged. Web uses this saved
projection for read-only patient cards instead of a masked live appointment field.
Older responses without the projection display unavailable, never an invented empty
complaint. Live views retain their authorized current complaint source.

The doctor prescription correction selector retrieves the exact document through
existing authenticated `/api/documents/prescription/[documentId]` reads. Its ID,
patient, appointment, kind and supersession state must match before any medicine
lines populate. Loading and failures disable signing; retry does not issue anything.
Changing an edited draft requires the shared VITAL confirmation modal. New Document
clears the correction. Catalog-invalid saved medicines remain visible but require
eligible replacement. The existing signing, correction-reason and server-side
clinical-window checks remain authoritative: historical reads never reopen issuance.

Verification for this change: Web full suite 399 passed; Services full suite 586
passed with six opt-in integration skips; paired route review 9/9; focused Web
Records/prefill regressions 32/32. Both production builds, Web TypeScript and BFF
ownership checks passed. Three mocked production browser journeys passed at phone
and desktop widths, including correction submission and closed-episode controls.
These checks are not deployed EHR/database acceptance. Local Docker was unavailable;
no migrations, patient data changes, commits, pushes or deployments were performed.


## Appointment-linked certificate dates

New medical certificates freeze the linked appointment's calendar date in Philippine time,
regardless of the signing date or a browser-supplied date. The v2 branded certificate
requires a valid consultation date and displays it as **Consultation Date**. Independent
certificates retain explicit consultation-date support. Previously issued snapshots and
PDFs are not rewritten; a historical certificate that omitted the date requires the
existing authorized correction/reissue workflow. No migration or Web contract change.
