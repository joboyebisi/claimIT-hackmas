// Enterprise Legal, Compliance & Governance Engine for Fly.io Sprites
// Integrates cleanly with Box Regulator Audit Rooms, WorkOS Audit Logs, and Fly.io Sprite Checkpoints.

import { computeDeterministicChecksum } from './export.mjs';
import { formatMinorUnits } from './currency.mjs';
import { requirePermission } from './rbac.mjs';

export const RETENTION_PRESETS = Object.freeze({
  UK_HMRC: { code: 'UK_HMRC', label: 'UK HMRC Statutory (6 + 1 years)', days: 2555, law: 'Taxes Management Act 1970' },
  EU_VAT: { code: 'EU_VAT', label: 'EU VAT & Accounting (10 years)', days: 3650, law: 'EU VAT Directive 2006/112/EC' },
  US_IRS: { code: 'US_IRS', label: 'US IRS / SOX (7 years)', days: 2555, law: 'IRC §6001 & SOX §802' }
});

export function placeLegalHold(legalHolds = [], actor, input, options = {}) {
  requirePermission(actor, 'legal:hold', null, options);
  const matterId = String(input?.matterId ?? '').trim();
  const reason = String(input?.reason ?? '').trim();
  const scopeType = input?.scopeType === 'claim' ? 'claim' : 'custodian';
  const targetId = String(input?.targetId ?? '').trim();

  if (!matterId || !reason || !targetId) {
    throw new Error('Legal Hold requires a Matter ID, target custodian/claim ID, and legal reason.');
  }
  const hold = {
    holdId: `HOLD-${String(legalHolds.length + 1).padStart(3, '0')}`,
    matterId,
    scopeType,
    targetId,
    reason,
    placedBy: actor.id,
    placedAt: options.nowIso ?? new Date().toISOString(),
    status: 'active',
    releasedBy: null,
    releasedAt: null,
    releaseNote: null
  };
  return [...legalHolds, hold];
}

export function releaseLegalHold(legalHolds = [], actor, holdId, releaseNote, options = {}) {
  requirePermission(actor, 'legal:hold', null, options);
  if (!String(releaseNote ?? '').trim()) throw new Error('A formal release note is required to lift a Legal Hold.');
  const idx = legalHolds.findIndex(h => h.holdId === holdId);
  if (idx < 0) throw new Error(`Legal Hold "${holdId}" not found.`);
  const updated = {
    ...legalHolds[idx],
    status: 'released',
    releasedBy: actor.id,
    releasedAt: options.nowIso ?? new Date().toISOString(),
    releaseNote: releaseNote.trim()
  };
  return legalHolds.map((h, i) => (i === idx ? updated : h));
}

export function getActiveHoldsForTarget(legalHolds = [], accountId, claimId = null) {
  return (legalHolds ?? []).filter(h =>
    h.status === 'active' &&
    ((h.scopeType === 'custodian' && h.targetId === accountId) ||
      (claimId && h.scopeType === 'claim' && h.targetId === claimId))
  );
}

export function screenAntiBriberyCompliance(claims = [], thresholdMinor = 7500) {
  const highRiskKeywords = /government|ministry|official|regulator|tender|gift|vip|champagne|client dinner|hospitality/i;
  const findings = [];

  for (const claim of claims) {
    const lines = claim.submission?.lines ?? claim.draftData?.lines ?? [];
    for (const line of lines) {
      const text = `${line.description ?? ''} ${line.merchant ?? ''} ${line.exceptionReason ?? ''} ${claim.submission?.purpose ?? ''}`;
      const isHospitality = line.category === 'meals' && (line.reimbursementMinor ?? line.amountMinor ?? 0) >= thresholdMinor;
      const keywordHit = highRiskKeywords.test(text);

      if (isHospitality || keywordHit) {
        const hasAttendeeDeclaration = /\d+\s*(attendee|guest|client|person|people)|with\s+[A-Z]/i.test(text);
        findings.push({
          claimId: claim.id,
          lineId: line.id,
          claimantId: claim.claimantId,
          status: claim.status,
          amountFormatted: formatMinorUnits(line.reimbursementMinor ?? line.amountMinor ?? 0, claim.submission?.currency ?? line.currency ?? 'GBP'),
          riskLevel: keywordHit && !hasAttendeeDeclaration ? 'high' : 'review',
          regulation: 'UK Bribery Act / FCPA Hospitality Register',
          hasAttendeeDeclaration,
          detail: hasAttendeeDeclaration
            ? 'Hospitality threshold met; attendee justification recorded.'
            : 'Hospitality / client entertainment above GBP 75.00 without explicit external attendee & entity declaration.'
        });
      }
    }
  }
  return findings;
}

