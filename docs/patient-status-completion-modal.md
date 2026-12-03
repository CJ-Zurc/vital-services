# Patient status and completion confirmation

The doctor Patients read now uses the selected Records episode for appointment status, consultation mode, paperwork closure and payment status. The Core payment projection must match appointment ID, billing lineage and association version; a review-required or missing projection yields null. In-Person episodes have no VITAL payment status. These are additive episode fields on the existing endpoint; no migration or provider call is needed.

Web renders appointment, payment and access badges separately. Only known pending payments use Pending Payment; missing/unsupported data uses Payment Status Unavailable. In-Person visits have no payment badge. Historical snapshot reads are controlled by the server-provided record source rather than a payment badge, and are bound to the displayed appointment. All server-side consent, episode ownership and clinical-write checks remain.

Virtual Confirm Done first opens the shared VITAL ModalDialog. It explains that optional prescriptions/certificates must be finished before confirmation. Escape or Go Back performs no write and restores focus. The existing completion command, version checks, diagnosis readiness, snapshot capture, payment checks and EHR lifecycle remain unchanged. A ref guards repeated submissions; 202 stays unresolved, stale versions require refresh/review, and a successful confirmation immediately disables local completion and shows the paperwork-closed notice even if the following refresh fails. No clinical access is reopened.

Deploy compatible Web and Services builds together after normal review. No commits, pushes, staging PR edits, deployments or environment changes are included in this implementation.

## Verification results

- Web full suite: 397 passed. Services full suite: 584 passed, six integration skips.
- Focused Web Records/status batch: 32 passed. Services Records batch: 38 passed.
- Web and Services production builds passed; Web TypeScript and BFF ownership checks passed.
- Paired route contracts passed 9/9; only changed source fingerprints and new status helper/component/test evidence were added. Existing route paths and actor scopes are unchanged.
- Six production-build browser journeys passed using synthetic mocked APIs. Three visual/modal journeys at 393/768/1440px were repeated with screenshots; phone and desktop screenshots were visually inspected. The first browser attempt had an incomplete complaint-history fixture; it was corrected without changing production handling.
- Local Docker Linux engine is unavailable, so no container rebuild or real PostgreSQL query execution was performed. Projection lineage/review safeguards have source-contract coverage; deployed SQL and authenticated clinical lifecycle acceptance remain pending.
- No staging server, patient/payment record, environment, CI workflow or existing promotion PR was changed.
