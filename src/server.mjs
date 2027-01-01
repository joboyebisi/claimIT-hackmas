// claimIT Enterprise Sprite — Native Fly.io Sprite HTTP + SSE Agent Server
// Enterprise Setup, RBAC Onboarding, Resend Transactional Emails, Real Receipt Uploads, Box Vault, Deepgram Voice & Guest Portal.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

try { process.loadEnvFile?.('.env'); } catch { /* .env is optional; Fly.io Sprite uses zero-secret connectors */ }

import { SpriteDatabase } from './db.mjs';
import { ClaimITAgentOrchestrator } from './agent/orchestrator.mjs';
import { renderGuestPortalHtml } from './guest-portal.mjs';
import { renderEmployeeOnboardHtml } from './onboard-portal.mjs';
import { pseudonymizeSubjectPii } from './domain/compliance.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '..');

async function readBody(req, maxBytes = 14_000_000) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error('Uploaded file exceeds 14 MB limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  return JSON.parse(buf.toString('utf8'));
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

const STATIC_ASSETS = new Map([
  ['/', ['public/landing.html', 'text/html; charset=utf-8']],
  ['/landing', ['public/landing.html', 'text/html; charset=utf-8']],
  ['/app', ['public/index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['public/index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['public/style.css', 'text/css; charset=utf-8']],
  ['/app.mjs', ['public/app.mjs', 'text/javascript; charset=utf-8']],
  ['/pdf-viewer.mjs', ['public/pdf-viewer.mjs', 'text/javascript; charset=utf-8']],
  ['/logo.svg', ['docs/claimit-sprite-logo.svg', 'image/svg+xml']],
  ['/vendor/pdf-lib.esm.min.js', ['node_modules/pdf-lib/dist/pdf-lib.esm.min.js', 'text/javascript; charset=utf-8']],
  ['/vendor/pdfjs/pdf.min.mjs', ['node_modules/pdfjs-dist/build/pdf.min.mjs', 'text/javascript; charset=utf-8']],
  ['/vendor/pdfjs/pdf.worker.min.mjs', ['node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'text/javascript; charset=utf-8']]
]);

export async function createClaimITServer({ dbPath } = {}) {
  const db = new SpriteDatabase(dbPath);
  const sseClients = new Set();

  const broadcast = (event, payload) => {
    const line = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try { res.write(line); } catch { sseClients.delete(res); }
    }
  };

  const orchestrator = new ClaimITAgentOrchestrator(db, { broadcast });
  await orchestrator.init();

  const server = createServer(async (req, res) => {
    const proto = req.headers['x-forwarded-proto'] || 'http';
    const host = req.headers.host || '127.0.0.1:8080';
    const origin = `${proto}://${host}`;
    const url = new URL(req.url ?? '/', origin);
    const path = url.pathname;
    const method = req.method ?? 'GET';
    const actorId = req.headers['x-actor-id'] || url.searchParams.get('actorId') || 'acct-alex';

    try {
      if (method === 'GET' && STATIC_ASSETS.has(path)) {
        const [rel, ct] = STATIC_ASSETS.get(path);
        const bytes = await readFile(resolve(ROOT, rel));
        res.writeHead(200, { 'Content-Type': ct, 'Cache-Control': 'no-store' }).end(bytes);
        return;
      }

      const guestPage = path.match(/^\/guest\/([^/]+)$/);
      if (method === 'GET' && guestPage) {
        const token = decodeURIComponent(guestPage[1]);
        const invite = orchestrator.state.guestInvitations.find(g => g.token === token);
        const claim = invite?.claimId ? orchestrator.state.claims.find(c => c.id === invite.claimId) : null;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(renderGuestPortalHtml(invite, claim, orchestrator.state.entityName));
        return;
      }

      const onboardPage = path.match(/^\/onboard\/([^/]+)$/);
      if (method === 'GET' && onboardPage) {
        const token = decodeURIComponent(onboardPage[1]);
        const invite = (orchestrator.state.onboardingInvites ?? []).find(i => i.token === token);
        const user = invite ? orchestrator.state.personas.find(p => p.id === invite.userId) : null;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(renderEmployeeOnboardHtml(invite, user, orchestrator.state.entityName));
        return;
      }

      if (method === 'GET' && path === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          service: 'claimit-sprite',
          spriteId: orchestrator.state.spriteId,
          runningOnSprite: orchestrator.gateway.runningOnSprite,
          secretsOnSprite: 0,
          connectors: orchestrator.gateway.getStatusSnapshot().map(c => ({ id: c.id, mode: c.mode, match: c.match }))
        });
        return;
      }

      if (method === 'GET' && path === '/api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        res.write(`event: connected\ndata: ${JSON.stringify({ spriteId: orchestrator.state.spriteId, secretsOnSprite: 0 })}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      if (method === 'GET' && path === '/api/state') {
        sendJson(res, 200, await orchestrator.getWorkspaceSnapshot(actorId));
        return;
      }

      if (method === 'GET' && path === '/api/connectors') {
        await orchestrator.gateway.discoverAll();
        sendJson(res, 200, { runningOnSprite: orchestrator.gateway.runningOnSprite, secretsOnSprite: 0, connectors: orchestrator.gateway.getStatusSnapshot(), traces: orchestrator.gateway.getRecentTraces(30) });
        return;
      }
      if (method === 'POST' && path === '/api/connectors/refresh') {
        await orchestrator.gateway.discoverAll();
        broadcast('state_updated', { reason: 'connectors_refreshed' });
        sendJson(res, 200, { ok: true, runningOnSprite: orchestrator.gateway.runningOnSprite, secretsOnSprite: 0, connectors: orchestrator.gateway.getStatusSnapshot() });
        return;
      }
      const connTestMatch = path.match(/^\/api\/connectors\/([^/]+)\/test$/);
      if (method === 'POST' && connTestMatch) {
        sendJson(res, 200, await orchestrator.gateway.testConnection(decodeURIComponent(connTestMatch[1])));
        return;
      }

      // Enterprise Organization Bootstrap & Setup
      if (method === 'POST' && path === '/api/org/bootstrap') {
        sendJson(res, 200, await orchestrator.bootstrapOrganization(await readJson(req)));
        return;
      }
      if (method === 'POST' && path === '/api/setup') {
        sendJson(res, 200, await orchestrator.updateEnterpriseSetup(actorId, await readJson(req)));
        return;
      }
      if (method === 'POST' && path === '/api/setup/cost-centres') {
        sendJson(res, 200, await orchestrator.upsertCostCentre(actorId, await readJson(req)));
        return;
      }

      // People, RBAC Onboarding, Bulk Invite, Self-Onboarding & Addresses
      if (method === 'POST' && path === '/api/people/invite') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.inviteEmployee(actorId, { ...body, baseUrl: origin }));
        return;
      }
      if (method === 'POST' && path === '/api/people/invite-bulk') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.inviteEmployeesBulk(actorId, { ...body, baseUrl: origin }));
        return;
      }
      const onboardComplete = path.match(/^\/api\/onboard\/([^/]+)\/complete$/);
      if (method === 'POST' && onboardComplete) {
        sendJson(res, 200, await orchestrator.completeEmployeeOnboarding(decodeURIComponent(onboardComplete[1]), await readJson(req)));
        return;
      }
      if (method === 'POST' && path === '/api/addresses') {
        sendJson(res, 200, orchestrator.saveAddress(actorId, await readJson(req)));
        return;
      }
      const addrDelete = path.match(/^\/api\/addresses\/([^/]+)$/);
      if (method === 'DELETE' && addrDelete) {
        sendJson(res, 200, orchestrator.deleteAddress(actorId, decodeURIComponent(addrDelete[1])));
        return;
      }
      const roleMatch = path.match(/^\/api\/people\/([^/]+)\/roles$/);
      if (method === 'PATCH' && roleMatch) {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.updateUserRoles(actorId, decodeURIComponent(roleMatch[1]), body.roles));
        return;
      }
      if (method === 'POST' && path === '/api/people/delegations') {
        sendJson(res, 200, await orchestrator.createDelegation(actorId, await readJson(req)));
        return;
      }
      if (method === 'POST' && path === '/api/people/delegations/revoke') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.revokeDelegation(actorId, body.delegationId));
        return;
      }

      // Bank Profile & BEC Verification
      if (method === 'POST' && path === '/api/bank-profile') {
        sendJson(res, 200, await orchestrator.updateBankProfile(actorId, await readJson(req)));
        return;
      }
      if (method === 'POST' && path === '/api/bank-profile/verify') {
        const body = await readJson(req);
        sendJson(res, 200, orchestrator.verifyBankProfile(actorId, body.accountId));
        return;
      }

      // Transactional Email SLA Nudge Hygiene
      if (method === 'POST' && path === '/api/notifications/sla-nudge') {
        sendJson(res, 200, await orchestrator.sendSlaNudges(actorId));
        return;
      }

      // Demo Dataset Loader & Clean Workspace Reset
      if (method === 'POST' && path === '/api/demo/load') {
        sendJson(res, 200, await orchestrator.loadDemoDataset(actorId));
        return;
      }
      if (method === 'POST' && path === '/api/demo/reset') {
        sendJson(res, 200, await orchestrator.resetCleanWorkspace(actorId));
        return;
      }

      // File New Claim (Manual / Hybrid Composer) & Deepgram Spoken Policy Explainer
      if (method === 'POST' && path === '/api/claims') {
        sendJson(res, 200, await orchestrator.createNewClaim(actorId, await readJson(req)));
        return;
      }
      if (method === 'POST' && path === '/api/policy/explain-audio') {
        sendJson(res, 200, await orchestrator.explainPolicyAloud(actorId, await readJson(req)));
        return;
      }

      // Real Receipt File Upload & Agentic Intake
      if (method === 'POST' && path === '/api/claims/upload') {
        sendJson(res, 200, await orchestrator.uploadReceipts(actorId, await readJson(req)));
        return;
      }
      if (method === 'POST' && path === '/api/agent/chat') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.handleAgentChat(actorId, body.message, { activeClaimId: body.activeClaimId || null }));
        return;
      }
      if (method === 'POST' && path === '/api/agent/voice') {
        const ct = String(req.headers['content-type'] ?? '');
        const activeClaimId = url.searchParams.get('claimId') || null;
        if (ct.includes('application/json')) {
          const body = await readJson(req);
          const audioBuffer = body.audioBase64 ? Buffer.from(body.audioBase64, 'base64') : null;
          sendJson(res, 200, await orchestrator.processVoiceExpense(actorId, { claimId: body.claimId || activeClaimId, audioBuffer, mimeType: body.mimeType || 'audio/webm', transcript: body.transcript || '' }));
        } else {
          const audioBuffer = await readBody(req);
          sendJson(res, 200, await orchestrator.processVoiceExpense(actorId, { claimId: activeClaimId, audioBuffer, mimeType: ct || 'audio/webm', transcript: url.searchParams.get('fallbackTranscript') || '' }));
        }
        return;
      }

      // Box Connector Actions
      if (method === 'POST' && path === '/api/connectors/box/ingest') {
        sendJson(res, 200, await orchestrator.ingestFromBox(actorId));
        return;
      }
      if (method === 'POST' && path === '/api/connectors/box/sync-policy') {
        sendJson(res, 200, await orchestrator.box.syncPolicyDocument());
        return;
      }

      // Claims Operations
      if (method === 'POST' && path === '/api/claims/sample-trip') {
        sendJson(res, 200, await orchestrator.createSampleTripDraft(actorId));
        return;
      }
      if (method === 'POST' && path === '/api/claims/fraud-stress-test') {
        sendJson(res, 200, await orchestrator.createFraudStressTestClaim(actorId));
        return;
      }
      const policyCheckMatch = path.match(/^\/api\/claims\/([^/]+)\/policy-check$/);
      if (method === 'POST' && policyCheckMatch) {
        sendJson(res, 200, await orchestrator.checkDraftPolicy(actorId, decodeURIComponent(policyCheckMatch[1])));
        return;
      }
      const lineMatch = path.match(/^\/api\/claims\/([^/]+)\/line$/);
      if (method === 'PATCH' && lineMatch) {
        sendJson(res, 200, await orchestrator.updateDraftLine(actorId, decodeURIComponent(lineMatch[1]), await readJson(req)));
        return;
      }
      const addLineMatch = path.match(/^\/api\/claims\/([^/]+)\/lines$/);
      if (method === 'POST' && addLineMatch) {
        sendJson(res, 200, await orchestrator.addDraftLine(actorId, decodeURIComponent(addLineMatch[1]), await readJson(req)));
        return;
      }
      const delLineMatch = path.match(/^\/api\/claims\/([^/]+)\/lines\/([^/]+)$/);
      if (method === 'DELETE' && delLineMatch) {
        sendJson(res, 200, await orchestrator.deleteDraftLine(actorId, decodeURIComponent(delLineMatch[1]), decodeURIComponent(delLineMatch[2])));
        return;
      }
      const delRcptMatch = path.match(/^\/api\/claims\/([^/]+)\/receipts\/([^/]+)$/);
      if (method === 'DELETE' && delRcptMatch) {
        sendJson(res, 200, await orchestrator.removeDraftReceipt(actorId, decodeURIComponent(delRcptMatch[1]), decodeURIComponent(delRcptMatch[2])));
        return;
      }
      const mergeMatch = path.match(/^\/api\/claims\/([^/]+)\/merge$/);
      if (method === 'POST' && mergeMatch) {
        sendJson(res, 200, await orchestrator.mergeClaimPacket(actorId, decodeURIComponent(mergeMatch[1]), await readJson(req)));
        return;
      }
      const reorderMatch = path.match(/^\/api\/claims\/([^/]+)\/reorder$/);
      if (method === 'POST' && reorderMatch) {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.reorderClaimReceipts(decodeURIComponent(reorderMatch[1]), body.fromIndex, body.toIndex));
        return;
      }
      const pdfMatch = path.match(/^\/api\/claims\/([^/]+)\/packet\.pdf$/);
      if (method === 'GET' && pdfMatch) {
        const claimId = decodeURIComponent(pdfMatch[1]);
        let bytes = db.readPacketPdf(claimId);
        if (!bytes) { await orchestrator.mergeClaimPacket(actorId, claimId); bytes = db.readPacketPdf(claimId); }
        if (!bytes) { sendJson(res, 404, { error: 'Packet PDF not found.' }); return; }
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="claimIT-Packet-${claimId}.pdf"`, 'Cache-Control': 'no-store' }).end(bytes);
        return;
      }
      const submitMatch = path.match(/^\/api\/claims\/([^/]+)\/submit$/);
      if (method === 'POST' && submitMatch) {
        sendJson(res, 200, await orchestrator.submitClaim(actorId, decodeURIComponent(submitMatch[1]), await readJson(req)));
        return;
      }
      const decideMatch = path.match(/^\/api\/claims\/([^/]+)\/decide$/);
      if (method === 'POST' && decideMatch) {
        sendJson(res, 200, await orchestrator.decideClaim(actorId, decodeURIComponent(decideMatch[1]), await readJson(req)));
        return;
      }
      const briefMatch = path.match(/^\/api\/claims\/([^/]+)\/brief-audio$/);
      if (method === 'POST' && briefMatch) {
        sendJson(res, 200, await orchestrator.generateSpokenApprovalBrief(actorId, decodeURIComponent(briefMatch[1])));
        return;
      }

      // Finance Batches & Legal Governance
      if (method === 'POST' && path === '/api/finance/batch') {
        sendJson(res, 200, await orchestrator.createFinanceBatch(actorId, await readJson(req)));
        return;
      }
      const disburseMatch = path.match(/^\/api\/finance\/batches\/([^/]+)\/disburse$/);
      if (method === 'POST' && disburseMatch) {
        sendJson(res, 200, await orchestrator.markBatchDisbursed(actorId, decodeURIComponent(disburseMatch[1])));
        return;
      }
      const exportMatch = path.match(/^\/api\/finance\/export\/([^/]+)\/(csv|bacs|sepa)$/);
      if (method === 'GET' && exportMatch) {
        const file = orchestrator.exportBatchFile(actorId, decodeURIComponent(exportMatch[1]), exportMatch[2]);
        res.writeHead(200, { 'Content-Type': file.contentType, 'Content-Disposition': `attachment; filename="${file.filename}"`, 'X-ClaimIT-Checksum': file.checksum }).end(file.content);
        return;
      }
      if (method === 'POST' && path === '/api/legal/holds') {
        sendJson(res, 200, await orchestrator.placeHold(actorId, await readJson(req)));
        return;
      }
      if (method === 'POST' && path === '/api/legal/holds/release') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.releaseHold(actorId, body.holdId, body.releaseNote));
        return;
      }
      if (method === 'POST' && path === '/api/legal/gdpr-pseudonymize') {
        const body = await readJson(req);
        const actor = orchestrator.getActor(actorId);
        const out = pseudonymizeSubjectPii(orchestrator.state, actor, body.targetAccountId, { delegations: orchestrator.state.delegations });
        orchestrator.persist();
        broadcast('state_updated', { reason: 'gdpr_pseudonymized' });
        sendJson(res, 200, out);
        return;
      }
      if (method === 'POST' && path === '/api/legal/audit-pack') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.exportAuditPack(actorId, body.matterId));
        return;
      }
      if (method === 'POST' && path === '/api/checkpoints') {
        const body = await readJson(req);
        const cp = await orchestrator.checkpoints.createCheckpoint({ label: body.label || 'manual-checkpoint', triggerReason: body.reason || 'Operator-triggered Sprite disk checkpoint', actorId, claimsCount: orchestrator.state.claims.length, batchesCount: orchestrator.state.batches.length });
        broadcast('state_updated', { reason: 'checkpoint_created' });
        sendJson(res, 200, { ok: true, checkpoint: cp });
        return;
      }

      // External Guest Portal Invites & Submissions
      if (method === 'POST' && path === '/api/guests/invite') {
        const body = await readJson(req);
        const resInvite = await orchestrator.createGuestInvite(actorId, { ...body, baseUrl: origin });
        sendJson(res, 200, { ok: true, ...resInvite });
        return;
      }
      const guestSubmit = path.match(/^\/api\/guests\/([^/]+)\/submit$/);
      if (method === 'POST' && guestSubmit) {
        sendJson(res, 200, await orchestrator.submitGuestClaim(decodeURIComponent(guestSubmit[1]), await readJson(req)));
        return;
      }

      sendJson(res, 404, { error: `Route not found: ${method} ${path}` });
    } catch (err) {
      sendJson(res, 400, { error: err.message || 'Request failed.' });
    }
  });

  return { server, orchestrator, db };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const PORT = Number(process.env.PORT ?? 8080);
  const HOST = process.env.HOST ?? '0.0.0.0';
  const { server } = await createClaimITServer();
  server.listen(PORT, HOST, () => {
    console.log(`claimIT Enterprise Sprite running at http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}/`);
  });
}
