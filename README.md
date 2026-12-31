<div align="center">

<img src="docs/claimit-sprite-logo.svg" alt="claimIT Sprite Logo" width="96" height="96" />

# claimIT Sprite 🎄⚡

### Autonomous Voice & Agent-First Expense Claims, AI Receipt Forensics, Supplier Invoices & Zero-Seat Reimbursements — Living on a Persistent Fly.io Sprite with **Zero API Keys on Disk**

<p>
  <a href="https://claimit-hackmas-cavrj.sprites.app/"><img src="https://img.shields.io/badge/Fly.io_Sprite-Live_Demo-7B3FE4?style=for-the-badge&logo=flydotio&logoColor=white" alt="Live Fly.io Sprite" /></a>
  <a href="https://claimit-hackmas.fly.dev/"><img src="https://img.shields.io/badge/Fly_Machines-Live_App-24175B?style=for-the-badge&logo=flydotio&logoColor=white" alt="Live Fly Machines App" /></a>
  <img src="https://img.shields.io/badge/Secrets_on_Sprite-0_Keys-0F6B4E?style=for-the-badge&logo=letsencrypt&logoColor=white" alt="Zero Secrets on Sprite" />
  <img src="https://img.shields.io/badge/Node.js-22+_Built--in_SQLite-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node 22+ Built-in SQLite" />
  <img src="https://img.shields.io/badge/Tests-8%2F8_Passing-10B981?style=for-the-badge&logo=checkmarx&logoColor=white" alt="8/8 Tests Passing" />
</p>

<p>
  <img src="https://img.shields.io/badge/Box-Connector-0061D5?style=flat-square&logo=box&logoColor=white" alt="Box" />
  <img src="https://img.shields.io/badge/Pinecone-Vector_Memory-000000?style=flat-square&logo=pinecone&logoColor=white" alt="Pinecone" />
  <img src="https://img.shields.io/badge/Deepgram-Nova--3_%26_Aura--2-13EF93?style=flat-square&logo=deepgram&logoColor=black" alt="Deepgram" />
  <img src="https://img.shields.io/badge/WorkOS-Directory_%26_Audit-6363F1?style=flat-square&logo=workos&logoColor=white" alt="WorkOS" />
  <img src="https://img.shields.io/badge/AWS_Bedrock-Multimodal_AI-FF9900?style=flat-square&logo=amazonwebservices&logoColor=white" alt="AWS Bedrock" />
  <img src="https://img.shields.io/badge/AWS_S3-7y_Object_Lock-569A31?style=flat-square&logo=amazons3&logoColor=white" alt="AWS S3" />
  <img src="https://img.shields.io/badge/AgentMail-Email--to--Claim-0EA5E9?style=flat-square" alt="AgentMail" />
  <img src="https://img.shields.io/badge/Stripe-Read--Only_Recon-635BFF?style=flat-square&logo=stripe&logoColor=white" alt="Stripe" />
</p>

<p>
  <a href="#-live-links">Live Links</a> •
  <a href="#-why-claimit-sprite">Why claimIT Sprite</a> •
  <a href="#-zero-secret-connector-architecture">Connectors & AWS</a> •
  <a href="#-agentic-wow-features">Features</a> •
  <a href="#-quickstart--deploy-on-flyio-sprites">Deploy on Fly.io</a> •
  <a href="#-2-minute-hack-mas-demo-script">Demo Script</a>
</p>

</div>

---

## 🌐 Live Links

