# claimIT Sprite — End-to-End Real Demo Script & Open-Source Voice Guide

**Live Landing Page:** https://claimit-hackmas-cavrj.sprites.app/  
**Live Admin Workspace (`job.oyebisi@gmail.com`):** https://claimit-hackmas-cavrj.sprites.app/app  
**Live Connectors Setup:** https://claimit-hackmas-cavrj.sprites.app/app#connectors  

---

## Part 1 — Best Open-Source Tools for Voice Narration & Demo Recording

If you want a studio-grade voiceover for your video demo (or self-hosted open-source voice synthesis alongside Deepgram Aura-2 inside the app), these are the top open-source options:

| Tool | License | Best For | Quick Command |
| --- | --- | --- | --- |
| **Kokoro-82M (`kokoro-onnx`)** *(Top Pick)* | Apache-2.0 | Natural, broadcast-quality British & American voices (`bf_emma`, `bm_george`, `af_bella`), runs fast on CPU with zero GPU required. | `pip install kokoro-onnx soundfile` |
| **Chatterbox TTS (Resemble AI)** | MIT | Expressive, warm founder-style narration with emotion control & optional 5-second voice cloning. | `pip install chatterbox-tts` |
| **Piper TTS (Rhasspy)** | MIT | Ultra-lightweight, deterministic local ONNX voice synthesis (great for running directly inside a Linux Sprite too!). | `pip install piper-tts` |
| **faster-whisper** | MIT | Fast local speech-to-text subtitles (`.srt`) generated from your recording for X / LinkedIn captions. | `pip install faster-whisper` |
| **OBS Studio** | GPL-2.0 | Clean 1080p60 screen capture of the browser window (capture `1920×1080`, 100% browser zoom). | https://obsproject.com |

> **Tip (Zero-Install Option):** Inside claimIT itself, **Deepgram Aura-2** (`POST /v1/speak?model=aura-2-thalia-en`) is already wired through Fly.io's Zero-Secret Connector for live in-app **Spoken Policy Guidance** and **20-Second Executive Approval Briefs**!

---

## Part 2 — 1-Click Live Connectors Setup (Do This 2 Minutes Before Recording)

Open **https://claimit-hackmas-cavrj.sprites.app/app#connectors** (signed in as `Job Oyebisi <job.oyebisi@gmail.com>`) and connect any of these through Fly.io's Zero-Secret Gateway:

1. **Box (OAuth — 15 seconds):** https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=box&sprite=claimit-hackmas
2. **Deepgram (Voice STT/TTS):** https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=deepgram&sprite=claimit-hackmas
3. **Resend (Transactional Emails):** https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=resend&sprite=claimit-hackmas
4. **Pinecone (Policy RAG & Fraud Graph):** https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=pinecone&sprite=claimit-hackmas
5. **Google Gemini (Optional Vision OCR):** https://fly.io/dashboard/job-oyebisi/sprites/connectors/new?type=gemini&sprite=claimit-hackmas

Then click **Refresh Live Status** and **Test Probe** inside **Sprite & Connectors** — each connected integration flips live to **`Live Gateway`** with **0 API keys on the Sprite**.

---

## Part 3 — 2-Minute End-to-End Real Demo Script (Scene-by-Scene)

### Scene 1 — The Problem & Landing Page (`0:00 – 0:20`)
- **On screen:** Start on **https://claimit-hackmas-cavrj.sprites.app/**. Slowly scroll past the Hero preview card and click **Open Workspace →**.
- **Narration:**
  > "Anyone who has ever filed a business or university expense claim knows the pain: you leave the expense portal, open Adobe Acrobat to merge and reorder five separate receipt PDFs, pull out a calculator to manually sum hotel nights and train tickets, and wait days only to get rejected for a policy rule you never knew existed.
  > Meet **claimIT** — an agentic enterprise expense, invoice, and reimbursement platform running persistently on a **Fly.io Sprite** with **zero API keys on disk**."

### Scene 2 — Real Enterprise Admin Setup, Connectors & Team RBAC Onboarding (`0:20 – 0:45`)
- **On screen:** Inside `/app` (signed in as **Job Oyebisi · `job.oyebisi@gmail.com`**):
  1. Click **Sprite & Connectors** → show **Box, Deepgram, Pinecone, Resend, WorkOS** connected via Fly.io's Zero-Secret Gateway (click **Test Probe** on Box → show `0 secrets on Sprite`).
  2. Click **Team & RBAC** → switch to **Bulk CSV** or **Single Invite** → invite 2 real teammates (e.g., an **Employee** and a **Finance Controller**) → show the Resend onboarding invite email in **Email Outbox** → open the employee's **`/onboard/:token`** link in a new tab, enter their **Address** & **UK BACS Bank Account**, and click **Complete Setup & Open My Workspace**.
