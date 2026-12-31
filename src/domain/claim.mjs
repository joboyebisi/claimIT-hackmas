// Authoritative Claim Lifecycle, Optimistic Concurrency, Event Sourcing,
// Multi-Currency Exact Totals, Separation of Duties & Atomic Batch Workflows.

import { convertMinor } from './currency.mjs';

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function requireCurrency(currency) {
  requireCondition(typeof currency === 'string' && /^[A-Z]{3}$/.test(currency), 'An uppercase three-letter currency code is required.');
}

function requireAmount(amountMinor) {
  requireCondition(Number.isSafeInteger(amountMinor) && amountMinor > 0, 'Each line requires a positive amount in minor units.');
}

function checkVersion(claim, expectedVersion) {
  requireCondition(claim.version === expectedVersion, 'Claim version conflict.');
}

function appendEvent(claim, type, actorId, payload, options = {}) {
  const events = Array.isArray(claim.events) ? claim.events : [];
  const nextSequence = claim.version + 1;
  const commandId = options.commandId ?? `${claim.id}:${nextSequence}:${type}`;
  const requestHash = options.requestHash ?? `${type}:${nextSequence}`;

  const existing = events.find(ev => ev.commandId === commandId);
  if (existing) {
    requireCondition(
      existing.actorId === actorId && existing.requestHash === requestHash,
      'Idempotency conflict: commandId already used with a different actor or payload.'
    );
    return { replayed: true, events };
  }

  const nextEvent = {
    sequence: nextSequence,
    commandId,
    requestHash,
    type,
    actorId,
    at: options.timestamp ?? new Date().toISOString(),
    payload
  };
  return { replayed: false, events: [...events, nextEvent] };
}

export function totalMinor(lines, currency = lines[0]?.currency) {
  if (lines.length === 0) return 0;
  requireCurrency(currency);
  return lines.reduce((total, line) => {
    requireCondition(line.currency === currency, 'Sum only amounts in the same currency.');
    requireAmount(line.amountMinor);
    const sum = total + line.amountMinor;
    requireCondition(Number.isSafeInteger(sum), 'Claim total is out of range.');
    return sum;
  }, 0);
}

export function createDraft(id, claimantId, options = {}) {
  requireCondition(hasText(id) && hasText(claimantId), 'Claim ID and claimant are required.');
  const now = options.timestamp ?? new Date().toISOString();
  const claimType = ['expense', 'invoice', 'external_expense'].includes(options.claimType)
    ? options.claimType
    : 'expense';
  return {
    id,
    claimantId,
    claimType,
    entityId: options.entityId ?? 'ENT-UK-01',
    costCentre: options.costCentre ?? '',
    status: 'draft',
    version: 0,
    reviewRevision: 0,
    batchId: null,
    payableId: null,
    mergedPacket: null,
    splitFunding: options.splitFunding ?? null,
    receipts: options.receipts ?? [],
    externalGuest: options.externalGuest ?? null,
    connectorRefs: options.connectorRefs ?? {},
    draftData: {
      purpose: options.purpose ?? '',
      reimbursementCurrency: options.reimbursementCurrency ?? 'GBP',
      invoiceMetadata: options.invoiceMetadata ?? null,
      lines: options.lines ?? [],
      lockedFields: {}
    },
    events: [
      {
        sequence: 0,
        commandId: `${id}:0:draftCreated`,
        requestHash: `draftCreated:${claimantId}:${claimType}`,
        type: 'draftCreated',
        actorId: claimantId,
        at: now,
        payload: { entityId: options.entityId ?? 'ENT-UK-01', claimType, source: options.source ?? 'ui' }
      }
    ]
  };
}

