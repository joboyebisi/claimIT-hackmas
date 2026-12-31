// Formula-Injection-Safe, RFC 4180 Deterministic ERP CSV, UK BACS & SEPA ISO 20022 pain.001 Exporter

import { formatDecimalAmount } from './currency.mjs';
import { DEFAULT_POLICY } from './policy.mjs';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function neutralizeCsvCell(value) {
  const str = String(value ?? '');
  const safe = FORMULA_PREFIX.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function computeDeterministicChecksum(text) {
  let h1 = 0xcbf29ce484222325n;
  let h2 = 0x84222325cbf29ce4n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i++) {
    const ch = BigInt(text.charCodeAt(i));
    h1 = ((h1 ^ ch) * prime) & mask;
    h2 = ((h2 ^ (ch + BigInt(i))) * prime) & mask;
  }
  return `${h1.toString(16).padStart(16, '0')}${h2.toString(16).padStart(16, '0')}`;
}

export const ERP_CSV_COLUMNS = Object.freeze([
  'payable_id', 'batch_id', 'claim_id', 'claim_type', 'review_revision', 'line_id',
  'entity_id', 'erp_payee_id', 'cost_centre', 'expense_account', 'category',
  'receipt_date', 'purchase_currency', 'purchase_amount', 'reimbursement_currency',
  'reimbursement_amount', 'fx_reference', 'fx_effective_date', 'invoice_number',
  'po_number', 'vendor_tax_id', 'due_date', 'tax_amount', 'merged_pdf_checksum', 'purpose_summary'
]);

