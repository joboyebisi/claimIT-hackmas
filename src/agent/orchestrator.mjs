// claimIT Enterprise Sprite — Autonomous Multi-Connector Orchestrator
// End-to-End Enterprise Lifecycle: Setup -> RBAC User Onboarding -> Email Notifications (Resend) ->
// Real Receipt Uploads & Box Vault -> Deepgram Voice -> Pinecone Fraud/RAG -> Payouts & Compliance.

import * as pdfLib from 'pdf-lib';
import { randomUUID } from 'node:crypto';

import { SpriteConnectorGateway } from '../connectors/gateway.mjs';
import { BoxConnector } from '../connectors/box.mjs';
import { ResendEmailConnector } from '../connectors/resend.mjs';
import { PineconeConnector } from '../connectors/pinecone.mjs';
import { DeepgramConnector } from '../connectors/deepgram.mjs';
import { WorkOSConnector } from '../connectors/workos.mjs';
import { SpriteCheckpointManager } from './checkpoint.mjs';
import { inspectUploadedFile, ReceiptExtractor } from './extractor.mjs';
import { AGENT_SKILLS } from './skills.mjs';

import { formatMinorUnits, getReferenceFxQuote, parseMinorUnits } from '../domain/currency.mjs';
import { DEFAULT_POLICY, DEFAULT_PURCHASE_ORDERS, evaluatePolicy, getPolicyGuidanceForCategory, resolveApproverRoute } from '../domain/policy.mjs';
import { createAndCloseBatch, createDraft, decide, submit } from '../domain/claim.mjs';
import { evaluateClaimForensics, getSyntheticFraudStressTestReceipts } from '../domain/forensics.mjs';
import { mergeEvidencePacket, reorderStack } from '../domain/pdf-engine.mjs';
import { allocateSplitFunding, computeBudgetImpact, DEFAULT_GRANTS_AND_BUDGETS } from '../domain/split-funding.mjs';
import { getScopedBankProfileView, saveClaimantBankProfile } from '../domain/bank-profile.mjs';
import { buildRegulatorAuditPack, placeLegalHold, pseudonymizeSubjectPii, releaseLegalHold, RETENTION_PRESETS, screenAntiBriberyCompliance } from '../domain/compliance.mjs';
import { computeDeterministicChecksum, generateBacsPaymentFile, generateErpCsv, generateSepaPain001Xml } from '../domain/export.mjs';
import { requirePermission, ROLES } from '../domain/rbac.mjs';

function buildInitialSeedState() {
  const personas = [
    { id: 'acct-alex', name: 'Alex Rivera', email: 'alex.rivera@acme-enterprise.io', title: 'Principal Engineer', department: 'Platform Engineering', costCentre: 'ENG-PLAT', status: 'active', roles: ['employee'] },
    { id: 'acct-samira', name: 'Samira Patel', email: 'samira.patel@acme-enterprise.io', title: 'VP Engineering', department: 'Platform Engineering', costCentre: 'ENG-PLAT', status: 'active', roles: ['employee', 'approver'] },
    { id: 'acct-maya', name: 'Maya Chen', email: 'maya.chen@acme-enterprise.io', title: 'Director of Operations', department: 'Operations', costCentre: 'OPS-UK', status: 'active', roles: ['employee', 'approver'] },
    { id: 'acct-marcus', name: 'Marcus Sterling', email: 'marcus.sterling@acme-enterprise.io', title: 'Finance Controller', department: 'Finance & Treasury', costCentre: 'OPS-UK', status: 'active', roles: ['finance', 'admin'] },
    { id: 'acct-elena', name: 'Elena Vance', email: 'elena.vance@acme-enterprise.io', title: 'General Counsel', department: 'Legal & Compliance', costCentre: 'OPS-UK', status: 'active', roles: ['legal', 'auditor', 'admin'] }
  ];

  const costCentres = [
    { code: 'ENG-PLAT', name: 'Platform Engineering', primaryApproverId: 'acct-samira', backupApproverId: 'acct-maya', slaHours: 48 },
    { code: 'OPS-UK', name: 'Operations & Delivery', primaryApproverId: 'acct-maya', backupApproverId: 'acct-samira', slaHours: 48 }
  ];

  const alexBank = saveClaimantBankProfile(null, {
    accountId: 'acct-alex', legalName: 'Alex Rivera', email: 'alex.rivera@acme-enterprise.io',
    department: 'Platform Engineering', rail: 'uk_bacs', bankName: 'Barclays UK',
    accountHolderName: 'Alex Rivera', sortCode: '04-00-04', accountNumber: '48291044'
  }, 'acct-alex');
  alexBank.verifiedByFinance = true;

  const vendorBank = saveClaimantBankProfile(null, {
    accountId: 'acct-northstar', legalName: 'Northstar Cloud Advisory Ltd', email: 'billing@northstar.co.uk',
    department: 'Supplier AP', rail: 'uk_bacs', bankName: 'HSBC Commercial UK',
    accountHolderName: 'Northstar Cloud Advisory Ltd', sortCode: '40-05-30', accountNumber: '77412098'
  }, 'acct-marcus');
  vendorBank.verifiedByFinance = true;

  let pendingClaim = createDraft('CLM-101', 'acct-alex', {
    claimType: 'expense', costCentre: 'ENG-PLAT',
    purpose: 'Edinburgh Client Workshop & UKRI Partner Review', reimbursementCurrency: 'GBP',
    splitFunding: [{ code: 'GRT-UKRI-402', percent: 60 }, { code: 'ENG-PLAT', percent: 40 }],
    receipts: [
      {
        id: 'rcpt-seed-hotel', filename: 'Caledonian-Hotel-Edinburgh.pdf', mediaType: 'application/pdf',
        pageCount: 2, sha256: 'seed-sha-hotel-101', pdfProducer: 'Opera PMS Billing Engine',
        pages: [
          { page: 1, label: 'Deposit Confirmation', ocrText: 'THE CALEDONIAN CENTRAL HOTEL\nPre-arrival Deposit Paid: GBP 180.00' },
          { page: 2, label: 'Final VAT Invoice', ocrText: 'THE CALEDONIAN CENTRAL HOTEL\nDate: 2026-12-27\nSubtotal: GBP 208.33\nVAT: GBP 41.67\nTotal Paid: GBP 250.00' }
        ]
      },
      {
        id: 'rcpt-seed-dinner', filename: 'Dishoom-Edinburgh-Client-Dinner.pdf', mediaType: 'application/pdf',
        pageCount: 1, sha256: 'seed-sha-dinner-101', pdfProducer: 'Toast POS Receipt',
        pages: [{ page: 1, label: 'Restaurant Bill', ocrText: 'DISHOOM EDINBURGH\nDate: 2026-12-28\n3 Attendees (UKRI Review with Dr. Grant)\nSubtotal: GBP 98.33\nVAT: GBP 19.67\nTotal Paid: GBP 118.00' }]
      }
    ]
  });
  const seedLines = [
    { id: 'line-1', merchant: 'The Caledonian Central Hotel', description: '2 nights lodging (Edinburgh workshop, minibar excluded)', category: 'lodging', date: '2026-12-27', currency: 'GBP', amountMinor: 25000, receiptId: 'rcpt-seed-hotel', receiptPage: 2, receiptSha256: 'seed-sha-hotel-101', reviewed: true },
    { id: 'line-2', merchant: 'Dishoom Edinburgh', description: 'Client dinner (3 attendees with Dr. Grant)', category: 'meals', date: '2026-12-28', currency: 'GBP', amountMinor: 11800, receiptId: 'rcpt-seed-dinner', receiptPage: 1, receiptSha256: 'seed-sha-dinner-101', exceptionReason: 'Hosted 3 UKRI research partners (£39.33/head).', reviewed: true }
  ];
  pendingClaim.draftData.lines = seedLines;
  const polEval101 = evaluatePolicy({ purpose: pendingClaim.draftData.purpose, lines: seedLines }, DEFAULT_POLICY, { referenceDate: '2026-12-31', claimId: 'CLM-101', claimantId: 'acct-alex' });
  pendingClaim = submit(pendingClaim, { id: 'acct-alex', roles: ['employee'] }, 0, { purpose: pendingClaim.draftData.purpose, attestationVersion: 'ATT-2026.1', attested: true, reimbursementCurrency: 'GBP', lines: seedLines }, { approverId: 'acct-samira', costCentre: 'ENG-PLAT' }, new Map(), { policyEvaluation: polEval101 });

  let invClaim = createDraft('INV-204', 'acct-northstar', {
    claimType: 'invoice', costCentre: 'ENG-PLAT', purpose: 'December Architecture Advisory — PO-4410', reimbursementCurrency: 'GBP',
    invoiceMetadata: { vendorName: 'Northstar Cloud Advisory Ltd', vendorTaxId: 'GB-948271603', invoiceNumber: 'INV-2026-884', poNumber: 'PO-4410', dueDate: '2027-01-25', netMinor: 350000, taxMinor: 70000, grossMinor: 420000, supportingDocAttached: true },
    receipts: [{
      id: 'rcpt-seed-inv', filename: 'Northstar-INV-2026-884-Timesheet.pdf', mediaType: 'application/pdf',
      pageCount: 2, sha256: 'seed-sha-inv-204', pdfProducer: 'Xero Invoice Generator',
      pages: [
        { page: 1, label: 'Tax Invoice INV-2026-884', ocrText: 'NORTHSTAR CLOUD ADVISORY LTD\nVAT: GB-948271603 | PO-4410\nSubtotal: GBP 3500.00\nVAT: GBP 700.00\nTotal Due: GBP 4200.00' },
        { page: 2, label: 'Signed Delivery Timesheet (3-Way GRN)', ocrText: 'SIGNED DELIVERY ACCEPTANCE — PO-4410' }
      ]
    }]
  });
  const invLines = [{ id: 'line-inv-1', merchant: 'Northstar Cloud Advisory Ltd', description: 'December Cloud Advisory (INV-2026-884 · 3-Way Matched PO-4410)', category: 'consulting', date: '2026-12-26', currency: 'GBP', amountMinor: 420000, receiptId: 'rcpt-seed-inv', receiptPage: 1, receiptSha256: 'seed-sha-inv-204', reviewed: true }];
  invClaim.draftData.lines = invLines;
  const polEval204 = evaluatePolicy({ claimType: 'invoice', purpose: invClaim.draftData.purpose, lines: invLines, invoiceMetadata: invClaim.draftData.invoiceMetadata }, DEFAULT_POLICY, { referenceDate: '2026-12-31', claimId: 'INV-204', claimantId: 'acct-northstar', purchaseOrders: DEFAULT_PURCHASE_ORDERS });
  invClaim = submit(invClaim, { id: 'acct-northstar', roles: ['employee'] }, 0, { claimType: 'invoice', purpose: invClaim.draftData.purpose, attestationVersion: 'ATT-2026.1', attested: true, reimbursementCurrency: 'GBP', invoiceMetadata: invClaim.draftData.invoiceMetadata, lines: invLines }, { approverId: 'acct-samira', costCentre: 'ENG-PLAT' }, new Map(), { policyEvaluation: polEval204 });
  invClaim = decide(invClaim, { id: 'acct-samira', roles: ['approver'] }, invClaim.version, 'approve', '3-way PO-4410 verified.');

  return {
    spriteId: process.env.SPRITE_NAME || 'claimit-hackmas',
    entityId: 'ENT-UK-01',
    entityName: 'Acme Enterprise Research Ltd',
    fromEmail: 'claimIT Finance <expenses@onboarding.resend.dev>',
    baseCurrency: 'GBP',
    retentionCode: 'UK_HMRC',
    boxInboxPath: '/ClaimIT/Inbox',
    boxPolicyPath: '/ClaimIT/Policies/Global-Travel-and-Expense-Policy.md',
    boxArchivePath: '/ClaimIT/Approved',
    supportedErpPayouts: ['GBP', 'EUR', 'USD'],
    policy: structuredClone(DEFAULT_POLICY),
    purchaseOrders: structuredClone(DEFAULT_PURCHASE_ORDERS),
    budgets: structuredClone(DEFAULT_GRANTS_AND_BUDGETS),
    costCentres,
    personas,
    delegations: [],
    payeeMappings: { 'acct-alex': 'EMP-10042', 'acct-samira': 'EMP-10018', 'acct-maya': 'EMP-10011', 'acct-northstar': 'VND-88410' },
    bankProfiles: { 'acct-alex': alexBank, 'acct-northstar': vendorBank },
    claims: [pendingClaim, invClaim],
    batches: [],
    legalHolds: [],
    emailOutbox: [
      {
        emailId: 'em_seed_001',
        template: 'approver_action_required',
        from: 'claimIT Finance <expenses@onboarding.resend.dev>',
        to: 'samira.patel@acme-enterprise.io',
        subject: '[Action Required] CLM-101 · GBP 368.00 · Green Lane (100/100)',
        preview: 'Alex Rivera submitted CLM-101 (Edinburgh Client Workshop & UKRI Partner Review) for GBP 368.00. Forensic Trust Score: 100/100. 1 soft dining note attached.',
        mode: 'SANDBOX_SIM',
        status: 'delivered',
        sentAt: '2026-12-31T09:15:00Z'
      }
    ],
    guestInvitations: [{
      token: 'guest-demo-hackmas', otpCode: '482916', guestName: 'Dr. Clara Lindqvist',
      guestEmail: 'clara.lindqvist@kth.se', eventName: 'Keynote Speaker — Winter Symposium',
      costCentre: 'ENG-PLAT', sponsorId: 'acct-samira', maxAmountMinor: 80000, currency: 'GBP',
      status: 'invited', createdAt: '2026-12-30T10:00:00Z', claimId: null
    }],
    agentFeed: [{
      id: 'msg-welcome', role: 'agent',
      title: 'claimIT Enterprise Agent ready',
      text: 'Drop PDF/image receipts, pull from Box /ClaimIT/Inbox, or dictate context via Deepgram. All approvals, guest invites, and payouts trigger automated zero-PII email notifications.',
      skillsUsed: ['receipt-intake', 'box-vault', 'voice-concierge'],
      connectorsUsed: ['box', 'resend', 'deepgram', 'pinecone'],
      at: new Date().toISOString()
    }],
    nextClaimSeq: 105
  };
}

