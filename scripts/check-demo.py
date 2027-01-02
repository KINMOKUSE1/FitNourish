"""Verify an untouched fictional demo via HTTP; read its local manifest on stdin."""

import hashlib
import json
import sys

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import app

manifest = json.load(sys.stdin)
if manifest.get("source") != "fictional-demo":
    raise RuntimeError("Expected a fictional-demo manifest")
origin = Settings().trusted_origins[0]
client = TestClient(
    app, base_url=origin, headers={"Origin": origin, "X-FitNourish-Request": "web"}
)
response = client.post(
    "/api/v1/sessions", json={**manifest["accounts"]["student"], "remember": False}
)
assert response.status_code == 200, "Restored credentials could not log in"
identifier = manifest["studentId"]
profile = client.get("/api/v1/me/profile").json()
assert profile["basic"]["weightKg"] == 76, "Latest measurement differs"
report = client.get(f"/api/v1/students/{identifier}/progress").json()
assert report["training"]["ended"]["plan"]["completionRate"] == 66.7, (
    "Training basis differs"
)
assert report["nutrition"]["ended"]["recordCompleteness"]["completeDays"] == 1, (
    "Nutrition completeness differs"
)
assert report["nutrition"]["ended"]["recordCompleteness"]["scheduledDays"] == 2, (
    "Nutrition denominator differs"
)
assert report["nutrition"]["ended"]["nutrients"]["energyKcal"]["rate"] == 100, (
    "Nutrition assessment differs"
)
goal = client.get(f"/api/v1/students/{identifier}/goals").json()
assert goal["summary"]["progressPercent"] == 40, "Goal basis differs"
version = client.get(f"/api/v1/plan-versions/{manifest['trainingVersionId']}").json()
assert version["profileSnapshot"]["basic"]["weightKg"] == 80, "Frozen plan changed"
meal = client.get(f"/api/v1/meals/{manifest['mealId']}").json()
assert meal["actual"]["energyKcal"] == 180, "Saved meal changed"
photo = client.get(f"/api/v1/photos/{manifest['photoId']}/content?variant=original")
assert photo.status_code == 200 and photo.headers["content-type"] == "image/webp", (
    "Private image not restored"
)
assert "no-store" in photo.headers["cache-control"].split(", "), (
    "Private response cache changed"
)
print(
    json.dumps(
        {
            "result": "passed",
            "latestKg": 76,
            "frozenKg": 80,
            "goalPercent": 40,
            "trainingPercent": 66.7,
            "nutritionComplete": "1/2",
            "nutritionInRange": "1/1",
            "mealEnergyKcal": 180,
            "photoSha256": hashlib.sha256(photo.content).hexdigest(),
        }
    )
)
