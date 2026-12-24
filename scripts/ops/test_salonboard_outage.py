from datetime import datetime
import unittest
from salonboard_outage import assess

DAY = "2026-12-02"
CLOCK = datetime.fromisoformat("2026-12-02T23:30:00+00:00")
STORES = [f"S{x}" for x in range(1, 11)]

class CoverageTest(unittest.TestCase):
    def check(self, stores, heartbeat="success", retries=0, **kw):
        rows = ["店舗,日付,新規"] + [f"{s},{DAY},0" for s in stores]
        return assess("\n".join(rows), STORES, CLOCK, heartbeat, retries, **kw)

    def test_partial_is_not_ok_or_zero_sales(self):
        result = self.check(STORES[:9])
        self.assertEqual(result["status"], "partial_coverage")
        self.assertEqual((result["covered_store_count"], result["missing_store_count"]), (9, 1))
        self.assertEqual(result["recommended_action"], "compare_store_scope_and_zero_row_convention")
        self.assertNotIn("S10", str(result))

    def test_explicit_zero_remains_valid_presence(self):
        self.assertEqual(self.check(STORES)["status"], "coverage_complete")

    def test_duplicate_and_unknown_label_cannot_mask_missing_store(self):
        result = self.check(STORES[:9] + ["S9", "not-in-roster"])
        self.assertEqual(result["status"], "data_quality_review")
        self.assertEqual(result["covered_store_count"], 9)
        self.assertEqual(result["duplicate_store_date_rows"], 1)

    def test_alias_is_exact_and_explicit(self):
        records = STORES[:9] + ["Full label"]
        self.assertEqual(self.check(records)["covered_store_count"], 9)
        self.assertEqual(self.check(records, required_aliases={"Full label": "S10"})["status"], "coverage_complete")

    def test_readiness_is_jst_and_waits_until_0830(self):
        earlier = datetime.fromisoformat("2026-12-02T23:29:59+00:00")
        result = assess(None, STORES, earlier)
        self.assertEqual((result["status"], result["expected_date"]), ("not_due", DAY))

    def test_stale_or_future_rows_do_not_count_for_target(self):
        rows = "店舗,日付\nS1,2026-12-01\nS1,2026-12-03\n"
        self.assertEqual(assess(rows, STORES, CLOCK)["status"], "missing_target_date")
        self.assertEqual(assess(rows, STORES, CLOCK)["latest_store_date"], "2026-12-01")

    def test_guarded_retry_auth_and_unknown(self):
        self.assertEqual(self.check([], "transient_failure")["recommended_action"], "eligible_for_one_guarded_retry")
        self.assertEqual(self.check([], "transient_failure", 1)["recommended_action"], "escalate_after_retry")
        self.assertEqual(self.check([], "auth_required")["status"], "authentication_required")
        self.assertEqual(self.check([], "unknown")["recommended_action"], "verify_extractor_health")
        self.assertEqual(self.check(STORES, "unknown")["recommended_action"], "confirm_heartbeat")

    def test_broken_sources_differ_from_missing_data(self):
        self.assertEqual(assess(None, STORES, CLOCK)["status"], "source_unavailable")
        self.assertEqual(assess("name,date\nx,y\n", STORES, CLOCK)["status"], "schema_changed")
        self.assertEqual(assess('店舗,日付\n"broken', STORES, CLOCK)["status"], "unreadable_csv")

class DatedClosureTest(unittest.TestCase):
    def test_confirmed_closure_distinct_from_omitted_and_zero(self):
        at = datetime.fromisoformat("2026-12-03T09:00:00+09:00")
        source = "店舗,日付,客数\nA,2026-12-02,0\n"
        result = assess(source, ["A", "B"], at, "success",
                        confirmed_closed_by_date={"2026-12-02": ["B"]})
        self.assertEqual(result["status"], "coverage_complete")
        self.assertEqual(result["confirmed_closed_store_count"], 1)
        self.assertEqual(result["covered_store_count"], 1)
        result = assess(source, ["A", "B"], at, "success",
                        confirmed_closed_by_date={"2026-12-01": ["B"]})
        self.assertEqual(result["status"], "partial_coverage")
        self.assertEqual(result["confirmed_closed_store_count"], 0)

    def test_all_closed_is_not_coverage_success(self):
        at = datetime.fromisoformat("2026-12-03T09:00:00+09:00")
        result = assess(None, ["A"], at, "success",
                        confirmed_closed_by_date={"2026-12-02": ["A"]})
        self.assertEqual(result["status"], "all_confirmed_closed")
        self.assertEqual(result["covered_store_count"], 0)

class NoSalesTest(unittest.TestCase):
    AT = datetime.fromisoformat("2026-12-03T09:00:00+09:00")
    SOURCE = "店舗,日付,客数\nA,2026-12-02,3\n"

    def test_verified_no_sales_is_counted_apart_from_closure(self):
        result = assess(self.SOURCE, ["A", "B"], self.AT, "success", no_sales_by_date={"2026-12-02": ["B"]})
        self.assertEqual(result["status"], "coverage_complete")
        self.assertEqual((result["no_sales_verified_store_count"], result["confirmed_closed_store_count"]), (1, 0))

    def test_no_sales_for_another_day_or_another_store_does_not_mask_a_gap(self):
        for by_date in ({"2026-12-01": ["B"]}, {"2026-12-02": ["C"]}):
            result = assess(self.SOURCE, ["A", "B", "C"], self.AT, "success", no_sales_by_date=by_date)
            self.assertEqual(result["status"], "partial_coverage")

    def test_every_store_without_sales_is_not_success(self):
        result = assess(self.SOURCE, ["A"], self.AT, "success", no_sales_by_date={"2026-12-02": ["A"]})
        self.assertEqual(result["status"], "missing_target_date")

    def test_unknown_store_is_a_configuration_error(self):
        result = assess(self.SOURCE, ["A"], self.AT, "success", no_sales_by_date={"2026-12-02": ["Z"]})
        self.assertEqual(result["status"], "coverage_unconfigured")
