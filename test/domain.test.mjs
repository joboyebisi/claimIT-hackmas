import test from 'node:test';
import assert from 'node:assert/strict';
import * as pdfLib from 'pdf-lib';

import { convertMinor, formatMinorUnits, getReferenceFxQuote, parseMinorUnits } from '../src/domain/currency.mjs';
import { allocateSplitFunding, computeBudgetImpact } from '../src/domain/split-funding.mjs';
import { evaluateClaimForensics, getSyntheticFraudStressTestReceipts } from '../src/domain/forensics.mjs';
import { saveClaimantBankProfile, validateIban, validateUkBank, validateUsAch } from '../src/domain/bank-profile.mjs';
import { mergeEvidencePacket, reorderStack } from '../src/domain/pdf-engine.mjs';
import { neutralizeCsvCell } from '../src/domain/export.mjs';
import { placeLegalHold, pseudonymizeSubjectPii } from '../src/domain/compliance.mjs';
import { canAccess } from '../src/domain/rbac.mjs';

test('ISO 4217 currency parsing & BigInt half-up FX across 0-, 2-, and 3-decimal currencies', () => {
  assert.equal(parseMinorUnits('12500', 'JPY'), 12500);
  assert.equal(parseMinorUnits('42.50', 'GBP'), 4250);
  assert.equal(parseMinorUnits('12.345', 'KWD'), 12345);
  assert.equal(formatMinorUnits(12345, 'KWD'), 'KWD 12.345');

  const fx = getReferenceFxQuote('EUR', 'GBP', '2026-12-31');
  assert.equal(convertMinor(10000, 'EUR', 'GBP', fx), 8500);
});

test('Multi-grant split funding reconciles pennies with zero rounding drift', () => {
  const allocs = allocateSplitFunding(10001, [
    { code: 'GRT-UKRI-402', percent: 33.33 },
    { code: 'ENG-PLAT', percent: 33.33 },
    { code: 'OPS-UK', percent: 33.34 }
  ], 'GBP');
  const sum = allocs.reduce((s, a) => s + a.amountMinor, 0);
  assert.equal(sum, 10001);

  const impact = computeBudgetImpact(allocs);
  assert.equal(impact[0].known, true);
  assert.equal(impact[0].status, 'healthy');
});

test('100% Pre-Payment Forensic Shield catches Canva PDF, prompt injection, VAT math tamper, smurfing & Pinecone semantic duplicates', () => {
  const receipts = getSyntheticFraudStressTestReceipts();
  const claim = {
    id: 'CLM-FRAUD-TEST',
    claimantId: 'acct-alex',
    receipts,
    draftData: {
      lines: receipts.map((r, i) => ({
        id: `l-${i}`,
        merchant: r.extraction.merchant,
        category: r.extraction.category,
        date: r.extraction.date,
        currency: 'GBP',
        amountMinor: r.extraction.proposedAmountMinor,
        receiptId: r.id
      }))
    }
  };
  const semanticMatches = [{ claimId: 'CLM-099', score: 0.95, merchant: 'Grand Mayfair Hotel' }];
  const forensics = evaluateClaimForensics(claim, [], null, semanticMatches);

  const codes = new Set(forensics.findings.map(f => f.code));
  assert.ok(codes.has('SYNTHETIC_PDF_PRODUCER'));
  assert.ok(codes.has('PROMPT_INJECTION_EMBEDDED'));
  assert.ok(codes.has('RECEIPT_MATH_TAMPER'));
  assert.ok(codes.has('SPLIT_THRESHOLD_SMURFING'));
  assert.ok(codes.has('PINECONE_SEMANTIC_DUPLICATE'));
  assert.equal(forensics.lane, 'forensic_hold');
  assert.ok(forensics.trustScore < 40);
});

test('Bank rail validation (UK BACS, ISO 13616 Mod-97 IBAN, US ACH) & BEC Fraud Hold', () => {
  assert.equal(validateUkBank('20-45-12', '12345678').valid, true);
  assert.equal(validateIban('DE89 3704 0044 0532 0130 00').valid, true);
  assert.equal(validateIban('DE89 3704 0044 0532 0130 99').valid, false);
  assert.equal(validateUsAch('021000021', '987654321').valid, true);

  const p1 = saveClaimantBankProfile(null, {
    legalName: 'Alex Rivera', email: 'alex@acme.io', rail: 'uk_bacs', sortCode: '04-00-04', accountNumber: '11112222'
  }, 'acct-alex');
  p1.verifiedByFinance = true;

  const p2 = saveClaimantBankProfile(p1, {
    legalName: 'Alex Rivera', email: 'alex@acme.io', rail: 'uk_bacs', sortCode: '20-45-99', accountNumber: '99998888'
  }, 'acct-alex');
  assert.equal(p2.verifiedByFinance, false);
  assert.equal(p2.bankChangeAlert?.code, 'BANK_DETAILS_CHANGED');
});

test('PDF Evidence Packet merger builds Cover Index & preserves reordered sequence', async () => {
  const receipts = getSyntheticFraudStressTestReceipts().slice(0, 2);
  const reordered = reorderStack(receipts, 0, 1);
  assert.equal(reordered[0].id, receipts[1].id);

  const packet = await mergeEvidencePacket(pdfLib, reordered, {
    claimId: 'CLM-PDF-1',
    purpose: 'Edinburgh Trip',
    claimantName: 'Alex Rivera',
    includeCoverIndex: true
  });
  assert.equal(packet.totalPages, 3); // 1 cover + 2 single-page receipts
  assert.ok(packet.pdfBytes.length > 1000);
  assert.equal(packet.pageMap.get(reordered[0].id).startPage, 2);
  assert.equal(packet.pageMap.get(reordered[1].id).startPage, 3);
});

test('RBAC Separation of Duties, CSV Formula Neutralization & Legal Hold blocking GDPR Art. 17', () => {
  assert.equal(neutralizeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);

  const selfApprove = canAccess(
    { id: 'acct-samira', roles: ['employee', 'approver'] },
    'claim:decide',
    { claimantId: 'acct-samira', approverId: 'acct-samira' }
  );
  assert.equal(selfApprove.allowed, false);

  const legalActor = { id: 'acct-elena', roles: ['legal'] };
  const store = { legalHolds: [], bankProfiles: { 'acct-alex': { legalName: 'Alex' } }, claims: [] };
  store.legalHolds = placeLegalHold(store.legalHolds, legalActor, {
    matterId: 'HMRC-2026', scopeType: 'custodian', targetId: 'acct-alex', reason: 'Statutory audit'
  });
  assert.throws(() => pseudonymizeSubjectPii(store, legalActor, 'acct-alex'), /blocked by active Legal Hold/);
});
