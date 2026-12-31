import test from 'node:test';
import assert from 'node:assert/strict';
import * as pdfLib from 'pdf-lib';

import { SpriteConnectorGateway } from '../src/connectors/gateway.mjs';
import { createClaimITServer } from '../src/server.mjs';

test('SpriteConnectorGateway strips all auth headers on LIVE_GATEWAY calls (Zero Secrets on Sprite)', async () => {
  let capturedHeaders = null;
  let capturedUrl = null;
  const mockFetch = async (url, opts) => {
    capturedUrl = url;
    capturedHeaders = opts.headers;
    return { ok: true, status: 200, json: async () => ({ entries: [] }) };
  };

  process.env.SPRITE_GATEWAY_BOX_URL = 'http://sprite.internal/v1/gateway/box/conn_123';
  try {
    const gw = new SpriteConnectorGateway({ fetchImpl: mockFetch });
    const res = await gw.call('box', {
      method: 'GET',
      path: '/2.0/users/me',
      headers: { Authorization: 'Bearer SHOULD_BE_STRIPPED', 'X-API-Key': 'NOPE', 'X-Trace': 'ok' }
    });
    assert.equal(res.ok, true);
    assert.equal(res.mode, 'LIVE_GATEWAY');
    assert.equal(capturedUrl, 'http://sprite.internal/v1/gateway/box/conn_123/2.0/users/me');
    assert.equal(capturedHeaders.Authorization, undefined);
    assert.equal(capturedHeaders['X-API-Key'], undefined);
    assert.equal(capturedHeaders['X-Trace'], 'ok');
    assert.equal(res.trace.secretOnSprite, 0);
  } finally {
    delete process.env.SPRITE_GATEWAY_BOX_URL;
  }
});

