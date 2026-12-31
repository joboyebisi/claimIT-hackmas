<div align="center">

<img src="docs/claimit-sprite-logo.svg" alt="claimIT Sprite Logo" width="92" height="92" />

# claimIT Sprite

### Drop receipts, speak context, get reimbursed — an autonomous personal & team expense agent living on a persistent Fly.io Sprite with **Zero API Keys on Disk**.

<p>
  <a href="https://claimit-hackmas-cavrj.sprites.app/"><img src="https://img.shields.io/badge/Fly.io_Sprite-Live_Demo-0D6E52?style=for-the-badge&logo=flydotio&logoColor=white" alt="Live Fly.io Sprite" /></a>
  <a href="https://claimit-hackmas.fly.dev/"><img src="https://img.shields.io/badge/Fly_Machines-Live_App-1E293B?style=for-the-badge&logo=flydotio&logoColor=white" alt="Live Fly Machines App" /></a>
  <img src="https://img.shields.io/badge/Secrets_on_Sprite-0_Keys-059669?style=for-the-badge&logo=letsencrypt&logoColor=white" alt="Zero Secrets on Sprite" />
  <img src="https://img.shields.io/badge/Tests-9%2F9_Passing-10B981?style=for-the-badge" alt="9/9 Tests Passing" />
</p>

<p>
  <img src="https://img.shields.io/badge/Box-OAuth_Connector-1D4ED8?style=flat-square&logo=box&logoColor=white" alt="Box" />
  <img src="https://img.shields.io/badge/Deepgram-Nova--3_%26_Aura--2-13EF93?style=flat-square&logo=deepgram&logoColor=black" alt="Deepgram" />
  <img src="https://img.shields.io/badge/Pinecone-Semantic_Memory-0F172A?style=flat-square&logo=pinecone&logoColor=white" alt="Pinecone" />
  <img src="https://img.shields.io/badge/WorkOS-Routing_%26_Audit-6363F1?style=flat-square&logo=workos&logoColor=white" alt="WorkOS" />
</p>

</div>

---

## 🌐 Live Links

