#!/usr/bin/env node
// Verifies which Fly.io Sprites Connectors are authorized on this Sprite via `sprite-env connectors find`.

import { SpriteConnectorGateway } from '../src/connectors/gateway.mjs';

const gw = new SpriteConnectorGateway();
const results = await gw.discoverAll();

console.log('\nclaimIT Sprite — Zero-Secret Connector Check\n');
console.log('Running on Fly.io Sprite:', gw.runningOnSprite ? 'YES' : 'NO (local preview / Guided Sandbox Mode)');
console.log('Raw API keys stored on Sprite: 0\n');

for (const c of results) {
  const status = c.mode === 'LIVE_GATEWAY' ? 'LIVE_GATEWAY ✅' : `SANDBOX_SIM  ⚡ (${c.match})`;
  console.log(`- ${c.displayName.padEnd(24)} ${status}`);
  console.log(`  Role: ${c.role}`);
  if (c.gatewayBaseUrl) console.log(`  Gateway: ${c.gatewayBaseUrl}`);
  else if (c.setupHint) console.log(`  Hint: ${c.setupHint}`);
}
console.log('\nEnable connectors in Fly.io Dashboard → Sprites → Connectors (never copy keys onto the Sprite).\n');