export function applyProposalToDraft(claim, actor, proposal) {
  requireCondition(actor.id === claim.claimantId, 'Only the claimant can update a draft.');
  requireCondition(['draft', 'changesRequested'].includes(claim.status), 'Claim is not editable.');
  requireCondition(proposal && hasText(proposal.field) && hasText(proposal.lineId), 'Valid proposal required.');

  const locked = claim.draftData?.lockedFields ?? {};
  const lockKey = `${proposal.lineId}:${proposal.field}`;
  if (locked[lockKey]) {
    return { applied: false, reason: 'Field is human-confirmed and locked against AI overwrites.', claim };
  }

  const lines = (claim.draftData?.lines ?? []).map(line => {
    if (line.id !== proposal.lineId) return line;
    return {
      ...line,
      [proposal.field]: proposal.value,
      provenance: {
        ...(line.provenance ?? {}),
        [proposal.field]: {
          proposalId: proposal.proposalId,
          receiptId: proposal.receiptId,
          page: proposal.page ?? 1,
          confidence: proposal.confidence ?? 'medium',
          evidenceQuote: proposal.evidenceQuote ?? '',
          modelVersion: proposal.modelVersion ?? 'sprite-extractor'
        }
      }
    };
  });

  return {
    applied: true,
    claim: { ...claim, draftData: { ...claim.draftData, lines } }
  };
}

export function confirmDraftField(claim, actor, lineId, field, value) {
  requireCondition(actor.id === claim.claimantId, 'Only the claimant can edit a draft.');
  requireCondition(['draft', 'changesRequested'].includes(claim.status), 'Claim is not editable.');
  const lockKey = `${lineId}:${field}`;
  const lines = (claim.draftData?.lines ?? []).map(line =>
    line.id === lineId ? { ...line, [field]: value } : line
  );
  return {
    ...claim,
    draftData: {
      ...claim.draftData,
      lines,
      lockedFields: {
        ...(claim.draftData?.lockedFields ?? {}),
        [lockKey]: { confirmedBy: actor.id, at: new Date().toISOString() }
      }
    }
  };
}

export function submit(claim, actor, expectedVersion, submission, route, quotes = new Map(), options = {}) {
  if (options.commandId && Array.isArray(claim.events)) {
    const existing = claim.events.find(ev => ev.commandId === options.commandId);
    if (existing) {
      requireCondition(
        existing.actorId === actor.id && existing.requestHash === (options.requestHash ?? `submit:${expectedVersion + 1}`),
        'Idempotency conflict: commandId already used with a different actor or payload.'
      );
      return claim;
    }
  }

  checkVersion(claim, expectedVersion);
  requireCondition(actor.id === claim.claimantId, 'Only the claimant can submit.');
  requireCondition(['draft', 'changesRequested'].includes(claim.status), 'Claim is not editable.');
  requireCondition(hasText(route?.approverId) && route.approverId !== actor.id, 'An independent approver is required.');
  requireCondition(
    hasText(submission.purpose) && hasText(submission.attestationVersion) && submission.attested === true,
    'Business purpose and attestation are required.'
  );
  requireCondition(Array.isArray(submission.lines) && submission.lines.length > 0, 'At least one expense line is required.');

  if (options.policyEvaluation) {
    requireCondition(
      options.policyEvaluation.hardBlockers.length === 0,
      `Hard policy blockers must be resolved before submission: ${options.policyEvaluation.hardBlockers.map(b => b.ruleId).join(', ')}`
    );
    requireCondition(
      options.policyEvaluation.unexplainedSoftExceptions.length === 0,
      'Explain all policy exceptions before submitting.'
    );
  }

  const currency = submission.reimbursementCurrency ?? submission.lines[0].currency;
  requireCurrency(currency);
  const lines = submission.lines.map((line, index) => {
    requireCurrency(line.currency);
    requireAmount(line.amountMinor);
    const quote = line.currency === currency ? undefined : quotes.get(index);
    const reimbursementMinor = convertMinor(line.amountMinor, line.currency, currency, quote);
    requireCondition(
      line.reviewed === true && (hasText(line.receiptId) || hasText(line.missingReason)),
      'Review each line and provide receipt evidence or an explanation.'
    );
    return {
      id: line.id ?? `line-${index + 1}`,
      description: line.description ?? '',
      merchant: line.merchant ?? '',
      category: line.category ?? 'meals',
      date: line.date ?? '',
      amountMinor: line.amountMinor,
      currency: line.currency,
      receiptId: line.receiptId,
      receiptPage: line.receiptPage ?? 1,
      mergedPage: line.mergedPage ?? line.receiptPage ?? 1,
      mergedRange: line.mergedRange ?? null,
      receiptSha256: line.receiptSha256,
      missingReason: line.missingReason,
      exceptionReason: line.exceptionReason,
      reimbursementMinor,
      exchangeRate: quote && { ...quote }
    };
  });

  const reimbursementTotal = totalMinor(
    lines.map(line => ({ currency, amountMinor: line.reimbursementMinor })).filter(l => l.amountMinor > 0),
    currency
  );
  requireCondition(reimbursementTotal > 0, 'The reimbursement total must be positive.');

  const nextRevision = claim.reviewRevision + 1;
  const payableId = `PAY-${claim.id}-R${nextRevision}`;
  const previousSubmission = claim.submission ? { ...claim.submission } : undefined;
  const { events } = appendEvent(
    claim,
    'submitted',
    actor.id,
    {
      reviewRevision: nextRevision,
      approverId: route.approverId,
      costCentre: route.costCentre ?? claim.costCentre ?? '',
      totalMinor: reimbursementTotal,
      currency,
      payableId,
      policyVersion: options.policyEvaluation?.policyVersion
    },
    options
  );

  const claimType = submission.claimType ?? claim.claimType ?? 'expense';
  return {
    ...claim,
    claimType,
    version: claim.version + 1,
    reviewRevision: nextRevision,
    status: 'pendingApproval',
    approverId: route.approverId,
    costCentre: route.costCentre ?? claim.costCentre ?? '',
    batchId: null,
    payableId,
    decision: undefined,
    previousSubmission,
    mergedPacket: submission.mergedPacket ?? claim.mergedPacket ?? null,
    submission: {
      claimType,
      reviewRevision: nextRevision,
      purpose: submission.purpose.trim(),
      costCentre: route.costCentre ?? claim.costCentre ?? '',
      attestationVersion: submission.attestationVersion,
      invoiceMetadata: submission.invoiceMetadata ? { ...submission.invoiceMetadata } : null,
      lines,
      totalMinor: reimbursementTotal,
      currency,
      policy: options.policyEvaluation ?? undefined
    },
    events
  };
}