export class ClaimITAgentOrchestrator {
  constructor(db, { broadcast = () => {} } = {}) {
    this.db = db;
    this.broadcast = broadcast;
    this.gateway = new SpriteConnectorGateway({
      db,
      onTrace: trace => this.broadcast('connector_trace', trace)
    });
    this.box = new BoxConnector(this.gateway);
    this.email = new ResendEmailConnector(this.gateway);
    this.pinecone = new PineconeConnector(this.gateway);
    this.deepgram = new DeepgramConnector(this.gateway);
    this.workos = new WorkOSConnector(this.gateway);
    this.extractor = new ReceiptExtractor(this.gateway);
    this.checkpoints = new SpriteCheckpointManager(db);
    this.receiptBlobs = new Map();

    const saved = db.loadWorkspaceState();
    this.state = saved || buildInitialSeedState();
    if (!this.state.emailOutbox) this.state.emailOutbox = [];
    if (!this.state.fromEmail) this.state.fromEmail = 'claimIT Finance <expenses@onboarding.resend.dev>';
    if (!saved) this.persist();
  }

  async init() {
    await this.gateway.discoverAll();
    for (const c of this.state.claims) {
      await this.pinecone.upsertClaimMemory(c);
    }
  }

  persist() {
    this.db.saveWorkspaceState(this.state);
  }

  pushAgentMessage(msg) {
    const entry = { id: `msg_${randomUUID().slice(0, 8)}`, at: new Date().toISOString(), ...msg };
    this.state.agentFeed = [entry, ...(this.state.agentFeed ?? [])].slice(0, 30);
    this.persist();
    this.broadcast('agent_message', entry);
    return entry;
  }

  async dispatchEmail(params) {
    const res = await this.email.sendEmail({ from: this.state.fromEmail, ...params });
    this.state.emailOutbox = [res.record, ...(this.state.emailOutbox ?? [])].slice(0, 50);
    this.persist();
    this.broadcast('email_sent', res.record);
    return res;
  }

  getActor(actorId) {
    return (this.state.personas ?? []).find(p => p.id === actorId) || this.state.personas[0];
  }

  nextId(prefix = 'CLM') {
    const num = this.state.nextClaimSeq || 105;
    this.state.nextClaimSeq = num + 1;
    return `${prefix}-${num}`;
  }

  hydrateReceiptsForMerge(receipts = []) {
    return receipts.map(r => {
      const blob = this.receiptBlobs.get(r.id);
      return blob ? { ...r, rawBytes: blob, pdfBytes: r.mediaType === 'application/pdf' ? blob : undefined } : r;
    });
  }

  computeReadinessScorecard() {
    const checks = [
      { id: 'entity', label: 'Legal entity, base currency & statutory tax retention configured', ok: Boolean(this.state.entityName && this.state.baseCurrency && this.state.retentionCode) },
      { id: 'cost_centres', label: 'Cost centres have independent Primary & Backup Approvers', ok: (this.state.costCentres ?? []).length > 0 && this.state.costCentres.every(c => c.primaryApproverId && c.backupApproverId && c.primaryApproverId !== c.backupApproverId) },
      { id: 'roles', label: 'Independent Finance Controller & Legal Counsel roles assigned', ok: this.state.personas.some(p => p.roles.includes('finance')) && this.state.personas.some(p => p.roles.includes('legal') || p.roles.includes('auditor')) },
      { id: 'bec', label: 'Zero unresolved BEC bank-details-changed holds', ok: Object.values(this.state.bankProfiles ?? {}).every(b => !b.bankChangeAlert || b.verifiedByFinance) },
      { id: 'box', label: 'Box Document Vault paths configured (/Inbox, /Policies, /Approved)', ok: Boolean(this.state.boxInboxPath && this.state.boxArchivePath) },
      { id: 'email', label: 'Transactional email sender configured for lifecycle notifications', ok: Boolean(this.state.fromEmail) }
    ];
    const passed = checks.filter(c => c.ok).length;
    return { passed, total: checks.length, percent: Math.round((passed / checks.length) * 100), checks };
  }

  async enrichClaim(claim) {
    const sem = await this.pinecone.findSemanticDuplicateReceipts(claim);
    const forensics = evaluateClaimForensics(claim, this.state.claims, this.state.policy, sem.matches);
    const lines = claim.submission?.lines ?? claim.draftData?.lines ?? [];
    const total = claim.submission?.totalMinor ?? lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
    const ccy = claim.submission?.currency ?? claim.draftData?.reimbursementCurrency ?? 'GBP';
    const splitAllocations = claim.splitFunding?.length && total > 0
      ? computeBudgetImpact(allocateSplitFunding(total, claim.splitFunding, ccy), this.state.budgets)
      : null;
    return { ...claim, forensics, semanticMatches: sem.matches, splitAllocations };
  }

