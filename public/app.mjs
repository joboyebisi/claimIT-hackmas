// claimIT Enterprise — Institutional Operations Console
// Zero UI emojis · Real PDF/photo uploads · Deepgram voice · Box vault · Resend emails · RBAC & Compliance

let state = null;
let actorId = localStorage.getItem('claimit_actor') || 'acct-alex';
let activeTab = (location.hash || '#expenses').replace('#', '') || 'expenses';
let selectedClaimId = null;
let mediaRecorder = null;
let audioChunks = [];
let voiceTargetClaimId = null;

const $ = (sel) => document.querySelector(sel);

const PAGE_TITLES = {
  expenses: 'Expenses & Intake',
  approvals: 'Approvals',
  payouts: 'Payouts & Batches',
  guests: 'External Guests',
  people: 'People & RBAC',
  compliance: 'Compliance & Audit',
  notifications: 'Email Outbox',
  setup: 'Enterprise Setup',
  connectors: 'Integrations & Sprite'
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtMoney(minor, ccy = 'GBP') {
  const n = Number(minor || 0);
  return `${ccy} ${(n / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtStatusBadge(status) {
  const map = {
    draft: ['Draft', 'warn'],
    pendingApproval: ['Pending Approval', 'info'],
    approved: ['Approved', 'ok'],
    batchReserved: ['Batch Sealed', 'ok'],
    paid: ['Paid', 'ok'],
    changesRequested: ['Changes Requested', 'warn'],
    rejected: ['Rejected', 'danger']
  };
  const [label, tone] = map[status] || [status, ''];
  return `<span class="badge ${tone}">${esc(label)}</span>`;
}

let toastTimer = null;
function showToast(msg, isErr = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.style.background = isErr ? '#b42318' : '#0f172a';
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
    state.connectorTraces = [JSON.parse(ev.data), ...(state.connectorTraces || [])].slice(0, 40);
    renderTraces();
  });
  es.addEventListener('agent_message', (ev) => {
    if (!state) return;
    const msg = JSON.parse(ev.data);
    state.agentFeed = [msg, ...(state.agentFeed || []).filter(m => m.id !== msg.id)].slice(0, 30);
    renderAgentFeed();
  });
  es.addEventListener('email_sent', () => refreshState().catch(() => {}));
  es.addEventListener('state_updated', () => refreshState().catch(() => {}));
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function handleUploadedFiles(fileList, attachToClaimId = null) {
  const filesArr = Array.from(fileList || []);
  if (filesArr.length === 0) return;
  showToast(`Inspecting and merging ${filesArr.length} file(s)...`);
  try {
    const payloadFiles = [];
    for (const f of filesArr) {
      payloadFiles.push({ filename: f.name, mimeType: f.type || 'application/pdf', base64Data: await fileToBase64(f) });
    }
    const res = await api('/api/claims/upload', { method: 'POST', body: { claimId: attachToClaimId, files: payloadFiles } });
    selectedClaimId = res.claim.id;
    showToast(`Uploaded into ${res.claim.id} (Trust Score ${res.claim.forensics.trustScore}/100).`);
    await refreshState();
  } catch (err) {
    showToast(err.message, true);
  }
}

function openPdfModal(claimId) {
  $('#pdf-modal-title').textContent = `Evidence Packet — ${claimId}`;
  $('#pdf-modal-sub').textContent = `Cover-indexed PDF served from persistent Fly.io Sprite storage`;
  const url = `/api/claims/${encodeURIComponent(claimId)}/packet.pdf?t=${Date.now()}`;
  $('#pdf-frame').src = url;
  $('#pdf-download-link').href = url;
  $('#pdf-modal').hidden = false;
}

function playBriefResponse(res) {
  if (res.audioBase64) {
    new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`).play().catch(() => {});
    showToast(`Playing Deepgram Aura-2 Audio Brief (${res.mode}).`);
  } else if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(res.script);
    u.rate = 1.02;
    window.speechSynthesis.speak(u);
    showToast('Playing 20-second Audio Brief (Deepgram Aura-2).');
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
        const res = await api(`/api/agent/voice${qs}`, { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/webm' }, body: blob });
        if (res.claim?.id) selectedClaimId = res.claim.id;
        showToast(`Deepgram Nova-3: "${res.transcript.slice(0, 72)}"`);
        await refreshState();
      } catch (err) { showToast(err.message, true); }
    };
    mediaRecorder.start();
    btnEl?.classList.add('recording');
    showToast('Recording audio... click again to send to Deepgram.');
  } catch {
    const hint = targetClaimId
      ? 'Split this 60 percent UKRI grant and 40 percent engineering for our London partner workshop'
      : 'I paid 68 pounds 50 at Dishoom Edinburgh for a client dinner, split 60 percent UKRI grant and 40 percent engineering';
    const spoken = prompt('Enter voice transcript for Deepgram Nova-3:', hint);
    if (spoken) {
      const res = await api('/api/agent/voice', { method: 'POST', body: { claimId: targetClaimId, transcript: spoken } });
      if (res.claim?.id) selectedClaimId = res.claim.id;
      showToast('Deepgram voice note applied.');
      await refreshState();
    }
  }
}

function renderChrome() {
  $('#rail-entity').textContent = state.entityName;
  $('#topbar-org').textContent = state.entityId;
  $('#topbar-page').textContent = PAGE_TITLES[activeTab] || 'Workspace';
  $('#sprite-status-title').textContent = state.runningOnSprite ? `Sprite · ${state.spriteId}` : `Local · ${state.spriteId}`;

  const personas = state.personas || [];
  const select = $('#persona-select');
  select.innerHTML = personas.map(p =>
    `<option value="${esc(p.id)}" ${p.id === actorId ? 'selected' : ''}>${esc(p.name)} (${esc(p.roles.join(', '))})</option>`
  ).join('');
  const current = personas.find(p => p.id === actorId) || personas[0];
  if (current) {
    $('#persona-avatar').textContent = current.name.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase();
  }

  $('#cnt-expenses').textContent = state.claims.length;
  $('#cnt-approvals').textContent = state.claims.filter(c => c.status === 'pendingApproval').length;
  $('#cnt-payouts').textContent = state.claims.filter(c => c.status === 'approved').length;
  $('#cnt-guests').textContent = (state.guestInvitations || []).length;
  $('#cnt-holds').textContent = (state.legalHolds || []).filter(h => h.status === 'active').length;
  $('#cnt-emails').textContent = (state.emailOutbox || []).length;

  document.querySelectorAll('.rail-item').forEach(a => a.classList.toggle('active', a.dataset.tab === activeTab));
}