const decisionStates = new Map([
  ['approve', 'approved'],
  ['requestChanges', 'changesRequested'],
  ['reject', 'rejected']
]);

export function decide(claim, actor, expectedVersion, decision, reason, options = {}) {
  checkVersion(claim, expectedVersion);
  requireCondition(claim.status === 'pendingApproval', 'Claim is not pending approval.');
  requireCondition(
    actor.id === claim.approverId && actor.id !== claim.claimantId && actor.roles?.includes('approver'),
    'The assigned approver must decide.'
  );
  requireCondition(decisionStates.has(decision), 'Unknown decision.');
  requireCondition(decision === 'approve' || hasText(reason), 'A reason is required.');

  const softExceptions = claim.submission?.policy?.softExceptions ?? [];
  if (decision === 'approve' && softExceptions.length > 0) {
    requireCondition(
      options.acknowledgeExceptions === true,
      'Soft policy exceptions must be explicitly acknowledged before approving.'
    );
  }

  const nextStatus = decisionStates.get(decision);
  const { events } = appendEvent(
    claim,
    `decision:${decision}`,
    actor.id,
    {
      reviewRevision: claim.reviewRevision,
      decision,
      reason: reason ?? '',
      flaggedLineIds: options.flaggedLineIds ?? [],
      acknowledgedExceptions: decision === 'approve' ? softExceptions.map(e => e.ruleId) : []
    },
    options
  );

  return {
    ...claim,
    version: claim.version + 1,
    status: nextStatus,
    decision: {
      actorId: actor.id,
      decision,
      reason,
      flaggedLineIds: options.flaggedLineIds ?? [],
      acknowledgedExceptions: decision === 'approve' ? softExceptions.map(e => e.ruleId) : [],
      reviewRevision: claim.reviewRevision
    },
    events
  };
}

