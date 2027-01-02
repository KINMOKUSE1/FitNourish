import unittest

from ci import render_summary


class SummaryTests(unittest.TestCase):
    def test_success_is_compact_and_does_not_include_logs(self):
        result = render_summary({"tests": {"outcome": "success"}}, {})
        self.assertIn("| tests | success |", result)
        self.assertNotIn("```", result)

    def test_failure_includes_only_bounded_tail_for_failed_check(self):
        result = render_summary(
            {"lint": {"outcome": "failure"}, "tests": {"outcome": "success"}},
            {"lint": "\n".join(f"line {i}" for i in range(100)), "tests": "hidden"},
        )
        self.assertIn("line 99", result)
        self.assertNotIn("line 0\n", result)
        self.assertNotIn("hidden", result)


if __name__ == "__main__":
    unittest.main()