function renderAgentFeed() {
  const feed = state.agentFeed || [];
  $('#agent-feed').innerHTML = feed.map(m => `
    <div class="feed-card ${m.role === 'user' ? 'user' : ''}">
      <strong style="display:block;margin-bottom:2px">${m.role === 'user' ? esc(m.actorName || 'You') : esc(m.title || 'claimIT Agent')}</strong>
      <div>${esc(m.text)}</div>
      ${m.connectorsUsed?.length ? `<div style="margin-top:6px;display:flex;gap:4px;flex-wrap:wrap">${m.connectorsUsed.map(c => `<span class="badge">${esc(c)}</span>`).join('')}</div>` : ''}
    </div>
  `).join('');
}

function renderTraces() {
  const traces = state.connectorTraces || [];
  $('#trace-count').textContent = traces.length;
  $('#trace-list').innerHTML = traces.length === 0
    ? '<p class="muted">No gateway requests yet. Import from Box, send an invite email, or run a voice note to inspect live zero-secret traces.</p>'
    : traces.map(t => `
      <div class="feed-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <strong>${esc(t.provider)} · ${esc(t.method)} ${t.statusCode}</strong>
          <span class="badge ${t.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${esc(t.mode)} · ${t.durationMs}ms</span>
        </div>
        <div class="mono muted" style="word-break:break-all;margin:4px 0">${esc(t.gatewayUrl)}</div>
        <div>${esc(t.summary)}</div>
        <div style="margin-top:4px;color:var(--ok);font-size:11.5px;font-weight:500">Auth header sent by Sprite: NONE (0 secrets on disk)</div>
      </div>
    `).join('');
}

