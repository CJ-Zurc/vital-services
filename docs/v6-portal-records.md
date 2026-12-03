# V6 PDF-only portal and Records fixes

Patient completion and reschedule acceptance send explicit JSON and versions. Availability adds requesting-patient `hasOwnPendingRequest`; other patients can still submit pending requests. Old biometric endpoints are authenticated retirements; patient vitals writes are retired, doctor clinical vitals and stored history remain.

Corrections insert predecessor linkage and reason with the immutable document, rather than issuing an UPDATE rejected by the database trigger. Originals and the one-replacement constraint remain intact.

## Configuration handoff

The inspected staging Web media prefix was empty while both issued PDFs were ready. Before an authorized deployment, set `VITAL_RECORDS_PUBLIC_MEDIA_PREFIX` in the Web-owned runtime configuration to the exact HTTPS origin/path of Services `VITAL_RECORDS_STORAGE_PUBLIC_ENDPOINT`, after verifying Gateway media routing. Preserve secret mounts. No actual env files were edited. Redeploy the reviewed Web image through the owning release procedure; do not regenerate documents or rewrite records. Readiness reports Records delivery configuration separately.

PDF_ACTIVE_CONTENT remains rejected; do not disable ClamAV or PDF structural checks. A static exported PDF without scripts, attachments or interactive actions can be retried as a new upload. Existing rejected files are not automatically changed.

Messaging View Appointment is currently working and is retained. Workbook-only defects and CI/CD changes are excluded. No staging writes, migration execution, commits or pushes are included.

## Source verification

Web full suite: 388 passed. Services full suite: 579 passed, six integration skips. Both production builds passed (Web used webpack). Nine paired route-contract checks, BFF ownership and final type checks passed. Eight existing mocked desktop/mobile browser journeys passed; these do not establish live booking, correction or PDF delivery acceptance. Local Docker Linux engine was unavailable, so PostgreSQL execution and service-container rebuild were not performed. The immutable correction insert is covered by a fixture that rejects document UPDATEs; the real migrated database path still requires integration verification. Shared EHR authorization cookie handling is preserved for existing owner-authorized profile operations; VITAL face-capture routes and its dedicated Gateway adapter are retired.

## Staging configuration maintenance — 2026-12-03 (Philippine time)

Applied only `VITAL_RECORDS_PUBLIC_MEDIA_PREFIX=https://bgh-one.life:8080/media/vital-web` in staging `.env.vital_eda_web`, matching both Services public storage settings. Recreated only vital-web under the shared deployment lock with the same `90c09289672583af2b29941e6bea530dbe047aeb1bb30fa1423ddb89ca0ed840` image digest. Container became healthy; local HTTP returned 200; all other running container IDs were unchanged. Private backup and manifest: `/opt/bgh/Capstone_BGH/.artifacts/maintenance/vital-web-media-prefix-20261202T205453Z/`. No feature-branch code was deployed, and no other environment files, credentials or database records were changed. Authenticated patient PDF preview/download still requires an owner-session retest; health and an unsigned media probe alone do not establish that acceptance.
