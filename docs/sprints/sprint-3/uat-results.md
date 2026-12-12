# CampusBite Sprint 3 independent UAT results record

Team MT's overall independent UAT decision is **ACCEPTED WITH LIMITATIONS**. All eight cases passed within the executed scope, and Team MT observed no defects within that scope. The [independent decision](#independent-decision) records the limitations for Cases 04 and 08. The [Sprint 3 UAT handoff](uat-handoff.md) describes the full test sequence. The developer's successful critical live smoke checks are separate release evidence.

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
| UAT-S3-04 | The Operator combines status, payment status and Bangkok placement dates. Matching filters include O1, a payment mismatch removes it, and Clear restores the unfiltered list without changing O1's saved data. | Moe Htet Aung (3482), Team MT | 12 December 2026 ICT, exact times not recorded | Product-team target above | O1 began COMPLETED/UNPAID. COMPLETED alone and 12 December alone each returned two orders. Adding O1's full UUID to COMPLETED, Unpaid and the matching date returned O1 at THB 150.00. Clear restored seven orders. The post-payment retest returned O1 for Paid (simulated) and zero orders for Unpaid, with line items, quantities and total unchanged. Team MT independently confirmed PASS with the documented limitation that the original sequence with the UUID field empty was incomplete before payment. | PASS | [Five original screenshots and two retest screenshots](#uat-s3-04-evidence) | None observed |
| UAT-S3-06 | Mark COMPLETED/UNPAID O1 paid once. For 12 December 2026 in Asia/Bangkok, the report gains one qualifying order and THB 150.00, including one Iced Latte at THB 65.00 and one Chicken Sandwich at THB 85.00. | Moe Htet Aung (3482), Team MT | 12 December 2026 ICT, exact times not recorded | Product-team target above | The baseline was zero qualifying orders and THB 0.00. Mark paid (simulated) changed O1 to COMPLETED/PAID_SIMULATED. The report showed one qualifying order and THB 150.00. Both products gained one unit and the expected revenue. All six reconciliation metrics matched. The tester reported consistent payment and saved details after refresh. Team MT verified the UI and did not independently check backend API responses. | PASS | [Five screenshots](#uat-s3-06-evidence) | None observed |
| UAT-S3-07 | Invalid input gives safe 400 responses and UI feedback. Signed-out and wrong-role requests return 401 and 403. O1's saved state stays the same. | Moe Htet Aung (Member 3482, student ID 67070503482), Team MT | 12 December 2026 ICT, exact times not provided | Product-team target above | All six checks passed. The invalid order date returned HTTP 400 `INVALID_ORDER_FILTER`, the overlong sales period returned HTTP 400 `INVALID_REPORT_PERIOD`, the signed-out Operator orders request returned HTTP 401 `UNAUTHORIZED`, and the Customer sales request returned HTTP 403 `FORBIDDEN`. The Operator UI rejected the reversed date range and displayed no report totals. The saved O1 view still showed COMPLETED/PAID_SIMULATED, its original quantities and THB 150.00. | PASS | [Six screenshots](#uat-s3-07-evidence) | None reported |
| UAT-S3-08 | Fresh Customer A and Operator sessions retrieve the same saved O1, quantities, total and COMPLETED/PAID_SIMULATED states after refresh. | Moe Htet Aung (Member 3482, student ID 67070503482), Team MT | 12 December 2026 ICT, exact times not provided | Product-team target above | Team MT reported PASS for view consistency. The Customer detail and Operator full-UUID result showed the same O1 as COMPLETED/PAID_SIMULATED, with one Iced Latte at THB 65.00, one Chicken Sandwich at THB 85.00 and THB 150.00 total. The 12 December Bangkok sales summary agreed with those amounts and counted one qualifying order. The supplied screenshots capture the views. Separate evidence of signing out, signing in again and refreshing was not supplied. | PASS | [Three screenshots](#uat-s3-08-evidence) | None reported |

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

### UAT-S3-04 evidence

- [S3-04-E01 · O1 before payment, COMPLETED/UNPAID](evidence/team-mt/UAT-S3-04/photo_2026-12-12_19-08-10.jpg)
- [S3-04-E02 · COMPLETED alone returns two orders](evidence/team-mt/UAT-S3-04/photo_2026-12-12_19-08-05.jpg)
- [S3-04-E03 · 12 December Bangkok placement date alone returns two orders](evidence/team-mt/UAT-S3-04/photo_2026-12-12_19-07-59.jpg)
- [S3-04-E04 · Full UUID, COMPLETED, Unpaid and matching date return O1](evidence/team-mt/UAT-S3-04/photo_2026-12-12_19-07-19.jpg)
- [S3-04-E05 · Clear restores the seven-order list](evidence/team-mt/UAT-S3-04/photo_2026-12-12_19-07-50.jpg)

**Post-payment retest after UAT-S3-06**

- [S3-04-R01 · COMPLETED, Paid (simulated) and matching date return O1 with the UUID field empty](evidence/team-mt/UAT-S3-04/photo_2026-12-12_19-07-41.jpg)
- [S3-04-R02 · Changing only payment to Unpaid returns zero orders](evidence/team-mt/UAT-S3-04/photo_2026-12-12_19-07-31.jpg)

Team MT independently accepted Case 04 as PASS after the paid-fixture retest. The original combined-filter sequence with the UUID field empty was incomplete while O1 was unpaid. The case-level acceptance retains that coverage limitation. No software defect was observed.

### UAT-S3-06 evidence

- [S3-06-E01 · Bangkok-period baseline, zero qualifying orders and THB 0.00](evidence/team-mt/UAT-S3-06/photo_2026-12-12_19-09-38.jpg)
- [S3-06-E02 · Before payment, O1 is COMPLETED/UNPAID](evidence/team-mt/UAT-S3-06/photo_2026-12-12_19-09-45.jpg)
- [S3-06-E03 · After payment, O1 is COMPLETED/PAID_SIMULATED](evidence/team-mt/UAT-S3-06/photo_2026-12-12_19-09-53.jpg)
- [S3-06-E04 · One qualifying order, THB 150.00 and both product rows](evidence/team-mt/UAT-S3-06/photo_2026-12-12_19-09-59.jpg)
- [S3-06-E05 · Paid (simulated) filter shows O1 with its original lines and total](evidence/team-mt/UAT-S3-06/photo_2026-12-12_19-10-06.jpg)

### UAT-S3-07 evidence

- [S3-07-E01 · Invalid order date 2026-02-29 returns HTTP 400 INVALID_ORDER_FILTER](evidence/team-mt/UAT-S3-07/photo_2026-12-12_21-14-04.jpg) (sanitized copy supplied by Team MT with the visible session-cookie header obscured)
- [S3-07-E02 · Overlong sales period returns HTTP 400 INVALID_REPORT_PERIOD](evidence/team-mt/UAT-S3-07/photo_2026-12-12_21-14-11.jpg)
- [S3-07-E03 · Signed-out Operator orders request returns HTTP 401 UNAUTHORIZED](evidence/team-mt/UAT-S3-07/photo_2026-12-12_21-14-19.jpg)
- [S3-07-E04 · Customer sales request returns HTTP 403 FORBIDDEN](evidence/team-mt/UAT-S3-07/photo_2026-12-12_21-14-25.jpg)
- [S3-07-E05 · Operator UI rejects reversed report dates](evidence/team-mt/UAT-S3-07/photo_2026-12-12_21-14-32.jpg)
- [S3-07-E06 · O1 still shows COMPLETED/PAID_SIMULATED, both saved lines and THB 150.00](evidence/team-mt/UAT-S3-07/photo_2026-12-12_21-14-38.jpg)

### UAT-S3-08 evidence

- [S3-08-E01 · Customer detail shows O1, COMPLETED/PAID_SIMULATED and THB 150.00](evidence/team-mt/UAT-S3-08/photo_2026-12-12_21-15-04.jpg)
- [S3-08-E02 · Operator full-UUID result shows the same O1, states, quantities and total](evidence/team-mt/UAT-S3-08/photo_2026-12-12_21-14-59.jpg)
- [S3-08-E03 · 12 December Bangkok sales summary shows one qualifying order and THB 150.00](evidence/team-mt/UAT-S3-08/photo_2026-12-12_21-14-53.jpg)

The screenshots establish agreement across the Customer, Operator and sales views. Fresh-session and reload steps were not captured separately, and no Case 08 API evidence was supplied.

## Synthetic order and report inputs

| Field | Recorded value |
| --- | --- |
| O1 full UUID | `555ce68f-2bbc-49fb-8bea-7b9b787bede0` |
| O1 placement timestamp (UTC) and Bangkok date | `2026-12-12T09:54:42.483Z`, 12 December 2026 in Bangkok |
| O1 saved product IDs, line quantities and line totals | Iced Latte (`a1111111-1111-1111-1111-111111111111`), 1 × THB 65.00, line total 6,500 satang. Chicken Sandwich (`a2222222-2222-2222-2222-222222222222`), 1 × THB 85.00, line total 8,500 satang. |
| O1 saved order total | THB 150.00 (15,000 satang) |
| O1 saved status and payment state at checkout | PENDING / UNPAID |
| O1 observed states after fulfillment and after simulated payment | After fulfillment, COMPLETED / UNPAID. After simulated payment in UAT-S3-06, COMPLETED / PAID_SIMULATED. |
| Matching and non-matching Bangkok filter dates | 12 December 2026 (match), 11 December 2026 (mismatch). Both From and Through used the same Bangkok date for each query. |
| Sales period and time zone | 2026-12-12 through 2026-12-12, Asia/Bangkok |
| Baseline report count, total and affected product rows | 0 qualifying orders, THB 0.00, no product rows. |
| Post-payment report count, total and affected product rows | 1 qualifying order, THB 150.00. Iced Latte, 1 unit and THB 65.00. Chicken Sandwich, 1 unit and THB 85.00. |
| Actual final minus baseline deltas for order count, total, and units and sales per affected product | +1 qualifying order and +THB 150.00. Iced Latte, +1 unit and +THB 65.00. Chicken Sandwich, +1 unit and +THB 85.00. |
| Expected deltas from O1's saved quantities and line totals | +1 qualifying order and +THB 150.00. Iced Latte, +1 unit and +THB 65.00. Chicken Sandwich, +1 unit and +THB 85.00. All six metrics matched. |
| Evidence IDs and any concurrent activity affecting the comparison | S3-06-E01–E05. No concurrent activity affecting the comparison was reported. |
| Agreed fixture retention or cleanup | |

Record actual production report values even when the baseline already contains orders or sales. Compare the same Bangkok placement period before and after payment. If concurrent activity prevents attribution to O1, record the blocker as described in the guide.

## Defects and retests

| Defect ID / case | Reproduction steps | Expected outcome | Actual outcome and impact | Screenshot or API evidence ID/link | Tested commit / revision | Retest tester, time (ICT), commit / revision and outcome |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

## Independent decision

| Field | Recorded value |
| --- | --- |
| Acceptance decision | **ACCEPTED WITH LIMITATIONS** |
| Accepted scope and product-team-reported release | All eight cases passed within the executed scope on the [public CampusBite application](https://campusbite-kpxq63g5va-as.a.run.app/). The product team reported main commit `24e901ee4181e3433998184a0ecbab0137ce6750` and Cloud Run revision `campusbite-00011-mgd`. Independent verification of the serving revision remains unconfirmed. |
| Decision by | Moe Htet Aung (67070503482), on behalf of Team MT |
| Decision date and time (ICT) | Unspecified |
| Case 04 coverage limitation | Team MT accepted the executed checks and post-payment retest. The original pre-payment combined-filter sequence with the full UUID field empty was incomplete while O1 was unpaid. See [Case 04 evidence and retest](#uat-s3-04-evidence). |
| Case 08 coverage limitation | Team MT verified that Customer Order Details, Operator Order Management and Sales Summary agreed. Team MT did not independently confirm the sign-out, sign-in again and refresh steps. See [Case 08 evidence](#uat-s3-08-evidence). |
| Defects | None observed within the executed testing scope. |
| Decision source | Overall independent acceptance message supplied by Team MT to Duo L. |

## Preliminary local evidence

The previous handoff identified staging candidate `3694a2f0c6f36337ce7297ae0707eceafd23a524` on Member 3481's Mac at `http://127.0.0.1:4188`. The prior results template contains no recorded observations. Keep any supplied local observations here with their tester, date/time, tested commit and evidence. Deployed case outcomes and acceptance belong in the sections above.

| Local case | Tester and date/time (ICT) | Actual tested commit | Observation | Evidence ID/link |
| --- | --- | --- | --- | --- |
| | | | | |