export function generateErpCsv(batch, claims, config = {}) {
  if (!batch || batch.status !== 'closed') {
    throw new Error('Only a closed finance batch can be exported to CSV.');
  }
  const payeeMappings = config.payeeMappings ?? {};
  const policy = config.policy ?? DEFAULT_POLICY;

  const rows = [ERP_CSV_COLUMNS.join(',')];
  const lineCountByClaim = new Map();

  for (const claim of claims) {
    if (!batch.claimIds.includes(claim.id)) continue;
    const erpPayeeId = payeeMappings[claim.claimantId] ?? `ERP-${claim.claimantId.toUpperCase()}`;
    const payableId = claim.payableId ?? `PAY-${claim.id}-R${claim.reviewRevision}`;
    const lines = claim.submission?.lines ?? [];
    lineCountByClaim.set(claim.id, lines.length);

    const inv = claim.submission?.invoiceMetadata ?? {};
    for (const line of lines) {
      const glAccount = policy.categories?.[line.category]?.glAccount ?? '6999-UNMAPPED';
      const cells = [
        payableId, batch.batchId, claim.id,
        claim.submission?.claimType ?? claim.claimType ?? 'expense',
        claim.reviewRevision, line.id,
        claim.entityId ?? batch.entityId, erpPayeeId,
        claim.submission.costCentre || claim.costCentre || 'UNASSIGNED',
        glAccount, line.category || 'general', line.date || '',
        line.currency, formatDecimalAmount(line.amountMinor, line.currency),
        claim.submission.currency, formatDecimalAmount(line.reimbursementMinor, claim.submission.currency),
        line.exchangeRate?.reference ?? 'SAME_CURRENCY', line.exchangeRate?.effectiveDate ?? '',
        inv.invoiceNumber ?? '', inv.poNumber ?? '', inv.vendorTaxId ?? '', inv.dueDate ?? '',
        Number.isSafeInteger(inv.taxMinor) ? formatDecimalAmount(inv.taxMinor, claim.submission.currency) : '',
        claim.mergedPacket?.checksum ?? '', claim.submission.purpose.slice(0, 80)
      ];
      rows.push(cells.map(neutralizeCsvCell).join(','));
    }
  }

  const csv = `${rows.join('\r\n')}\r\n`;
  return {
    filename: `claimit-${batch.batchId}-${batch.payoutCurrency}.csv`,
    batchId: batch.batchId,
    payoutCurrency: batch.payoutCurrency,
    claimCount: lineCountByClaim.size,
    rowCount: rows.length - 1,
    checksum: computeDeterministicChecksum(csv),
    csv
  };
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export function generateBacsPaymentFile(batch, claims, bankProfiles = {}) {
  if (!batch || batch.status !== 'closed') {
    throw new Error('Only a closed batch can generate a UK BACS payment file.');
  }
  const rows = ['sort_code,account_number,beneficiary_name,amount_gbp,payment_reference,payable_id'];
  let included = 0;

  for (const claim of claims) {
    if (!batch.claimIds.includes(claim.id)) continue;
    const profile = bankProfiles[claim.claimantId];
    if (!profile?.bank) throw new Error(`Missing verified bank details for ${claim.claimantId} (${claim.id}).`);
    if (profile.bankChangeAlert && !profile.verifiedByFinance) {
      throw new Error(`BEC Fraud Hold: ${profile.legalName} changed bank details — Finance must verify before BACS export.`);
    }
    if (profile.bank.rail !== 'uk_bacs') {
      throw new Error(`Claimant ${profile.legalName} uses ${profile.bank.rail} (use SEPA XML export for IBAN accounts).`);
    }
    const payableId = claim.payableId ?? `PAY-${claim.id}-R${claim.reviewRevision}`;
    const ref = `${claim.id} ${claim.submission?.invoiceMetadata?.invoiceNumber || 'EXPENSE'}`.slice(0, 18);
    rows.push([
      profile.bank.sortCode.replace(/-/g, ''),
      profile.bank.accountNumber,
      profile.bank.accountHolderName.slice(0, 18),
      formatDecimalAmount(claim.submission.totalMinor, claim.submission.currency),
      ref, payableId
    ].map(neutralizeCsvCell).join(','));
    included++;
  }

  const content = `${rows.join('\r\n')}\r\n`;
  return {
    filename: `claimit-BACS-${batch.batchId}.csv`,
    format: 'UK_BACS',
    paymentCount: included,
    checksum: computeDeterministicChecksum(content),
    content
  };
}

export function generateSepaPain001Xml(batch, claims, bankProfiles = {}, debtor = {}) {
  if (!batch || batch.status !== 'closed') {
    throw new Error('Only a closed batch can generate a SEPA pain.001 XML file.');
  }
  const debtorName = debtor.name ?? 'claimIT Enterprise Treasury';
  const debtorIban = debtor.iban ?? 'DE89370400440532013000';
  const debtorBic = debtor.bic ?? 'COBADEFFXXX';
  const createdAt = new Date().toISOString().slice(0, 19);
  const execDate = createdAt.slice(0, 10);

  const txXml = [];
  let sumMinor = 0;

  for (const claim of claims) {
    if (!batch.claimIds.includes(claim.id)) continue;
    const profile = bankProfiles[claim.claimantId];
    if (!profile?.bank) throw new Error(`Missing verified bank details for ${claim.claimantId} (${claim.id}).`);
    if (profile.bankChangeAlert && !profile.verifiedByFinance) {
      throw new Error(`BEC Fraud Hold: ${profile.legalName} changed bank details — Finance must verify before SEPA export.`);
    }
    const iban = profile.bank.iban ?? `GB29NWBK${profile.bank.sortCode.replace(/-/g, '')}${profile.bank.accountNumber}`;
    const amt = formatDecimalAmount(claim.submission.totalMinor, claim.submission.currency);
    const payableId = claim.payableId ?? `PAY-${claim.id}-R${claim.reviewRevision}`;
    sumMinor += claim.submission.totalMinor;

    txXml.push(`      <CdtTrfTxInf>
        <PmtId><EndToEndId>${escapeXml(payableId)}</EndToEndId></PmtId>
        <Amt><InstdAmt Ccy="${escapeXml(claim.submission.currency)}">${escapeXml(amt)}</InstdAmt></Amt>
        <Cdtr><Nm>${escapeXml(profile.bank.accountHolderName)}</Nm></Cdtr>
        <CdtrAcct><Id><IBAN>${escapeXml(iban)}</IBAN></Id></CdtrAcct>
        <RmtInf><Ustrd>${escapeXml(`${claim.id} ${claim.submission.purpose}`.slice(0, 140))}</Ustrd></RmtInf>
      </CdtTrfTxInf>`);
  }

  const ctrlSum = formatDecimalAmount(sumMinor, batch.payoutCurrency);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${escapeXml(`CLAIMIT-${batch.batchId}`)}</MsgId>
      <CreDtTm>${createdAt}</CreDtTm>
      <NbOfTxs>${txXml.length}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <InitgPty><Nm>${escapeXml(debtorName)}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${escapeXml(batch.batchId)}</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <NbOfTxs>${txXml.length}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <ReqdExctnDt>${execDate}</ReqdExctnDt>
      <Dbtr><Nm>${escapeXml(debtorName)}</Nm></Dbtr>
      <DbtrAcct><Id><IBAN>${escapeXml(debtorIban)}</IBAN></Id></DbtrAcct>
      <DbtrAgt><FinInstnId><BIC>${escapeXml(debtorBic)}</BIC></FinInstnId></DbtrAgt>
${txXml.join('\n')}
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>
`;

  return {
    filename: `claimit-SEPA-pain001-${batch.batchId}.xml`,
    format: 'SEPA_PAIN_001',
    paymentCount: txXml.length,
    checksum: computeDeterministicChecksum(xml),
    content: xml
  };
}

export function parseLegacyExcelCsv(csvText, parseMinorFn) {
  const rawLines = String(csvText ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (rawLines.length < 2) return { lines: [], warnings: ['CSV must include a header row and at least one expense row.'] };

  const headers = rawLines[0].split(',').map(h => h.trim().toLowerCase().replace(/^"|"$/g, ''));
  const col = (names) => headers.findIndex(h => names.some(n => h.includes(n)));

  const iDate = col(['date']);
  const iDesc = col(['desc', 'item', 'merchant', 'vendor', 'detail']);
  const iCat = col(['cat', 'type']);
  const iCur = col(['curr', 'ccy']);
  const iAmt = col(['amount', 'total', 'cost', 'gross']);

  const lines = [];
  const warnings = [];

  for (let r = 1; r < rawLines.length; r++) {
    const cells = rawLines[r].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
    const description = (iDesc >= 0 ? cells[iDesc] : cells[1]) || `Imported row ${r}`;
    const currency = ((iCur >= 0 ? cells[iCur] : 'GBP') || 'GBP').toUpperCase();
    const rawAmount = iAmt >= 0 ? cells[iAmt] : cells[cells.length - 1];
    const date = (iDate >= 0 ? cells[iDate] : '2026-12-30') || '2026-12-30';
    const rawCat = ((iCat >= 0 ? cells[iCat] : 'meals') || 'meals').toLowerCase();
    let category = 'meals';
    if (/hotel|lodg|accom/.test(rawCat)) category = 'lodging';
    else if (/train|rail|taxi|trans|travel|mile/.test(rawCat)) category = 'transport';
    else if (/flight|air/.test(rawCat)) category = 'flights';
    else if (/suppl|equip|book/.test(rawCat)) category = 'supplies';
    else if (/consult|inv|fee/.test(rawCat)) category = 'consulting';

    let amountMinor = null;
    try { amountMinor = parseMinorFn(rawAmount, currency); } catch { amountMinor = null; }
    if (!amountMinor) {
      warnings.push(`Row ${r} ("${description}") skipped: invalid amount "${rawAmount}" for ${currency}.`);
      continue;
    }

    lines.push({
      id: `line-xls-${r}`,
      merchant: description.slice(0, 48),
      description,
      category,
      date,
      currency,
      amountMinor,
      receiptId: '',
      missingReason: 'Imported from legacy CSV — link receipt or confirm',
      reviewed: false
    });
  }
  return { lines, warnings };
}
