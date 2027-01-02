"""Collect successful full GitHub CI reports into a portable delivery summary."""

import argparse
import json
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO = "KINMOKUSE1/FitNourish"


def gh(*args):
    return subprocess.check_output(["gh", *args], text=True, encoding="utf8")


def junit(directory, filename):
    path = next(directory.rglob(filename))
    root = ET.parse(path).getroot()
    cases = list(root.iter("testcase"))
    result = {
        "passed": len(cases),
        "failed": len(list(root.iter("failure"))) + len(list(root.iter("error"))),
        "skipped": len(list(root.iter("skipped"))),
    }
    if result["failed"] or result["skipped"]:
        raise ValueError(f"JUnit did not pass completely: {filename}")
    return result


def browser_cases(suites):
    rows = []
    for suite in suites:
        rows.extend(browser_cases(suite.get("suites", [])))
        for spec in suite.get("specs", []):
            for test in spec["tests"]:
                result = test["results"][-1]
                if result["status"] != "passed" or result.get("retry", 0):
                    raise ValueError("Browser case failed or required a retry")
                rows.append(
                    {
                        "file": spec.get("file", suite.get("file")),
                        "title": spec["title"],
                        "status": result["status"],
                        "retry": result.get("retry", 0),
                    }
                )
    return rows


def collect(run_id):
    run = json.loads(
        gh(
            "run",
            "view",
            run_id,
            "--repo",
            REPO,
            "--json",
            "conclusion,headSha,url,jobs",
        )
    )
    if run["conclusion"] != "success" or any(
        job["conclusion"] != "success" for job in run["jobs"]
    ):
        raise ValueError("The complete CI run must succeed before collecting evidence")
    local = ROOT / ".local"
    local.mkdir(exist_ok=True)
    assert local.resolve().is_relative_to(ROOT)
    with tempfile.TemporaryDirectory(prefix="ci-evidence-", dir=local) as temp:
        directory = Path(temp)
        assert directory.resolve().parent == local.resolve()
        for name in [
            "backend-reports",
            "frontend-reports",
            "browser-reports",
            "runtime-evidence",
        ]:
            gh(
                "run",
                "download",
                run_id,
                "--repo",
                REPO,
                "--name",
                name,
                "--dir",
                str(directory / name),
            )
        report = json.loads(
            next((directory / "browser-reports").rglob("results.json")).read_text(
                encoding="utf8"
            )
        )
        stats = report["stats"]
        if stats["unexpected"] or stats["skipped"] or stats["flaky"]:
            raise ValueError("The browser report must contain only passing cases")
        cases = browser_cases(report["suites"])
        pwa = json.loads(
            next((directory / "runtime-evidence").rglob("pwa.json")).read_text(
                encoding="utf8"
            )
        )
        if pwa["result"] != "passed" or not pwa["standalone"]:
            raise ValueError("The installed PWA verification must pass")
        output = {
            "verifiedAt": datetime.now(UTC).isoformat(),
            "productCommit": run["headSha"],
            "ci": {
                "id": run_id,
                "url": run["url"],
                "conclusion": run["conclusion"],
                "jobs": [
                    {"name": job["name"], "conclusion": job["conclusion"]}
                    for job in run["jobs"]
                ],
            },
            "backend": junit(directory / "backend-reports", "pytest.xml"),
            "components": junit(directory / "frontend-reports", "vitest.xml"),
            "browser": {
                "passed": stats["expected"],
                "failed": stats["unexpected"],
                "skipped": stats["skipped"],
                "retries": 0,
                "cases": cases,
            },
            "runtime": {
                "pwa": pwa["result"],
                "standalone": pwa["standalone"],
                "tls": pwa["tls"]["protocol"],
                "ignoresCertificateErrors": pwa["ignoresCertificateErrors"],
            },
            "screenshots": json.loads(
                (ROOT / "docs/delivery/assets/screenshots.json").read_text(
                    encoding="utf8"
                )
            ),
        }
        assert len(cases) == stats["expected"]
        destination = ROOT / "docs/delivery/verification.json"
        destination.write_text(
            json.dumps(output, ensure_ascii=False, indent=2) + "\n",
            encoding="utf8",
            newline="\n",
        )
        print(
            f"Collected successful CI {run_id}: API {output['backend']['passed']}, "
            f"components {output['components']['passed']}, browser {len(cases)}"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("run_id")
    collect(parser.parse_args().run_id)
