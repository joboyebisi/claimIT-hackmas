// Fly.io Sprites Zero-Secret Connector Gateway Client
// Discovers authorized connectors inside a Fly.io Sprite via `sprite-env connectors find <provider>`.
// Routes HTTP requests through Fly.io's internal gateway WITHOUT EVER storing or sending raw API keys from the Sprite.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';

const execFileAsync = promisify(execFile);

export const CONNECTOR_CATALOG = Object.freeze([
  {
    id: 'box',
    displayName: 'Box',
    category: 'Document Vault & Policy',
    authKind: 'OAuth 2.0',
    envOverride: 'SPRITE_GATEWAY_BOX_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/box/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=box&sprite=claimit-hackmas',
    role: 'Import receipts from /ClaimIT/Inbox, sync company policy from /ClaimIT/Policies, auto-file approved PDF packets, and share Regulator Audit Rooms.'
  },
  {
    id: 'resend',
    displayName: 'Resend',
    category: 'Transactional Email',
    authKind: 'API Key (Off-Sprite)',
    envOverride: 'SPRITE_GATEWAY_RESEND_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/resend/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=resend&sprite=claimit-hackmas',
    role: 'Dispatches onboarding welcomes, approver notifications, 48h SLA nudges, BEC fraud alerts, external guest OTP links, and remittance notices.'
  },
  {
    id: 'deepgram',
    displayName: 'Deepgram',
    category: 'Voice Intelligence',
    authKind: 'API Key (Off-Sprite)',
    envOverride: 'SPRITE_GATEWAY_DEEPGRAM_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/deepgram/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=deepgram&sprite=claimit-hackmas',
    role: 'Voice context & expense capture along the submission journey (Nova-3) and 20-second Spoken Executive Approval Briefs (Aura-2).'
  },
  {
    id: 'pinecone',
    displayName: 'Pinecone',
    category: 'Semantic Memory & Fraud',
    authKind: 'API Key (Off-Sprite)',
    envOverride: 'SPRITE_GATEWAY_PINECONE_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/pinecone/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=pinecone&sprite=claimit-hackmas',
    role: 'Detects semantic duplicate receipts across employees, grounds policy answers with Box citations, and recalls recurring GL/split allocations.'
  },
  {
    id: 'workos',
    displayName: 'WorkOS',
    category: 'Directory Sync & Audit',
    authKind: 'Custom API (api.workos.com)',
    envOverride: 'SPRITE_GATEWAY_WORKOS_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/workos/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=custom_api&sprite=claimit-hackmas',
    role: 'Org-chart manager auto-routing, least-privilege RBAC group sync, Separation of Duties, and immutable compliance audit log streaming.'
  },
  {
    id: 'gemini',
    displayName: 'Google Gemini',
    category: 'Receipt Vision OCR',
    authKind: 'API Key (Off-Sprite)',
    envOverride: 'SPRITE_GATEWAY_GEMINI_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/gemini/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=gemini&sprite=claimit-hackmas',
    role: 'Optional multimodal vision OCR for photographed receipts and multi-page PDFs (falls back seamlessly to local pdf-lib extraction).'
  }
]);

export class SpriteConnectorGateway {
  constructor({ db = null, onTrace = null, fetchImpl = globalThis.fetch } = {}) {
    this.db = db;
    this.onTrace = onTrace;
    this.fetchImpl = fetchImpl;
    this.statusCache = new Map();
    this.traces = [];
    this.runningOnSprite = false;
  }

  async discoverAll() {
    const results = [];
    for (const entry of CONNECTOR_CATALOG) {
      results.push(await this.discover(entry.id));
    }
    return results;
  }

