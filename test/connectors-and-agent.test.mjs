import test from 'node:test';
import assert from 'node:assert/strict';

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

test('End-to-end Fly.io Sprite Agent flow: Box, Deepgram, Pinecone, WorkOS, AWS Bedrock, AWS S3, AgentMail, Stripe & Guest Portal', async () => {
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
    return { status: res.status, data, headers: res.headers };
  };

  try {
    // 1. Health & Zero-Secrets verification
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.secretsOnSprite, 0);
    assert.equal(health.data.connectors.length, 8);

    // 2. Box Inbox auto-ingestion (Box + AWS Bedrock + Pinecone + pdf-lib)
    const boxIngest = await req('/api/connectors/box/ingest', { method: 'POST', actorId: 'acct-alex' });
    assert.equal(boxIngest.status, 200);
    assert.equal(boxIngest.data.ingested, 3);
    const boxClaimId = boxIngest.data.claim.id;
    assert.equal(boxIngest.data.claim.mergedPacket.totalPages, 5); // 1 cover + 2 hotel + 1 rail + 1 dinner

    // Verify real merged PDF bytes are served inline with %PDF- magic header
    const pdfRes = await fetch(`${base}/api/claims/${boxClaimId}/packet.pdf`);
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString(), '%PDF-');
    assert.ok(pdfBuf.length > 2000);

    // 3. Deepgram Voice-to-Expense capture (with 60/40 split funding)
    const voice = await req('/api/agent/voice', {
      method: 'POST',
      actorId: 'acct-alex',
      body: { transcript: 'I just paid 68 pounds 50 at Dishoom Edinburgh for a client dinner, split 60 percent UKRI grant and 40 percent engineering' }
    });
    assert.equal(voice.status, 200);
    assert.equal(voice.data.claim.splitFunding[0].percent, 60);
    assert.equal(voice.data.claim.splitFunding[1].percent, 40);

    // 4. Deepgram Aura-2 Spoken Executive Approval Brief for seeded CLM-101
    const brief = await req('/api/claims/CLM-101/brief-audio', { method: 'POST', actorId: 'acct-samira' });
    assert.equal(brief.status, 200);
    assert.match(brief.data.script, /Executive Approval Brief for CLM-101/);

    // 5. Submit Box-ingested claim -> WorkOS org-chart routing -> Approve as Samira -> Dual-archive Box + AWS S3
    const sub = await req(`/api/claims/${boxClaimId}/submit`, { method: 'POST', actorId: 'acct-alex', body: {} });
    assert.equal(sub.status, 200);
    assert.equal(sub.data.claim.status, 'pendingApproval');
    assert.equal(sub.data.claim.approverId, 'acct-samira');

    // Verify Separation of Duties blocks Alex from self-approving
    const selfApprove = await req(`/api/claims/${boxClaimId}/decide`, {
      method: 'POST', actorId: 'acct-alex', body: { decision: 'approve', acknowledgeExceptions: true }
    });
    assert.equal(selfApprove.status, 400);

    // Samira approves -> Box + AWS S3 + WorkOS Audit Log
    const approved = await req(`/api/claims/${boxClaimId}/decide`, {
      method: 'POST', actorId: 'acct-samira', body: { decision: 'approve', acknowledgeExceptions: true }
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.data.claim.status, 'approved');
    assert.ok(approved.data.claim.mergedPacket.boxFileId);
    assert.ok(approved.data.claim.mergedPacket.s3Uri.startsWith('s3://'));

    // 6. Finance Batch as independent Marcus -> Sprite Checkpoint + AWS S3 + BACS/SEPA/CSV
    const batch = await req('/api/finance/batch', { method: 'POST', actorId: 'acct-marcus', body: { payoutCurrency: 'GBP' } });
    assert.equal(batch.status, 200);
    assert.ok(batch.data.checkpoint.checkpointId.startsWith('cp_'));
    assert.ok(batch.data.batch.s3Uri.startsWith('s3://'));

    const bacs = await req(`/api/finance/export/${batch.data.batch.batchId}/bacs`, { actorId: 'acct-marcus' });
    assert.equal(bacs.status, 200);
    assert.match(bacs.data, /sort_code,account_number/);

    const sepa = await req(`/api/finance/export/${batch.data.batch.batchId}/sepa`, { actorId: 'acct-marcus' });
    assert.equal(sepa.status, 200);
    assert.match(sepa.data, /pain\.001\.001\.03/);

    // 7. Legal Hold + Regulator Audit Pack (Box Audit Room + AWS S3 7y Lock)
    const hold = await req('/api/legal/holds', {
      method: 'POST',
      actorId: 'acct-elena',
      body: { matterId: 'HMRC-2026-Q4', targetId: 'acct-alex', reason: 'Q4 Audit' }
    });
    assert.equal(hold.status, 200);

    const auditPack = await req('/api/legal/audit-pack', { method: 'POST', actorId: 'acct-elena', body: { matterId: 'HMRC-2026-Q4' } });
    assert.equal(auditPack.status, 200);
    assert.ok(auditPack.data.boxRoom.shareUrl.includes('box.com'));
    assert.ok(auditPack.data.s3.s3Uri.startsWith('s3://'));

    // 8. Bonus Connectors: AgentMail & Stripe & Pinecone Policy RAG
    const mail = await req('/api/connectors/agentmail/poll', { method: 'POST', actorId: 'acct-alex' });
    assert.equal(mail.status, 200);
    assert.equal(mail.data.ingested, 1);

    const stripe = await req('/api/connectors/stripe/reconcile', { method: 'POST', actorId: 'acct-marcus' });
    assert.equal(stripe.status, 200);
    assert.ok(stripe.data.matches.length >= 1);

    const rag = await req('/api/agent/chat', {
      method: 'POST', actorId: 'acct-alex', body: { message: 'What is our hotel lodging limit and minibar policy?' }
    });
    assert.equal(rag.status, 200);
    assert.ok(rag.data.citations.length >= 1);

    // 9. Zero-Seat External Guest Portal HTML + Submission
    const guestPage = await req('/guest/guest-demo-hackmas');
    assert.equal(guestPage.status, 200);
    assert.match(guestPage.data, /Zero-Seat External Guest Portal/);

    const guestSub = await req('/api/guests/guest-demo-hackmas/submit', {
      method: 'POST',
      body: {
        otpCode: '482916',
        category: 'transport',
        merchant: 'Heathrow Express',
        amountDecimal: '48.00',
        description: 'Keynote airport rail transfer',
        rail: 'sepa_iban',
        accountHolderName: 'Dr. Clara Lindqvist',
        iban: 'DE89370400440532013000',
        bic: 'COBADEFFXXX'
      }
    });
    assert.equal(guestSub.status, 200);
    assert.ok(guestSub.data.claimId.startsWith('EXT-'));
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});