test('Real PDF file upload inspects true pdf-lib metadata, merges packet & enriches via Deepgram voice', async () => {
  const { server, db } = await createClaimITServer({ dbPath: ':memory:' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Build a real binary PDF with a suspicious Canva creator tag to test real forensic metadata inspection!
    const pdfDoc = await pdfLib.PDFDocument.create();
    pdfDoc.setCreator('Canva PDF Studio');
    pdfDoc.addPage([400, 600]);
    const pdfBytes = await pdfDoc.save();

    const upRes = await fetch(`${base}/api/claims/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Id': 'acct-alex' },
      body: JSON.stringify({
        files: [{
          filename: 'Hotel-Receipt-London.pdf',
          mimeType: 'application/pdf',
          base64Data: Buffer.from(pdfBytes).toString('base64')
        }]
      })
    });
    assert.equal(upRes.status, 200);
    const upData = await upRes.json();
    assert.equal(upData.ok, true);
    assert.equal(upData.claim.receipts[0].pdfCreator, 'Canva PDF Studio');
    assert.ok(upData.claim.forensics.findings.some(f => f.code === 'SYNTHETIC_PDF_PRODUCER'));
    assert.equal(upData.claim.mergedPacket.totalPages, 2); // Cover Index + 1 real uploaded PDF page

    // Verify real merged PDF downloads with valid %PDF- magic header
    const dl = await fetch(`${base}/api/claims/${upData.claim.id}/packet.pdf`);
    assert.equal(dl.status, 200);
    const dlBuf = Buffer.from(await dl.arrayBuffer());
    assert.equal(dlBuf.subarray(0, 5).toString(), '%PDF-');

    // Enrich that uploaded draft via Deepgram Voice along the journey!
    const voiceRes = await fetch(`${base}/api/agent/voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Id': 'acct-alex' },
      body: JSON.stringify({
        claimId: upData.claim.id,
        transcript: 'Split this 60 percent UKRI grant and 40 percent engineering for our London partner workshop'
      })
    });
    const voiceData = await voiceRes.json();
    assert.equal(voiceRes.status, 200);
    assert.equal(voiceData.action, 'draft_enriched');
    assert.equal(voiceData.claim.splitFunding[0].percent, 60);
    assert.equal(voiceData.claim.splitFunding[1].percent, 40);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});

test('End-to-end Fly.io Sprite flow: Box import, Deepgram brief, Pinecone RAG, WorkOS routing, Checkpoint & Guest Portal', async () => {
  const { server, db } = await createClaimITServer({ dbPath: ':memory:' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const req = async (path, { method = 'GET', actorId = 'acct-alex', body } = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'X-Actor-Id': actorId, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, data };
  };

  try {
    // 1. Health & zero-AWS clean connector list
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.secretsOnSprite, 0);
    assert.deepEqual(health.data.connectors.map(c => c.id), ['box', 'deepgram', 'pinecone', 'workos', 'gemini']);

    // 2. Box Inbox import -> PDF merge -> Submit -> Approve -> Auto-File to Box
    const boxIngest = await req('/api/connectors/box/ingest', { method: 'POST', actorId: 'acct-alex' });
    assert.equal(boxIngest.status, 200);
    assert.equal(boxIngest.data.ingested, 3);
    const boxClaimId = boxIngest.data.claim.id;

    const sub = await req(`/api/claims/${boxClaimId}/submit`, { method: 'POST', actorId: 'acct-alex', body: {} });
    assert.equal(sub.status, 200);
    assert.equal(sub.data.claim.approverId, 'acct-samira');

    // Deepgram Aura-2 Spoken Brief
    const brief = await req(`/api/claims/${boxClaimId}/brief-audio`, { method: 'POST', actorId: 'acct-samira' });
    assert.equal(brief.status, 200);
    assert.match(brief.data.script, /Approval brief for/);

    // Separation of Duties blocks self-approval
    const selfApp = await req(`/api/claims/${boxClaimId}/decide`, {
      method: 'POST', actorId: 'acct-alex', body: { decision: 'approve', acknowledgeExceptions: true }
    });
    assert.equal(selfApp.status, 400);

    // Samira approves -> auto-files merged PDF to Box
    const approved = await req(`/api/claims/${boxClaimId}/decide`, {
      method: 'POST', actorId: 'acct-samira', body: { decision: 'approve', acknowledgeExceptions: true }
    });
    assert.equal(approved.status, 200);
    assert.ok(approved.data.claim.mergedPacket.boxFileId);

    // Finance Batch as Marcus -> Sprite Checkpoint + BACS & SEPA XML
    const batch = await req('/api/finance/batch', { method: 'POST', actorId: 'acct-marcus', body: { payoutCurrency: 'GBP' } });
    assert.equal(batch.status, 200);
    assert.ok(batch.data.checkpoint.checkpointId.startsWith('cp_'));

    const bacs = await req(`/api/finance/export/${batch.data.batch.batchId}/bacs`, { actorId: 'acct-marcus' });
    assert.equal(bacs.status, 200);
    assert.match(bacs.data, /sort_code,account_number/);

    const sepa = await req(`/api/finance/export/${batch.data.batch.batchId}/sepa`, { actorId: 'acct-marcus' });
    assert.equal(sepa.status, 200);
    assert.match(sepa.data, /pain\.001\.001\.03/);

    // Pinecone Policy RAG
    const rag = await req('/api/agent/chat', {
      method: 'POST', actorId: 'acct-alex', body: { message: 'What is our hotel lodging limit?' }
    });
    assert.equal(rag.status, 200);
    assert.ok(rag.data.citations.length >= 1);

    // External Guest Portal
    const guestSub = await req('/api/guests/guest-demo-hackmas/submit', {
      method: 'POST',
      body: {
        otpCode: '482916', category: 'transport', merchant: 'Heathrow Express',
        amountDecimal: '48.00', description: 'Airport transfer', rail: 'sepa_iban',
        accountHolderName: 'Dr. Clara Lindqvist', iban: 'DE89370400440532013000', bic: 'COBADEFFXXX'
      }
    });
    assert.equal(guestSub.status, 200);
    assert.ok(guestSub.data.claimId.startsWith('EXT-'));
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});
