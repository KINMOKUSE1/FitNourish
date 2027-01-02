import json
import os
import subprocess
import sys
from pathlib import Path

from fastapi.testclient import TestClient
from test_profiles import HEADERS

from app.main import app


def test_rebuildable_demo_uses_public_workflows_and_records_verified_basis(tmp_path):
    output = tmp_path / "demo.json"
    result = subprocess.run(
        [sys.executable, "-m", "app.demo_seed", "--output", str(output)],
        cwd=Path(__file__).parents[1],
        env=os.environ.copy(),
        capture_output=True,
        text=True,
        timeout=90,
    )
    assert result.returncode == 0, result.stderr + result.stdout
    manifest = json.loads(output.read_text(encoding="utf-8"))
    assert manifest["source"] == "fictional-demo"
    student = TestClient(app, headers=HEADERS)
    assert (
        student.post(
            "/api/v1/sessions",
            json={**manifest["accounts"]["student"], "remember": False},
        ).status_code
        == 200
    )
    identifier = manifest["studentId"]
    report = student.get(f"/api/v1/students/{identifier}/progress").json()
    assert report["training"]["ended"]["plan"]["completionRate"] == 66.7
    assert report["nutrition"]["ended"]["recordCompleteness"]["completeDays"] == 1
    assert report["nutrition"]["ended"]["recordCompleteness"]["scheduledDays"] == 2
    assert report["nutrition"]["ended"]["nutrients"]["energyKcal"]["rate"] == 100
    goal = student.get(f"/api/v1/students/{identifier}/goals").json()
    assert goal["summary"]["progressPercent"] == 40
    assert manifest["evidence"]["partialVolumeKg"] == 760
    assert (
        student.get(f"/api/v1/plan-versions/{manifest['trainingVersionId']}").json()[
            "profileSnapshot"
        ]["basic"]["weightKg"]
        == 80
    )
    second = subprocess.run(
        [sys.executable, "-m", "app.demo_seed", "--output", str(output)],
        cwd=Path(__file__).parents[1],
        env=os.environ.copy(),
        capture_output=True,
        text=True,
        timeout=10,
    )
    assert second.returncode != 0
    assert json.loads(output.read_text(encoding="utf-8")) == manifest
