// claimIT Enterprise v4 — Modern Delightful Operations Console
// Starts clean (0 fake prefilled records) · 1-click Demo Dataset loader/reset ·
// Prominent "+ File New Claim" guided composer · Overview + All Claims register ·
// Deepgram Spoken Policy Explainer & Voice Concierge · Box Vault · Resend Emails · RBAC & Compliance

let state = null;
let actorId = localStorage.getItem('claimit_actor') || 'acct-alex';
let activeTab = (location.hash || '#overview').replace('#', '') || 'overview';
let selectedClaimId = null;
let claimFilter = 'all';
let composerFiles = [];
let mediaRecorder = null;
let audioChunks = [];
let voiceTargetClaimId = null;

const $ = (sel) => document.querySelector(sel);

// Uniform 1.8px Lucide-style SVG Icon Set (used across buttons, KPIs, badges & empty states)
const SVG = {
  plus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  upload: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  box: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
  mic: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/></svg>`,
  volume: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  shield: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  eye: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  check: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  send: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  file: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
  mail: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`,
  bank: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>`,
  play: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>`,
  arrowRight: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
  download: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  camera: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  external: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  userPlus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>`
};

const PAGE_TITLES = {
  overview: 'Overview',
  claims: 'All Claims',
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
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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
  el.style.background = isErr ? '#dc2626' : '#0f172a';
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4600);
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
  if (selectedClaimId && !state.claims.some(c => c.id === selectedClaimId)) {
    selectedClaimId = state.claims[0]?.id ?? null;
  } else if (!selectedClaimId && state.claims.length > 0) {
    selectedClaimId = state.claims[0].id;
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

function playSpokenAudio(res, label = 'Deepgram Aura-2') {
  if (res.audioBase64) {
    new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`).play().catch(() => {});
    showToast(`Playing ${label} (${res.mode}).`);
  } else if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(res.script);
    u.rate = 1.03;
    window.speechSynthesis.speak(u);
    showToast(`Playing ${label} explanation aloud.`);
  } else {
    showToast(res.script);
  }
}

async function explainPolicy({ question = '', category = '', ruleId = '' } = {}) {
  try {
    const res = await api('/api/policy/explain-audio', { method: 'POST', body: { question, category, ruleId } });
    playSpokenAudio(res, `Policy Guide (${res.policyVersion})`);
    $('#trace-drawer').hidden = true;
    $('#agent-drawer').hidden = false;
    await refreshState();
  } catch (err) {
    showToast(err.message, true);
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
        if (res.action === 'policy_explained') playSpokenAudio(res, 'Deepgram Policy Guide');
        else if (res.claim?.id) { selectedClaimId = res.claim.id; showToast(`Deepgram Nova-3: "${res.transcript.slice(0, 68)}"`); }
        await refreshState();
      } catch (err) { showToast(err.message, true); }
    };
    mediaRecorder.start();
    btnEl?.classList.add('recording');
    showToast('Listening... click again when finished.');
  } catch {
    const hint = targetClaimId
      ? 'Split this 60 percent UKRI grant and 40 percent engineering for our London partner workshop'
      : 'What is our client dinner limit and hotel minibar policy?';
    const spoken = prompt('Speak or type for Deepgram Nova-3 (expense, split, or policy question):', hint);
    if (spoken) {
      const res = await api('/api/agent/voice', { method: 'POST', body: { claimId: targetClaimId, transcript: spoken } });
      if (res.action === 'policy_explained') playSpokenAudio(res, 'Deepgram Policy Guide');
      else if (res.claim?.id) { selectedClaimId = res.claim.id; showToast('Deepgram voice note applied.'); }
      await refreshState();
    }
  }
}

function openNewClaimModal() {
  composerFiles = [];
  $('#new-claim-form').reset();
  $('#composer-claim-type').value = 'expense';
  $('#composer-date').value = new Date().toISOString().slice(0, 10);
  $('#composer-due-date').value = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  $('#composer-file-label').textContent = 'Drop receipt PDFs or photos here, or click to attach';
  $('#composer-cc').innerHTML = (state.costCentres || []).map(c => {
    const app = state.personas.find(p => p.id === c.primaryApproverId)?.name || c.primaryApproverId;
    return `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.name)} (Approver: ${esc(app)})</option>`;
  }).join('');
  document.querySelectorAll('.seg-opt').forEach(b => b.classList.toggle('active', b.dataset.claimType === 'expense'));
  document.querySelectorAll('.invoice-only').forEach(el => el.classList.add('hidden'));
  $('#new-claim-modal').hidden = false;
}

function openPdfModal(claimId) {
  $('#pdf-modal-title').textContent = `Evidence Packet — ${claimId}`;
  $('#pdf-modal-sub').textContent = 'Cover-indexed PDF served from persistent Fly.io Sprite NVMe storage';
  const url = `/api/claims/${encodeURIComponent(claimId)}/packet.pdf?t=${Date.now()}`;
  $('#pdf-frame').src = url;
  $('#pdf-download-link').href = url;
  $('#pdf-modal').hidden = false;
}

