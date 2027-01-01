// Box Sprites Connector Client ($1,500 Hack-mas Partner Prize)
// Capabilities (zero Box OAuth tokens stored on the Sprite!):
// 1. Poll /ClaimIT/Inbox dropzone folder for newly dropped receipts & supplier invoices
// 2. Sync authoritative Travel & Expense Policy document from /ClaimIT/Policies
// 3. Archive merged Evidence Packet PDFs to /ClaimIT/Approved/YYYY-MM/
// 4. Spin up a read-only Box Regulator Audit Room with a shared link

import { computeDeterministicChecksum } from '../domain/export.mjs';

const SANDBOX_BOX_INBOX = [
  {
    boxFileId: 'box_file_9011',
    filename: 'Edinburgh-Caledonian-Hotel-Folio.pdf',
    folder: '/ClaimIT/Inbox',
    uploadedBy: 'alex.rivera@acme.io',
    uploadedAt: '2026-12-30T18:14:00Z',
    sizeBytes: 384200,
    pdfProducer: 'Opera PMS Billing Engine',
    pages: [
      {
        page: 1,
        label: 'Page 1 — Pre-arrival deposit confirmation',
        ocrText: 'THE CALEDONIAN CENTRAL HOTEL — EDINBURGH\nBooking #EDN-88412\nCheck-in: 2026-12-28 | Check-out: 2026-12-30\nPre-arrival Deposit Paid: GBP 180.00'
      },
      {
        page: 2,
        label: 'Page 2 — Final VAT Invoice',
        ocrText: 'THE CALEDONIAN CENTRAL HOTEL — FINAL VAT INVOICE\nDate: 2026-12-30 | VAT Reg: GB 419 2201 88\nRoom 2 nights @ GBP 125.00 = GBP 250.00\nMinibar (Snacks) = GBP 14.00\nSubtotal: GBP 208.33\nVAT: GBP 41.67\nTotal Paid: GBP 250.00\nNET REIMBURSABLE LODGING (excl. minibar): GBP 250.00'
      }
    ],
    extractedHint: {
      merchant: 'The Caledonian Central Hotel',
      description: '2 nights hotel accommodation (Edinburgh client workshop, excl. £14 minibar)',
      category: 'lodging',
      date: '2026-12-30',
      currency: 'GBP',
      amountMinor: 25000,
      evidenceQuote: 'NET REIMBURSABLE LODGING (excl. minibar): GBP 250.00'
    }
  },
  {
    boxFileId: 'box_file_9012',
    filename: 'LNER-London-Edinburgh-Return.pdf',
    folder: '/ClaimIT/Inbox',
    uploadedBy: 'alex.rivera@acme.io',
    uploadedAt: '2026-12-30T18:15:10Z',
    sizeBytes: 142800,
    pdfProducer: 'LNER Ticketing Core',
    pages: [
      {
        page: 1,
        label: 'Page 1 — E-Ticket Receipt',
        ocrText: 'LNER RAIL — LONDON KINGS CROSS TO EDINBURGH WAVERLEY\nDate: 2026-12-28\nStandard Return Advance\nSubtotal: GBP 118.50\nVAT: GBP 0.00\nTotal Paid: GBP 118.50'
      }
    ],
    extractedHint: {
      merchant: 'LNER Rail',
      description: 'London Kings Cross to Edinburgh Waverley standard return',
      category: 'transport',
      date: '2026-12-28',
      currency: 'GBP',
      amountMinor: 11850,
      evidenceQuote: 'Total Paid: GBP 118.50'
    }
  },
  {
    boxFileId: 'box_file_9013',
    filename: 'Dishoom-Edinburgh-Client-Dinner.pdf',
    folder: '/ClaimIT/Inbox',
    uploadedBy: 'alex.rivera@acme.io',
    uploadedAt: '2026-12-30T21:40:00Z',
    sizeBytes: 215400,
    pdfProducer: 'Toast POS Receipt PDF',
    pages: [
      {
        page: 1,
        label: 'Page 1 — Itemised Restaurant Bill',
        ocrText: 'DISHOOM EDINBURGH — ST ANDREW SQUARE\nDate: 2026-12-29\n3 Guests (Client Architecture Review with Samira Patel)\nSubtotal: GBP 98.33\nVAT: GBP 19.67\nTotal Paid: GBP 118.00'
      }
    ],
    extractedHint: {
      merchant: 'Dishoom Edinburgh',
      description: 'Client dinner (3 attendees with Samira Patel, UKRI review)',
      category: 'meals',
      date: '2026-12-29',
      currency: 'GBP',
      amountMinor: 11800,
      evidenceQuote: 'Total Paid: GBP 118.00'
    }
  }
];

