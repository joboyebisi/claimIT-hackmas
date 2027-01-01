// Generate Well-Paced British YouTube Demo Voiceover Tracks via ElevenLabs v4
// Uses Request Stitching (previousText / nextText) across all 5 scenes for smooth, natural pacing.
// Usage: npm run demo:voice [-- --voice=george|daniel]

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BRITISH_VOICES,
  DEFAULT_MODEL_ID,
  YOUTUBE_DEMO_SCENES,
  synthesizeNarrationBuffer
} from '../src/connectors/elevenlabs.mjs';

try { process.loadEnvFile?.('.env'); } catch { /* .env optional if ELEVENLABS_API_KEY already in env */ }

const voiceArg = (process.argv.find(a => a.startsWith('--voice=')) || '--voice=george').split('=')[1].toLowerCase();
const chosen = BRITISH_VOICES[voiceArg] || BRITISH_VOICES.george;
const outDir = resolve('./demo-audio');
mkdirSync(outDir, { recursive: true });

console.log(`Generating YouTube Demo Voiceover with ElevenLabs (${DEFAULT_MODEL_ID}) — Voice: ${chosen.name} (${chosen.id})...`);

const sceneBuffers = [];
for (let i = 0; i < YOUTUBE_DEMO_SCENES.length; i++) {
  const scene = YOUTUBE_DEMO_SCENES[i];
  const prev = YOUTUBE_DEMO_SCENES[i - 1]?.text;
  const next = YOUTUBE_DEMO_SCENES[i + 1]?.text;
  console.log(`  [${i + 1}/${YOUTUBE_DEMO_SCENES.length}] ${scene.title}...`);
  const buf = await synthesizeNarrationBuffer({
    text: scene.text,
    voiceId: chosen.id,
    modelId: DEFAULT_MODEL_ID,
    stability: 0.55,
    similarityBoost: 0.72,
    previousText: prev,
    nextText: next
  });
  const filePath = resolve(outDir, `${scene.id}.mp3`);
  writeFileSync(filePath, buf);
  sceneBuffers.push(buf);
  console.log(`      Saved ${filePath} (${(buf.length / 1024).toFixed(1)} KB)`);
}

const fullPath = resolve(outDir, `claimit-youtube-demo-${voiceArg}.mp3`);
writeFileSync(fullPath, Buffer.concat(sceneBuffers));
console.log(`\nMaster narration saved to: ${fullPath} (${(Buffer.concat(sceneBuffers).length / 1024).toFixed(1)} KB)`);