export function pseudonymizeSubjectPii(store, actor, targetAccountId, options = {}) {
  requirePermission(actor, 'legal:gdpr_dsar', null, options);
  if (!String(targetAccountId ?? '').trim()) throw new Error('Target account ID is required for GDPR pseudonymisation.');

  const activeHolds = getActiveHoldsForTarget(store.legalHolds ?? [], targetAccountId);
  if (activeHolds.length > 0) {
    throw new Error(
      `GDPR erasure/pseudonymisation blocked by active Legal Hold (${activeHolds.map(h => h.holdId).join(', ')} · Matter ${activeHolds[0].matterId}).`
    );
  }

  const pseudoId = `PSEUDO-${computeDeterministicChecksum(targetAccountId).slice(0, 8).toUpperCase()}`;
  let bankProfilePseudonymized = false;
  if (store.bankProfiles?.[targetAccountId]) {
    const old = store.bankProfiles[targetAccountId];
    store.bankProfiles[targetAccountId] = {
      ...old,
      legalName: `[Pseudonymised ${pseudoId}]`,
      email: `${pseudoId.toLowerCase()}@redacted.invalid`,
      address: '[Redacted — GDPR Art. 17]',
      bank: { rail: old.bank?.rail ?? 'redacted', accountHolderName: `[Pseudonymised ${pseudoId}]` },
      maskedSummary: 'Redacted (GDPR Art. 17 · Tax ledger preserved)',
      pseudonymizedAt: options.nowIso ?? new Date().toISOString(),
      pseudonymizedBy: actor.id
    };
    bankProfilePseudonymized = true;
  }

  const preservedClaims = (store.claims ?? []).filter(c => c.claimantId === targetAccountId).length;
  return {
    ok: true,
    targetAccountId,
    pseudoId,
    bankProfilePseudonymized,
    preservedLedgerClaims: preservedClaims,
    legalBasis: 'GDPR Art. 17(3)(b) — PII decoupled while immutable statutory tax records remain intact.'
  };
}

export function buildRegulatorAuditPack(store, actor, options = {}) {
  requirePermission(actor, 'audit:export_pack', null, options);
  const retention = RETENTION_PRESETS[store.retentionCode ?? 'UK_HMRC'] ?? RETENTION_PRESETS.UK_HMRC;

  const pack = {
    schema: 'claimit.sprite.audit-pack.v2',
    generatedAt: options.nowIso ?? new Date().toISOString(),
    generatedBy: actor.id,
    spriteId: store.spriteId ?? 'claimit-hackmas',
    entityId: store.entityId,
    infrastructure: 'Fly.io Sprite (Persistent Linux microVM · Zero API Keys on Disk · Sprites Connector Gateway)',
    retentionPolicy: retention,
    connectedProcessors: [
      'Fly.io Sprites (Hardware-Isolated Compute & Whole-Disk Checkpoints)',
      'Box (Receipt Dropzone, Policy Vault & Approved Evidence Archive via Connector Gateway)',
      'Deepgram (Voice STT/TTS via Connector Gateway)',
      'Pinecone (Semantic Fraud & Policy Memory via Connector Gateway)',
      'WorkOS (Org-Chart Routing & Immutable Audit Logs via Connector Gateway)'
    ],
    activePolicySnapshot: {
      policyVersion: store.policy?.policyVersion,
      baseCurrency: store.policy?.baseCurrency,
      policyDocUrl: store.policy?.policyDocUrl
    },
    legalHoldManifest: store.legalHolds ?? [],
    antiBriberyFindings: screenAntiBriberyCompliance(store.claims ?? []),
    claimLedgerSummary: (store.claims ?? []).map(c => ({
      claimId: c.id,
      claimType: c.claimType,
      status: c.status,
      reviewRevision: c.reviewRevision,
      payableId: c.payableId,
      totalMinor: c.submission?.totalMinor ?? 0,
      currency: c.submission?.currency ?? null,
      approverId: c.approverId ?? null,
      mergedPdfChecksum: c.mergedPacket?.checksum ?? null,
      boxFileId: c.mergedPacket?.boxFileId ?? null,
      eventCount: (c.events ?? []).length
    }))
  };

  const json = JSON.stringify(pack, null, 2);
  return {
    filename: `claimIT-AuditPack-${store.entityId}-${new Date().toISOString().slice(0, 10)}.json`,
    checksum: computeDeterministicChecksum(json),
    pack,
    json
  };
}