function checkFinance(claim, actor, expectedVersion, requiredStates) {
  checkVersion(claim, expectedVersion);
  requireCondition(
    hasText(actor?.id) &&
      actor.roles?.includes('finance') &&
      actor.id !== claim.claimantId &&
      actor.id !== claim.decision?.actorId,
    'An independent finance actor is required.'
  );
  const allowed = Array.isArray(requiredStates) ? requiredStates : [requiredStates];
  requireCondition(allowed.includes(claim.status), 'Claim is not in the required finance state.');
}

export function returnForCorrection(claim, actor, expectedVersion, reason, options = {}) {
  checkFinance(claim, actor, expectedVersion, 'approved');
  requireCondition(!claim.batchId, 'Reserved claims cannot be returned for correction.');
  requireCondition(hasText(reason), 'A reason is required to return an approved claim.');
  const { events } = appendEvent(
    claim,
    'returnedByFinance',
    actor.id,
    { reason: reason.trim(), reviewRevision: claim.reviewRevision },
    options
  );
  return {
    ...claim,
    version: claim.version + 1,
    status: 'changesRequested',
    financeReturn: { actorId: actor.id, reason: reason.trim(), reviewRevision: claim.reviewRevision },
    events
  };
}

export function reserveForBatch(claim, actor, expectedVersion, batchId, options = {}) {
  checkFinance(claim, actor, expectedVersion, 'approved');
  requireCondition(hasText(batchId), 'A batch ID is required.');
  requireCondition(!claim.batchId, 'Claim is already reserved in a finance batch.');
  const { events } = appendEvent(
    claim,
    'batchReserved',
    actor.id,
    { batchId, payableId: claim.payableId ?? `PAY-${claim.id}-R${claim.reviewRevision}` },
    options
  );
  return {
    ...claim,
    version: claim.version + 1,
    status: 'batchReserved',
    batchId,
    payableId: claim.payableId ?? `PAY-${claim.id}-R${claim.reviewRevision}`,
    events
  };
}

export function releaseBatchReservation(claim, actor, expectedVersion, batchId, options = {}) {
  checkFinance(claim, actor, expectedVersion, 'batchReserved');
  requireCondition(claim.batchId === batchId, 'Batch ID mismatch when releasing reservation.');
  const { events } = appendEvent(claim, 'batchReservationReleased', actor.id, { batchId }, options);
  return { ...claim, version: claim.version + 1, status: 'approved', batchId: null, events };
}

export function createAndCloseBatch(batchId, entityId, payoutCurrency, claims, actor, supportedPayoutCurrencies = null) {
  requireCondition(hasText(batchId) && hasText(entityId), 'Batch ID and entity are required.');
  requireCurrency(payoutCurrency);
  requireCondition(Array.isArray(claims) && claims.length > 0, 'At least one approved claim is required.');
  if (supportedPayoutCurrencies && !supportedPayoutCurrencies.includes(payoutCurrency)) {
    throw new Error(`Payout currency ${payoutCurrency} is not supported by the configured ERP.`);
  }

  const reserved = [];
  try {
    for (const claim of claims) {
      requireCondition(
        claim.submission?.currency === payoutCurrency,
        `Claim ${claim.id} currency (${claim.submission?.currency}) does not match batch currency ${payoutCurrency}.`
      );
      reserved.push(reserveForBatch(claim, actor, claim.version, batchId));
    }
  } catch (error) {
    const rolledBack = reserved.map(c => releaseBatchReservation(c, actor, c.version, batchId));
    return {
      ok: false,
      error: error.message,
      batch: { batchId, entityId, payoutCurrency, status: 'cancelled', createdBy: actor.id, claimIds: [] },
      claims: rolledBack
    };
  }

  const totalBatchMinor = totalMinor(
    reserved.map(c => ({ currency: payoutCurrency, amountMinor: c.submission.totalMinor })),
    payoutCurrency
  );

  return {
    ok: true,
    batch: {
      batchId,
      entityId,
      payoutCurrency,
      status: 'closed',
      createdBy: actor.id,
      closedAt: new Date().toISOString(),
      claimIds: reserved.map(c => c.id),
      payables: reserved.map(c => ({
        claimId: c.id,
        reviewRevision: c.reviewRevision,
        payableId: c.payableId,
        amountMinor: c.submission.totalMinor,
        currency: payoutCurrency
      })),
      totalMinor: totalBatchMinor
    },
    claims: reserved
  };
}

