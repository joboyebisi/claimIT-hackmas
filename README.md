<div align="center">

# claimIT Sprite 🎄⚡

**An autonomous, voice-and-agent-first expense, AI receipt forensics & supplier invoice agent — running natively on a persistent Fly.io Sprite with ZERO API keys on disk.**

Built for **Fly.io Hack-mas 2026** using **Sprites Connectors** across **Box**, **Pinecone**, **Deepgram**, **WorkOS**, **AWS Amazon Bedrock**, **AWS S3**, **AgentMail**, and **Stripe**.

</div>

---

## Why claimIT Sprite?

Submitting expenses or processing supplier invoices shouldn't mean merging PDFs in Acrobat, typing spreadsheets, or waiting weeks while finance chases receipts — and running an autonomous finance AI agent shouldn't mean risking leaked API keys inside a container.

**claimIT Sprite** runs on its own hardware-isolated, persistent **Fly.io Sprite** (`node:sqlite` WAL + local NVMe Evidence Packet PDFs + auto-waking HTTPS service + **Sprite Whole-Disk Checkpoints**), calling **8 external services exclusively through Fly.io's Connector Gateway** so **zero secrets ever touch the Sprite**.

---

## Zero-Secret Fly.io Sprites Connector Architecture

Every connector is discovered via `sprite-env connectors find <provider>` and called through `http://sprite.internal/v1/gateway/<provider>/<connection_id>/...` with **all `Authorization` / API-key headers stripped on the Sprite** (credentials are injected strictly by Fly.io's control plane).

| Connector | Prize / Ecosystem | Autonomous Role in claimIT Sprite |
| --- | --- | --- |
| **Box** | Hack-mas Partner (\$1,500) | Watches `/ClaimIT/Inbox` receipt dropzone, syncs company Expense Policy from `/ClaimIT/Policies`, auto-archives merged Evidence Packet PDFs to `/ClaimIT/Approved/YYYY-MM/`, and creates read-only **Regulator Audit Rooms**. |
| **Pinecone** | Hack-mas Partner (AirPods Pro 3) | **Semantic Syndicate Fraud Graph** (catches re-photographed/re-worded near-duplicate claims across employees), **Policy RAG** with exact Box citations, and **Vendor/GL/Split-Funding Memory**. |
| **Deepgram** | Hack-mas Partner (Startup Program) | **Nova-3 Voice-to-Expense** (`POST /v1/listen`) for hands-free receipt & 60/40 split-funding capture, plus **Aura-2 Spoken 20-Second Executive Approval Briefs** (`POST /v1/speak`). |
| **WorkOS** | Hack-mas Partner (M5Stack) | **Directory Sync** org-chart manager auto-routing (with backup failover & hard Separation of Duties), SSO/RBAC groups, and **Immutable WorkOS Audit Logs**. |
| **AWS Amazon Bedrock** | Native AWS Sprites Connector | Primary multimodal receipt/invoice extraction & agent reasoning (`POST /model/{id}/converse`) inside `<UNTRUSTED_DOCUMENT>` prompt-injection fences — **zero AWS IAM keys on the Sprite**. |
| **AWS S3** | Native AWS Sprites Connector | **7-Year Statutory Compliance Vault** (`x-amz-object-lock-mode: COMPLIANCE`) archiving SHA-256 checksummed Evidence Packets, closed Finance BACS/SEPA XML batches, and HMRC/IRS/SOX Regulator Audit Packs. |
| **AgentMail** | Community Connector | Forward e-receipts to your Sprite email inbox → auto-extract, draft claim, and send Green Lane confirmation reply. |
| **Stripe** | Community Connector | Read-only reconciliation cross-checking submitted SaaS/vendor receipts against real Stripe charges & invoices. |

---

## Core Capabilities

- **Live Zero-Secret Gateway Inspector Drawer**: Streams every outbound gateway call over Server-Sent Events (`/api/events`), showing the exact gateway URL, latency, mode (`LIVE_GATEWAY` vs `SANDBOX_SIM`), and **`Auth Header Sent by Sprite: NONE (0 keys on disk)`**.
- **100% Pre-Payment Forensic Shield & Green Lane Fast-Track**: Evaluates 6 signals *before* money leaves the bank — Canva/Photoshop synthetic PDF producer tags, embedded prompt-injection payloads, `Subtotal + VAT ≠ Total` arithmetic tampering, split-threshold smurfing (e.g., two £94 dinners under a £100 cap), cross-employee exact duplicates, and **Pinecone semantic near-duplicates**.
- **Acrobat-Style PDF Evidence Packet Merger**: Drag/reorder receipts, build a Cover-Indexed multi-page PDF (`pdf-lib`) right on the Sprite's persistent NVMe disk, and inspect it in the built-in viewer.
- **Enterprise Finance, Multi-Grant Splits & Legal Governance**: ISO 4217 `BigInt` half-up FX (0/2/3 decimals), penny-exact multi-grant split funding (`60% UKRI / 40% Engineering`), 3-way PO invoice matching, UK BACS / SEPA ISO 20022 `pain.001` XML / formula-safe ERP CSV exports, BEC Bank-Details-Changed Fraud Shield, Legal Holds blocking GDPR Art. 17 pseudonymisation, and automatic **Fly.io Sprite Checkpoints** before batch sealing & legal holds.
- **Zero-Seat External Guest Portal (`/guest/:token`)**: Visiting speakers & contractors verify a 6-digit OTP (demo link: `/guest/guest-demo-hackmas`, OTP `482916`), enter validated UK BACS / ISO 13616 Mod-97 IBAN / US ACH bank details, and submit without needing an account.
- **🎄 Optional 1-Click "Hack-mas Sweater Mode" Toggle**: Crisp executive fintech by default — click `🎄 Sweater Mode` in the header for instant holiday spirit!

---

## Quickstart (Local Preview & Tests)

Requires **Node.js 22.5+** (uses built-in `node:sqlite`, only 1 runtime dependency: `pdf-lib`).

```bash
# 1. Install dependencies
npm install

# 2. Run the full automated test suite (domain + zero-secret gateway + full E2E server)
npm test

# 3. Check connector discovery status
npm run connectors:check

# 4. Start the Sprite Agent server (http://127.0.0.1:8080)
npm start
```

Open **http://127.0.0.1:8080/** (and try the External Guest Portal at **http://127.0.0.1:8080/guest/guest-demo-hackmas** with demo OTP **`482916`**).

---

## Deploy to a Fly.io Sprite

1. **Create & connect to your Sprite** (Fly.io Free plan covers Hack-mas compute):
   ```bash
   fly sprites create claimit-hackmas
   fly sprites console -s claimit-hackmas
   ```
2. **Enable Connectors in Fly.io Dashboard** (`Org → Sprites → Connectors`):
   - Connect **Box**, **Pinecone**, **Deepgram**, **WorkOS**, **Amazon Bedrock**, and **S3** (custom `v1/schema.json` manifests for Box & WorkOS are included in [`connectors/`](connectors/)).
   - Grant access policy to `claimit-hackmas`. Never copy raw keys onto the Sprite!
3. **Clone & register the persistent auto-waking service inside your Sprite**:
   ```bash
   git clone <your-repo-url> claimit-hackmas
   cd claimit-hackmas
   bash scripts/deploy-sprite.sh
   ```
4. Open your Sprite's HTTPS URL (`https://claimit-agent--claimit-hackmas--<org>.sprites.app/`). Every configured connector switches automatically from `SANDBOX_SIM` to `LIVE_GATEWAY`!

---

## 2-Minute Hack-mas Demo Flow

1. **Open `⚡ Gateway Traces` Drawer** — show `0 Secrets on Disk` and all 8 connectors ready.
2. **Click `📦 Pull Box /ClaimIT/Inbox`** — watch Box + AWS Bedrock + Pinecone + `pdf-lib` ingest 3 receipts, auto-apply a 60/40 UKRI/Engineering split, and merge a 5-page indexed PDF packet in 1 click. Click **Merge & Inspect PDF Packet**.
3. **Click `🎙️ Demo Voice Claim` (or use your mic)** — watch Deepgram Nova-3 transcribe a spoken dinner expense and draft a claim instantly.
4. **Click `🛡️ Run AI Fraud Stress-Test`** — watch the Forensic Shield drop Trust Score to `5/100` catching Canva metadata, hidden prompt injection, VAT math tamper, and split-dinner smurfing!
5. **Switch Persona to Samira Patel → Approvals → `🔊 Play 20s Deepgram Brief` → `✅ Approve & Dual-Archive (Box + AWS S3)`** — watch the packet archive to BOTH Box and AWS S3 7-year Object Lock + stream to WorkOS Audit Logs.
6. **Switch Persona to Marcus Sterling → Finance → Seal GBP Batch** — watch an automatic **Fly.io Sprite Checkpoint** fire before exporting BACS / SEPA XML / ERP CSV!
7. **Toggle `🎄 Sweater Mode`** for a festive Hack-mas finale!
