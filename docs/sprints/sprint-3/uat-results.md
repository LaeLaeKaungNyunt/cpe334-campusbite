# CampusBite Sprint 3 independent UAT results record

Team MT completes this record on their own laptops using the [Sprint 3 UAT handoff](uat-handoff.md). Independent deployed results and acceptance are pending. The developer's successful critical live smoke checks are separate release evidence.

## Final public deployment and tested session

| Field | Recorded value |
| --- | --- |
| Public application | [https://campusbite-kpxq63g5va-as.a.run.app/](https://campusbite-kpxq63g5va-as.a.run.app/) |
| Target final main commit | `24e901ee4181e3433998184a0ecbab0137ce6750` |
| Target Cloud Run revision | `campusbite-00011-mgd` |
| Deployment workflow | [GitHub Actions run 48954454445](https://github.com/LaeLaeKaungNyunt/cpe334-campusbite/actions/runs/48954454445) |
| Actual tested commit | |
| Actual tested Cloud Run revision | |
| Browser and version | |
| Serving revision confirmation and `/api/ready` evidence ID or link | |
| Actual tester(s) and team | |
| Session date and time (Asia/Bangkok, UTC+07:00) | |

## Case results

Run in the order shown. Enter the tested commit and revision for each case, or reference the verified session identifiers above. Use ICT (UTC+07:00). The expected outcomes summarize the guide. Add observations and screenshots only after execution.

| Case | Expected outcome | Actual tester | Date and time (ICT) | Tested commit / revision | Actual outcome or blocker | PASS / FAIL / BLOCKED | Screenshot or API evidence ID/link | Defect ID |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UAT-S3-01 | Customer A sees owned history or an empty state. Signed-out access reveals no orders. | | | | | | | |
| UAT-S3-05 | Checkout saves O1 as PENDING/UNPAID. Acceptance saves an estimate. Fulfillment ends COMPLETED/UNPAID with saved lines and total intact. | | | | | | | |
| UAT-S3-02 | Matching status, UUID and Bangkok placement day return O1. Mismatches return no match. Clear restores the owned list. | | | | | | | |
| UAT-S3-03 | Customer B's search finds no match and the detail request returns 404 ORDER_NOT_FOUND without private data. | | | | | | | |
| UAT-S3-04 | The Operator's combined filters include O1 when it matches and remove it for the payment mismatch. Clear restores the list and O1's state stays the same. | | | | | | | |
| UAT-S3-06 | Payment becomes PAID_SIMULATED. For the same Bangkok period, deltas equal one order, O1's saved sales, and its saved units and amounts by product. | | | | | | | |
| UAT-S3-07 | Invalid input gives safe 400 responses and UI feedback. Signed-out and wrong-role requests return 401 and 403. O1's saved state stays the same. | | | | | | | |
| UAT-S3-08 | Fresh Customer A and Operator sessions retrieve the same saved O1, quantities, total and COMPLETED/PAID_SIMULATED states after refresh. | | | | | | | |

## Synthetic order and report inputs

| Field | Recorded value |
| --- | --- |
| O1 full UUID | |
| O1 placement timestamp (UTC) and Bangkok date | |
| O1 saved product IDs, line quantities and line totals | |
| O1 saved order total | |
| O1 saved status and payment state at checkout | |
| O1 observed states after fulfillment and after simulated payment | |
| Matching and non-matching Bangkok filter dates | |
| Sales period and time zone | |
| Baseline report count, total and affected product rows | |
| Post-payment report count, total and affected product rows | |
| Actual final minus baseline deltas for order count, total, and units and sales per affected product | |
| Expected deltas from O1's saved quantities and line totals | |
| Evidence IDs and any concurrent activity affecting the comparison | |
| Agreed fixture retention or cleanup | |

Record actual production report values even when the baseline already contains orders or sales. Compare the same Bangkok placement period before and after payment. If concurrent activity prevents attribution to O1, record the blocker as described in the guide.

## Defects and retests

| Defect ID / case | Reproduction steps | Expected outcome | Actual outcome and impact | Screenshot or API evidence ID/link | Tested commit / revision | Retest tester, time (ICT), commit / revision and outcome |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

## Independent decision

| Field | Recorded value |
| --- | --- |
| Acceptance decision | |
| Accepted scope and actual tested commit / Cloud Run revision | |
| Decision by | |
| Decision date and time (ICT) | |
| Failed or blocked cases, limitations and retest references | |
| Supporting evidence IDs | |

## Preliminary local evidence

The previous handoff identified staging candidate `3694a2f0c6f36337ce7297ae0707eceafd23a524` on Member 3481's Mac at `http://127.0.0.1:4188`. The prior results template contains no recorded observations. Keep any supplied local observations here with their tester, date/time, tested commit and evidence. Deployed case outcomes and acceptance belong in the sections above.

| Local case | Tester and date/time (ICT) | Actual tested commit | Observation | Evidence ID/link |
| --- | --- | --- | --- | --- |
| | | | | |