export function recordImport(claim, actor, expectedVersion, batchId, importReference, options = {}) {
  checkFinance(claim, actor, expectedVersion, ['approved', 'batchReserved']);
  requireCondition(hasText(batchId) && hasText(importReference), 'Batch and import references are required.');
  if (claim.status === 'batchReserved') {
    requireCondition(claim.batchId === batchId, 'Import batch ID must match the reserved batch.');
  }
  const { events } = appendEvent(
    claim,
    'importConfirmed',
    actor.id,
    { batchId, reference: importReference, payableId: claim.payableId ?? `PAY-${claim.id}-R${claim.reviewRevision}` },
    options
  );
  return {
    ...claim,
    version: claim.version + 1,
    status: 'importConfirmed',
    batchId,
    payableId: claim.payableId ?? `PAY-${claim.id}-R${claim.reviewRevision}`,
    import: { actorId: actor.id, batchId, reference: importReference },
    events
  };
}

export function recordPaid(claim, actor, expectedVersion, payment, options = {}) {
  checkFinance(claim, actor, expectedVersion, ['importConfirmed', 'reconciliationRequired']);
  requireCondition(
    hasText(payment?.reference) &&
      payment.currency === claim.submission.currency &&
      payment.amountMinor === claim.submission.totalMinor,
    'Payment evidence must match the claim.'
  );
  const { events } = appendEvent(
    claim,
    'paid',
    actor.id,
    {
      reference: payment.reference,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      paidDate: payment.paidDate ?? new Date().toISOString().slice(0, 10)
    },
    options
  );
  return {
    ...claim,
    version: claim.version + 1,
    status: 'paid',
    reconciliation: undefined,
    payment: {
      actorId: actor.id,
      reference: payment.reference,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      paidDate: payment.paidDate ?? new Date().toISOString().slice(0, 10)
    },
    events
  };
}

export function reconcilePaymentEvidence(claim, actor, expectedVersion, payment, options = {}) {
  checkFinance(claim, actor, expectedVersion, ['importConfirmed', 'reconciliationRequired']);
  requireCondition(hasText(payment?.reference), 'ERP payment reference is required.');

  const exactCurrency = payment.currency === claim.submission.currency;
  const exactAmount = payment.amountMinor === claim.submission.totalMinor;

  if (exactCurrency && exactAmount) {
    return { matched: true, claim: recordPaid(claim, actor, expectedVersion, payment, options) };
  }

  const varianceMinor = exactCurrency ? payment.amountMinor - claim.submission.totalMinor : null;
  const reason = !exactCurrency
    ? `Currency mismatch: expected ${claim.submission.currency}, ERP reported ${payment.currency}.`
    : `Amount variance of ${varianceMinor} minor units (${payment.amountMinor} vs approved ${claim.submission.totalMinor}).`;

  const { events } = appendEvent(
    claim,
    'reconciliationRequired',
    actor.id,
    {
      reference: payment.reference,
      reportedCurrency: payment.currency,
      reportedAmountMinor: payment.amountMinor,
      expectedCurrency: claim.submission.currency,
      expectedAmountMinor: claim.submission.totalMinor,
      varianceMinor,
      reason
    },
    options
  );

  return {
    matched: false,
    varianceMinor,
    reason,
    claim: {
      ...claim,
      version: claim.version + 1,
      status: 'reconciliationRequired',
      reconciliation: {
        actorId: actor.id,
        reference: payment.reference,
        reportedCurrency: payment.currency,
        reportedAmountMinor: payment.amountMinor,
        varianceMinor,
        reason
      },
      events
    }
  };
}
