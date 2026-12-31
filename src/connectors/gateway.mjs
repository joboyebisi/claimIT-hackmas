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
    category: 'Receipt Dropzone & Approved Archive',
    prizeBadge: 'Hack-mas Partner ($1,500)',
    envOverride: 'SPRITE_GATEWAY_BOX_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/box/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=box&sprite=claimit-hackmas',
    role: 'Pull receipts from Box /ClaimIT/Inbox, sync company policy, and auto-file approved merged PDF packets back to Box.'
  },
  {
    id: 'deepgram',
    displayName: 'Deepgram',
    category: 'Voice Along the Journey',
    prizeBadge: 'Hack-mas Partner (Startup Program)',
    envOverride: 'SPRITE_GATEWAY_DEEPGRAM_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/deepgram/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=deepgram&sprite=claimit-hackmas',
    role: 'Narrate context onto uploaded receipts or dictate claims (Nova-3 STT) and listen to 20s Approval Briefs (Aura-2 TTS).'
  },
  {
    id: 'pinecone',
    displayName: 'Pinecone',
    category: 'Semantic Memory & Fraud Guard',
    prizeBadge: 'Hack-mas Partner (AirPods Pro 3)',
    envOverride: 'SPRITE_GATEWAY_PINECONE_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/pinecone/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=pinecone&sprite=claimit-hackmas',
    role: 'Catches semantic duplicate receipts across employees, grounds policy answers with citations, and remembers merchant GL splits.'
  },
  {
    id: 'workos',
    displayName: 'WorkOS',
    category: 'Org-Chart Routing & Audit',
    prizeBadge: 'Hack-mas Partner (M5Stack)',
    envOverride: 'SPRITE_GATEWAY_WORKOS_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/workos/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites',
    role: 'Routes claims to your independent manager (Separation of Duties) and streams tamper-evident compliance audit events.'
  },
  {
    id: 'gemini',
    displayName: 'Google Gemini',
    category: 'Optional Receipt Vision',
    prizeBadge: 'Optional Vision Connector',
    envOverride: 'SPRITE_GATEWAY_GEMINI_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/gemini/default',
    defaultSetupUrl: 'https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=gemini&sprite=claimit-hackmas',
    role: 'Optional multimodal vision OCR for uploaded receipt photos/PDFs (gracefully uses fast local pdf-lib extractor otherwise).'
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
        ...meta,
        match: 'connected',
        mode: 'LIVE_GATEWAY',
        gatewayBaseUrl: envUrl.replace(/\/+$/, ''),
        setupUrl: meta.defaultSetupUrl,
        secretsOnSprite: 0,
        checkedAt: new Date().toISOString()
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
          ...meta,
          match: 'connected',
          mode: 'LIVE_GATEWAY',
          gatewayBaseUrl: String(parsed.connector.gateway_base_url).replace(/\/+$/, ''),
          connectionId: parsed.connector.id ?? 'default',
          setupUrl: parsed.setup_url ?? meta.defaultSetupUrl,
          secretsOnSprite: 0,
          checkedAt: new Date().toISOString()
        };
        this.statusCache.set(providerId, record);
        return record;
      }
      const record = {
        ...meta,
        match: parsed?.match ?? 'available',
        mode: 'SANDBOX_SIM',
        gatewayBaseUrl: null,
        setupUrl: parsed?.available?.[0]?.setup_url ?? meta.defaultSetupUrl,
        secretsOnSprite: 0,
        setupHint: `Click "Connect in Fly.io" to authorize "${providerId}" for this Sprite — zero keys touch disk.`,
        checkedAt: new Date().toISOString()
      };
      this.statusCache.set(providerId, record);
      return record;
    } catch {
      const record = {
        ...meta,
        match: 'sandbox',
        mode: 'SANDBOX_SIM',
        gatewayBaseUrl: null,
        setupUrl: meta.defaultSetupUrl,
        secretsOnSprite: 0,
        setupHint: `Guided Sandbox Mode. Connect "${providerId}" in Fly.io Dashboard to switch automatically to LIVE_GATEWAY.`,
        checkedAt: new Date().toISOString()
      };
      this.statusCache.set(providerId, record);
      return record;
    }
  }

  getStatusSnapshot() {
    return CONNECTOR_CATALOG.map(c => this.statusCache.get(c.id) ?? {
      ...c,
      match: 'sandbox',
      mode: 'SANDBOX_SIM',
      gatewayBaseUrl: null,
      setupUrl: c.defaultSetupUrl,
      secretsOnSprite: 0
    });
  }

  emitTrace({ provider, mode, method, gatewayUrl, statusCode, durationMs, summary }) {
    const trace = {
      traceId: `tr_${randomUUID().slice(0, 10)}`,
      provider,
      mode,
      method,
      gatewayUrl,
      statusCode,
      durationMs,
      secretOnSprite: 0,
      authHeaderSentBySprite: 'NONE (Injected by Fly.io Gateway)',
      summary,
      createdAt: new Date().toISOString()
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
          provider: providerId,
          mode: 'LIVE_GATEWAY',
          method,
          gatewayUrl: url,
          statusCode: res.status,
          durationMs,
          summary: summary || `${method} ${cleanPath}`
        });

        if (res.ok) {
          const data = parseAs === 'buffer'
            ? Buffer.from(await res.arrayBuffer())
            : parseAs === 'text'
              ? await res.text()
              : await res.json().catch(() => ({}));
          return { ok: true, mode: 'LIVE_GATEWAY', statusCode: res.status, data, trace };
        }
        const errText = await res.text().catch(() => '');
        if (!sandboxHandler) {
          return { ok: false, mode: 'LIVE_GATEWAY', statusCode: res.status, error: errText.slice(0, 240), trace };
        }
      } catch (err) {
        const durationMs = Date.now() - started;
        this.emitTrace({
          provider: providerId,
          mode: 'LIVE_GATEWAY',
          method,
          gatewayUrl: url,
          statusCode: 502,
          durationMs,
          summary: `${summary || cleanPath} (fallback: ${err.message})`
        });
        if (!sandboxHandler) {
          return { ok: false, mode: 'LIVE_GATEWAY', statusCode: 502, error: err.message };
        }
      }
    }

    const simUrl = `${status.defaultGatewayHint || `http://sprite.internal/v1/gateway/${providerId}/default`}${cleanPath}`;
    const data = sandboxHandler ? await sandboxHandler() : { simulated: true };
    const durationMs = Math.max(10, Date.now() - started);
    const trace = this.emitTrace({
      provider: providerId,
      mode: 'SANDBOX_SIM',
      method,
      gatewayUrl: simUrl,
      statusCode: 200,
      durationMs,
      summary: summary || `${method} ${cleanPath}`
    });
    return { ok: true, mode: 'SANDBOX_SIM', statusCode: 200, data, trace };
  }
}
