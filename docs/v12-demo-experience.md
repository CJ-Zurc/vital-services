# VITAL v12 and manual walkthrough timing

Source implementation is complete locally on `feat/vital/v12-demo-experience`. Development delivery and staging activation are on hold. No staging configuration has changed.

## Policy

API and worker receive identical settings. Web consumes signed appointment timing metadata/permissions, with no browser bypass. The master defaults false; normal mode ignores demo overrides. Demo startup requires APP_ENV development, test, testing, or staging; production/unknown stages fail. NODE_ENV can remain production for staging builds; APP_ENV must truthfully identify the deployment.

Switches default true. False disables only that temporal rule. Durations are integer minutes, 0–525600 (completion minimum 1). Request grace follows start; join/code leads precede start; code/no-show grace follows end; absence wait follows start. Saved deadlines remain unchanged. New deadline establishment uses the configured completion duration. Timing requires no migration. Background recognition requires additive Core migration `202612070001_background_recognition_evidence` before paired rollout; it permits only pending original background evidence to finalize once and retains historical immutability. Apply existing Intelligence grants through the owning lifecycle. The migration has not been executed.

## Manual walkthrough profile

Apply only to VITAL API and worker after compatible paired builds are deployed:

```dotenv
APP_ENV=staging
VITAL_APPOINTMENT_DEMO_ENABLED=true
VITAL_DEMO_REQUEST_CUTOFF_ENABLED=false
VITAL_DEMO_JOIN_WINDOW_ENABLED=false
VITAL_DEMO_CODE_WINDOW_ENABLED=false
VITAL_DEMO_COMPLETION_START_ENABLED=false
VITAL_DEMO_NO_SHOW_TIME_ENABLED=false
VITAL_DEMO_PAPERWORK_DEADLINE_ENABLED=false
VITAL_DEMO_ABSENCE_WAIT_ENABLED=false
VITAL_DEMO_AUTO_EXPIRY_ENABLED=false
VITAL_DEMO_AUTO_COMPLETION_ENABLED=false
VITAL_DEMO_REQUEST_GRACE_MINUTES=0
VITAL_DEMO_JOIN_LEAD_MINUTES=15
VITAL_DEMO_CODE_LEAD_MINUTES=30
VITAL_DEMO_CODE_GRACE_MINUTES=120
VITAL_DEMO_COMPLETION_WINDOW_MINUTES=2880
VITAL_DEMO_NO_SHOW_GRACE_MINUTES=0
VITAL_DEMO_ABSENCE_WAIT_MINUTES=15
```

These settings do not bypass verified payment, ownership, consent, code redemption, holds, doctor-first completion, diagnosis, snapshots, versions, idempotency, or frozen/withdrawn/revoked/terminal access. Session/provider timeouts, throttles, leases and retention remain unchanged. Automatic appointment expiry/completion are disabled. Nonterminal eligible visits may be demonstrated early; frozen history stays closed.

## Activation and rollback handoff

Inspect deployed revisions and image IDs, record compatible rollback images, show the non-secret VITAL-only env diff, and confirm API/worker consistency before activation. Use staging-maintenance and the shared deployment lock; recreate only affected VITAL services. Verify health, effective appointment timing metadata, demo indicators, and a synthetic journey including denied patient-first completion. Do not alter real patient/payment records.

Rollback disables the master in API/worker and recreates the affected services under the lock. Verify normal checks without rewriting deadlines/history. No actual root VITAL env files are present in this checkout; examples are updated, not new secret files.

## Background recognition

New bookings do not require or accept AI review references. Background recognition uses encrypted submitted intake. Pending evidence is finalized once under the worker lease, retaining original run/model identity and not-patient-reviewed status. Retries/reprocessing cannot replace completed original evidence. Historical correction data stays intact. Current symptom response is version 2; CSV is recognition-only. Patient review confirmation/correction reporting retire with authenticated 410. Synthetic staff previews remain separately gated.

## Verification

Local verification on 2026-12-07:

- Web full suite: 422 passed, no failures.
- Services full suite: 615 passed, 7 database-dependent checks skipped; final startup-policy focused follow-up: 3 passed.
- Both production builds/type checks passed. Lint and BFF ownership checks passed.
- Paired route contracts: 9 passed; 195 source contracts reviewed, with no outstanding review gates. This is not live runtime parity evidence.
- Production-mode browser journeys: 19 passed using synthetic API mocks, covering doctor-first completion, responsive recognition/CSV, keyboard chart values, FAQ icon and doctor Settings at phone/tablet/desktop widths. CSP bypass was disabled. No live Auth/EHR/payment/clinical writes were exercised.
- Original pending-evidence/legacy preservation tests and early F2F/code command tests passed locally.

Limits: local Docker daemon is unavailable, no PostgreSQL binaries/dedicated AI test database URL are configured, so the isolated migration/privilege fixture and container rebuild/health checks were not executed. The migration, grants and live worker/appointment acceptance require controlled rollout verification. No staging env values, real records, CI/CD workflows, PRs or deployments changed. The previous doctor-first work is saved on its original branches and included in the v12 foundation; new v12 implementation remains uncommitted/unpublished pending request.

Evidence logs are under workspace `.artifacts/tmp/v12-*`; browser artifacts are in Web `.artifacts/tmp/portal-refinements`. These are local checks, not deployed acceptance.


Booking-age expiry is consistently derived for reads and commands: pending requests use REQUEST_CUTOFF; accepted booking expiry uses AUTO_EXPIRY. Disabling automatic booking expiry therefore does not leave an expired label or a hidden booking-age cutoff blocking an otherwise eligible walkthrough payment/transition. Provider session expiration remains enforced. No terminal status or historical expiry revocation is reversed. No unverified hospital telephone number is introduced; finalized-dispute contact copy uses the confirmed address.

Services supplies effective timing metadata plus join-window, request-expiry, completion and No-Show permissions. Web preserves payment/finalized-resource prerequisites. Startup logs the non-secret `vital.appointment.timing` policy once in API and worker for rollout comparison.

Raw intake draft restore/autosave remains supported with a skeleton; it does not run recognition or submit reviewed concepts. Ordinary patient analyze/status/confirm operations return authenticated 410; only submitted bookings trigger background recognition.
