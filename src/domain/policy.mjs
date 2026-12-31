// Deterministic Policy Engine, Duplicate/Anomaly Detection & Approver Routing
// Policy verdicts are always computed in pure domain code — never delegated to an LLM.
// Policy documents are synced from Box Policy Vault (/ClaimIT/Policies) and indexed in Pinecone.

import { convertMinor, formatMinorUnits, getReferenceFxQuote, isKnownCurrency } from './currency.mjs';

export const DEFAULT_POLICY = Object.freeze({
  policyVersion: 'POL-2026.4',
  entityId: 'ENT-UK-01',
  baseCurrency: 'GBP',
  effectiveFrom: '2026-01-01',
  maxReceiptAgeDays: 90,
  receiptRequiredAboveMinor: 2500, // GBP 25.00
  highValueEscalationMinor: 150000, // GBP 1,500.00
  policyDocUrl: 'box:///ClaimIT/Policies/Global-Travel-and-Expense-Policy.md',
  disallowedCategories: ['personal_minibar', 'fines'],
  categories: {
    lodging: {
      label: 'Hotel & Lodging',
      glAccount: '6210-TRAVEL-HOTEL',
      ceilingMinor: 35000,
      ruleId: 'POL-LODGING-CAP',
      policyAnchor: '#lodging-limits'
    },
    meals: {
      label: 'Meals & Client Dining',
      glAccount: '6220-MEALS-CLIENT',
      ceilingMinor: 10000,
      ruleId: 'POL-MEAL-CAP',
      policyAnchor: '#meals-and-dining'
    },
    transport: {
      label: 'Ground Transport & Rail',
      glAccount: '6230-GROUND-TRANS',
      ceilingMinor: 15000,
      ruleId: 'POL-TRANSPORT-CAP',
      policyAnchor: '#ground-transport'
    },
    flights: {
      label: 'Airfare',
      glAccount: '6200-AIRFARE',
      ceilingMinor: 120000,
      ruleId: 'POL-AIRFARE-CAP',
      policyAnchor: '#airfare'
    },
    supplies: {
      label: 'Office & Event Supplies',
      glAccount: '6410-SUPPLIES',
      ceilingMinor: 20000,
      ruleId: 'POL-SUPPLIES-CAP',
      policyAnchor: '#supplies'
    },
    consulting: {
      label: 'Consulting & Advisory (AP)',
      glAccount: '7100-PROF-FEES',
      ceilingMinor: 2500000,
      ruleId: 'POL-INVOICE-CAP',
      policyAnchor: '#vendor-invoices'
    },
    software: {
      label: 'Software & Cloud Services (AP)',
      glAccount: '7200-CLOUD-SAAS',
      ceilingMinor: 2500000,
      ruleId: 'POL-INVOICE-CAP',
      policyAnchor: '#vendor-invoices'
    }
  }
});

export const DEFAULT_PURCHASE_ORDERS = Object.freeze({
  'PO-4410': {
    poNumber: 'PO-4410',
    vendorName: 'Northstar Cloud Advisory Ltd',
    vendorTaxId: 'GB-948271603',
    costCentre: 'ENG-PLAT',
    currency: 'GBP',
    approvedBudgetMinor: 600000,
    remainingMinor: 600000,
    ownerId: 'acct-samira',
    status: 'open'
  },
  'PO-4412': {
    poNumber: 'PO-4412',
    vendorName: 'Summit Event Production GmbH',
    vendorTaxId: 'DE-312904881',
    costCentre: 'OPS-UK',
    currency: 'EUR',
    approvedBudgetMinor: 250000,
    remainingMinor: 250000,
    ownerId: 'acct-maya',
    status: 'open'
  }
});