function renderChrome() {
  $('#rail-entity').textContent = state.entityName;
  $('#topbar-org').textContent = state.entityId;
  $('#topbar-page').textContent = PAGE_TITLES[activeTab] || 'Overview';
  $('#sprite-status-title').textContent = state.runningOnSprite ? `Sprite · ${state.spriteId}` : `Local · ${state.spriteId}`;

  const demoBtn = $('#btn-demo-toggle');
  const hasData = state.claims.length > 0 || state.demoMode;
  $('#demo-toggle-label').textContent = hasData ? 'Reset Clean Workspace' : 'Load Demo Data';
  demoBtn.className = hasData ? 'btn btn-secondary btn-sm' : 'btn btn-soft-accent btn-sm';

  const personas = state.personas || [];
  const select = $('#persona-select');
  select.innerHTML = personas.map(p =>
    `<option value="${esc(p.id)}" ${p.id === actorId ? 'selected' : ''}>${esc(p.name)} (${esc(p.roles.join(', '))})</option>`
  ).join('');
  const current = personas.find(p => p.id === actorId) || personas[0];
  if (current) $('#persona-avatar').textContent = current.name.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase();

  $('#cnt-claims').textContent = state.claims.length;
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
      ${m.connectorsUsed?.length ? `<div style="margin-top:6px;display:flex;gap:5px;flex-wrap:wrap">${m.connectorsUsed.map(c => `<span class="badge">${esc(c)}</span>`).join('')}</div>` : ''}
    </div>
  `).join('');
}

function renderTraces() {
  const traces = state.connectorTraces || [];
  $('#trace-count').textContent = traces.length;
  $('#trace-list').innerHTML = traces.length === 0
    ? '<p class="muted">No gateway requests yet. File a claim, explain a policy via Deepgram, or import from Box to inspect live zero-secret traces.</p>'
    : traces.map(t => `
      <div class="feed-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <strong>${esc(t.provider)} · ${esc(t.method)} ${t.statusCode}</strong>
          <span class="badge ${t.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${esc(t.mode)} · ${t.durationMs}ms</span>
        </div>
        <div class="mono muted" style="word-break:break-all;margin:4px 0">${esc(t.gatewayUrl)}</div>
        <div>${esc(t.summary)}</div>
        <div style="margin-top:4px;color:var(--emerald);font-size:11.5px;font-weight:600">Auth header sent by Sprite: NONE (0 keys on disk)</div>
      </div>
    `).join('');
}

// ---- Reusable Selected Claim Detail Panel ----
function renderClaimDetail(claim) {
  if (!claim) return '';
  const lines = claim.submission?.lines ?? claim.draftData?.lines ?? [];
  const total = claim.submission?.totalMinor ?? lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
  const ccy = claim.submission?.currency ?? claim.draftData?.reimbursementCurrency ?? 'GBP';
  const isOwner = claim.claimantId === actorId;
  const isEditable = ['draft', 'changesRequested'].includes(claim.status) && isOwner;
  const softEx = claim.submission?.policy?.softExceptions ?? [];

  return `
    <div class="grid-main-side" style="margin-top:16px">
      <div class="card">
        <div class="card-head">
          <div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px">
              <span class="mono" style="font-weight:600">${esc(claim.id)}</span>
              ${fmtStatusBadge(claim.status)}
              <span class="badge ${claim.forensics.tone}">${SVG.shield} Trust ${claim.forensics.trustScore}/100</span>
              ${claim.submission?.policy?.poMatch?.matched ? `<span class="badge ok">${SVG.check} ${esc(claim.submission.policy.poMatch.matchLevel)} PO Matched</span>` : ''}
            </div>
            <h2>${esc(claim.submission?.purpose || claim.draftData?.purpose)}</h2>
            <p class="muted" style="margin-top:3px">Cost Centre ${esc(claim.costCentre || 'ENG-PLAT')} · ${esc(claim.forensics.payoutEstimate)}</p>
          </div>
          <div class="mono" style="font-size:20px;font-weight:700;color:var(--ink)">${fmtMoney(total, ccy)}</div>
        </div>

        ${claim.forensics.findings?.length ? `
          <div class="notice-strip ${claim.forensics.tone}" style="margin-bottom:14px">
            <strong>Pre-Payment Forensic Shield (${claim.forensics.findings.length} signal${claim.forensics.findings.length > 1 ? 's' : ''})</strong>
            <ul style="margin:6px 0 0;padding-left:18px">${claim.forensics.findings.map(f => `<li><strong>${esc(f.title)}:</strong> ${esc(f.detail)}</li>`).join('')}</ul>
          </div>
        ` : `<div class="notice-strip ok" style="margin-bottom:14px">All 6 pre-payment forensic checks passed — authentic metadata, arithmetic verified, zero duplicates.</div>`}

        ${softEx.length ? `
          <div class="notice-strip warn" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <span><strong>Policy Exception:</strong> ${esc(softEx[0].message)}</span>
            <button type="button" class="btn btn-violet btn-sm" data-explain-rule="${esc(softEx[0].ruleId)}">${SVG.volume} Explain Rule (Deepgram)</button>
          </div>
        ` : ''}

        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Date</th><th>Merchant &amp; Description</th><th>Category</th><th class="td-right">Amount</th><th></th></tr></thead>
            <tbody>
              ${lines.map(l => `
                <tr>
                  <td class="mono">${esc(l.date)}</td>
                  <td><strong style="color:var(--ink)">${esc(l.merchant)}</strong><div class="muted">${esc(l.description)}</div>${l.exceptionReason ? `<div style="font-size:11.5px;color:var(--amber)">Note: ${esc(l.exceptionReason)}</div>` : ''}</td>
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
            ${claim.splitAllocations.map(s => `<span class="badge violet">${esc(s.code)}: ${s.percent}% (${esc(s.formatted)}) · Burn ${s.pctAfter}%</span>`).join('')}
          </div>
        ` : ''}

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)">
          ${isEditable ? `
            <button type="button" class="btn btn-primary" data-submit="${esc(claim.id)}">${SVG.send} Submit for Approval</button>
            <button type="button" class="btn btn-violet" data-voice-enrich="${esc(claim.id)}">${SVG.mic} Add Voice Context / Split</button>
            <label class="btn btn-secondary" style="cursor:pointer">${SVG.upload} Attach Receipt<input type="file" data-attach-claim="${esc(claim.id)}" accept=".pdf,image/png,image/jpeg,.txt" multiple style="display:none"></label>
          ` : `
            <button type="button" class="btn btn-violet" data-brief="${esc(claim.id)}">${SVG.volume} Play 20s Audio Brief</button>
          `}
        </div>
      </div>

      <div class="card">
        <div class="card-head compact">
          <div><h3>Evidence Packet PDF</h3><p class="muted">${claim.receipts?.length || 0} document(s) indexed</p></div>
          <button type="button" class="btn btn-secondary btn-sm" data-pdf="${esc(claim.id)}">${SVG.eye} Inspect PDF</button>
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
          <div style="display:flex;align-items:center;gap:6px;font-weight:600;margin-bottom:4px">${SVG.box} Box Vault Lifecycle</div>
          ${claim.mergedPacket?.boxFileId
            ? `<div>Archived to <span class="mono">${esc(claim.mergedPacket.boxPath || state.boxPaths.archive)}</span> (${esc(claim.mergedPacket.boxFileId)}).</div>`
            : `<div>Policy synced from <span class="mono">${esc(state.boxPaths.policy)}</span>. Approved PDF packets auto-file to <span class="mono">${esc(state.boxPaths.archive)}</span>.</div>`}
        </div>
      </div>
    </div>
  `;
}

// ---- VIEW 1: Overview (Clean Home: + File New Claim, Spoken Policy Guide & My Recent Claims) ----
function renderOverviewView() {
  const myClaims = state.claims.filter(c => c.claimantId === actorId || state.actor.roles.includes('admin') || state.actor.roles.includes('finance'));
  const recent = myClaims.slice(0, 5);
  const greenCount = state.claims.filter(c => c.forensics.lane === 'green_lane').length;
  const pendingCount = state.claims.filter(c => c.status === 'pendingApproval').length;
  const totalPipeline = state.claims.reduce((s, c) => s + (c.submission?.totalMinor ?? (c.draftData?.lines ?? []).reduce((a, l) => a + l.amountMinor, 0)), 0);

  return `
    <div class="page-head">
      <div>
        <h1>Good day, ${esc(state.actor.name.split(' ')[0])}</h1>
        <p class="sub">${esc(state.entityName)} · File claims in seconds, hear policy rules aloud, and track reimbursements.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-cobalt" id="btn-box-import">${SVG.box} Import from Box</button>
        <button type="button" class="btn btn-primary" data-open-new-claim="1">${SVG.plus} File New Claim</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div><div class="kpi-label">Active Claims</div><div class="kpi-val">${state.claims.length}</div><div class="kpi-foot">${pendingCount} pending approval</div></div>
        <span class="icon-tile indigo">${SVG.file}</span>
      </div>
      <div class="kpi-card">
        <div><div class="kpi-label">Green Lane Verified</div><div class="kpi-val" style="color:var(--emerald)">${greenCount}</div><div class="kpi-foot">Pre-payment score 90–100</div></div>
        <span class="icon-tile emerald">${SVG.shield}</span>
      </div>
      <div class="kpi-card">
        <div><div class="kpi-label">Total Pipeline</div><div class="kpi-val">${fmtMoney(totalPipeline, state.baseCurrency)}</div><div class="kpi-foot">Exact ISO 4217 minor units</div></div>
        <span class="icon-tile cobalt">${SVG.bank}</span>
      </div>
      <div class="kpi-card">
        <div><div class="kpi-label">Emails Dispatched</div><div class="kpi-val">${state.emailOutbox.length}</div><div class="kpi-foot">Zero-PII via Resend Gateway</div></div>
        <span class="icon-tile violet">${SVG.mail}</span>
      </div>
    </div>

    <!-- Deepgram Spoken Policy Explainer Card -->
    <section class="policy-spotlight">
      <div style="flex:1;min-width:260px">
        <div style="display:flex;align-items:center;gap:10px">
          <span class="icon-tile violet">${SVG.volume}</span>
          <div>
            <h3>Spoken Policy Advisor (Deepgram + Pinecone + Box ${esc(state.policy.policyVersion)})</h3>
            <p class="muted">Click any topic or tap the mic to hear the exact policy cap, GL code, and approval rules read aloud before you spend.</p>
          </div>
        </div>
        <div class="policy-chips">
          <button type="button" class="chip-btn" data-explain-q="Explain hotel lodging limit and minibar rules">${SVG.play} Hotel &amp; Minibar Limit</button>
          <button type="button" class="chip-btn" data-explain-q="Explain client dinner limit and UK Bribery Act attendee rules">${SVG.play} Client Dinner &amp; Hospitality</button>
          <button type="button" class="chip-btn" data-explain-q="Explain rail transport and Heathrow Express policy">${SVG.play} Rail &amp; Transport</button>
          <button type="button" class="chip-btn" data-explain-q="Explain supplier invoice 3-way PO matching requirements">${SVG.play} Supplier 3-Way PO</button>
        </div>
      </div>
      <button type="button" class="btn btn-violet" id="btn-overview-voice">${SVG.mic} Ask by Voice</button>
    </section>

    <!-- My Recent Claims List (Clean Empty State when zero prefilled data!) -->
    ${recent.length === 0 ? `
      <div class="empty-state">
        <div class="empty-icon">${SVG.file}</div>
        <h2>No claims filed yet</h2>
        <p>Start fresh by filing a new expense or supplier invoice, pulling receipts from Box <span class="mono">${esc(state.boxPaths.inbox)}</span>, or load the end-to-end demo dataset to walk through approvals, voice briefs, and BACS/SEPA payouts.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary" data-open-new-claim="1">${SVG.plus} File New Claim</button>
          <button type="button" class="btn btn-cobalt" id="btn-empty-box">${SVG.box} Import from Box</button>
          <button type="button" class="btn btn-soft-accent" id="btn-empty-demo">${SVG.play} Load End-to-End Demo</button>
        </div>
      </div>
    ` : `
      <div class="card">
        <div class="card-head compact">
          <div><h2>My Recent Claims</h2><p class="muted">Click any claim to inspect receipts, forensic trust score, and merged PDF evidence.</p></div>
          <a href="#claims" data-tab="claims" class="btn btn-secondary btn-sm">See All Claims ${SVG.arrowRight}</a>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Reference</th><th>Purpose</th><th>Cost Centre</th><th>Forensics</th><th>Status</th><th class="td-right">Total</th></tr></thead>
            <tbody>
              ${recent.map(c => {
                const cLines = c.submission?.lines ?? c.draftData?.lines ?? [];
                const cTot = c.submission?.totalMinor ?? cLines.reduce((s, l) => s + l.amountMinor, 0);
                const cCcy = c.submission?.currency ?? c.draftData?.reimbursementCurrency ?? 'GBP';
                return `
                  <tr class="selectable" data-open-claim-detail="${esc(c.id)}">
                    <td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.id)}</td>
                    <td style="font-weight:500;color:var(--ink)">${esc(c.submission?.purpose || c.draftData?.purpose)}</td>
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
    `}
  `;
}

