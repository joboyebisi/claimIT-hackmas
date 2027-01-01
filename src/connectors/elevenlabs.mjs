// ElevenLabs Expressive British Narration Client (Server-Side Only)
// Reads ELEVENLABS_API_KEY from process.env (loaded from .env at server/CLI startup).
// Uses official @elevenlabs/elevenlabs-js SDK with Eleven v4 + Request Stitching.

import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';

export const BRITISH_VOICES = Object.freeze({
  george: {
    id: 'JBFqnCBsd6RMkjVDRZzb',
    name: 'George',
    description: 'Warm, expressive British narrator (default — works on all plans)'
  },
  daniel: {
    id: 'onwK4e9ZLuTAKqWW03F9',
    name: 'Daniel',
    description: 'Steady, authoritative British broadcaster'
  }
});

export const DEFAULT_BRITISH_VOICE_ID = BRITISH_VOICES.george.id;
export const DEFAULT_MODEL_ID = 'eleven_v4';

export const YOUTUBE_DEMO_SCENES = Object.freeze([
  {
    id: 'scene-1-hook',
    title: 'Scene 1 — Hook & Landing Page (0:00 - 0:22)',
    text: 'If you have ever submitted a multi-receipt business or university expense claim, you know the routine... You leave the expense portal, open Adobe Acrobat to merge and reorder five separate PDFs, pull out a calculator to add up hotel nights and train tickets, and wait days — only to be rejected over a policy rule you never knew existed. Meet claimIT Sprite... a persistent, agentic enterprise expense, supplier invoice, and reimbursement platform running on a Fly.io Sprite, with zero API keys stored on disk.'
  },
  {
    id: 'scene-2-connectors',
    title: 'Scene 2 — Live Zero-Secret Fly.io Connectors (0:22 - 0:44)',
    text: 'Everything runs persistently on a hardware-isolated Fly.io Sprite using Node SQLite and local NVMe storage. Instead of storing sensitive credentials on the server, every integration — Box, Deepgram, Pinecone, Resend, and Google Gemini — routes through Fly.io’s Zero-Secret Connector Gateway. Running live probes against Box and Deepgram returns real HTTP 200 responses, with zero API keys anywhere on compute.'
  },
  {
    id: 'scene-3-onboarding',
    title: 'Scene 3 — Real Enterprise RBAC & Team Self-Onboarding (0:44 - 1:06)',
    text: 'Setting up a real organisation takes seconds. From Team and RBAC, an admin can onboard an entire team individually or by bulk CSV, assigning least-privilege roles for employees, approvers, finance controllers, and auditors. Each teammate receives a Resend onboarding link where they verify their six-digit code, save their address, and register their UK BACS, SEPA IBAN, or US ACH bank details — ready for automatic disbursement.'
  },
  {
    id: 'scene-4-claim-studio',
    title: 'Scene 4 — 4-Step Agentic Claim Studio & Built-In PDF.js Viewer (1:06 - 1:46)',
    text: 'Now watch how effortless claiming becomes. In the four-step Agentic Claim Studio, I drop five trip receipts and drag them into the exact order I want — no Adobe Acrobat required. The Sprite agent inspects real PDF metadata for tampering, extracts every merchant and amount automatically, and merges a Cover-Indexed Evidence Packet rendered right inside our self-hosted PDF.js viewer. Clicking any line jumps straight to its receipt page, with zoom, rotation, and an OCR text view built in... Before I submit, the agent checks every line against our Box-synced policy. It immediately flags that my one hundred and fifty-nine pound eighty-nine London-to-Edinburgh train ticket exceeds the one hundred and fifty pound rail cap. I can listen to the exact rule aloud via Deepgram, add a quick justification, watch the check turn green, confirm my saved bank account, and submit with zero risk of a surprise rejection.'
  },
  {
    id: 'scene-5-approval-disbursement',
    title: 'Scene 5 — Approval, Box Archive, Sprite Checkpoint & Disbursement (1:46 - 2:15)',
    text: 'WorkOS Separation of Duties routes the claim to an independent approver, who reviews the inline PDF viewer, listens to a twenty-second Deepgram executive brief, and clicks Approve — automatically uploading the merged PDF straight into Box. Next, our Finance Controller verifies the employee’s bank account, seals the payout batch — triggering an automatic Fly.io Sprite whole-disk checkpoint for auditability — exports UK BACS or SEPA ISO 20022 XML, and marks the batch disbursed, emailing remittance advice via Resend... Need to reimburse an external speaker or contractor? Invite them via our zero-seat OTP portal with the exact same built-in PDF merging. claimIT Sprite — clean, auditable, agentic enterprise expenses, built on Fly.io Sprites with zero secrets on compute.'
  }
]);

export function createElevenLabsClient() {
  return new ElevenLabsClient();
}

export async function listPremadeVoices(client = createElevenLabsClient()) {
  const res = await client.voices.getAll();
  return (res.voices || [])
    .filter(v => v.category === 'premade')
    .map(v => ({
      voiceId: v.voiceId,
      name: v.name,
      accent: v.labels?.accent || '',
      gender: v.labels?.gender || '',
      useCase: v.labels?.use_case || '',
      description: v.labels?.description || ''
    }));
}

export async function synthesizeNarrationBuffer({
  text,
  voiceId = DEFAULT_BRITISH_VOICE_ID,
  modelId = DEFAULT_MODEL_ID,
  stability = 0.55,
  similarityBoost = 0.72,
  previousText = undefined,
  nextText = undefined,
  outputFormat = 'mp3_44100_128'
}) {
  const client = createElevenLabsClient();
  const stream = await client.textToSpeech.convert(voiceId, {
    text,
    modelId,
    outputFormat,
    voiceSettings: { stability, similarityBoost },
    ...(previousText ? { previousText } : {}),
    ...(nextText ? { nextText } : {})
  });
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
