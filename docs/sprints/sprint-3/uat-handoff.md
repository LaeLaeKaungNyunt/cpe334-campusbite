# CampusBite Sprint 3 independent UAT handoff

CPE334 · Duo L · Prepared by Member 3484 for independent testers

| Session field | Value |
| --- | --- |
| Staging candidate SHA | `3694a2f0c6f36337ce7297ae0707eceafd23a524` |
| Supervised UAT environment | Member 3481's Mac at [http://127.0.0.1:4188](http://127.0.0.1:4188) |
| Actual tested commit | |
| Browser used | |
| Actual tester or team | |
| Session date and time (Asia/Bangkok, UTC+07:00) | |
| Acceptance decision | |

The URL is localhost on Member 3481's Mac. It has no public access or Cloud Run revision. Use the [blank results record](uat-results.md) to capture observations, outcomes, evidence and defects for each case. The Lab 6 material informs the handoff format. Its outcomes apply only to the earlier release. [Lab 6 handoff](../../labs/lab-06/uat-handoff.md) · [Team MT's earlier results](../../labs/lab-06/uat-results-mt-testing-campusbite.md) · [F-09 contract](f09-search-reporting.md) · [F-10 contract](f10-product-hardening.md)

## Before the session

- Member 3481 supervises access on the Mac, confirms the local build being served matches the candidate SHA, and confirms `GET /api/ready` returns HTTP 200 with `status: ready` and `db: connected`. Record the actual commit and readiness evidence before testing. If the local build changes, pause and record the new baseline separately.
- Confirm synthetic Customer A, Customer B and Operator access through the agreed private channel. Keep the roles in separate browser profiles or contexts, plus a signed-out context. Use synthetic records and redact sign-in information, session data and unrelated customer details from evidence.
- Confirm at least one active item with enough current stock and a quiet reporting window for the order's Bangkok placement day. A special UTC-midnight fixture is only needed for a separate boundary test.
- Run **UAT-S3-01 → UAT-S3-05 → UAT-S3-02 → UAT-S3-03 → UAT-S3-04 → UAT-S3-06 → UAT-S3-07 → UAT-S3-08**. UAT-S3-05 creates the reusable synthetic order **O1** as Customer A. Record its actual full UUID, saved total, status and Bangkok placement date. The Operator completes fulfillment in UAT-S3-05 so UAT-S3-04 can filter for `COMPLETED` and `UNPAID`. UAT-S3-06 records simulated payment once. Use a fresh synthetic order for any rerun that changes state. Mark dependent checks **BLOCKED** if a required fixture or access is unavailable, and record the reason.

## Independent cases

### UAT-S3-01 Customer authentication and owned history

**Preconditions** Customer A has access. Begin signed out. If available, use an existing approved synthetic order owned by A.

**Actions** Open **My orders**, sign in as Customer A, and return to **My orders**. Check the owned list and open A's existing synthetic order if available. If the list is empty, record the empty state and check the first saved history row after checkout in UAT-S3-05. Sign out and revisit **My orders**.

**Expected** The authenticated Customer sees their own history or a clear empty state. An available owned order opens with its saved items, total and current states. Signed-out visits show a sign-in prompt and reveal no saved orders.

### UAT-S3-02 Customer status, full UUID and Bangkok dates

**Preconditions** O1 from UAT-S3-05 is visible to Customer A. Use O1's recorded Bangkok placement date from the current session.

**Actions** In **My orders**, apply O1's current **Status**, **Full order ID**, and its Bangkok placement date in both **From** and **Through**. Change the status to a different value and apply. Restore the matching status, then apply a one-day filter for a different Bangkok date, such as the preceding day. Select **Clear**.

**Expected** The matching query shows only O1. Either the mismatched status or the different Bangkok date gives a no-matches state. **Clear** restores the owned list.

### UAT-S3-03 Customer B cannot retrieve Customer A's order

**Preconditions** O1's full UUID is known. Customer A can open its detail. Customer B is signed in separately.

**Actions** As B, search **My orders** by O1's full UUID. Open `/api/v1/orders/<O1 UUID>` on the confirmed UAT origin in B's browser context.

**Expected** The list has no match. The detail API returns HTTP 404 `ORDER_NOT_FOUND`, with no private order details.

### UAT-S3-04 Operator combined filters

**Preconditions** The Operator can see O1 in the unfiltered list. O1 is `COMPLETED` and `UNPAID` on its recorded Bangkok placement day.

