#!/usr/bin/env bash
# Deploy & register claimIT Sprite as an auto-waking persistent Fly.io Sprite service.
# Run this script INSIDE your Fly.io Sprite (e.g., `fly sprites console -s claimit-hackmas`).

set -euo pipefail

echo "=== 1. Installing dependencies (pdf-lib only; Node 22+ built-in SQLite) ==="
npm ci --omit=dev || npm install --omit=dev

echo "=== 2. Running automated test suite ==="
npm test

echo "=== 3. Discovering authorized zero-secret Sprites Connectors ==="
node scripts/setup-connectors.mjs

echo "=== 4. Registering persistent auto-waking Sprite HTTP Service on port 8080 ==="
if command -v sprite-env >/dev/null 2>&1; then
  sprite-env service register claimit-agent \
    --cmd "node" \
    --args "src/server.mjs" \
    --port 8080 \
    --http || true

  echo "=== 5. Capturing initial clean Sprite whole-disk checkpoint ==="
  sprite-env checkpoint create --label "claimit-initial-deploy" || true

  echo "claimIT Sprite service registered! Visit your Sprite HTTPS URL to open the Command Center."
else
  echo "sprite-env not found (running outside a Fly.io Sprite). Start locally with: npm start"
fi
