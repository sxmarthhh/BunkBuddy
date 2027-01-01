# BunkBuddy 2.1 load test

**1,000 synthetic profiles · 50 concurrent users · 31 December 2026**

The local test passed. With either portal populated by 1,000 profiles, 50 concurrent PostgreSQL sessions completed all scripted operations. A separate browser test exercised the production React bundle through 50 isolated Chromium sessions. No traffic, accounts or test messages were sent to the live project.

## What changed for the first screen?

| Portal | 2.0 mean JSON | 2.1 mean JSON | Reduction | 2.0 p95 | 2.1 p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hostel | 214,345 B | 5,098 B | 97.6% | 848 ms | 203 ms |
| Apartment | 468,092 B | 10,771 B | 97.7% | 1,004 ms | 191 ms |

The earlier client received 999 other profiles, including one accepted contact with ten messages. Version 2.1 retrieved the account and contact summary, then the first 20 of 998 matches. The timing includes both sequential calls for 2.1. The 95th percentile (p95) is the time by which 95% of measured operations finished. Each opening measurement covers three waves of 50 simultaneous users, taken in the same local cluster before and after the upgrade.

The table measures serialized JSON before compression. HTTP headers, images, external routing, rendering and sign-in are excluded. The fixture uses repeated values and no photos in the timed SQL tests. The raw percentage should not be used to predict a monthly bandwidth bill. See the [per-workload measurements](load-results.json) for the mean byte count, a local gzip estimate, p50, p95, maximum and summed batch durations in milliseconds.

## Sensitivity to CPU availability

The second pass restricted the load generator and the database together to one logical CPU. It does not replicate a hosted Supabase instance.

| Portal | 2.0 first screen p95 | 2.1 first screen p95 | 2.1 mixed p95 | 2.1 errors |
| --- | ---: | ---: | ---: | ---: |
| Hostel | 3,498 ms | 1,071 ms | 415 ms | 0 |
| Apartment | 6,188 ms | 1,202 ms | 528 ms | 0 |

## Database workload

The test started two fresh PostgreSQL 17.9 clusters per CPU setting, one for each portal. Each cluster contained 1,000 fictional accounts, 500 accepted pairs and 5,000 messages. Each of 50 clients had a distinct authenticated identity and a separate database connection. The client launched each batch together, awaited its completion and checked the results before the next batch.

| 2.1 operation | Operations per portal and CPU setting |
| --- | ---: |
| Account and first match page | 150 |
| Second page | 150 |
| Filtered page | 150 |
| Open thread | 50 |
| Send, refresh previews and fetch new messages | 450 |
| Bookmark and request | 100 |
| Mixed reads, saved lists, chat sends, thread reads and paging | 500 |
| **Total** | **1,550** |

All 6,200 operations succeeded across four runs. This excludes the 600 earlier-version baseline reads. The tests checked result sizes, ranking against the JavaScript score, private field exclusion, chat sender and recipient, and saved and pending relationships. These were short synchronized bursts. Rates sustained throughout a day, many thousands of contacts per inbox, a surge of new Google signups and simultaneous large uploads were outside the test.

## Browser workload

A separate run used 1,000 Apartment profiles and 50 isolated browser contexts, split evenly between 390 px and 1,360 px viewports. All 50 passed each stage. Each duration is the elapsed time for the whole batch, including browser automation.

| Stage | Batch duration |
| --- | ---: |
| Enter and display first 20 matches | 2.83 s |
| Next page and previous page | 1.89 s |
| Bookmark and verify Saved | 1.38 s |
| Open chat, send and display own message | 1.32 s |
| Reload and verify partner’s message | 3.02 s |

Two of those accounts then tested uploading and viewing private photos, search, comparison across pages and creation of a second portal profile. The adapter calls the real SQL functions under the authenticated role. It uses synthetic login tokens, a local HTTP adapter, in-memory image bytes and simulated Storage metadata. WebSockets are stubbed. The message verification after reload does not measure live Realtime delivery. Separate database tests exercise row access policies, suspension, blocking, account removal and rate limiting.

## Reproduce locally

Use Node 24, a non-root user, PostgreSQL 17 binaries and enough memory for 50 browser contexts. The harness creates and removes isolated clusters on loopback. It never accepts a remote connection string. Do not paste the test fixtures into a hosted SQL editor.

```sh
npm ci
npm ci --prefix tests/load
# Set PG_BIN to the directory containing initdb, postgres and pg_ctl if absent from PATH.
npm test
node tests/load/run.mjs
# Optional on Linux, selecting one available CPU
taskset -c 0 node tests/load/run.mjs
# Requires Python Playwright and Chromium. Set CHROME to a custom Chromium path if needed.
node tests/load/browser.mjs
```

The local run used Node 24.24, 64 MB shared buffers, 2 MB work memory, JIT disabled and nine logical CPUs available before the one-CPU restriction. Results can vary with hardware and scheduling. The test-only web bundle goes into dist/test-app. Run `npm run build` to restore a clean production output before deploying manually.

## Operating within the free plans

Check Supabase database usage, Storage, egress, Realtime and error logs during an initial rollout. Test on actual mobile networks with a few consenting users. Track slow searches, failed uploads, message delivery and the number of contacts per account. A short test cannot determine how many people can safely use a site all month. Pause expansion if usage or latency climbs. The upgrade adds no paid dependency or automatic upgrade.