**Actions** On **Operator Orders**, apply **Status** `COMPLETED`, **Payment status** **Unpaid**, and O1's Bangkok date in both date fields. Verify O1 among the matches. Apply **Paid (simulated)** while keeping the other values, then select **Clear**.

**Expected** The first result includes O1, and returned orders match all three filters. The payment mismatch removes O1. **Clear** restores the unfiltered list. O1's saved state stays unchanged.

### UAT-S3-05 Checkout, acceptance and fulfillment

**Preconditions** Customer A and the Operator have separate contexts. Choose one or two active products with enough current stock and record the selected quantities and displayed prices.

**Actions** Sign in again as A, submit checkout once and confirm O1 appears in **My orders**. Record O1's actual full UUID, saved total, status, payment state and placement date in the results record. Use A's saved detail at `/api/v1/orders/<O1 UUID>` for the saved lines and UTC `createdAt`, then convert it to the Bangkok calendar date. As Operator, choose a valid prep estimate in a five-minute step from 5 to 60 minutes, then select **Accept Order**. Refresh to check the saved estimate and status. Use **Start preparation**, **Mark ready**, and **Complete order** in order. Refresh and reopen O1 as A.

**Expected** O1 starts `PENDING` and `UNPAID`. Acceptance, estimate and fulfillment states persist, with the final state `COMPLETED` and `UNPAID`. A sees the original saved quantities and total.

### UAT-S3-06 Simulated payment and saved sales totals

**Preconditions** O1 is `COMPLETED` and `UNPAID`. Have its saved quantities and line totals on hand. Coordinate a quiet report window so no other orders qualify or change eligibility between readings.

**Actions** As Operator, set **Order placed from** and **Order placed through** to O1's Bangkok placement day and select **View summary**. Record the baseline count, total and affected product rows. Select **Mark paid (simulated)** once on O1, then view the same period again.

**Expected** Payment becomes `PAID_SIMULATED`. The report count increases by one. Sales increase by the sum of O1's saved line totals and each affected product row gains the saved units and amount. Divide saved satang values by 100 when comparing them with THB. The summary shows the selected Bangkok period and identifies completed and simulated-paid orders. Use the differences from the baseline even when it already contains sales.

### UAT-S3-07 Invalid input and unauthorized reads

**Preconditions** Customer A, Operator and signed-out contexts are available. Record O1's current states for comparison.

**Actions** Open the following relative GET paths in the appropriate context on the confirmed UAT origin. In the Operator UI, also try **View summary** with **Through** earlier than **From**. Reopen O1 afterward.

| Context | GET path | Expected HTTP status and code |
| --- | --- | --- |
| Customer A | `/api/v1/orders?from=2026-02-29` | 400 `INVALID_ORDER_FILTER` |
| Operator | `/api/v1/operator/reports/sales?from=2025-01-01&through=2026-01-02` | 400 `INVALID_REPORT_PERIOD` |
| Signed out | `/api/v1/operator/orders` | 401 `UNAUTHORIZED` |
| Customer A | `/api/v1/operator/reports/sales?from=2026-11-26&through=2026-11-26` | 403 `FORBIDDEN` |

**Expected** The UI gives clear validation feedback and presents no totals for the invalid period. API errors use a safe code and message and reveal no order data, sales data or internal errors. O1's saved states stay unchanged.

### UAT-S3-08 Persistence after re-login and refresh

**Preconditions** O1 is `COMPLETED` and `PAID_SIMULATED` from cases 05–06. Have its UUID, saved quantities and total on hand.

**Actions** Sign out of Customer A and Operator. Sign in again in fresh contexts. Open **My orders** as A and locate O1 in **Operator Orders** as Operator. Refresh both views and compare the recorded values.

**Expected** Both roles retrieve the same O1 with its saved quantities, total, `COMPLETED` status and `PAID_SIMULATED` payment state after re-login and refresh.

## Evidence and disposition

For each case, record the actual result, **PASS**, **FAIL** or **BLOCKED**, evidence ID and defect ID in the [results record](uat-results.md). For API checks, capture the HTTP status from the browser's Network panel and the relevant response code, with request headers omitted. For a failure, include reproducible steps, expected versus actual behavior, impact and the tested commit. For a blocker, name the missing prerequisite. Preserve synthetic records for the agreed cleanup or retest. The independent testers enter the acceptance decision after execution.
