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

test('True zero-dummy-data first-run, Enterprise Org Bootstrap, Bulk RBAC Onboarding, Self-Onboarding, 5-Receipt Studio, PDF.js assets & Disbursement', async () => {
  const { server, db } = await createClaimITServer({ dbPath: ':memory:' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const req = async (path, { method = 'GET', actorId = '', body } = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { ...(actorId ? { 'X-Actor-Id': actorId } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, data };
  };

  try {
    // 1. Fresh instance starts with ZERO dummy data (unconfigured, 0 personas, 0 cost centres, 0 claims, 0 emails)
    const initial = await req('/api/state');
    assert.equal(initial.status, 200);
    assert.equal(initial.data.configured, false);
    assert.equal(initial.data.personas.length, 0);
    assert.equal(initial.data.costCentres.length, 0);
    assert.equal(initial.data.claims.length, 0);
    assert.equal(initial.data.emailOutbox.length, 0);
    assert.equal(initial.data.guestInvitations.length, 0);

    // 2. Verify Landing Page (/), Workspace (/app), Connector Refresh/Test & PDF.js assets
    const landingHtml = await (await fetch(`${base}/`)).text();
    assert.ok(landingHtml.includes('Expense claims without Adobe Acrobat'));
    const appHtml = await (await fetch(`${base}/app`)).text();
    assert.ok(appHtml.includes('Agentic Claim Studio'));

    const connRefresh = await req('/api/connectors/refresh', { method: 'POST' });
    assert.equal(connRefresh.status, 200);
    assert.equal(connRefresh.data.secretsOnSprite, 0);

    const connTest = await req('/api/connectors/box/test', { method: 'POST' });
    assert.equal(connTest.status, 200);
    assert.equal(connTest.data.secretsOnSprite, 0);

    const pdfViewerJs = await fetch(`${base}/pdf-viewer.mjs`);
    assert.equal(pdfViewerJs.status, 200);
    const pdfjsLib = await fetch(`${base}/vendor/pdfjs/pdf.min.mjs`);
    assert.equal(pdfjsLib.status, 200);
    const pdfjsWorker = await fetch(`${base}/vendor/pdfjs/pdf.worker.min.mjs`);
    assert.equal(pdfjsWorker.status, 200);

    // 3. Enterprise Admin bootstraps their real organization
    const boot = await req('/api/org/bootstrap', {
      method: 'POST',
      body: {
        entityName: 'Northbridge Research Ltd',
        baseCurrency: 'GBP',
        retentionCode: 'UK_HMRC',
        adminName: 'Job Oyebisi',
        adminEmail: 'job@northbridge.co.uk',
        adminTitle: 'Founder & Finance Admin',
        costCentreCode: 'HQ-ENG'
      }
    });
    assert.equal(boot.status, 200);
    assert.equal(boot.data.entityName, 'Northbridge Research Ltd');
    const adminId = boot.data.admin.id;

    // 4. Admin bulk-onboards whole team with RBAC roles (Approver, Finance Controller, Employee)
    const bulk = await req('/api/people/invite-bulk', {
      method: 'POST',
      actorId: adminId,
      body: {
        members: [
          { name: 'Sarah Lin', email: 'sarah@northbridge.co.uk', department: 'Engineering', costCentre: 'HQ-ENG', roles: ['approver', 'employee'] },
          { name: 'David Osei', email: 'david@northbridge.co.uk', department: 'Finance', costCentre: 'HQ-ENG', roles: ['finance'] },
          { name: 'Priya Nair', email: 'priya@northbridge.co.uk', department: 'Product', costCentre: 'HQ-ENG', roles: ['employee'] }
        ]
      }
    });
    assert.equal(bulk.status, 200);
    assert.equal(bulk.data.invitedCount, 3);
    const sarah = bulk.data.results[0];
    const david = bulk.data.results[1];
    const priya = bulk.data.results[2];

    // 5. Invited employee opens /onboard/:token and completes Address + Bank setup
    const onboardPage = await req(`/onboard/${priya.invite.token}`);
    assert.equal(onboardPage.status, 200);
    assert.ok(onboardPage.data.includes('Priya Nair'));

    const onboardDone = await req(`/api/onboard/${priya.invite.token}/complete`, {
      method: 'POST',
      body: {
        otpCode: priya.invite.otpCode,
        legalName: 'Priya Nair',
        address: { line1: '24 High Street', city: 'Chatham', postcode: 'ME4 6UP', country: 'United Kingdom' },
        rail: 'uk_bacs',
        bankName: 'Barclays Bank PLC',
        sortCode: '20-45-12',
        accountNumber: '48294999'
      }
    });
    assert.equal(onboardDone.status, 200);
    assert.equal(onboardDone.data.user.status, 'active');

    // Finance Controller verifies Priya's bank rail
    const bankVer = await req('/api/bank-profile/verify', { method: 'POST', actorId: david.user.id, body: { accountId: priya.user.id } });
    assert.equal(bankVer.status, 200);
    assert.equal(bankVer.data.verifiedByFinance, true);

    // 6. Priya runs 5-Receipt Agentic Claim Studio -> Reorder -> Pre-Submit Policy Check catches £159.89 rail > £150 cap -> Self-Fix -> Submit
    const trip = await req('/api/claims/sample-trip', { method: 'POST', actorId: priya.user.id });
    assert.equal(trip.status, 200);
    assert.equal(trip.data.claim.receipts.length, 5);
    assert.equal(trip.data.claim.mergedPacket.totalPages, 7);

    const reordered = await req(`/api/claims/${trip.data.claim.id}/reorder`, { method: 'POST', actorId: priya.user.id, body: { fromIndex: 0, toIndex: 2 } });
    assert.equal(reordered.status, 200);

    const check1 = await req(`/api/claims/${trip.data.claim.id}/policy-check`, { method: 'POST', actorId: priya.user.id });
    assert.equal(check1.status, 200);
    assert.equal(check1.data.readyToSubmit, false);
    assert.equal(check1.data.softWarnings.length, 1);

    await req(`/api/claims/${trip.data.claim.id}/line`, {
      method: 'PATCH', actorId: priya.user.id,
      body: { lineId: check1.data.softWarnings[0].lineId, exceptionReason: 'Peak London-Edinburgh intercity return rail ticket.' }
    });
    const check2 = await req(`/api/claims/${trip.data.claim.id}/policy-check`, { method: 'POST', actorId: priya.user.id });
    assert.equal(check2.data.readyToSubmit, true);

    // Deepgram Spoken Policy Explainer
    const policyAudio = await req('/api/policy/explain-audio', { method: 'POST', actorId: priya.user.id, body: { category: 'transport' } });
    assert.equal(policyAudio.status, 200);
    assert.ok(policyAudio.data.script.includes('GBP'));

    // Submit -> Assigned Approver (Job, Primary Approver of HQ-ENG) approves & archives to Box -> David (Finance) seals batch & disburses!
    const sub = await req(`/api/claims/${trip.data.claim.id}/submit`, { method: 'POST', actorId: priya.user.id, body: {} });
    assert.equal(sub.status, 200);
    assert.equal(sub.data.claim.approverId, adminId);

    const app = await req(`/api/claims/${trip.data.claim.id}/decide`, { method: 'POST', actorId: adminId, body: { decision: 'approve', acknowledgeExceptions: true } });
    assert.equal(app.status, 200);
    assert.ok(app.data.claim.mergedPacket.boxFileId);

    const batch = await req('/api/finance/batch', { method: 'POST', actorId: david.user.id, body: { payoutCurrency: 'GBP' } });
    assert.equal(batch.status, 200);

    const disb = await req(`/api/finance/batches/${batch.data.batch.batchId}/disburse`, { method: 'POST', actorId: david.user.id });
    assert.equal(disb.status, 200);
    assert.equal(disb.data.batch.status, 'disbursed');

    // 7. Invite External Visitor & verify zero-seat submission into this real org
    const gInv = await req('/api/guests/invite', { method: 'POST', actorId: sarah.user.id, body: { guestName: 'Dr. Clara Lindqvist', guestEmail: 'clara@kth.se', eventName: 'Research Seminar', costCentre: 'HQ-ENG' } });
    assert.equal(gInv.status, 200);
    const gSub = await req(`/api/guests/${gInv.data.invite.token}/submit`, {
      method: 'POST',
      body: { otpCode: gInv.data.invite.otpCode, category: 'transport', merchant: 'Heathrow Express', amountDecimal: '48.00', description: 'Airport transfer', rail: 'sepa_iban', accountHolderName: 'Dr. Clara Lindqvist', iban: 'DE89370400440532013000', bic: 'COBADEFFXXX' }
    });
    assert.equal(gSub.status, 200);
    assert.ok(gSub.data.claimId.startsWith('EXT-'));

    // 8. Factory Reset returns cleanly to unconfigured zero-dummy-data state
    const reset = await req('/api/demo/reset', { method: 'POST', actorId: adminId });
    assert.equal(reset.status, 200);
    assert.equal(reset.data.configured, false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});

test('Real PDF file upload inspects true pdf-lib metadata, merges packet & enriches via Deepgram voice', async () => {
  const { server, db } = await createClaimITServer({ dbPath: ':memory:' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    await fetch(`${base}/api/demo/load`, { method: 'POST' });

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

test('Sandbox Evaluation Mode, BEC Fraud Hold, Legal Hold blocking GDPR Art. 17 & Box Regulator Audit Room', async () => {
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
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.secretsOnSprite, 0);
    assert.deepEqual(health.data.connectors.map(c => c.id), ['box', 'resend', 'deepgram', 'pinecone', 'workos', 'gemini']);

    await req('/api/demo/load', { method: 'POST' });

    const bec = await req('/api/bank-profile', { method: 'POST', actorId: 'acct-alex', body: { legalName: 'Alex Rivera', email: 'alex.rivera@acme-enterprise.io', rail: 'uk_bacs', sortCode: '20-45-99', accountNumber: '88124409' } });
    assert.equal(bec.status, 200);
    assert.equal(bec.data.bankChangeAlert.code, 'BANK_DETAILS_CHANGED');

    const hold = await req('/api/legal/holds', { method: 'POST', actorId: 'acct-elena', body: { matterId: 'HMRC-2026', targetId: 'acct-alex', reason: 'Q4 Audit' } });
    assert.equal(hold.status, 200);
    const blockedGdpr = await req('/api/legal/gdpr-pseudonymize', { method: 'POST', actorId: 'acct-elena', body: { targetAccountId: 'acct-alex' } });
    assert.equal(blockedGdpr.status, 400);
    const auditRoom = await req('/api/legal/audit-pack', { method: 'POST', actorId: 'acct-elena', body: { matterId: 'HMRC-2026' } });
    assert.equal(auditRoom.status, 200);
    assert.ok(auditRoom.data.boxRoom.shareUrl.includes('box.com'));
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});
