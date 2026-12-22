#!/bin/bash
set -euo pipefail
mkdir -p .local ci-results/runtime
python3 - <<'PY'
from pathlib import Path
from uuid import uuid4
password = uuid4().hex
for name, port in [('source',8443),('restored',8444)]:
    Path(f'.env.ci-{name}').write_text(f'POSTGRES_PASSWORD={password}\nDEMO_HTTPS_PORT={port}\nDEEPSEEK_API_KEY=\n')
PY
docker compose --env-file .env.ci-source -p fitnourish-ci-source build
docker compose --env-file .env.ci-source -p fitnourish-ci-source up -d --wait --wait-timeout 120
docker compose --env-file .env.ci-source -p fitnourish-ci-source exec -T api python -m app.demo_seed --output /tmp/demo.json
docker compose --env-file .env.ci-source -p fitnourish-ci-source exec -T api cat /tmp/demo.json > .local/demo.json
web_id=$(docker compose --env-file .env.ci-source -p fitnourish-ci-source ps -q web)
docker cp "$web_id:/data/caddy/pki/authorities/local/root.crt" .local/root.crt
docker build -f infra/pwa.Dockerfile -t fitnourish-pwa-verification:ci .
docker run --rm --init --network "container:$web_id" --shm-size=1g \
  --mount "type=bind,src=$PWD/.local/root.crt,dst=/certs/root.crt,readonly" \
  --mount "type=bind,src=$PWD/ci-results/runtime,dst=/evidence" fitnourish-pwa-verification:ci
pwsh -NoProfile -File scripts/backup-demo.ps1 -EnvFile .env.ci-source -ProjectName fitnourish-ci-source -Destination .local/backup
pwsh -NoProfile -File scripts/restore-demo.ps1 -Backup .local/backup -EnvFile .env.ci-restored -ProjectName fitnourish-ci-restored
for project in source restored; do
  docker compose --env-file ".env.ci-$project" -p "fitnourish-ci-$project" exec -T api sh -c 'cat > /tmp/check-demo.py' < scripts/check-demo.py
  docker compose --env-file ".env.ci-$project" -p "fitnourish-ci-$project" exec -T -e PYTHONPATH=/app/backend api python /tmp/check-demo.py < .local/demo.json > "ci-results/runtime/$project-check.json"
done
python3 - <<'PY'
import json
from pathlib import Path
source=json.loads(Path('ci-results/runtime/source-check.json').read_text())
restored=json.loads(Path('ci-results/runtime/restored-check.json').read_text())
assert source == restored
print('Container migration, fictional seed, trusted HTTPS PWA and backup/restore verified')
PY
