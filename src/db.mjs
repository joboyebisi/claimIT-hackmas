// Persistent SQLite (WAL) Authoritative Store for Fly.io Sprites
// Uses Node's built-in `node:sqlite` (zero native C++ compilation needed).
// Persists full workspace state, append-only claim events, live connector gateway traces,
// Sprite checkpoints, and binary merged PDF packets on the Sprite's persistent NVMe disk.

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export class SpriteDatabase {
  constructor(dbPath = process.env.CLAIMIT_DB_PATH || resolve('./data/claimit.sqlite')) {
    this.dbPath = dbPath;
    this.packetsDir = resolve(dirname(dbPath), 'packets');
    this.memoryPackets = new Map();
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
      mkdirSync(this.packetsDir, { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  initSchema() {
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA synchronous = NORMAL;');
    }
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workspace_kv (
        key        TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS claim_events (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        claim_id        TEXT NOT NULL,
        sequence        INTEGER NOT NULL,
        command_id      TEXT NOT NULL,
        actor_id        TEXT NOT NULL,
        event_type      TEXT NOT NULL,
        payload_json    TEXT NOT NULL,
        created_at      TEXT NOT NULL,
        UNIQUE (claim_id, sequence),
        UNIQUE (claim_id, command_id)
      );

      CREATE TABLE IF NOT EXISTS connector_traces (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        trace_id        TEXT NOT NULL UNIQUE,
        provider        TEXT NOT NULL,
        mode            TEXT NOT NULL,
        method          TEXT NOT NULL,
        gateway_url     TEXT NOT NULL,
        status_code     INTEGER NOT NULL,
        duration_ms     INTEGER NOT NULL,
        secret_on_sprite INTEGER NOT NULL DEFAULT 0,
        summary         TEXT NOT NULL,
        created_at      TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sprite_checkpoints (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        checkpoint_id   TEXT NOT NULL UNIQUE,
        label           TEXT NOT NULL,
        trigger_reason  TEXT NOT NULL,
        actor_id        TEXT NOT NULL,
        mode            TEXT NOT NULL,
        claims_count    INTEGER NOT NULL,
        batches_count   INTEGER NOT NULL,
        created_at      TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_log (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_id        TEXT NOT NULL,
        surface         TEXT NOT NULL,
        action_name     TEXT NOT NULL,
        resource_id     TEXT,
        outcome         TEXT NOT NULL,
        detail          TEXT,
        created_at      TEXT NOT NULL
      );
    `);
  }

  loadWorkspaceState() {
    const row = this.db.prepare('SELECT value_json FROM workspace_kv WHERE key = ?').get('state:v1');
    if (!row) return null;
    try {
      return JSON.parse(row.value_json);
    } catch {
      return null;
    }
  }

  saveWorkspaceState(state) {
    const now = new Date().toISOString();
    // Strip raw Uint8Array PDF buffers before JSON serialization (persisted separately on disk)
    const serializable = {
      ...state,
      claims: (state.claims ?? []).map(c => ({
        ...c,
        receipts: (c.receipts ?? []).map(r => {
          const { pdfBytes, rawBytes, ...rest } = r;
          return rest;
        }),
        mergedPacket: c.mergedPacket
          ? {
              filename: c.mergedPacket.filename,
              totalPages: c.mergedPacket.totalPages,
              coverPage: c.mergedPacket.coverPage,
              checksum: c.mergedPacket.checksum,
              diskPath: c.mergedPacket.diskPath ?? null,
              boxFileId: c.mergedPacket.boxFileId ?? null,
              s3Key: c.mergedPacket.s3Key ?? null,
              pageMapEntries: c.mergedPacket.pageMap instanceof Map
                ? [...c.mergedPacket.pageMap.entries()]
                : (c.mergedPacket.pageMapEntries ?? [])
            }
          : null
      }))
    };

    this.db.prepare(`
      INSERT INTO workspace_kv (key, value_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
    `).run('state:v1', JSON.stringify(serializable), now);

    // Sync any new claim events into the append-only claim_events table
    const insertEv = this.db.prepare(`
      INSERT OR IGNORE INTO claim_events (claim_id, sequence, command_id, actor_id, event_type, payload_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const claim of state.claims ?? []) {
      for (const ev of claim.events ?? []) {
        insertEv.run(
          claim.id,
          ev.sequence ?? 0,
          ev.commandId ?? `${claim.id}:${ev.sequence}:${ev.type}`,
          ev.actorId ?? 'system',
          ev.type ?? 'event',
          JSON.stringify(ev.payload ?? {}),
          ev.at ?? now
        );
      }
    }
  }

  savePacketPdf(claimId, pdfBytes) {
    if (!pdfBytes) return null;
    const buf = Buffer.from(pdfBytes);
    const safeId = String(claimId).replace(/[^A-Za-z0-9_-]/g, '_');
    this.memoryPackets.set(safeId, buf);
    if (this.dbPath === ':memory:') return `memory://packets/${safeId}.pdf`;
    const filePath = join(this.packetsDir, `${safeId}.pdf`);
    writeFileSync(filePath, buf);
    return filePath;
  }

  readPacketPdf(claimId) {
    const safeId = String(claimId).replace(/[^A-Za-z0-9_-]/g, '_');
    if (this.memoryPackets.has(safeId)) return this.memoryPackets.get(safeId);
    if (this.dbPath === ':memory:') return null;
    const filePath = join(this.packetsDir, `${safeId}.pdf`);
    if (!existsSync(filePath)) return null;
    return readFileSync(filePath);
  }

  recordConnectorTrace(trace) {
    this.db.prepare(`
      INSERT OR REPLACE INTO connector_traces
        (trace_id, provider, mode, method, gateway_url, status_code, duration_ms, secret_on_sprite, summary, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      trace.traceId,
      trace.provider,
      trace.mode,
      trace.method,
      trace.gatewayUrl,
      trace.statusCode ?? 200,
      trace.durationMs ?? 0,
      trace.summary ?? '',
      trace.createdAt ?? new Date().toISOString()
    );
  }

  listConnectorTraces(limit = 50) {
    return this.db.prepare(`
      SELECT trace_id AS traceId, provider, mode, method, gateway_url AS gatewayUrl,
             status_code AS statusCode, duration_ms AS durationMs,
             secret_on_sprite AS secretOnSprite, summary, created_at AS createdAt
      FROM connector_traces
      ORDER BY id DESC
      LIMIT ?
    `).all(limit);
  }

  recordCheckpoint(cp) {
    this.db.prepare(`
      INSERT OR REPLACE INTO sprite_checkpoints
        (checkpoint_id, label, trigger_reason, actor_id, mode, claims_count, batches_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      cp.checkpointId,
      cp.label,
      cp.triggerReason,
      cp.actorId,
      cp.mode,
      cp.claimsCount ?? 0,
      cp.batchesCount ?? 0,
      cp.createdAt ?? new Date().toISOString()
    );
  }

  listCheckpoints(limit = 20) {
    return this.db.prepare(`
      SELECT checkpoint_id AS checkpointId, label, trigger_reason AS triggerReason,
             actor_id AS actorId, mode, claims_count AS claimsCount,
             batches_count AS batchesCount, created_at AS createdAt
      FROM sprite_checkpoints
      ORDER BY id DESC
      LIMIT ?
    `).all(limit);
  }

  recordAudit(entry) {
    this.db.prepare(`
      INSERT INTO audit_log (actor_id, surface, action_name, resource_id, outcome, detail, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      entry.actorId ?? 'system',
      entry.surface ?? 'sprite_agent',
      entry.actionName ?? 'action',
      entry.resourceId ?? null,
      entry.outcome ?? 'allowed',
      entry.detail ?? '',
      entry.createdAt ?? new Date().toISOString()
    );
  }

  listAuditLog(limit = 80) {
    return this.db.prepare(`
      SELECT id, actor_id AS actorId, surface, action_name AS actionName,
             resource_id AS resourceId, outcome, detail, created_at AS createdAt
      FROM audit_log
      ORDER BY id DESC
      LIMIT ?
    `).all(limit);
  }

  close() {
    this.db.close();
  }
}
