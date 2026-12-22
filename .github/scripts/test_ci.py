import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from ci import render_summary, select_checks

SCRIPT = Path(__file__).with_name("ci.py").resolve()


class ChangeSelectionTests(unittest.TestCase):
    def test_runtime_config_and_backup_tools_select_container_verification(self):
        for path in (
            "compose.yaml",
            "infra/Caddyfile",
            "scripts/restore-demo.ps1",
            ".gitattributes",
        ):
            with self.subTest(path=path):
                self.assertTrue(select_checks([path]).get("runtime"))

    def test_docs_only_skip_application_checks(self):
        self.assertEqual(
            select_checks(["README.md", "docs/product.md", "backend/README.md"]),
            {"backend": False, "frontend": False, "e2e": False, "runtime": False},
        )

    def test_backend_also_checks_generated_client_and_browser_integration(self):
        self.assertEqual(
            select_checks(["backend/app/auth.py"]),
            {"backend": True, "frontend": True, "e2e": True, "runtime": False},
        )

    def test_frontend_does_not_run_backend_suite(self):
        self.assertEqual(
            select_checks(["frontend/pnpm-lock.yaml"]),
            {"backend": False, "frontend": True, "e2e": True, "runtime": True},
        )

    def test_browser_only_runs_browser_job(self):
        self.assertEqual(
            select_checks(["e2e/playwright.config.ts"]),
            {"backend": False, "frontend": False, "e2e": True, "runtime": False},
        )

    def test_shared_ci_configuration_checks_everything(self):
        self.assertTrue(all(select_checks([".github/workflows/ci.yml"]).values()))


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


class ChangeCommandTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.git("init", "-q")
        self.git("config", "user.name", "CI test")
        self.git("config", "user.email", "ci-test@example.com")
        self.commit("README.md")
        self.base = self.git("rev-parse", "HEAD").strip()
        self.git("update-ref", "refs/remotes/origin/Reconstruct", self.base)

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, text=True)

    def commit(self, path):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text("example\n", encoding="utf-8")
        self.git("add", path)
        self.git("commit", "-qm", "example")

    def changes(self, event_name="push", event=None, ref="refs/heads/codex/example"):
        event_path = self.root / "event.json"
        output_path = self.root / "output.txt"
        event_path.write_text(json.dumps(event or {}), encoding="utf-8")
        subprocess.check_call(
            [sys.executable, str(SCRIPT), "changes"],
            cwd=self.root,
            env={
                **os.environ,
                "GITHUB_EVENT_NAME": event_name,
                "GITHUB_EVENT_PATH": str(event_path),
                "GITHUB_OUTPUT": str(output_path),
                "GITHUB_REF": ref,
            },
            stdout=subprocess.DEVNULL,
        )
        return output_path.read_text(encoding="utf-8")

    def test_push_includes_prior_changes_after_cancelled_run(self):
        self.commit("backend/app/example.py")
        self.commit("docs/example.md")
        self.assertEqual(
            self.changes(), "backend=true\nfrontend=true\ne2e=true\nruntime=false\n"
        )

    def test_pull_request_uses_base_and_detects_deleted_file(self):
        self.commit("backend/app/example.py")
        base = self.git("rev-parse", "HEAD").strip()
        self.git("rm", "backend/app/example.py")
        self.git("commit", "-qm", "remove example")
        self.assertEqual(
            self.changes("pull_request", {"pull_request": {"base": {"sha": base}}}),
            "backend=true\nfrontend=true\ne2e=true\nruntime=false\n",
        )

    def test_manual_run_checks_everything_even_without_changes(self):
        self.assertEqual(
            self.changes("workflow_dispatch"),
            "backend=true\nfrontend=true\ne2e=true\nruntime=true\n",
        )

    def test_reconstruct_uses_push_before_for_runtime_and_keeps_full_application_checks(
        self,
    ):
        self.commit("infra/Caddyfile")
        self.assertEqual(
            self.changes(event={"before": self.base}, ref="refs/heads/Reconstruct"),
            "backend=true\nfrontend=true\ne2e=true\nruntime=true\n",
        )


if __name__ == "__main__":
    unittest.main()