- **Narration:**
  > "As Organization Admin, I connect Box, Deepgram, Pinecone, and Resend through Fly.io's Sprites Connector Gateway — credentials stay off the Sprite permanently.
  > From Team & RBAC, I can onboard my entire organization individually or via bulk CSV. Each employee receives a Resend invite link where they verify their OTP and configure their own reimbursement address and payout bank details in thirty seconds."

### Scene 3 — The 4-Step Agentic Claim Studio & Built-In PDF.js Viewer (`0:45 – 1:25`)
- **On screen:** Click **`+ File New Claim`** (as the newly onboarded employee):
  1. **Step 1 (Upload & Order):** Upload real receipt PDFs (or click **Test with Sample PDFs** to load the 5-receipt Edinburgh trip: Hotel, Chatham→London Trainline, London→Edinburgh Trainline, 25 Dec & 26 Dec Dinners). **Drag one receipt card above another** to show instant re-merging without Adobe Acrobat.
  2. **Step 2 (Extracted Items & Built-In PDF.js Viewer):** Click **Review Items & PDF →**. Show all 5 extracted line items and the auto-calculated total (`GBP 514.50`) on the left, and the **self-hosted PDF.js Canvas Viewer** on the right. Click a line's page chip (`p.5`) to jump straight to that receipt, zoom in, and toggle **OCR Text**.
  3. **Step 3 (Pre-Submit Policy Check + Deepgram Voice):** Click **Check Against Policy →**. Point out the amber alert catching the **£159.89 London–Edinburgh train ticket** exceeding the £150 ground-transport cap *before* submission! Click **Explain Aloud** (Deepgram Aura-2 speaks the rule), then click **Add Justification** → watch it turn **100% Green**.
  4. **Step 4 (Bank, Attest & Submit):** Confirm saved Address & Bank Account, tick Attestation, and click **Attest & Submit Claim**.
- **Narration:**
  > "Now watch how fast filing a multi-receipt trip becomes. I drop five receipt PDFs directly into the Agentic Claim Studio and drag them into the exact order I want — no Adobe Acrobat required.
  > The Sprite agent inspects real PDF metadata for fraud, extracts every merchant and amount automatically, and merges a Cover-Indexed Evidence Packet right inside our built-in PDF.js viewer. Clicking any line jumps straight to that receipt page.
  > Before I submit, the agent checks every item against our Box-synced policy. It immediately flags that my £159.89 London-to-Edinburgh train ticket exceeds the £150 cap. I can hear the policy rule explained aloud via Deepgram, add a one-line justification, turn the check green, confirm my saved bank rail, and submit."

### Scene 4 — Independent Approval, Box Archival & Finance Disbursement (`1:25 – 1:50`)
- **On screen:**
  1. Switch user in top-right dropdown to **Approver (`Job Oyebisi`)** → open **Approvals** → show the inline PDF.js viewer right inside the approval card → click **Play 20s Voice Brief** (Deepgram Aura-2) → click **Approve & Archive to Box**.
  2. Switch user to **Finance Controller** → open **Disbursement** → click **Verify** on the newly onboarded employee's bank account → click **Seal GBP Batch** (point out the automatic **Fly.io Sprite Whole-Disk Checkpoint**!) → show **UK BACS / SEPA XML / ERP CSV** export buttons → click **Mark Disbursed**.
- **Narration:**
  > "WorkOS Separation of Duties routes the claim to an independent approver, who reviews the inline PDF viewer, plays a 20-second Deepgram executive brief, and clicks Approve — automatically filing the merged PDF into Box.
  > Finally, our Finance Controller verifies the employee's bank details, seals the payout batch — triggering an automatic Fly.io Sprite whole-disk checkpoint for auditability — exports UK BACS or SEPA ISO 20022 XML, and marks the batch disbursed, emailing remittance advice via Resend."

### Scene 5 — Zero-Seat External Visitors & Zero-Secret Proof (`1:50 – 2:05`)
- **On screen:** Briefly show **External Guests** (invite a visiting speaker → open `/guest/:token`), then open the **Gateway** trace drawer in the top-right showing live calls with **`0 API keys stored on Sprite compute`**.
- **Narration:**
  > "Need to reimburse an external keynote speaker or contractor? Invite them via a zero-seat OTP portal with the exact same built-in receipt ordering and PDF merging.
  > Persistent SQLite, self-hosted PDF.js, enterprise RBAC, and zero secrets on disk — built from scratch on Fly.io Sprites."