function daysBetweenIsoDates(dateStr, referenceDateStr) {
  if (!dateStr || !referenceDateStr) return null;
  const a = Date.parse(`${dateStr}T00:00:00Z`);
  const b = Date.parse(`${referenceDateStr}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.floor((b - a) / 86400000);
}

export function resolveApproverRoute(claimantId, costCentreConfig) {
  if (!costCentreConfig || !costCentreConfig.code) {
    return {
      ok: false,
      code: 'POL-MISSING-COST-CENTRE',
      message: 'A valid active cost centre is required for approval routing.'
    };
  }
  const { primaryApproverId, backupApproverId, slaHours = 48 } = costCentreConfig;
  if (primaryApproverId && primaryApproverId !== claimantId) {
    return {
      ok: true,
      approverId: primaryApproverId,
      usedBackup: false,
      costCentre: costCentreConfig.code,
      slaHours
    };
  }
  if (backupApproverId && backupApproverId !== claimantId) {
    return {
      ok: true,
      approverId: backupApproverId,
      usedBackup: true,
      reason: 'Primary approver matches claimant; automatically routed to independent backup approver.',
      costCentre: costCentreConfig.code,
      slaHours
    };
  }
  return {
    ok: false,
    code: 'POL-NO-INDEPENDENT-APPROVER',
    message: 'No independent approver is configured for this cost centre.'
  };
}

export function evaluatePolicy(submission, policy = DEFAULT_POLICY, context = {}) {
  const {
    referenceDate = new Date().toISOString().slice(0, 10),
    existingReceiptHashes = new Map(),
    existingTransactions = [],
    existingInvoices = [],
    purchaseOrders = DEFAULT_PURCHASE_ORDERS,
    claimId = null,
    claimantId = null,
    quotes = new Map()
  } = context;

  const docBase = policy.policyDocUrl ?? DEFAULT_POLICY.policyDocUrl;
  const hardBlockers = [];
  const softExceptions = [];
  const reviewerOnlySignals = [];

  if (!submission?.purpose || !submission.purpose.trim()) {
    hardBlockers.push({
      ruleId: 'POL-PURPOSE-REQUIRED',
      lineId: null,
      severity: 'hard',
      message: 'A business purpose is required before submission.',
      policyUrl: `${docBase}#submission-basics`
    });
  }

  const lines = Array.isArray(submission?.lines) ? submission.lines : [];
  if (lines.length === 0) {
    hardBlockers.push({
      ruleId: 'POL-LINES-REQUIRED',
      lineId: null,
      severity: 'hard',
      message: 'Add at least one expense line before submitting.',
      policyUrl: `${docBase}#submission-basics`
    });
  }

  const seenHashesInClaim = new Map();

  lines.forEach((line, index) => {
    const lineId = line.id ?? `line-${index + 1}`;
    const categoryKey = line.category ?? 'meals';
    const categoryRule = policy.categories[categoryKey];

    if (policy.disallowedCategories?.includes(categoryKey)) {
      hardBlockers.push({
        ruleId: 'POL-DISALLOWED-ITEM',
        lineId,
        severity: 'hard',
        message: `Category "${categoryKey}" is non-reimbursable under ${policy.policyVersion}. Remove or reclassify this line.`,
        policyUrl: `${docBase}#non-reimbursable`
      });
    }

    if (!isKnownCurrency(line.currency) || !Number.isSafeInteger(line.amountMinor) || line.amountMinor <= 0) {
      hardBlockers.push({
        ruleId: 'POL-INVALID-AMOUNT',
        lineId,
        severity: 'hard',
        message: `Line ${index + 1} requires a valid ISO 4217 currency and positive minor-unit amount.`,
        policyUrl: `${docBase}#currencies`
      });
      return;
    }

    let baseMinor = line.amountMinor;
    if (line.currency !== policy.baseCurrency) {
      const fx = quotes.get(index) ?? getReferenceFxQuote(line.currency, policy.baseCurrency, line.date || referenceDate);
      if (fx && fx.from === line.currency && fx.to === policy.baseCurrency) {
        baseMinor = convertMinor(line.amountMinor, line.currency, policy.baseCurrency, fx);
      } else {
        const directFx = getReferenceFxQuote(line.currency, policy.baseCurrency, line.date || referenceDate);
        if (directFx) {
          baseMinor = convertMinor(line.amountMinor, line.currency, policy.baseCurrency, directFx);
        } else {
          hardBlockers.push({
            ruleId: 'POL-MISSING-FX',
            lineId,
            severity: 'hard',
            message: `No finance-approved exchange rate found for ${line.currency} to ${policy.baseCurrency}.`,
            policyUrl: `${docBase}#fx-rates`
          });
          return;
        }
      }
    }

    const hasReceipt = typeof line.receiptId === 'string' && line.receiptId.trim().length > 0;
    const hasMissingReason = typeof line.missingReason === 'string' && line.missingReason.trim().length > 0;
    if (!hasReceipt && !hasMissingReason) {
      hardBlockers.push({
        ruleId: 'POL-EVIDENCE-REQUIRED',
        lineId,
        severity: 'hard',
        message: `Attach a receipt or provide a missing-receipt explanation for "${line.description || lineId}".`,
        policyUrl: `${docBase}#receipt-requirements`
      });
    } else if (!hasReceipt && baseMinor > policy.receiptRequiredAboveMinor) {
      softExceptions.push({
        ruleId: 'POL-RECEIPT-THRESHOLD',
        lineId,
        severity: 'soft',
        requiresExplanation: true,
        hasExplanation: hasMissingReason,
        explanation: line.missingReason?.trim() || '',
        message: `Missing receipt on ${formatMinorUnits(line.amountMinor, line.currency)} exceeds the ${formatMinorUnits(policy.receiptRequiredAboveMinor, policy.baseCurrency)} no-receipt limit.`,
        policyUrl: `${docBase}#missing-receipts`
      });
    }

    if (line.date) {
      const ageDays = daysBetweenIsoDates(line.date, referenceDate);
      if (ageDays !== null && ageDays > policy.maxReceiptAgeDays) {
        hardBlockers.push({
          ruleId: 'POL-RECEIPT-EXPIRED',
          lineId,
          severity: 'hard',
          message: `Expense date ${line.date} is ${ageDays} days old (limit: ${policy.maxReceiptAgeDays} days under ${policy.policyVersion}).`,
          policyUrl: `${docBase}#submission-window`
        });
      }
    }

    if (categoryRule && baseMinor > categoryRule.ceilingMinor) {
      const hasExplanation = typeof line.exceptionReason === 'string' && line.exceptionReason.trim().length > 0;
      softExceptions.push({
        ruleId: categoryRule.ruleId,
        lineId,
        severity: 'soft',
        requiresExplanation: true,
        hasExplanation,
        explanation: line.exceptionReason?.trim() || '',
        claimedFormatted: formatMinorUnits(line.amountMinor, line.currency),
        baseEquivalentFormatted: formatMinorUnits(baseMinor, policy.baseCurrency),
        limitFormatted: formatMinorUnits(categoryRule.ceilingMinor, policy.baseCurrency),
        message: `${categoryRule.label} (${formatMinorUnits(baseMinor, policy.baseCurrency)}) exceeds the ${formatMinorUnits(categoryRule.ceilingMinor, policy.baseCurrency)} policy limit.`,
        policyUrl: `${docBase}${categoryRule.policyAnchor ?? ''}`
      });
    }

    if (line.receiptSha256) {
      const existing = existingReceiptHashes.get(line.receiptSha256);
      if (existing && existing.claimId !== claimId) {
        softExceptions.push({
          ruleId: 'POL-DUPLICATE-RECEIPT',
          lineId,
          severity: 'soft',
          requiresExplanation: true,
          hasExplanation: Boolean(line.exceptionReason?.trim()),
          explanation: line.exceptionReason?.trim() || '',
          message: 'This exact receipt file matches an earlier submission in your organisation. Confirm why it is claimed again.',
          policyUrl: `${docBase}#duplicate-claims`
        });
        reviewerOnlySignals.push({
          ruleId: 'POL-DUPLICATE-RECEIPT',
          lineId,
          matchedClaimId: existing.claimId,
          sameClaimant: existing.ownerId === claimantId,
          detail: existing.ownerId === claimantId
            ? `Matches claimant's prior claim ${existing.claimId}.`
            : `Exact file hash matches another employee's claim (${existing.claimId}) — reviewer audit required.`
        });
      }
      if (seenHashesInClaim.has(line.receiptSha256) && !line.sharedFolio) {
        const prevLine = seenHashesInClaim.get(line.receiptSha256);
        softExceptions.push({
          ruleId: 'POL-SAME-RECEIPT-REUSED',
          lineId,
          severity: 'soft',
          requiresExplanation: false,
          hasExplanation: true,
          message: `Shares the same receipt hash as line ${prevLine}. Verify this is an intentional split expense.`,
          policyUrl: `${docBase}#split-receipts`
        });
      } else {
        seenHashesInClaim.set(line.receiptSha256, lineId);
      }
    }

    if (line.merchant && line.date) {
      const normMerchant = line.merchant.trim().toLowerCase();
      const fuzzyMatch = existingTransactions.find(tx =>
        tx.claimId !== claimId &&
        tx.merchant?.trim().toLowerCase() === normMerchant &&
        tx.date === line.date &&
        tx.amountMinor === line.amountMinor &&
        tx.currency === line.currency
      );
      if (fuzzyMatch) {
        softExceptions.push({
          ruleId: 'POL-FUZZY-DUPLICATE',
          lineId,
          severity: 'soft',
          requiresExplanation: true,
          hasExplanation: Boolean(line.exceptionReason?.trim()),
          explanation: line.exceptionReason?.trim() || '',
          message: `Potential duplicate: matching merchant, date (${line.date}), and amount (${formatMinorUnits(line.amountMinor, line.currency)}) found in prior records.`,
          policyUrl: `${docBase}#duplicate-claims`
        });
        reviewerOnlySignals.push({
          ruleId: 'POL-FUZZY-DUPLICATE',
          lineId,
          matchedClaimId: fuzzyMatch.claimId,
          sameClaimant: fuzzyMatch.ownerId === claimantId,
          detail: `Fuzzy match against claim ${fuzzyMatch.claimId} (${line.merchant}, ${line.date}).`
        });
      }
    }
  });

  let poMatch = null;
  if (submission?.claimType === 'invoice') {
    const inv = submission.invoiceMetadata ?? {};
    if (!inv.invoiceNumber || !String(inv.invoiceNumber).trim()) {
      hardBlockers.push({
        ruleId: 'POL-INVOICE-NUMBER-REQUIRED',
        lineId: null,
        severity: 'hard',
        message: 'Supplier invoice number is required for AP payment claims.',
        policyUrl: `${docBase}#vendor-invoices`
      });
    }
    if (!inv.vendorName?.trim() || !inv.vendorTaxId?.trim()) {
      hardBlockers.push({
        ruleId: 'POL-VENDOR-TAX-REQUIRED',
        lineId: null,
        severity: 'hard',
        message: 'Vendor legal name and Tax/VAT ID are required for AP compliance.',
        policyUrl: `${docBase}#vendor-invoices`
      });
    }
    if (!inv.dueDate?.trim()) {
      hardBlockers.push({
        ruleId: 'POL-DUE-DATE-REQUIRED',
        lineId: null,
        severity: 'hard',
        message: 'Invoice payment due date (e.g., Net 30) is required.',
        policyUrl: `${docBase}#vendor-invoices`
      });
    }

    if (inv.vendorTaxId?.trim() && inv.invoiceNumber?.trim()) {
      const dupInv = existingInvoices.find(
        x =>
          x.claimId !== claimId &&
          x.vendorTaxId?.trim().toLowerCase() === inv.vendorTaxId.trim().toLowerCase() &&
          x.invoiceNumber?.trim().toLowerCase() === inv.invoiceNumber.trim().toLowerCase()
      );
      if (dupInv) {
        hardBlockers.push({
          ruleId: 'POL-DUP-INVOICE',
          lineId: null,
          severity: 'hard',
          message: `Duplicate invoice detected: ${inv.invoiceNumber} for ${inv.vendorTaxId} was already submitted.`,
          policyUrl: `${docBase}#duplicate-invoices`
        });
      }
    }

    const linesSum = lines.reduce((acc, l) => acc + (Number.isSafeInteger(l.amountMinor) ? l.amountMinor : 0), 0);
    if (Number.isSafeInteger(inv.netMinor) && Number.isSafeInteger(inv.taxMinor) && Number.isSafeInteger(inv.grossMinor)) {
      if (inv.netMinor + inv.taxMinor !== inv.grossMinor || (linesSum > 0 && linesSum !== inv.grossMinor)) {
        hardBlockers.push({
          ruleId: 'POL-TAX-MATH-MISMATCH',
          lineId: null,
          severity: 'hard',
          message: `Invoice arithmetic mismatch: Net + Tax (${inv.netMinor + inv.taxMinor}) must equal Gross (${inv.grossMinor}) and line total (${linesSum}).`,
          policyUrl: `${docBase}#tax-validation`
        });
      }
    }

    if (inv.poNumber?.trim()) {
      const po = purchaseOrders?.[inv.poNumber.trim()];
      if (!po) {
        softExceptions.push({
          ruleId: 'POL-PO-NOT-FOUND',
          lineId: null,
          severity: 'soft',
          requiresExplanation: true,
          hasExplanation: Boolean(inv.poVarianceReason?.trim()),
          explanation: inv.poVarianceReason?.trim() || '',
          message: `Referenced Purchase Order "${inv.poNumber}" was not found in the active PO registry.`,
          policyUrl: `${docBase}#po-matching`
        });
        poMatch = { matched: false, status: 'not_found', poNumber: inv.poNumber };
      } else {
        const gross = Number.isSafeInteger(inv.grossMinor) ? inv.grossMinor : linesSum;
        const withinBudget = gross <= po.remainingMinor;
        const hasTimesheetOrGrn = Boolean(inv.supportingDocAttached);
        poMatch = {
          matched: withinBudget,
          matchLevel: hasTimesheetOrGrn ? '3-way' : '2-way',
          poNumber: po.poNumber,
          poVendor: po.vendorName,
          poRemainingFormatted: formatMinorUnits(po.remainingMinor, po.currency),
          invoiceGrossFormatted: formatMinorUnits(gross, po.currency),
          status: withinBudget ? (hasTimesheetOrGrn ? 'matched_3way' : 'matched_2way') : 'over_budget'
        };
        if (!withinBudget) {
          softExceptions.push({
            ruleId: 'POL-PO-VARIANCE',
            lineId: null,
            severity: 'soft',
            requiresExplanation: true,
            hasExplanation: Boolean(inv.poVarianceReason?.trim()),
            explanation: inv.poVarianceReason?.trim() || '',
            message: `Invoice gross (${formatMinorUnits(gross, po.currency)}) exceeds ${po.poNumber} remaining balance (${formatMinorUnits(po.remainingMinor, po.currency)}).`,
            policyUrl: `${docBase}#po-matching`
          });
        }
      }
    }
  }

  const unexplainedSoftExceptions = softExceptions.filter(ex => ex.requiresExplanation && !ex.hasExplanation);

  return {
    policyVersion: policy.policyVersion,
    policyDocUrl: docBase,
    evaluatedAt: referenceDate,
    canSubmit: hardBlockers.length === 0 && unexplainedSoftExceptions.length === 0,
    hardBlockers,
    softExceptions,
    unexplainedSoftExceptions,
    reviewerOnlySignals,
    poMatch
  };
}

