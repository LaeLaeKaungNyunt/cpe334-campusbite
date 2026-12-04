# F-09 performance benchmark

**S3-F09-T08 / SYS-04 / NFR-05 · 4 December 2026 · PASS**

The seeded demonstration target is at least 95% of successful key API requests within 2 seconds, excluding initial cold start, with up to 1,000 orders. All seven operations met the target on a 1,000-order dataset. All 700 measured requests succeeded and finished within 2 seconds. [SRS NFR-05](../../srs.md#6-important-non-functional-requirements-nfr) · [F-09 STS](./f09-search-reporting.md#5-software-test-specification)

## Measured HTTP results

| Operation | Orders in response or report | Success | Failed | p95 (ms) | Successful within 2 s | Elapsed for 100 requests (s) | NFR-05 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Customer unfiltered | 80 | 100 | 0 | 25.17 | 100% | 1.737 | PASS |
| Customer filtered | 16 | 100 | 0 | 18.70 | 100% | 1.494 | PASS |
| Operator unfiltered | 1,000 | 100 | 0 | 125.41 | 100% | 10.866 | PASS |
| Operator filtered | 164 | 100 | 0 | 36.56 | 100% | 3.067 | PASS |
| Operator exact ID | 1 | 100 | 0 | 20.21 | 100% | 1.466 | PASS |
| Sales report, 7 days | 34 | 100 | 0 | 21.45 | 100% | 1.537 | PASS |
| Sales report, 90 days | 510 | 100 | 0 | 19.73 | 100% | 1.447 | PASS |

- Customer requests used `GET /api/v1/orders` with a Customer session. The filtered request supplied `status=COMPLETED&from=2026-11-01&through=2026-11-29`.
- Operator requests used `GET /api/v1/operator/orders` with an Operator session. The combined query supplied `status=COMPLETED&paymentStatus=PAID_SIMULATED&from=2026-11-01&through=2026-11-29`. The exact-ID query supplied `orderId=c0000000-0000-4000-8000-000000000001`.
- Both reports used `GET /api/v1/operator/reports/sales` with an Operator session. The short window was 23–29 November and the full window was 1 September–29 November 2026, inclusive in Asia/Bangkok. Each returned 16 products. Saved sales totaled 1,130,500 satang for 7 days and 15,787,500 satang for 90 days.

## Environment and fixtures

The run used commit `651d93121c7a9c60168b978890fbd0bcb11f7982` on `feat/s3-f09-complete-3484` with a dirty worktree containing the existing F-09 frontend changes and the new benchmark runner. The compiled production app and HTTP client ran on the same Windows 11 Home machine (build 26300, Intel Core i5-8265U, 8 logical CPUs, 8 GiB RAM, Node.js 24.19.0). PostgreSQL 18.6 ran in a dedicated, freshly migrated cluster on loopback port `55434`. The runner stopped and deleted that cluster after measurement.

Seed `33409` created 1,000 orders, 2,463 saved order lines, 16 menu products, 40 Customers and one Operator. The measured Customer owned 80 orders. Other Customers owned 13–35 each. Orders spanned 90 Bangkok placement dates with 355 in September, 343 in October and 302 in November 2026. Orders held 1–4 distinct products with 1–3 units per line and saved prices that varied around current menu prices.

| Lifecycle status | Unpaid | Simulated-paid |
| --- | ---: | ---: |
| Pending | 100 | 0 |
| Accepted | 48 | 20 |
| Preparing | 49 | 22 |
| Ready | 23 | 14 |
| Completed | 119 | 510 |
| Cancelled | 95 | 0 |

## Reproduce the run

From the repository root in PowerShell, use a local PostgreSQL installation with `initdb`, `pg_ctl`, and `createdb` on PATH and an unused loopback port `55434`.

```powershell
npm.cmd run build
node backend/scripts/benchmark-f09.mjs
```

The runner creates its own PostgreSQL cluster under the ignored `.cache` directory, applies the existing migrations, seeds fixtures, runs `ANALYZE`, and creates two synthetic sessions. It warms up all seven scenarios with 10 sequential requests each. All 70 warm-up requests succeeded and were excluded from the measurements. An initial Windows launcher attempt stalled before any HTTP requests and was replaced by a fresh run after the startup fix.

Each operation then receives 100 sequential requests over loopback. A monotonic timer runs from before the HTTP request until the full response body is read. An HTTP 200 response must also match the seeded results to count as successful. The p95 uses nearest rank over successful requests, and the percentage uses successful requests as the denominator. The elapsed column is wall time for each 100-request sequence. This run measures the local seeded API under sequential traffic.

After benchmarking, `npm.cmd test` passed 210 of 210 tests against the existing isolated regression database on port `5434`, and `npm.cmd run build` passed for both workspaces.

## Final integrated run on PostgreSQL 16.16

**S3-F09-T08 / SYS-04 / NFR-05 · 4 December 2026 · PASS**

Member 3484 repeated the benchmark on clean `sprint-3-staging` at `bc8526cd5dac837471d9ffc47a70acb9b86ad917` after PRs #66 and #67 merged. The Windows 11 Home build 26300 host used an Intel Core i5-8265U, 8 logical CPUs, 8 GiB RAM and Node.js 24.19.0. The production build used a freshly migrated, disposable PostgreSQL 16.16 cluster on loopback port `55434`, matching the production major version. The runner removed the cluster after the run.

Seed `33409` reproduced the same 1,000 orders, 2,463 saved lines, 16 products, 40 Customers, one Operator and 90 Bangkok placement dates. The seven scenario inputs above were unchanged. Each operation had 100 sequential authenticated HTTP measurements through the full response body. The runner excluded all 70 successful warm-up requests and used nearest-rank p95 over successful requests.

| Operation | Orders in response or report | Success | Failed | p95 (ms) | Successful within 2 s | Elapsed for 100 requests (s) | NFR-05 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Customer unfiltered | 80 | 100 | 0 | 34.67 | 100% | 2.056 | PASS |
| Customer filtered | 16 | 100 | 0 | 19.29 | 100% | 1.501 | PASS |
| Operator unfiltered | 1,000 | 100 | 0 | 144.60 | 100% | 12.434 | PASS |
| Operator filtered | 164 | 100 | 0 | 37.78 | 100% | 2.957 | PASS |
| Operator exact ID | 1 | 100 | 0 | 17.95 | 100% | 1.384 | PASS |
| Sales report, 7 days | 34 | 100 | 0 | 23.78 | 100% | 1.405 | PASS |
| Sales report, 90 days | 510 | 100 | 0 | 23.87 | 100% | 1.607 | PASS |

**700/700 measured requests succeeded, and every operation met the requirement that at least 95% of successful requests finish within two seconds after warm-up.** The report totals remained 1,130,500 and 15,787,500 satang for the two windows, respectively. [SRS NFR-05](../../srs.md#6-important-non-functional-requirements-nfr)

The saved benchmark JSON records 23.87 ms p95 and 1.607 seconds elapsed for the 90-day report. Those values correct a transcription discrepancy in the earlier local summary.

To reproduce the final run, use the commands above on the integrated SHA with the portable PostgreSQL 16.16 `pgsql/bin` directory first on the process PATH. Verify the selected binary with `postgres --version` before running the benchmark. [PostgreSQL 16.16 Windows archive checksum](https://get.enterprisedb.com/postgresql/postgresql-16.16-2-windows-x64-binaries.zip.sha256)
