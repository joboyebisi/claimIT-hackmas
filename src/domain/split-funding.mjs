// Multi-Grant & Cost-Centre Split Allocation Engine
// Penny-exact largest-remainder integer arithmetic + live budget burn impact tracking.

import { formatMinorUnits } from './currency.mjs';

export const DEFAULT_GRANTS_AND_BUDGETS = Object.freeze({
  'OPS-UK': {
    code: 'OPS-UK',
    name: 'Operations & Customer Delivery',
    type: 'department',
    currency: 'GBP',
    annualBudgetMinor: 2500000,
    spentMinor: 1420000,
    restricted: false
  },
  'ENG-PLAT': {
    code: 'ENG-PLAT',
    name: 'Platform Engineering',
    type: 'department',
    currency: 'GBP',
    annualBudgetMinor: 4000000,
    spentMinor: 1980000,
    restricted: false
  },
  'GRT-UKRI-402': {
    code: 'GRT-UKRI-402',
    name: 'UKRI AI & Cloud Systems Research Grant',
    type: 'research_grant',
    funder: 'UKRI / EPSRC',
    currency: 'GBP',
    annualBudgetMinor: 1200000,
    spentMinor: 485000,
    expiresOn: '2027-06-30',
    restricted: true,
    disallowedCategories: ['personal_minibar', 'fines']
  },
  'GRT-EU-HORIZON': {
    code: 'GRT-EU-HORIZON',
    name: 'Horizon Europe Joint Fellowship Fund',
    type: 'research_grant',
    funder: 'European Commission',
    currency: 'GBP',
    annualBudgetMinor: 850000,
    spentMinor: 310000,
    expiresOn: '2027-03-31',
    restricted: true,
    disallowedCategories: ['personal_minibar', 'fines']
  }
});

export function allocateSplitFunding(totalMinor, splits, currency = 'GBP') {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Total amount must be a positive integer in minor units.');
  }
  if (!Array.isArray(splits) || splits.length === 0) {
    throw new Error('At least one funding code is required.');
  }
  const pctSum = splits.reduce((sum, s) => sum + Number(s.percent || 0), 0);
  if (Math.round(pctSum * 100) !== 10000) {
    throw new Error(`Split percentages must total exactly 100% (currently ${pctSum}%).`);
  }

  const items = splits.map((s, idx) => {
    const bps = Math.round(Number(s.percent) * 100);
    if (bps <= 0) throw new Error(`Split for "${s.code}" must be greater than 0%.`);
    const exactNum = BigInt(totalMinor) * BigInt(bps);
    const floorAmt = Number(exactNum / 10000n);
    const remainder = Number(exactNum % 10000n);
    return { idx, code: s.code, percent: Number(s.percent), amountMinor: floorAmt, remainder };
  });

  const leftover = totalMinor - items.reduce((acc, x) => acc + x.amountMinor, 0);
  const byRemainder = [...items].sort((a, b) => b.remainder - a.remainder || a.idx - b.idx);
  for (let i = 0; i < leftover; i++) {
    byRemainder[i].amountMinor += 1;
  }

  return items.map(({ code, percent, amountMinor }) => ({
    code,
    percent,
    amountMinor,
    currency,
    formatted: formatMinorUnits(amountMinor, currency)
  }));
}

export function computeBudgetImpact(allocations, budgets = DEFAULT_GRANTS_AND_BUDGETS) {
  return allocations.map(alloc => {
    const b = budgets[alloc.code];
    if (!b) {
      return {
        ...alloc,
        known: false,
        status: 'unknown',
        message: `Budget code ${alloc.code} not tracked in live budget registry.`
      };
    }
    const afterMinor = b.spentMinor + alloc.amountMinor;
    const pctBefore = Math.round((b.spentMinor / b.annualBudgetMinor) * 1000) / 10;
    const pctAfter = Math.round((afterMinor / b.annualBudgetMinor) * 1000) / 10;
    const remainingAfterMinor = b.annualBudgetMinor - afterMinor;
    const overBudget = remainingAfterMinor < 0;

    return {
      ...alloc,
      known: true,
      name: b.name,
      type: b.type,
      funder: b.funder ?? null,
      annualBudgetFormatted: formatMinorUnits(b.annualBudgetMinor, b.currency),
      spentBeforeFormatted: formatMinorUnits(b.spentMinor, b.currency),
      remainingAfterFormatted: formatMinorUnits(Math.max(0, remainingAfterMinor), b.currency),
      pctBefore,
      pctAfter,
      overBudget,
      status: overBudget ? 'over_budget' : pctAfter >= 85 ? 'near_cap' : 'healthy'
    };
  });
}