export function getPolicyGuidanceForCategory(category, policy = DEFAULT_POLICY) {
  const key = String(category || '').trim().toLowerCase();
  const docBase = policy.policyDocUrl ?? DEFAULT_POLICY.policyDocUrl;
  const cat = policy.categories[key];
  if (!cat) {
    return {
      policyVersion: policy.policyVersion,
      found: false,
      availableCategories: Object.keys(policy.categories),
      maxReceiptAgeDays: policy.maxReceiptAgeDays,
      receiptRequiredAboveFormatted: formatMinorUnits(policy.receiptRequiredAboveMinor, policy.baseCurrency),
      policyUrl: docBase
    };
  }
  return {
    policyVersion: policy.policyVersion,
    found: true,
    category: key,
    label: cat.label,
    glAccount: cat.glAccount,
    ceilingMinor: cat.ceilingMinor,
    currency: policy.baseCurrency,
    ceilingFormatted: formatMinorUnits(cat.ceilingMinor, policy.baseCurrency),
    receiptRequiredAboveMinor: policy.receiptRequiredAboveMinor,
    receiptRequiredAboveFormatted: formatMinorUnits(policy.receiptRequiredAboveMinor, policy.baseCurrency),
    maxReceiptAgeDays: policy.maxReceiptAgeDays,
    ruleIds: [cat.ruleId, 'POL-RECEIPT-THRESHOLD', 'POL-RECEIPT-EXPIRED'],
    policyUrl: `${docBase}${cat.policyAnchor ?? ''}`
  };
}
