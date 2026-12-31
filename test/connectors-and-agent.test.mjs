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
    const pdfDoc = await pdfLib.PDFDocument.create();
    pdfDoc.setCreator('Canva PDF Studio');
    pdfDoc.addPage([400, 600]);
    const pdfBytes = await pdfDoc.save();

    const upRes = await fetch(`${base}/api/claims/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Id': 'acct-alex' },
      body: JSON.stringify({
        files: [{ filename: 'Hotel-Receipt-London.pdf', mimeType: 'application/pdf', base64Data: Buffer.from(pdfBytes).toString('base64') }]
      })
    });
    assert.equal(upRes.status, 200);
    const upData = await upRes.json();
    assert.equal(upData.claim.receipts[0].pdfCreator, 'Canva PDF Studio');
    assert.ok(upData.claim.forensics.findings.some(f => f.code === 'SYNTHETIC_PDF_PRODUCER'));
    assert.equal(upData.claim.mergedPacket.totalPages, 2);

    const dl = await fetch(`${base}/api/claims/${upData.claim.id}/packet.pdf`);
    assert.equal(dl.status, 200);
    const dlBuf = Buffer.from(await dl.arrayBuffer());
    assert.equal(dlBuf.subarray(0, 5).toString(), '%PDF-');

    const voiceRes = await fetch(`${base}/api/agent/voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Id': 'acct-alex' },
      body: JSON.stringify({ claimId: upData.claim.id, transcript: 'Split this 60 percent UKRI grant and 40 percent engineering for our London workshop' })
    });
    const voiceData = await voiceRes.json();
    assert.equal(voiceRes.status, 200);
    assert.equal(voiceData.action, 'draft_enriched');
    assert.equal(voiceData.claim.splitFunding[0].percent, 60);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});

test('End-to-end Enterprise Lifecycle: Setup, RBAC Onboarding, Resend Emails, Box Vault, BEC Hold, Compliance & Guest Portal', async () => {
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
    // 1. Health & Connectors
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.secretsOnSprite, 0);
    assert.deepEqual(health.data.connectors.map(c => c.id), ['box', 'resend', 'deepgram', 'pinecone', 'workos', 'gemini']);

    // 2. Enterprise Setup & Cost Centre (Admin only)
    const setup = await req('/api/setup', { method: 'POST', actorId: 'acct-marcus', body: { entityName: 'GlobalFin Holdings Ltd', retentionCode: 'EU_VAT' } });
    assert.equal(setup.status, 200);
    assert.equal(setup.data.readiness.percent, 100);

    const cc = await req('/api/setup/cost-centres', { method: 'POST', actorId: 'acct-marcus', body: { code: 'FIN-EU', name: 'Europe Finance', primaryApproverId: 'acct-samira', backupApproverId: 'acct-maya' } });
    assert.equal(cc.status, 200);

    // 3. Employee Onboarding + Automated Welcome Email via Resend
    const onboard = await req('/api/people/invite', { method: 'POST', actorId: 'acct-marcus', body: { name: 'Jordan Taylor', email: 'jordan@globalfin.io', roles: ['employee'] } });
    assert.equal(onboard.status, 200);
    assert.equal(onboard.data.email.template, 'employee_onboarding');

    // 4. Box import -> Submit (triggers Approver Email) -> Approve (archives to Box + triggers Approval Email)
    const boxIngest = await req('/api/connectors/box/ingest', { method: 'POST', actorId: 'acct-alex' });
    const boxClaimId = boxIngest.data.claim.id;
    const sub = await req(`/api/claims/${boxClaimId}/submit`, { method: 'POST', actorId: 'acct-alex', body: {} });
    assert.equal(sub.status, 200);

    const sla = await req('/api/notifications/sla-nudge', { method: 'POST', actorId: 'acct-marcus' });
    assert.equal(sla.status, 200);
    assert.ok(sla.data.nudgesSent >= 1);

    const approved = await req(`/api/claims/${boxClaimId}/decide`, { method: 'POST', actorId: 'acct-samira', body: { decision: 'approve', acknowledgeExceptions: true } });
    assert.equal(approved.status, 200);
    assert.ok(approved.data.claim.mergedPacket.boxFileId);

    // 5. Finance Batch -> Sprite Checkpoint + Remittance Advice Emails + BACS/SEPA
    const batch = await req('/api/finance/batch', { method: 'POST', actorId: 'acct-marcus', body: { payoutCurrency: 'GBP' } });
    assert.equal(batch.status, 200);
    assert.ok(batch.data.checkpoint.checkpointId.startsWith('cp_'));

    // 6. BEC Bank Change Fraud Hold -> Triggers BEC Fraud Alert Email to Finance
    const bec = await req('/api/bank-profile', { method: 'POST', actorId: 'acct-alex', body: { legalName: 'Alex Rivera', email: 'alex.rivera@acme-enterprise.io', rail: 'uk_bacs', sortCode: '20-45-99', accountNumber: '88124409' } });
    assert.equal(bec.status, 200);
    assert.equal(bec.data.bankChangeAlert.code, 'BANK_DETAILS_CHANGED');

    // 7. Legal Hold blocks GDPR Art. 17 + Box Regulator Audit Room
    const hold = await req('/api/legal/holds', { method: 'POST', actorId: 'acct-elena', body: { matterId: 'HMRC-2026', targetId: 'acct-alex', reason: 'Q4 Audit' } });
    assert.equal(hold.status, 200);
    const blockedGdpr = await req('/api/legal/gdpr-pseudonymize', { method: 'POST', actorId: 'acct-elena', body: { targetAccountId: 'acct-alex' } });
    assert.equal(blockedGdpr.status, 400);
    const auditRoom = await req('/api/legal/audit-pack', { method: 'POST', actorId: 'acct-elena', body: { matterId: 'HMRC-2026' } });
    assert.equal(auditRoom.status, 200);
    assert.ok(auditRoom.data.boxRoom.shareUrl.includes('box.com'));

    // 8. External Guest Invite (sends OTP email via Resend) + Submission with real PDF upload
    const gInv = await req('/api/guests/invite', { method: 'POST', actorId: 'acct-samira', body: { guestName: 'Prof. Henrik Lind', guestEmail: 'h.lind@eth.ch', eventName: 'Keynote' } });
    assert.equal(gInv.status, 200);
    assert.equal(gInv.data.email.template, 'external_guest_invite');

    const gSub = await req(`/api/guests/${gInv.data.invite.token}/submit`, {
      method: 'POST',
      body: { otpCode: gInv.data.invite.otpCode, category: 'transport', merchant: 'Heathrow Express', amountDecimal: '48.00', description: 'Airport transfer', rail: 'sepa_iban', accountHolderName: 'Prof. Henrik Lind', iban: 'DE89370400440532013000', bic: 'COBADEFFXXX' }
    });
    assert.equal(gSub.status, 200);
    assert.ok(gSub.data.claimId.startsWith('EXT-'));

    // Verify full Email Outbox captured all lifecycle templates!
    const snap = await req('/api/state', { actorId: 'acct-marcus' });
    const templates = new Set(snap.data.emailOutbox.map(e => e.template));
    assert.ok(templates.has('employee_onboarding'));
    assert.ok(templates.has('approver_action_required'));
    assert.ok(templates.has('sla_overdue_nudge'));
    assert.ok(templates.has('claim_approved'));
    assert.ok(templates.has('payout_remittance'));
    assert.ok(templates.has('bec_fraud_alert'));
    assert.ok(templates.has('external_guest_invite'));
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});
