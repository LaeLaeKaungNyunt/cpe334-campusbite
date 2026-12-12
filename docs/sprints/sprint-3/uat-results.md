# CampusBite Sprint 3 independent UAT results record

Team MT's independent deployed results for UAT-S3-01, UAT-S3-05, UAT-S3-02 and UAT-S3-03 are recorded below. Cases UAT-S3-04, UAT-S3-06, UAT-S3-07 and UAT-S3-08 and the overall independent acceptance decision remain pending. The [Sprint 3 UAT handoff](uat-handoff.md) describes the full test sequence. The developer's successful critical live smoke checks are separate release evidence.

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

The product team identified the target commit and Cloud Run revision above for UAT. The case screenshots show the public application. Independent confirmation of the serving revision and readiness evidence remain pending.

## Case results

Run in the order shown. Enter the tested commit and revision for each case, or reference the verified session identifiers above. Use ICT (UTC+07:00). The expected outcomes summarize the guide. Add observations and screenshots only after execution.

| Case | Expected outcome | Actual tester | Date and time (ICT) | Tested commit / revision | Actual outcome or blocker | PASS / FAIL / BLOCKED | Screenshot or API evidence ID/link | Defect ID |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UAT-S3-01 | Customer A can view their saved history and open an owned order. Signed-out users cannot see private order history. | Thu Thu Wai (3486), Team MT | 12 December 2026, 16:49–16:51 | Product-team target above | Customer A opened their history and retrieved order `0ddda085-f915-48a8-9f9a-41de84d053f1`. It was ACCEPTED/UNPAID with two Iced Lattes at THB 65.00 each and a saved total of THB 130.00. After sign-out, My orders showed **Sign in to continue** and revealed no private order details. | PASS | [Three screenshots](#uat-s3-01-evidence) | None observed |
| UAT-S3-05 | Customer A places O1. The saved quantities, prices and total persist, as do Operator acceptance and the ready estimate. Fulfillment ends COMPLETED/UNPAID. | Thu Thu Wai (3486), Team MT | 12 December 2026, 16:54–17:03 | Product-team target above | Customer A placed O1 as PENDING/UNPAID. The Operator accepted it, and the estimated ready time of 17:09 ICT on 12 December remained visible after refresh. The tester reported completing preparation and marking the order ready before completion. Customer A reopened O1 as COMPLETED/UNPAID with both quantities and the THB 150.00 total unchanged. | PASS | [Seven screenshots](#uat-s3-05-evidence) | None observed |
| UAT-S3-02 | Matching status, full UUID and Bangkok placement date return O1. An incorrect status or date yields no match. Clear restores owned history. | Thu Thu Wai (3486), Team MT | 12 December 2026, 17:06–17:07 | Product-team target above | Customer A applied COMPLETED, O1's full UUID `555ce68f-2bbc-49fb-8bea-7b9b787bede0` and 12 December 2026 in both Bangkok date fields. Only O1 appeared, with its saved total of THB 150.00. Changing the status to PENDING or restoring COMPLETED and changing both dates to 11 December showed “No orders match your filters.” Clear reset the controls and restored Customer A's owned history. | PASS | [Four screenshots](#uat-s3-02-evidence) | None observed |
| UAT-S3-03 | Customer B cannot find O1 by UUID. The direct detail request returns HTTP 404 `ORDER_NOT_FOUND` without private order data. | Thu Thu Wai (3486), Team MT | 12 December 2026, 17:10–17:12 | Product-team target above | Customer B searched for O1 using its full UUID and saw “No orders match your filters.” A direct GET to `/api/v1/orders/555ce68f-2bbc-49fb-8bea-7b9b787bede0` returned HTTP 404 with code `ORDER_NOT_FOUND` and message “Order not found.” The response disclosed no private order details. | PASS | [Two screenshots](#uat-s3-03-evidence) | None observed |
| UAT-S3-04 | The Operator's combined filters include O1 when it matches and remove it for the payment mismatch. Clear restores the list and O1's state stays the same. | | | | | | | |
| UAT-S3-06 | Payment becomes PAID_SIMULATED. For the same Bangkok period, deltas equal one order, O1's saved sales, and its saved units and amounts by product. | | | | | | | |
| UAT-S3-07 | Invalid input gives safe 400 responses and UI feedback. Signed-out and wrong-role requests return 401 and 403. O1's saved state stays the same. | | | | | | | |
| UAT-S3-08 | Fresh Customer A and Operator sessions retrieve the same saved O1, quantities, total and COMPLETED/PAID_SIMULATED states after refresh. | | | | | | | |

### UAT-S3-01 evidence

- [Order history](evidence/team-mt/UAT-S3-01/photo_2026-12-12_18-38-01.jpg)
- [Owned order details](evidence/team-mt/UAT-S3-01/photo_2026-12-12_18-38-15.jpg)
- [Signed-out restriction](evidence/team-mt/UAT-S3-01/photo_2026-12-12_18-38-23.jpg)

### UAT-S3-05 evidence

- [Checkout confirmation](evidence/team-mt/UAT-S3-05/image%282%29.png)
- [Original PENDING/UNPAID order details](evidence/team-mt/UAT-S3-05/image%283%29.png)
- [Saved API response with quantities, satang values and UTC placement time](evidence/team-mt/UAT-S3-05/image%284%29.png)
- [Operator acceptance confirmation](evidence/team-mt/UAT-S3-05/image%285%29.png)
- [Accepted order and saved ready estimate](evidence/team-mt/UAT-S3-05/image%286%29.png)
- [Operator COMPLETED/UNPAID checkpoint](evidence/team-mt/UAT-S3-05/image%287%29.png)
- [Customer's reopened COMPLETED/UNPAID order](evidence/team-mt/UAT-S3-05/image%288%29.png)

Thu Thu Wai reported that the ready estimate persisted after refresh and that O1 passed through PREPARING and READY. The supplied screenshots directly show the PENDING, ACCEPTED and COMPLETED checkpoints.

### UAT-S3-02 evidence

1. [Matching COMPLETED, full UUID and Bangkok placement date return only O1](evidence/team-mt/UAT-S3-02/photo_2026-12-12_18-53-21.jpg)
2. [PENDING status mismatch returns no matches](evidence/team-mt/UAT-S3-02/photo_2026-12-12_18-53-33.jpg)
3. [11 December date mismatch returns no matches](evidence/team-mt/UAT-S3-02/photo_2026-12-12_18-53-41.jpg)
4. [Clear resets the filters and restores owned history](evidence/team-mt/UAT-S3-02/photo_2026-12-12_18-53-47.jpg)

### UAT-S3-03 evidence

1. [Customer B's full UUID search returns no matches](evidence/team-mt/UAT-S3-03/photo_2026-12-12_18-54-16.jpg)
2. [Direct API request returns HTTP 404 and ORDER_NOT_FOUND](evidence/team-mt/UAT-S3-03/photo_2026-12-12_18-54-25.jpg)

## Synthetic order and report inputs

| Field | Recorded value |
| --- | --- |
| O1 full UUID | `555ce68f-2bbc-49fb-8bea-7b9b787bede0` |
| O1 placement timestamp (UTC) and Bangkok date | `2026-12-12T09:54:42.483Z`, 12 December 2026 in Bangkok |
| O1 saved product IDs, line quantities and line totals | Iced Latte (`a1111111-1111-1111-1111-111111111111`), 1 × THB 65.00, line total 6,500 satang. Chicken Sandwich (`a2222222-2222-2222-2222-222222222222`), 1 × THB 85.00, line total 8,500 satang. |
| O1 saved order total | THB 150.00 (15,000 satang) |
| O1 saved status and payment state at checkout | PENDING / UNPAID |
| O1 observed states after fulfillment and after simulated payment | After fulfillment, COMPLETED / UNPAID. Simulated payment verification is pending in UAT-S3-06. |
| Matching and non-matching Bangkok filter dates | 12 December 2026 (match), 11 December 2026 (mismatch). Both From and Through used the same Bangkok date for each query. |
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