  async discover(providerId) {
    const meta = CONNECTOR_CATALOG.find(c => c.id === providerId);
    if (!meta) return { id: providerId, match: 'none', mode: 'SANDBOX_SIM', gatewayBaseUrl: null };

    const envUrl = process.env[meta.envOverride]?.trim();
    if (envUrl) {
      const record = {
        ...meta, match: 'connected', mode: 'LIVE_GATEWAY',
        gatewayBaseUrl: envUrl.replace(/\/+$/, ''), setupUrl: meta.defaultSetupUrl,
        secretsOnSprite: 0, checkedAt: new Date().toISOString()
      };
      this.statusCache.set(providerId, record);
      return record;
    }

    try {
      const { stdout } = await execFileAsync('sprite-env', ['connectors', 'find', providerId], { timeout: 2500 });
      this.runningOnSprite = true;
      const parsed = JSON.parse(stdout.trim());
      if (parsed?.match === 'connected' && parsed?.connector?.gateway_base_url) {
        const record = {
          ...meta, match: 'connected', mode: 'LIVE_GATEWAY',
          gatewayBaseUrl: String(parsed.connector.gateway_base_url).replace(/\/+$/, ''),
          connectionId: parsed.connector.id ?? 'default',
          setupUrl: parsed.setup_url ?? meta.defaultSetupUrl,
          secretsOnSprite: 0, checkedAt: new Date().toISOString()
        };
        this.statusCache.set(providerId, record);
        return record;
      }
      // For WorkOS (or any provider configured via Fly.io Custom API), inspect `connectors list` for matching upstream_host
      if (providerId === 'workos') {
        try {
          const { stdout: listOut } = await execFileAsync('sprite-env', ['connectors', 'list'], { timeout: 2500 });
          const listed = JSON.parse(listOut.trim());
          const matchConn = (listed?.connected || []).find(c => /workos/i.test(`${c.provider} ${c.display_name} ${c.upstream_host}`));
          if (matchConn?.gateway_base_url) {
            const record = {
              ...meta, match: 'connected', mode: 'LIVE_GATEWAY',
              gatewayBaseUrl: String(matchConn.gateway_base_url).replace(/\/+$/, ''),
              connectionId: matchConn.id ?? 'custom',
              setupUrl: meta.defaultSetupUrl,
              secretsOnSprite: 0, checkedAt: new Date().toISOString()
            };
            this.statusCache.set(providerId, record);
            return record;
          }
        } catch { /* ignore */ }
      }
      const record = {
        ...meta, match: parsed?.match ?? 'available', mode: 'SANDBOX_SIM',
        gatewayBaseUrl: null, setupUrl: parsed?.available?.[0]?.setup_url ?? meta.defaultSetupUrl,
        secretsOnSprite: 0, checkedAt: new Date().toISOString()
      };
      this.statusCache.set(providerId, record);
      return record;
    } catch {
      const record = {
        ...meta, match: 'sandbox', mode: 'SANDBOX_SIM',
        gatewayBaseUrl: null, setupUrl: meta.defaultSetupUrl,
        secretsOnSprite: 0, checkedAt: new Date().toISOString()
      };
      this.statusCache.set(providerId, record);
      return record;
    }
  }

  getStatusSnapshot() {
    return CONNECTOR_CATALOG.map(c => this.statusCache.get(c.id) ?? {
      ...c, match: 'sandbox', mode: 'SANDBOX_SIM', gatewayBaseUrl: null, setupUrl: c.defaultSetupUrl, secretsOnSprite: 0
    });
  }

  emitTrace({ provider, mode, method, gatewayUrl, statusCode, durationMs, summary }) {
    const trace = {
      traceId: `tr_${randomUUID().slice(0, 10)}`,
      provider, mode, method, gatewayUrl, statusCode, durationMs,
      secretOnSprite: 0, authHeaderSentBySprite: 'NONE',
      summary, createdAt: new Date().toISOString()
    };
    this.traces.unshift(trace);
    if (this.traces.length > 100) this.traces.length = 100;
    try { this.db?.recordConnectorTrace(trace); } catch { /* ignore */ }
    try { this.onTrace?.(trace); } catch { /* ignore */ }
    return trace;
  }

  getRecentTraces(limit = 40) {
    if (this.db) {
      const rows = this.db.listConnectorTraces(limit);
      if (rows.length > 0) return rows;
    }
    return this.traces.slice(0, limit);
  }