| Surface | URL |
| --- | --- |
| ⚡ **Live Fly.io Sprite (Hack-mas Primary)** | **[https://claimit-hackmas-cavrj.sprites.app/](https://claimit-hackmas-cavrj.sprites.app/)** |
| 🎟️ **Zero-Seat External Guest Portal** | **[https://claimit-hackmas-cavrj.sprites.app/guest/guest-demo-hackmas](https://claimit-hackmas-cavrj.sprites.app/guest/guest-demo-hackmas)** *(OTP: `482916`)* |
| 🚀 **Fly.io Machines App** | **[https://claimit-hackmas.fly.dev/](https://claimit-hackmas.fly.dev/)** |
| 🩺 **Live Sprite Health & Zero-Secret Proof** | **[https://claimit-hackmas-cavrj.sprites.app/api/health](https://claimit-hackmas-cavrj.sprites.app/api/health)** |

---

## ✨ Simple, Calm, Agentic-First Experience

Built from scratch for **Fly.io Hack-mas**, **claimIT Sprite** strips away cluttered legacy expense forms in favor of a calm, 3-step journey powered by **modular Agent Skills** and **zero-secret Fly.io Sprites Connectors**:

1. **📄 Drop Real Receipts or Pull from Box**: Drag-and-drop real `.pdf`, `.jpg`, or `.png` receipts directly onto the canvas — or click **Import from Box** (`/ClaimIT/Inbox`). The Sprite inspects real PDF metadata via `pdf-lib` (catching Canva/Photoshop edits!), runs a 6-signal **Pre-Payment Forensic Shield**, and merges everything into one Cover-Indexed **Evidence Packet PDF** stored on the Sprite's persistent NVMe disk.
2. **🎙️ Speak Along the Journey (Deepgram)**: Tap the mic at any step to narrate trip context onto your uploaded receipts (*"Split this 60% UKRI grant and 40% engineering, dinner with 3 clients"*), dictate a brand-new expense hands-free (**Nova-3**), or play a **20-second Spoken Approval Brief** (**Aura-2**) before approving.
3. **📦 Auto-File to Box & Pay Out Safely**: Approved Evidence Packets file automatically back into **Box** (`/ClaimIT/Approved/YYYY-MM/`), **WorkOS** enforces Separation of Duties (`claimant ≠ approver`), and sealing a Finance payout batch triggers an automatic **Fly.io Sprite Whole-Disk Checkpoint** before exporting **UK BACS**, **SEPA ISO 20022 `pain.001` XML**, or formula-safe **ERP CSV**.

---

## 🔌 Where Each Fly.io Sprites Connector Fits

All connectors are discovered via `sprite-env connectors find <provider>` and routed through Fly.io's gateway with **all `Authorization` headers stripped on the Sprite** — zero credentials ever touch disk.

```mermaid
flowchart LR
  DROP["📄 Drag-and-Drop PDFs/Photos\nor 📦 Box /ClaimIT/Inbox"] --> SPRITE["⚡ Fly.io Sprite Agent\n(Node 22 · SQLite WAL · pdf-lib ·\n6 Modular Agent Skills · Checkpoints)"]
  VOICE["🎙️ Deepgram Voice\n(Nova-3 Context & Aura-2 Briefs)"] <--> SPRITE
  SPRITE <--> PINE["🧠 Pinecone Connector\n(Semantic Fraud Graph ·\nPolicy RAG · GL Memory)"]
  SPRITE --> WOS["🪪 WorkOS Connector\n(Org-Chart Routing &\nAudit Trail)"]
  SPRITE --> BOXOUT["📦 Box Connector\n(Auto-Filed Merged PDFs &\nRegulator Audit Rooms)"]
```

| Connector | Role in the User Journey |
| --- | --- |
| 📦 **Box** *(OAuth)* | **Start & Finish of every claim**: Import dropped receipts from `/ClaimIT/Inbox`, ground policy rules in `/ClaimIT/Policies`, and auto-file approved Cover-Indexed Evidence Packet PDFs to `/ClaimIT/Approved/YYYY-MM/`. |
| 🎙️ **Deepgram** | **Voice along the journey**: Attach spoken context & grant splits to uploaded receipts (`POST /v1/listen?model=nova-3`) and listen to 20s Executive Approval Briefs (`POST /v1/speak?model=aura-2-thalia-en`). |
| 🧠 **Pinecone** | **Smart memory & fraud shield**: Remembers how you code recurring merchants/splits, answers policy questions with citations, and detects semantic near-duplicate receipts across employees. |
| 🪪 **WorkOS** | **Invisible governance**: Routes claims to an independent approver (Separation of Duties) and logs tamper-evident compliance events. |
| ✨ **Google Gemini** *(Optional)* | Optional multimodal vision extraction through the Fly.io Gateway when connected; otherwise runs our fast local `pdf-lib` metadata & receipt parser with zero latency. |

---

## 🛠️ Modular Agent Skills (`src/agent/skills.mjs`)

- `receipt-intake` — Real PDF/image upload inspection (`pdf-lib`), line extraction & Cover-Indexed packet merging
- `box-vault` — Box dropzone ingestion, policy sync & automated post-approval archival
- `voice-concierge` — Deepgram Nova-3 voice-to-draft enrichment & Aura-2 spoken approval briefs
- `forensic-shield` — 6-signal pre-payment fraud scoring (real PDF producer check, prompt injection guard, VAT math tamper, split-threshold smurfing, exact & Pinecone semantic duplicates)
- `policy-advisor` — Pinecone Policy RAG with Box citations & merchant GL/split suggestions
- `governance-payout` — WorkOS Separation of Duties, Sprite Whole-Disk Checkpoints, BACS / SEPA XML / ERP CSV & Zero-Seat External Guest Portal

---

## ⚡ Quickstart & Deploy on Fly.io Sprites

```bash
# Local development (Node 22.5+, built-in node:sqlite, only 1 dep: pdf-lib)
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

Open **Sprite & Connectors** inside the app to click **Connect in Fly.io ↗** for **Box**, **Deepgram**, **Pinecone**, or **Gemini** — each connected service automatically upgrades from `SANDBOX` to **`LIVE GATEWAY`** with zero keys on the Sprite.