export const BOX_POLICY_SECTIONS = Object.freeze([
  {
    id: 'box-pol-1',
    section: '#lodging-limits',
    title: 'Hotel & Lodging Ceiling (POL-LODGING-CAP)',
    text: 'Standard hotel lodging is capped at GBP 350.00 per stay line under POL-2026.4. Personal minibar charges, laundry, and fines are strictly non-reimbursable and must be excluded from final hotel folios.'
  },
  {
    id: 'box-pol-2',
    section: '#meals-and-dining',
    title: 'Meals, Client Dining & Anti-Bribery (POL-MEAL-CAP)',
    text: 'Meals and client dining above GBP 100.00 trigger a soft policy exception requiring business justification and explicit budget holder acknowledgement. Hospitality above GBP 75.00 requires external attendee names under UK Bribery Act / FCPA rules.'
  },
  {
    id: 'box-pol-3',
    section: '#ground-transport',
    title: 'Ground Transport, Rail & Visiting Speakers (POL-TRANSPORT-CAP)',
    text: 'Standard-class rail and ground transport are reimbursable up to GBP 150.00 per trip. Heathrow Express Standard is pre-approved for staff and visiting speakers; First Class requires pre-approval.'
  },
  {
    id: 'box-pol-4',
    section: '#vendor-invoices',
    title: 'Supplier Invoices & 3-Way PO Matching (POL-INVOICE-CAP)',
    text: 'All contractor and supplier invoices must include Vendor Tax/VAT ID, invoice number, Net + VAT = Gross exact arithmetic, and a valid Purchase Order number for 2-way or 3-way matching (with signed timesheet/GRN).'
  },
  {
    id: 'box-pol-5',
    section: '#receipt-requirements',
    title: 'Receipt Evidence & 90-Day Window (POL-RECEIPT-THRESHOLD)',
    text: 'Itemised receipts are required for every expense over GBP 25.00. Claims must be submitted within 90 days of receipt date. AI-edited or synthetic receipts trigger immediate Forensic Review Hold.'
  }
]);

export class BoxConnector {
  constructor(gateway) {
    this.gateway = gateway;
    this.inboxFolderId = process.env.BOX_INBOX_FOLDER_ID || '0';
    this.approvedFolderId = process.env.BOX_APPROVED_FOLDER_ID || '0';
    this.policyFileId = process.env.BOX_POLICY_FILE_ID || 'policy_v2026_4';
    this.ingestedFileIds = new Set();
    this.archivedFiles = [];
    this.auditRooms = [];
  }

  async pollInbox() {
    const res = await this.gateway.call(
      'box',
      {
        method: 'GET',
        path: `/2.0/folders/${encodeURIComponent(this.inboxFolderId)}/items?fields=id,name,size,modified_at,created_by`,
        summary: 'Poll Box /ClaimIT/Inbox for new receipt & invoice drops'
      },
      async () => ({
        entries: SANDBOX_BOX_INBOX.filter(f => !this.ingestedFileIds.has(f.boxFileId))
      })
    );

    const rawEntries = res.data?.entries ?? [];
    const items = rawEntries.map(e => {
      if (e.boxFileId) return e;
      return {
        boxFileId: String(e.id),
        filename: e.name,
        folder: '/ClaimIT/Inbox',
        uploadedBy: e.created_by?.login ?? 'box-user',
        uploadedAt: e.modified_at ?? new Date().toISOString(),
        sizeBytes: e.size ?? 0,
        pages: [{ page: 1, label: 'Box Uploaded Document', ocrText: `Box file ${e.name} (ID ${e.id})` }]
      };
    });

    return { ok: true, mode: res.mode, count: items.length, items, trace: res.trace };
  }

  markIngested(boxFileId) {
    this.ingestedFileIds.add(boxFileId);
  }

