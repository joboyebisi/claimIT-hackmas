// Role-Based Access Control (RBAC) + Time-Bounded Delegation + Hard Separation of Duties
// Enforced across the Sprite Agent, REST API, WorkOS Directory Sync roles, and External Guest Portal.

export const ROLES = Object.freeze({
  employee: {
    id: 'employee',
    label: 'Employee',
    description: 'Create, merge receipts, dictate via voice, and submit own expense claims and internal invoice requests.',
    permissions: ['claim:create', 'claim:read_own', 'claim:submit', 'invoice:submit']
  },
  external_claimant: {
    id: 'external_claimant',
    label: 'External Guest / Vendor',
    description: 'Zero-seat single-invitation access via Magic Link + 6-digit OTP for visitor expenses or vendor invoices.',
    permissions: ['claim:create_scoped', 'claim:read_own', 'claim:submit']
  },
  approver: {
    id: 'approver',
    label: 'Budget Holder / Approver',
    description: 'Review assigned claims and invoices, listen to spoken Approval Briefs, approve/return/reject, and invite guests.',
    permissions: ['claim:read_assigned', 'claim:decide', 'guest:invite']
  },
  finance: {
    id: 'finance',
    label: 'Finance Ops / AP',
    description: 'Verify bank profiles, reserve & close export batches, export BACS/SEPA/CSV, archive to AWS S3 & Box, and reconcile.',
    permissions: ['claim:read_entity', 'claim:return_finance', 'claim:batch_export', 'claim:reconcile', 'invoice:three_way_match']
  },
  auditor: {
    id: 'auditor',
    label: 'Auditor (Read-Only)',
    description: 'Inspect immutable claim revisions, merged packets, Sprite checkpoints, and WorkOS/local audit logs.',
    permissions: ['claim:read_entity', 'audit:view', 'audit:export_pack']
  },
  legal: {
    id: 'legal',
    label: 'Legal & Compliance',
    description: 'Place/release Legal Holds, review UKBA/FCPA hospitality findings, run GDPR Art. 17 pseudonymisation, and spin up Box Audit Rooms.',
    permissions: ['claim:read_entity', 'audit:view', 'audit:export_pack', 'legal:hold', 'legal:gdpr_dsar', 'legal:anti_bribery']
  },
  admin: {
    id: 'admin',
    label: 'Platform & Connector Admin',
    description: 'Configure policies, cost centres, Fly.io Sprites connectors, WorkOS sync, and RBAC delegations.',
    permissions: ['admin:configure', 'rbac:manage', 'audit:view', 'audit:export_pack', 'guest:invite']
  }
});

export const ALL_PERMISSIONS = Object.freeze([
  'claim:create', 'claim:create_scoped', 'claim:read_own', 'claim:read_assigned', 'claim:read_entity',
  'claim:submit', 'claim:decide', 'claim:return_finance', 'claim:batch_export', 'claim:reconcile',
  'invoice:submit', 'invoice:three_way_match', 'guest:invite', 'rbac:manage', 'admin:configure',
  'audit:view', 'audit:export_pack', 'legal:hold', 'legal:gdpr_dsar', 'legal:anti_bribery'
]);

export function getEffectivePermissions(actor, delegations = [], nowIso = new Date().toISOString()) {
  const perms = new Set();
  const roles = Array.isArray(actor?.roles) ? actor.roles : [];
  for (const roleId of roles) {
    const def = ROLES[roleId];
    if (!def) continue;
    for (const p of def.permissions) perms.add(p);
  }
  const nowMs = Date.parse(nowIso);
  for (const d of delegations) {
    if (d.delegateId !== actor?.id || d.revoked) continue;
    const startMs = d.validFrom ? Date.parse(d.validFrom) : 0;
    const endMs = d.validUntil ? Date.parse(d.validUntil) : Number.POSITIVE_INFINITY;
    if (nowMs >= startMs && nowMs <= endMs) {
      const def = ROLES[d.role];
      if (def) for (const p of def.permissions) perms.add(p);
    }
  }
  return perms;
}

export function canAccess(actor, permission, resource = null, options = {}) {
  if (!actor || typeof actor.id !== 'string' || !actor.id.trim()) {
    return { allowed: false, reason: 'Authentication required.' };
  }
  const perms = getEffectivePermissions(actor, options.delegations, options.nowIso);
  if (!perms.has(permission)) {
    return { allowed: false, reason: `Missing required permission "${permission}".` };
  }

  if (resource) {
    if (permission === 'claim:submit' && resource.claimantId !== actor.id) {
      return { allowed: false, reason: 'Only the claim owner can submit this claim.' };
    }
    if (permission === 'claim:decide') {
      if (resource.claimantId === actor.id) {
        return { allowed: false, reason: 'Separation of duties: claimants cannot approve their own claims.' };
      }
      const isDirectApprover = resource.approverId === actor.id;
      const nowMs = Date.parse(options.nowIso ?? new Date().toISOString());
      const hasDelegationForApprover = (options.delegations ?? []).some(d => {
        if (d.revoked || d.delegateId !== actor.id || d.fromAccountId !== resource.approverId || d.role !== 'approver') {
          return false;
        }
        const startMs = d.validFrom ? Date.parse(d.validFrom) : 0;
        const endMs = d.validUntil ? Date.parse(d.validUntil) : Number.POSITIVE_INFINITY;
        return nowMs >= startMs && nowMs <= endMs;
      });
      if (!isDirectApprover && !hasDelegationForApprover) {
        return { allowed: false, reason: 'Only the assigned budget holder (or active delegate) can decide.' };
      }
    }
    if (['claim:return_finance', 'claim:batch_export', 'claim:reconcile'].includes(permission)) {
      if (resource.claimantId === actor.id || resource.decision?.actorId === actor.id) {
        return {
          allowed: false,
          reason: 'Separation of duties: finance actor must be independent of claimant and approver.'
        };
      }
    }
    if (permission === 'claim:read_own' && resource.claimantId !== actor.id && !perms.has('claim:read_entity')) {
      return { allowed: false, reason: 'Access denied to another user’s claim.' };
    }
  }
  return { allowed: true };
}

export function requirePermission(actor, permission, resource = null, options = {}) {
  const verdict = canAccess(actor, permission, resource, options);
  if (!verdict.allowed) throw new Error(verdict.reason);
}
