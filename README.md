<div align="center">

<img src="docs/claimit-sprite-logo.svg" alt="claimIT Sprite Logo" width="88" height="88" />

# claimIT Sprite

### Enterprise, Agentic-First Expense, Invoice & Reimbursement Platform on a Persistent Fly.io Sprite with **Zero API Keys on Disk**.

<p>
  <a href="https://claimit-hackmas-cavrj.sprites.app/"><img src="https://img.shields.io/badge/Fly.io_Sprite-Live_Demo-4F46E5?style=for-the-badge&logo=flydotio&logoColor=white" alt="Live Fly.io Sprite" /></a>
  <a href="https://claimit-hackmas.fly.dev/"><img src="https://img.shields.io/badge/Fly_Machines-Live_App-0F172A?style=for-the-badge&logo=flydotio&logoColor=white" alt="Live Fly Machines App" /></a>
  <img src="https://img.shields.io/badge/Secrets_on_Sprite-0_Keys-059669?style=for-the-badge&logo=letsencrypt&logoColor=white" alt="Zero Secrets on Sprite" />
  <img src="https://img.shields.io/badge/Built_For-Fly.io_Hack--mas-6D28D9?style=for-the-badge" alt="Fly.io Hack-mas" />
</p>

<p>
  <img src="https://img.shields.io/badge/Box-OAuth_Document_Vault-2563EB?style=flat-square&logo=box&logoColor=white" alt="Box" />
  <img src="https://img.shields.io/badge/Deepgram-Nova--3_%26_Aura--2_Policy_Voice-0D9488?style=flat-square&logo=deepgram&logoColor=white" alt="Deepgram" />
  <img src="https://img.shields.io/badge/Pinecone-Policy_RAG_%26_Fraud_Graph-0F172A?style=flat-square&logo=pinecone&logoColor=white" alt="Pinecone" />
  <img src="https://img.shields.io/badge/Resend-Lifecycle_Emails-111827?style=flat-square&logo=resend&logoColor=white" alt="Resend" />
  <img src="https://img.shields.io/badge/WorkOS-RBAC_%26_Audit_Trail-6366F1?style=flat-square&logo=workos&logoColor=white" alt="WorkOS" />
</p>

</div>

---

## Live Links

