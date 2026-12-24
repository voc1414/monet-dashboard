# Salon Board: morning outage and coverage check (draft; not scheduled)

- Existing primary: Mac mini launchd fetch 07:30 JST. Do not start/modify that process from this checker.
- Proposed read-only observation: after 08:30 JST, compare the previous JST calendar day in daily_new against the roster of stores expected to emit data for that particular day. Exclude unopened stores and approved exceptions. Configure known label aliases (e.g. a longer Salon Board listing name) and approved closures independently. Do not infer coverage policy the same day from the observed rows.
- Distinguish data missing in all expected stores, no rows from a subset, source read unavailable, and same-store/date duplicates. Missing rows do not equal zero visitors or a confirmed outage. The observed daily_new sample includes only records with nonzero total visitors; an explicit zero, if later emitted, is still present.
- Compare the result with a current-run heartbeat. An aggregate success event is not proof that every store was read. To distinguish zero-activity/closed days from misses, add one independent per-store extract receipt (source, target day, stores expected/queried/saved/zero, with no client-level data). The previous national/global sheet can continue serving last-known good numbers; mark affected dates as unverified instead of overwriting them.
- Recovery gates: auth failure -> authorized operator reauthenticates in official UI; transient error from verified heartbeat -> one retry, only after confirming extractor is idle and write path is idempotent. Retry requires separate production wiring and scope approval; this implementation just indicates eligibility. Never retry on unexplained absence or source read error. Verify target date coverage and post-run receipt before declaring recovery.
- Deployment proposal: schedule a 7-morning read-only pilot with official expected-store calendar and source query capability. Alert on an observed state change or verified issue; no per-run generic messages. Keep the current extractor unchanged. Consider an approved secondary runner only after documented access, sign-in method, writer exclusivity and matching test output, not by copying sessions/credentials.

The optional `confirmed_closed_by_date` profile object maps exact business dates
(YYYY-MM-DD) to canonical store IDs from the verified roster. Use it only
after establishing closure from an independent dated record, never from
missing rows, 0 values, booking availability, or recent weekday patterns.
An all-closed date has a dedicated status and is not an extraction success.

`no_sales_by_date` is separate from approved closures. The extractor writes no
row for a store without a transaction that day, so a missing row alone is
ambiguous. When, and only when, a store has no row, the runner compares that
store's net sales for the month in `sales_summary` (summed from the same detail
CSV as `daily_new`) with `store_official` (Salon Board's own monthly page, read
store by store). An exact match means no transaction is missing from the detail,
so the day had zero transactions; any difference, unreadable total, or a day on
which no store reported still fails. Visitor counts are not compared: the two
sources count differently by a few even in complete months. The result does not
say whether the store was closed. Limit: a row lost between the detail CSV and
`daily_new` is not visible here, because both totals would still match.
Store labels are resolved from the store master, not from a hand-written list.