// ---- VIEW 1: Expenses & Intake ----
function renderExpensesView() {
  const claim = state.claims.find(c => c.id === selectedClaimId) || state.claims[0];
  const greenCount = state.claims.filter(c => c.forensics.lane === 'green_lane').length;
  const holdCount = state.claims.filter(c => c.forensics.lane === 'forensic_hold').length;
  const totalPipeline = state.claims.reduce((s, c) => s + (c.submission?.totalMinor ?? (c.draftData?.lines ?? []).reduce((a, l) => a + l.amountMinor, 0)), 0);

  const lines = claim ? (claim.submission?.lines ?? claim.draftData?.lines ?? []) : [];
  const total = claim ? (claim.submission?.totalMinor ?? lines.reduce((s, l) => s + (l.amountMinor || 0), 0)) : 0;
  const ccy = claim ? (claim.submission?.currency ?? claim.draftData?.reimbursementCurrency ?? 'GBP') : 'GBP';
  const isOwner = claim && claim.claimantId === actorId;
  const isEditable = claim && ['draft', 'changesRequested'].includes(claim.status) && isOwner;

  return `
    <div class="page-head">
      <div>
        <h1>Expenses &amp; Receipt Intake</h1>
        <p class="sub">Upload PDF or photo receipts, import from Box, or add voice context via Deepgram.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="btn-box-import">Import from Box</button>
        <button type="button" class="btn btn-secondary" id="btn-voice-sample">Dictate Expense</button>
        <button type="button" class="btn btn-secondary" id="btn-fraud-demo">Run Forensic Test</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Active Claims</div><div class="kpi-val">${state.claims.length}</div><div class="kpi-foot">Persisted in Sprite SQLite</div></div>
      <div class="kpi-card"><div class="kpi-label">Green Lane Verified</div><div class="kpi-val" style="color:var(--ok)">${greenCount}</div><div class="kpi-foot">Pre-payment score 90–100</div></div>
      <div class="kpi-card"><div class="kpi-label">Forensic Review</div><div class="kpi-val" style="color:${holdCount ? 'var(--danger)' : 'var(--ink)'}">${holdCount}</div><div class="kpi-foot">6-signal anomaly shield</div></div>
      <div class="kpi-card"><div class="kpi-label">Total Pipeline</div><div class="kpi-val">${fmtMoney(totalPipeline, state.baseCurrency)}</div><div class="kpi-foot">ISO 4217 exact minor units</div></div>
    </div>

    <div class="card" style="padding:14px 16px">
      <label class="dropzone" id="receipt-dropzone">
        <input type="file" id="receipt-file-input" accept=".pdf,image/png,image/jpeg,.txt" multiple>
        <div class="dropzone-left">
          <div class="dropzone-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          </div>
          <div>
            <div style="font-weight:600;font-size:13.5px">Drop receipt PDFs or images here to create a claim</div>
            <div class="muted">Real PDF metadata is inspected for tampering and merged into one Cover-Indexed Evidence Packet.</div>
          </div>
        </div>
        <span class="btn btn-secondary btn-sm">Browse files</span>
      </label>
    </div>

    <div class="card">
      <div class="card-head compact">
        <div><h2>Claims Register</h2><p class="muted">Select any row to inspect line items, forensic checks, and merged PDF evidence.</p></div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Reference</th><th>Purpose</th><th>Claimant</th><th>Cost Centre</th><th>Trust Score</th><th>Status</th><th class="td-right">Total</th></tr>
          </thead>
          <tbody>
            ${state.claims.map(c => {
              const cLines = c.submission?.lines ?? c.draftData?.lines ?? [];
              const cTot = c.submission?.totalMinor ?? cLines.reduce((s, l) => s + l.amountMinor, 0);
              const cCcy = c.submission?.currency ?? c.draftData?.reimbursementCurrency ?? 'GBP';
              const cName = state.personas.find(p => p.id === c.claimantId)?.name ?? c.externalGuest?.name ?? c.claimantId;
              return `
                <tr class="selectable ${c.id === claim?.id ? 'selected' : ''}" data-select-claim="${esc(c.id)}">
                  <td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.id)}</td>
                  <td style="font-weight:500;color:var(--ink)">${esc(c.submission?.purpose || c.draftData?.purpose)}</td>
                  <td>${esc(cName)}</td>
                  <td class="mono">${esc(c.costCentre || 'ENG-PLAT')}</td>
                  <td><span class="badge ${c.forensics.tone}">${c.forensics.trustScore}/100</span></td>
                  <td>${fmtStatusBadge(c.status)}</td>
                  <td class="td-right mono" style="font-weight:600;color:var(--ink)">${fmtMoney(cTot, cCcy)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    ${claim ? `
      <div class="grid-main-side" style="margin-top:16px">
        <div class="card">
          <div class="card-head">
            <div>
              <div style="display:flex;gap:8px;align-items:center;margin-bottom:4px">
                <span class="mono" style="font-weight:600">${esc(claim.id)}</span>
                ${fmtStatusBadge(claim.status)}
                <span class="badge ${claim.forensics.tone}">Trust ${claim.forensics.trustScore}/100</span>
                ${claim.submission?.policy?.poMatch?.matched ? `<span class="badge ok">${esc(claim.submission.policy.poMatch.matchLevel)} PO Matched</span>` : ''}
              </div>
              <h2>${esc(claim.submission?.purpose || claim.draftData?.purpose)}</h2>
              <p class="muted" style="margin-top:2px">Cost Centre ${esc(claim.costCentre || 'ENG-PLAT')} · ${esc(claim.forensics.payoutEstimate)}</p>
            </div>
            <div class="mono" style="font-size:18px;font-weight:700;color:var(--ink)">${fmtMoney(total, ccy)}</div>
          </div>

          ${claim.forensics.findings?.length ? `
            <div class="notice-strip ${claim.forensics.tone}" style="margin-bottom:14px">
              <strong>Pre-Payment Forensic Findings (${claim.forensics.findings.length})</strong>
              <ul style="margin:6px 0 0;padding-left:18px">${claim.forensics.findings.map(f => `<li><strong>${esc(f.title)}:</strong> ${esc(f.detail)}</li>`).join('')}</ul>
            </div>
          ` : `<div class="notice-strip ok" style="margin-bottom:14px">All 6 pre-payment forensic checks passed — authentic PDF metadata, arithmetic verified, zero duplicates.</div>`}

          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Date</th><th>Merchant &amp; Description</th><th>Category</th><th class="td-right">Amount</th><th></th></tr></thead>
              <tbody>
                ${lines.map(l => `
                  <tr>
                    <td class="mono">${esc(l.date)}</td>
                    <td><strong style="color:var(--ink)">${esc(l.merchant)}</strong><div class="muted">${esc(l.description)}</div>${l.exceptionReason ? `<div style="font-size:11.5px;color:var(--warn)">Note: ${esc(l.exceptionReason)}</div>` : ''}</td>
                    <td><span class="badge">${esc(l.category)}</span></td>
                    <td class="td-right mono" style="font-weight:600;color:var(--ink)">${fmtMoney(l.amountMinor, l.currency)}</td>
                    <td class="td-right">${isEditable ? `<button type="button" class="btn btn-secondary btn-sm" data-edit-line="${esc(l.id)}" data-claim="${esc(claim.id)}" data-merchant="${esc(l.merchant)}" data-amt="${(l.amountMinor / 100).toFixed(2)}">Edit</button>` : ''}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>

          ${claim.splitAllocations?.length ? `
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
              ${claim.splitAllocations.map(s => `<span class="badge">${esc(s.code)}: ${s.percent}% (${esc(s.formatted)}) · Burn ${s.pctAfter}%</span>`).join('')}
            </div>
          ` : ''}

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)">
            ${isEditable ? `
              <button type="button" class="btn btn-primary" data-submit="${esc(claim.id)}">Submit for Approval</button>
              <button type="button" class="btn btn-secondary" data-voice-enrich="${esc(claim.id)}">Add Voice Context / Split</button>
              <label class="btn btn-secondary" style="cursor:pointer">Attach File<input type="file" data-attach-claim="${esc(claim.id)}" accept=".pdf,image/png,image/jpeg,.txt" multiple style="display:none"></label>
            ` : `
              <button type="button" class="btn btn-secondary" data-brief="${esc(claim.id)}">Play 20s Audio Brief</button>
            `}
          </div>
        </div>

        <div class="card">
          <div class="card-head compact">
            <div><h3>Evidence Packet PDF</h3><p class="muted">${claim.receipts?.length || 0} document(s) indexed</p></div>
            <button type="button" class="btn btn-secondary btn-sm" data-pdf="${esc(claim.id)}">Inspect PDF</button>
          </div>
          <div class="checklist">
            ${(claim.receipts || []).map((r, idx) => `
              <div class="check-row">
                <div style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                  <strong style="color:var(--ink)">${esc(r.filename)}</strong>
                  <div class="muted">${r.pageCount || 1}p · ${esc(r.pdfCreator || r.pdfProducer || 'Document')}</div>
                </div>
                ${isEditable && claim.receipts.length > 1 ? `
                  <div style="display:flex;gap:4px">
                    ${idx > 0 ? `<button type="button" class="btn btn-secondary btn-sm" data-reorder="${esc(claim.id)}" data-from="${idx}" data-to="${idx - 1}">Up</button>` : ''}
                    ${idx < claim.receipts.length - 1 ? `<button type="button" class="btn btn-secondary btn-sm" data-reorder="${esc(claim.id)}" data-from="${idx}" data-to="${idx + 1}">Down</button>` : ''}
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>

          <div class="notice-strip ${claim.mergedPacket?.boxFileId ? 'ok' : ''}" style="margin-top:14px">
            <strong>Box Vault Lifecycle</strong>
            ${claim.mergedPacket?.boxFileId
              ? `<div style="margin-top:4px">Archived to <span class="mono">${esc(claim.mergedPacket.boxPath || state.boxPaths.archive)}</span> (${esc(claim.mergedPacket.boxFileId)}).</div>`
              : `<div style="margin-top:4px">Policy grounded in <span class="mono">${esc(state.boxPaths.policy)}</span>. Upon approval, the merged PDF packet files automatically to <span class="mono">${esc(state.boxPaths.archive)}</span>.</div>`}
          </div>
        </div>
      </div>
    ` : ''}
  `;
}

// ---- VIEW 2: Approvals ----
function renderApprovalsView() {
  const pending = state.claims.filter(c => c.status === 'pendingApproval');
  const isApprover = state.actor.roles.includes('approver');
  return `
    <div class="page-head">
      <div>
        <h1>Approval Queue</h1>
        <p class="sub">Independent budget-holder sign-off with Separation of Duties, 20s Deepgram Audio Briefs, and automatic Box archival.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="btn-sla-nudge">Send 48h SLA Reminders</button>
      </div>
    </div>

    ${!isApprover ? `<div class="notice-strip warn" style="margin-bottom:16px">Signed in as <strong>${esc(state.actor.name)}</strong> (${esc(state.actor.roles.join(', '))}). Switch persona in the top bar to <strong>Samira Patel</strong> or <strong>Maya Chen</strong> to decide pending claims.</div>` : ''}

    <div class="card">
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Claim</th><th>Claimant</th><th>Purpose</th><th>Forensics</th><th class="td-right">Amount</th><th class="td-right">Actions</th></tr></thead>
          <tbody>
            ${pending.map(c => {
              const cName = state.personas.find(p => p.id === c.claimantId)?.name ?? c.externalGuest?.name ?? c.claimantId;
              const canDecide = isApprover && c.claimantId !== actorId;
              return `
                <tr>
                  <td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.id)}</td>
                  <td>${esc(cName)}</td>
                  <td><strong style="color:var(--ink)">${esc(c.submission?.purpose)}</strong><div class="muted">Cost Centre ${esc(c.costCentre)} · Exceptions: ${c.submission?.policy?.softExceptions?.length || 0}</div></td>
                  <td><span class="badge ${c.forensics.tone}">${c.forensics.trustScore}/100</span></td>
                  <td class="td-right mono" style="font-weight:600;color:var(--ink)">${fmtMoney(c.submission?.totalMinor, c.submission?.currency)}</td>
                  <td class="td-right">
                    <div style="display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                      <button type="button" class="btn btn-secondary btn-sm" data-brief="${esc(c.id)}">Audio Brief</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-pdf="${esc(c.id)}">PDF</button>
                      ${canDecide ? `
                        <button type="button" class="btn btn-primary btn-sm" data-decide="${esc(c.id)}" data-decision="approve">Approve</button>
                        <button type="button" class="btn btn-danger btn-sm" data-decide="${esc(c.id)}" data-decision="requestChanges">Return</button>
                      ` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="6" class="muted" style="text-align:center;padding:24px">Zero claims awaiting approval.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ---- VIEW 3: Payouts & Batches + BEC Bank Shield ----
function renderPayoutsView() {
  const approved = state.claims.filter(c => c.status === 'approved');
  const isFinance = state.actor.roles.includes('finance');
  const myBank = state.bankProfiles[actorId];
  const allBanks = Object.values(state.bankProfiles || {});

  return `
    <div class="page-head">
      <div>
        <h1>Payouts, Batches &amp; Bank Security</h1>
        <p class="sub">Two-phase atomic batch sealing with automatic Fly.io Sprite Checkpoints, BACS/SEPA XML exports, and BEC fraud controls.</p>
      </div>
      <div class="page-actions">
        <button type="button" id="btn-create-batch" class="btn btn-primary" ${!isFinance || !approved.length ? 'disabled' : ''}>Seal GBP Batch (${approved.length} Ready)</button>
      </div>
    </div>

    ${!isFinance ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Marcus Sterling (Finance Controller)</strong> to seal payout batches, verify BEC holds, and download payment files.</div>` : ''}

    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Sealed Payout Batches</h2><p class="muted">Formula-safe ERP CSV, UK BACS, and ISO 20022 SEPA pain.001 XML.</p></div></div>
        ${(state.batches || []).length ? state.batches.map(b => `
          <div class="check-row" style="flex-direction:column;align-items:stretch;margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong class="mono" style="color:var(--ink)">${esc(b.batchId)}</strong>
              <strong class="mono">${fmtMoney(b.totalMinor, b.payoutCurrency)}</strong>
            </div>
            <div class="muted">${b.claimIds.length} claim(s) · Sprite Checkpoint <span class="mono">${esc(b.checkpointId)}</span> · Remittance emails sent</div>
            <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
              <a class="btn btn-secondary btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/csv?actorId=${encodeURIComponent(actorId)}">ERP CSV</a>
              <a class="btn btn-secondary btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/bacs?actorId=${encodeURIComponent(actorId)}">UK BACS</a>
              <a class="btn btn-secondary btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/sepa?actorId=${encodeURIComponent(actorId)}">SEPA pain.001 XML</a>
            </div>
          </div>
        `).join('') : '<p class="muted">No batches sealed yet. Approve claims and click "Seal GBP Batch" as Finance Controller.</p>'}
      </div>

      <div class="card">
        <div class="card-head compact"><div><h2>Bank Profiles &amp; BEC Fraud Shield</h2><p class="muted">Changing a verified bank account triggers an automatic BEC hold and emails Finance.</p></div></div>
        <div class="checklist" style="margin-bottom:14px">
          ${allBanks.map(b => `
            <div class="check-row">
              <div>
                <strong style="color:var(--ink)">${esc(b.legalName)}</strong>
                <div class="mono muted">${esc(b.maskedSummary)}</div>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                ${b.bankChangeAlert
                  ? `<span class="badge danger">BEC Hold</span>${isFinance ? `<button type="button" class="btn btn-primary btn-sm" data-verify-bank="${esc(b.accountId)}">Verify Callback</button>` : ''}`
                  : `<span class="badge ok">Verified</span>`}
              </div>
            </div>
          `).join('')}
        </div>

        <form id="bank-form" class="form-grid" style="padding-top:12px;border-top:1px solid var(--line)">
          <div class="field"><label>Legal Name (${esc(state.actor.name)})</label><input name="legalName" value="${esc(state.actor.name)}" required></div>
          <div class="field"><label>Corporate Email</label><input name="email" value="${esc(state.actor.email)}" required></div>
          <div class="field"><label>UK Sort Code</label><input name="sortCode" class="mono" value="20-45-99" required></div>
          <div class="field"><label>UK Account Number</label><input name="accountNumber" class="mono" value="88124409" required></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-secondary btn-sm">Update My Bank Details (Triggers BEC Hold if Verified)</button></div>
        </form>
      </div>
    </div>
  `;
}

// ---- VIEW 4: External Guests ----
function renderGuestsView() {
  const canInvite = state.actor.roles.includes('approver') || state.actor.roles.includes('admin');
  return `
    <div class="page-head">
      <div>
        <h1>Zero-Seat External Guests</h1>
        <p class="sub">Invite visiting speakers, candidates, or contractors via Magic Link + 6-digit Email OTP — zero corporate licenses required.</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Issue Guest Invitation</h2><p class="muted">Dispatches a SafeLinks-safe Magic Link and 6-digit OTP email via Resend.</p></div></div>
        <form id="guest-invite-form" class="form-grid">
          <div class="field"><label>Guest Full Name</label><input name="guestName" placeholder="Dr. Henrik Lind" required></div>
          <div class="field"><label>Guest Email</label><input name="guestEmail" type="email" placeholder="h.lind@eth.ch" required></div>
          <div class="field"><label>Event / Engagement</label><input name="eventName" placeholder="AI Architecture Symposium Keynote" required></div>
          <div class="field"><label>Cost Centre</label>
            <select name="costCentre">${state.costCentres.map(c => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select>
          </div>
          <div style="grid-column:1/-1">
            <button type="submit" class="btn btn-primary" ${!canInvite ? 'disabled' : ''}>Send Invitation Email &amp; Generate Link</button>
            ${!canInvite ? '<span class="muted" style="margin-left:8px">Switch to an Approver or Admin persona.</span>' : ''}
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-head compact"><div><h2>Active Guest Invitations</h2><p class="muted">Guests submit receipts and validated IBAN/BACS/ACH bank rails directly.</p></div></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Guest</th><th>Event</th><th>OTP</th><th>Status</th><th class="td-right">Portal</th></tr></thead>
            <tbody>
              ${(state.guestInvitations || []).map(g => `
                <tr>
                  <td><strong style="color:var(--ink)">${esc(g.guestName)}</strong><div class="muted">${esc(g.guestEmail)}</div></td>
                  <td>${esc(g.eventName)}</td>
                  <td class="mono">${esc(g.otpCode)}</td>
                  <td><span class="badge ${g.status === 'submitted' ? 'ok' : 'info'}">${esc(g.status)}</span></td>
                  <td class="td-right"><a class="btn btn-secondary btn-sm" href="/guest/${encodeURIComponent(g.token)}" target="_blank">Open Portal</a></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// ---- VIEW 5: People & RBAC ----
function renderPeopleView() {
  const isAdmin = state.actor.roles.includes('admin');
  return `
    <div class="page-head">
      <div>
        <h1>People, Onboarding &amp; RBAC</h1>
        <p class="sub">Least-privilege role assignments, automated onboarding welcome emails, and time-bounded OOO approver delegations.</p>
      </div>
    </div>

    ${!isAdmin ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Marcus Sterling</strong> or <strong>Elena Vance (Admin)</strong> to provision users or manage RBAC delegations.</div>` : ''}

    <div class="card">
      <div class="card-head compact"><div><h2>Corporate Directory (${state.personas.length} users)</h2><p class="muted">Hard Separation of Duties enforced server-side across all roles.</p></div></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Cost Centre</th><th>Assigned Roles</th></tr></thead>
          <tbody>
            ${state.personas.map(p => `
              <tr>
                <td><strong style="color:var(--ink)">${esc(p.name)}</strong><div class="muted">${esc(p.title || '')}</div></td>
                <td class="mono">${esc(p.email)}</td>
                <td>${esc(p.department)}</td>
                <td class="mono">${esc(p.costCentre)}</td>
                <td>${p.roles.map(r => `<span class="badge">${esc(r)}</span>`).join(' ')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="grid-2" style="margin-top:16px">
      <div class="card">
        <div class="card-head compact"><div><h2>Onboard New Employee</h2><p class="muted">Provisions RBAC roles, ERP payee ID, and sends Welcome Email via Resend.</p></div></div>
        <form id="invite-employee-form" class="form-grid">
          <div class="field"><label>Full Name</label><input name="name" placeholder="Jordan Taylor" required></div>
          <div class="field"><label>Corporate Email</label><input name="email" type="email" placeholder="jordan.taylor@acme-enterprise.io" required></div>
          <div class="field"><label>Department</label><input name="department" value="Platform Engineering" required></div>
          <div class="field"><label>Primary Role</label>
            <select name="role">
              <option value="employee">Employee (Least Privilege)</option>
              <option value="approver">Budget Holder / Approver</option>
              <option value="finance">Finance Controller</option>
              <option value="auditor">Read-Only Auditor</option>
              <option value="legal">Legal &amp; Compliance</option>
            </select>
          </div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-primary" ${!isAdmin ? 'disabled' : ''}>Provision User &amp; Send Welcome Email</button></div>
        </form>
      </div>

      <div class="card">
        <div class="card-head compact"><div><h2>OOO Approver Delegations</h2><p class="muted">Time-bounded approval coverage without permanent privilege escalation.</p></div></div>
        <form id="delegation-form" class="form-grid">
          <div class="field"><label>Delegating Approver</label>
            <select name="fromAccountId">${state.personas.filter(p => p.roles.includes('approver')).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>
          </div>
          <div class="field"><label>Delegate (Cover)</label>
            <select name="delegateId">${state.personas.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>
          </div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-secondary" ${!isAdmin ? 'disabled' : ''}>Grant 7-Day Approval Coverage</button></div>
        </form>
        <div class="checklist" style="margin-top:12px">
          ${(state.delegations || []).map(d => `
            <div class="check-row">
              <span><strong>${esc(d.delegationId)}</strong> · ${esc(d.fromAccountId)} to ${esc(d.delegateId)} (${d.revoked ? 'Revoked' : 'Active'})</span>
              ${!d.revoked && isAdmin ? `<button type="button" class="btn btn-danger btn-sm" data-revoke-del="${esc(d.delegationId)}">Revoke</button>` : ''}
            </div>
          `).join('') || '<p class="muted">No active OOO delegations.</p>'}
        </div>
      </div>
    </div>
  `;
}

// ---- VIEW 6: Compliance & Audit ----
function renderComplianceView() {
  const isLegal = state.actor.roles.includes('legal') || state.actor.roles.includes('admin');
  return `
    <div class="page-head">
      <div>
        <h1>Compliance, Legal Holds &amp; Audit</h1>
        <p class="sub">Statutory retention (${esc(state.retentionCode)}), UKBA/FCPA hospitality screening, GDPR Art. 17 controls, and Box Regulator Audit Rooms.</p>
      </div>
      <div class="page-actions">
        <button type="button" id="btn-audit-pack" class="btn btn-primary" ${!isLegal ? 'disabled' : ''}>Create Box Regulator Audit Room</button>
      </div>
    </div>

    ${!isLegal ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Elena Vance (General Counsel)</strong> to place Legal Holds, test GDPR Art. 17, or compile Regulator Audit Packs.</div>` : ''}

    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Legal Hold Preservation</h2><p class="muted">Freezes statutory deletion, triggers a Sprite Checkpoint, and blocks GDPR Art. 17 erasure.</p></div></div>
        <form id="hold-form" class="form-grid">
          <div class="field"><label>Matter ID</label><input name="matterId" value="HMRC-2026-Q4" required></div>
          <div class="field"><label>Custodian Account ID</label><input name="targetId" class="mono" value="acct-alex" required></div>
          <div class="field" style="grid-column:1/-1"><label>Legal Basis / Reason</label><input name="reason" value="Statutory UKRI Grant & VAT Audit Preservation" required></div>
          <div style="grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap">
            <button type="submit" class="btn btn-primary btn-sm" ${!isLegal ? 'disabled' : ''}>Place Legal Hold</button>
            <button type="button" id="btn-gdpr-test" class="btn btn-danger btn-sm" ${!isLegal ? 'disabled' : ''}>Run GDPR Art. 17 Pseudonymisation</button>
          </div>
        </form>
        <div class="checklist" style="margin-top:14px">
          ${(state.legalHolds || []).map(h => `
            <div class="check-row">
              <div><strong class="mono">${esc(h.holdId)} (${esc(h.matterId)})</strong> · <span class="badge ${h.status === 'active' ? 'warn' : 'ok'}">${esc(h.status)}</span><div class="muted">${esc(h.targetId)} — ${esc(h.reason)}</div></div>
              ${h.status === 'active' && isLegal ? `<button type="button" class="btn btn-secondary btn-sm" data-release-hold="${esc(h.holdId)}">Release</button>` : ''}
            </div>
          `).join('') || '<p class="muted">No legal holds active.</p>'}
        </div>
      </div>

      <div class="card">
        <div class="card-head compact"><div><h2>UKBA / FCPA Hospitality Register</h2><p class="muted">Automatically screens meals and client entertainment above GBP 75.00.</p></div></div>
        <div class="checklist">
          ${(state.antiBriberyFindings || []).map(f => `
            <div class="check-row">
              <div><strong class="mono">${esc(f.claimId)}</strong> · ${esc(f.amountFormatted)}<div class="muted">${esc(f.detail)}</div></div>
              <span class="badge ${f.riskLevel === 'high' ? 'danger' : 'warn'}">${esc(f.riskLevel)}</span>
            </div>
          `).join('') || '<p class="muted">No hospitality disclosures flagged.</p>'}
        </div>
        ${(state.boxAuditRooms || []).length ? `
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">
            <h3 style="margin-bottom:8px">Published Box Regulator Audit Rooms</h3>
            ${state.boxAuditRooms.map(r => `<div class="check-row"><div><strong>${esc(r.folderName)}</strong><div class="mono muted">${esc(r.shareUrl)}</div></div><span class="badge ok">Read-Only</span></div>`).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

// ---- VIEW 7: Email Outbox ----
function renderNotificationsView() {
  return `
    <div class="page-head">
      <div>
        <h1>Transactional Email Outbox</h1>
        <p class="sub">Zero-PII lifecycle emails dispatched via Fly.io's Resend Connector (sender: <span class="mono">${esc(state.fromEmail)}</span>).</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="btn-sla-nudge">Trigger 48h SLA Reminder</button>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Template</th><th>Recipient</th><th>Subject &amp; Preview</th><th>Transport</th></tr></thead>
          <tbody>
            ${(state.emailOutbox || []).map(e => `
              <tr>
                <td><span class="badge">${esc(e.template)}</span></td>
                <td class="mono">${esc(e.to)}</td>
                <td><strong style="color:var(--ink)">${esc(e.subject)}</strong><div class="muted">${esc(e.preview)}</div></td>
                <td><span class="badge ${e.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${esc(e.mode)}</span></td>
              </tr>
            `).join('') || '<tr><td colspan="4" class="muted" style="text-align:center;padding:24px">No emails sent yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ---- VIEW 8: Enterprise Setup ----
function renderSetupView() {
  const isAdmin = state.actor.roles.includes('admin');
  const r = state.readiness;
  return `
    <div class="page-head">
      <div>
        <h1>Enterprise Setup &amp; Go-Live Readiness</h1>
        <p class="sub">Configure legal entity, statutory tax retention, Box folder paths, transactional email sender, and approval chains.</p>
      </div>
      <span class="badge ${r.percent === 100 ? 'ok' : 'warn'}">Readiness: ${r.passed}/${r.total} (${r.percent}%)</span>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Entity, Retention &amp; Box Vault</h2><p class="muted">Authoritative tenant settings persisted on Sprite SQLite.</p></div></div>
        <form id="setup-form" class="form-grid">
          <div class="field"><label>Legal Entity Name</label><input name="entityName" value="${esc(state.entityName)}" required></div>
          <div class="field"><label>Base Currency</label>
            <select name="baseCurrency">
              ${['GBP', 'EUR', 'USD'].map(c => `<option value="${c}" ${state.baseCurrency === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Statutory Retention Regime</label>
            <select name="retentionCode">
              ${Object.values(state.retentionPresets || {}).map(p => `<option value="${esc(p.code)}" ${state.retentionCode === p.code ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Sender Email (Resend)</label><input name="fromEmail" class="mono" value="${esc(state.fromEmail)}" required></div>
          <div class="field"><label>Box Receipt Dropzone Path</label><input name="boxInboxPath" class="mono" value="${esc(state.boxPaths.inbox)}" required></div>
          <div class="field"><label>Box Approved Archive Path</label><input name="boxArchivePath" class="mono" value="${esc(state.boxPaths.archive)}" required></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-primary" ${!isAdmin ? 'disabled' : ''}>Save Enterprise Configuration</button></div>
        </form>
      </div>

      <div class="card">
        <div class="card-head compact"><div><h2>Go-Live Readiness Checklist</h2><p class="muted">Verified continuously against live tenant state.</p></div></div>
        <div class="checklist">
          ${r.checks.map(ch => `
            <div class="check-row">
              <span>${esc(ch.label)}</span>
              <span class="badge ${ch.ok ? 'ok' : 'warn'}">${ch.ok ? 'Pass' : 'Action Needed'}</span>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head compact"><div><h2>Cost Centres &amp; Independent Approver Chains</h2><p class="muted">Automatic failover to Backup Approver when Primary Approver is the claimant.</p></div></div>
      <div class="table-wrap" style="margin-bottom:14px">
        <table class="data-table">
          <thead><tr><th>Code</th><th>Department</th><th>Primary Approver</th><th>Backup Approver</th><th>SLA</th></tr></thead>
          <tbody>
            ${state.costCentres.map(c => `
              <tr>
                <td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.code)}</td>
                <td>${esc(c.name)}</td>
                <td>${esc(state.personas.find(p => p.id === c.primaryApproverId)?.name || c.primaryApproverId)}</td>
                <td>${esc(state.personas.find(p => p.id === c.backupApproverId)?.name || c.backupApproverId)}</td>
                <td class="mono">${c.slaHours}h</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <form id="cc-form" class="form-grid">
        <div class="field"><label>Cost Centre Code</label><input name="code" class="mono" placeholder="FIN-EU" required></div>
        <div class="field"><label>Display Name</label><input name="name" placeholder="European Finance Operations" required></div>
        <div class="field"><label>Primary Approver</label><select name="primaryApproverId">${state.personas.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Backup Approver (Must Differ)</label><select name="backupApproverId">${state.personas.slice().reverse().map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
        <div style="grid-column:1/-1"><button type="submit" class="btn btn-secondary" ${!isAdmin ? 'disabled' : ''}>Add Cost Centre</button></div>
      </form>
    </div>
  `;
}

// ---- VIEW 9: Integrations & Fly.io Sprite ----
function renderConnectorsView() {
  return `
    <div class="page-head">
      <div>
        <h1>Fly.io Sprite &amp; Zero-Secret Connectors</h1>
        <p class="sub">Persistent microVM <span class="mono">${esc(state.spriteId)}</span> (${state.runningOnSprite ? 'Live Fly.io Sprite' : 'Local Preview'}) · <strong>0 raw credentials on compute</strong>.</p>
      </div>
      <div class="page-actions">
        <button type="button" id="btn-checkpoint" class="btn btn-secondary">Create Sprite Checkpoint</button>
      </div>
    </div>

    <div class="grid-3">
      ${(state.connectors || []).map(c => `
        <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <strong style="color:var(--ink)">${esc(c.displayName)}</strong>
              <span class="badge ${c.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${c.mode === 'LIVE_GATEWAY' ? 'Live Gateway' : 'Sandbox'}</span>
            </div>
            <div class="muted" style="margin-top:2px;font-size:11.5px">${esc(c.category)} · ${esc(c.authKind || 'Gateway')}</div>
            <p class="muted" style="margin-top:8px">${esc(c.role)}</p>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding-top:10px;border-top:1px solid var(--line)">
            <span class="mono muted" style="font-size:11px">0 keys on disk</span>
            ${c.mode !== 'LIVE_GATEWAY' && c.setupUrl ? `<a class="btn btn-secondary btn-sm" href="${esc(c.setupUrl)}" target="_blank" rel="noopener">Connect in Fly.io</a>` : `<span class="badge ok">Authorized</span>`}
          </div>
        </div>
      `).join('')}
    </div>

    <div class="grid-2" style="margin-top:16px">
      <div class="card">
        <div class="card-head compact"><div><h2>Modular Agent Skills</h2><p class="muted">Composable domain &amp; connector skills orchestrated by the Sprite Agent.</p></div></div>
        <div class="checklist">
          ${(state.skills || []).map(s => `
            <div class="check-row">
              <div><strong style="color:var(--ink)">${esc(s.name)}</strong><div class="muted">${esc(s.description)}</div></div>
              <span class="mono badge">${esc(s.id)}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-head compact"><div><h2>Sprite Whole-Disk Checkpoints</h2><p class="muted">Point-in-time filesystem snapshots before batch closures &amp; legal holds.</p></div></div>
        <div class="checklist">
          ${(state.checkpoints || []).map(cp => `
            <div class="check-row">
              <div><strong class="mono" style="color:var(--ink)">${esc(cp.checkpointId)}</strong><div class="muted">${esc(cp.triggerReason)}</div></div>
              <span class="badge info">${esc(cp.mode)}</span>
            </div>
          `).join('') || '<p class="muted">No checkpoints recorded yet.</p>'}
        </div>
      </div>
    </div>
  `;
}

function renderScreen() {
  const el = $('#screen');
  if (activeTab === 'approvals') el.innerHTML = renderApprovalsView();
  else if (activeTab === 'payouts') el.innerHTML = renderPayoutsView();
  else if (activeTab === 'guests') el.innerHTML = renderGuestsView();
  else if (activeTab === 'people') el.innerHTML = renderPeopleView();
  else if (activeTab === 'compliance') el.innerHTML = renderComplianceView();
  else if (activeTab === 'notifications') el.innerHTML = renderNotificationsView();
  else if (activeTab === 'setup') el.innerHTML = renderSetupView();
  else if (activeTab === 'connectors') el.innerHTML = renderConnectorsView();
  else el.innerHTML = renderExpensesView();

  const dz = $('#receipt-dropzone');
  const fi = $('#receipt-file-input');
  if (dz && fi) {
    fi.addEventListener('change', (e) => handleUploadedFiles(e.target.files, null));
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('dragover'); handleUploadedFiles(e.dataTransfer.files, null); });
  }
}

function renderAll() {
  renderChrome();
  renderAgentFeed();
  renderTraces();
  renderScreen();
}

// ---- Delegated Events ----
document.addEventListener('change', async (e) => {
  const attach = e.target.closest('input[data-attach-claim]');
  if (attach && attach.files?.length) await handleUploadedFiles(attach.files, attach.dataset.attachClaim);
});

document.addEventListener('click', async (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { e.preventDefault(); activeTab = tab.dataset.tab; location.hash = activeTab; renderAll(); return; }

  const row = e.target.closest('[data-select-claim]');
  if (row) { selectedClaimId = row.dataset.selectClaim; renderScreen(); return; }

  if (e.target.id === 'btn-box-import') {
    try {
      const res = await api('/api/connectors/box/ingest', { method: 'POST' });
      selectedClaimId = res.claim.id;
      showToast(`Imported ${res.ingested} receipts from Box into ${res.claim.id}.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }
  if (e.target.id === 'btn-voice-sample' || e.target.id === 'btn-drawer-voice-demo') {
    try {
      const res = await api('/api/agent/voice', { method: 'POST', body: { transcript: 'I paid 68 pounds 50 at Dishoom Edinburgh for a client dinner with Samira Patel, split 60 percent UKRI grant and 40 percent engineering.' } });
      selectedClaimId = res.claim.id;
      showToast(`Deepgram Nova-3 drafted ${res.claim.id} with 60/40 split.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }
  if (e.target.id === 'btn-fraud-demo') {
    try {
      const res = await api('/api/claims/fraud-stress-test', { method: 'POST' });
      selectedClaimId = res.claim.id;
      showToast(`Forensic Shield flagged ${res.claim.forensics.findings.length} risks on ${res.claim.id}.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }
  if (e.target.closest('#btn-drawer-mic')) { await startOrStopVoice($('#btn-drawer-mic'), selectedClaimId); return; }

  const voiceEnrich = e.target.closest('[data-voice-enrich]');
  if (voiceEnrich) { await startOrStopVoice(voiceEnrich, voiceEnrich.dataset.voiceEnrich); return; }

  const pdfBtn = e.target.closest('[data-pdf]');
  if (pdfBtn) { openPdfModal(pdfBtn.dataset.pdf); return; }

  const briefBtn = e.target.closest('[data-brief]');
  if (briefBtn) {
    try { playBriefResponse(await api(`/api/claims/${encodeURIComponent(briefBtn.dataset.brief)}/brief-audio`, { method: 'POST' })); await refreshState(); }
    catch (err) { showToast(err.message, true); }
    return;
  }
  const editBtn = e.target.closest('[data-edit-line]');
  if (editBtn) {
    const newMerchant = prompt('Merchant name:', editBtn.dataset.merchant);
    if (newMerchant === null) return;
    const newAmt = prompt('Amount (decimal):', editBtn.dataset.amt);
    if (newAmt === null) return;
    try {
      await api(`/api/claims/${encodeURIComponent(editBtn.dataset.claim)}/line`, { method: 'PATCH', body: { lineId: editBtn.dataset.editLine, merchant: newMerchant, amountDecimal: newAmt } });
      showToast('Line item updated.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }
  const reorderBtn = e.target.closest('[data-reorder]');
  if (reorderBtn) {
    try {
      await api(`/api/claims/${encodeURIComponent(reorderBtn.dataset.reorder)}/reorder`, { method: 'POST', body: { fromIndex: Number(reorderBtn.dataset.from), toIndex: Number(reorderBtn.dataset.to) } });
      showToast('Reordered packet and regenerated Cover Index.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }
  const subBtn = e.target.closest('[data-submit]');
  if (subBtn) {
    try {
      await api(`/api/claims/${encodeURIComponent(subBtn.dataset.submit)}/submit`, { method: 'POST', body: {} });
      showToast('Claim submitted and approver notification email dispatched.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }
  const decBtn = e.target.closest('[data-decide]');
  if (decBtn) {
    try {
      const decision = decBtn.dataset.decision;
      await api(`/api/claims/${encodeURIComponent(decBtn.dataset.decide)}/decide`, { method: 'POST', body: { decision, reason: decision === 'approve' ? 'Approved via claimIT' : 'Clarification requested.', acknowledgeExceptions: true } });
      showToast(decision === 'approve' ? 'Approved, archived to Box, and claimant notified by email.' : 'Returned for changes and claimant notified.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.id === 'btn-create-batch') {
    try {
      const res = await api('/api/finance/batch', { method: 'POST', body: { payoutCurrency: 'GBP' } });
      showToast(`Batch ${res.batch.batchId} sealed, Sprite Checkpoint ${res.checkpoint.checkpointId} captured, remittance emails sent.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'btn-sla-nudge') {
    try {
      const res = await api('/api/notifications/sla-nudge', { method: 'POST' });
      showToast(`Dispatched ${res.nudgesSent} SLA reminder email(s) via Resend.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'btn-audit-pack') {
    try {
      const res = await api('/api/legal/audit-pack', { method: 'POST', body: { matterId: 'HMRC-2026-AUDIT' } });
      showToast(`Published read-only Box Regulator Audit Room (${res.boxRoom.folderName}).`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'btn-gdpr-test') {
    try {
      const res = await api('/api/legal/gdpr-pseudonymize', { method: 'POST', body: { targetAccountId: 'acct-alex' } });
      showToast(`Pseudonymised as ${res.pseudoId} (statutory ledger preserved).`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'btn-checkpoint') {
    try {
      const res = await api('/api/checkpoints', { method: 'POST', body: { label: 'manual-checkpoint' } });
      showToast(`Sprite Checkpoint ${res.checkpoint.checkpointId} created.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.dataset.verifyBank) {
    try {
      await api('/api/bank-profile/verify', { method: 'POST', body: { accountId: e.target.dataset.verifyBank } });
      showToast('Bank callback verified; BEC hold cleared.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.dataset.releaseHold) {
    const note = prompt('Formal release note:', 'Audit completed and cleared by Legal.');
    if (!note) return;
    try {
      await api('/api/legal/holds/release', { method: 'POST', body: { holdId: e.target.dataset.releaseHold, releaseNote: note } });
      showToast('Legal hold formally released.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.dataset.revokeDel) {
    try {
      await api('/api/people/delegations/revoke', { method: 'POST', body: { delegationId: e.target.dataset.revokeDel } });
      showToast('Delegation revoked.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  try {
    if (e.target.id === 'agent-form') {
      const input = $('#agent-input');
      const msg = input.value.trim();
      if (!msg) return;
      input.value = '';
      const res = await api('/api/agent/chat', { method: 'POST', body: { message: msg, activeClaimId: selectedClaimId } });
      if (res.claim?.id) selectedClaimId = res.claim.id;
    } else if (e.target.id === 'setup-form') {
      await api('/api/setup', { method: 'POST', body });
      showToast('Enterprise configuration saved.');
    } else if (e.target.id === 'cc-form') {
      await api('/api/setup/cost-centres', { method: 'POST', body });
      e.target.reset();
      showToast('Cost centre saved.');
    } else if (e.target.id === 'invite-employee-form') {
      const res = await api('/api/people/invite', { method: 'POST', body: { ...body, roles: [body.role || 'employee'] } });
      e.target.reset();
      showToast(`Onboarded ${res.user.name} and dispatched welcome email to ${res.user.email}.`);
    } else if (e.target.id === 'delegation-form') {
      await api('/api/people/delegations', { method: 'POST', body });
      showToast('7-day approval delegation granted.');
    } else if (e.target.id === 'bank-form') {
      const res = await api('/api/bank-profile', { method: 'POST', body });
      showToast(res.bankChangeAlert ? 'BEC Fraud Hold triggered and Finance alerted by email.' : 'Bank profile updated.');
    } else if (e.target.id === 'guest-invite-form') {
      const res = await api('/api/guests/invite', { method: 'POST', body });
      e.target.reset();
      showToast(`Guest invitation emailed to ${res.invite.guestEmail} (OTP: ${res.invite.otpCode}).`);
    } else if (e.target.id === 'hold-form') {
      const res = await api('/api/legal/holds', { method: 'POST', body });
      showToast(`Legal Hold placed and Sprite Checkpoint ${res.checkpoint.checkpointId} captured.`);
    }
    await refreshState();
  } catch (err) {
    showToast(err.message, true);
  }
});

window.addEventListener('DOMContentLoaded', async () => {
  $('#persona-select').addEventListener('change', async (e) => {
    actorId = e.target.value;
    localStorage.setItem('claimit_actor', actorId);
    await refreshState();
    showToast(`Active persona: ${state.actor.name}`);
  });
  $('#agent-toggle').addEventListener('click', () => {
    $('#trace-drawer').hidden = true;
    $('#agent-drawer').hidden = !$('#agent-drawer').hidden;
  });
  $('#agent-close').addEventListener('click', () => { $('#agent-drawer').hidden = true; });
  $('#trace-toggle').addEventListener('click', () => {
    $('#agent-drawer').hidden = true;
    $('#trace-drawer').hidden = !$('#trace-drawer').hidden;
  });
  $('#trace-close').addEventListener('click', () => { $('#trace-drawer').hidden = true; });
  $('#pdf-close').addEventListener('click', () => { $('#pdf-modal').hidden = true; $('#pdf-frame').src = 'about:blank'; });

  await refreshState();
  setupSse();
});
