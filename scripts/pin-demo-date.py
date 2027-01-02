"""Pin existing local demo account IDs without changing business records."""

import json
from pathlib import Path
from uuid import UUID

ROOT = Path(__file__).resolve().parents[1]
local = ROOT / ".local"
base = json.loads((local / "demo.json").read_text(encoding="utf-8"))
ids = {str(UUID(actor["id"])) for actor in base["actors"].values()}
population = local / "review-population.json"
if population.exists():
    data = json.loads(population.read_text(encoding="utf-8"))
    ids.update(str(UUID(key)) for key in data["students"])
(local / "demo-clock.json").write_text(
    json.dumps({"day": "2026-12-31", "accountIds": sorted(ids)}, indent=2) + "\n",
    encoding="utf-8",
)
print(f"Pinned {len(ids)} demo accounts to 2026-12-31; no records changed.")
