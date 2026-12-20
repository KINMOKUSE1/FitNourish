"""Export the executable API contract without accessing a database."""

import json
from pathlib import Path

from app.main import app

if __name__ == "__main__":
    destination = Path(__file__).resolve().parents[1] / "openapi.json"
    destination.write_text(
        json.dumps(app.openapi(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
