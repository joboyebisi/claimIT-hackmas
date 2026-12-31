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

test('Clean zero-prefilled start, File New Claim composer, Deepgram Spoken Policy Explainer & Demo Load/Reset', async () => {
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
    // 1. Fresh enterprise workspace starts completely clean (zero prefilled claims, emails, or guest invites)
    const initial = await req('/api/state');
    assert.equal(initial.status, 200);
    assert.equal(initial.data.demoMode, false);
    assert.equal(initial.data.claims.length, 0);
    assert.equal(initial.data.emailOutbox.length, 0);
    assert.equal(initial.data.guestInvitations.length, 0);

    // 2. File New Claim (Employee Expense) with immediate submit triggers approver email via Resend
    const filedExpense = await req('/api/claims', {
      method: 'POST',
      actorId: 'acct-alex',
      body: {
        claimType: 'expense',
        purpose: 'London Client Summit',
        merchant: 'The Hoxton Shoreditch',
        category: 'lodging',
        amountDecimal: '215.00',
        currency: 'GBP',
        costCentre: 'ENG-PLAT',
        submitImmediately: true
      }
    });
    assert.equal(filedExpense.status, 200);
    assert.equal(filedExpense.data.claim.status, 'pendingApproval');
    assert.ok(filedExpense.data.claim.id.startsWith('CLM-'));

    // 3. File New Claim (Supplier Invoice with 3-Way PO) saved as draft
    const filedInvoice = await req('/api/claims', {
      method: 'POST',
      actorId: 'acct-alex',
      body: {
        claimType: 'invoice',
        purpose: 'Q4 Security Advisory',
        vendorName: 'Northstar Cloud Advisory Ltd',
        merchant: 'Northstar Cloud Advisory Ltd',
        category: 'consulting',
        invoiceNumber: 'INV-2026-991',
        poNumber: 'PO-4410',
        amountDecimal: '1250.00',
        currency: 'GBP',
        submitImmediately: false
      }
    });
    assert.equal(filedInvoice.status, 200);
    assert.equal(filedInvoice.data.claim.status, 'draft');
    assert.equal(filedInvoice.data.claim.claimType, 'invoice');
    assert.equal(filedInvoice.data.claim.draftData.invoiceMetadata.poNumber, 'PO-4410');

    // 4. Deepgram Spoken Policy Explainer (Pinecone Policy RAG + Box Policy + Deepgram Aura-2 TTS)
    const policyAudio = await req('/api/policy/explain-audio', {
      method: 'POST',
      actorId: 'acct-alex',
      body: { category: 'meals', question: 'What is the client dinner and meals cap?' }
    });
    assert.equal(policyAudio.status, 200);
    assert.equal(policyAudio.data.guidance.found, true);
    assert.ok(policyAudio.data.script.includes('GBP'));
    assert.ok(policyAudio.data.citations.length >= 1);

    // 5. Load End-to-End Demo Dataset -> populates CLM-101, INV-204 & Guest Invite
    const demoLoad = await req('/api/demo/load', { method: 'POST', actorId: 'acct-marcus' });
    assert.equal(demoLoad.status, 200);
    assert.equal(demoLoad.data.demoMode, true);
    assert.equal(demoLoad.data.claimsCount, 2);

    const afterDemo = await req('/api/state', { actorId: 'acct-marcus' });
    assert.equal(afterDemo.data.claims.length, 2);
    assert.equal(afterDemo.data.guestInvitations.length, 1);

    // 6. Reset Clean Workspace -> returns cleanly to 0 claims, 0 emails, 0 guests
    const reset = await req('/api/demo/reset', { method: 'POST', actorId: 'acct-marcus' });
    assert.equal(reset.status, 200);
    assert.equal(reset.data.demoMode, false);
    assert.equal(reset.data.claimsCount, 0);

    const afterReset = await req('/api/state', { actorId: 'acct-marcus' });
    assert.equal(afterReset.data.claims.length, 0);
    assert.equal(afterReset.data.emailOutbox.length, 0);
    assert.equal(afterReset.data.guestInvitations.length, 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});

test('Employee Self-Onboarding (/onboard/:token), 5-Receipt Agentic Studio, Pre-Submit Policy Check & Finance Disbursement', async () => {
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
    // 1. Admin invites new employee -> generates onboarding invite token + OTP + email
    const inv = await req('/api/people/invite', {
      method: 'POST', actorId: 'acct-marcus',
      body: { name: 'Priya Nair', email: 'priya.nair@acme-enterprise.io', department: 'Platform Engineering', roles: ['employee'] }
    });
    assert.equal(inv.status, 200);
    assert.ok(inv.data.invite.token.startsWith('onb-'));

    // 2. Employee opens /onboard/:token portal & completes Address + Bank setup
    const portalHtml = await req(`/onboard/${inv.data.invite.token}`);
    assert.equal(portalHtml.status, 200);
    assert.ok(portalHtml.data.includes('Priya Nair'));

    const complete = await req(`/api/onboard/${inv.data.invite.token}/complete`, {
      method: 'POST',
      body: {
        otpCode: inv.data.invite.otpCode,
        legalName: 'Priya Nair',
        address: { line1: '24 High Street', city: 'Chatham', postcode: 'ME4 6UP', country: 'United Kingdom' },
        rail: 'uk_bacs',
        bankName: 'Barclays Bank PLC',
        sortCode: '20-45-12',
        accountNumber: '48294999'
      }
    });
    assert.equal(complete.status, 200);
    assert.equal(complete.data.user.status, 'active');
    assert.equal(complete.data.addresses.length, 1);

    // 3. Finance Controller verifies newly onboarded employee's bank account
    const ver = await req('/api/bank-profile/verify', { method: 'POST', actorId: 'acct-marcus', body: { accountId: inv.data.user.id } });
    assert.equal(ver.status, 200);
    assert.equal(ver.data.verifiedByFinance, true);

    // 4. Newly onboarded employee launches 5-Receipt Agentic Studio (replaces Adobe Acrobat + manual calculator!)
    const trip = await req('/api/claims/sample-trip', { method: 'POST', actorId: inv.data.user.id });
    assert.equal(trip.status, 200);
    assert.equal(trip.data.claim.receipts.length, 5);
    assert.equal(trip.data.claim.draftData.lines.length, 5);
    assert.equal(trip.data.claim.mergedPacket.totalPages, 7);

    // Reorder receipts (0 -> 2) & re-merge
    const reordered = await req(`/api/claims/${trip.data.claim.id}/reorder`, { method: 'POST', actorId: inv.data.user.id, body: { fromIndex: 0, toIndex: 2 } });
    assert.equal(reordered.status, 200);
    assert.equal(reordered.data.mergedPacket.totalPages, 7);

    // Pre-Submission Policy Check catches £159.89 rail > £150 cap BEFORE submission!
    const check1 = await req(`/api/claims/${trip.data.claim.id}/policy-check`, { method: 'POST', actorId: inv.data.user.id });
    assert.equal(check1.status, 200);
    assert.equal(check1.data.totalMinor, 51450);
    assert.ok(check1.data.autoSummaryText.includes('GBP 514.50'));
    assert.equal(check1.data.readyToSubmit, false);
    assert.equal(check1.data.softWarnings.length, 1);

    // Employee adds policy justification inline (preventing rejection!) -> Re-check passes!
    const warnLineId = check1.data.softWarnings[0].lineId;
    const fix = await req(`/api/claims/${trip.data.claim.id}/line`, {
      method: 'PATCH', actorId: inv.data.user.id,
      body: { lineId: warnLineId, exceptionReason: 'Peak London-Edinburgh intercity return rail ticket for client workshop.' }
    });
    assert.equal(fix.status, 200);

    const check2 = await req(`/api/claims/${trip.data.claim.id}/policy-check`, { method: 'POST', actorId: inv.data.user.id });
    assert.equal(check2.status, 200);
    assert.equal(check2.data.readyToSubmit, true);

    // 5. Submit -> Approver (Samira) approves & archives to Box -> Finance (Marcus) seals batch -> Marks Disbursed!
    const sub = await req(`/api/claims/${trip.data.claim.id}/submit`, { method: 'POST', actorId: inv.data.user.id, body: {} });
    assert.equal(sub.status, 200);

    const app = await req(`/api/claims/${trip.data.claim.id}/decide`, { method: 'POST', actorId: 'acct-samira', body: { decision: 'approve', acknowledgeExceptions: true } });
    assert.equal(app.status, 200);
    assert.ok(app.data.claim.mergedPacket.boxFileId);

    const batch = await req('/api/finance/batch', { method: 'POST', actorId: 'acct-marcus', body: { payoutCurrency: 'GBP' } });
    assert.equal(batch.status, 200);
    assert.equal(batch.data.batch.status, 'sealed');

    const disb = await req(`/api/finance/batches/${batch.data.batch.batchId}/disburse`, { method: 'POST', actorId: 'acct-marcus' });
    assert.equal(disb.status, 200);
    assert.equal(disb.data.batch.status, 'disbursed');

    const finalState = await req('/api/state', { actorId: 'acct-marcus' });
    const paidClaim = finalState.data.claims.find(c => c.id === trip.data.claim.id);
    assert.equal(paidClaim.status, 'paid');
    assert.ok(finalState.data.emailOutbox.some(e => e.template === 'payout_disbursed'));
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