  async getWorkspaceSnapshot(actorId) {
    const actor = this.getActor(actorId);
    const enrichedClaims = this.state.claims.map(c => {
      const forensics = evaluateClaimForensics(c, this.state.claims, this.state.policy, c.semanticMatches ?? []);
      const lines = c.submission?.lines ?? c.draftData?.lines ?? [];
      const total = c.submission?.totalMinor ?? lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
      const ccy = c.submission?.currency ?? c.draftData?.reimbursementCurrency ?? 'GBP';
      const splitAllocations = c.splitFunding?.length && total > 0
        ? computeBudgetImpact(allocateSplitFunding(total, c.splitFunding, ccy), this.state.budgets)
        : null;
      return { ...c, forensics, splitAllocations };
    });

    const scopedBankProfiles = {};
    for (const [k, profile] of Object.entries(this.state.bankProfiles ?? {})) {
      scopedBankProfiles[k] = getScopedBankProfileView(profile, actor, { delegations: this.state.delegations });
    }

    return {
      spriteId: this.state.spriteId,
      runningOnSprite: this.gateway.runningOnSprite,
      entityId: this.state.entityId,
      entityName: this.state.entityName,
      fromEmail: this.state.fromEmail,
      baseCurrency: this.state.baseCurrency,
      retentionCode: this.state.retentionCode,
      retentionPresets: RETENTION_PRESETS,
      boxPaths: { inbox: this.state.boxInboxPath, policy: this.state.boxPolicyPath, archive: this.state.boxArchivePath },
      readiness: this.computeReadinessScorecard(),
      actor,
      personas: this.state.personas,
      roleCatalog: ROLES,
      delegations: this.state.delegations ?? [],
      skills: AGENT_SKILLS,
      policy: this.state.policy,
      budgets: this.state.budgets,
      costCentres: this.state.costCentres,
      claims: enrichedClaims,
      batches: this.state.batches,
      bankProfiles: scopedBankProfiles,
      legalHolds: this.state.legalHolds,
      antiBriberyFindings: screenAntiBriberyCompliance(this.state.claims),
      guestInvitations: this.state.guestInvitations,
      emailOutbox: (this.state.emailOutbox ?? []).slice(0, 30),
      connectors: this.gateway.getStatusSnapshot(),
      connectorTraces: this.gateway.getRecentTraces(30),
      checkpoints: this.checkpoints.list(12),
      boxArchived: this.box.archivedFiles.slice(0, 12),
      boxAuditRooms: this.box.auditRooms.slice(0, 8),
      agentFeed: this.state.agentFeed ?? []
    };
  }

