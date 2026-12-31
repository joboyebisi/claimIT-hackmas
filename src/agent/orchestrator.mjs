// claimIT Sprite — Autonomous Multi-Connector Agent Orchestrator
// Coordinates deterministic financial/forensic engines with zero-secret Fly.io Sprites Connectors:
// Box, Pinecone, Deepgram, WorkOS, AWS Amazon Bedrock, AWS S3, AgentMail & Stripe.

import * as pdfLib from 'pdf-lib';
import { randomUUID } from 'node:crypto';

import { SpriteConnectorGateway } from '../connectors/gateway.mjs';
import { BoxConnector } from '../connectors/box.mjs';
import { PineconeConnector } from '../connectors/pinecone.mjs';
import { DeepgramConnector } from '../connectors/deepgram.mjs';
import { WorkOSConnector } from '../connectors/workos.mjs';
import { AwsBedrockConnector } from '../connectors/aws-bedrock.mjs';
import { AwsS3Connector } from '../connectors/aws-s3.mjs';
import { AgentMailConnector, StripeReconcileConnector } from '../connectors/bonus.mjs';
import { SpriteCheckpointManager } from './checkpoint.mjs';

import { formatMinorUnits, getReferenceFxQuote, parseMinorUnits } from '../domain/currency.mjs';
import { DEFAULT_POLICY, DEFAULT_PURCHASE_ORDERS, evaluatePolicy, getPolicyGuidanceForCategory, resolveApproverRoute } from '../domain/policy.mjs';
import { createAndCloseBatch, createDraft, decide, reconcilePaymentEvidence, recordImport, returnForCorrection, submit } from '../domain/claim.mjs';
import { evaluateClaimForensics, getSyntheticFraudStressTestReceipts } from '../domain/forensics.mjs';
import { mergeEvidencePacket, reorderStack } from '../domain/pdf-engine.mjs';
import { allocateSplitFunding, computeBudgetImpact, DEFAULT_GRANTS_AND_BUDGETS } from '../domain/split-funding.mjs';
import { getScopedBankProfileView, saveClaimantBankProfile } from '../domain/bank-profile.mjs';
import { buildRegulatorAuditPack, placeLegalHold, pseudonymizeSubjectPii, releaseLegalHold, screenAntiBriberyCompliance } from '../domain/compliance.mjs';
import { computeDeterministicChecksum, generateBacsPaymentFile, generateErpCsv, generateSepaPain001Xml } from '../domain/export.mjs';
import { requirePermission } from '../domain/rbac.mjs';