// ---- VIEW 2: All Claims (Dedicated Side-Panel Register + Quick Dropzone + Detail Panel) ----
function renderClaimsView() {
  const filtered = state.claims.filter(c => claimFilter === 'all' ? true : c.status === claimFilter);
  const claim = filtered.find(c => c.id === selectedClaimId) || filtered[0] || null;

  return `
    <div class="page-head">
      <div>
        <h1>All Claims</h1>
        <p class="sub">Complete register of employee expenses, supplier invoices, and external guest reimbursements.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="btn-fraud-demo">${SVG.shield} Run Forensic Stress-Test</button>
        <button type="button" class="btn btn-cobalt" id="btn-box-import">${SVG.box} Import from Box</button>
        <button type="button" class="btn btn-primary" data-open-new-claim="1">${SVG.plus} File New Claim</button>
      </div>
    </div>

    <div class="card" style="padding:14px 16px;margin-bottom:16px">
      <label class="dropzone" id="quick-dropzone">
        <input type="file" id="quick-file-input" accept=".pdf,image/png,image/jpeg,.txt" multiple>
        <div class="dropzone-left">
          <span class="icon-tile emerald">${SVG.upload}</span>
          <div>
            <div style="font-weight:600;font-size:13.5px">Quick-drop receipt PDFs or photos to auto-draft a claim</div>
            <div class="muted">Inspects real PDF metadata, runs 6-signal Forensic Shield, and merges into one indexed PDF.</div>
          </div>
        </div>
        <span class="btn btn-secondary btn-sm">Browse Files</span>
      </label>
    </div>

    <div class="card">
      <div class="card-head compact">
        <div class="filter-bar">
          ${[['all', 'All'], ['draft', 'Drafts'], ['pendingApproval', 'Pending Approval'], ['approved', 'Approved'], ['batchReserved', 'Batch Sealed']].map(([k, lbl]) => `
            <button type="button" class="filter-pill ${claimFilter === k ? 'active' : ''}" data-filter="${k}">${lbl}</button>
          `).join('')}
        </div>
        <span class="muted">${filtered.length} claim(s)</span>
      </div>

      ${filtered.length === 0 ? `
        <div style="text-align:center;padding:32px 16px">
          <p class="muted" style="margin-bottom:14px">No claims match this filter yet.</p>
          <button type="button" class="btn btn-primary btn-sm" data-open-new-claim="1">${SVG.plus} File New Claim</button>
        </div>
      ` : `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Reference</th><th>Purpose</th><th>Claimant</th><th>Cost Centre</th><th>Trust</th><th>Status</th><th class="td-right">Total</th></tr></thead>
            <tbody>
              ${filtered.map(c => {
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
      `}
    </div>

    ${renderClaimDetail(claim)}
  `;
}

// ---- VIEW 3: Approvals ----
function renderApprovalsView() {
  const pending = state.claims.filter(c => c.status === 'pendingApproval');
  const isApprover = state.actor.roles.includes('approver');
  return `
    <div class="page-head">
      <div><h1>Approval Queue</h1><p class="sub">Exception-first review with 20s Deepgram Audio Briefs, Separation of Duties, and automatic Box archival.</p></div>
      <div class="page-actions"><button type="button" class="btn btn-secondary" id="btn-sla-nudge">${SVG.mail} Send 48h SLA Reminders</button></div>
    </div>
    ${!isApprover ? `<div class="notice-strip warn" style="margin-bottom:16px">Signed in as <strong>${esc(state.actor.name)}</strong>. Switch persona to <strong>Samira Patel</strong> or <strong>Maya Chen</strong> to decide pending claims.</div>` : ''}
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
                  <td><strong style="color:var(--ink)">${esc(c.submission?.purpose)}</strong><div class="muted">${esc(c.costCentre)} · Exceptions: ${c.submission?.policy?.softExceptions?.length || 0}</div></td>
                  <td><span class="badge ${c.forensics.tone}">${c.forensics.trustScore}/100</span></td>
                  <td class="td-right mono" style="font-weight:600;color:var(--ink)">${fmtMoney(c.submission?.totalMinor, c.submission?.currency)}</td>
                  <td class="td-right">
                    <div style="display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                      <button type="button" class="btn btn-violet btn-sm" data-brief="${esc(c.id)}">${SVG.volume} Audio Brief</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-pdf="${esc(c.id)}">${SVG.eye} PDF</button>
                      ${canDecide ? `<button type="button" class="btn btn-primary btn-sm" data-decide="${esc(c.id)}" data-decision="approve">${SVG.check} Approve</button><button type="button" class="btn btn-danger btn-sm" data-decide="${esc(c.id)}" data-decision="requestChanges">Return</button>` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="6" class="muted" style="text-align:center;padding:28px">Zero claims awaiting approval.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ---- VIEW 4: Payouts & Batches ----
function renderPayoutsView() {
  const approved = state.claims.filter(c => c.status === 'approved');
  const isFinance = state.actor.roles.includes('finance');
  const allBanks = Object.values(state.bankProfiles || {});
  return `
    <div class="page-head">
      <div><h1>Payouts, Batches &amp; Bank Security</h1><p class="sub">Atomic batch sealing with automatic Fly.io Sprite Checkpoints, BACS/SEPA XML exports, and BEC fraud shield.</p></div>
      <div class="page-actions"><button type="button" id="btn-create-batch" class="btn btn-primary" ${!isFinance || !approved.length ? 'disabled' : ''}>${SVG.bank} Seal GBP Batch (${approved.length} Ready)</button></div>
    </div>
    ${!isFinance ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Marcus Sterling (Finance Controller)</strong> to seal payout batches &amp; download bank files.</div>` : ''}
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Sealed Payout Batches</h2><p class="muted">Formula-safe ERP CSV, UK BACS, and SEPA ISO 20022 pain.001 XML.</p></div></div>
        ${(state.batches || []).length ? state.batches.map(b => `
          <div class="check-row" style="flex-direction:column;align-items:stretch;margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center"><strong class="mono" style="color:var(--ink)">${esc(b.batchId)}</strong><strong class="mono">${fmtMoney(b.totalMinor, b.payoutCurrency)}</strong></div>
            <div class="muted">${b.claimIds.length} claim(s) · Checkpoint <span class="mono">${esc(b.checkpointId)}</span> · Remittance emails sent</div>
            <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
              <a class="btn btn-secondary btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/csv?actorId=${encodeURIComponent(actorId)}">${SVG.download} ERP CSV</a>
              <a class="btn btn-secondary btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/bacs?actorId=${encodeURIComponent(actorId)}">${SVG.download} UK BACS</a>
              <a class="btn btn-secondary btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/sepa?actorId=${encodeURIComponent(actorId)}">${SVG.download} SEPA XML</a>
            </div>
          </div>
        `).join('') : '<p class="muted">No batches sealed yet.</p>'}
      </div>
      <div class="card">
        <div class="card-head compact"><div><h2>Bank Profiles &amp; BEC Fraud Shield</h2><p class="muted">Modifying verified bank details triggers an automatic BEC hold and emails Finance.</p></div></div>
        <div class="checklist" style="margin-bottom:14px">
          ${allBanks.map(b => `
            <div class="check-row">
              <div><strong style="color:var(--ink)">${esc(b.legalName)}</strong><div class="mono muted">${esc(b.maskedSummary)}</div></div>
              <div style="display:flex;gap:6px;align-items:center">
                ${b.bankChangeAlert ? `<span class="badge danger">BEC Hold</span>${isFinance ? `<button type="button" class="btn btn-primary btn-sm" data-verify-bank="${esc(b.accountId)}">${SVG.check} Verify</button>` : ''}` : `<span class="badge ok">${SVG.check} Verified</span>`}
              </div>
            </div>
          `).join('')}
        </div>
        <form id="bank-form" class="form-grid" style="padding-top:12px;border-top:1px solid var(--line)">
          <div class="field"><label>Legal Name</label><input name="legalName" value="${esc(state.actor.name)}" required></div>
          <div class="field"><label>Email</label><input name="email" value="${esc(state.actor.email)}" required></div>
          <div class="field"><label>UK Sort Code</label><input name="sortCode" class="mono" value="20-45-99" required></div>
          <div class="field"><label>UK Account Number</label><input name="accountNumber" class="mono" value="88124409" required></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-secondary btn-sm">${SVG.shield} Update My Bank Details</button></div>
        </form>
      </div>
    </div>
  `;
}

// ---- VIEW 5: External Guests ----
function renderGuestsView() {
  const canInvite = state.actor.roles.includes('approver') || state.actor.roles.includes('admin');
  return `
    <div class="page-head"><div><h1>Zero-Seat External Guests</h1><p class="sub">Invite visiting speakers or contractors via Magic Link + 6-digit Email OTP — no corporate licenses required.</p></div></div>
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Issue Guest Invitation</h2><p class="muted">Sends a SafeLinks-safe Magic Link and 6-digit OTP email via Resend.</p></div></div>
        <form id="guest-invite-form" class="form-grid">
          <div class="field"><label>Guest Full Name</label><input name="guestName" placeholder="Dr. Henrik Lind" required></div>
          <div class="field"><label>Guest Email</label><input name="guestEmail" type="email" placeholder="h.lind@eth.ch" required></div>
          <div class="field"><label>Event / Engagement</label><input name="eventName" placeholder="AI Symposium Keynote" required></div>
          <div class="field"><label>Cost Centre</label><select name="costCentre">${state.costCentres.map(c => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-primary" ${!canInvite ? 'disabled' : ''}>${SVG.mail} Send Guest Invite &amp; OTP</button></div>
        </form>
      </div>
      <div class="card">
        <div class="card-head compact"><div><h2>Active Guest Invitations</h2><p class="muted">Guests upload receipts and validate IBAN/BACS/ACH bank details directly.</p></div></div>
        ${(state.guestInvitations || []).length === 0 ? '<p class="muted">No external guests invited yet. Use the form on the left to send an OTP invitation.</p>' : `
          <div class="table-wrap"><table class="data-table">
            <thead><tr><th>Guest</th><th>Event</th><th>OTP</th><th>Status</th><th class="td-right">Portal</th></tr></thead>
            <tbody>${state.guestInvitations.map(g => `
              <tr>
                <td><strong style="color:var(--ink)">${esc(g.guestName)}</strong><div class="muted">${esc(g.guestEmail)}</div></td>
                <td>${esc(g.eventName)}</td><td class="mono">${esc(g.otpCode)}</td>
                <td><span class="badge ${g.status === 'submitted' ? 'ok' : 'info'}">${esc(g.status)}</span></td>
                <td class="td-right"><a class="btn btn-secondary btn-sm" href="/guest/${encodeURIComponent(g.token)}" target="_blank">Open ${SVG.external}</a></td>
              </tr>`).join('')}</tbody>
          </table></div>
        `}
      </div>
    </div>
  `;
}

// ---- VIEW 6: People & RBAC ----
function renderPeopleView() {
  const isAdmin = state.actor.roles.includes('admin');
  return `
    <div class="page-head"><div><h1>People, Onboarding &amp; RBAC</h1><p class="sub">Least-privilege role matrix, automated onboarding welcome emails, and time-bounded OOO delegations.</p></div></div>
    ${!isAdmin ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Marcus Sterling</strong> or <strong>Elena Vance (Admin)</strong> to provision users or delegations.</div>` : ''}
    <div class="card">
      <div class="card-head compact"><div><h2>Corporate Directory (${state.personas.length} users)</h2><p class="muted">Separation of Duties enforced server-side.</p></div></div>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Cost Centre</th><th>Roles</th></tr></thead>
        <tbody>${state.personas.map(p => `<tr><td><strong style="color:var(--ink)">${esc(p.name)}</strong><div class="muted">${esc(p.title || '')}</div></td><td class="mono">${esc(p.email)}</td><td>${esc(p.department)}</td><td class="mono">${esc(p.costCentre)}</td><td>${p.roles.map(r => `<span class="badge">${esc(r)}</span>`).join(' ')}</td></tr>`).join('')}</tbody>
      </table></div>
    </div>
    <div class="grid-2" style="margin-top:16px">
      <div class="card">
        <div class="card-head compact"><div><h2>Onboard New Employee</h2><p class="muted">Provisions RBAC roles and sends Welcome Email via Resend.</p></div></div>
        <form id="invite-employee-form" class="form-grid">
          <div class="field"><label>Full Name</label><input name="name" placeholder="Jordan Taylor" required></div>
          <div class="field"><label>Corporate Email</label><input name="email" type="email" placeholder="jordan.taylor@acme-enterprise.io" required></div>
          <div class="field"><label>Department</label><input name="department" value="Platform Engineering" required></div>
          <div class="field"><label>Role</label><select name="role"><option value="employee">Employee</option><option value="approver">Approver</option><option value="finance">Finance Controller</option><option value="auditor">Auditor</option><option value="legal">Legal Counsel</option></select></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-primary" ${!isAdmin ? 'disabled' : ''}>${SVG.userPlus} Provision &amp; Send Welcome Email</button></div>
        </form>
      </div>
      <div class="card">
        <div class="card-head compact"><div><h2>OOO Approver Delegations</h2><p class="muted">Time-bounded 7-day approval coverage.</p></div></div>
        <form id="delegation-form" class="form-grid">
          <div class="field"><label>Delegating Approver</label><select name="fromAccountId">${state.personas.filter(p => p.roles.includes('approver')).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Delegate</label><select name="delegateId">${state.personas.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-secondary" ${!isAdmin ? 'disabled' : ''}>Grant 7-Day Coverage</button></div>
        </form>
        <div class="checklist" style="margin-top:12px">
          ${(state.delegations || []).map(d => `<div class="check-row"><span><strong>${esc(d.delegationId)}</strong> · ${esc(d.fromAccountId)} → ${esc(d.delegateId)} (${d.revoked ? 'Revoked' : 'Active'})</span>${!d.revoked && isAdmin ? `<button type="button" class="btn btn-danger btn-sm" data-revoke-del="${esc(d.delegationId)}">Revoke</button>` : ''}</div>`).join('') || '<p class="muted">No active delegations.</p>'}
        </div>
      </div>
    </div>
  `;
}

// ---- VIEW 7: Compliance, Email Outbox, Enterprise Setup & Connectors ----
function renderComplianceView() {
  const isLegal = state.actor.roles.includes('legal') || state.actor.roles.includes('admin');
  return `
    <div class="page-head">
      <div><h1>Compliance, Legal Holds &amp; Audit</h1><p class="sub">Retention (${esc(state.retentionCode)}), UKBA/FCPA screening, GDPR Art. 17 controls, and Box Regulator Audit Rooms.</p></div>
      <div class="page-actions"><button type="button" id="btn-audit-pack" class="btn btn-cobalt" ${!isLegal ? 'disabled' : ''}>${SVG.box} Publish Box Regulator Audit Room</button></div>
    </div>
    ${!isLegal ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Elena Vance (General Counsel)</strong> to manage Legal Holds &amp; Audit Rooms.</div>` : ''}
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Legal Hold Preservation</h2><p class="muted">Triggers a Sprite Checkpoint and strictly blocks GDPR Art. 17 erasure.</p></div></div>
        <form id="hold-form" class="form-grid">
          <div class="field"><label>Matter ID</label><input name="matterId" value="HMRC-2026-Q4" required></div>
          <div class="field"><label>Custodian Account ID</label><input name="targetId" class="mono" value="acct-alex" required></div>
          <div class="field" style="grid-column:1/-1"><label>Legal Basis</label><input name="reason" value="Statutory Q4 UKRI Grant & VAT Audit" required></div>
          <div style="grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap">
            <button type="submit" class="btn btn-primary btn-sm" ${!isLegal ? 'disabled' : ''}>${SVG.shield} Place Legal Hold</button>
            <button type="button" id="btn-gdpr-test" class="btn btn-danger btn-sm" ${!isLegal ? 'disabled' : ''}>Run GDPR Art. 17 Erasure</button>
          </div>
        </form>
        <div class="checklist" style="margin-top:14px">
          ${(state.legalHolds || []).map(h => `<div class="check-row"><div><strong class="mono">${esc(h.holdId)} (${esc(h.matterId)})</strong> <span class="badge ${h.status === 'active' ? 'warn' : 'ok'}">${esc(h.status)}</span><div class="muted">${esc(h.targetId)} — ${esc(h.reason)}</div></div>${h.status === 'active' && isLegal ? `<button type="button" class="btn btn-secondary btn-sm" data-release-hold="${esc(h.holdId)}">Release</button>` : ''}</div>`).join('') || '<p class="muted">No active legal holds.</p>'}
        </div>
      </div>
      <div class="card">
        <div class="card-head compact"><div><h2>UKBA / FCPA Hospitality Register</h2><p class="muted">Screens meals &amp; hospitality above GBP 75.00.</p></div></div>
        <div class="checklist">${(state.antiBriberyFindings || []).map(f => `<div class="check-row"><div><strong class="mono">${esc(f.claimId)}</strong> · ${esc(f.amountFormatted)}<div class="muted">${esc(f.detail)}</div></div><span class="badge ${f.riskLevel === 'high' ? 'danger' : 'warn'}">${esc(f.riskLevel)}</span></div>`).join('') || '<p class="muted">No hospitality disclosures flagged.</p>'}</div>
        ${(state.boxAuditRooms || []).length ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)"><h3 style="margin-bottom:8px">Box Regulator Audit Rooms</h3>${state.boxAuditRooms.map(r => `<div class="check-row"><div><strong>${esc(r.folderName)}</strong><div class="mono muted">${esc(r.shareUrl)}</div></div><span class="badge ok">Read-Only</span></div>`).join('')}</div>` : ''}
      </div>
    </div>
  `;
}

function renderNotificationsView() {
  return `
    <div class="page-head">
      <div><h1>Transactional Email Outbox</h1><p class="sub">Zero-PII lifecycle emails dispatched via Fly.io's Resend Connector (<span class="mono">${esc(state.fromEmail)}</span>).</p></div>
      <div class="page-actions"><button type="button" class="btn btn-secondary" id="btn-sla-nudge">${SVG.mail} Trigger 48h SLA Reminder</button></div>
    </div>
    <div class="card">
      ${(state.emailOutbox || []).length === 0 ? '<p class="muted" style="text-align:center;padding:24px">No emails dispatched yet. Onboard a user, submit a claim, or invite an external guest to see live transactional emails here.</p>' : `
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Template</th><th>Recipient</th><th>Subject &amp; Preview</th><th>Transport</th></tr></thead>
          <tbody>${state.emailOutbox.map(e => `<tr><td><span class="badge">${esc(e.template)}</span></td><td class="mono">${esc(e.to)}</td><td><strong style="color:var(--ink)">${esc(e.subject)}</strong><div class="muted">${esc(e.preview)}</div></td><td><span class="badge ${e.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${esc(e.mode)}</span></td></tr>`).join('')}</tbody>
        </table></div>
      `}
    </div>
  `;
}

function renderSetupView() {
  const isAdmin = state.actor.roles.includes('admin');
  const r = state.readiness;
  return `
    <div class="page-head">
      <div><h1>Enterprise Setup &amp; Go-Live Readiness</h1><p class="sub">Configure legal entity, statutory retention, Box paths, transactional email sender, and cost centres.</p></div>
      <span class="badge ${r.percent === 100 ? 'ok' : 'warn'}">${SVG.check} Readiness: ${r.passed}/${r.total} (${r.percent}%)</span>
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Entity, Retention &amp; Box Vault</h2><p class="muted">Persisted on your Fly.io Sprite SQLite volume.</p></div></div>
        <form id="setup-form" class="form-grid">
          <div class="field"><label>Legal Entity Name</label><input name="entityName" value="${esc(state.entityName)}" required></div>
          <div class="field"><label>Base Currency</label><select name="baseCurrency">${['GBP', 'EUR', 'USD'].map(c => `<option value="${c}" ${state.baseCurrency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div class="field"><label>Statutory Retention Regime</label><select name="retentionCode">${Object.values(state.retentionPresets || {}).map(p => `<option value="${esc(p.code)}" ${state.retentionCode === p.code ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></div>
          <div class="field"><label>Sender Email (Resend)</label><input name="fromEmail" class="mono" value="${esc(state.fromEmail)}" required></div>
          <div class="field"><label>Box Dropzone Path</label><input name="boxInboxPath" class="mono" value="${esc(state.boxPaths.inbox)}" required></div>
          <div class="field"><label>Box Archive Path</label><input name="boxArchivePath" class="mono" value="${esc(state.boxPaths.archive)}" required></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-primary" ${!isAdmin ? 'disabled' : ''}>${SVG.check} Save Configuration</button></div>
        </form>
      </div>
      <div class="card">
        <div class="card-head compact"><div><h2>Go-Live Readiness Checklist</h2><p class="muted">Evaluated continuously against tenant state.</p></div></div>
        <div class="checklist">${r.checks.map(ch => `<div class="check-row"><span>${esc(ch.label)}</span><span class="badge ${ch.ok ? 'ok' : 'warn'}">${ch.ok ? 'Pass' : 'Action Needed'}</span></div>`).join('')}</div>
      </div>
    </div>
    <div class="card" style="margin-top:16px">
      <div class="card-head compact"><div><h2>Cost Centres &amp; Independent Approver Chains</h2><p class="muted">Automatic backup failover when primary approver is the claimant.</p></div></div>
      <div class="table-wrap" style="margin-bottom:14px"><table class="data-table">
        <thead><tr><th>Code</th><th>Department</th><th>Primary Approver</th><th>Backup Approver</th><th>SLA</th></tr></thead>
        <tbody>${state.costCentres.map(c => `<tr><td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.code)}</td><td>${esc(c.name)}</td><td>${esc(state.personas.find(p => p.id === c.primaryApproverId)?.name || c.primaryApproverId)}</td><td>${esc(state.personas.find(p => p.id === c.backupApproverId)?.name || c.backupApproverId)}</td><td class="mono">${c.slaHours}h</td></tr>`).join('')}</tbody>
      </table></div>
      <form id="cc-form" class="form-grid">
        <div class="field"><label>Cost Centre Code</label><input name="code" class="mono" placeholder="FIN-EU" required></div>
        <div class="field"><label>Display Name</label><input name="name" placeholder="Europe Finance" required></div>
        <div class="field"><label>Primary Approver</label><select name="primaryApproverId">${state.personas.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Backup Approver (Must Differ)</label><select name="backupApproverId">${state.personas.slice().reverse().map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
        <div style="grid-column:1/-1"><button type="submit" class="btn btn-secondary" ${!isAdmin ? 'disabled' : ''}>${SVG.plus} Add Cost Centre</button></div>
      </form>
    </div>
  `;
}

function renderConnectorsView() {
  return `
    <div class="page-head">
      <div><h1>Fly.io Sprite &amp; Zero-Secret Connectors</h1><p class="sub">Persistent microVM <span class="mono">${esc(state.spriteId)}</span> (${state.runningOnSprite ? 'Live Fly.io Sprite' : 'Local Preview'}) · <strong>0 raw API keys on compute</strong>.</p></div>
      <div class="page-actions"><button type="button" id="btn-checkpoint" class="btn btn-secondary">${SVG.camera} Create Sprite Checkpoint</button></div>
    </div>
    <div class="grid-3">
      ${(state.connectors || []).map(c => `
        <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><strong style="color:var(--ink)">${esc(c.displayName)}</strong><span class="badge ${c.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${c.mode === 'LIVE_GATEWAY' ? 'Live Gateway' : 'Sandbox'}</span></div>
            <div class="muted" style="margin-top:2px;font-size:11.5px">${esc(c.category)} · ${esc(c.authKind || 'Gateway')}</div>
            <p class="muted" style="margin-top:8px">${esc(c.role)}</p>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding-top:10px;border-top:1px solid var(--line)">
            <span class="mono muted" style="font-size:11px">0 keys on disk</span>
            ${c.mode !== 'LIVE_GATEWAY' && c.setupUrl ? `<a class="btn btn-secondary btn-sm" href="${esc(c.setupUrl)}" target="_blank" rel="noopener">Connect ${SVG.external}</a>` : `<span class="badge ok">${SVG.check} Live</span>`}
          </div>
        </div>
      `).join('')}
    </div>
    <div class="grid-2" style="margin-top:16px">
      <div class="card">
        <div class="card-head compact"><div><h2>Modular Agent Skills</h2><p class="muted">Composable skills orchestrated by the Sprite Agent.</p></div></div>
        <div class="checklist">${(state.skills || []).map(s => `<div class="check-row"><div><strong style="color:var(--ink)">${esc(s.name)}</strong><div class="muted">${esc(s.description)}</div></div><span class="mono badge">${esc(s.id)}</span></div>`).join('')}</div>
      </div>
      <div class="card">
        <div class="card-head compact"><div><h2>Sprite Whole-Disk Checkpoints</h2><p class="muted">Instant filesystem snapshots before batch closures &amp; legal holds.</p></div></div>
        <div class="checklist">${(state.checkpoints || []).map(cp => `<div class="check-row"><div><strong class="mono" style="color:var(--ink)">${esc(cp.checkpointId)}</strong><div class="muted">${esc(cp.triggerReason)}</div></div><span class="badge info">${esc(cp.mode)}</span></div>`).join('') || '<p class="muted">No checkpoints recorded yet.</p>'}</div>
      </div>
    </div>
  `;
}

function renderScreen() {
  const el = $('#screen');
  if (activeTab === 'claims') el.innerHTML = renderClaimsView();
  else if (activeTab === 'approvals') el.innerHTML = renderApprovalsView();
  else if (activeTab === 'payouts') el.innerHTML = renderPayoutsView();
  else if (activeTab === 'guests') el.innerHTML = renderGuestsView();
  else if (activeTab === 'people') el.innerHTML = renderPeopleView();
  else if (activeTab === 'compliance') el.innerHTML = renderComplianceView();
  else if (activeTab === 'notifications') el.innerHTML = renderNotificationsView();
  else if (activeTab === 'setup') el.innerHTML = renderSetupView();
  else if (activeTab === 'connectors') el.innerHTML = renderConnectorsView();
  else el.innerHTML = renderOverviewView();

  const qdz = $('#quick-dropzone');
  const qfi = $('#quick-file-input');
  if (qdz && qfi) {
    const uploadQuick = async (files) => {
      const arr = Array.from(files || []);
      if (!arr.length) return;
      showToast(`Processing ${arr.length} uploaded file(s)...`);
      try {
        const payloadFiles = [];
        for (const f of arr) payloadFiles.push({ filename: f.name, mimeType: f.type || 'application/pdf', base64Data: await fileToBase64(f) });
        const res = await api('/api/claims/upload', { method: 'POST', body: { files: payloadFiles } });
        selectedClaimId = res.claim.id;
        showToast(`Drafted ${res.claim.id} (Trust Score ${res.claim.forensics.trustScore}/100).`);
        await refreshState();
      } catch (err) { showToast(err.message, true); }
    };
    qfi.addEventListener('change', (e) => uploadQuick(e.target.files));
    qdz.addEventListener('dragover', (e) => { e.preventDefault(); qdz.classList.add('dragover'); });
    qdz.addEventListener('dragleave', () => qdz.classList.remove('dragover'));
    qdz.addEventListener('drop', (e) => { e.preventDefault(); qdz.classList.remove('dragover'); uploadQuick(e.dataTransfer.files); });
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
  if (attach && attach.files?.length) {
    const payloadFiles = [];
    for (const f of Array.from(attach.files)) payloadFiles.push({ filename: f.name, mimeType: f.type || 'application/pdf', base64Data: await fileToBase64(f) });
    try {
      await api('/api/claims/upload', { method: 'POST', body: { claimId: attach.dataset.attachClaim, files: payloadFiles } });
      showToast('Receipt attached and Evidence Packet updated.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  }
});

document.addEventListener('click', async (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { e.preventDefault(); activeTab = tab.dataset.tab; location.hash = activeTab; renderAll(); return; }

  if (e.target.closest('#btn-open-new-claim') || e.target.closest('[data-open-new-claim]')) { openNewClaimModal(); return; }

  const openDetail = e.target.closest('[data-open-claim-detail]');
  if (openDetail) {
    selectedClaimId = openDetail.dataset.openClaimDetail;
    activeTab = 'claims';
    location.hash = 'claims';
    renderAll();
    return;
  }

  const selClaim = e.target.closest('[data-select-claim]');
  if (selClaim) { selectedClaimId = selClaim.dataset.selectClaim; renderScreen(); return; }

  const filt = e.target.closest('[data-filter]');
  if (filt) { claimFilter = filt.dataset.filter; renderScreen(); return; }

  const segType = e.target.closest('[data-claim-type]');
  if (segType) {
    const t = segType.dataset.claimType;
    $('#composer-claim-type').value = t;
    document.querySelectorAll('.seg-opt').forEach(b => b.classList.toggle('active', b.dataset.claimType === t));
    document.querySelectorAll('.invoice-only').forEach(el => el.classList.toggle('hidden', t !== 'invoice'));
    return;
  }

  const explainQ = e.target.closest('[data-explain-q]');
  if (explainQ) { await explainPolicy({ question: explainQ.dataset.explainQ }); return; }

  const explainRule = e.target.closest('[data-explain-rule]');
  if (explainRule) { await explainPolicy({ ruleId: explainRule.dataset.explainRule }); return; }

  if (e.target.closest('#btn-composer-explain-policy')) {
    await explainPolicy({ category: $('#composer-category').value });
    return;
  }

  if (e.target.closest('#btn-demo-toggle') || e.target.closest('#btn-empty-demo')) {
    const hasData = state.claims.length > 0 || state.demoMode;
    try {
      if (hasData && e.target.closest('#btn-demo-toggle')) {
        await api('/api/demo/reset', { method: 'POST' });
        selectedClaimId = null;
        showToast('Workspace reset to clean zero-record state.');
      } else {
        await api('/api/demo/load', { method: 'POST' });
        showToast('End-to-end demo dataset loaded (CLM-101, INV-204 & Guest Invite).');
      }
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-box-import') || e.target.closest('#btn-empty-box')) {
    try {
      const res = await api('/api/connectors/box/ingest', { method: 'POST' });
      selectedClaimId = res.claim.id;
      activeTab = 'claims'; location.hash = 'claims';
      showToast(`Imported ${res.ingested} receipts from Box into ${res.claim.id}.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-fraud-demo')) {
    try {
      const res = await api('/api/claims/fraud-stress-test', { method: 'POST' });
      selectedClaimId = res.claim.id;
      showToast(`Forensic Shield flagged ${res.claim.forensics.findings.length} risks on ${res.claim.id}.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-drawer-voice-demo')) {
    try {
      const res = await api('/api/agent/voice', { method: 'POST', body: { transcript: 'I paid 68 pounds 50 at Dishoom Edinburgh for a client dinner with Samira Patel, split 60 percent UKRI grant and 40 percent engineering.' } });
      selectedClaimId = res.claim.id; activeTab = 'claims';
      showToast(`Deepgram Nova-3 drafted ${res.claim.id} with 60/40 grant split.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-drawer-mic') || e.target.closest('#btn-overview-voice')) {
    await startOrStopVoice(e.target.closest('button'), activeTab === 'claims' ? selectedClaimId : null);
    return;
  }

  const voiceEnrich = e.target.closest('[data-voice-enrich]');
  if (voiceEnrich) { await startOrStopVoice(voiceEnrich, voiceEnrich.dataset.voiceEnrich); return; }

  const pdfBtn = e.target.closest('[data-pdf]');
  if (pdfBtn) { openPdfModal(pdfBtn.dataset.pdf); return; }

  const briefBtn = e.target.closest('[data-brief]');
  if (briefBtn) {
    try { playSpokenAudio(await api(`/api/claims/${encodeURIComponent(briefBtn.dataset.brief)}/brief-audio`, { method: 'POST' }), 'Approval Brief'); await refreshState(); }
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
      showToast('Line item updated.'); await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const reorderBtn = e.target.closest('[data-reorder]');
  if (reorderBtn) {
    try {
      await api(`/api/claims/${encodeURIComponent(reorderBtn.dataset.reorder)}/reorder`, { method: 'POST', body: { fromIndex: Number(reorderBtn.dataset.from), toIndex: Number(reorderBtn.dataset.to) } });
      showToast('Reordered Evidence Packet PDF.'); await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const subBtn = e.target.closest('[data-submit]');
  if (subBtn) {
    try { await api(`/api/claims/${encodeURIComponent(subBtn.dataset.submit)}/submit`, { method: 'POST', body: {} }); showToast('Claim submitted & approver email dispatched.'); await refreshState(); }
    catch (err) { showToast(err.message, true); }
    return;
  }

  const decBtn = e.target.closest('[data-decide]');
  if (decBtn) {
    try {
      const decision = decBtn.dataset.decision;
      await api(`/api/claims/${encodeURIComponent(decBtn.dataset.decide)}/decide`, { method: 'POST', body: { decision, reason: decision === 'approve' ? 'Approved via claimIT' : 'Clarification requested.', acknowledgeExceptions: true } });
      showToast(decision === 'approve' ? 'Approved, filed to Box & claimant notified.' : 'Returned for revision.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-composer-draft')) { await submitNewClaimForm(false); return; }
  if (e.target.closest('#btn-create-batch')) {
    try { const res = await api('/api/finance/batch', { method: 'POST', body: { payoutCurrency: 'GBP' } }); showToast(`Batch ${res.batch.batchId} sealed + Checkpoint ${res.checkpoint.checkpointId}.`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.closest('#btn-sla-nudge')) {
    try { const res = await api('/api/notifications/sla-nudge', { method: 'POST' }); showToast(`Dispatched ${res.nudgesSent} SLA reminder(s) via Resend.`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.closest('#btn-audit-pack')) {
    try { const res = await api('/api/legal/audit-pack', { method: 'POST', body: { matterId: 'HMRC-2026-AUDIT' } }); showToast(`Published Box Audit Room (${res.boxRoom.folderName}).`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.closest('#btn-gdpr-test')) {
    try { const res = await api('/api/legal/gdpr-pseudonymize', { method: 'POST', body: { targetAccountId: 'acct-alex' } }); showToast(`Pseudonymised as ${res.pseudoId}.`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.closest('#btn-checkpoint')) {
    try { const res = await api('/api/checkpoints', { method: 'POST', body: { label: 'manual-checkpoint' } }); showToast(`Sprite Checkpoint ${res.checkpoint.checkpointId} captured.`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.dataset.verifyBank) {
    try { await api('/api/bank-profile/verify', { method: 'POST', body: { accountId: e.target.dataset.verifyBank } }); showToast('BEC hold cleared.'); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.dataset.releaseHold) {
    const note = prompt('Formal release note:', 'Audit completed and cleared.');
    if (note) { try { await api('/api/legal/holds/release', { method: 'POST', body: { holdId: e.target.dataset.releaseHold, releaseNote: note } }); showToast('Legal hold released.'); await refreshState(); } catch (err) { showToast(err.message, true); } }
  } else if (e.target.dataset.revokeDel) {
    try { await api('/api/people/delegations/revoke', { method: 'POST', body: { delegationId: e.target.dataset.revokeDel } }); showToast('Delegation revoked.'); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  }
});

async function submitNewClaimForm(submitImmediately) {
  const form = $('#new-claim-form');
  if (!form.reportValidity()) return;
  const fd = new FormData(form);
  const body = Object.fromEntries(fd.entries());
  body.files = composerFiles;
  body.submitImmediately = submitImmediately;
  if ($('#composer-split-toggle').checked) {
    body.splitFunding = [{ code: 'GRT-UKRI-402', percent: 60 }, { code: 'ENG-PLAT', percent: 40 }];
  }
  try {
    const res = await api('/api/claims', { method: 'POST', body });
    $('#new-claim-modal').hidden = true;
    selectedClaimId = res.claim.id;
    activeTab = 'claims';
    location.hash = 'claims';
    showToast(submitImmediately ? `Filed & submitted ${res.claim.id} — approver notified by email.` : `Saved draft ${res.claim.id}.`);
    await refreshState();
  } catch (err) {
    showToast(err.message, true);
  }
}

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.target.id === 'new-claim-form') { await submitNewClaimForm(true); return; }
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  try {
    if (e.target.id === 'agent-form') {
      const input = $('#agent-input');
      const msg = input.value.trim();
      if (!msg) return;
      input.value = '';
      const res = await api('/api/agent/chat', { method: 'POST', body: { message: msg, activeClaimId: selectedClaimId } });
      if (res.script) playSpokenAudio(res, 'Deepgram Policy Guide');
      if (res.claim?.id) selectedClaimId = res.claim.id;
    } else if (e.target.id === 'setup-form') { await api('/api/setup', { method: 'POST', body }); showToast('Enterprise configuration saved.'); }
    else if (e.target.id === 'cc-form') { await api('/api/setup/cost-centres', { method: 'POST', body }); e.target.reset(); showToast('Cost centre saved.'); }
    else if (e.target.id === 'invite-employee-form') { const res = await api('/api/people/invite', { method: 'POST', body: { ...body, roles: [body.role || 'employee'] } }); e.target.reset(); showToast(`Onboarded ${res.user.name} & emailed welcome link.`); }
    else if (e.target.id === 'delegation-form') { await api('/api/people/delegations', { method: 'POST', body }); showToast('7-day approval coverage granted.'); }
    else if (e.target.id === 'bank-form') { const res = await api('/api/bank-profile', { method: 'POST', body }); showToast(res.bankChangeAlert ? 'BEC Fraud Hold triggered & Finance alerted.' : 'Bank profile saved.'); }
    else if (e.target.id === 'guest-invite-form') { const res = await api('/api/guests/invite', { method: 'POST', body }); e.target.reset(); showToast(`Guest invite emailed (OTP: ${res.invite.otpCode}).`); }
    else if (e.target.id === 'hold-form') { const res = await api('/api/legal/holds', { method: 'POST', body }); showToast(`Legal Hold placed + Checkpoint ${res.checkpoint.checkpointId}.`); }
    await refreshState();
  } catch (err) { showToast(err.message, true); }
});

window.addEventListener('DOMContentLoaded', async () => {
  $('#persona-select').addEventListener('change', async (e) => { actorId = e.target.value; localStorage.setItem('claimit_actor', actorId); await refreshState(); showToast(`Switched persona to ${state.actor.name}.`); });
  $('#agent-toggle').addEventListener('click', () => { $('#trace-drawer').hidden = true; $('#agent-drawer').hidden = !$('#agent-drawer').hidden; });
  $('#agent-close').addEventListener('click', () => { $('#agent-drawer').hidden = true; });
  $('#trace-toggle').addEventListener('click', () => { $('#agent-drawer').hidden = true; $('#trace-drawer').hidden = !$('#trace-drawer').hidden; });
  $('#trace-close').addEventListener('click', () => { $('#trace-drawer').hidden = true; });
  $('#pdf-close').addEventListener('click', () => { $('#pdf-modal').hidden = true; $('#pdf-frame').src = 'about:blank'; });
  $('#new-claim-close').addEventListener('click', () => { $('#new-claim-modal').hidden = true; });

  // Wire Composer file upload dropzone
  const cdz = $('#composer-dropzone');
  const cfi = $('#composer-file-input');
  const readComposerFiles = async (list) => {
    const arr = Array.from(list || []);
    if (!arr.length) return;
    composerFiles = [];
    for (const f of arr) composerFiles.push({ filename: f.name, mimeType: f.type || 'application/pdf', base64Data: await fileToBase64(f) });
    $('#composer-file-label').textContent = `Attached ${composerFiles.length} file(s): ${composerFiles.map(f => f.filename).join(', ')}`;
  };
  cfi.addEventListener('change', (e) => readComposerFiles(e.target.files));
  cdz.addEventListener('dragover', (e) => { e.preventDefault(); cdz.classList.add('dragover'); });
  cdz.addEventListener('dragleave', () => cdz.classList.remove('dragover'));
  cdz.addEventListener('drop', (e) => { e.preventDefault(); cdz.classList.remove('dragover'); readComposerFiles(e.dataTransfer.files); });

  await refreshState();
  setupSse();
});