| Surface | URL |
| --- | --- |
| **Live Fly.io Sprite (Hack-mas Primary)** | **[https://claimit-hackmas-cavrj.sprites.app/](https://claimit-hackmas-cavrj.sprites.app/)** |
| **Fly.io Machines App** | **[https://claimit-hackmas.fly.dev/](https://claimit-hackmas.fly.dev/)** |
| **Live Sprite Health & Zero-Secret Proof** | **[https://claimit-hackmas-cavrj.sprites.app/api/health](https://claimit-hackmas-cavrj.sprites.app/api/health)** |

> **Clean-Start Workspace & 1-Click End-to-End Demo**: Fresh deployments start cleanly with **0 prefilled claims, 0 emails, and 0 guest invites**. Click **+ File New Claim** to file immediately, or click **Load Demo Data** in the top bar anytime to populate `CLM-101` (60/40 grant-split expense), `INV-204` (3-way PO supplier invoice), and a live **External Guest Portal** link (`/guest/guest-demo-hackmas`, OTP `482916`), then **Reset Clean Workspace** when done.

---

## End-to-End Enterprise User Journey

Built from scratch for **Fly.io Hack-mas**, **claimIT Sprite** combines a clean, modern enterprise design system (`Plus Jakarta Sans` + `Inter` tabular numerals + `IBM Plex Mono`) with **modular Agent Skills** and **zero-secret Fly.io Sprites Connectors**:

1. **+ File New Claim (Guided Composer or Drag-and-Drop)**: File an **Employee Expense** or **Supplier Invoice (3-Way PO)** via the guided modal, drop real `.pdf`, `.jpg`, or `.png` receipts directly onto the canvas, or click **Import from Box** (`/ClaimIT/Inbox`). The Sprite inspects real PDF metadata via `pdf-lib` (detecting synthetic editors like Canva/Photoshop), runs a **6-signal Pre-Payment Forensic Shield**, and merges everything into a Cover-Indexed **Evidence Packet PDF** persisted on the Sprite's NVMe disk.
2. **Spoken Policy Advisor & Voice Copilot (Deepgram + Pinecone + Box)**: Click **Explain Policy Aloud** on the Overview, inside the **+ File New Claim** composer, next to soft policy exceptions, or ask the Voice Copilot. **Pinecone Policy RAG** retrieves the exact clause from the policy synced from **Box**, and **Deepgram Aura-2** speaks it aloud in plain English — while **Deepgram Nova-3** transcribes spoken trip context and 60/40 grant splits onto uploaded receipts.
3. **Enterprise Governance, Resend Emails & Box Vault**:
   - **Organization Setup & RBAC**: Configure legal entity, statutory tax retention (`UK HMRC 6+1 yr`, `US IRS 7 yr`, `EU VAT 10 yr`), cost centres with primary/backup approvers, OOO delegations, and onboard employees with automated welcome emails via **Resend**.
   - **Approvals & Box Archival**: **WorkOS** enforces Separation of Duties (`claimant ≠ approver`). Approved Evidence Packet PDFs auto-archive to **Box** (`/ClaimIT/Approved/YYYY-MM/`) while **Resend** delivers instant approval notices and overdue SLA nudges.
   - **Finance Payouts, BEC Shield & Sprite Checkpoints**: Bank-detail changes trigger a mandatory **BEC Fraud Alert** email and Finance verification hold. Sealing a payout batch creates an automatic **Fly.io Sprite Whole-Disk Checkpoint** before exporting **UK BACS**, **SEPA ISO 20022 `pain.001` XML**, or formula-safe **ERP CSV** and sending Remittance Advice emails.
   - **Compliance & Zero-Seat External Guests**: Place Legal Holds (blocking GDPR Art. 17 erasure), export a time-limited **Box Regulator Audit Room**, or invite non-employee speakers/contractors to a zero-seat OTP-verified reimbursement portal.

---

## Where Each Fly.io Sprites Connector Fits

All connectors are discovered via `sprite-env connectors find <provider>` and called through Fly.io's gateway with **all `Authorization` / API key headers stripped on the Sprite** — zero credentials ever touch disk.

```mermaid
flowchart LR
  IN["+ File New Claim · Drop PDFs/Photos\nor Box /ClaimIT/Inbox"] --> SPRITE["Fly.io Sprite Agent\n(Node 22 · SQLite WAL · pdf-lib ·\n6 Modular Agent Skills · Checkpoints)"]
  DG["Deepgram Connector\n(Aura-2 Spoken Policy &\nNova-3 Voice Context)"] <--> SPRITE
  SPRITE <--> PINE["Pinecone Connector\n(Policy RAG · Fraud Graph ·\nMerchant GL Memory)"]
  SPRITE --> RESEND["Resend Connector\n(Onboarding · Approvals ·\nSLA · BEC · Remittance · OTP)"]
  SPRITE --> WOS["WorkOS Connector\n(RBAC Routing &\nAudit Trail)"]
  SPRITE --> BOXOUT["Box Connector\n(Auto-Filed Merged PDFs &\nRegulator Audit Rooms)"]
```

| Connector | Role in the Enterprise Journey |
| --- | --- |
| **Box** *(OAuth)* | Receipt dropzone (`/ClaimIT/Inbox`), authoritative policy sync (`/ClaimIT/Policies`), automated post-approval Evidence Packet archival (`/ClaimIT/Approved/YYYY-MM/`), and Regulator Audit Rooms. |
| **Deepgram** | **Spoken Policy Advisor** (`POST /v1/speak?model=aura-2-thalia-en`) explaining caps, receipts, and soft exceptions aloud, plus **Nova-3** (`POST /v1/listen`) voice narration & Executive Approval Briefs. |
| **Pinecone** | Semantic **Policy RAG** with citations, recurring merchant GL/split memory, and cross-employee near-duplicate receipt fraud detection. |
| **Resend** | Enterprise transactional emails for employee onboarding, approver action alerts, overdue SLA nudges, claim approvals, payout remittance advice, BEC fraud alerts, and external guest OTP links. |
| **WorkOS** | Role-based access control (RBAC), Separation of Duties routing, and tamper-evident enterprise audit logs. |
| **Google Gemini** *(Optional)* | Optional multimodal receipt extraction via Fly.io Gateway when connected; seamlessly falls back to fast local `pdf-lib` metadata & receipt extraction. |

---

## Modular Agent Skills (`src/agent/skills.mjs`)

- `receipt-intake` — Guided claim filing, real PDF/image upload inspection (`pdf-lib`), line extraction & Cover-Indexed packet merging
- `box-vault` — Box dropzone ingestion, policy sync, post-approval archival & Regulator Audit Rooms
- `voice-concierge` — Deepgram Aura-2 Spoken Policy Explainer, Nova-3 voice-to-draft enrichment & 20s Executive Approval Briefs
- `forensic-shield` — 6-signal pre-payment fraud scoring (real PDF creator/producer check, prompt injection guard, VAT math tamper, split-threshold smurfing, exact & Pinecone semantic duplicates)
- `policy-advisor` — Pinecone Policy RAG with Box citations & merchant GL/split suggestions
- `governance-payout` — Enterprise setup, RBAC & delegations, Resend lifecycle emails, BEC fraud holds, Sprite Whole-Disk Checkpoints, BACS/SEPA/CSV & Zero-Seat External Guest Portal

---

## Quickstart & Deploy on Fly.io Sprites

```bash
# Local development (Node 22.5+, built-in node:sqlite, only 1 runtime dep: pdf-lib)
git clone https://github.com/joboyebisi/claimIT-hackmas.git
cd claimIT-hackmas
npm install
npm test
npm start
```

Deploy to a persistent **Fly.io Sprite**:
```bash
fly sprites create --skip-console claimit-hackmas
fly sprites use claimit-hackmas
fly sprites exec -- bash -c "git clone https://github.com/joboyebisi/claimIT-hackmas.git && cd claimIT-hackmas && bash scripts/deploy-sprite.sh"
fly sprites config update --url-auth public
```

Open **Integrations & Sprite** inside the app to click **Connect in Fly.io** for **Box**, **Resend**, **Deepgram**, **Pinecone**, or **Gemini** — each connected service automatically upgrades from `SANDBOX` to **`LIVE GATEWAY`** with zero secrets on the Sprite.