  // ---- Enterprise Setup & Cost Centres ----
  async updateEnterpriseSetup(actorId, input) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'admin:configure', null, { delegations: this.state.delegations });
    if (input.entityName?.trim()) this.state.entityName = input.entityName.trim();
    if (input.baseCurrency && ['GBP', 'EUR', 'USD'].includes(input.baseCurrency)) this.state.baseCurrency = input.baseCurrency;
    if (input.retentionCode && RETENTION_PRESETS[input.retentionCode]) this.state.retentionCode = input.retentionCode;
    if (input.fromEmail?.trim()) this.state.fromEmail = input.fromEmail.trim();
    if (input.boxInboxPath?.trim()) this.state.boxInboxPath = input.boxInboxPath.trim();
    if (input.boxArchivePath?.trim()) this.state.boxArchivePath = input.boxArchivePath.trim();

    await this.workos.emitAuditEvent({
      action: 'enterprise_config_updated', actorId: actor.id, actorName: actor.name,
      targetType: 'entity', targetId: this.state.entityId,
      metadata: { entityName: this.state.entityName, retentionCode: this.state.retentionCode }
    });
    this.persist();
    this.broadcast('state_updated', { reason: 'setup_updated' });
    return { ok: true, readiness: this.computeReadinessScorecard() };
  }

  async upsertCostCentre(actorId, { code, name, primaryApproverId, backupApproverId, slaHours = 48 }) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'admin:configure', null, { delegations: this.state.delegations });
    const cleanCode = String(code ?? '').trim().toUpperCase();
    if (!cleanCode || !name?.trim()) throw new Error('Cost centre code and display name are required.');
    if (!primaryApproverId || !backupApproverId || primaryApproverId === backupApproverId) {
      throw new Error('Primary and Backup Approvers must be two distinct individuals (Separation of Duties).');
    }
    const entry = { code: cleanCode, name: name.trim(), primaryApproverId, backupApproverId, slaHours: Number(slaHours) || 48 };
    const idx = this.state.costCentres.findIndex(c => c.code === cleanCode);
    if (idx >= 0) this.state.costCentres[idx] = entry;
    else this.state.costCentres.push(entry);
    this.persist();
    this.broadcast('state_updated', { reason: 'cost_centre_saved' });
    return { ok: true, costCentre: entry };
  }

  // ---- People, RBAC, Delegations & Employee Onboarding Email ----
  async inviteEmployee(actorId, { name, email, title = 'Staff Member', department = 'Operations', costCentre = 'ENG-PLAT', roles = ['employee'] }) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'rbac:manage', null, { delegations: this.state.delegations });
    if (!name?.trim() || !email?.includes('@')) throw new Error('Full name and valid corporate email are required.');
    const safeRoles = Array.isArray(roles) && roles.length ? roles.filter(r => Boolean(ROLES[r])) : ['employee'];
    const id = `acct-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 14)}-${randomUUID().slice(0, 4)}`;
    const user = { id, name: name.trim(), email: email.trim(), title: title.trim(), department: department.trim(), costCentre, status: 'invited', roles: safeRoles };
    this.state.personas.push(user);
    this.state.payeeMappings[id] = `EMP-${Math.floor(10000 + Math.random() * 89999)}`;

    const mail = await this.dispatchEmail({
      template: 'employee_onboarding',
      to: user.email,
      subject: `Welcome to ${this.state.entityName} Expenses (claimIT)`,
      text: `Hi ${user.name},\n\nYou have been provisioned on ${this.state.entityName}'s claimIT workspace with role(s): ${safeRoles.join(', ')} (Cost Centre: ${costCentre}).\n\nNext steps:\n1. Sign in via corporate SSO and verify your bank payout details (UK BACS / SEPA IBAN / US ACH).\n2. Review our Expense Policy (${this.state.policy.policyVersion}) synced from Box.\n3. Upload receipt PDFs/photos or pull directly from Box ${this.state.boxInboxPath}.`
    });
    await this.workos.emitAuditEvent({
      action: 'user_provisioned', actorId: actor.id, actorName: actor.name,
      targetType: 'user', targetId: id, metadata: { roles: safeRoles, costCentre }
    });
    this.persist();
    this.broadcast('state_updated', { reason: 'user_invited' });
    return { ok: true, user, email: mail.record };
  }

  async updateUserRoles(actorId, targetUserId, roles) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'rbac:manage', null, { delegations: this.state.delegations });
    const user = this.state.personas.find(p => p.id === targetUserId);
    if (!user) throw new Error('User not found.');
    const safeRoles = (roles || []).filter(r => Boolean(ROLES[r]));
    if (safeRoles.length === 0) throw new Error('At least one valid role is required.');
    user.roles = safeRoles;
    await this.workos.emitAuditEvent({
      action: 'rbac_roles_updated', actorId: actor.id, actorName: actor.name,
      targetType: 'user', targetId: targetUserId, metadata: { roles: safeRoles }
    });
    this.persist();
    this.broadcast('state_updated', { reason: 'roles_updated' });
    return { ok: true, user };
  }

  async createDelegation(actorId, { fromAccountId, delegateId, role = 'approver', validUntil }) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'rbac:manage', null, { delegations: this.state.delegations });
    if (!fromAccountId || !delegateId || fromAccountId === delegateId) throw new Error('Select two distinct users for OOO delegation.');
    const del = {
      delegationId: `DEL-${randomUUID().slice(0, 6).toUpperCase()}`,
      fromAccountId, delegateId, role,
      validFrom: new Date().toISOString(),
      validUntil: validUntil || new Date(Date.now() + 7 * 86400000).toISOString(),
      grantedBy: actor.id, revoked: false
    };
    this.state.delegations.unshift(del);
    this.persist();
    this.broadcast('state_updated', { reason: 'delegation_created' });
    return { ok: true, delegation: del };
  }

  async revokeDelegation(actorId, delegationId) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'rbac:manage', null, { delegations: this.state.delegations });
    const del = this.state.delegations.find(d => d.delegationId === delegationId);
    if (!del) throw new Error('Delegation not found.');
    del.revoked = true;
    this.persist();
    this.broadcast('state_updated', { reason: 'delegation_revoked' });
    return { ok: true };
  }

  // ---- Bank Profile & BEC Fraud Alert Email ----
  async updateBankProfile(actorId, input) {
    const actor = this.getActor(actorId);
    const targetId = input.accountId || actor.id;
    const existing = this.state.bankProfiles[targetId] ?? null;
    const saved = saveClaimantBankProfile(existing, { ...input, accountId: targetId }, actor.id);
    this.state.bankProfiles[targetId] = saved;

    if (saved.bankChangeAlert) {
      const financeLead = this.state.personas.find(p => p.roles.includes('finance'));
      if (financeLead) {
        await this.dispatchEmail({
          template: 'bec_fraud_alert',
          to: financeLead.email,
          subject: `[BEC Fraud Hold] Bank payout details modified for ${saved.legalName}`,
          text: `Security Alert: Verified bank details for ${saved.legalName} (${targetId}) were modified.\nNew masked rail: ${saved.maskedSummary}\n\nPayouts for this account are automatically blocked until Finance completes out-of-band callback verification in claimIT.`
        });
      }
      await this.workos.emitAuditEvent({
        action: 'bec_bank_change_hold', actorId: actor.id, actorName: actor.name,
        targetType: 'bank_profile', targetId, metadata: { maskedSummary: saved.maskedSummary }
      });
    }
    this.persist();
    this.broadcast('state_updated', { reason: 'bank_profile_updated' });
    return getScopedBankProfileView(saved, actor, { delegations: this.state.delegations });
  }

  verifyBankProfile(actorId, targetAccountId) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'claim:batch_export', null, { delegations: this.state.delegations });
    const profile = this.state.bankProfiles[targetAccountId];
    if (!profile) throw new Error('Bank profile not found.');
    profile.verifiedByFinance = true;
    profile.bankChangeAlert = null;
    this.persist();
    this.broadcast('state_updated', { reason: 'bank_verified' });
    return getScopedBankProfileView(profile, actor, { delegations: this.state.delegations });
  }

  // ---- SLA Overdue Hygiene Email Nudge ----
  async sendSlaNudges(actorId) {
    const pending = this.state.claims.filter(c => c.status === 'pendingApproval');
    const sent = [];
    for (const c of pending) {
      const approver = this.state.personas.find(p => p.id === c.approverId);
      if (!approver) continue;
      const mail = await this.dispatchEmail({
        template: 'sla_overdue_nudge',
        to: approver.email,
        subject: `[SLA Reminder] ${c.id} awaiting approval (${formatMinorUnits(c.submission.totalMinor, c.submission.currency)})`,
        text: `Reminder: ${c.id} (${c.submission.purpose}) is pending your budget-holder review within the 48-hour SLA window. Sign in to claimIT to review the merged Evidence Packet or play the 20-second Audio Brief.`
      });
      sent.push(mail.record);
    }
    return { ok: true, nudgesSent: sent.length, emails: sent };
  }

  // ---- Real Receipt File Upload (PDF / JPG / PNG) ----
  async uploadReceipts(actorId, { claimId = null, files = [] } = {}) {
    const actor = this.getActor(actorId);
    if (!Array.isArray(files) || files.length === 0) throw new Error('Select at least one receipt file (PDF, JPG, or PNG).');

    let claim = claimId ? this.state.claims.find(c => c.id === claimId && c.status === 'draft') : null;
    const isNew = !claim;
    if (!claim) {
      const newId = this.nextId('CLM');
      claim = createDraft(newId, actor.id, {
        claimType: 'expense', costCentre: actor.costCentre || 'ENG-PLAT',
        purpose: files.length === 1 ? `Expense — ${files[0].filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')}` : `Expense Claim (${files.length} uploaded receipts)`,
        reimbursementCurrency: this.state.baseCurrency || 'GBP', source: 'file_upload'
      });
    }

    let suggestedSplit = claim.splitFunding;
    for (const file of files) {
      const cleanB64 = String(file.base64Data ?? '').replace(/^data:[^;]+;base64,/, '');
      const bytes = cleanB64 ? Buffer.from(cleanB64, 'base64') : null;
      const mimeType = file.mimeType || (/\.png$/i.test(file.filename) ? 'image/png' : /\.jpe?g$/i.test(file.filename) ? 'image/jpeg' : 'application/pdf');
      const meta = await inspectUploadedFile({ filename: file.filename, mimeType, bytes });
      const ext = await this.extractor.extract({ ocrText: file.ocrText || meta.asciiHint, filename: file.filename, mimeType, bytes, claimType: claim.claimType });
      const e = ext.extracted;
      const mem = await this.pinecone.suggestVendorMemory(`${e.merchant} ${e.description}`);
      if (!suggestedSplit && mem.suggestions?.[0]?.suggestedSplit) suggestedSplit = mem.suggestions[0].suggestedSplit;

      const rcptId = `rcpt-up-${randomUUID().slice(0, 8)}`;
      const sha = computeDeterministicChecksum(`${file.filename}:${bytes?.length ?? 0}:${meta.pdfProducer}:${meta.pdfCreator}:${meta.asciiHint.slice(0, 64)}`);
      if (bytes) this.receiptBlobs.set(rcptId, bytes);

      claim.receipts.push({
        id: rcptId, filename: file.filename, mediaType: mimeType, pageCount: meta.pageCount, sha256: sha,
        pdfProducer: meta.pdfProducer, pdfCreator: meta.pdfCreator,
        pages: [{ page: 1, label: `Uploaded ${meta.isImage ? 'Image' : 'PDF'} (${meta.pageCount}p)`, ocrText: file.ocrText || meta.asciiHint || `${e.merchant}\nDate: ${e.date}\nTotal Paid: ${e.currency} ${(e.amountMinor / 100).toFixed(2)}` }]
      });
      claim.draftData.lines.push({
        id: `line-${claim.draftData.lines.length + 1}-${randomUUID().slice(0, 4)}`,
        merchant: e.merchant, description: e.description, category: e.category, date: e.date,
        currency: e.currency, amountMinor: e.amountMinor, receiptId: rcptId, receiptPage: 1, receiptSha256: sha, reviewed: true, extractedBy: ext.provider
      });
    }
    if (suggestedSplit) claim.splitFunding = suggestedSplit;

    const merged = await mergeEvidencePacket(pdfLib, this.hydrateReceiptsForMerge(claim.receipts), {
      claimId: claim.id, claimType: claim.claimType, purpose: claim.draftData.purpose, claimantName: actor.name, costCentre: claim.costCentre, includeCoverIndex: true
    });
    const diskPath = this.db.savePacketPdf(claim.id, merged.pdfBytes);
    claim.mergedPacket = { filename: merged.filename, totalPages: merged.totalPages, coverPage: merged.coverPage, checksum: merged.checksum, diskPath, pageMapEntries: [...merged.pageMap.entries()] };
    for (const line of claim.draftData.lines) {
      const m = merged.pageMap.get(line.receiptId);
      if (m) { line.mergedPage = m.startPage; line.mergedRange = m.rangeLabel; }
    }

    const sem = await this.pinecone.findSemanticDuplicateReceipts(claim);
    claim.semanticMatches = sem.matches;
    await this.pinecone.upsertClaimMemory(claim);
    if (isNew) this.state.claims.unshift(claim);
    this.persist();

    const enriched = await this.enrichClaim(claim);
    const totalMinor = claim.draftData.lines.reduce((s, l) => s + l.amountMinor, 0);
    this.pushAgentMessage({
      role: 'agent', title: `Processed ${files.length} receipt(s) into ${claim.id} (${merged.totalPages}p PDF)`,
      text: `Forensic Trust Score ${enriched.forensics.trustScore}/100 (${enriched.forensics.laneLabel}). Total: ${formatMinorUnits(totalMinor, 'GBP')}.`,
      claimId: claim.id, skillsUsed: ['receipt-intake', 'forensic-shield'], connectorsUsed: ['pinecone']
    });
    this.broadcast('state_updated', { reason: 'receipts_uploaded', claimId: claim.id });
    return { ok: true, claim: enriched };
  }

  async updateDraftLine(actorId, claimId, { lineId, merchant, amountDecimal, category, currency, exceptionReason, purpose } = {}) {
    const claim = this.state.claims.find(c => c.id === claimId);
    if (!claim || !['draft', 'changesRequested'].includes(claim.status)) throw new Error('Only editable draft claims can be modified.');
    if (typeof purpose === 'string' && purpose.trim()) claim.draftData.purpose = purpose.trim();
    if (lineId) {
      const line = claim.draftData.lines.find(l => l.id === lineId);
      if (line) {
        if (typeof merchant === 'string' && merchant.trim()) line.merchant = merchant.trim();
        if (typeof category === 'string' && category.trim()) line.category = category.trim();
        if (typeof currency === 'string' && /^[A-Z]{3}$/.test(currency)) line.currency = currency;
        if (amountDecimal !== undefined) {
          const minor = parseMinorUnits(String(amountDecimal), line.currency);
          if (minor) line.amountMinor = minor;
        }
        if (typeof exceptionReason === 'string') line.exceptionReason = exceptionReason.trim();
        line.reviewed = true;
      }
    }
    this.persist();
    this.broadcast('state_updated', { reason: 'draft_edited', claimId });
    return { ok: true, claim: await this.enrichClaim(claim) };
  }

  // ---- Box Inbox Import ----
  async ingestFromBox(actorId) {
    const actor = this.getActor(actorId);
    const inbox = await this.box.pollInbox();
    if (inbox.items.length === 0) {
      this.box.ingestedFileIds.clear();
      return this.ingestFromBox(actorId);
    }
    const claimId = this.nextId('CLM');
    const receipts = [];
    const lines = [];
    let suggestedSplit = null;

    for (let i = 0; i < inbox.items.length; i++) {
      const item = inbox.items[i];
      const ocrText = (item.pages ?? []).map(p => p.ocrText).join('\n');
      const ext = await this.extractor.extract({ ocrText, filename: item.filename, extractedHint: item.extractedHint ?? null });
      const e = ext.extracted;
      const mem = await this.pinecone.suggestVendorMemory(`${e.merchant} ${e.description}`);
      if (!suggestedSplit && mem.suggestions?.[0]?.suggestedSplit) suggestedSplit = mem.suggestions[0].suggestedSplit;

      const rcptId = `rcpt-box-${i + 1}-${Date.now().toString(36)}`;
      const sha = computeDeterministicChecksum(`${item.boxFileId}:${item.filename}:${ocrText}`);
      receipts.push({ id: rcptId, boxFileId: item.boxFileId, filename: item.filename, mediaType: 'application/pdf', pageCount: item.pages?.length ?? 1, sha256: sha, pdfProducer: item.pdfProducer ?? 'Box File', pages: item.pages });
      const needsReason = e.category === 'meals' && e.amountMinor > (this.state.policy.categories.meals?.ceilingMinor ?? 10000);
      lines.push({ id: `line-${i + 1}`, merchant: e.merchant, description: e.description, category: e.category, date: e.date, currency: e.currency, amountMinor: e.amountMinor, receiptId: rcptId, receiptPage: item.pages?.length ?? 1, receiptSha256: sha, exceptionReason: needsReason ? 'Client workshop dinner (3 attendees) — noted from Box receipt.' : '', reviewed: true });
      this.box.markIngested(item.boxFileId);
    }

    const draft = createDraft(claimId, actor.id, {
      claimType: 'expense', costCentre: actor.costCentre || 'ENG-PLAT',
      purpose: `Edinburgh Client Trip (Imported from Box ${this.state.boxInboxPath})`, reimbursementCurrency: 'GBP',
      splitFunding: suggestedSplit ?? [{ code: 'GRT-UKRI-402', percent: 60 }, { code: 'ENG-PLAT', percent: 40 }],
      receipts, lines, source: 'box_watcher'
    });
    const merged = await mergeEvidencePacket(pdfLib, receipts, { claimId, purpose: draft.draftData.purpose, claimantName: actor.name, costCentre: draft.costCentre, includeCoverIndex: true });
    const diskPath = this.db.savePacketPdf(claimId, merged.pdfBytes);
    draft.mergedPacket = { filename: merged.filename, totalPages: merged.totalPages, coverPage: merged.coverPage, checksum: merged.checksum, diskPath, pageMapEntries: [...merged.pageMap.entries()] };
    for (const l of draft.draftData.lines) { const m = merged.pageMap.get(l.receiptId); if (m) { l.mergedPage = m.startPage; l.mergedRange = m.rangeLabel; } }

    const sem = await this.pinecone.findSemanticDuplicateReceipts(draft);
    draft.semanticMatches = sem.matches;
    await this.pinecone.upsertClaimMemory(draft);
    this.state.claims.unshift(draft);
    this.persist();

    const enriched = await this.enrichClaim(draft);
    const totalMinor = lines.reduce((s, l) => s + l.amountMinor, 0);
    this.pushAgentMessage({
      role: 'agent', title: `Imported ${receipts.length} files from Box into ${claimId} (${formatMinorUnits(totalMinor, 'GBP')})`,
      text: `Merged into a ${merged.totalPages}-page indexed PDF packet, applied 60/40 UKRI/Engineering split from Pinecone memory, and scored ${enriched.forensics.trustScore}/100.`,
      claimId, skillsUsed: ['box-vault', 'receipt-intake', 'forensic-shield'], connectorsUsed: ['box', 'pinecone']
    });
    this.broadcast('state_updated', { reason: 'box_ingested', claimId });
    return { ok: true, claim: enriched, ingested: receipts.length };
  }

  // ---- Deepgram Voice Along the Journey ----
  async processVoiceExpense(actorId, { claimId = null, audioBuffer = null, mimeType = 'audio/webm', transcript = '' } = {}) {
    const actor = this.getActor(actorId);
    const dg = await this.deepgram.transcribeAudio({ audioBuffer, mimeType, fallbackTranscript: transcript });
    const spoken = dg.transcript;

    const approveMatch = spoken.match(/\bapprove\s+(?:claim\s+)?((?:CLM|INV)-\d+)\b/i);
    if (approveMatch) {
      const targetId = approveMatch[1].toUpperCase();
      const decided = await this.decideClaim(actorId, targetId, { decision: 'approve', reason: `Voice-approved via Deepgram: "${spoken}"`, acknowledgeExceptions: true });
      return { ok: true, action: 'approved', transcript: spoken, deepgramMode: dg.mode, claim: decided.claim };
    }

    const hasAmount = /(?:£|€|\$|\d+\s*(?:pounds?|euros?|dollars?)|\d+\.\d{2})/i.test(spoken);
    const splitMatch = spoken.match(/(\d{1,2})\s*(?:%|percent).+?(\d{1,2})\s*(?:%|percent)/i);
    const activeDraft = claimId ? this.state.claims.find(c => c.id === claimId && c.status === 'draft') : null;

    if (activeDraft && !hasAmount) {
      if (splitMatch && Number(splitMatch[1]) + Number(splitMatch[2]) === 100) {
        activeDraft.splitFunding = [{ code: 'GRT-UKRI-402', percent: Number(splitMatch[1]) }, { code: 'ENG-PLAT', percent: Number(splitMatch[2]) }];
      }
      activeDraft.draftData.purpose = `${activeDraft.draftData.purpose} · ${spoken.slice(0, 72)}`;
      for (const l of activeDraft.draftData.lines) { if (!l.exceptionReason) l.exceptionReason = `Voice note: ${spoken.slice(0, 110)}`; }
      this.persist();
      const enriched = await this.enrichClaim(activeDraft);
      const msg = this.pushAgentMessage({
        role: 'agent', title: `Voice context attached to ${activeDraft.id}`,
        text: `Transcribed: "${spoken}"${splitMatch ? ` · Applied ${splitMatch[1]}/${splitMatch[2]} grant split.` : ''}`,
        claimId: activeDraft.id, skillsUsed: ['voice-concierge'], connectorsUsed: ['deepgram']
      });
      this.broadcast('state_updated', { reason: 'voice_enriched', claimId: activeDraft.id });
      return { ok: true, action: 'draft_enriched', transcript: spoken, deepgramMode: dg.mode, claim: enriched, message: msg };
    }

    let amountMinor = 6850;
    let currency = 'GBP';
    if (/euro|eur|€/i.test(spoken)) currency = 'EUR';
    else if (/dollar|usd|\$/i.test(spoken)) currency = 'USD';
    const poundsPence = spoken.match(/(\d+)\s+pounds?\s+(\d{1,2})/i);
    const decMatch = spoken.match(/(?:£|€|\$|gbp|eur|usd)?\s*(\d+(?:\.\d{1,2})?)\s*(?:pounds?|euros?|dollars?|gbp|eur|usd)?/i);
    if (poundsPence) amountMinor = Number(poundsPence[1]) * 100 + Number(poundsPence[2].padEnd(2, '0'));
    else if (decMatch) amountMinor = parseMinorUnits(decMatch[1], currency) ?? 6850;

    const atMatch = spoken.match(/\bat\s+([A-Za-z0-9\s&'-]{2,36}?)(?:\s+for|\s+with|\s+split|,|\.|$)/i);
    const merchant = atMatch ? atMatch[1].trim() : 'Dishoom Edinburgh';
    let category = 'meals';
    if (/hotel|room|stay|lodging/i.test(spoken)) category = 'lodging';
    else if (/taxi|uber|train|rail|heathrow|transport/i.test(spoken)) category = 'transport';
    else if (/flight|airways/i.test(spoken)) category = 'flights';

    const mem = await this.pinecone.suggestVendorMemory(`${merchant} ${spoken}`);
    let splitFunding = null;
    if (splitMatch && Number(splitMatch[1]) + Number(splitMatch[2]) === 100) {
      splitFunding = [{ code: 'GRT-UKRI-402', percent: Number(splitMatch[1]) }, { code: 'ENG-PLAT', percent: Number(splitMatch[2]) }];
    } else if (mem.suggestions?.[0]?.suggestedSplit) splitFunding = mem.suggestions[0].suggestedSplit;

    const newId = this.nextId('CLM');
    const rcptId = `rcpt-voice-${Date.now().toString(36)}`;
    const today = new Date().toISOString().slice(0, 10);
    const voiceReceipt = {
      id: rcptId, filename: `Voice-Note-${merchant.replace(/\s+/g, '-')}.pdf`, mediaType: 'application/pdf', pageCount: 1,
      sha256: computeDeterministicChecksum(`${newId}:${spoken}`), pdfProducer: 'Deepgram Nova-3 Voice Attestation',
      pages: [{ page: 1, label: 'Deepgram Voice Transcript', ocrText: `VOICE EXPENSE (Deepgram Nova-3)\nClaimant: ${actor.name}\nDate: ${today}\nMerchant: ${merchant}\n"${spoken}"\nTotal Paid: ${currency} ${(amountMinor / 100).toFixed(2)}` }]
    };

    const draft = createDraft(newId, actor.id, {
      claimType: 'expense', costCentre: mem.suggestions?.[0]?.suggestedCostCentre || actor.costCentre || 'ENG-PLAT',
      purpose: `Voice Expense — ${merchant}`, reimbursementCurrency: 'GBP', splitFunding,
      receipts: [voiceReceipt],
      lines: [{ id: 'line-voice-1', merchant, description: spoken.slice(0, 120), category, date: today, currency, amountMinor, receiptId: rcptId, receiptPage: 1, receiptSha256: voiceReceipt.sha256, reviewed: true, exceptionReason: amountMinor > 10000 && category === 'meals' ? spoken.slice(0, 100) : '' }],
      source: 'deepgram_voice'
    });
    const sem = await this.pinecone.findSemanticDuplicateReceipts(draft);
    draft.semanticMatches = sem.matches;
    await this.pinecone.upsertClaimMemory(draft);
    this.state.claims.unshift(draft);
    this.persist();

    const msg = this.pushAgentMessage({
      role: 'agent', title: `Drafted ${newId} via Deepgram Nova-3`,
      text: `"${spoken}" → ${formatMinorUnits(amountMinor, currency)} at ${merchant} (${category}).`,
      claimId: newId, skillsUsed: ['voice-concierge', 'policy-advisor'], connectorsUsed: ['deepgram', 'pinecone']
    });
    this.broadcast('state_updated', { reason: 'voice_claim_created', claimId: newId });
    return { ok: true, action: 'draft_created', transcript: spoken, deepgramMode: dg.mode, claim: await this.enrichClaim(draft), message: msg };
  }

  async generateSpokenApprovalBrief(actorId, claimId) {
    const claim = this.state.claims.find(c => c.id === claimId);
    if (!claim) throw new Error(`Claim ${claimId} not found.`);
    const enriched = await this.enrichClaim(claim);
    const total = claim.submission?.totalMinor ?? (claim.draftData?.lines ?? []).reduce((s, l) => s + (l.amountMinor || 0), 0);
    const ccy = claim.submission?.currency ?? claim.draftData?.reimbursementCurrency ?? 'GBP';
    const softCount = claim.submission?.policy?.softExceptions?.length ?? 0;
    const claimant = this.state.personas.find(p => p.id === claim.claimantId)?.name ?? claim.claimantId;

    const script = [
      `Approval brief for ${claim.id}, submitted by ${claimant}.`,
      `Total is ${formatMinorUnits(total, ccy)} for ${claim.submission?.purpose || claim.draftData?.purpose}.`,
      `Forensic Trust Score is ${enriched.forensics.trustScore} out of 100.`,
      softCount > 0 ? `There ${softCount === 1 ? 'is 1 policy note' : `are ${softCount} policy notes`} explained by the claimant.` : 'Zero policy exceptions.',
      enriched.forensics.highRiskCount > 0 ? `Caution: ${enriched.forensics.highRiskCount} high-risk forensic alerts require review.` : 'All controls verified. Ready to approve and archive to Box.'
    ].join(' ');

    const tts = await this.deepgram.synthesizeBrief(script);
    this.pushAgentMessage({ role: 'agent', title: `Spoken Brief ready for ${claim.id}`, text: script, claimId: claim.id, skillsUsed: ['voice-concierge'], connectorsUsed: ['deepgram'] });
    return { ok: true, claimId: claim.id, script, ...tts };
  }

  async createFraudStressTestClaim(actorId) {
    const actor = this.getActor(actorId);
    const claimId = this.nextId('CLM');
    const receipts = getSyntheticFraudStressTestReceipts();
    const lines = receipts.map((r, i) => ({ id: `line-frd-${i + 1}`, merchant: r.extraction.merchant, description: r.extraction.description, category: r.extraction.category, date: r.extraction.date, currency: r.extraction.currency, amountMinor: r.extraction.proposedAmountMinor, receiptId: r.id, receiptPage: 1, receiptSha256: r.sha256, reviewed: true }));
    const draft = createDraft(claimId, actor.id, { claimType: 'expense', costCentre: actor.costCentre || 'ENG-PLAT', purpose: 'Forensic Control Test — Synthetic Canva PDF + Prompt Injection + Split Dinner', reimbursementCurrency: 'GBP', receipts, lines, source: 'fraud_stress_test' });
    const sem = await this.pinecone.findSemanticDuplicateReceipts(draft);
    draft.semanticMatches = sem.matches;
    this.state.claims.unshift(draft);
    this.persist();

    const enriched = await this.enrichClaim(draft);
    this.pushAgentMessage({
      role: 'agent', title: `Forensic Shield flagged ${claimId} (Trust Score ${enriched.forensics.trustScore}/100)`,
      text: `Detected ${enriched.forensics.findings.length} pre-payment threats: Canva PDF metadata, hidden prompt-injection text, VAT arithmetic tampering, and split-dinner threshold avoidance.`,
      claimId, skillsUsed: ['forensic-shield'], connectorsUsed: ['pinecone']
    });
    this.broadcast('state_updated', { reason: 'fraud_stress_test', claimId });
    return { ok: true, claim: enriched };
  }

  async mergeClaimPacket(actorId, claimId, { orderIds = null } = {}) {
    const claim = this.state.claims.find(c => c.id === claimId);
    if (!claim) throw new Error(`Claim ${claimId} not found.`);
    if (Array.isArray(orderIds) && orderIds.length === (claim.receipts?.length ?? 0)) {
      const byId = new Map(claim.receipts.map(r => [r.id, r]));
      claim.receipts = orderIds.map(id => byId.get(id)).filter(Boolean);
    }
    if (!claim.receipts?.length) throw new Error('No receipts attached to merge.');
    const claimantName = this.state.personas.find(p => p.id === claim.claimantId)?.name ?? claim.externalGuest?.name ?? claim.claimantId;
    const merged = await mergeEvidencePacket(pdfLib, this.hydrateReceiptsForMerge(claim.receipts), { claimId: claim.id, claimType: claim.claimType, purpose: claim.submission?.purpose || claim.draftData?.purpose || 'Expense Claim', claimantName, costCentre: claim.costCentre, includeCoverIndex: true });
    const diskPath = this.db.savePacketPdf(claim.id, merged.pdfBytes);
    claim.mergedPacket = { filename: merged.filename, totalPages: merged.totalPages, coverPage: merged.coverPage, checksum: merged.checksum, diskPath, pageMapEntries: [...merged.pageMap.entries()] };
    for (const l of claim.draftData?.lines ?? []) { const m = merged.pageMap.get(l.receiptId); if (m) { l.mergedPage = m.startPage; l.mergedRange = m.rangeLabel; } }
    this.persist();
    this.broadcast('state_updated', { reason: 'packet_merged', claimId: claim.id });
    return { ok: true, mergedPacket: claim.mergedPacket };
  }

  async reorderClaimReceipts(claimId, fromIndex, toIndex) {
    const claim = this.state.claims.find(c => c.id === claimId);
    if (!claim) throw new Error(`Claim ${claimId} not found.`);
    claim.receipts = reorderStack(claim.receipts ?? [], fromIndex, toIndex);
    this.persist();
    return this.mergeClaimPacket(claim.claimantId, claimId);
  }

  // ---- Submit & Decide + Automated Transactional Emails (Resend) + Box Archival ----
  async submitClaim(actorId, claimId, body = {}) {
    const actor = this.getActor(actorId);
    const idx = this.state.claims.findIndex(c => c.id === claimId);
    if (idx < 0) throw new Error(`Claim ${claimId} not found.`);
    const claim = this.state.claims[idx];

    const purpose = body.purpose ?? claim.draftData.purpose;
    const lines = body.lines ?? claim.draftData.lines;
    const ccCode = body.costCentre ?? claim.costCentre ?? actor.costCentre ?? 'ENG-PLAT';
    const cc = this.state.costCentres.find(c => c.code === ccCode) ?? this.state.costCentres[0];
    const route = resolveApproverRoute(actor.id, cc);
    if (!route.ok) throw new Error(route.message);

    const quotes = new Map();
    const reimbCcy = body.reimbursementCurrency ?? claim.draftData.reimbursementCurrency ?? 'GBP';
    lines.forEach((l, i) => {
      if (l.currency !== reimbCcy) {
        const q = getReferenceFxQuote(l.currency, reimbCcy, l.date || new Date().toISOString().slice(0, 10));
        if (q) quotes.set(i, q);
      }
    });
    const polEval = evaluatePolicy({ claimType: claim.claimType, purpose, lines, invoiceMetadata: body.invoiceMetadata ?? claim.draftData.invoiceMetadata }, this.state.policy, { referenceDate: new Date().toISOString().slice(0, 10), claimId: claim.id, claimantId: actor.id, purchaseOrders: this.state.purchaseOrders, quotes });
    const updated = submit(claim, actor, claim.version, { claimType: claim.claimType, purpose, attestationVersion: 'ATT-2026.1', attested: true, reimbursementCurrency: reimbCcy, invoiceMetadata: body.invoiceMetadata ?? claim.draftData.invoiceMetadata, lines }, route, quotes, { policyEvaluation: polEval });
    if (body.splitFunding) updated.splitFunding = body.splitFunding;
    this.state.claims[idx] = updated;
    this.persist();

    await this.pinecone.upsertClaimMemory(updated);
    const approver = this.state.personas.find(p => p.id === updated.approverId);
    const enriched = await this.enrichClaim(updated);

    if (approver?.email) {
      await this.dispatchEmail({
        template: 'approver_action_required',
        to: approver.email,
        subject: `[Action Required] ${updated.id} · ${formatMinorUnits(updated.submission.totalMinor, updated.submission.currency)} · Trust ${enriched.forensics.trustScore}/100`,
        text: `${actor.name} submitted ${updated.id} ("${updated.submission.purpose}") for ${formatMinorUnits(updated.submission.totalMinor, updated.submission.currency)} under Cost Centre ${updated.costCentre}.\n\nForensic Shield: ${enriched.forensics.laneLabel} (${enriched.forensics.trustScore}/100).\nExceptions: ${polEval.softExceptions.length}.\n\nReview the Evidence Packet or listen to the 20s Voice Brief in claimIT.`
      });
    }
    await this.workos.emitAuditEvent({ action: 'claim_submitted', actorId: actor.id, actorName: actor.name, targetId: updated.id, metadata: { totalMinor: updated.submission.totalMinor, approverId: updated.approverId } });

    this.pushAgentMessage({
      role: 'agent', title: `Submitted ${updated.id} and notified ${approver?.name || updated.approverId}`,
      text: `Frozen as Revision R${updated.reviewRevision} (${formatMinorUnits(updated.submission.totalMinor, updated.submission.currency)}). Approval request email dispatched via Resend.`,
      claimId: updated.id, skillsUsed: ['governance-payout'], connectorsUsed: ['resend', 'workos', 'pinecone']
    });
    this.broadcast('state_updated', { reason: 'claim_submitted', claimId: updated.id });
    return { ok: true, claim: enriched };
  }

  async decideClaim(actorId, claimId, { decision, reason = '', acknowledgeExceptions = false } = {}) {
    const actor = this.getActor(actorId);
    const idx = this.state.claims.findIndex(c => c.id === claimId);
    if (idx < 0) throw new Error(`Claim ${claimId} not found.`);
    const claim = this.state.claims[idx];

    const updated = decide(claim, actor, claim.version, decision, reason, { acknowledgeExceptions });
    this.state.claims[idx] = updated;

    if (decision === 'approve') {
      let pdfBytes = this.db.readPacketPdf(updated.id);
      if (!pdfBytes && updated.receipts?.length) {
        const merged = await mergeEvidencePacket(pdfLib, this.hydrateReceiptsForMerge(updated.receipts), { claimId: updated.id, claimType: updated.claimType, purpose: updated.submission.purpose, claimantName: this.state.personas.find(p => p.id === updated.claimantId)?.name ?? updated.externalGuest?.name ?? updated.claimantId, costCentre: updated.costCentre });
        pdfBytes = merged.pdfBytes;
        const diskPath = this.db.savePacketPdf(updated.id, pdfBytes);
        updated.mergedPacket = { filename: merged.filename, totalPages: merged.totalPages, coverPage: merged.coverPage, checksum: merged.checksum, diskPath, pageMapEntries: [...merged.pageMap.entries()] };
      }
      const boxRes = await this.box.archiveEvidencePacket({ claimId: updated.id, filename: updated.mergedPacket?.filename ?? `claimIT-Packet-${updated.id}.pdf`, pdfBytes, metadata: { costCentre: updated.costCentre, totalMinor: updated.submission.totalMinor, currency: updated.submission.currency } });
      if (updated.mergedPacket) {
        updated.mergedPacket.boxFileId = boxRes.record.boxFileId;
        updated.mergedPacket.boxLink = boxRes.record.sharedLink;
        updated.mergedPacket.boxPath = boxRes.record.boxPath;
      }
    }

    const claimantEmail = this.state.personas.find(p => p.id === updated.claimantId)?.email ?? updated.externalGuest?.email;
    if (claimantEmail) {
      await this.dispatchEmail({
        template: decision === 'approve' ? 'claim_approved' : 'claim_changes_requested',
        to: claimantEmail,
        subject: decision === 'approve' ? `[Approved] ${updated.id} queued for Finance payout` : `[Action Required] ${updated.id} returned by ${actor.name}`,
        text: decision === 'approve'
          ? `Good news — ${actor.name} approved ${updated.id} (${formatMinorUnits(updated.submission.totalMinor, updated.submission.currency)}). Your merged Evidence Packet has been archived to Box (${updated.mergedPacket?.boxPath || this.state.boxArchivePath}) and queued for the next payout batch.`
          : `${actor.name} returned ${updated.id} for changes: "${reason}".`
      });
    }
    await this.workos.emitAuditEvent({ action: `claim_${decision}`, actorId: actor.id, actorName: actor.name, targetId: updated.id, metadata: { decision, reviewRevision: updated.reviewRevision } });
    this.persist();

    this.pushAgentMessage({
      role: 'agent', title: decision === 'approve' ? `${updated.id} approved, filed to Box & claimant notified` : `${updated.id} returned for revision`,
      text: decision === 'approve' ? `Merged PDF archived to Box (${updated.mergedPacket?.boxFileId}) and approval email sent via Resend.` : `Returned with note: "${reason}".`,
      claimId: updated.id, skillsUsed: ['box-vault', 'governance-payout'], connectorsUsed: ['box', 'resend', 'workos']
    });
    this.broadcast('state_updated', { reason: `claim_${decision}`, claimId: updated.id });
    return { ok: true, claim: await this.enrichClaim(updated) };
  }

  // ---- Finance Batch + Sprite Checkpoint + Remittance Advice Emails ----
  async createFinanceBatch(actorId, { payoutCurrency = 'GBP' } = {}) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'claim:batch_export', null, { delegations: this.state.delegations });
    const eligible = this.state.claims.filter(c => c.status === 'approved' && c.submission?.currency === payoutCurrency && c.claimantId !== actor.id && c.decision?.actorId !== actor.id);
    if (eligible.length === 0) throw new Error(`No independent approved ${payoutCurrency} claims ready for payout.`);

    const cp = await this.checkpoints.createCheckpoint({ label: `pre-batch-${payoutCurrency}`, triggerReason: `Automatic Sprite checkpoint before sealing ${eligible.length}-claim payout batch`, actorId: actor.id, claimsCount: this.state.claims.length, batchesCount: this.state.batches.length });
    const batchId = `BAT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(this.state.batches.length + 1).padStart(2, '0')}`;
    const result = createAndCloseBatch(batchId, this.state.entityId, payoutCurrency, eligible, actor, this.state.supportedErpPayouts);
    if (!result.ok) throw new Error(result.error);

    for (const u of result.claims) {
      const i = this.state.claims.findIndex(c => c.id === u.id);
      if (i >= 0) this.state.claims[i] = u;
      const recipientEmail = this.state.personas.find(p => p.id === u.claimantId)?.email ?? u.externalGuest?.email;
      const bankSummary = this.state.bankProfiles[u.claimantId]?.maskedSummary ?? 'Verified payout rail';
      if (recipientEmail) {
        await this.dispatchEmail({
          template: 'payout_remittance',
          to: recipientEmail,
          subject: `[Remittance Advice] ${u.payableId} · ${formatMinorUnits(u.submission.totalMinor, payoutCurrency)} scheduled`,
          text: `Your approved claim ${u.id} has been sealed into Finance Batch ${batchId}.\nPayable Reference: ${u.payableId}\nAmount: ${formatMinorUnits(u.submission.totalMinor, payoutCurrency)}\nDestination: ${bankSummary}`
        });
      }
    }

    const csvExport = generateErpCsv(result.batch, this.state.claims, { payeeMappings: this.state.payeeMappings, policy: this.state.policy });
    const boxBatch = await this.box.archiveEvidencePacket({ claimId: batchId, filename: csvExport.filename, pdfBytes: Buffer.from(csvExport.csv, 'utf8'), metadata: { batchId, checksum: csvExport.checksum } });
    const batchRecord = { ...result.batch, checkpointId: cp.checkpointId, csvChecksum: csvExport.checksum, boxFileId: boxBatch.record.boxFileId };
    this.state.batches.unshift(batchRecord);

    await this.workos.emitAuditEvent({ action: 'finance_batch_closed', actorId: actor.id, actorName: actor.name, targetId: batchId, metadata: { claimCount: eligible.length, totalMinor: result.batch.totalMinor, checkpointId: cp.checkpointId } });
    this.persist();
    this.broadcast('state_updated', { reason: 'batch_created', batchId });
    return { ok: true, batch: batchRecord, checkpoint: cp };
  }

  exportBatchFile(actorId, batchId, format = 'csv') {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'claim:batch_export', null, { delegations: this.state.delegations });
    const batch = this.state.batches.find(b => b.batchId === batchId);
    if (!batch) throw new Error(`Batch ${batchId} not found.`);
    if (format === 'bacs') { const f = generateBacsPaymentFile(batch, this.state.claims, this.state.bankProfiles); return { filename: f.filename, contentType: 'text/csv; charset=utf-8', content: f.content, checksum: f.checksum }; }
    if (format === 'sepa') { const f = generateSepaPain001Xml(batch, this.state.claims, this.state.bankProfiles); return { filename: f.filename, contentType: 'application/xml; charset=utf-8', content: f.content, checksum: f.checksum }; }
    const f = generateErpCsv(batch, this.state.claims, { payeeMappings: this.state.payeeMappings, policy: this.state.policy });
    return { filename: f.filename, contentType: 'text/csv; charset=utf-8', content: f.csv, checksum: f.checksum };
  }

  // ---- Legal Holds, GDPR Art. 17 & Box Regulator Audit Room ----
  async placeHold(actorId, input) {
    const actor = this.getActor(actorId);
    const cp = await this.checkpoints.createCheckpoint({ label: `legal-hold-${input.matterId}`, triggerReason: `Sprite snapshot upon Legal Hold (${input.matterId})`, actorId: actor.id, claimsCount: this.state.claims.length, batchesCount: this.state.batches.length });
    this.state.legalHolds = placeLegalHold(this.state.legalHolds, actor, input, { delegations: this.state.delegations });
    await this.workos.emitAuditEvent({ action: 'legal_hold_placed', actorId: actor.id, actorName: actor.name, targetId: input.targetId, metadata: { matterId: input.matterId, checkpointId: cp.checkpointId } });
    this.persist();
    this.broadcast('state_updated', { reason: 'legal_hold_placed' });
    return { ok: true, legalHolds: this.state.legalHolds, checkpoint: cp };
  }

  async releaseHold(actorId, holdId, releaseNote) {
    const actor = this.getActor(actorId);
    this.state.legalHolds = releaseLegalHold(this.state.legalHolds, actor, holdId, releaseNote, { delegations: this.state.delegations });
    this.persist();
    this.broadcast('state_updated', { reason: 'legal_hold_released' });
    return { ok: true, legalHolds: this.state.legalHolds };
  }

  async exportAuditPack(actorId, matterId = 'HMRC-2026-AUDIT') {
    const actor = this.getActor(actorId);
    const pack = buildRegulatorAuditPack(this.state, actor, { delegations: this.state.delegations });
    const boxRoom = await this.box.createRegulatorAuditRoom({ matterId, entityId: this.state.entityId, auditPackFilename: pack.filename, auditPackChecksum: pack.checksum });
    await this.workos.emitAuditEvent({ action: 'regulator_audit_pack_exported', actorId: actor.id, actorName: actor.name, targetId: matterId, metadata: { checksum: pack.checksum, boxRoomUrl: boxRoom.room.shareUrl } });
    this.persist();
    this.broadcast('state_updated', { reason: 'audit_pack_exported' });
    return { ok: true, ...pack, boxRoom: boxRoom.room };
  }

  // ---- Omnibar Conversational Agent ----
  async handleAgentChat(actorId, rawMessage, { activeClaimId = null } = {}) {
    const actor = this.getActor(actorId);
    const text = String(rawMessage ?? '').trim();
    if (!text) throw new Error('Message is required.');
    this.pushAgentMessage({ role: 'user', actorName: actor.name, text });

    if (/\bbox\b.*(inbox|poll|sync|ingest|pull|receipt|import)/i.test(text) || /import.*box/i.test(text)) return this.ingestFromBox(actorId);
    if (/sync.*policy|box.*policy/i.test(text)) {
      const synced = await this.box.syncPolicyDocument();
      const msg = this.pushAgentMessage({ role: 'agent', title: `Synced Policy ${synced.policyVersion} from Box`, text: `Indexed ${synced.sections.length} policy clauses from ${synced.boxPath}.`, skillsUsed: ['box-vault', 'policy-advisor'], connectorsUsed: ['box', 'pinecone'] });
      return { ok: true, action: 'policy_synced', message: msg };
    }
    if (/fraud|stress.?test|canva|smurf/i.test(text)) return this.createFraudStressTestClaim(actorId);
    const briefMatch = text.match(/(?:brief|speak|audio|read).+?((?:CLM|INV)-\d+)/i);
    if (briefMatch) return this.generateSpokenApprovalBrief(actorId, briefMatch[1].toUpperCase());
    const approveMatch = text.match(/\bapprove\s+(?:claim\s+)?((?:CLM|INV)-\d+)\b/i);
    if (approveMatch) return this.decideClaim(actorId, approveMatch[1].toUpperCase(), { decision: 'approve', reason: `Approved via agent command by ${actor.name}`, acknowledgeExceptions: true });
    if (/(?:paid|spent|bought|dinner|taxi|hotel|train|flight|lunch|coffee|split).+?(?:£|€|\$|\d+)/i.test(text)) return this.processVoiceExpense(actorId, { claimId: activeClaimId, transcript: text });

    const rag = await this.pinecone.queryPolicyRag(text);
    const top = rag.citations?.[0];
    const catMatch = text.match(/\b(lodging|hotel|meals?|dinner|transport|rail|taxi|flights?|supplies|invoice|consulting|software)\b/i);
    let note = '';
    if (catMatch) {
      const norm = catMatch[1].toLowerCase().replace(/^hotel$/, 'lodging').replace(/^meals?$|dinner/, 'meals').replace(/rail|taxi/, 'transport').replace(/flights?/, 'flights').replace(/invoice/, 'consulting');
      const g = getPolicyGuidanceForCategory(norm, this.state.policy);
      if (g.found) note = ` Limit (${g.policyVersion}): ${g.label} cap is ${g.ceilingFormatted}, GL ${g.glAccount}.`;
    }
    const msg = this.pushAgentMessage({ role: 'agent', title: `Policy Guidance (${this.state.policy.policyVersion} via Pinecone)`, text: `${top ? `${top.title}: ${top.text} [${top.section}]` : 'Checked Box policy vault.'}${note}`, skillsUsed: ['policy-advisor'], connectorsUsed: ['pinecone', 'box'] });
    return { ok: true, action: 'policy_rag', citations: rag.citations, message: msg };
  }

  // ---- Zero-Seat External Guest Invitations (Sends Real Magic Link + OTP Email via Resend!) ----
  async createGuestInvite(actorId, { guestName, guestEmail, eventName, costCentre = 'ENG-PLAT', maxAmountMinor = 80000, currency = 'GBP', baseUrl = '' }) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'guest:invite', null, { delegations: this.state.delegations });
    const invite = {
      token: `guest-${randomUUID().slice(0, 10)}`,
      otpCode: String(Math.floor(100000 + Math.random() * 900000)),
      guestName: String(guestName || '').trim(),
      guestEmail: String(guestEmail || '').trim(),
      eventName: String(eventName || 'Visiting Guest Reimbursement').trim(),
      costCentre, sponsorId: actor.id, maxAmountMinor: Number(maxAmountMinor) || 80000, currency,
      status: 'invited', createdAt: new Date().toISOString(), claimId: null
    };
    if (!invite.guestName || !invite.guestEmail) throw new Error('Guest name and email are required.');
    this.state.guestInvitations.unshift(invite);

    const portalLink = `${baseUrl || 'https://claimit-hackmas-cavrj.sprites.app'}/guest/${invite.token}`;
    const mail = await this.dispatchEmail({
      template: 'external_guest_invite',
      to: invite.guestEmail,
      subject: `[${this.state.entityName}] Submit expenses for ${invite.eventName}`,
      text: `Hi ${invite.guestName},\n\n${actor.name} invited you to submit reimbursable expenses for "${invite.eventName}" (spend cap: ${formatMinorUnits(invite.maxAmountMinor, invite.currency)}).\n\nNo account is required. Open your private portal link and enter your 6-digit verification code:\nLink: ${portalLink}\nVerification Code (OTP): ${invite.otpCode}`
    });
    this.persist();
    this.broadcast('state_updated', { reason: 'guest_invited' });
    return { invite, email: mail.record };
  }

  async submitGuestClaim(token, payload) {
    const invite = this.state.guestInvitations.find(g => g.token === token);
    if (!invite) throw new Error('Invalid or expired guest invitation.');
    if (String(payload.otpCode).trim() !== invite.otpCode) throw new Error('Invalid 6-digit verification code.');

    const guestAccountId = `guest-${invite.token}`;
    const bank = saveClaimantBankProfile(this.state.bankProfiles[guestAccountId], {
      accountId: guestAccountId, legalName: invite.guestName, email: invite.guestEmail,
      department: `External Guest (${invite.eventName})`, rail: payload.rail || 'sepa_iban',
      bankName: payload.bankName || 'Guest Bank', accountHolderName: payload.accountHolderName || invite.guestName,
      sortCode: payload.sortCode, accountNumber: payload.accountNumber, iban: payload.iban, bic: payload.bic, routingNumber: payload.routingNumber
    }, guestAccountId);
    this.state.bankProfiles[guestAccountId] = bank;

    const amountMinor = parseMinorUnits(String(payload.amountDecimal || '0'), invite.currency);
    if (!amountMinor) throw new Error('Enter a valid expense amount.');

    const claimId = this.nextId('EXT');
    const today = new Date().toISOString().slice(0, 10);
    const receipts = [];

    // Support real uploaded guest receipt PDF/photo if attached!
    if (Array.isArray(payload.files) && payload.files.length > 0) {
      for (const f of payload.files) {
        const cleanB64 = String(f.base64Data ?? '').replace(/^data:[^;]+;base64,/, '');
        const bytes = cleanB64 ? Buffer.from(cleanB64, 'base64') : null;
        const mimeType = f.mimeType || 'application/pdf';
        const meta = await inspectUploadedFile({ filename: f.filename, mimeType, bytes });
        const rcptId = `rcpt-guest-${randomUUID().slice(0, 8)}`;
        if (bytes) this.receiptBlobs.set(rcptId, bytes);
        receipts.push({
          id: rcptId, filename: f.filename, mediaType: mimeType, pageCount: meta.pageCount,
          sha256: computeDeterministicChecksum(`${claimId}:${f.filename}:${bytes?.length ?? 0}`),
          pdfProducer: meta.pdfProducer, pdfCreator: meta.pdfCreator,
          pages: [{ page: 1, label: 'Guest Uploaded Evidence', ocrText: meta.asciiHint || `${invite.eventName}\nGuest: ${invite.guestName}\nTotal Paid: ${invite.currency} ${(amountMinor / 100).toFixed(2)}` }]
        });
      }
    } else {
      const rcptId = `rcpt-guest-${Date.now().toString(36)}`;
      receipts.push({
        id: rcptId, filename: payload.receiptFilename || 'Guest-Travel-Receipt.pdf', mediaType: 'application/pdf', pageCount: 1,
        sha256: computeDeterministicChecksum(`${claimId}:${amountMinor}`), pdfProducer: 'claimIT External Guest Portal',
        pages: [{ page: 1, label: 'Guest Receipt', ocrText: `${invite.eventName}\nGuest: ${invite.guestName}\nTotal Paid: ${invite.currency} ${(amountMinor / 100).toFixed(2)}` }]
      });
    }

    let claim = createDraft(claimId, guestAccountId, {
      claimType: 'external_expense', costCentre: invite.costCentre,
      purpose: `${invite.eventName} — ${payload.description || 'Travel Reimbursement'}`,
      reimbursementCurrency: invite.currency,
      externalGuest: { name: invite.guestName, email: invite.guestEmail, sponsorId: invite.sponsorId, token: invite.token },
      receipts
    });
    const lines = [{
      id: 'line-ext-1', merchant: payload.merchant || 'Travel Provider', description: payload.description || invite.eventName,
      category: payload.category || 'transport', date: payload.date || today, currency: invite.currency, amountMinor,
      receiptId: receipts[0].id, receiptPage: 1, receiptSha256: receipts[0].sha256,
      exceptionReason: amountMinor > 15000 ? 'Pre-approved visiting speaker reimbursement.' : '', reviewed: true
    }];
    claim.draftData.lines = lines;
    const polEval = evaluatePolicy({ purpose: claim.draftData.purpose, lines }, this.state.policy, { referenceDate: today, claimId, claimantId: guestAccountId });
    claim = submit(claim, { id: guestAccountId, roles: ['external_claimant'] }, 0, { purpose: claim.draftData.purpose, attestationVersion: 'ATT-GUEST-2026.1', attested: true, reimbursementCurrency: invite.currency, lines }, { approverId: invite.sponsorId, costCentre: invite.costCentre }, new Map(), { policyEvaluation: polEval });

    // Merge uploaded guest receipts into indexed PDF packet immediately
    const merged = await mergeEvidencePacket(pdfLib, this.hydrateReceiptsForMerge(receipts), { claimId, claimType: 'external_expense', purpose: claim.submission.purpose, claimantName: invite.guestName, costCentre: invite.costCentre, includeCoverIndex: true });
    const diskPath = this.db.savePacketPdf(claimId, merged.pdfBytes);
    claim.mergedPacket = { filename: merged.filename, totalPages: merged.totalPages, coverPage: merged.coverPage, checksum: merged.checksum, diskPath, pageMapEntries: [...merged.pageMap.entries()] };

    invite.status = 'submitted';
    invite.claimId = claimId;
    this.state.claims.unshift(claim);
    this.persist();

    const sponsor = this.state.personas.find(p => p.id === invite.sponsorId);
    if (sponsor?.email) {
      await this.dispatchEmail({
        template: 'approver_action_required',
        to: sponsor.email,
        subject: `[External Guest Claim] ${claimId} from ${invite.guestName} (${formatMinorUnits(amountMinor, invite.currency)})`,
        text: `Visiting guest ${invite.guestName} verified their 6-digit OTP and submitted ${claimId} (${formatMinorUnits(amountMinor, invite.currency)}) for "${invite.eventName}". Bank rail validated (${bank.maskedSummary}). Review in claimIT.`
      });
    }
    await this.pinecone.upsertClaimMemory(claim);
    await this.workos.emitAuditEvent({ action: 'external_guest_claim_submitted', actorId: guestAccountId, actorName: invite.guestName, targetId: claimId, metadata: { totalMinor: amountMinor } });
    this.broadcast('state_updated', { reason: 'guest_claim_submitted', claimId });
    return { ok: true, claimId, status: claim.status, maskedBank: bank.maskedSummary, totalFormatted: formatMinorUnits(amountMinor, invite.currency) };
  }
}
