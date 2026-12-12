# CampusBite Sprint 3 independent UAT handoff

CPE334 · Duo L · Prepared by Member 3484 for independent testers

| Session field | Value |
| --- | --- |
| Independent testers | Team MT, using their own laptops |
| Final public application | [https://campusbite-kpxq63g5va-as.a.run.app/](https://campusbite-kpxq63g5va-as.a.run.app/) |
| Final main commit | `24e901ee4181e3433998184a0ecbab0137ce6750` |
| Cloud Run revision | `campusbite-00011-mgd` |
| Deployment workflow | [GitHub Actions run 48954454445](https://github.com/LaeLaeKaungNyunt/cpe334-campusbite/actions/runs/48954454445) |

The developer's critical live smoke checks passed for this release. Team MT's independent deployed UAT results and acceptance are pending. Use the [results record](uat-results.md) to record the actual tested release, expectations, observations and evidence. [F-09 contract](f09-search-reporting.md) · [F-10 contract](f10-product-hardening.md)

## Before the session

- On a Team MT laptop, open the public application above. Confirm the release commit and serving revision with the deployment workflow and the product team, and record the actual tested identifiers and supporting evidence. In a signed-out context, check [`/api/ready`](https://campusbite-kpxq63g5va-as.a.run.app/api/ready) for HTTP 200 with `status: ready` and `db: connected`. If the release changes or its identity cannot be confirmed, pause and record the blocker or the separately confirmed release before resuming.
- Confirm approved synthetic Customer A, Customer B and Operator access through the agreed private channel. Use separate browser profiles or isolated contexts for A, B and the Operator, plus a fourth context that stays signed out. Use the same public origin for UI and API checks. Redact credentials, cookies, authorization headers and unrelated customer details from all evidence.
- Choose an active item with enough current stock. Existing synthetic orders and sales may be present in production. Use a new order for this run, record actual values, and coordinate with the product team so no other order changes report eligibility during the before-and-after readings for its Bangkok placement day. Leave existing orders in place.
- Run **UAT-S3-01 → UAT-S3-05 → UAT-S3-02 → UAT-S3-03 → UAT-S3-04 → UAT-S3-06 → UAT-S3-07 → UAT-S3-08**. UAT-S3-05 creates the reusable synthetic order **O1** as Customer A. Record its actual full UUID, saved total, status and Bangkok placement date. The Operator completes fulfillment in UAT-S3-05 so UAT-S3-04 can filter for `COMPLETED` and `UNPAID`. UAT-S3-06 records simulated payment once. Use a fresh synthetic order for any rerun that changes state. Mark dependent checks **BLOCKED** if a required fixture or access is unavailable, and record the reason.

## Independent cases

### UAT-S3-01 Customer authentication and owned history

**Preconditions** Customer A has approved synthetic access to the public deployment. Begin signed out in A's own context. If available, use an existing approved synthetic order owned by A.

**Actions** Open **My orders**, sign in as Customer A, and return to **My orders**. Check the owned list and open A's existing synthetic order if available. If the list is empty, record the empty state and verify O1 in history after checkout in UAT-S3-05. Sign out and revisit **My orders**.

**Expected** The authenticated Customer sees their own history or a clear empty state. An available owned order opens with its saved items, total and current states. Signed-out visits show a sign-in prompt and reveal no saved orders.

### UAT-S3-05 Checkout, acceptance and fulfillment

**Preconditions** Customer A and the Operator use separate contexts on the public deployment. Choose one or two active products with enough current stock and record the selected quantities and displayed prices.

**Actions** Sign in again as A, submit checkout once and confirm O1 appears in **My orders**. Record O1's actual full UUID, saved total, status, payment state and placement date. Use A's signed-in context on the public origin to open `/api/v1/orders/<O1 UUID>` for the saved lines and UTC `createdAt`, then convert it to the Bangkok calendar date. As Operator, choose a valid prep estimate in a five-minute step from 5 to 60 minutes, then select **Accept Order**. Refresh to check the saved estimate and status. Use **Start preparation**, **Mark ready**, and **Complete order** in order. Refresh and reopen O1 as A.

**Expected** O1 starts `PENDING` and `UNPAID`. Acceptance, estimate and fulfillment states persist, with the final state `COMPLETED` and `UNPAID`. A sees the original saved quantities and total.

### UAT-S3-02 Customer status, full UUID and Bangkok dates

**Preconditions** O1 from UAT-S3-05 is visible in Customer A's public deployment context. Use its recorded Bangkok placement date from this run.

**Actions** In **My orders**, apply O1's current **Status**, **Full order ID**, and its Bangkok placement date in both **From** and **Through**. Change the status to a different value and apply. Restore the matching status, then apply a one-day filter for a different Bangkok date, such as the preceding day. Select **Clear**.

**Expected** The matching query shows only O1. Either the mismatched status or the different Bangkok date gives a no-matches state. **Clear** restores the owned list.

### UAT-S3-03 Customer B cannot retrieve Customer A's order

**Preconditions** O1's full UUID is known. Customer A can open its detail on the public deployment. Customer B is signed in there in a separate context.

**Actions** As B, search **My orders** by O1's full UUID. Append `/api/v1/orders/<O1 UUID>` to the public origin and open that URL in B's browser context.

**Expected** The list has no match. The detail API returns HTTP 404 `ORDER_NOT_FOUND`, with no private order details.

### UAT-S3-04 Operator combined filters

**Preconditions** The Operator is signed in separately on the public deployment and can see O1 in the unfiltered list. O1 is `COMPLETED` and `UNPAID` on its recorded Bangkok placement day.

**Actions** On **Operator Orders**, apply **Status** `COMPLETED`, **Payment status** **Unpaid**, and O1's Bangkok date in both date fields. Verify O1 among the matches. Apply **Paid (simulated)** while keeping the other values, then select **Clear**.

**Expected** The first result includes O1, and returned orders match all three filters. The payment mismatch removes O1. **Clear** restores the unfiltered list. O1's saved state stays unchanged.

### UAT-S3-06 Simulated payment and saved sales totals

**Preconditions** On the public deployment, O1 is `COMPLETED` and `UNPAID`. Have its saved product IDs, quantities and line totals on hand. The report may already include qualifying orders. Coordinate the two readings so only O1 changes eligibility during the comparison.

**Actions** As Operator, set **Order placed from** and **Order placed through** to O1's Bangkok placement day and select **View summary**. Capture the actual baseline count, total and units and sales for each affected product. Use zero for an affected product only if it is absent from the baseline. Select **Mark paid (simulated)** once on O1, then capture the same values for the same period. Record the final minus baseline differences. If concurrent activity prevents attributing the differences to O1, record the observations and mark the comparison **BLOCKED**. Repeat with a fresh synthetic order in a coordinated window.

**Expected** Payment becomes `PAID_SIMULATED`. The report count increases by one. Sales increase by the sum of O1's saved line totals and each affected product row gains the saved units and amount. Divide saved satang values by 100 when comparing them with THB. The summary shows the selected Bangkok period and identifies completed and simulated-paid orders. Use the differences from the baseline even when it already contains sales.

### UAT-S3-07 Invalid input and unauthorized reads

**Preconditions** Customer A, Operator and signed-out contexts are available on the public deployment. Record O1's current states for comparison.

**Actions** Append each GET path below to the public origin and open it in the indicated context. In the Operator UI, also try **View summary** with **Through** earlier than **From**. Reopen O1 afterward.

| Context | GET path | Expected HTTP status and code |
| --- | --- | --- |
| Customer A | `/api/v1/orders?from=2026-02-29` | 400 `INVALID_ORDER_FILTER` |
| Operator | `/api/v1/operator/reports/sales?from=2025-01-01&through=2026-01-02` | 400 `INVALID_REPORT_PERIOD` |
| Signed out | `/api/v1/operator/orders` | 401 `UNAUTHORIZED` |
| Customer A | `/api/v1/operator/reports/sales?from=2026-11-26&through=2026-11-26` | 403 `FORBIDDEN` |

**Expected** The UI gives clear validation feedback and presents no totals for the invalid period. API errors use a safe code and message and reveal no order data, sales data or internal errors. O1's saved states stay unchanged.

### UAT-S3-08 Persistence after re-login and refresh

**Preconditions** O1 is `COMPLETED` and `PAID_SIMULATED` on the public deployment from cases 05–06. Have its UUID, saved quantities and total on hand.

**Actions** Sign out of Customer A and Operator. Sign in again in fresh contexts. Open **My orders** as A and locate O1 in **Operator Orders** as Operator. Refresh both views and compare the recorded values.

**Expected** Both roles retrieve the same O1 with its saved quantities, total, `COMPLETED` status and `PAID_SIMULATED` payment state after re-login and refresh.

## Evidence and disposition

For each case, record the actual tester, date and time in ICT (UTC+07:00), expected and actual outcomes, tested commit and revision, and **PASS**, **FAIL** or **BLOCKED** in the [results record](uat-results.md). Add screenshot IDs or links and any defect ID. For API checks, capture the HTTP status in the browser's Network panel and the relevant response code, with request headers omitted. For a failure, include reproducible steps and impact. For a blocker, name the missing prerequisite or the activity that prevented verification. Preserve synthetic records for the agreed cleanup or retest. Team MT records the independent acceptance decision and its scope after execution.

## Preliminary local evidence

The earlier handoff targeted staging commit `3694a2f0c6f36337ce7297ae0707eceafd23a524` at localhost on Member 3481's Mac. Keep any observations from that session in the preliminary local evidence section of the results record. Lab 6 outcomes apply to the earlier baseline. [Lab 6 Team MT results](../../labs/lab-06/uat-results-mt-testing-campusbite.md)