| Surface | URL | Notes |
| --- | --- | --- |
| ⚡ **Live Fly.io Sprite Agent** *(Hack-mas Primary)* | **[https://claimit-hackmas-cavrj.sprites.app/](https://claimit-hackmas-cavrj.sprites.app/)** | Runs natively on persistent Sprite `claimit-hackmas` (`runningOnSprite: true`, `secretsOnSprite: 0`, auto-waking port `8080`, disk checkpoint `v3`). |
| 🎟️ **Zero-Seat External Guest Portal** | **[https://claimit-hackmas-cavrj.sprites.app/guest/guest-demo-hackmas](https://claimit-hackmas-cavrj.sprites.app/guest/guest-demo-hackmas)** | No login required — use demo 6-digit OTP **`482916`** to test visiting speaker reimbursement & Mod-97 IBAN / UK BACS / US ACH validation. |
| 🚀 **Fly.io Machines Production App** | **[https://claimit-hackmas.fly.dev/](https://claimit-hackmas.fly.dev/)** | Deployed in London (`lhr`) via `fly launch --ha=false`. |
| 🩺 **Live Sprite Health & Connector Discovery** | **[https://claimit-hackmas-cavrj.sprites.app/api/health](https://claimit-hackmas-cavrj.sprites.app/api/health)** | Live JSON proof of `runningOnSprite: true`, `secretsOnSprite: 0`, and connector catalog status. |

---

## ✨ Why claimIT Sprite?

Claiming expenses after a conference or approving supplier invoices still forces people to merge PDFs in Adobe Acrobat, type spreadsheets, and wait weeks — while CFOs face a wave of AI-forged receipts and security teams dread putting raw API keys inside autonomous AI sandboxes.

**claimIT Sprite** is a **persistent personal & team finance agent** built from the ground up for **Fly.io Hack-mas 2026**:
- 🖥️ **Lives on a Hardware-Isolated Fly.io Sprite** with built-in `node:sqlite` (WAL mode), local NVMe Evidence Packet PDF storage, Server-Sent Events (`/api/events`), and **Whole-Disk Sprite Checkpoints** before high-stakes financial & legal milestones.
- 🔐 **Zero Secrets on the Sprite**: Every external API call is discovered via `sprite-env connectors find` and routed through Fly.io's **Connector Gateway** with all `Authorization` / API-key headers strictly stripped on the Sprite.
- 🤖 **Agentic-First, Deterministically Governed**: Voice, Box dropzone watching, AgentMail ingestion, and AWS Bedrock extraction prepare proposals — while pure deterministic code enforces **ISO 4217 `BigInt` FX**, **100% pre-payment receipt forensics**, **Separation of Duties**, **3-way PO matching**, **BEC bank-change holds**, and **Legal Hold / GDPR Art. 17 compliance**.

---

## 🔌 Zero-Secret Connector Architecture (Hack-mas Partners + AWS)

```mermaid
flowchart TB
  subgraph UI["Agentic-First Surfaces (Auto-Waking Sprite HTTPS URL)"]
    OMNI["🎙️ Omnibar Agent & Voice Concierge\n(Deepgram Nova-3 STT · Aura-2 Briefs)"]
    WORK["🧾 Claims, PDF Merger, Fraud Shield,\nFinance BACS/SEPA & Legal Holds"]
    GUEST["🎟️ Zero-Seat Guest Portal\n(/guest/:token · 6-Digit OTP)"]
    TRACE["⚡ Live Zero-Secret Gateway Inspector\n(Real-Time SSE Proof: 0 Keys on Sprite)"]
  end

  subgraph SPRITE["Persistent Fly.io Sprite (claimit-hackmas · Linux microVM)"]
    SRV["Node 22 HTTP + SSE Agent Server\n(sprite-env services create · Port 8080)"]
    DOM["Deterministic Financial & Forensic Engine\n(BigInt FX · 6-Signal Fraud Shield · pdf-lib · RBAC)"]
    SQL["Built-in node:sqlite (WAL) + NVMe PDFs\n+ Automatic Sprite Whole-Disk Checkpoints"]
    GW["Sprites Connector Gateway Client\n(sprite-env connectors find · Strips Auth Headers)"]
  end

  subgraph CLOUD["Fly.io Connector Gateway (Credentials Stay Off-Sprite)"]
    BOX["📦 Box\nReceipt Dropzone · Policy Vault ·\nEvidence Archive · Regulator Audit Rooms"]
    PINE["🧠 Pinecone\nSemantic Syndicate Fraud Graph ·\nPolicy RAG · Vendor/GL Memory"]
    DG["🎙️ Deepgram\nNova-3 Voice Expenses ·\nAura-2 20s Spoken Approval Briefs"]
    WOS["🪪 WorkOS\nDirectory Sync Org-Chart Routing ·\nSeparation of Duties · Audit Logs"]
    AWS_B["☁️ AWS Amazon Bedrock\nMultimodal Receipt Vision & Reasoning\n(Prompt-Injection Fenced)"]
    AWS_S3["🗄️ AWS S3 Compliance Vault\n7-Year HMRC/IRS/SOX Object Lock\nfor Packets, BACS/SEPA & Audit Packs"]
    EXTRA["📧 AgentMail & 💳 Stripe\nEmail-to-Claim Inbox ·\nRead-Only Card Reconciliation"]
  end

  OMNI <--> SRV
  WORK <--> SRV
  GUEST <--> SRV
  TRACE <--> SRV
  SRV --> DOM
  SRV --> SQL
  SRV --> GW

  GW --> BOX
  GW --> PINE
  GW --> DG
  GW --> WOS
  GW --> AWS_B
  GW --> AWS_S3
  GW --> EXTRA
```

### Connected Ecosystem Matrix

| Icon | Connector | Category / Prize | Autonomous Role in claimIT Sprite |
| :---: | --- | --- | --- |
| 📦 | **Box** | Hack-mas Partner (\$1,500) | Polls `/ClaimIT/Inbox` receipt drops, syncs company Expense Policy from `/ClaimIT/Policies`, archives approved Cover-Indexed Evidence Packets to `/ClaimIT/Approved/YYYY-MM/`, and creates read-only **Box Regulator Audit Rooms**. |
| 🧠 | **Pinecone** | Hack-mas Partner (AirPods Pro 3) | **Semantic Syndicate Fraud Graph** (flags re-photographed or re-worded near-duplicate claims across colleagues), **Policy RAG** with exact Box section citations, and **Vendor/GL/Split-Funding Memory**. |
| 🎙️ | **Deepgram** | Hack-mas Partner (Startup Program) | **Nova-3 Voice-to-Expense** (`POST /v1/listen`) parses spoken amounts, merchants & 60/40 grant splits; **Aura-2 TTS** (`POST /v1/speak`) narrates 20-second **Spoken Executive Approval Briefs**. |
| 🪪 | **WorkOS** | Hack-mas Partner (M5Stack) | **Directory Sync** org-chart manager routing with automatic backup failover (enforcing `claimant ≠ approver`), RBAC role mapping, and **Immutable WorkOS Audit Logs**. |
| ☁️ | **AWS Amazon Bedrock** | Native AWS Sprites Connector | Primary multimodal receipt/invoice extraction & agentic intent parsing (`POST /model/{id}/converse`) inside `<UNTRUSTED_DOCUMENT>` prompt-injection fences — **zero AWS IAM keys on the Sprite**. |
| 🗄️ | **AWS S3** | Native AWS Sprites Connector | **7-Year Statutory Compliance Vault** (`x-amz-object-lock-mode: COMPLIANCE`) storing SHA-256 verified Evidence Packets, closed Finance Batch BACS/SEPA XML exports, and HMRC/IRS/SOX Regulator Audit Packs. |
| 📧 | **AgentMail** | Community Connector | Polls forwarded e-receipts from your Sprite's inbox, drafts claims via AWS Bedrock, and emails back automated Green Lane confirmation replies. |
| 💳 | **Stripe** | Community Connector | Read-only reconciliation matching submitted SaaS/vendor receipts against real Stripe charges & invoices. |

> **Seamless Dual-Mode Operation**: Every connector automatically runs in **`LIVE_GATEWAY`** mode the moment you connect it in your Fly.io Dashboard (`Org → Sprites → Connectors`), and runs in transparent **`SANDBOX_SIM`** mode beforehand so judges and users can test every single flow immediately with zero setup friction!

---

## 🌟 Agentic "WOW" Features

- ⚡ **Live Zero-Secret Gateway Inspector Drawer**: Click **`⚡ Gateway Traces`** in the top bar to watch every outbound connector call stream in real time via SSE — displaying the exact Fly.io Gateway URL, latency, status, and **`🔑 Auth Header Sent by Sprite: NONE (0 keys on disk)`**.
- 🛡️ **100% Pre-Payment Forensic Shield & Green Lane Fast-Track**: Evaluates **6 forensic signals** before money leaves the bank:
  1. **Synthetic / AI-Edited PDF Metadata** (catches Canva, Photoshop, FakeReceipt Studio exports)
  2. **Embedded Prompt-Injection Neutralisation** (blocks hidden instructions inside receipts)
  3. **Subtotal + VAT ≠ Total Arithmetic Tampering**
  4. **Split-Threshold Smurfing** (catches same-day £94 + £92 bills split under a £100 meal cap)
  5. **Cross-Employee Exact Double-Dip Detection**
  6. **Pinecone Semantic Vector Duplicate Detection**
- 📄 **Acrobat-Style PDF Evidence Packet Merger & Built-In Viewer**: Reorder receipts inline (`↑`/`↓`), auto-generate a Cover-Indexed multi-page PDF via `pdf-lib` directly on the Sprite's NVMe disk, and inspect it side-by-side.
- 🏦 **Enterprise Finance & Multi-Grant Treasury Controls**:
  - Exact `BigInt` half-up ISO 4217 FX across 0-, 2-, and 3-decimal currencies (`JPY`, `GBP`, `EUR`, `USD`, `KWD`).
  - Penny-exact **Multi-Grant Split Funding** (`60% GRT-UKRI-402` / `40% ENG-PLAT`) with live budget burn meters.
  - **Supplier Invoices & 3-Way Purchase Order Matching** (Net + VAT = Gross check, duplicate invoice blocking, PO budget check).
  - **Formula-Safe ERP CSV**, **UK BACS**, and **SEPA ISO 20022 `pain.001` XML** exports + **BEC Bank-Details-Changed Fraud Shield**.
- ⚖️ **Legal Holds, GDPR Art. 17 & Time-Travel Sprite Checkpoints**: Placing a Legal Hold or sealing a Finance Batch triggers an automatic **Fly.io Sprite Whole-Disk Checkpoint** (`sprite-env checkpoints create`) and freezes GDPR erasure until formally released.
- 🎄 **Optional 1-Click "Hack-mas Sweater Mode" Toggle**: Sleek executive fintech by default — click **`🎄 Sweater Mode`** in the header for instant holiday sweater knitwear vibes!

---

## 📁 Repository Structure

```text
claimIT-hackmas/
├── sprite.json                     # Fly.io Sprite service, storage, checkpoint & connector blueprint
├── Dockerfile & fly.toml           # Fly.io Machines production container config (Node 22 slim)
├── connectors/
│   ├── box/connector.json          # superfly/sprites-connectors v1/schema.json manifest for Box
│   └── workos/connector.json       # superfly/sprites-connectors v1/schema.json manifest for WorkOS
├── src/
│   ├── server.mjs                  # Native Sprite HTTP + SSE server (port 8080)
│   ├── db.mjs                      # Persistent built-in node:sqlite (WAL) + NVMe PDF packet store
│   ├── guest-portal.mjs            # Zero-seat External Guest Portal (/guest/:token)
│   ├── agent/
│   │   ├── orchestrator.mjs        # Autonomous multi-connector Sprite Agent orchestrator
│   │   └── checkpoint.mjs          # Fly.io Sprite Whole-Disk Checkpoint wrapper
│   ├── connectors/
│   │   ├── gateway.mjs             # Zero-secret `sprite-env connectors find` discovery & gateway client
│   │   ├── box.mjs                 # Box Inbox watcher, Policy sync, Packet archive & Audit Rooms
│   │   ├── pinecone.mjs            # Semantic fraud graph, Policy RAG & Vendor/GL memory
│   │   ├── deepgram.mjs            # Nova-3 STT voice capture & Aura-2 TTS executive briefs
│   │   ├── workos.mjs              # Directory Sync org-chart routing & immutable Audit Logs
│   │   ├── aws-bedrock.mjs         # AWS Bedrock Converse multimodal receipt extraction
│   │   ├── aws-s3.mjs              # AWS S3 7-year Object Lock compliance vault
│   │   └── bonus.mjs               # AgentMail inbox poller & Stripe read-only reconciliation
│   └── domain/                     # Pure deterministic financial & compliance engines
│       ├── claim.mjs               # Event-sourced claim lifecycle & two-phase atomic batching
│       ├── currency.mjs            # Versioned ISO 4217 catalog & BigInt half-up FX
│       ├── policy.mjs              # Deterministic policy rules, 3-way PO match & approver routing
│       ├── forensics.mjs           # 6-signal Pre-Payment Fraud Shield & Green Lane Trust Score
│       ├── pdf-engine.mjs          # pdf-lib Evidence Packet merger, Cover Index & reordering
│       ├── rbac.mjs                # 7-role RBAC, Separation of Duties & time-bounded delegations
│       ├── bank-profile.mjs        # UK BACS, ISO 13616 Mod-97 IBAN, US ACH & BEC Fraud Shield
│       ├── split-funding.mjs       # Penny-exact largest-remainder multi-grant splits & burn meter
│       ├── compliance.mjs          # Legal Holds, UKBA/FCPA screening, GDPR Art. 17 & Audit Packs
│       └── export.mjs              # Formula-safe ERP CSV, UK BACS & SEPA ISO 20022 pain.001 XML
├── public/                         # Zero-CDN Agentic-First Command Center UI
├── scripts/
│   ├── deploy-sprite.sh            # 1-command Sprite install, test, service register & checkpoint
│   └── setup-connectors.mjs        # Live `sprite-env connectors find` diagnostics script
└── test/                           # 8 automated Node tests (domain + zero-secret gateway + E2E server)
```

---

## ⚡ Quickstart & Deploy on Fly.io Sprites

### Local Development (Node.js 22.5+, only 1 dependency: `pdf-lib`)

```bash
git clone https://github.com/joboyebisi/claimIT-hackmas.git
cd claimIT-hackmas
npm install
npm test                    # Runs all 8 domain, gateway & E2E server tests
npm run connectors:check    # Inspects Fly.io Sprites connector discovery status
npm start                   # Launches http://127.0.0.1:8080/
```

### Deploy on a Persistent Fly.io Sprite

```bash
# 1. Create & select your Sprite
fly sprites create --skip-console claimit-hackmas
fly sprites use claimit-hackmas

# 2. Clone and register the persistent auto-waking service + initial checkpoint inside the Sprite
fly sprites exec -- bash -c "git clone https://github.com/joboyebisi/claimIT-hackmas.git && cd claimIT-hackmas && bash scripts/deploy-sprite.sh"

# 3. Expose your Sprite HTTPS URL publicly for demos
fly sprites config update --url-auth public
fly sprites info
```

Then open **Fly.io Dashboard → Sprites → Connectors**, connect **Box**, **Pinecone**, **Deepgram**, **Amazon Bedrock**, **S3**, **AgentMail**, or **Stripe**, and grant access to `claimit-hackmas` — **never copy API keys onto the Sprite!**

---

## 🎬 2-Minute Hack-mas Demo Script

1. **Open `⚡ Gateway Traces`** — verify `0 Secrets on Disk` and show all 8 connectors ready.
2. **Click `📦 Pull Box /ClaimIT/Inbox`** — watch **Box + AWS Bedrock + Pinecone + `pdf-lib`** ingest 3 receipts, auto-apply a 60/40 UKRI/Engineering grant split, and merge a 5-page indexed PDF packet in 1 click. Click **`👁️ Merge & Inspect PDF Packet`**.
3. **Click `🎙️ Demo Voice Claim` (or hold the mic)** — watch **Deepgram Nova-3** transcribe a spoken restaurant bill and draft a split-funded claim instantly.
4. **Click `🛡️ Run AI Fraud Stress-Test`** — watch the Forensic Shield drop Trust Score to `5/100`, blocking a Canva-edited hotel receipt, hidden prompt injection, VAT math tampering, and same-day £94 + £92 split-dinner smurfing.
5. **Switch Persona → `Samira Patel` → `✅ Approvals & Briefs`** — click **`🔊 Play 20s Deepgram Brief`** (Aura-2), then **`✅ Approve & Dual-Archive (Box + AWS S3)`** to archive to both Box and AWS S3 7-year Object Lock + stream to WorkOS Audit Logs.
6. **Switch Persona → `Marcus Sterling` → `🏦 Finance & AWS S3`** — click **`📦 Seal GBP Payout Batch`** to trigger an automatic **Fly.io Sprite Whole-Disk Checkpoint** before downloading UK BACS & SEPA ISO 20022 XML files!
7. **Open `/guest/guest-demo-hackmas`** (OTP **`482916`**) and toggle **`🎄 Sweater Mode`** for a festive Hack-mas sign-off!

---

<div align="center">
  <sub>Built on December 31, 2026 for <strong>Fly.io Hack-mas</strong> · Zero API keys on Sprite · Persistent SQLite &amp; Whole-Disk Checkpoints</sub>
</div>
