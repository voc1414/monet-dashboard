"""Read-only Salon Board coverage/heartbeat policy. Prints aggregates only."""
import argparse
import csv
from datetime import date, datetime, time, timedelta
import io
import json
import re
from zoneinfo import ZoneInfo

JST = ZoneInfo("Asia/Tokyo")


def assess(csv_text, expected_stores, now, heartbeat="unknown", retries=0, required_aliases=None, confirmed_closed_by_date=None, no_sales_by_date=None):
    """Use approved coverage inventory only: don't infer expected stores from stale data.

    heartbeat: independent evidence for the current day: unknown, success,
    transient_failure, or auth_required. Recovery suggestions never execute.
    """
    if now.tzinfo is None:
        raise ValueError("now must include an offset")
    if heartbeat not in {"unknown", "success", "transient_failure", "auth_required"}:
        raise ValueError("unsupported heartbeat")
    if not isinstance(retries, int) or retries < 0:
        raise ValueError("invalid retry count")
    local = now.astimezone(JST)
    day = local.date() - timedelta(days=1)
    roster = set(expected_stores)
    closed = set((confirmed_closed_by_date or {}).get(day.isoformat(), ()))
    # Stores whose zero-transaction day was proven by reconciling two monthly totals
    # (salonboard_no_sales.mjs). Counted apart from approved closures.
    no_sales = set((no_sales_by_date or {}).get(day.isoformat(), ())) - closed
    expected = roster - closed - no_sales
    aliases = required_aliases or {}
    result = {"expected_date": day.isoformat(), "heartbeat": heartbeat,
              "expected_store_count": len(expected), "confirmed_closed_store_count": len(closed & roster),
              "no_sales_verified_store_count": len(no_sales & roster),
              "covered_store_count": None, "missing_store_count": None,
              "latest_store_date": None, "duplicate_store_date_rows": 0,
              "invalid_date_rows": 0}
    def finish(status, action):
        return {**result, "status": status, "recommended_action": action}
    if local.time() < time(8, 30):
        return finish("not_due", "wait_for_grace_period")
    if not roster or "" in roster or closed - roster or no_sales - roster:
        return finish("coverage_unconfigured", "verify_expected_roster")
    if not expected and no_sales:
        # A zero-transaction day is only provable next to stores that did report.
        return finish("missing_target_date", "verify_extractor_health")
    if not expected:
        result.update(covered_store_count=0, missing_store_count=0)
        return finish("all_confirmed_closed", "none")
    if csv_text is None:
        return finish("source_unavailable", "check_sheet_access_and_source")
    try:
        reader = csv.reader(io.StringIO(csv_text.removeprefix("\ufeff")), strict=True)
        header = [x.strip() for x in next(reader, [])]
        if header.count("店舗") != 1 or header.count("日付") != 1:
            return finish("schema_changed", "inspect_schema")
        store_col, date_col = header.index("店舗"), header.index("日付")
        latest = None
        found = set()
        for row in reader:
            if not row or not any(x.strip() for x in row):
                continue
            if len(row) <= max(store_col, date_col):
                result["invalid_date_rows"] += 1
                continue
            store, raw_date = row[store_col].strip(), row[date_col].strip()
            store = aliases.get(store, store)
            if store not in expected:
                continue
            match = re.fullmatch(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})", raw_date)
            try:
                actual = date(*map(int, match.groups())) if match else None
            except ValueError:
                actual = None
            if actual is None:
                result["invalid_date_rows"] += 1
                continue
            if actual <= day:
                latest = max(latest or actual, actual)
            if actual == day:
                result["duplicate_store_date_rows"] += int(store in found)
                found.add(store)
        result.update(covered_store_count=len(found), missing_store_count=len(expected-found),
                      latest_store_date=latest.isoformat() if latest else None)
        if result["invalid_date_rows"] or result["duplicate_store_date_rows"]:
            return finish("data_quality_review", "inspect_source_no_write")
        if heartbeat == "auth_required":
            return finish("authentication_required", "authorized_user_reauthenticate")
        if found == expected:
            return finish("coverage_complete", "none" if heartbeat == "success" else "confirm_heartbeat")
        action = "verify_extractor_health"
        if heartbeat == "transient_failure":
            action = "eligible_for_one_guarded_retry" if retries == 0 else "escalate_after_retry"
        elif heartbeat == "success":
            action = "compare_store_scope_and_zero_row_convention"
        return finish("partial_coverage" if found else "missing_target_date", action)
    except csv.Error:
        return finish("unreadable_csv", "inspect_source_no_write")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fixture", required=True, help="Path to a local input CSV; no network access")
    parser.add_argument("--profile", required=True, help="JSON with expected_stores and optional aliases")
    parser.add_argument("--clock", required=True, help="ISO timestamp with offset")
    parser.add_argument("--heartbeat", default="unknown")
    parser.add_argument("--retries", type=int, default=0)
    args = parser.parse_args()
    with open(args.profile, encoding="utf-8") as stream:
        profile = json.load(stream)
    with open(args.fixture, encoding="utf-8") as stream:
        data = stream.read()
    result = assess(data, profile["expected_stores"], datetime.fromisoformat(args.clock),
                    args.heartbeat, args.retries, profile.get("aliases"), profile.get("confirmed_closed_by_date"),
                    profile.get("no_sales_by_date"))
    print(json.dumps(result, ensure_ascii=False))
    return 0 if result["status"] in {"coverage_complete", "not_due", "all_confirmed_closed"} else 1


if __name__ == "__main__":
    raise SystemExit(main())
