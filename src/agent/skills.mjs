// Modular Agent Skills Registry for claimIT Sprite
// Each skill encapsulates a focused, composable agent capability surfaced cleanly in the UI.

export const AGENT_SKILLS = Object.freeze([
  {
    id: 'receipt-intake',
    name: 'Receipt Intake & PDF Merger',
    icon: '📄',
    description: 'Accepts real PDF/image uploads, inspects PDF metadata, extracts amounts/dates, and builds a Cover-Indexed Evidence Packet PDF.'
  },
  {
    id: 'box-vault',
    name: 'Box Dropzone & Archive',
    icon: '📦',
    connector: 'box',
    description: 'Imports receipts from Box /ClaimIT/Inbox, syncs live policy docs, and auto-files approved PDF packets & Auditor Rooms into Box.'
  },
  {
    id: 'voice-concierge',
    name: 'Voice Along the Journey',
    icon: '🎙️',
    connector: 'deepgram',
    description: 'Uses Deepgram Nova-3 to attach spoken context/splits to uploaded receipts and Aura-2 to play 20-second Spoken Approval Briefs.'
  },
  {
    id: 'forensic-shield',
    name: 'Pre-Payment Forensic Shield',
    icon: '🛡️',
    connector: 'pinecone',
    description: 'Scores every claim 0–100 before payout: synthetic PDF metadata, prompt injections, VAT math tampering, smurfing & Pinecone semantic duplicates.'
  },
  {
    id: 'policy-advisor',
    name: 'Policy RAG & Smart Coding',
    icon: '📚',
    connector: 'pinecone',
    description: 'Answers travel & dining policy questions with exact Box citations and suggests GL codes & split funding from historical Pinecone memory.'
  },
  {
    id: 'governance-payout',
    name: 'WorkOS Routing & Payouts',
    icon: '🏦',
    connector: 'workos',
    description: 'Enforces Separation of Duties via WorkOS org-chart routing, takes Fly.io Sprite Checkpoints, and exports BACS / SEPA XML / ERP CSV.'
  }
]);
