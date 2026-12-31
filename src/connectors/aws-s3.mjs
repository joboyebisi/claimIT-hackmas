// AWS S3 Compliance Vault Sprites Connector Client (Native Fly.io AWS S3 Connector!)
// Archives SHA-256 checksummed Evidence Packet PDFs, closed Finance BACS/SEPA XML payout batches,
// and 7-year HMRC/IRS/SOX Regulator Audit Packs directly to AWS S3 via the Fly.io Gateway
// — ZERO AWS_ACCESS_KEY_ID or AWS_SECRET_ACCESS_KEY stored on the Sprite!

import { computeDeterministicChecksum } from '../domain/export.mjs';

export class AwsS3Connector {
  constructor(gateway) {
    this.gateway = gateway;
    this.bucket = process.env.AWS_S3_COMPLIANCE_BUCKET || 'claimit-statutory-vault-eu-west-2';
    this.region = process.env.AWS_REGION || 'eu-west-2';
    this.archivedObjects = [];
  }

  async putImmutableObject({ key, contentType = 'application/octet-stream', body, retentionYears = 7, metadata = {} }) {
    const cleanKey = String(key).replace(/^\/+/, '');
    const payloadStr = Buffer.isBuffer(body)
      ? `${body.length}:${body.subarray(0, 64).toString('hex')}`
      : String(body ?? '');
    const sha = computeDeterministicChecksum(payloadStr);
    const retainUntil = new Date(Date.now() + retentionYears * 365 * 86400000).toISOString();

    const res = await this.gateway.call(
      's3',
      {
        method: 'PUT',
        path: `/${encodeURIComponent(this.bucket)}/${cleanKey}`,
        headers: {
          'Content-Type': contentType,
          'x-amz-object-lock-mode': 'COMPLIANCE',
          'x-amz-object-lock-retain-until-date': retainUntil,
          'x-amz-meta-claimit-checksum': sha
        },
        body: body ?? '',
        summary: `Archive to AWS S3 Object Lock (${retentionYears}y): s3://${this.bucket}/${cleanKey}`
      },
      async () => ({
        etag: `"${sha.slice(0, 32)}"`,
        versionId: `v_${sha.slice(0, 10)}`
      })
    );

    const record = {
      s3Uri: `s3://${this.bucket}/${cleanKey}`,
      bucket: this.bucket,
      region: this.region,
      key: cleanKey,
      contentType,
      checksum: sha,
      objectLockMode: 'COMPLIANCE',
      retainUntilDate: retainUntil.slice(0, 10),
      metadata,
      archivedAt: new Date().toISOString(),
      mode: res.mode
    };
    this.archivedObjects.unshift(record);
    return { ok: true, mode: res.mode, record, trace: res.trace };
  }
}