  async call(providerId, { method = 'GET', path = '/', headers = {}, body = undefined, summary = '', parseAs = 'json' } = {}, sandboxHandler = null) {
    const status = this.statusCache.get(providerId) ?? await this.discover(providerId);
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const started = Date.now();

    if (status.mode === 'LIVE_GATEWAY' && status.gatewayBaseUrl) {
      const url = `${status.gatewayBaseUrl}${cleanPath}`;
      const safeHeaders = {};
      for (const [k, v] of Object.entries(headers)) {
        if (/^authorization$|^x-api-key$|^api-key$|^x-goog-api-key$/i.test(k)) continue;
        safeHeaders[k] = v;
      }

      try {
        const res = await this.fetchImpl(url, { method, headers: safeHeaders, body });
        const durationMs = Date.now() - started;
        const trace = this.emitTrace({
          provider: providerId, mode: 'LIVE_GATEWAY', method, gatewayUrl: url,
          statusCode: res.status, durationMs, summary: summary || `${method} ${cleanPath}`
        });

        if (res.ok) {
          const data = parseAs === 'buffer'
            ? Buffer.from(await res.arrayBuffer())
            : parseAs === 'text' ? await res.text() : await res.json().catch(() => ({}));
          return { ok: true, mode: 'LIVE_GATEWAY', statusCode: res.status, data, trace };
        }
        const errText = await res.text().catch(() => '');
        if (!sandboxHandler) return { ok: false, mode: 'LIVE_GATEWAY', statusCode: res.status, error: errText.slice(0, 240), trace };
      } catch (err) {
        const durationMs = Date.now() - started;
        this.emitTrace({
          provider: providerId, mode: 'LIVE_GATEWAY', method, gatewayUrl: url,
          statusCode: 502, durationMs, summary: `${summary || cleanPath} (fallback: ${err.message})`
        });
        if (!sandboxHandler) return { ok: false, mode: 'LIVE_GATEWAY', statusCode: 502, error: err.message };
      }
    }

    const simUrl = `${status.defaultGatewayHint || `http://sprite.internal/v1/gateway/${providerId}/default`}${cleanPath}`;
    const data = sandboxHandler ? await sandboxHandler() : { simulated: true };
    const durationMs = Math.max(10, Date.now() - started);
    const trace = this.emitTrace({
      provider: providerId, mode: 'SANDBOX_SIM', method, gatewayUrl: simUrl,
      statusCode: 200, durationMs, summary: summary || `${method} ${cleanPath}`
    });
    return { ok: true, mode: 'SANDBOX_SIM', statusCode: 200, data, trace };
  }

  async testConnection(providerId) {
    await this.discover(providerId);
    const probes = {
      box: { method: 'GET', path: '/2.0/folders/0/items?limit=5', summary: 'Box live probe (GET /2.0/folders/0/items)' },
      resend: {
        method: 'POST', path: '/emails',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: 'claimIT Finance <onboarding@resend.dev>', to: ['delivered@resend.dev'], subject: 'claimIT Sprite Connector Health Check', text: 'Zero-secret Resend gateway verified from claimit-hackmas Sprite.' }),
        summary: 'Resend live probe (POST /emails -> delivered@resend.dev)'
      },
      deepgram: {
        method: 'POST', path: '/v1/speak?model=aura-2-thalia-en&encoding=linear16&container=wav',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'claimIT Deepgram connector live.' }),
        parseAs: 'buffer',
        summary: 'Deepgram Aura-2 live probe (POST /v1/speak)'
      },
      pinecone: { method: 'GET', path: '/indexes', summary: 'Pinecone live probe (GET /indexes)' },
      workos: { method: 'GET', path: '/organizations?limit=1', summary: 'WorkOS live probe (GET /organizations)' },
      gemini: { method: 'GET', path: '/v1beta/models', summary: 'Gemini live probe (GET /v1beta/models)' }
    };
    const probe = probes[providerId];
    if (!probe) throw new Error(`Unknown connector: ${providerId}`);
    const res = await this.call(providerId, probe, () => ({ provider: providerId, sandboxReady: true, message: 'Connect in Fly.io Dashboard to upgrade to LIVE_GATEWAY.' }));
    const status = this.statusCache.get(providerId);
    return { ok: res.ok, providerId, mode: res.mode, statusCode: res.statusCode, setupUrl: status?.setupUrl, secretsOnSprite: 0, trace: res.trace };
  }
}
