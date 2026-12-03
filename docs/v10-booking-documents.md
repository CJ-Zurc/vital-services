# V10 booking and document fixes

## Behavior

Pending-request acceptance ends at scheduled start in Philippine time. The expiry query and maintenance use that boundary. Assigned doctors can still reject stored pending requests after cutoff; appointment locks, versions, idempotency, notifications and competing-operation restrictions remain. Doctor cards label overdue items Expired — Awaiting Rejection.

Both clinical document types have authenticated QR retrieval, exact type checks and owner-enforced reads. Login/MFA and Google/SSO preserve validated document destinations through onboarding and password changes. Certificates prefill their exact saved fields for correction with loading/retry, association checks, dirty-draft confirmation and signing guards. Completed consultations remain read-only.

New bgh-capstone-v3 snapshots use a compact right-hand signing block; certificates include owner-login retrieval QR codes. Historical templates and issued assets are not rewritten.

Intake conflicts remain conflicts rather than generic AI outages, and safe AI error codes survive private transport. A reproduced source-level race occurs when manual continuation is submitted after the pinned run succeeds: Services rejects AI_ANALYSIS_RUN_CHANGED. The UI retains edits and offers explicit confirmation using the completed run; it never silently substitutes a baseline. AI can be skipped while retaining the original complaint and structured answers. The reported staging 409 has not been correlated to a specific underlying code; do not claim that the race establishes its deployed root cause.

## Verification boundaries

Source suites, builds, route fingerprints and mocked owner/browser checks are separate from deployed acceptance. New certificate prefill was exercised at 393px and 1440px; synthetic PDFs were rendered locally. Dedicated PostgreSQL and live QA booking/login/expiry journeys remain required. No environment changes, migrations, deployment, commits or pushes are part of this batch.

## Recorded local verification

- Web full suite: 404 passed; Services full suite: 597 passed, 7 skipped.
- Both production builds passed; Web TypeScript and BFF ownership checks passed.
- Paired route contracts: 9 passed; inventory: 195 routes, zero unreviewed.
- Focused appointment/intake/certificate tests: 60 passed. Certificate QR BFF suite: 31 passed.
- Mocked production browser checks: existing prescription correction/history checks (3 passed) and new certificate prefill (2 passed) at phone/desktop widths. The initial combined browser invocation was interrupted after three passes because the new test used the wrong existing button label; the corrected certificate-only run passed both checks.
- New certificate/prescription PDFs rendered locally using synthetic fields and fonts. The signing block and certificate QR were inspected; no historical PDF was rewritten.
- Changed Web file lint: no errors; existing unrelated warnings remain. No CI/CD workflow files changed.

Not run: full deployed login-to-QR journeys, live QA intake-conflict correlation, all intake keyboard/late-response browser scenarios, long multi-page PDF stress checks, and dedicated PostgreSQL acceptance. The seven skipped Services tests are not claimed passed. No claim is made that source-level reproduction identifies the exact reported staging 409.
