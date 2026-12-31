// claimIT Sprite — Native Fly.io Sprite HTTP + SSE Agent Server
// Supports real receipt uploads (PDF/JPG/PNG), Deepgram voice audio, Box vault, Pinecone memory, and WorkOS routing.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SpriteDatabase } from './db.mjs';
import { ClaimITAgentOrchestrator } from './agent/orchestrator.mjs';
import { renderGuestPortalHtml } from './guest-portal.mjs';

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
  ['/', ['public/index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['public/index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['public/style.css', 'text/css; charset=utf-8']],
  ['/app.mjs', ['public/app.mjs', 'text/javascript; charset=utf-8']],
  ['/logo.svg', ['docs/claimit-sprite-logo.svg', 'image/svg+xml']],
  ['/vendor/pdf-lib.esm.min.js', ['node_modules/pdf-lib/dist/pdf-lib.esm.min.js', 'text/javascript; charset=utf-8']]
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
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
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
        res.end(renderGuestPortalHtml(invite, claim));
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
        sendJson(res, 200, {
          runningOnSprite: orchestrator.gateway.runningOnSprite,
          secretsOnSprite: 0,
          connectors: orchestrator.gateway.getStatusSnapshot(),
          traces: orchestrator.gateway.getRecentTraces(30)
        });
        return;
      }

      // Real Receipt File Upload (PDF / JPG / PNG)
      if (method === 'POST' && path === '/api/claims/upload') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.uploadReceipts(actorId, body));
        return;
      }

      // Agent Chat & Voice Along the Journey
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
          sendJson(res, 200, await orchestrator.processVoiceExpense(actorId, {
            claimId: body.claimId || activeClaimId, audioBuffer, mimeType: body.mimeType || 'audio/webm', transcript: body.transcript || ''
          }));
        } else {
          const audioBuffer = await readBody(req);
          sendJson(res, 200, await orchestrator.processVoiceExpense(actorId, {
            claimId: activeClaimId, audioBuffer, mimeType: ct || 'audio/webm', transcript: url.searchParams.get('fallbackTranscript') || ''
          }));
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

      // Claims Endpoints
      if (method === 'POST' && path === '/api/claims/fraud-stress-test') {
        sendJson(res, 200, await orchestrator.createFraudStressTestClaim(actorId));
        return;
      }

      const lineMatch = path.match(/^\/api\/claims\/([^/]+)\/line$/);
      if (method === 'PATCH' && lineMatch) {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.updateDraftLine(actorId, decodeURIComponent(lineMatch[1]), body));
        return;
      }

      const mergeMatch = path.match(/^\/api\/claims\/([^/]+)\/merge$/);
      if (method === 'POST' && mergeMatch) {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.mergeClaimPacket(actorId, decodeURIComponent(mergeMatch[1]), body));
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
        if (!bytes) {
          await orchestrator.mergeClaimPacket(actorId, claimId);
          bytes = db.readPacketPdf(claimId);
        }
        if (!bytes) { sendJson(res, 404, { error: 'Packet PDF not found.' }); return; }
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="claimIT-Packet-${claimId}.pdf"`, 'Cache-Control': 'no-store' }).end(bytes);
        return;
      }

      const submitMatch = path.match(/^\/api\/claims\/([^/]+)\/submit$/);
      if (method === 'POST' && submitMatch) {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.submitClaim(actorId, decodeURIComponent(submitMatch[1]), body));
        return;
      }

      const decideMatch = path.match(/^\/api\/claims\/([^/]+)\/decide$/);
      if (method === 'POST' && decideMatch) {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.decideClaim(actorId, decodeURIComponent(decideMatch[1]), body));
        return;
      }

      const briefMatch = path.match(/^\/api\/claims\/([^/]+)\/brief-audio$/);
      if (method === 'POST' && briefMatch) {
        sendJson(res, 200, await orchestrator.generateSpokenApprovalBrief(actorId, decodeURIComponent(briefMatch[1])));
        return;
      }

      // Finance & Governance
      if (method === 'POST' && path === '/api/finance/batch') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.createFinanceBatch(actorId, body));
        return;
      }

      const exportMatch = path.match(/^\/api\/finance\/export\/([^/]+)\/(csv|bacs|sepa)$/);
      if (method === 'GET' && exportMatch) {
        const file = orchestrator.exportBatchFile(actorId, decodeURIComponent(exportMatch[1]), exportMatch[2]);
        res.writeHead(200, { 'Content-Type': file.contentType, 'Content-Disposition': `attachment; filename="${file.filename}"`, 'X-ClaimIT-Checksum': file.checksum }).end(file.content);
        return;
      }

      if (method === 'POST' && path === '/api/legal/holds') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.placeHold(actorId, body));
        return;
      }
      if (method === 'POST' && path === '/api/legal/audit-pack') {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.exportAuditPack(actorId, body.matterId));
        return;
      }
      if (method === 'POST' && path === '/api/checkpoints') {
        const body = await readJson(req);
        const cp = await orchestrator.checkpoints.createCheckpoint({
          label: body.label || 'manual-checkpoint', triggerReason: body.reason || 'Manual Fly.io Sprite checkpoint',
          actorId, claimsCount: orchestrator.state.claims.length, batchesCount: orchestrator.state.batches.length
        });
        broadcast('state_updated', { reason: 'checkpoint_created' });
        sendJson(res, 200, { ok: true, checkpoint: cp });
        return;
      }

      if (method === 'POST' && path === '/api/guests/invite') {
        const body = await readJson(req);
        sendJson(res, 200, { ok: true, invite: orchestrator.createGuestInvite(actorId, body) });
        return;
      }
      const guestSubmit = path.match(/^\/api\/guests\/([^/]+)\/submit$/);
      if (method === 'POST' && guestSubmit) {
        const body = await readJson(req);
        sendJson(res, 200, await orchestrator.submitGuestClaim(decodeURIComponent(guestSubmit[1]), body));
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
    console.log(`claimIT Sprite Agent running at http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}/`);
  });
}
