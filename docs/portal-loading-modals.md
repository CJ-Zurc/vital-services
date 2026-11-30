# Patient-reported complaints and retired doctor editing

New patient booking commands require a trimmed chief complaint of 1–2,000
characters for virtual and face-to-face visits. Draft/analytics/history schemas
retain nullable text; no historical data is rewritten and no migration is needed.

`POST /internal/v1/appointments/:id/chief-complaint` verifies the signed scope,
current doctor membership and appointment ownership, then returns `410` with
`APPOINTMENT_COMPLAINT_EDITING_RETIRED`. It creates no correction, version change,
audit intent or analysis job. The history read remains authorized and redacted,
with `canEdit: false`.

Intelligence `brief/read` and `brief/approve` verify assigned-doctor authority and
return `410 APPOINTMENT_INTAKE_BRIEF_RETIRED`, independently of AI feature flags.
Previously saved brief approvals and historical corrections remain intact.

New acceptance workflows require submitted complaint text before external
preparation. Pending legacy requests without it return
`APPOINTMENT_CHIEF_COMPLAINT_REQUIRED`; patients cancel and rebook instead of a
doctor inventing or replacing intake. Follow-ups copy source complaints and new
virtual commands no longer accept `handoffText`. Already-started historical
virtual operations retain receipt recovery and may use their existing approved
handoff. F2F acceptance remains local, without EHR or payment operations.

Web owns the visual skeletons, sign-out confirmation, audit details and
Gateway-backed session warning. Services does not own browser session expiry.
See the paired Web document for presentation and timeout behavior. Paired route
reviews are static source evidence; mocked/source tests are separate from live
integration acceptance. Deploy compatible Web and Services together when requested.


## Source verification — 2026-11-30

- Web full suite: 365 passed. Later focused session/auth/retirement checks: 17 passed.
- Services full suite: 529 passed, 5 database-dependent skips, 1 unchanged
  cross-repository Audit vocabulary-parity failure. Its test and publisher catalog
  are unchanged by this feature; the Audit repository remains outside scope.
- Final legacy-approval/recovery checks: 4 passed. Paired route contracts: 8 passed,
  with 189 routes reviewed. BFF ownership check passed. New-file lint passed.
- Both production builds passed, including TypeScript checking. The Web build uses
  Webpack; Windows sandbox write permissions required an unrestricted retry.
- Mocked browser presentation/controller journeys: 12 passed, including tablet
  portrait/landscape, navigation, menus, audit details, Terms, and timeouts.
  Three timeout journeys also passed against the production build with CSP active.
- Screenshots of the tablet landing, mobile audit dialog, and timeout dialog were
  visually inspected. No live Gateway/EHR integration or database migration ran.

Implemented on `feat/vital/portal-loading-modals` in both repositories; deliver the compatible Web and Services changes together.