  async syncPolicyDocument() {
    const res = await this.gateway.call(
      'box',
      {
        method: 'GET',
        path: `/2.0/files/${encodeURIComponent(this.policyFileId)}/content`,
        parseAs: 'text',
        summary: 'Sync Global Travel & Expense Policy from Box /ClaimIT/Policies'
      },
      async () => BOX_POLICY_SECTIONS.map(s => `## ${s.title} (${s.section})\n${s.text}`).join('\n\n')
    );

    return {
      ok: true,
      mode: res.mode,
      policyVersion: 'POL-2026.4',
      boxPath: '/ClaimIT/Policies/Global-Travel-and-Expense-Policy.md',
      sections: BOX_POLICY_SECTIONS,
      rawMarkdown: typeof res.data === 'string' ? res.data : '',
      trace: res.trace
    };
  }

  async archiveEvidencePacket({ claimId, filename, pdfBytes, metadata = {} }) {
    const checksum = computeDeterministicChecksum(`${claimId}:${filename}:${pdfBytes?.length ?? 0}`);
    const folderPath = `/ClaimIT/Approved/${new Date().toISOString().slice(0, 7)}`;
    const safeBytes = Buffer.isBuffer(pdfBytes) ? pdfBytes : Buffer.from(pdfBytes || `claimIT Evidence Packet ${claimId}`, 'utf8');
    const uniqueName = filename.replace(/(\.[^.]+)$/, `-${checksum.slice(0, 6)}$1`);

    // Exact Fly.io Box Sprites Gateway multipart upload spec:
    // POST /upload/files/content — `attributes` MUST precede `file`
    const form = new FormData();
    form.append('attributes', JSON.stringify({ name: uniqueName, parent: { id: this.approvedFolderId } }));
    const mime = /\.csv$/i.test(uniqueName) ? 'text/csv' : 'application/pdf';
    form.append('file', new Blob([safeBytes], { type: mime }), uniqueName);

    const res = await this.gateway.call(
      'box',
      {
        method: 'POST',
        path: `/upload/files/content`,
        body: form,
        summary: `Upload ${uniqueName} to Box via /upload/files/content`
      },
      async () => ({
        entries: [{
          id: `box_pkt_${checksum.slice(0, 10)}`,
          name: uniqueName,
          path: `${folderPath}/${uniqueName}`,
          sha1: checksum.slice(0, 40),
          sharedLink: `https://app.box.com/s/claimit-${checksum.slice(0, 12)}`
        }]
      })
    );

    const fileEntry = res.data?.entries?.[0] ?? {
      id: `box_pkt_${checksum.slice(0, 10)}`,
      name: filename,
      path: `${folderPath}/${filename}`,
      sharedLink: `https://app.box.com/s/claimit-${checksum.slice(0, 12)}`
    };
    const record = {
      boxFileId: fileEntry.id,
      claimId,
      filename: fileEntry.name ?? filename,
      boxPath: fileEntry.path ?? `${folderPath}/${filename}`,
      sharedLink: fileEntry.sharedLink ?? `https://app.box.com/file/${fileEntry.id}`,
      checksum,
      metadata,
      archivedAt: new Date().toISOString(),
      mode: res.mode
    };
    this.archivedFiles.unshift(record);
    return { ok: true, mode: res.mode, record, trace: res.trace };
  }

  async createRegulatorAuditRoom({ matterId, entityId, auditPackFilename, auditPackChecksum }) {
    const folderName = `Regulator-Audit-Room-${matterId || entityId}-${new Date().toISOString().slice(0, 10)}`;
    const res = await this.gateway.call(
      'box',
      {
        method: 'POST',
        path: `/2.0/folders`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: folderName,
          parent: { id: this.approvedFolderId },
          shared_link: { access: 'collaborators', permissions: { can_download: true, can_preview: true } }
        }),
        summary: `Create read-only Box Regulator Audit Room "${folderName}"`
      },
      async () => ({
        id: `box_room_${auditPackChecksum.slice(0, 8)}`,
        name: folderName,
        shared_link: {
          url: `https://app.box.com/s/audit-${auditPackChecksum.slice(0, 12)}`,
          access: 'read_only_auditor'
        }
      })
    );

    const room = {
      roomId: res.data?.id ?? `box_room_${auditPackChecksum.slice(0, 8)}`,
      folderName,
      auditPackFilename,
      auditPackChecksum,
      shareUrl: res.data?.shared_link?.url ?? `https://app.box.com/s/audit-${auditPackChecksum.slice(0, 12)}`,
      createdAt: new Date().toISOString(),
      mode: res.mode
    };
    this.auditRooms.unshift(room);
    return { ok: true, mode: res.mode, room, trace: res.trace };
  }
}
