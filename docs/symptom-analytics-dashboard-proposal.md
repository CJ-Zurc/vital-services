# v12 superseding decision

Patient AI editing and current correction reporting are retired. Recognition runs in the background after booking; new evidence is not patient-reviewed. Historical correction records remain preserved. See [v12 implementation and rollout](v12-demo-experience.md). The original proposal below is historical context.

# VITAL symptom analytics dashboard proposal

**Status:** Implemented in source on `feat/vital/symptom-recognition-corrections`; verification and deployment acceptance tracked separately in [the implementation guide](symptom-recognition-corrections.md). Add two tabs to the existing admin **Symptom Trends** section. Keep patient corrections available during booking review and preserve the original chief complaint with the booking.

## Dashboard tabs

| Tab | What it shows |
| --- | --- |
| **AI-Recognized Symptoms** | The original NLP results before patient edits. Show submissions, analyzed submissions, coverage, failures, no match, the complaint submission trend, and the top recognized symptoms. |
| **Patient-Corrected Symptoms** | What patients added, removed, or changed during Review. Show bookings with at least one correction, the correction rate, and the most frequently corrected symptoms by action. |

## Counting rules

- **AI recognition.** Count each original text-detected (`method=nlp`, `assertion=present`) symptom once per submitted booking; exclude the manually selected main symptom. Correction comparisons still use the complete original review list. Divide a symptom's count by successfully analyzed submissions, including successful analyses with zero positive matches. Coverage is the share of eligible submissions successfully analyzed.
- **Patient corrections.** Compare the original NLP list with the final patient-reviewed list. An **addition** is a symptom present only in the final list. A **removal** is a symptom present only in the original list. A **change** is a different reported status for a symptom present in both lists. Count the final difference once per booking and symptom, regardless of how many times the patient edited it.
- **Correction rate.** Divide bookings with at least one correction by submitted bookings with both an original NLP result and a final patient-reviewed list. Include successful zero-match results in this comparison. When the original NLP result is unavailable, the booking has no baseline for measuring corrections.
- **Example.** If Vital recognizes headache and the patient removes it, it contributes one original AI headache match and one headache removal. If Vital misses headache and the patient adds it, it contributes one headache addition in the corrections tab.
- **Privacy.** Apply the existing suppression rule for counts of 1–4 and related percentages to both tabs. Use aggregate data in the dashboard.

## UI consistency requirements

All new UI must be consistent with the existing VITAL admin dashboard. Reuse its layout, tab and chart components, typography, colors, spacing, cards, and date and interval filters. Both tabs use the same selected date range and interval, including when the administrator switches tabs. Use consistent number formatting, chart labels, tooltips, loading states, empty states, error states, and privacy messages. Verify responsive layout, keyboard navigation, visible focus, and that chart categories are distinguishable without relying on color alone.

## Data requirements

At booking submission, preserve the original NLP result and its model version alongside the final patient-reviewed concepts for the same intake version. Track analysis failure separately from a successful empty result. Derive corrections from the two saved lists, and keep the original NLP result available when computing either tab after retries or reprocessing. Earlier bookings that lack both snapshots are ineligible for a correction comparison. Explain limited availability for earlier date ranges in the dashboard.

## Administrator report

Use the two tabs for a monthly **Symptom Recognition and Patient Corrections Report**. Summarize analysis coverage and no-match volume, the most recognized symptoms, the correction rate, and the most frequent additions, removals, or status changes. For example, frequent headache additions could identify cases for a clinician-reviewed sample. The report measures recognition and patient corrections. Clinical accuracy requires a separate evaluation against reviewed cases.

## Acceptance checks

- A successful NLP run with zero positive matches increases **Analyzed** and **No Match**. A failed analysis increases **Failures**. A draft that was never submitted contributes to neither tab.
- Adding a missed symptom, removing a recognized symptom, and changing a status each appear under the correct action. The saved AI result stays available for the AI tab.
- A submitted booking with a missing original result is excluded from the correction-rate denominator.
- Both tabs retain the same filters and pass the dashboard’s responsive, keyboard, and privacy checks.

[Current symptom analytics behavior](intelligence.md#processing-and-reporting)
