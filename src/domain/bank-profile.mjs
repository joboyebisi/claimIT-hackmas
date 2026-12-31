// Enterprise Claimant Details & Payout Bank Profile Engine
// Supports UK BACS, SEPA/International IBAN (ISO 13616 Mod-97), and US ACH (ABA checksum),
// with zero-leak masking, Finance-only audited unmask, and BEC Bank-Details-Changed Fraud Guard.

import { computeDeterministicChecksum } from './export.mjs';
import { canAccess } from './rbac.mjs';

export function validateIban(rawIban) {
  const cleaned = String(rawIban ?? '').replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(cleaned)) {
    return { valid: false, normalized: cleaned, error: 'IBAN must start with 2-letter country code, 2 check digits, and 11–30 characters.' };
  }
  const rearranged = cleaned.slice(4) + cleaned.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, ch => String(ch.charCodeAt(0) - 55));
  if (BigInt(numeric) % 97n !== 1n) {
    return { valid: false, normalized: cleaned, error: 'IBAN checksum failed (ISO 13616 Mod-97). Check for transposed digits.' };
  }
  return { valid: true, normalized: cleaned, error: null };
}

export function validateUkBank(sortCodeRaw, accountNumberRaw) {
  const sortDigits = String(sortCodeRaw ?? '').replace(/[\s-]+/g, '');
  const acctDigits = String(accountNumberRaw ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(sortDigits)) return { valid: false, error: 'UK Sort Code must be 6 digits (e.g., 20-45-12).' };
  if (!/^\d{8}$/.test(acctDigits)) return { valid: false, error: 'UK Account Number must be 8 digits.' };
  return {
    valid: true,
    sortCode: `${sortDigits.slice(0, 2)}-${sortDigits.slice(2, 4)}-${sortDigits.slice(4, 6)}`,
    accountNumber: acctDigits,
    error: null
  };
}

export function validateUsAch(routingRaw, accountRaw) {
  const r = String(routingRaw ?? '').replace(/\s+/g, '');
  const a = String(accountRaw ?? '').replace(/\s+/g, '');
  if (!/^\d{9}$/.test(r)) return { valid: false, error: 'US ABA Routing Number must be 9 digits.' };
  const d = [...r].map(Number);
  const sum = 3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8]);
  if (sum % 10 !== 0) return { valid: false, error: 'US Routing Number checksum failed.' };
  if (!/^\d{4,17}$/.test(a)) return { valid: false, error: 'US Account Number must be 4–17 digits.' };
  return { valid: true, routingNumber: r, accountNumber: a, error: null };
}

export function maskSecret(value, visibleEnd = 4) {
  const s = String(value ?? '').replace(/\s+/g, '');
  if (s.length <= visibleEnd) return '••••';
  return `${'•'.repeat(Math.min(8, s.length - visibleEnd))}${s.slice(-visibleEnd)}`;
}

export function saveClaimantBankProfile(existingProfile, input, actorId) {
  const legalName = String(input.legalName ?? '').trim();
  const email = String(input.email ?? '').trim();
  const accountHolderName = String(input.accountHolderName ?? legalName).trim();
  const bankName = String(input.bankName ?? '').trim();
  const rail = input.rail ?? 'uk_bacs';

  if (!legalName) throw new Error('Claimant legal name is required.');
  if (!email || !email.includes('@')) throw new Error('A valid email address is required.');
  if (!accountHolderName) throw new Error('Bank account holder name is required.');

  let bankNormalized;
  let maskedSummary;
  if (rail === 'uk_bacs') {
    const chk = validateUkBank(input.sortCode, input.accountNumber);
    if (!chk.valid) throw new Error(chk.error);
    bankNormalized = { rail, bankName, accountHolderName, sortCode: chk.sortCode, accountNumber: chk.accountNumber };
    maskedSummary = `UK BACS · Sort ••-••-${chk.sortCode.slice(-2)} · Acct ${maskSecret(chk.accountNumber, 4)}`;
  } else if (rail === 'sepa_iban') {
    const chk = validateIban(input.iban);
    if (!chk.valid) throw new Error(chk.error);
    const bic = String(input.bic ?? '').replace(/\s+/g, '').toUpperCase();
    bankNormalized = { rail, bankName, accountHolderName, iban: chk.normalized, bic };
    maskedSummary = `IBAN · ${chk.normalized.slice(0, 4)} •••• •••• ${chk.normalized.slice(-4)}`;
  } else if (rail === 'us_ach') {
    const chk = validateUsAch(input.routingNumber, input.accountNumber);
    if (!chk.valid) throw new Error(chk.error);
    bankNormalized = { rail, bankName, accountHolderName, routingNumber: chk.routingNumber, accountNumber: chk.accountNumber };
    maskedSummary = `US ACH · Routing •••••${chk.routingNumber.slice(-4)} · Acct ${maskSecret(chk.accountNumber, 4)}`;
  } else {
    throw new Error(`Unsupported payout rail: ${rail}`);
  }

  const fingerprint = computeDeterministicChecksum(JSON.stringify(bankNormalized));
  const bankChangedFromVerified = Boolean(
    existingProfile?.verifiedByFinance &&
    existingProfile.bankFingerprint &&
    existingProfile.bankFingerprint !== fingerprint
  );

  const nameMatchesHolder =
    legalName.toLowerCase().replace(/\s+/g, ' ') === accountHolderName.toLowerCase().replace(/\s+/g, ' ');

  return {
    accountId: input.accountId ?? existingProfile?.accountId ?? actorId,
    legalName,
    email,
    staffOrStudentId: String(input.staffOrStudentId ?? '').trim(),
    department: String(input.department ?? '').trim(),
    address: String(input.address ?? '').trim(),
    bank: bankNormalized,
    maskedSummary,
    bankFingerprint: fingerprint,
    nameMatchesHolder,
    verifiedByFinance: bankChangedFromVerified ? false : Boolean(existingProfile?.verifiedByFinance),
    bankChangeAlert: bankChangedFromVerified
      ? {
          code: 'BANK_DETAILS_CHANGED',
          detectedAt: new Date().toISOString(),
          previousFingerprint: existingProfile.bankFingerprint,
          message: 'Bank account details changed since last verified payout — Finance callback verification required (BEC fraud protection).'
        }
      : existingProfile?.bankChangeAlert ?? null,
    updatedAt: new Date().toISOString()
  };
}

export function getScopedBankProfileView(profile, viewerActor, options = {}) {
  if (!profile) return null;
  const unmask = Boolean(options.unmask);
  const isFinance = canAccess(viewerActor, 'claim:batch_export', null, options).allowed;
  const isOwner = viewerActor?.id === profile.accountId;

  const base = {
    accountId: profile.accountId,
    legalName: profile.legalName,
    email: profile.email,
    staffOrStudentId: profile.staffOrStudentId,
    department: profile.department,
    verifiedByFinance: profile.verifiedByFinance,
    nameMatchesHolder: profile.nameMatchesHolder,
    bankChangeAlert: profile.bankChangeAlert
  };

  if (unmask) {
    if (!isFinance) throw new Error('RBAC denied: only authorised Finance Ops can unmask raw bank details.');
    return { ...base, address: profile.address, maskedSummary: profile.maskedSummary, bank: { ...profile.bank }, unmasked: true };
  }

  return {
    ...base,
    address: isOwner || isFinance ? profile.address : undefined,
    maskedSummary: isOwner || isFinance ? profile.maskedSummary : 'Protected (Finance-only)',
    unmasked: false
  };
}
