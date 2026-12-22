from fastapi.testclient import TestClient

from app.main import app


def test_public_readiness_checks_database_without_exposing_configuration():
    response = TestClient(app).get("/api/v1/health")
    assert response.status_code == 200, response.text
    assert response.json() == {"status": "ok"}
    assert response.headers["cache-control"] == "no-store"
