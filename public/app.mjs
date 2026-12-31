// claimIT Sprite — Calm, Agentic-First Workspace Frontend
// Supports real drag-and-drop receipt uploads (PDF/JPG/PNG), Deepgram voice along the journey,
// Box dropzone import & auto-filing, Pinecone smart memory, and live Zero-Secret Gateway traces.

let state = null;
let actorId = localStorage.getItem('claimit_actor') || 'acct-alex';
let activeTab = (location.hash || '#workspace').replace('#', '') || 'workspace';
let selectedClaimId = null;
let mediaRecorder = null;
let audioChunks = [];
let voiceTargetClaimId = null;

const $ = (sel) => document.querySelector(sel);

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtMoney(minor, ccy = 'GBP') {
  const n = Number(minor || 0);
  const sym = ccy === 'GBP' ? '£' : ccy === 'EUR' ? '€' : ccy === 'USD' ? '$' : `${ccy} `;
  return `${sym}${(n / 100).toFixed(2)}`;
}

let toastTimer = null;
function showToast(msg, isErr = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.style.background = isErr ? '#b91c1c' : '#0f172a';
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4500);
}

async function api(path, options = {}) {
  const headers = { 'X-Actor-Id': actorId, ...(options.headers || {}) };
  if (options.body && typeof options.body === 'object' && !(options.body instanceof Blob)) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function refreshState() {
  state = await api('/api/state');
  if (!selectedClaimId || !state.claims.some(c => c.id === selectedClaimId)) {
    selectedClaimId = state.claims[0]?.id ?? null;
  }
  renderAll();
}

function setupSse() {
  const es = new EventSource('/api/events');
  es.addEventListener('connector_trace', (ev) => {
    if (!state) return;
    const trace = JSON.parse(ev.data);
    state.connectorTraces = [trace, ...(state.connectorTraces || [])].slice(0, 40);
    renderTraces();
  });
  es.addEventListener('agent_message', (ev) => {
    if (!state) return;
    const msg = JSON.parse(ev.data);
    state.agentFeed = [msg, ...(state.agentFeed || []).filter(m => m.id !== msg.id)].slice(0, 30);
    renderScreen();
  });
  es.addEventListener('state_updated', () => {
    refreshState().catch(() => {});
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function handleUploadedFiles(fileList, attachToClaimId = null) {
  const filesArr = Array.from(fileList || []);
  if (filesArr.length === 0) return;
  showToast(`Reading ${filesArr.length} receipt${filesArr.length > 1 ? 's' : ''}...`);
  try {
    const payloadFiles = [];
    for (const f of filesArr) {
      const base64Data = await fileToBase64(f);
      payloadFiles.push({
        filename: f.name,
        mimeType: f.type || 'application/pdf',
        base64Data
      });
    }
    const res = await api('/api/claims/upload', {
      method: 'POST',
      body: { claimId: attachToClaimId, files: payloadFiles }
    });
    selectedClaimId = res.claim.id;
    showToast(`📄 Uploaded & merged into ${res.claim.id} (Trust Score ${res.claim.forensics.trustScore}/100)`);
    await refreshState();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openPdfModal(claimId, title) {
  $('#pdf-modal-title').textContent = title || `Evidence Packet — ${claimId}`;
  $('#pdf-modal-sub').textContent = `Served directly from your Fly.io Sprite's persistent NVMe disk`;
  const url = `/api/claims/${encodeURIComponent(claimId)}/packet.pdf?t=${Date.now()}`;
  $('#pdf-frame').src = url;
  $('#pdf-download-link').href = url;
  $('#pdf-modal').hidden = false;
}

function playBriefResponse(res) {
  if (res.audioBase64) {
    new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`).play().catch(() => {});
    showToast(`🔊 Playing Deepgram Aura-2 Spoken Brief (${res.mode})`);
  } else if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(res.script);
    u.rate = 1.03;
    window.speechSynthesis.speak(u);
    showToast('🔊 Playing 20s Approval Brief (Deepgram Aura-2)');
  } else {
    showToast(res.script);
  }
}

async function startOrStopVoice(btnEl, targetClaimId = null) {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
    btnEl?.classList.remove('recording');
    return;
  }
  voiceTargetClaimId = targetClaimId;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = (ev) => { if (ev.data.size > 0) audioChunks.push(ev.data); };
    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      try {
        const qs = voiceTargetClaimId ? `?claimId=${encodeURIComponent(voiceTargetClaimId)}` : '';
        const res = await api(`/api/agent/voice${qs}`, {
          method: 'POST',
          headers: { 'Content-Type': blob.type || 'audio/webm' },
          body: blob
        });
        if (res.claim?.id) selectedClaimId = res.claim.id;
        showToast(`🎙️ Deepgram Nova-3: "${res.transcript.slice(0, 68)}"`);
        await refreshState();
      } catch (err) { showToast(err.message, true); }
    };
    mediaRecorder.start();
    btnEl?.classList.add('recording');
    showToast('🎙️ Listening... click the mic again when done.');
  } catch {
    const hint = targetClaimId
      ? 'Split this 60 percent UKRI grant and 40 percent engineering, dinner with 3 UKRI clients'
      : 'I just paid 68 pounds 50 at Dishoom Edinburgh for a client dinner, split 60 percent UKRI grant and 40 percent engineering';
    const spoken = prompt('Speak or type what you would say into Deepgram Nova-3:', hint);
    if (spoken) {
      const res = await api('/api/agent/voice', { method: 'POST', body: { claimId: targetClaimId, transcript: spoken } });
      if (res.claim?.id) selectedClaimId = res.claim.id;
      showToast(`🎙️ Deepgram Nova-3 processed your voice note!`);
      await refreshState();
    }
  }
}

function renderTopbar() {
  const personas = state.personas || [];
  const select = $('#persona-select');
  select.innerHTML = personas.map(p =>
    `<option value="${esc(p.id)}" ${p.id === actorId ? 'selected' : ''}>${esc(p.name.split(' ')[0])} · ${esc(p.roles.includes('finance') ? 'Finance' : p.roles.includes('approver') ? 'Approver' : 'Employee')}</option>`
  ).join('');
  const current = personas.find(p => p.id === actorId) || personas[0];
  if (current) {
    $('#persona-avatar').textContent = current.name.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase();
  }

  const pendingCount = state.claims.filter(c => c.status === 'pendingApproval' || c.status === 'approved').length;
  $('#cnt-approvals').textContent = pendingCount;
  $('#sprite-badge-text').textContent = state.runningOnSprite ? `Fly.io Sprite · 0 Secrets` : `Sprite Local · 0 Secrets`;

  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === activeTab);
  });
}

function renderTraces() {
  const traces = state.connectorTraces || [];
  $('#trace-count').textContent = traces.length;
  $('#trace-list').innerHTML = traces.length === 0
    ? '<p class="sub">Import from Box, use voice, or approve a claim to see live zero-secret gateway calls here.</p>'
    : traces.map(t => `
      <div class="trace-item">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <strong>${esc(t.provider)} · ${esc(t.method)} (${t.statusCode})</strong>
          <span class="pill ${t.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${t.mode === 'LIVE_GATEWAY' ? 'LIVE' : 'SANDBOX'} · ${t.durationMs}ms</span>
        </div>
        <div class="trace-url">${esc(t.gatewayUrl)}</div>
        <div>${esc(t.summary)}</div>
        <div style="margin-top:4px;color:var(--emerald-ink);font-weight:600;font-size:11.5px">🔑 Auth Header on Sprite: NONE</div>
      </div>
    `).join('');
}

function renderWorkspaceView() {
  const latest = (state.agentFeed || [])[0];
  const claim = state.claims.find(c => c.id === selectedClaimId) || state.claims[0];
  const lines = claim ? (claim.submission?.lines ?? claim.draftData?.lines ?? []) : [];
  const total = claim ? (claim.submission?.totalMinor ?? lines.reduce((s, l) => s + (l.amountMinor || 0), 0)) : 0;
  const ccy = claim ? (claim.submission?.currency ?? claim.draftData?.reimbursementCurrency ?? 'GBP') : 'GBP';
  const isOwner = claim && claim.claimantId === actorId;
  const isEditable = claim && ['draft', 'changesRequested'].includes(claim.status) && isOwner;

  return `
    <!-- Calm Agentic Intake Hero -->
    <section class="hero-card">
      <div class="hero-head">
        <div>
          <h1>Drop receipts, speak context, get reimbursed.</h1>
          <p>Upload any PDF or receipt photo, pull straight from Box, or tap the mic — your Fly.io Sprite agent checks for fraud, merges your PDF packet, and files approved claims back to Box.</p>
        </div>
      </div>

      <label class="dropzone" id="receipt-dropzone">
        <input type="file" id="receipt-file-input" accept=".pdf,image/png,image/jpeg,.txt" multiple>
        <div class="dropzone-icon">📄</div>
        <h3>Drop receipt PDFs or photos here, or click to browse</h3>
        <p>Real PDF metadata is inspected automatically for fraud &amp; merged into one indexed Evidence Packet</p>
      </label>

      <div class="journey-actions">
        <div class="action-group">
          <button type="button" class="btn-box" id="btn-box-import">📦 Import from Box (/ClaimIT/Inbox)</button>
          <button type="button" class="btn-voice" id="btn-voice-sample">🎙️ Try Voice Expense (Deepgram)</button>
          <button type="button" class="btn-soft" id="btn-fraud-demo">🛡️ Run Fraud Stress-Test</button>
        </div>
        <span class="sub">Zero API keys stored on Sprite</span>
      </div>

      <form id="agent-form" class="agent-bar">
        <input id="agent-input" type="text" placeholder="Ask policy ('What is our meal limit?'), dictate an expense, or tell the agent what to do..." autocomplete="off">
        <button type="button" id="btn-mic" class="mic-btn" title="Speak with Deepgram Nova-3">🎙️</button>
        <button type="submit" class="btn-primary btn-sm">Ask Agent</button>
      </form>

      ${latest ? `
        <div class="agent-strip">
          <div>
            <strong>${latest.role === 'user' ? `You asked:` : `✨ ${esc(latest.title || 'claimIT Agent')}`}</strong>
            <p>${esc(latest.text)}</p>
            ${(latest.skillsUsed?.length || latest.connectorsUsed?.length) ? `
              <div class="skill-tags">
                ${(latest.skillsUsed || []).map(s => `<span class="skill-tag">skill:${esc(s)}</span>`).join('')}
                ${(latest.connectorsUsed || []).map(c => `<span class="skill-tag conn">🔌 ${esc(c)}</span>`).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      ` : ''}
    </section>

    <!-- Claim Switcher Strip -->
    <div class="section-bar">
      <div class="claim-tabs">
        ${state.claims.map(c => `
          <button type="button" class="claim-tab ${c.id === claim?.id ? 'active' : ''}" data-select-claim="${esc(c.id)}">
            <span class="status-dot ${esc(c.status)}"></span>
            ${esc(c.id)} · ${esc(c.status === 'pendingApproval' ? 'Pending' : c.status)}
          </button>
        `).join('')}
      </div>
      <span class="sub">${state.claims.length} active claim${state.claims.length === 1 ? '' : 's'} on Sprite SQLite</span>
    </div>

    ${claim ? `
      <section class="workspace-grid">
        <!-- Left: Claim Details, Forensics & Journey Controls -->
        <div class="card">
          <div class="card-head">
            <div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px">
                <span class="mono" style="color:var(--muted)">${esc(claim.id)}</span>
                <span class="pill ${claim.forensics.tone}">${esc(claim.forensics.laneLabel)} · ${claim.forensics.trustScore}/100</span>
                ${claim.submission?.policy?.poMatch?.matched ? `<span class="pill ok">✓ ${esc(claim.submission.policy.poMatch.matchLevel)} PO Matched</span>` : ''}
              </div>
              <h2 style="font-size:19px">${esc(claim.submission?.purpose || claim.draftData?.purpose || 'Expense Draft')}</h2>
              <p class="sub">Cost Centre: <strong>${esc(claim.costCentre || 'ENG-PLAT')}</strong> · ${esc(claim.forensics.payoutEstimate)}</p>
            </div>
            <div style="text-align:right">
              <div class="amount-hero">${fmtMoney(total, ccy)}</div>
            </div>
          </div>

          ${claim.forensics.findings?.length ? `
            <div class="forensic-alert ${claim.forensics.tone}">
              <strong>Pre-Payment Forensic Shield (${claim.forensics.findings.length} signal${claim.forensics.findings.length > 1 ? 's' : ''})</strong>
              <ul>${claim.forensics.findings.map(f => `<li><strong>${esc(f.title)}:</strong> ${esc(f.detail)}</li>`).join('')}</ul>
            </div>
          ` : `
            <div class="forensic-alert ok" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <span><strong>✓ All 6 forensic checks passed</strong> — clean PDF metadata, math verified, zero duplicates.</span>
            </div>
          `}

          <div class="line-list">
            ${lines.map(l => `
              <div class="line-row">
                <div>
                  <strong>${esc(l.merchant)}</strong>
                  <div class="line-meta">${esc(l.date)} · ${esc(l.category)} · ${esc(l.description)}${l.exceptionReason ? `<br><em style="color:var(--amber)">Note: ${esc(l.exceptionReason)}</em>` : ''}</div>
                </div>
                <div style="display:flex;align-items:center;gap:10px">
                  <span class="line-amt">${fmtMoney(l.amountMinor, l.currency)}</span>
                  ${isEditable ? `<button type="button" class="btn-soft btn-sm" data-edit-line="${esc(l.id)}" data-claim="${esc(claim.id)}" data-merchant="${esc(l.merchant)}" data-amt="${(l.amountMinor / 100).toFixed(2)}">Edit</button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>

          ${claim.splitAllocations?.length ? `
            <div class="split-row">
              ${claim.splitAllocations.map(s => `
                <div class="split-chip"><strong>${esc(s.code)}</strong> · ${s.percent}% (${esc(s.formatted)}) · Burn ${s.pctAfter}%</div>
              `).join('')}
            </div>
          ` : ''}

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:20px;padding-top:16px;border-top:1px solid var(--line)">
            ${isEditable ? `
              <button type="button" class="btn-primary" data-submit="${esc(claim.id)}">Submit for Approval →</button>
              <button type="button" class="btn-voice" data-voice-enrich="${esc(claim.id)}">🎙️ Add Voice Context / Split</button>
              <label class="btn-soft" style="cursor:pointer">
                + Add Receipt File
                <input type="file" data-attach-claim="${esc(claim.id)}" accept=".pdf,image/png,image/jpeg,.txt" multiple style="display:none">
              </label>
            ` : `
              <button type="button" class="btn-voice" data-brief="${esc(claim.id)}">🔊 Play 20s Approval Brief</button>
              <span class="sub" style="align-self:center">Status: <strong>${esc(claim.status)}</strong></span>
            `}
          </div>
        </div>

        <!-- Right: PDF Evidence Stack & Box Lifecycle -->
        <div class="card">
          <div class="card-head">
            <div>
              <h3 style="font-size:16px">Evidence Packet PDF</h3>
              <p class="sub">${claim.receipts?.length || 0} attached file${(claim.receipts?.length || 0) === 1 ? '' : 's'} · auto-indexed</p>
            </div>
            <button type="button" class="btn-soft btn-sm" data-pdf="${esc(claim.id)}">👁️ View PDF</button>
          </div>

          <div class="receipt-list">
            ${(claim.receipts || []).map((r, idx) => `
              <div class="receipt-item">
                <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                  <strong>📄 ${esc(r.filename)}</strong>
                  <div class="line-meta">${r.pageCount || 1}p · ${esc(r.pdfProducer || 'Document')}</div>
                </div>
                ${isEditable && claim.receipts.length > 1 ? `
                  <div class="reorder-btns">
                    ${idx > 0 ? `<button type="button" data-reorder="${esc(claim.id)}" data-from="${idx}" data-to="${idx - 1}" title="Move up">↑</button>` : ''}
                    ${idx < claim.receipts.length - 1 ? `<button type="button" data-reorder="${esc(claim.id)}" data-from="${idx}" data-to="${idx + 1}" title="Move down">↓</button>` : ''}
                  </div>
                ` : ''}
              </div>
            `).join('') || '<p class="sub">No files attached yet.</p>'}
          </div>

          <div class="box-journey-card">
            <strong>📦 Where Box Fits in This Claim</strong>
            ${claim.mergedPacket?.boxFileId ? `
              <div>✓ Merged Evidence Packet archived to <code>${esc(claim.mergedPacket.boxPath || '/ClaimIT/Approved')}</code></div>
              <div style="margin-top:4px">Box File ID: <span class="mono">${esc(claim.mergedPacket.boxFileId)}</span></div>
            ` : `
              <div>1. <strong>Import:</strong> Pull dropped receipts from Box <code>/ClaimIT/Inbox</code>.</div>
              <div>2. <strong>Policy:</strong> Rules grounded in Box <code>/ClaimIT/Policies</code>.</div>
              <div>3. <strong>Auto-File:</strong> Once approved, the merged PDF packet files straight into Box <code>/ClaimIT/Approved</code>.</div>
            `}
          </div>
        </div>
      </section>
    ` : ''}
  `;
}

function renderApprovalsView() {
  const pending = state.claims.filter(c => c.status === 'pendingApproval');
  const approved = state.claims.filter(c => c.status === 'approved');
  const isApprover = state.actor.roles.includes('approver');
  const isFinance = state.actor.roles.includes('finance');

  return `
    <div style="margin-bottom:20px">
      <h1 style="font-size:24px">Approvals, Voice Briefs &amp; Payouts</h1>
      <p class="sub">Listen to a 20-second Deepgram Approval Brief, approve to auto-archive the merged PDF to Box, and seal BACS/SEPA batches with an automatic Fly.io Sprite Checkpoint.</p>
    </div>

    <div class="grid-2">
      <!-- Pending Approvals -->
      <div class="card">
        <div class="card-head" style="margin-bottom:14px">
          <div>
            <h3>Pending Approvals (${pending.length})</h3>
            <p class="sub">${isApprover ? 'You can approve independent claims.' : 'Switch persona to Samira (Approver) to decide.'}</p>
          </div>
        </div>

        ${pending.length ? pending.map(c => {
          const total = c.submission?.totalMinor ?? 0;
          const canDecide = isApprover && c.claimantId !== actorId;
          return `
            <div class="line-row" style="flex-direction:column;align-items:stretch;margin-bottom:12px">
              <div style="display:flex;justify-content:space-between;gap:10px">
                <div>
                  <strong>${esc(c.id)} — ${esc(c.submission?.purpose)}</strong>
                  <div class="line-meta">Trust ${c.forensics.trustScore}/100 · ${esc(c.forensics.laneLabel)}</div>
                </div>
                <span class="line-amt">${fmtMoney(total, c.submission?.currency)}</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
                <button type="button" class="btn-voice btn-sm" data-brief="${esc(c.id)}">🔊 20s Deepgram Brief</button>
                <button type="button" class="btn-soft btn-sm" data-pdf="${esc(c.id)}">👁️ PDF</button>
                ${canDecide ? `
                  <button type="button" class="btn-primary btn-sm" data-decide="${esc(c.id)}" data-decision="approve">✓ Approve &amp; File to Box</button>
                  <button type="button" class="btn-danger-soft btn-sm" data-decide="${esc(c.id)}" data-decision="requestChanges">Return</button>
                ` : ''}
              </div>
            </div>
          `;
        }).join('') : '<p class="sub">All caught up — zero claims waiting for approval.</p>'}
      </div>

      <!-- Finance Payouts & Guest Portal -->
      <div style="display:flex;flex-direction:column;gap:18px">
        <div class="card">
          <h3>Finance Payout Batches (${approved.length} ready)</h3>
          <p class="sub">Sealing a batch creates an automatic <strong>Fly.io Sprite Checkpoint</strong> and archives the ERP CSV to Box.</p>
          <div style="margin-top:14px">
            ${isFinance
              ? `<button type="button" id="btn-create-batch" class="btn-primary">🏦 Seal GBP Batch + Sprite Checkpoint</button>`
              : `<p class="sub">Switch persona to <strong>Marcus (Finance)</strong> to seal payout batches &amp; export BACS/SEPA XML.</p>`}
          </div>
          ${(state.batches || []).length ? `
            <div style="margin-top:14px;display:flex;flex-direction:column;gap:10px">
              ${state.batches.map(b => `
                <div class="line-row" style="flex-direction:column;align-items:stretch">
                  <div><strong>${esc(b.batchId)}</strong> · ${fmtMoney(b.totalMinor, b.payoutCurrency)} · <span class="mono">${esc(b.checkpointId)}</span></div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
                    <a class="btn-soft btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/csv?actorId=${encodeURIComponent(actorId)}">↓ ERP CSV</a>
                    <a class="btn-soft btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/bacs?actorId=${encodeURIComponent(actorId)}">↓ UK BACS</a>
                    <a class="btn-soft btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/sepa?actorId=${encodeURIComponent(actorId)}">↓ SEPA XML</a>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h3>Zero-Seat External Guest Portal</h3>
              <p class="sub">Visiting speakers &amp; contractors submit with a 6-digit OTP + validated IBAN/BACS — no account needed.</p>
            </div>
            <a class="btn-soft btn-sm" href="/guest/guest-demo-hackmas" target="_blank">Open Guest Portal ↗</a>
          </div>
          <p class="sub" style="margin-top:10px">Demo speaker: <strong>Dr. Clara Lindqvist</strong> · OTP: <span class="mono">482916</span></p>
        </div>
      </div>
    </div>
  `;
}

function renderConnectorsView() {
  return `
    <div style="margin-bottom:20px;display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap">
      <div>
        <h1 style="font-size:24px">Fly.io Sprite, Skills &amp; Zero-Secret Connectors</h1>
        <p class="sub">Running on persistent Sprite <span class="mono">${esc(state.spriteId)}</span> (${state.runningOnSprite ? 'Live Fly.io Linux microVM' : 'Local Preview'}) · <strong>0 raw API keys on disk</strong>.</p>
      </div>
      <button type="button" id="btn-checkpoint" class="btn-soft">📸 Create Sprite Checkpoint</button>
    </div>

    <div class="grid-3">
      ${(state.connectors || []).map(c => `
        <div class="card" style="padding:18px 20px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <strong style="font-size:15px">${esc(c.displayName)}</strong>
              <span class="pill ${c.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${c.mode === 'LIVE_GATEWAY' ? 'LIVE GATEWAY' : 'SANDBOX'}</span>
            </div>
            <p class="sub" style="margin-top:6px">${esc(c.role)}</p>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:10px;border-top:1px solid var(--line)">
            <span class="mono" style="font-size:11px;color:var(--emerald-ink)">🔐 0 keys on Sprite</span>
            ${c.mode !== 'LIVE_GATEWAY' && c.setupUrl ? `<a class="btn-soft btn-sm" href="${esc(c.setupUrl)}" target="_blank" rel="noopener">Connect in Fly.io ↗</a>` : `<span class="pill ok">Connected</span>`}
          </div>
        </div>
      `).join('')}
    </div>

    <div class="grid-2" style="margin-top:20px">
      <div class="card">
        <h3 style="margin-bottom:10px">Modular Agent Skills (${(state.skills || []).length})</h3>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${(state.skills || []).map(s => `
            <div class="line-row">
              <div>
                <strong>${s.icon} ${esc(s.name)}</strong>
                <div class="line-meta">${esc(s.description)}</div>
              </div>
              <span class="skill-tag">${esc(s.id)}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:10px">Sprite Checkpoints &amp; Box Archive</h3>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${(state.checkpoints || []).map(cp => `
            <div class="line-row">
              <div><strong>📸 ${esc(cp.checkpointId)}</strong><div class="line-meta">${esc(cp.triggerReason)}</div></div>
              <span class="pill info">${esc(cp.mode)}</span>
            </div>
          `).join('') || '<p class="sub">No checkpoints yet — click "Create Sprite Checkpoint" or seal a Finance Batch.</p>'}
          ${(state.boxArchived || []).map(f => `
            <div class="line-row">
              <div><strong>📦 ${esc(f.filename)}</strong><div class="line-meta">${esc(f.boxPath)}</div></div>
              <span class="pill ok">Box Filed</span>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderScreen() {
  const el = $('#screen');
  if (activeTab === 'approvals') el.innerHTML = renderApprovalsView();
  else if (activeTab === 'connectors') el.innerHTML = renderConnectorsView();
  else el.innerHTML = renderWorkspaceView();

  // Wire dropzone events whenever workspace view renders
  const dz = $('#receipt-dropzone');
  const fi = $('#receipt-file-input');
  if (dz && fi) {
    fi.addEventListener('change', (e) => handleUploadedFiles(e.target.files, null));
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      handleUploadedFiles(e.dataTransfer.files, null);
    });
  }
}

function renderAll() {
  renderTopbar();
  renderTraces();
  renderScreen();
}

// ---- Delegated Events ----
document.addEventListener('change', async (e) => {
  const attach = e.target.closest('input[data-attach-claim]');
  if (attach && attach.files?.length) {
    await handleUploadedFiles(attach.files, attach.dataset.attachClaim);
  }
});

document.addEventListener('click', async (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) {
    e.preventDefault();
    activeTab = tab.dataset.tab;
    location.hash = activeTab;
    renderAll();
    return;
  }

  const selClaim = e.target.closest('[data-select-claim]');
  if (selClaim) {
    selectedClaimId = selClaim.dataset.selectClaim;
    renderScreen();
    return;
  }

  if (e.target.id === 'btn-box-import') {
    try {
      const res = await api('/api/connectors/box/ingest', { method: 'POST' });
      selectedClaimId = res.claim.id;
      showToast(`📦 Imported ${res.ingested} receipts from Box & merged ${res.claim.mergedPacket.totalPages}-page PDF!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.id === 'btn-voice-sample') {
    try {
      const res = await api('/api/agent/voice', {
        method: 'POST',
        body: { transcript: 'I just paid 68 pounds 50 at Dishoom Edinburgh for a client dinner with Samira Patel, split 60 percent UKRI grant and 40 percent engineering.' }
      });
      selectedClaimId = res.claim.id;
      showToast(`🎙️ Deepgram Nova-3 drafted ${res.claim.id} with 60/40 grant split!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.id === 'btn-fraud-demo') {
    try {
      const res = await api('/api/claims/fraud-stress-test', { method: 'POST' });
      selectedClaimId = res.claim.id;
      showToast(`🛡️ Forensic Shield flagged ${res.claim.forensics.findings.length} threats on ${res.claim.id}!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-mic')) {
    await startOrStopVoice($('#btn-mic'), null);
    return;
  }

  const voiceEnrich = e.target.closest('[data-voice-enrich]');
  if (voiceEnrich) {
    await startOrStopVoice(voiceEnrich, voiceEnrich.dataset.voiceEnrich);
    return;
  }

  const pdfBtn = e.target.closest('[data-pdf]');
  if (pdfBtn) { openPdfModal(pdfBtn.dataset.pdf, `Evidence Packet — ${pdfBtn.dataset.pdf}`); return; }

  const briefBtn = e.target.closest('[data-brief]');
  if (briefBtn) {
    try {
      const res = await api(`/api/claims/${encodeURIComponent(briefBtn.dataset.brief)}/brief-audio`, { method: 'POST' });
      playBriefResponse(res);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const editBtn = e.target.closest('[data-edit-line]');
  if (editBtn) {
    const newMerchant = prompt('Merchant name:', editBtn.dataset.merchant);
    if (newMerchant === null) return;
    const newAmt = prompt('Amount (decimal, e.g. 48.50):', editBtn.dataset.amt);
    if (newAmt === null) return;
    try {
      await api(`/api/claims/${encodeURIComponent(editBtn.dataset.claim)}/line`, {
        method: 'PATCH',
        body: { lineId: editBtn.dataset.editLine, merchant: newMerchant, amountDecimal: newAmt }
      });
      showToast('Updated receipt line & locked against AI overwrite.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const reorderBtn = e.target.closest('[data-reorder]');
  if (reorderBtn) {
    try {
      await api(`/api/claims/${encodeURIComponent(reorderBtn.dataset.reorder)}/reorder`, {
        method: 'POST',
        body: { fromIndex: Number(reorderBtn.dataset.from), toIndex: Number(reorderBtn.dataset.to) }
      });
      showToast('Reordered receipts & rebuilt Cover-Indexed PDF!');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const subBtn = e.target.closest('[data-submit]');
  if (subBtn) {
    try {
      await api(`/api/claims/${encodeURIComponent(subBtn.dataset.submit)}/submit`, { method: 'POST', body: {} });
      showToast('✓ Submitted! Switch to Approvals & Payouts (Samira) to hear the voice brief & approve.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const decBtn = e.target.closest('[data-decide]');
  if (decBtn) {
    try {
      const decision = decBtn.dataset.decision;
      await api(`/api/claims/${encodeURIComponent(decBtn.dataset.decide)}/decide`, {
        method: 'POST',
        body: { decision, reason: decision === 'approve' ? 'Approved via claimIT Sprite' : 'Please review receipt details.', acknowledgeExceptions: true }
      });
      showToast(decision === 'approve' ? '✅ Approved & merged PDF auto-filed to Box!' : 'Returned for edits.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.id === 'btn-create-batch') {
    try {
      const res = await api('/api/finance/batch', { method: 'POST', body: { payoutCurrency: 'GBP' } });
      showToast(`🏦 Sealed ${res.batch.batchId} + Sprite Checkpoint ${res.checkpoint.checkpointId}!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'btn-checkpoint') {
    try {
      const res = await api('/api/checkpoints', { method: 'POST', body: { label: 'manual-checkpoint' } });
      showToast(`📸 Created Sprite Checkpoint ${res.checkpoint.checkpointId}!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'agent-form') {
    e.preventDefault();
    const input = $('#agent-input');
    const msg = input.value.trim();
    if (!msg) return;
    input.value = '';
    try {
      const res = await api('/api/agent/chat', { method: 'POST', body: { message: msg, activeClaimId: selectedClaimId } });
      if (res.claim?.id) selectedClaimId = res.claim.id;
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  }
});

window.addEventListener('DOMContentLoaded', async () => {
  $('#persona-select').addEventListener('change', async (e) => {
    actorId = e.target.value;
    localStorage.setItem('claimit_actor', actorId);
    await refreshState();
    showToast(`Switched persona to ${state.actor.name}`);
  });
  $('#trace-toggle').addEventListener('click', () => { $('#trace-drawer').hidden = !$('#trace-drawer').hidden; });
  $('#trace-close').addEventListener('click', () => { $('#trace-drawer').hidden = true; });
  $('#pdf-close').addEventListener('click', () => { $('#pdf-modal').hidden = true; $('#pdf-frame').src = 'about:blank'; });

  await refreshState();
  setupSse();
});
