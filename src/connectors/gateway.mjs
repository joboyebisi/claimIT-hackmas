// Fly.io Sprites Zero-Secret Connector Gateway Client
// Discovers authorized connectors inside a Fly.io Sprite via `sprite-env connectors find <provider>`.
// Routes HTTP requests through Fly.io's internal gateway (http://sprite.internal/v1/gateway/...)
// WITHOUT EVER storing or attaching raw API keys or OAuth tokens on the Sprite.
// Transparently supports Guided Sandbox Mode when running locally or before a connector is enabled.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';

const execFileAsync = promisify(execFile);

export const CONNECTOR_CATALOG = Object.freeze([
  {
    id: 'box',
    displayName: 'Box',
    category: 'Document Vault & Policy',
    prizeBadge: 'Hack-mas Partner ($1,500)',
    envOverride: 'SPRITE_GATEWAY_BOX_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/box/default',
    role: 'Receipt Dropzone Watcher, Policy Vault, Evidence Packet Archive & Regulator Audit Rooms'
  },
  {
    id: 'pinecone',
    displayName: 'Pinecone',
    category: 'Vector Memory & Fraud Graph',
    prizeBadge: 'Hack-mas Partner (AirPods Pro 3)',
    envOverride: 'SPRITE_GATEWAY_PINECONE_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/pinecone/default',
    role: 'Semantic Syndicate Duplicate Detection, Policy RAG & Vendor GL Memory'
  },
  {
    id: 'deepgram',
    displayName: 'Deepgram',
    category: 'Voice Intelligence (STT/TTS)',
    prizeBadge: 'Hack-mas Partner (Startup Program)',
    envOverride: 'SPRITE_GATEWAY_DEEPGRAM_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/deepgram/default',
    role: 'Nova-3 Voice Expense Capture & Aura-2 Spoken Executive Approval Briefs'
  },
  {
    id: 'workos',
    displayName: 'WorkOS',
    category: 'Enterprise Auth & Directory Sync',
    prizeBadge: 'Hack-mas Partner (M5Stack)',
    envOverride: 'SPRITE_GATEWAY_WORKOS_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/workos/default',
    role: 'SSO AuthKit, Org-Chart Auto-Routing, Separation of Duties & Immutable Audit Logs'
  },
  {
    id: 'amazon_bedrock',
    displayName: 'AWS Amazon Bedrock',
    category: 'AWS Multimodal AI',
    prizeBadge: 'Native AWS Sprites Connector',
    envOverride: 'SPRITE_GATEWAY_BEDROCK_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/amazon_bedrock/default',
    role: 'Multimodal Receipt Vision, Invoice Extraction & Agent Reasoning (Zero AWS IAM keys on Sprite)'
  },
  {
    id: 's3',
    displayName: 'AWS S3 Compliance Vault',
    category: 'AWS Object Storage',
    prizeBadge: 'Native AWS Sprites Connector',
    envOverride: 'SPRITE_GATEWAY_S3_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/s3/default',
    role: '7-Year HMRC/IRS/SOX Immutable Evidence Packet, BACS/SEPA XML & Legal Hold Archive'
  },
  {
    id: 'agentmail',
    displayName: 'AgentMail',
    category: 'Email-to-Claim Inbox',
    prizeBadge: 'Community Connector',
    envOverride: 'SPRITE_GATEWAY_AGENTMAIL_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/agentmail/default',
    role: 'Forward receipts to your Sprite email inbox for autonomous claim drafting'
  },
  {
    id: 'stripe',
    displayName: 'Stripe',
    category: 'Payment Reconciliation',
    prizeBadge: 'Community Connector',
    envOverride: 'SPRITE_GATEWAY_STRIPE_URL',
    defaultGatewayHint: 'http://sprite.internal/v1/gateway/stripe/default',
    role: 'Read-only cross-check of submitted SaaS/vendor receipts against Stripe charges & invoices'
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

  /**
   * Probes `sprite-env connectors find <provider>` for every connector in the catalog.
   * Safe outside a Sprite (falls back cleanly to Guided Sandbox Mode).
   */
  async discoverAll() {
    const results = [];
    for (const entry of CONNECTOR_CATALOG) {
      const info = await this.discover(entry.id);
      results.push(info);
    }
    return results;
  }

  async discover(providerId) {
    const meta = CONNECTOR_CATALOG.find(c => c.id === providerId);
    if (!meta) {
      return { id: providerId, match: 'none', mode: 'SANDBOX_SIM', gatewayBaseUrl: null };
    }

    // 1. Optional explicit gateway URL override (still zero secrets on Sprite!)
    const envUrl = process.env[meta.envOverride]?.trim();
    if (envUrl) {
      const record = {
        ...meta,
        match: 'connected',
        mode: 'LIVE_GATEWAY',
        gatewayBaseUrl: envUrl.replace(/\/+$/, ''),
        secretsOnSprite: 0,
        checkedAt: new Date().toISOString()
      };
      this.statusCache.set(providerId, record);
      return record;
    }

    // 2. Native Fly.io Sprite discovery via `sprite-env connectors find <provider>`
    try {
      const { stdout } = await execFileAsync('sprite-env', ['connectors', 'find', providerId], {
        timeout: 2500
      });
      this.runningOnSprite = true;
      const parsed = JSON.parse(stdout.trim());
      if (parsed?.match === 'connected' && parsed?.connector?.gateway_base_url) {
        const record = {
          ...meta,
          match: 'connected',
          mode: 'LIVE_GATEWAY',
          gatewayBaseUrl: String(parsed.connector.gateway_base_url).replace(/\/+$/, ''),
          connectionId: parsed.connector.id ?? 'default',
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
        secretsOnSprite: 0,
        setupHint: `Enable "${providerId}" in Fly.io Dashboard → Sprites → Connectors and grant this Sprite access.`,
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
        secretsOnSprite: 0,
        setupHint: `Running in Guided Sandbox Mode. Deploy on a Fly.io Sprite & connect "${providerId}" in Fly.io Dashboard to switch automatically to LIVE_GATEWAY.`,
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

  /**
   * Sends an authenticated-by-gateway HTTP request if the connector is LIVE_GATEWAY.
   * NEVER attaches Authorization headers from the Sprite!
   * If in SANDBOX_SIM mode (or if live call fails cleanly), invokes `sandboxHandler` and logs trace.
   */
  async call(providerId, { method = 'GET', path = '/', headers = {}, body = undefined, summary = '', parseAs = 'json' } = {}, sandboxHandler = null) {
    const status = this.statusCache.get(providerId) ?? await this.discover(providerId);
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const started = Date.now();

    if (status.mode === 'LIVE_GATEWAY' && status.gatewayBaseUrl) {
      const url = `${status.gatewayBaseUrl}${cleanPath}`;
      // Strip any accidental auth headers — credentials MUST only be injected by Fly.io Gateway
      const safeHeaders = {};
      for (const [k, v] of Object.entries(headers)) {
        if (/^authorization$|^x-api-key$|^api-key$/i.test(k)) continue;
        safeHeaders[k] = v;
      }

      try {
        const res = await this.fetchImpl(url, {
          method,
          headers: safeHeaders,
          body
        });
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
          summary: `${summary || cleanPath} (gateway unreachable, falling back: ${err.message})`
        });
        if (!sandboxHandler) {
          return { ok: false, mode: 'LIVE_GATEWAY', statusCode: 502, error: err.message };
        }
      }
    }

    // Guided Sandbox Mode (mirrors exact Sprites Gateway URL shape & zero-secret invariant)
    const simUrl = `${status.defaultGatewayHint || `http://sprite.internal/v1/gateway/${providerId}/default`}${cleanPath}`;
    const data = sandboxHandler ? await sandboxHandler() : { simulated: true };
    const durationMs = Math.max(12, Date.now() - started);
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