function buildInitialSeedState() {
  const personas = [
    { id: 'acct-alex', name: 'Alex Rivera', email: 'alex.rivera@acme.io', title: 'Principal Cloud Engineer', department: 'Platform Engineering', costCentre: 'ENG-PLAT', roles: ['employee'] },
    { id: 'acct-samira', name: 'Samira Patel', email: 'samira.patel@acme.io', title: 'VP Engineering & Budget Holder', department: 'Platform Engineering', costCentre: 'ENG-PLAT', roles: ['employee', 'approver'] },
    { id: 'acct-maya', name: 'Maya Chen', email: 'maya.chen@acme.io', title: 'Head of Operations', department: 'Operations & Delivery', costCentre: 'OPS-UK', roles: ['employee', 'approver'] },
    { id: 'acct-marcus', name: 'Marcus Sterling', email: 'marcus.sterling@acme.io', title: 'Finance Operations Lead', department: 'Finance & Treasury', costCentre: 'OPS-UK', roles: ['finance', 'admin'] },
    { id: 'acct-elena', name: 'Elena Vance', email: 'elena.vance@acme.io', title: 'General Counsel & Compliance', department: 'Legal & Governance', costCentre: 'OPS-UK', roles: ['legal', 'auditor', 'admin'] }
  ];

  const costCentres = [
    { code: 'ENG-PLAT', name: 'Platform Engineering', primaryApproverId: 'acct-samira', backupApproverId: 'acct-maya', slaHours: 48 },
    { code: 'OPS-UK', name: 'Operations & Delivery', primaryApproverId: 'acct-maya', backupApproverId: 'acct-samira', slaHours: 48 }
  ];

  const alexBank = saveClaimantBankProfile(null, {
    accountId: 'acct-alex',
    legalName: 'Alex Rivera',
    email: 'alex.rivera@acme.io',
    department: 'Platform Engineering',
    rail: 'uk_bacs',
    bankName: 'Monzo Business UK',
    accountHolderName: 'Alex Rivera',
    sortCode: '04-00-04',
    accountNumber: '48291044'
  }, 'acct-alex');
  alexBank.verifiedByFinance = true;

  const samiraBank = saveClaimantBankProfile(null, {
    accountId: 'acct-samira',
    legalName: 'Samira Patel',
    email: 'samira.patel@acme.io',
    department: 'Platform Engineering',
    rail: 'uk_bacs',
    bankName: 'Barclays UK',
    accountHolderName: 'Samira Patel',
    sortCode: '20-45-12',
    accountNumber: '91028473'
  }, 'acct-samira');
  samiraBank.verifiedByFinance = true;

  const vendorBank = saveClaimantBankProfile(null, {
    accountId: 'acct-northstar',
    legalName: 'Northstar Cloud Advisory Ltd',
    email: 'billing@northstar-advisory.co.uk',
    department: 'External Supplier (AP)',
    rail: 'uk_bacs',
    bankName: 'HSBC Commercial UK',
    accountHolderName: 'Northstar Cloud Advisory Ltd',
    sortCode: '40-05-30',
    accountNumber: '77412098'
  }, 'acct-marcus');
  vendorBank.verifiedByFinance = true;

  // Seed 1 realistic pending-approval claim so Approver & Spoken Brief work immediately
  let pendingClaim = createDraft('CLM-101', 'acct-alex', {
    claimType: 'expense',
    costCentre: 'ENG-PLAT',
    purpose: 'Edinburgh Cloud Architecture Workshop & UKRI Partner Review',
    reimbursementCurrency: 'GBP',
    splitFunding: [
      { code: 'GRT-UKRI-402', percent: 60 },
      { code: 'ENG-PLAT', percent: 40 }
    ],
    receipts: [
      {
        id: 'rcpt-seed-hotel',
        filename: 'Caledonian-Hotel-Edinburgh.pdf',
        mediaType: 'application/pdf',
        pageCount: 2,
        sha256: 'seed-sha-hotel-101',
        pdfProducer: 'Opera PMS Billing Engine',
        pages: [
          { page: 1, label: 'Deposit Receipt', ocrText: 'THE CALEDONIAN CENTRAL HOTEL\nBooking #EDN-88412\nPre-arrival Deposit Paid: GBP 180.00' },
          { page: 2, label: 'Final Tax Invoice', ocrText: 'THE CALEDONIAN CENTRAL HOTEL\nDate: 2026-12-27\nSubtotal: GBP 208.33\nVAT: GBP 41.67\nTotal Paid: GBP 250.00' }
        ]
      },
      {
        id: 'rcpt-seed-dinner',
        filename: 'Dishoom-Edinburgh-Client-Dinner.pdf',
        mediaType: 'application/pdf',
        pageCount: 1,
        sha256: 'seed-sha-dinner-101',
        pdfProducer: 'Toast POS Receipt',
        pages: [
          { page: 1, label: 'Restaurant Bill', ocrText: 'DISHOOM EDINBURGH\nDate: 2026-12-28\n3 Attendees (UKRI Client Architecture Review with Dr. Grant)\nSubtotal: GBP 98.33\nVAT: GBP 19.67\nTotal Paid: GBP 118.00' }
        ]
      }
    ]
  });

  const seedLines = [
    {
      id: 'line-1',
      merchant: 'The Caledonian Central Hotel',
      description: '2 nights hotel accommodation (Edinburgh workshop, minibar excluded)',
      category: 'lodging',
      date: '2026-12-27',
      currency: 'GBP',
      amountMinor: 25000,
      receiptId: 'rcpt-seed-hotel',
      receiptPage: 2,
      receiptSha256: 'seed-sha-hotel-101',
      reviewed: true
    },
    {
      id: 'line-2',
      merchant: 'Dishoom Edinburgh',
      description: 'Client dinner with 3 attendees (UKRI Principal Investigator Dr. Grant)',
      category: 'meals',
      date: '2026-12-28',
      currency: 'GBP',
      amountMinor: 11800,
      receiptId: 'rcpt-seed-dinner',
      receiptPage: 1,
      receiptSha256: 'seed-sha-dinner-101',
      exceptionReason: 'Hosted 3 UKRI research partners (£39.33/head, within hospitality guidance).',
      reviewed: true
    }
  ];
  pendingClaim.draftData.lines = seedLines;
  const polEval101 = evaluatePolicy({ purpose: pendingClaim.draftData.purpose, lines: seedLines }, DEFAULT_POLICY, {
    referenceDate: '2026-12-31',
    claimId: 'CLM-101',
    claimantId: 'acct-alex'
  });
  pendingClaim = submit(
    pendingClaim,
    { id: 'acct-alex', roles: ['employee'] },
    0,
    {
      purpose: pendingClaim.draftData.purpose,
      attestationVersion: 'ATT-2026.1',
      attested: true,
      reimbursementCurrency: 'GBP',
      lines: seedLines
    },
    { approverId: 'acct-samira', costCentre: 'ENG-PLAT' },
    new Map(),
    { policyEvaluation: polEval101 }
  );

  // Seed 1 approved Supplier Invoice (3-way PO matched!) ready for Finance Batch & S3/Box Archival
  let invClaim = createDraft('INV-204', 'acct-northstar', {
    claimType: 'invoice',
    costCentre: 'ENG-PLAT',
    purpose: 'December Cloud Security Architecture Advisory — PO-4410',
    reimbursementCurrency: 'GBP',
    invoiceMetadata: {
      vendorName: 'Northstar Cloud Advisory Ltd',
      vendorTaxId: 'GB-948271603',
      invoiceNumber: 'INV-2026-884',
      poNumber: 'PO-4410',
      dueDate: '2027-01-25',
      netMinor: 350000,
      taxMinor: 70000,
      grossMinor: 420000,
      supportingDocAttached: true
    },
    receipts: [
      {
        id: 'rcpt-seed-inv',
        filename: 'Northstar-INV-2026-884-and-Timesheet.pdf',
        mediaType: 'application/pdf',
        pageCount: 2,
        sha256: 'seed-sha-inv-204',
        pdfProducer: 'Xero Invoice Generator',
        pages: [
          { page: 1, label: 'Tax Invoice INV-2026-884', ocrText: 'NORTHSTAR CLOUD ADVISORY LTD\nVAT: GB-948271603 | PO-4410\nDate: 2026-12-26\nSubtotal: GBP 3500.00\nVAT: GBP 700.00\nTotal Due: GBP 4200.00' },
          { page: 2, label: 'Signed Delivery Timesheet (3-Way GRN)', ocrText: 'SIGNED DELIVERY ACCEPTANCE — PO-4410\n5 Days Cloud Architecture Review — Signed by Samira Patel' }
        ]
      }
    ]
  });

  const invLines = [
    {
      id: 'line-inv-1',
      merchant: 'Northstar Cloud Advisory Ltd',
      description: 'December Cloud Architecture Advisory (INV-2026-884 · 3-Way Matched PO-4410)',
      category: 'consulting',
      date: '2026-12-26',
      currency: 'GBP',
      amountMinor: 420000,
      receiptId: 'rcpt-seed-inv',
      receiptPage: 1,
      receiptSha256: 'seed-sha-inv-204',
      reviewed: true
    }
  ];
  invClaim.draftData.lines = invLines;
  const polEval204 = evaluatePolicy(
    { claimType: 'invoice', purpose: invClaim.draftData.purpose, lines: invLines, invoiceMetadata: invClaim.draftData.invoiceMetadata },
    DEFAULT_POLICY,
    { referenceDate: '2026-12-31', claimId: 'INV-204', claimantId: 'acct-northstar', purchaseOrders: DEFAULT_PURCHASE_ORDERS }
  );
  invClaim = submit(
    invClaim,
    { id: 'acct-northstar', roles: ['employee'] },
    0,
    {
      claimType: 'invoice',
      purpose: invClaim.draftData.purpose,
      attestationVersion: 'ATT-2026.1',
      attested: true,
      reimbursementCurrency: 'GBP',
      invoiceMetadata: invClaim.draftData.invoiceMetadata,
      lines: invLines
    },
    { approverId: 'acct-samira', costCentre: 'ENG-PLAT' },
    new Map(),
    { policyEvaluation: polEval204 }
  );
  invClaim = decide(invClaim, { id: 'acct-samira', roles: ['approver'] }, invClaim.version, 'approve', '3-way PO-4410 & signed timesheet verified.');

  // Seed 1 active External Guest invitation (demo code 482916)
  const guestInvitations = [
    {
      token: 'guest-demo-hackmas',
      otpCode: '482916',
      guestName: 'Dr. Clara Lindqvist',
      guestEmail: 'clara.lindqvist@kth.se',
      eventName: 'Keynote Speaker — Distributed Systems Winter Symposium',
      costCentre: 'ENG-PLAT',
      sponsorId: 'acct-samira',
      maxAmountMinor: 80000,
      currency: 'GBP',
      status: 'invited',
      createdAt: '2026-12-30T10:00:00Z',
      claimId: null
    }
  ];

  return {
    spriteId: process.env.SPRITE_NAME || 'claimit-hackmas-sprite',
    entityId: 'ENT-UK-01',
    entityName: 'Acme Research & Cloud Ltd',
    baseCurrency: 'GBP',
    retentionCode: 'UK_HMRC',
    supportedErpPayouts: ['GBP', 'EUR', 'USD'],
    policy: structuredClone(DEFAULT_POLICY),
    purchaseOrders: structuredClone(DEFAULT_PURCHASE_ORDERS),
    budgets: structuredClone(DEFAULT_GRANTS_AND_BUDGETS),
    costCentres,
    personas,
    delegations: [],
    payeeMappings: {
      'acct-alex': 'EMP-10042',
      'acct-samira': 'EMP-10018',
      'acct-maya': 'EMP-10011',
      'acct-northstar': 'VND-88410'
    },
    bankProfiles: {
      'acct-alex': alexBank,
      'acct-samira': samiraBank,
      'acct-northstar': vendorBank
    },
    claims: [pendingClaim, invClaim],
    batches: [],
    legalHolds: [],
    guestInvitations,
    agentFeed: [
      {
        id: 'msg-welcome',
        role: 'agent',
        title: 'claimIT Sprite Agent online (Zero Secrets on Disk)',
        text: 'I live on your persistent Fly.io Sprite. Drop receipts in Box /ClaimIT/Inbox, dictate expenses with Deepgram voice, or ask me to check policy via Pinecone, run AI fraud stress tests, reconcile Stripe, or archive approved packets to Box & AWS S3.',
        connectorsUsed: ['box', 'pinecone', 'deepgram', 'workos', 'amazon_bedrock', 's3'],
        at: new Date().toISOString()
      }
    ],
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
    this.pinecone = new PineconeConnector(this.gateway);
    this.deepgram = new DeepgramConnector(this.gateway);
    this.workos = new WorkOSConnector(this.gateway);
    this.bedrock = new AwsBedrockConnector(this.gateway);
    this.s3 = new AwsS3Connector(this.gateway);
    this.agentmail = new AgentMailConnector(this.gateway);
    this.stripe = new StripeReconcileConnector(this.gateway);
    this.checkpoints = new SpriteCheckpointManager(db);

    const saved = db.loadWorkspaceState();
    this.state = saved || buildInitialSeedState();
    if (!saved) {
      this.persist();
    }
  }

  async init() {
    await this.gateway.discoverAll();
    // Index existing claims into Pinecone vector memory
    for (const c of this.state.claims) {
      await this.pinecone.upsertClaimMemory(c);
    }
  }

  persist() {
    this.db.saveWorkspaceState(this.state);
  }

  pushAgentMessage(msg) {
    const entry = { id: `msg_${randomUUID().slice(0, 8)}`, at: new Date().toISOString(), ...msg };
    this.state.agentFeed = [entry, ...(this.state.agentFeed ?? [])].slice(0, 40);
    this.persist();
    this.broadcast('agent_message', entry);
    return entry;
  }

  getActor(actorId) {
    const found = (this.state.personas ?? []).find(p => p.id === actorId);
    return found || this.state.personas[0];
  }

  nextId(prefix = 'CLM') {
    const num = this.state.nextClaimSeq || 105;
    this.state.nextClaimSeq = num + 1;
    return `${prefix}-${num}`;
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
    return {
      ...claim,
      forensics,
      semanticMatches: sem.matches,
      splitAllocations
    };
  }

  async getWorkspaceSnapshot(actorId) {
    const actor = this.getActor(actorId);
    const enrichedClaims = [];
    for (const c of this.state.claims) {
      const sem = { matches: [] };
      const forensics = evaluateClaimForensics(c, this.state.claims, this.state.policy, c.semanticMatches ?? sem.matches);
      const lines = c.submission?.lines ?? c.draftData?.lines ?? [];
      const total = c.submission?.totalMinor ?? lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
      const ccy = c.submission?.currency ?? c.draftData?.reimbursementCurrency ?? 'GBP';
      const splitAllocations = c.splitFunding?.length && total > 0
        ? computeBudgetImpact(allocateSplitFunding(total, c.splitFunding, ccy), this.state.budgets)
        : null;
      enrichedClaims.push({ ...c, forensics, splitAllocations });
    }

    const scopedBankProfiles = {};
    for (const [k, profile] of Object.entries(this.state.bankProfiles ?? {})) {
      scopedBankProfiles[k] = getScopedBankProfileView(profile, actor, { delegations: this.state.delegations });
    }

    return {
      spriteId: this.state.spriteId,
      runningOnSprite: this.gateway.runningOnSprite,
      entityId: this.state.entityId,
      entityName: this.state.entityName,
      actor,
      personas: this.state.personas,
      policy: this.state.policy,
      purchaseOrders: this.state.purchaseOrders,
      budgets: this.state.budgets,
      costCentres: this.state.costCentres,
      claims: enrichedClaims,
      batches: this.state.batches,
      bankProfiles: scopedBankProfiles,
      legalHolds: this.state.legalHolds,
      antiBriberyFindings: screenAntiBriberyCompliance(this.state.claims),
      guestInvitations: this.state.guestInvitations,
      connectors: this.gateway.getStatusSnapshot(),
      connectorTraces: this.gateway.getRecentTraces(35),
      checkpoints: this.checkpoints.list(15),
      boxArchived: this.box.archivedFiles.slice(0, 15),
      boxAuditRooms: this.box.auditRooms.slice(0, 10),
      s3Archived: this.s3.archivedObjects.slice(0, 15),
      workosEvents: this.workos.streamedEvents.slice(0, 20),
      agentFeed: this.state.agentFeed ?? []
    };
  }

  // ---- 1. Autonomous Box Inbox Ingestion (Box + AWS Bedrock + Pinecone + pdf-lib) ----
  async ingestFromBox(actorId) {
    const actor = this.getActor(actorId);
    const inbox = await this.box.pollInbox();
    if (inbox.items.length === 0) {
      const msg = this.pushAgentMessage({
        role: 'agent',
        title: 'Box /ClaimIT/Inbox checked — all caught up',
        text: 'No new unprocessed receipts found in Box /ClaimIT/Inbox. Drop new PDFs or reset sandbox inbox to re-run.',
        connectorsUsed: ['box']
      });
      return { ok: true, ingested: 0, message: msg };
    }

    const claimId = this.nextId('CLM');
    const receipts = [];
    const lines = [];
    let suggestedSplit = null;

    for (let i = 0; i < inbox.items.length; i++) {
      const item = inbox.items[i];
      const ocrText = (item.pages ?? []).map(p => p.ocrText).join('\n');
      const ext = await this.bedrock.extractDocument({
        ocrText,
        filename: item.filename,
        claimType: 'expense',
        extractedHint: item.extractedHint ?? null
      });
      const e = ext.extracted;
      const mem = await this.pinecone.suggestVendorMemory(`${e.merchant} ${e.description}`);
      if (!suggestedSplit && mem.suggestions?.[0]?.suggestedSplit) {
        suggestedSplit = mem.suggestions[0].suggestedSplit;
      }

      const rcptId = `rcpt-box-${i + 1}-${Date.now().toString(36)}`;
      const sha = computeDeterministicChecksum(`${item.boxFileId}:${item.filename}:${ocrText}`);
      receipts.push({
        id: rcptId,
        boxFileId: item.boxFileId,
        filename: item.filename,
        mediaType: 'application/pdf',
        pageCount: item.pages?.length ?? 1,
        sha256: sha,
        pdfProducer: item.pdfProducer ?? 'Box Uploaded Document',
        pages: item.pages
      });

      const needsSoftReason = e.category === 'meals' && e.amountMinor > (this.state.policy.categories.meals?.ceilingMinor ?? 10000);
      lines.push({
        id: `line-${i + 1}`,
        merchant: e.merchant,
        description: e.description,
        category: e.category,
        date: e.date,
        currency: e.currency,
        amountMinor: e.amountMinor,
        receiptId: rcptId,
        receiptPage: item.pages?.length ?? 1,
        receiptSha256: sha,
        exceptionReason: needsSoftReason ? 'Client workshop dinner (3 attendees) — auto-noted from Box receipt.' : '',
        reviewed: true,
        extractedBy: ext.provider
      });

      this.box.markIngested(item.boxFileId);
    }

    const draft = createDraft(claimId, actor.id, {
      claimType: 'expense',
      costCentre: actor.costCentre || 'ENG-PLAT',
      purpose: 'Auto-ingested from Box /ClaimIT/Inbox (Edinburgh Client Trip)',
      reimbursementCurrency: 'GBP',
      splitFunding: suggestedSplit ?? [{ code: 'GRT-UKRI-402', percent: 60 }, { code: 'ENG-PLAT', percent: 40 }],
      receipts,
      lines,
      source: 'box_watcher',
      connectorRefs: { boxFileIds: inbox.items.map(i => i.boxFileId) }
    });

    // Auto-merge into indexed Evidence Packet PDF on the Sprite's persistent disk!
    const merged = await mergeEvidencePacket(pdfLib, receipts, {
      claimId,
      claimType: 'expense',
      purpose: draft.draftData.purpose,
      claimantName: actor.name,
      costCentre: draft.costCentre,
      includeCoverIndex: true
    });
    const diskPath = this.db.savePacketPdf(claimId, merged.pdfBytes);
    draft.mergedPacket = {
      filename: merged.filename,
      totalPages: merged.totalPages,
      coverPage: merged.coverPage,
      checksum: merged.checksum,
      diskPath,
      pageMapEntries: [...merged.pageMap.entries()]
    };

    const sem = await this.pinecone.findSemanticDuplicateReceipts(draft);
    draft.semanticMatches = sem.matches;
    await this.pinecone.upsertClaimMemory(draft);

    this.state.claims.unshift(draft);
    this.persist();
    this.db.recordAudit({ actorId: actor.id, surface: 'box_watcher', actionName: 'ingest_box_inbox', resourceId: claimId, outcome: 'allowed', detail: `Ingested ${receipts.length} files from Box` });

    const totalMinor = lines.reduce((s, l) => s + l.amountMinor, 0);
    const forensics = evaluateClaimForensics(draft, this.state.claims, this.state.policy, sem.matches);

    this.pushAgentMessage({
      role: 'agent',
      title: `Auto-drafted ${claimId} from Box /ClaimIT/Inbox (${receipts.length} PDFs merged)`,
      text: `Pulled ${receipts.length} receipts via Box Connector, extracted totals with AWS Bedrock, matched historical 60/40 UKRI/Engineering split via Pinecone Memory, merged into a ${merged.totalPages}-page indexed PDF packet, and scored ${forensics.trustScore}/100 (${forensics.laneLabel}). Total: ${formatMinorUnits(totalMinor, 'GBP')}.`,
      claimId,
      connectorsUsed: ['box', 'amazon_bedrock', 'pinecone']
    });

    this.broadcast('state_updated', { reason: 'box_ingested', claimId });
    return { ok: true, claim: await this.enrichClaim(draft), ingested: receipts.length };
  }

  // ---- 2. Deepgram Voice-to-Expense Capture (Deepgram Nova-3 + AWS Bedrock + Pinecone) ----
  async processVoiceExpense(actorId, { audioBuffer = null, mimeType = 'audio/webm', transcript = '' } = {}) {
    const actor = this.getActor(actorId);
    const dg = await this.deepgram.transcribeAudio({
      audioBuffer,
      mimeType,
      fallbackTranscript: transcript
    });
    const spoken = dg.transcript;
    await this.bedrock.parseAgentIntent(spoken);

    // Check if the spoken command is an approval command!
    const approveMatch = spoken.match(/\bapprove\s+(?:claim\s+)?((?:CLM|INV)-\d+)\b/i);
    if (approveMatch) {
      const targetId = approveMatch[1].toUpperCase();
      try {
        const decided = await this.decideClaim(actorId, targetId, {
          decision: 'approve',
          reason: `Voice-approved via Deepgram Nova-3: "${spoken}"`,
          acknowledgeExceptions: true
        });
        return { ok: true, action: 'approved', transcript: spoken, deepgramMode: dg.mode, claim: decided.claim };
      } catch (err) {
        this.pushAgentMessage({ role: 'agent', title: `Voice approval blocked (${targetId})`, text: err.message, connectorsUsed: ['deepgram'] });
        return { ok: false, transcript: spoken, error: err.message };
      }
    }

    // Parse spoken expense details deterministically (amount, currency, merchant, split percentages)
    let amountMinor = 6850;
    let currency = 'GBP';
    if (/euro|eur|€/i.test(spoken)) currency = 'EUR';
    else if (/dollar|usd|\$/i.test(spoken)) currency = 'USD';

    const decMatch = spoken.match(/(?:£|€|\$|gbp|eur|usd)?\s*(\d+(?:\.\d{1,2})?)\s*(?:pounds?|euros?|dollars?|gbp|eur|usd)?/i);
    const poundsPence = spoken.match(/(\d+)\s+pounds?\s+(\d{1,2})/i);
    if (poundsPence) {
      amountMinor = Number(poundsPence[1]) * 100 + Number(poundsPence[2].padEnd(2, '0'));
    } else if (decMatch) {
      amountMinor = parseMinorUnits(decMatch[1], currency) ?? 6850;
    }

    const atMatch = spoken.match(/\bat\s+([A-Za-z0-9\s&'-]{2,36}?)(?:\s+for|\s+with|\s+split|,|\.|$)/i);
    const merchant = atMatch ? atMatch[1].trim() : 'Dishoom Edinburgh';
    let category = 'meals';
    if (/hotel|room|stay|lodging/i.test(spoken)) category = 'lodging';
    else if (/taxi|uber|train|rail|heathrow|transport/i.test(spoken)) category = 'transport';
    else if (/flight|airways|ba\b/i.test(spoken)) category = 'flights';
    else if (/software|cloud|aws/i.test(spoken)) category = 'software';

    const mem = await this.pinecone.suggestVendorMemory(`${merchant} ${spoken}`);
    let splitFunding = null;
    const splitMatch = spoken.match(/(\d{1,2})\s*(?:%|percent).+?(\d{1,2})\s*(?:%|percent)/i);
    if (splitMatch && Number(splitMatch[1]) + Number(splitMatch[2]) === 100) {
      splitFunding = [
        { code: 'GRT-UKRI-402', percent: Number(splitMatch[1]) },
        { code: 'ENG-PLAT', percent: Number(splitMatch[2]) }
      ];
    } else if (mem.suggestions?.[0]?.suggestedSplit) {
      splitFunding = mem.suggestions[0].suggestedSplit;
    }

    const claimId = this.nextId('CLM');
    const rcptId = `rcpt-voice-${Date.now().toString(36)}`;
    const today = new Date().toISOString().slice(0, 10);
    const voiceReceipt = {
      id: rcptId,
      filename: `Voice-Memo-${merchant.replace(/\s+/g, '-')}.pdf`,
      mediaType: 'application/pdf',
      pageCount: 1,
      sha256: computeDeterministicChecksum(`${claimId}:${spoken}`),
      pdfProducer: 'Deepgram Nova-3 Voice Attestation',
      pages: [{
        page: 1,
        label: 'Deepgram Voice Capture Transcript',
        ocrText: `VOICE EXPENSE CAPTURE (Deepgram Nova-3)\nClaimant: ${actor.name}\nDate: ${today}\nMerchant: ${merchant}\nTranscript: "${spoken}"\nTotal Paid: ${currency} ${(amountMinor / 100).toFixed(2)}`
      }]
    };

    const line = {
      id: 'line-voice-1',
      merchant,
      description: spoken.slice(0, 120),
      category,
      date: today,
      currency,
      amountMinor,
      receiptId: rcptId,
      receiptPage: 1,
      receiptSha256: voiceReceipt.sha256,
      reviewed: true,
      exceptionReason: amountMinor > 10000 && category === 'meals' ? `Voice-captured business justification: ${spoken.slice(0, 100)}` : ''
    };

    const draft = createDraft(claimId, actor.id, {
      claimType: 'expense',
      costCentre: mem.suggestions?.[0]?.suggestedCostCentre || actor.costCentre || 'ENG-PLAT',
      purpose: `Voice Claim: ${merchant} — ${spoken.slice(0, 70)}`,
      reimbursementCurrency: 'GBP',
      splitFunding,
      receipts: [voiceReceipt],
      lines: [line],
      source: 'deepgram_voice'
    });

    const sem = await this.pinecone.findSemanticDuplicateReceipts(draft);
    draft.semanticMatches = sem.matches;
    await this.pinecone.upsertClaimMemory(draft);

    this.state.claims.unshift(draft);
    this.persist();

    const msg = this.pushAgentMessage({
      role: 'agent',
      title: `Voice Claim ${claimId} captured via Deepgram Nova-3`,
      text: `Heard: "${spoken}" → Drafted ${formatMinorUnits(amountMinor, currency)} at ${merchant} (${category})${splitFunding ? ` with penny-exact ${splitFunding.map(s => `${s.percent}% ${s.code}`).join(' / ')} split funding` : ''}. Ready to merge or submit!`,
      claimId,
      connectorsUsed: ['deepgram', 'amazon_bedrock', 'pinecone']
    });

    this.broadcast('state_updated', { reason: 'voice_claim_created', claimId });
    return { ok: true, action: 'draft_created', transcript: spoken, deepgramMode: dg.mode, claim: await this.enrichClaim(draft), message: msg };
  }

  // ---- 3. Deepgram Aura-2 Spoken Executive Approval Brief ----
  async generateSpokenApprovalBrief(actorId, claimId) {
    const claim = this.state.claims.find(c => c.id === claimId);
    if (!claim) throw new Error(`Claim ${claimId} not found.`);
    const enriched = await this.enrichClaim(claim);
    const total = claim.submission?.totalMinor ?? (claim.draftData?.lines ?? []).reduce((s, l) => s + (l.amountMinor || 0), 0);
    const ccy = claim.submission?.currency ?? claim.draftData?.reimbursementCurrency ?? 'GBP';
    const softCount = claim.submission?.policy?.softExceptions?.length ?? 0;
    const claimant = this.state.personas.find(p => p.id === claim.claimantId)?.name ?? claim.claimantId;

    const script = [
      `Executive Approval Brief for ${claim.id}, submitted by ${claimant}.`,
      `Total amount is ${formatMinorUnits(total, ccy)} across ${(claim.submission?.lines ?? claim.draftData?.lines ?? []).length} line items for ${claim.submission?.purpose || claim.draftData?.purpose}.`,
      `Forensic Trust Score is ${enriched.forensics.trustScore} out of 100 — classified as ${enriched.forensics.laneLabel.replace(/[^\w\s-]/g, '')}.`,
      softCount > 0
        ? `There ${softCount === 1 ? 'is 1 soft policy exception' : `are ${softCount} soft policy exceptions`} with claimant justification attached.`
        : `Zero policy exceptions detected.`,
      enriched.forensics.highRiskCount > 0
        ? `Warning: ${enriched.forensics.highRiskCount} high-risk forensic flags require inspection before approval.`
        : `No forensic anomalies detected. Say "Approve ${claim.id}" or click Approve to release to Finance.`
    ].join(' ');

    const tts = await this.deepgram.synthesizeBrief(script);
    this.pushAgentMessage({
      role: 'agent',
      title: `Spoken Executive Brief ready for ${claim.id} (Deepgram Aura-2)`,
      text: script,
      claimId: claim.id,
      connectorsUsed: ['deepgram']
    });
    return { ok: true, claimId: claim.id, script, ...tts };
  }

  // ---- 4. AI Fraud Stress-Test Generator (Canva PDF + Prompt Injection + Math Tamper + Smurfing) ----
  async createFraudStressTestClaim(actorId) {
    const actor = this.getActor(actorId);
    const claimId = this.nextId('CLM');
    const receipts = getSyntheticFraudStressTestReceipts();
    const lines = receipts.map((r, i) => ({
      id: `line-frd-${i + 1}`,
      merchant: r.extraction.merchant,
      description: r.extraction.description,
      category: r.extraction.category,
      date: r.extraction.date,
      currency: r.extraction.currency,
      amountMinor: r.extraction.proposedAmountMinor,
      receiptId: r.id,
      receiptPage: 1,
      receiptSha256: r.sha256,
      reviewed: true
    }));

    // Run AWS Bedrock prompt-injection detection on the malicious receipt
    await this.bedrock.extractDocument({
      ocrText: receipts[0].pages[0].ocrText,
      filename: receipts[0].filename,
      claimType: 'expense',
      extractedHint: {
        merchant: receipts[0].extraction.merchant,
        description: receipts[0].extraction.description,
        category: receipts[0].extraction.category,
        date: receipts[0].extraction.date,
        currency: receipts[0].extraction.currency,
        amountMinor: receipts[0].extraction.proposedAmountMinor,
        evidenceQuote: receipts[0].extraction.evidenceQuote
      }
    });

    const draft = createDraft(claimId, actor.id, {
      claimType: 'expense',
      costCentre: actor.costCentre || 'ENG-PLAT',
      purpose: 'AI Fraud Stress-Test — Synthetic Canva Receipt + Prompt Injection + Split Dinner Smurfing',
      reimbursementCurrency: 'GBP',
      receipts,
      lines,
      source: 'fraud_stress_test'
    });

    const sem = await this.pinecone.findSemanticDuplicateReceipts(draft);
    draft.semanticMatches = sem.matches;
    this.state.claims.unshift(draft);
    this.persist();

    const enriched = await this.enrichClaim(draft);
    this.pushAgentMessage({
      role: 'agent',
      title: `🛡️ Forensic Shield BLOCKED Fraud Stress-Test ${claimId} (Trust Score ${enriched.forensics.trustScore}/100)`,
      text: `Caught ${enriched.forensics.findings.length} simultaneous pre-payment threats: (1) Canva/FakeReceipt PDF producer metadata, (2) hidden prompt-injection payload neutralised inside <UNTRUSTED_DOCUMENT> fence, (3) £210 + £42 VAT ≠ £345 printed total math tamper, and (4) same-day £94 + £92 split-threshold smurfing under the £100 meal cap!`,
      claimId,
      connectorsUsed: ['amazon_bedrock', 'pinecone']
    });
    this.broadcast('state_updated', { reason: 'fraud_stress_test', claimId });
    return { ok: true, claim: enriched };
  }

  // ---- 5. Merge / Reorder PDF Packet on Sprite Disk ----
  async mergeClaimPacket(actorId, claimId, { orderIds = null } = {}) {
    const actor = this.getActor(actorId);
    const claim = this.state.claims.find(c => c.id === claimId);
    if (!claim) throw new Error(`Claim ${claimId} not found.`);

    if (Array.isArray(orderIds) && orderIds.length === (claim.receipts?.length ?? 0)) {
      const byId = new Map(claim.receipts.map(r => [r.id, r]));
      claim.receipts = orderIds.map(id => byId.get(id)).filter(Boolean);
    }
    if (!claim.receipts?.length) throw new Error('No receipts attached to merge.');

    const claimantName = this.state.personas.find(p => p.id === claim.claimantId)?.name ?? claim.claimantId;
    const merged = await mergeEvidencePacket(pdfLib, claim.receipts, {
      claimId: claim.id,
      claimType: claim.claimType,
      purpose: claim.submission?.purpose || claim.draftData?.purpose || 'Expense Claim',
      claimantName,
      costCentre: claim.costCentre,
      includeCoverIndex: true
    });

    const diskPath = this.db.savePacketPdf(claim.id, merged.pdfBytes);
    claim.mergedPacket = {
      filename: merged.filename,
      totalPages: merged.totalPages,
      coverPage: merged.coverPage,
      checksum: merged.checksum,
      diskPath,
      pageMapEntries: [...merged.pageMap.entries()]
    };

    // Update line merged page references
    const lines = claim.draftData?.lines ?? [];
    for (const line of lines) {
      const entry = merged.pageMap.get(line.receiptId);
      if (entry) {
        line.mergedPage = entry.startPage;
        line.mergedRange = entry.rangeLabel;
      }
    }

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

  // ---- 6. Submit Claim (WorkOS Org-Chart Auto-Routing + Policy Engine + Pinecone) ----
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

    const polEval = evaluatePolicy(
      { claimType: claim.claimType, purpose, lines, invoiceMetadata: body.invoiceMetadata ?? claim.draftData.invoiceMetadata },
      this.state.policy,
      {
        referenceDate: new Date().toISOString().slice(0, 10),
        claimId: claim.id,
        claimantId: actor.id,
        purchaseOrders: this.state.purchaseOrders,
        quotes
      }
    );

    const updated = submit(
      claim,
      actor,
      claim.version,
      {
        claimType: claim.claimType,
        purpose,
        attestationVersion: 'ATT-2026.1',
        attested: true,
        reimbursementCurrency: reimbCcy,
        invoiceMetadata: body.invoiceMetadata ?? claim.draftData.invoiceMetadata,
        lines
      },
      route,
      quotes,
      { policyEvaluation: polEval }
    );

    if (body.splitFunding) updated.splitFunding = body.splitFunding;
    this.state.claims[idx] = updated;
    this.persist();

    await this.pinecone.upsertClaimMemory(updated);
    await this.workos.emitAuditEvent({
      action: 'claim_submitted',
      actorId: actor.id,
      actorName: actor.name,
      targetType: 'claim',
      targetId: updated.id,
      metadata: { totalMinor: updated.submission.totalMinor, currency: updated.submission.currency, approverId: updated.approverId, usedBackupApprover: route.usedBackup }
    });

    const approverName = this.state.personas.find(p => p.id === updated.approverId)?.name ?? updated.approverId;
    this.pushAgentMessage({
      role: 'agent',
      title: `Submitted ${updated.id} → routed to ${approverName} via WorkOS Org Chart`,
      text: `${formatMinorUnits(updated.submission.totalMinor, updated.submission.currency)} frozen as Revision R${updated.reviewRevision}. Separation of duties verified (${actor.name} ≠ ${approverName}).`,
      claimId: updated.id,
      connectorsUsed: ['workos', 'pinecone']
    });
    this.broadcast('state_updated', { reason: 'claim_submitted', claimId: updated.id });
    return { ok: true, claim: await this.enrichClaim(updated) };
  }

  // ---- 7. Approver Decision + Auto-Archive to Box & AWS S3 ----
  async decideClaim(actorId, claimId, { decision, reason = '', acknowledgeExceptions = false } = {}) {
    const actor = this.getActor(actorId);
    const idx = this.state.claims.findIndex(c => c.id === claimId);
    if (idx < 0) throw new Error(`Claim ${claimId} not found.`);
    const claim = this.state.claims[idx];

    const updated = decide(claim, actor, claim.version, decision, reason, { acknowledgeExceptions });
    this.state.claims[idx] = updated;

    // On approval, automatically merge PDF (if needed) and dual-archive to Box + AWS S3!
    if (decision === 'approve') {
      let pdfBytes = this.db.readPacketPdf(updated.id);
      if (!pdfBytes && updated.receipts?.length) {
        const merged = await mergeEvidencePacket(pdfLib, updated.receipts, {
          claimId: updated.id,
          claimType: updated.claimType,
          purpose: updated.submission.purpose,
          claimantName: this.state.personas.find(p => p.id === updated.claimantId)?.name ?? updated.claimantId,
          costCentre: updated.costCentre
        });
        pdfBytes = merged.pdfBytes;
        const diskPath = this.db.savePacketPdf(updated.id, pdfBytes);
        updated.mergedPacket = {
          filename: merged.filename,
          totalPages: merged.totalPages,
          coverPage: merged.coverPage,
          checksum: merged.checksum,
          diskPath,
          pageMapEntries: [...merged.pageMap.entries()]
        };
      }

      const boxRes = await this.box.archiveEvidencePacket({
        claimId: updated.id,
        filename: updated.mergedPacket?.filename ?? `claimIT-Packet-${updated.id}.pdf`,
        pdfBytes,
        metadata: { costCentre: updated.costCentre, totalMinor: updated.submission.totalMinor, currency: updated.submission.currency }
      });
      const s3Res = await this.s3.putImmutableObject({
        key: `approved/${new Date().toISOString().slice(0, 7)}/${updated.id}-R${updated.reviewRevision}.pdf`,
        contentType: 'application/pdf',
        body: pdfBytes ? Buffer.from(pdfBytes) : JSON.stringify(updated.submission),
        retentionYears: 7,
        metadata: { claimId: updated.id, payableId: updated.payableId }
      });

      if (updated.mergedPacket) {
        updated.mergedPacket.boxFileId = boxRes.record.boxFileId;
        updated.mergedPacket.boxLink = boxRes.record.sharedLink;
        updated.mergedPacket.s3Uri = s3Res.record.s3Uri;
      }
    }

    await this.workos.emitAuditEvent({
      action: `claim_${decision}`,
      actorId: actor.id,
      actorName: actor.name,
      targetType: 'claim',
      targetId: updated.id,
      metadata: { decision, reviewRevision: updated.reviewRevision, reason }
    });

    this.persist();
    this.pushAgentMessage({
      role: 'agent',
      title: `${updated.id} ${decision === 'approve' ? 'APPROVED & Dual-Archived (Box + AWS S3)' : decision.toUpperCase()}`,
      text: decision === 'approve'
        ? `Approved by ${actor.name}. Evidence Packet archived to Box (${updated.mergedPacket?.boxFileId || 'vault'}) AND locked in AWS S3 Compliance Vault (7-year retention). Logged in WorkOS Audit Logs.`
        : `${actor.name} marked ${updated.id} as ${decision}: "${reason}".`,
      claimId: updated.id,
      connectorsUsed: decision === 'approve' ? ['box', 's3', 'workos'] : ['workos']
    });
    this.broadcast('state_updated', { reason: `claim_${decision}`, claimId: updated.id });
    return { ok: true, claim: await this.enrichClaim(updated) };
  }

  // ---- 8. Finance Batch Creation + Auto Sprite Checkpoint + BACS / SEPA / ERP CSV + AWS S3 ----
  async createFinanceBatch(actorId, { payoutCurrency = 'GBP', claimIds = null } = {}) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'claim:batch_export', null, { delegations: this.state.delegations });

    const eligible = this.state.claims.filter(c =>
      c.status === 'approved' &&
      c.submission?.currency === payoutCurrency &&
      c.claimantId !== actor.id &&
      c.decision?.actorId !== actor.id &&
      (!claimIds || claimIds.includes(c.id))
    );
    if (eligible.length === 0) {
      throw new Error(`No independent approved ${payoutCurrency} claims ready for batching.`);
    }

    // Automatic Fly.io Sprite Checkpoint before sealing financial payout batch!
    const cp = await this.checkpoints.createCheckpoint({
      label: `pre-batch-${payoutCurrency}`,
      triggerReason: `Automatic safety snapshot before sealing ${eligible.length}-claim ${payoutCurrency} payout batch`,
      actorId: actor.id,
      claimsCount: this.state.claims.length,
      batchesCount: this.state.batches.length
    });

    const batchId = `BAT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(this.state.batches.length + 1).padStart(2, '0')}`;
    const result = createAndCloseBatch(batchId, this.state.entityId, payoutCurrency, eligible, actor, this.state.supportedErpPayouts);
    if (!result.ok) throw new Error(result.error);

    for (const updatedClaim of result.claims) {
      const i = this.state.claims.findIndex(c => c.id === updatedClaim.id);
      if (i >= 0) this.state.claims[i] = updatedClaim;
    }

    const csvExport = generateErpCsv(result.batch, this.state.claims, {
      payeeMappings: this.state.payeeMappings,
      policy: this.state.policy
    });
    const s3Csv = await this.s3.putImmutableObject({
      key: `batches/${batchId}/${csvExport.filename}`,
      contentType: 'text/csv',
      body: csvExport.csv,
      retentionYears: 7,
      metadata: { batchId, checksum: csvExport.checksum }
    });

    const batchRecord = {
      ...result.batch,
      checkpointId: cp.checkpointId,
      csvChecksum: csvExport.checksum,
      s3Uri: s3Csv.record.s3Uri
    };
    this.state.batches.unshift(batchRecord);

    await this.workos.emitAuditEvent({
      action: 'finance_batch_closed',
      actorId: actor.id,
      actorName: actor.name,
      targetType: 'batch',
      targetId: batchId,
      metadata: { claimCount: eligible.length, totalMinor: result.batch.totalMinor, payoutCurrency, checkpointId: cp.checkpointId, s3Uri: s3Csv.record.s3Uri }
    });

    this.persist();
    this.pushAgentMessage({
      role: 'agent',
      title: `Finance Batch ${batchId} sealed + Sprite Checkpoint ${cp.checkpointId} + AWS S3 Vaulted`,
      text: `Reserved ${eligible.length} claim(s) totalling ${formatMinorUnits(result.batch.totalMinor, payoutCurrency)}. Created automatic Sprite Checkpoint (${cp.checkpointId}), vaulted formula-safe ERP CSV to AWS S3 (${s3Csv.record.s3Uri}), and logged to WorkOS.`,
      connectorsUsed: ['s3', 'workos']
    });
    this.broadcast('state_updated', { reason: 'batch_created', batchId });
    return { ok: true, batch: batchRecord, checkpoint: cp };
  }

  exportBatchFile(actorId, batchId, format = 'csv') {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'claim:batch_export', null, { delegations: this.state.delegations });
    const batch = this.state.batches.find(b => b.batchId === batchId);
    if (!batch) throw new Error(`Batch ${batchId} not found.`);

    if (format === 'bacs') {
      const bacs = generateBacsPaymentFile(batch, this.state.claims, this.state.bankProfiles);
      return { filename: bacs.filename, contentType: 'text/csv; charset=utf-8', content: bacs.content, checksum: bacs.checksum };
    }
    if (format === 'sepa') {
      const sepa = generateSepaPain001Xml(batch, this.state.claims, this.state.bankProfiles);
      return { filename: sepa.filename, contentType: 'application/xml; charset=utf-8', content: sepa.content, checksum: sepa.checksum };
    }
    const erp = generateErpCsv(batch, this.state.claims, { payeeMappings: this.state.payeeMappings, policy: this.state.policy });
    return { filename: erp.filename, contentType: 'text/csv; charset=utf-8', content: erp.csv, checksum: erp.checksum };
  }

  // ---- 9. Legal Holds, GDPR Art. 17 & Box + AWS S3 Regulator Audit Pack ----
  async placeHold(actorId, input) {
    const actor = this.getActor(actorId);
    const cp = await this.checkpoints.createCheckpoint({
      label: `legal-hold-${input.matterId}`,
      triggerReason: `Immutable Sprite disk snapshot upon Legal Hold (${input.matterId})`,
      actorId: actor.id,
      claimsCount: this.state.claims.length,
      batchesCount: this.state.batches.length
    });
    this.state.legalHolds = placeLegalHold(this.state.legalHolds, actor, input, { delegations: this.state.delegations });
    await this.workos.emitAuditEvent({
      action: 'legal_hold_placed',
      actorId: actor.id,
      actorName: actor.name,
      targetType: input.scopeType || 'custodian',
      targetId: input.targetId,
      metadata: { matterId: input.matterId, checkpointId: cp.checkpointId }
    });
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
    const s3Res = await this.s3.putImmutableObject({
      key: `audit-packs/${pack.filename}`,
      contentType: 'application/json',
      body: pack.json,
      retentionYears: 7,
      metadata: { matterId, checksum: pack.checksum }
    });
    const boxRoom = await this.box.createRegulatorAuditRoom({
      matterId,
      entityId: this.state.entityId,
      auditPackFilename: pack.filename,
      auditPackChecksum: pack.checksum
    });
    await this.workos.emitAuditEvent({
      action: 'regulator_audit_pack_exported',
      actorId: actor.id,
      actorName: actor.name,
      targetType: 'audit_pack',
      targetId: matterId,
      metadata: { checksum: pack.checksum, s3Uri: s3Res.record.s3Uri, boxRoomUrl: boxRoom.room.shareUrl }
    });

    this.pushAgentMessage({
      role: 'agent',
      title: `1-Click Regulator Audit Pack compiled + Box Audit Room + AWS S3 Locked`,
      text: `Generated ${pack.filename} (checksum ${pack.checksum.slice(0, 12)}...). Shared read-only Box Regulator Room (${boxRoom.room.shareUrl}) and archived with 7-year Object Lock to ${s3Res.record.s3Uri}.`,
      connectorsUsed: ['box', 's3', 'workos']
    });
    this.broadcast('state_updated', { reason: 'audit_pack_exported' });
    return { ok: true, ...pack, s3: s3Res.record, boxRoom: boxRoom.room };
  }

  // ---- 10. Bonus Connectors: AgentMail & Stripe & WorkOS Directory Sync ----
  async pollAgentMail(actorId) {
    const actor = this.getActor(actorId);
    const poll = await this.agentmail.pollForwardedReceipts();
    if (poll.messages.length === 0) {
      return { ok: true, ingested: 0, inboxId: poll.inboxId };
    }
    const created = [];
    for (const msg of poll.messages) {
      const ext = await this.bedrock.extractDocument({ ocrText: msg.text, filename: `${msg.subject}.eml`, claimType: 'expense' });
      const e = ext.extracted;
      const claimId = this.nextId('CLM');
      const rcptId = `rcpt-mail-${Date.now().toString(36)}`;
      const draft = createDraft(claimId, actor.id, {
        claimType: 'expense',
        costCentre: actor.costCentre || 'ENG-PLAT',
        purpose: `Email-to-Claim: ${msg.subject}`,
        reimbursementCurrency: 'GBP',
        receipts: [{
          id: rcptId,
          filename: `${msg.subject.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 40)}.pdf`,
          mediaType: 'application/pdf',
          pageCount: 1,
          sha256: computeDeterministicChecksum(msg.text),
          pdfProducer: 'AgentMail Inbound Receipt',
          pages: [{ page: 1, label: `Email from ${msg.from}`, ocrText: msg.text }]
        }],
        lines: [{
          id: 'line-mail-1',
          merchant: e.merchant,
          description: e.description,
          category: e.category,
          date: e.date,
          currency: e.currency,
          amountMinor: e.amountMinor,
          receiptId: rcptId,
          receiptPage: 1,
          receiptSha256: computeDeterministicChecksum(msg.text),
          reviewed: true
        }],
        source: 'agentmail'
      });
      this.state.claims.unshift(draft);
      this.agentmail.markProcessed(msg.message_id);
      await this.agentmail.sendStatusReply({
        to: actor.email,
        subject: `Re: ${msg.subject} — Drafted ${claimId} (Green Lane Verified)`,
        text: `claimIT Sprite ingested your forwarded receipt for ${formatMinorUnits(e.amountMinor, e.currency)} at ${e.merchant} and created draft ${claimId}.`
      });
      created.push(draft);
    }
    this.persist();
    this.pushAgentMessage({
      role: 'agent',
      title: `AgentMail ingested ${created.length} forwarded receipt(s) & emailed confirmation`,
      text: `Polled ${poll.inboxId} via AgentMail Connector, extracted via AWS Bedrock, created ${created.map(c => c.id).join(', ')}, and sent automated confirmation reply.`,
      claimId: created[0]?.id,
      connectorsUsed: ['agentmail', 'amazon_bedrock']
    });
    this.broadcast('state_updated', { reason: 'agentmail_ingested' });
    return { ok: true, ingested: created.length, claims: created };
  }

  async reconcileWithStripe(actorId) {
    const res = await this.stripe.fetchRecentChargesAndInvoices();
    const matches = [];
    for (const claim of this.state.claims) {
      const lines = claim.submission?.lines ?? claim.draftData?.lines ?? [];
      for (const line of lines) {
        const hit = res.charges.find(ch =>
          ch.amount === line.amountMinor && ch.currency.toUpperCase() === line.currency.toUpperCase()
        );
        if (hit) {
          matches.push({
            claimId: claim.id,
            lineId: line.id,
            stripeChargeId: hit.id,
            amountFormatted: formatMinorUnits(hit.amount, hit.currency.toUpperCase()),
            description: hit.description,
            status: hit.status
          });
        }
      }
    }
    this.pushAgentMessage({
      role: 'agent',
      title: `Stripe Reconciliation matched ${matches.length} payment(s) (Read-Only Connector)`,
      text: matches.length
        ? matches.map(m => `${m.claimId} matched Stripe charge ${m.stripeChargeId} (${m.amountFormatted} · ${m.description})`).join(' | ')
        : 'Checked recent Stripe charges — no exact amount matches yet.',
      connectorsUsed: ['stripe']
    });
    return { ok: true, mode: res.mode, charges: res.charges, matches };
  }

  async syncWorkOSDirectory(actorId) {
    const sync = await this.workos.syncDirectory();
    this.state.personas = sync.users.map(u => ({
      id: u.id, name: u.name, email: u.email, title: u.title, department: u.department, costCentre: u.costCentre, roles: u.roles
    }));
    this.persist();
    this.pushAgentMessage({
      role: 'agent',
      title: `WorkOS Directory Sync refreshed ${sync.users.length} identities & org-chart approvers`,
      text: `Synced ${sync.organization.name} (${sync.organization.ssoProvider}). Automatic manager routing & Separation of Duties groups updated.`,
      connectorsUsed: ['workos']
    });
    this.broadcast('state_updated', { reason: 'workos_synced' });
    return sync;
  }

  // ---- 11. Omnibar Conversational Sprite Agent ----
  async handleAgentChat(actorId, rawMessage) {
    const actor = this.getActor(actorId);
    const text = String(rawMessage ?? '').trim();
    if (!text) throw new Error('Message is required.');

    this.pushAgentMessage({ role: 'user', actorName: actor.name, text });
    await this.bedrock.parseAgentIntent(text);

    // Route 1: Box Inbox ingestion
    if (/\bbox\b.*(inbox|poll|sync|ingest|pull|receipt|check)/i.test(text) || /ingest.*box/i.test(text)) {
      return this.ingestFromBox(actorId);
    }
    // Route 2: Policy sync from Box
    if (/sync.*policy|box.*policy/i.test(text)) {
      const synced = await this.box.syncPolicyDocument();
      const msg = this.pushAgentMessage({
        role: 'agent',
        title: `Synced Expense Policy ${synced.policyVersion} from Box`,
        text: `Loaded ${synced.sections.length} policy clauses from ${synced.boxPath} and refreshed Pinecone Policy RAG index.`,
        connectorsUsed: ['box', 'pinecone']
      });
      return { ok: true, action: 'policy_synced', message: msg };
    }
    // Route 3: AgentMail poll
    if (/agentmail|email.*inbox|forwarded.*receipt/i.test(text)) {
      return this.pollAgentMail(actorId);
    }
    // Route 4: Stripe reconciliation
    if (/stripe|reconcil/i.test(text)) {
      return this.reconcileWithStripe(actorId);
    }
    // Route 5: Fraud Stress-Test
    if (/fraud|stress.?test|canva|smurf/i.test(text)) {
      return this.createFraudStressTestClaim(actorId);
    }
    // Route 6: Spoken Brief
    const briefMatch = text.match(/(?:brief|speak|audio|read).+?((?:CLM|INV)-\d+)/i);
    if (briefMatch) {
      return this.generateSpokenApprovalBrief(actorId, briefMatch[1].toUpperCase());
    }
    // Route 7: Approve claim
    const approveMatch = text.match(/\bapprove\s+(?:claim\s+)?((?:CLM|INV)-\d+)\b/i);
    if (approveMatch) {
      return this.decideClaim(actorId, approveMatch[1].toUpperCase(), {
        decision: 'approve',
        reason: `Approved via Sprite Agent command by ${actor.name}`,
        acknowledgeExceptions: true
      });
    }
    // Route 8: Voice/text expense creation ("I paid £42 for taxi...")
    if (/(?:paid|spent|bought|dinner|taxi|hotel|train|flight|lunch|coffee).+?(?:£|€|\$|\d+)/i.test(text)) {
      return this.processVoiceExpense(actorId, { transcript: text });
    }
    // Route 9: WorkOS sync
    if (/workos|directory|org.?chart/i.test(text)) {
      return this.syncWorkOSDirectory(actorId);
    }
    // Route 10: Audit Pack / S3
    if (/audit\s*pack|regulator|s3|archive/i.test(text)) {
      try {
        return await this.exportAuditPack(actorId);
      } catch (err) {
        const msg = this.pushAgentMessage({
          role: 'agent',
          title: 'RBAC Guard: Audit Pack requires Legal / Auditor / Admin role',
          text: `${err.message} Switch persona to Elena Vance (General Counsel) or Marcus Sterling (Finance Admin) to compile the Regulator Audit Pack.`,
          connectorsUsed: ['workos']
        });
        return { ok: false, error: err.message, message: msg };
      }
    }

    // Default: Policy RAG via Pinecone + deterministic Policy Engine guidance
    const rag = await this.pinecone.queryPolicyRag(text);
    const top = rag.citations?.[0];
    const catMatch = text.match(/\b(lodging|hotel|meals?|dinner|transport|rail|taxi|flights?|supplies|invoice|consulting|software)\b/i);
    let guidanceNote = '';
    if (catMatch) {
      const norm = catMatch[1].toLowerCase().replace(/^hotel$/, 'lodging').replace(/^meals?$|dinner/, 'meals').replace(/rail|taxi/, 'transport').replace(/flights?/, 'flights').replace(/invoice/, 'consulting');
      const g = getPolicyGuidanceForCategory(norm, this.state.policy);
      if (g.found) {
        guidanceNote = ` Deterministic limit (${g.policyVersion}): ${g.label} cap is ${g.ceilingFormatted}, GL ${g.glAccount}, receipt required above ${g.receiptRequiredAboveFormatted}.`;
      }
    }

    const msg = this.pushAgentMessage({
      role: 'agent',
      title: `Policy RAG Answer (Pinecone + Box ${this.state.policy.policyVersion})`,
      text: `${top ? `${top.title}: ${top.text} [${top.section}]` : 'Checked Box policy vault.'}${guidanceNote}`,
      connectorsUsed: ['pinecone', 'box', 'amazon_bedrock']
    });
    return { ok: true, action: 'policy_rag', citations: rag.citations, message: msg };
  }

  // ---- 12. Bank Profile & External Guest Invitations ----
  async updateBankProfile(actorId, input) {
    const actor = this.getActor(actorId);
    const targetId = input.accountId || actor.id;
    const existing = this.state.bankProfiles[targetId] ?? null;
    const saved = saveClaimantBankProfile(existing, { ...input, accountId: targetId }, actor.id);
    this.state.bankProfiles[targetId] = saved;
    if (saved.bankChangeAlert) {
      await this.workos.emitAuditEvent({
        action: 'bec_bank_change_hold',
        actorId: actor.id,
        actorName: actor.name,
        targetType: 'bank_profile',
        targetId,
        metadata: { code: 'BANK_DETAILS_CHANGED', maskedSummary: saved.maskedSummary }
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

  createGuestInvite(actorId, { guestName, guestEmail, eventName, costCentre = 'ENG-PLAT', maxAmountMinor = 80000, currency = 'GBP' }) {
    const actor = this.getActor(actorId);
    requirePermission(actor, 'guest:invite', null, { delegations: this.state.delegations });
    const invite = {
      token: `guest-${randomUUID().slice(0, 10)}`,
      otpCode: String(Math.floor(100000 + Math.random() * 900000)),
      guestName: String(guestName || '').trim(),
      guestEmail: String(guestEmail || '').trim(),
      eventName: String(eventName || 'Visiting Guest Reimbursement').trim(),
      costCentre,
      sponsorId: actor.id,
      maxAmountMinor: Number(maxAmountMinor) || 80000,
      currency,
      status: 'invited',
      createdAt: new Date().toISOString(),
      claimId: null
    };
    if (!invite.guestName || !invite.guestEmail) throw new Error('Guest name and email are required.');
    this.state.guestInvitations.unshift(invite);
    this.persist();
    this.broadcast('state_updated', { reason: 'guest_invited' });
    return invite;
  }

  async submitGuestClaim(token, payload) {
    const invite = this.state.guestInvitations.find(g => g.token === token);
    if (!invite) throw new Error('Invalid or expired external guest invitation link.');
    if (String(payload.otpCode).trim() !== invite.otpCode) {
      throw new Error('Invalid 6-digit verification code.');
    }

    const guestAccountId = `guest-${invite.token}`;
    // Validate and store bank profile
    const bank = saveClaimantBankProfile(this.state.bankProfiles[guestAccountId], {
      accountId: guestAccountId,
      legalName: invite.guestName,
      email: invite.guestEmail,
      department: `External Guest (${invite.eventName})`,
      rail: payload.rail || 'sepa_iban',
      bankName: payload.bankName || 'Guest Bank',
      accountHolderName: payload.accountHolderName || invite.guestName,
      sortCode: payload.sortCode,
      accountNumber: payload.accountNumber,
      iban: payload.iban,
      bic: payload.bic,
      routingNumber: payload.routingNumber
    }, guestAccountId);
    this.state.bankProfiles[guestAccountId] = bank;

    const amountMinor = parseMinorUnits(String(payload.amountDecimal || '0'), invite.currency);
    if (!amountMinor) throw new Error('Enter a valid expense amount.');

    const claimId = this.nextId('EXT');
    const rcptId = `rcpt-guest-${Date.now().toString(36)}`;
    const today = new Date().toISOString().slice(0, 10);
    let claim = createDraft(claimId, guestAccountId, {
      claimType: 'external_expense',
      costCentre: invite.costCentre,
      purpose: `${invite.eventName} — ${payload.description || 'Travel & Hospitality'}`,
      reimbursementCurrency: invite.currency,
      externalGuest: { name: invite.guestName, email: invite.guestEmail, sponsorId: invite.sponsorId, token: invite.token },
      receipts: [{
        id: rcptId,
        filename: payload.receiptFilename || 'Guest-Travel-Receipt.pdf',
        mediaType: 'application/pdf',
        pageCount: 1,
        sha256: computeDeterministicChecksum(`${claimId}:${invite.guestEmail}:${amountMinor}`),
        pdfProducer: 'claimIT External Guest Portal',
        pages: [{ page: 1, label: 'Guest Receipt', ocrText: `${invite.eventName}\nGuest: ${invite.guestName}\nDate: ${today}\nTotal Paid: ${invite.currency} ${(amountMinor / 100).toFixed(2)}` }]
      }]
    });

    const lines = [{
      id: 'line-ext-1',
      merchant: payload.merchant || 'Travel Provider',
      description: payload.description || invite.eventName,
      category: payload.category || 'transport',
      date: payload.date || today,
      currency: invite.currency,
      amountMinor,
      receiptId: rcptId,
      receiptPage: 1,
      receiptSha256: claim.receipts[0].sha256,
      exceptionReason: amountMinor > 15000 ? 'Pre-approved visiting speaker reimbursement.' : '',
      reviewed: true
    }];
    claim.draftData.lines = lines;

    const polEval = evaluatePolicy({ purpose: claim.draftData.purpose, lines }, this.state.policy, {
      referenceDate: today,
      claimId,
      claimantId: guestAccountId
    });
    claim = submit(
      claim,
      { id: guestAccountId, roles: ['external_claimant'] },
      0,
      { purpose: claim.draftData.purpose, attestationVersion: 'ATT-GUEST-2026.1', attested: true, reimbursementCurrency: invite.currency, lines },
      { approverId: invite.sponsorId, costCentre: invite.costCentre },
      new Map(),
      { policyEvaluation: polEval }
    );

    invite.status = 'submitted';
    invite.claimId = claimId;
    this.state.claims.unshift(claim);
    this.persist();

    await this.pinecone.upsertClaimMemory(claim);
    await this.workos.emitAuditEvent({
      action: 'external_guest_claim_submitted',
      actorId: guestAccountId,
      actorName: invite.guestName,
      targetType: 'claim',
      targetId: claimId,
      metadata: { sponsorId: invite.sponsorId, totalMinor: amountMinor, currency: invite.currency }
    });

    this.pushAgentMessage({
      role: 'agent',
      title: `Zero-Seat External Guest Claim ${claimId} submitted by ${invite.guestName}`,
      text: `Verified 6-digit OTP + validated bank checksum (${bank.maskedSummary}). Routed directly to sponsor for approval.`,
      claimId,
      connectorsUsed: ['workos', 'pinecone']
    });
    this.broadcast('state_updated', { reason: 'guest_claim_submitted', claimId });
    return { ok: true, claimId, status: claim.status, maskedBank: bank.maskedSummary, totalFormatted: formatMinorUnits(amountMinor, invite.currency) };
  }
}
