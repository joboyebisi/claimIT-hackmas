#!/usr/bin/env bash
# Deploy & register claimIT Sprite as an auto-waking persistent Fly.io Sprite service.
# Run this script INSIDE your Fly.io Sprite (e.g., `fly sprites exec -- bash /home/sprite/claimIT-hackmas/scripts/deploy-sprite.sh`).

set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR"

echo "=== 1. Installing dependencies (pdf-lib only; Node 22+ built-in SQLite) ==="
npm ci --omit=dev || npm install --omit=dev

echo "=== 2. Running automated test suite ==="
npm test

echo "=== 3. Discovering authorized zero-secret Sprites Connectors ==="
node scripts/setup-connectors.mjs

echo "=== 4. Registering persistent auto-waking Sprite HTTP Service on port 8080 ==="
if command -v sprite-env >/dev/null 2>&1; then
  sprite-env services delete claimit-agent 2>/dev/null || true
  sprite-env services create claimit-agent \
    --cmd node \
    --args "$APP_DIR/src/server.mjs" \
    --http-port 8080

  echo "=== 5. Capturing initial clean Sprite whole-disk checkpoint ==="
  sprite-env checkpoints create --comment "claimit-initial-deploy" || true

  echo "claimIT Sprite service registered! Visit your Sprite HTTPS URL to open the Command Center."
else
  echo "sprite-env not found (running outside a Fly.io Sprite). Start locally with: npm start"
fi
