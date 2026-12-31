// Fly.io Sprite Whole-Disk Checkpoint Manager
// Triggers native Sprite filesystem checkpoints before high-stakes financial & legal milestones
// (Finance Batch closure, Legal Hold placement, Regulator Audit Pack generation).
// Falls back cleanly to SQLite-recorded logical checkpoints when running locally.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';

const execFileAsync = promisify(execFile);

export class SpriteCheckpointManager {
  constructor(db) {
    this.db = db;
  }

  async createCheckpoint({ label, triggerReason, actorId, claimsCount = 0, batchesCount = 0 }) {
    const checkpointId = `cp_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}_${randomUUID().slice(0, 6)}`;
    let mode = 'LOCAL_SNAPSHOT';

    try {
      await execFileAsync('sprite-env', ['checkpoints', 'create', '--comment', `${checkpointId}: ${label}`], {
        timeout: 4000
      });
      mode = 'SPRITE_DISK_CHECKPOINT';
    } catch {
      mode = 'LOCAL_SNAPSHOT';
    }

    const record = {
      checkpointId,
      label,
      triggerReason,
      actorId: actorId || 'system',
      mode,
      claimsCount,
      batchesCount,
      createdAt: new Date().toISOString()
    };

    try { this.db?.recordCheckpoint(record); } catch { /* ignore */ }
    return record;
  }

  list(limit = 20) {
    return this.db ? this.db.listCheckpoints(limit) : [];
  }
}
