# claimIT Sprite — YouTube Demo Script & Shot-by-Shot Storyboard

**Target Voice:** Natural, warm, authoritative British narration (**ElevenLabs** — recommended voice: **George** *Warm Captivating British Storyteller* or **Daniel** *Steady British Broadcaster*, model `eleven_v3` / `eleven_multilingual_v2`, moderate pace ~145 WPM with clean natural pauses between scenes).  
**Total Runtime:** ~2 minutes 15 seconds (tight, executive, zero filler — ideal for YouTube, X, LinkedIn, and Hack-mas judges).  
**Capture Settings:** `1920×1080` at `60fps`, browser zoom `100%`, bookmarks bar hidden.

---

## Scene 1 — Hook & The Landing Page (`0:00 – 0:20`)

**Screen Action:**
- Open **https://claimit-hackmas-cavrj.sprites.app/** (clean Warm Alabaster & British Forest Pine landing page).
- Pause 2 seconds on the hero headline *"Expense claims without Adobe Acrobat, spreadsheets, or surprise rejections."*
- Smoothly scroll past the preview card and 4 capability cards, then click **Open claimIT Enterprise →**.

**Narration (British Voice — measured, relatable opening):**
> If you have ever submitted a multi-receipt business or university expense claim, you know the routine. You leave the expense portal, open Adobe Acrobat to merge and reorder five separate PDFs, pull out a calculator to add up hotel nights and train tickets, and wait days — only to be rejected over a policy rule you never knew existed.
>
> Meet **claimIT Sprite** — a persistent, agentic enterprise expense, supplier invoice, and reimbursement platform running on a **Fly.io Sprite**, with zero API keys stored on disk.

---

## Scene 2 — Zero-Secret Connectors & Live Sprite Proof (`0:20 – 0:42`)

**Screen Action:**
- Land inside `/app` (signed in as **Job Oyebisi · `job.oyebisi@gmail.com`**).
- Click **Sprite & Connectors** in the left sidebar.
- Highlight the **`5/6 Live`** green badges (**Box, Deepgram, Resend, Pinecone, Google Gemini**).
- Click **Test Probe** on **Box** and **Deepgram** — point to the toast showing `HTTP 200 · LIVE_GATEWAY · 0 secrets on Sprite`.

**Narration (Confident, crisp pace):**
> Everything runs persistently on a hardware-isolated Fly.io Sprite using Node 22 SQLite and local NVMe storage.
>
> Instead of storing sensitive credentials on the server, every integration — Box, Deepgram, Pinecone, Resend, and Google Gemini — routes through Fly.io's Zero-Secret Connector Gateway. Let's run live probes on Box and Deepgram right now: real HTTP 200 responses, and zero API keys anywhere on compute.

---

## Scene 3 — Real Enterprise RBAC & Self-Onboarding (`0:42 – 1:05`)

**Screen Action:**
- Click **Team & RBAC**.
- Show the **Single** and **Bulk CSV** team onboarding switcher.
- Invite a teammate (e.g., *Priya Nair*, role: **Employee**, and *David Osei*, role: **Finance Controller**) → show the Resend invite email created in **Email Outbox**.
- Click **Open Portal ↗** on Priya's onboarding invite (`/onboard/:token`), fill in her Address and UK BACS bank details, click **Complete Setup**, and click **Open My Workspace →**.

**Narration (Smooth, clear):**
> Setting up a real organisation takes seconds. From Team and RBAC, an admin can onboard an entire team individually or by bulk CSV, assigning least-privilege roles for employees, approvers, finance controllers, and auditors.
>
> Each teammate receives a Resend onboarding link where they verify their six-digit code, save their address, and register their UK BACS, SEPA IBAN, or US ACH bank details — ready for automatic disbursement.

---

## Scene 4 — The 4-Step Agentic Claim Studio & Built-In PDF.js Viewer (`1:05 – 1:45`)

