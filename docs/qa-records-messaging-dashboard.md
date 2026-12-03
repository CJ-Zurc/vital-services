# QA records, messaging, and responsive dashboard

Normal patient file endpoints deliver binary content through authenticated Web/Services transport. Explicit JSON signed-link callers retain compatibility. The existing private file-link command accepts optional `content: true` for participant-scoped binary delivery; integration readers retain signed links. Final bytes are verified against publishedHash, published size and MIME. No schema or environment migration is required.

No-Show conversations are valid participant/admin DTOs and remain read-only. Dashboard headings, status bars, patient names and schedule facts wrap on narrow screens.

Correction requests with a hidden patient ID now return an access-required response rather than a UUID validation error. Invalid form submissions return safe fieldErrors without clinical values. This is not proof that the reported DOC-06 failure is resolved.

QA confirmed MEET-06 is now working on 2026-12-03; retain the existing acceptance workflow. DOC-06 remains pending correction-issuance acceptance: the generic 400 identifies no rejected field in historical logs. New field feedback and locked-access guidance are implemented, but no successful deployed correction is claimed. Isolated PostgreSQL verification remains unavailable because the local Docker Linux engine is not running.

Deploy matching Web and Services builds together. Existing artifacts and signed document history remain unchanged. No deployment, migration execution or staging writes were performed by this implementation.

## Verification

Web full suite: 393 passed before the final locked-access regression; the final Records batch including that regression passed 29/29. Services full suite: 583 passed, six integration skips. Both production builds passed. BFF ownership and TypeScript checks passed. Paired route contracts: 9/9 after refreshing only fingerprints for changed Web sources. The mocked production-build dashboard browser journey passed at 360/393/768/1024/1440px; this does not establish live session/file/correction integration. Local Docker Linux engine was unavailable, preventing isolated PostgreSQL execution and backend container verification.

The unrelated pre-branch TRACE handoff is preserved at workspace `.artifacts/tmp/vital-qa-records-preserved/VITAL_TRACE_Dispute_Workflow_Handoff.md`; the fetched development baseline contains a different tracked version which was not overwritten.

## Latest staging DOC-06 retest

Read-only diagnostics on 2026-12-03 confirmed the 16:21:08 Philippine-time request returned 202, inserted corrected prescription `3c69fd04-44cb-45d5-9363-8956dc355ad1` linked to original `02e4ba91-ff48-48f9-b01c-2f170fc4bdd3`, and completed its artifact at 16:21:12 with Ready state. This supersedes the earlier unconfirmed issuance status; portal listing/open/download acceptance remains pending. The feature branch was not deployed during this diagnostic.