**Screen Action:**
- Click **`+ File New Claim`** to open the **4-Step Agentic Claim Studio**.
- **Step 1:** Click **Test with Sample PDFs** (or drag-drop 5 real PDFs: *Hotel Receipt, Chatham–London Trainline, London–Edinburgh Trainline, 25 Dec Dinner, 26 Dec Dinner*). **Drag one receipt card above another** so the audience watches the page order update instantly.
- **Step 2:** Click **Review Items & PDF →**. Show the 5 auto-extracted items and auto-calculated total (`GBP 514.50`) on the left, and the **self-hosted PDF.js Canvas Viewer** on the right. Click a line's page chip (`p.5`) to jump the canvas straight to that Trainline ticket, zoom in, and click **OCR Text** briefly.
- **Step 3:** Click **Check Against Policy →**. Pause on the amber warning catching the **£159.89 London–Edinburgh train ticket** exceeding the £150 ground-transport cap! Click **Explain Aloud** (let Deepgram Aura-2 speak a line of the policy), then click **Add Justification**, enter a brief note, and watch the status turn **Policy Compliant — Green**.
- **Step 4:** Click **Confirm Bank & Attest →**, show auto-filled Address, Bank Account & Approver, and click **Attest & Submit Claim**.

**Narration (Engaging, well-paced — pause 1 second at each visual beat):**
> Now watch how effortless claiming becomes. In the four-step Agentic Claim Studio, I drop five trip receipts and drag them into the exact order I want — no Adobe Acrobat required.
>
> The Sprite agent inspects real PDF metadata for tampering, extracts every merchant and amount automatically, and merges a Cover-Indexed Evidence Packet rendered right inside our self-hosted PDF.js viewer. Clicking any line jumps straight to its receipt page, with zoom, rotation, and an OCR text view built in.
>
> Before I submit, the agent checks every line against our Box-synced policy. It immediately flags that my £159.89 London-to-Edinburgh train ticket exceeds the £150 rail cap. I can listen to the exact rule aloud via Deepgram, add a quick justification, watch the check turn green, confirm my saved bank account, and submit with zero risk of a surprise rejection.

---

## Scene 5 — Independent Approval, Box Archival, Sprite Checkpoint & Disbursement (`1:45 – 2:10`)

**Screen Action:**
- Switch active user in the top bar to **Job Oyebisi (Approver)** → open **Approvals**.
- Show the inline PDF.js viewer right inside the approval card, click **Play 20s Voice Brief**, then click **Approve & Archive to Box**.
- Point to the green **Archived in Box** confirmation banner.
- Switch to **David Osei (Finance Controller)** → open **Disbursement** → click **Verify** on Priya's bank rail → click **Seal GBP Batch** (highlight the automatic **Fly.io Sprite Whole-Disk Checkpoint ID**!) → hover over **UK BACS / SEPA XML / ERP CSV** → click **Mark Disbursed**.
- Briefly click **External Guests** to show zero-seat `/guest/:token` visitor invitations, then open the **Gateway** drawer in the top right showing real `LIVE_GATEWAY` traces with `0 secrets on Sprite`.

**Narration (Authoritative, satisfying close):**
> WorkOS Separation of Duties routes the claim to an independent approver, who reviews the inline PDF viewer, listens to a twenty-second Deepgram executive brief, and clicks Approve — automatically uploading the merged PDF straight into Box.
>
> Next, our Finance Controller verifies the employee's bank account, seals the payout batch — triggering an automatic Fly.io Sprite whole-disk checkpoint for auditability — exports UK BACS or SEPA ISO 20022 XML, and marks the batch disbursed, emailing remittance advice via Resend.
>
> Need to reimburse an external speaker or contractor? Invite them via our zero-seat OTP portal with the same built-in PDF merging.
>
> **claimIT Sprite** — clean, auditable, agentic enterprise expenses, built on Fly.io Sprites with zero secrets on compute. Try it live today.
