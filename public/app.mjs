// claimIT Institutional Enterprise v6
// Zero dummy data on fresh boot -> Real Enterprise Admin Organization Setup ->
// Full RBAC Team Onboarding (Single + Bulk CSV + Inline Role Editor + /onboard/:token Bank Setup) ->
// 4-Step Agentic Claim Studio with Built-In PDF.js Canvas Viewer, Pre-Submit Policy Check & Deepgram Voice ->
// Box Vault · Resend Lifecycle Emails · Finance Disbursement & Sprite Checkpoints · External Guest Portal

import { mountPdfViewer, getPdfViewer } from '/pdf-viewer.mjs';

const urlParams = new URLSearchParams(location.search);
let state = null;
let actorId = urlParams.get('actorId') || localStorage.getItem('claimit_actor') || '';
if (urlParams.get('actorId')) localStorage.setItem('claimit_actor', actorId);
let activeTab = (location.hash || '#overview').replace('#', '') || 'overview';
let selectedClaimId = null;
let claimFilter = 'all';
let editingRolesUserId = null;
let peopleInviteMode = 'single'; // 'single' | 'bulk'

// 4-Step Agentic Claim Studio state
let studioDraftId = null;
let studioStep = 1;
let studioMode = 'receipts'; // 'receipts' | 'manual'
let studioBusyText = '';
let studioPolicyCheck = null;
let studioDragFromIdx = null;
let studioPdfBust = 0;

let mediaRecorder = null;
let audioChunks = [];
let voiceTargetClaimId = null;

const $ = (sel) => document.querySelector(sel);

const SVG = {
  plus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  upload: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  box: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
  mic: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/></svg>`,
  volume: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  shield: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  eye: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  check: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  send: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  file: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
  mail: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`,
  bank: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>`,
  play: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>`,
  arrowRight: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
  arrowLeft: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  download: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  camera: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  external: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  userPlus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>`,
  users: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  grip: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/></svg>`,
  trash: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
  mapPin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`
};

const PAGE_TITLES = {
  overview: 'Overview',
  claims: 'All Claims',
  profile: 'My Bank & Address',
  approvals: 'Approvals',
  payouts: 'Disbursement & Batches',
  guests: 'External Guests',
  people: 'Team & RBAC',
  compliance: 'Compliance & Audit',
  notifications: 'Email Outbox',
  setup: 'Organization Setup',
  connectors: 'Sprite & Connectors'
};

const ALL_ASSIGNABLE_ROLES = ['employee', 'approver', 'finance', 'legal', 'auditor', 'admin'];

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
    batchReserved: ['Batch Sealed', 'info'],
    paid: ['Disbursed', 'ok'],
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
  el.style.background = isErr ? '#B42318' : '#111827';
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4600);
}

function setSpeakingIndicator(active, label = 'Deepgram Audio') {
  const pill = $('#speaking-pill');
  if (!pill) return;
  pill.classList.toggle('hidden', !active);
  if (label) $('#speaking-label').textContent = label;
}

async function api(path, options = {}) {
  const headers = { ...(actorId ? { 'X-Actor-Id': actorId } : {}), ...(options.headers || {}) };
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
  if (state.configured && state.personas?.length) {
    if (!state.personas.some(p => p.id === actorId)) {
      actorId = state.personas[0].id;
      localStorage.setItem('claimit_actor', actorId);
      state = await api('/api/state');
    }
  }
  if (selectedClaimId && !state.claims.some(c => c.id === selectedClaimId)) {
    selectedClaimId = state.claims[0]?.id ?? null;
  } else if (!selectedClaimId && state.claims.length > 0) {
    selectedClaimId = state.claims[0].id;
  }
  renderAll();
  if (!$('#claim-studio-modal').hidden) renderStudio();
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
  setSpeakingIndicator(true, label);
  if (res.audioBase64) {
    const a = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
    a.onended = () => setSpeakingIndicator(false);
    a.onerror = () => setSpeakingIndicator(false);
    a.play().catch(() => setSpeakingIndicator(false));
    showToast(`Playing ${label} (${res.mode}).`);
  } else if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(res.script);
    u.rate = 1.03;
    u.onend = () => setSpeakingIndicator(false);
    u.onerror = () => setSpeakingIndicator(false);
    window.speechSynthesis.speak(u);
    showToast(`Playing ${label} aloud.`);
  } else {
    setSpeakingIndicator(false);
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

async function switchPersona(newActorId, targetTab = null) {
  actorId = newActorId;
  localStorage.setItem('claimit_actor', actorId);
  if (targetTab) { activeTab = targetTab; location.hash = targetTab; }
  await refreshState();
  showToast(`Switched active user to ${state.actor.name}.`);
}

function openPdfModal(claimId, initialPage = 1) {
  const claim = state.claims.find(c => c.id === claimId);
  if (!claim) return;
  const pdfUrl = `/api/claims/${encodeURIComponent(claimId)}/packet.pdf?actorId=${encodeURIComponent(actorId)}&t=${Date.now()}`;
  $('#pdf-modal-title').textContent = `Evidence Packet — ${claimId}`;
  $('#pdf-modal-sub').textContent = `${claim.mergedPacket?.totalPages ?? '?'} pages · SHA-256 ${(claim.mergedPacket?.checksum || '').slice(0, 14)}`;
  $('#pdf-modal').hidden = false;
  mountPdfViewer($('#pdf-modal-mount'), { pdfUrl, claim, initialPage, height: '100%' });
}

// =========================================================================
// FIRST-RUN ORGANIZATION BOOTSTRAP SCREEN (ZERO DUMMY DATA!)
// =========================================================================
function renderBootstrapScreen() {
  const el = $('#bootstrap-shell');
  el.innerHTML = `
    <div class="bootstrap-wrap">
      <div class="bootstrap-header">
        <div class="brand-link">
          <div class="brand-mark">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="m9 12 2 2 4-4"/></svg>
          </div>
          <div>
            <div class="brand-name" style="font-size:18px">claim<span>IT</span></div>
            <div class="muted">Enterprise Expense, Invoice &amp; Reimbursement Platform</div>
          </div>
        </div>
        <span class="badge ok">Fly.io Sprite · 0 Secrets on Compute</span>
      </div>

      <div class="bootstrap-grid">
        <form id="bootstrap-form" class="bootstrap-card">
          <h1 style="margin-bottom:4px">Set up your organization</h1>
          <p class="muted" style="margin-bottom:20px">Configure your legal entity and create the primary Organization Admin. No prefilled dummy records.</p>

          <div class="form-grid">
            <div class="field" style="grid-column:1/-1">
              <label>Organization Legal Name</label>
              <input name="entityName" placeholder="e.g., Northbridge Research Ltd" required>
            </div>
            <div class="field">
              <label>Base Payout Currency</label>
              <select name="baseCurrency">
                <option value="GBP">GBP (£) — British Pound</option>
                <option value="EUR">EUR (€) — Euro</option>
                <option value="USD">USD ($) — US Dollar</option>
              </select>
            </div>
            <div class="field">
              <label>Statutory Tax Retention</label>
              <select name="retentionCode">
                <option value="UK_HMRC">UK HMRC (6 + 1 Years)</option>
                <option value="EU_VAT">EU VAT Directive (10 Years)</option>
                <option value="US_IRS">US IRS / SOX (7 Years)</option>
              </select>
            </div>
            <div class="field">
              <label>Admin Full Name</label>
              <input name="adminName" placeholder="e.g., Job Oyebisi" required>
            </div>
            <div class="field">
              <label>Admin Work Email</label>
              <input name="adminEmail" type="email" placeholder="name@company.com" required>
            </div>
            <div class="field">
              <label>Admin Title</label>
              <input name="adminTitle" placeholder="Founder / Finance Director" value="Organization Admin">
            </div>
            <div class="field">
              <label>Initial Cost Centre Code</label>
              <input name="costCentreCode" class="mono" placeholder="HQ-OPS" value="HQ-OPS" required>
            </div>
            <div class="field" style="grid-column:1/-1">
              <label>Transactional Email Sender (Resend Connector)</label>
              <input name="fromEmail" class="mono" value="Finance <expenses@onboarding.resend.dev>" required>
            </div>
          </div>

          <button type="submit" class="btn btn-brand btn-block" style="margin-top:20px;padding:11px 16px">
            ${SVG.check} Launch Organization Workspace
          </button>

          <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <span class="muted">Evaluating for a quick walkthrough?</span>
            <button type="button" id="btn-bootstrap-sandbox" class="btn btn-secondary btn-xs">Load Sandbox Evaluation Org</button>
          </div>
        </form>

        <div class="bootstrap-aside">
          <h3>How your organization runs on claimIT</h3>
          <div class="aside-step">
            <span class="aside-num">1</span>
            <div><strong>Onboard your team with RBAC</strong><div class="muted">Invite employees individually or in bulk. Each member receives an onboarding link to save their own Address and Payout Bank Account.</div></div>
          </div>
          <div class="aside-step">
            <span class="aside-num">2</span>
            <div><strong>Agentic Receipt Ordering &amp; PDF Viewer</strong><div class="muted">Employees drop multiple receipts, drag-order them in-app, inspect them in the built-in PDF viewer, and check policy aloud via Deepgram before submitting.</div></div>
          </div>
          <div class="aside-step">
            <span class="aside-num">3</span>
            <div><strong>Zero-Seat External Visitors</strong><div class="muted">Invite speakers, candidates, or contractors via OTP magic link without creating corporate accounts.</div></div>
          </div>
          <div class="aside-step">
            <span class="aside-num">4</span>
            <div><strong>Box Vault &amp; Safe Disbursement</strong><div class="muted">Approved Cover-Indexed PDFs file automatically to Box. Finance batches trigger Fly.io Sprite Checkpoints and export UK BACS, SEPA XML, or ERP CSV.</div></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ---- Left Rail, Topbar & Drawers ----
function renderChrome() {
  if (!state || !state.configured) return;
  $('#rail-entity').textContent = state.entityName;
  $('#topbar-org').textContent = state.entityId;
  $('#topbar-page').textContent = PAGE_TITLES[activeTab] || 'Overview';
  $('#sprite-status-title').textContent = state.runningOnSprite ? `Sprite: ${state.spriteId}` : `Local: ${state.spriteId}`;

  const pendingApprovals = state.claims.filter(c => c.status === 'pendingApproval').length;
  const approvedReady = state.claims.filter(c => c.status === 'approved').length;
  const activeHolds = (state.legalHolds || []).filter(h => h.status === 'active').length;
  $('#cnt-claims').textContent = String(state.claims.length);
  $('#cnt-approvals').textContent = String(pendingApprovals);
  $('#cnt-payouts').textContent = String(approvedReady);
  $('#cnt-guests').textContent = String((state.guestInvitations || []).length);
  $('#cnt-people').textContent = String((state.personas || []).length);
  $('#cnt-holds').textContent = String(activeHolds);
  $('#cnt-emails').textContent = String((state.emailOutbox || []).length);
  $('#trace-count').textContent = String((state.connectorTraces || []).length);

  document.querySelectorAll('.rail-item[data-tab]').forEach(el => {
    el.classList.toggle('active', el.dataset.tab === activeTab);
  });

  const sel = $('#persona-select');
  sel.innerHTML = (state.personas || []).map(p =>
    `<option value="${esc(p.id)}" ${p.id === actorId ? 'selected' : ''}>${esc(p.name)} (${esc(p.roles.join(', '))})</option>`
  ).join('');
  const initials = (state.actor?.name || 'AD').split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase();
  $('#persona-avatar').textContent = initials;
}

function renderAgentFeed() {
  const el = $('#agent-feed');
  if (!el || !state) return;
  const list = state.agentFeed || [];
  el.innerHTML = list.length === 0 ? '<p class="muted">Ask a policy question or speak an expense to get started.</p>' : list.map(m => `
    <div class="feed-card ${m.role === 'user' ? 'user' : ''}">
      <div style="font-weight:600;color:var(--ink);margin-bottom:3px">${esc(m.title || m.actorName || 'Agent')}</div>
      <div style="color:var(--ink-2)">${esc(m.text)}</div>
      ${(m.connectorsUsed || []).length ? `<div style="margin-top:6px;display:flex;gap:5px;flex-wrap:wrap">${m.connectorsUsed.map(c => `<span class="badge">${esc(c)}</span>`).join('')}</div>` : ''}
    </div>
  `).join('');
}

function renderTraces() {
  const el = $('#trace-list');
  if (!el || !state) return;
  const list = state.connectorTraces || [];
  $('#trace-count').textContent = String(list.length);
  el.innerHTML = list.length === 0 ? '<p class="muted">No gateway calls yet.</p>' : list.map(t => `
    <div class="feed-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <strong class="mono">${esc(t.provider)} · ${esc(t.method)}</strong>
        <span class="badge ${t.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${esc(t.mode)}</span>
      </div>
      <div class="mono muted" style="margin-top:3px;word-break:break-all">${esc(t.path)}</div>
      <div class="muted" style="margin-top:4px;font-size:11.5px">HTTP ${t.status} · ${t.durationMs}ms · 0 secrets on Sprite</div>
    </div>
  `).join('');
}

// ---- Deepgram Voice Capture ----
async function startOrStopVoice(btn, claimId = null) {
  if (mediaRecorder && mediaRecorder.state === 'recording') { mediaRecorder.stop(); return; }
  voiceTargetClaimId = claimId;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    const typed = prompt('Speak or type an expense, trip context, or policy question:');
    if (typed) await submitVoicePayload({ claimId, transcript: typed });
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    btn.classList.add('recording');
    const prevHtml = btn.innerHTML;
    btn.innerHTML = `${SVG.mic} <span>Stop Recording</span>`;
    mediaRecorder.ondataavailable = (ev) => { if (ev.data.size > 0) audioChunks.push(ev.data); };
    mediaRecorder.onstop = async () => {
      btn.classList.remove('recording');
      btn.innerHTML = prevHtml;
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      const b64 = await fileToBase64(blob);
      await submitVoicePayload({ claimId: voiceTargetClaimId, audioBase64: b64.split(',')[1] || '', mimeType: blob.type });
    };
    mediaRecorder.start();
    showToast('Recording via Deepgram Nova-3 — click Stop when finished.');
  } catch {
    const typed = prompt('Microphone unavailable. Type a voice note or policy question:');
    if (typed) await submitVoicePayload({ claimId, transcript: typed });
  }
}

async function submitVoicePayload(body) {
  try {
    const res = await api('/api/agent/voice', { method: 'POST', body });
    if (res.action === 'policy_explained') {
      playSpokenAudio(res, `Policy Guide (${res.policyVersion})`);
      $('#agent-drawer').hidden = false;
    } else if (res.claim?.id) {
      selectedClaimId = res.claim.id;
      showToast(`Deepgram Nova-3 processed: "${res.transcript}"`);
    }
    await refreshState();
  } catch (err) {
    showToast(err.message, true);
  }
}

// =========================================================================
// 4-STEP AGENTIC CLAIM STUDIO (Drag-Order PDFs + Built-in PDF.js Viewer + Pre-Submit Policy Check)
// =========================================================================
function openClaimStudio(existingDraftId = null, startStep = 1) {
  studioDraftId = existingDraftId;
  studioStep = startStep;
  studioMode = 'receipts';
  studioBusyText = '';
  studioPolicyCheck = null;
  $('#claim-studio-modal').hidden = false;
  renderStudio();
  if (existingDraftId && startStep === 3) runStudioPolicyCheck();
}

function getStudioDraft() {
  if (!studioDraftId || !state) return null;
  return state.claims.find(c => c.id === studioDraftId) || null;
}

async function runStudioPolicyCheck() {
  if (!studioDraftId) return;
  studioBusyText = 'Checking extracted items against Box Policy & Pinecone RAG...';
  renderStudio();
  try {
    studioPolicyCheck = await api(`/api/claims/${encodeURIComponent(studioDraftId)}/policy-check`, { method: 'POST' });
  } catch (err) {
    showToast(err.message, true);
  } finally {
    studioBusyText = '';
    renderStudio();
  }
}

function renderStudio() {
  const draft = getStudioDraft();
  const hasDraft = Boolean(draft);
  const rcptCount = draft?.receipts?.length ?? 0;
  const lineCount = draft?.draftData?.lines?.length ?? 0;

  document.querySelectorAll('#studio-stepper .step-tab').forEach(btn => {
    const s = Number(btn.dataset.studioStep);
    btn.classList.toggle('active', s === studioStep);
    btn.classList.toggle('done', s < studioStep && hasDraft);
    btn.disabled = s > 1 && !hasDraft;
  });

  const body = $('#studio-body');
  const busyBanner = studioBusyText ? `<div class="agent-banner">${SVG.shield} <span>${esc(studioBusyText)}</span></div>` : '';

  // ---- STEP 1: Upload & Drag-Order Receipts ----
  if (studioStep === 1) {
    const receipts = draft?.receipts || [];
    const pageMap = new Map(draft?.mergedPacket?.pageMapEntries || []);
    const today = new Date().toISOString().slice(0, 10);
    const due30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    body.innerHTML = `
      ${busyBanner}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div class="seg-control" style="max-width:420px">
          <button type="button" class="seg-opt ${studioMode === 'receipts' ? 'active' : ''}" data-studio-mode="receipts">Receipt Upload &amp; Order</button>
          <button type="button" class="seg-opt ${studioMode === 'manual' ? 'active' : ''}" data-studio-mode="manual">Manual / Supplier Invoice</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" id="btn-studio-box-pull" class="btn btn-secondary btn-sm">${SVG.box} Import from Box</button>
          <button type="button" id="btn-studio-sample-trip" class="btn btn-secondary btn-sm">${SVG.file} Test with Sample PDFs</button>
        </div>
      </div>

      ${studioMode === 'manual' ? `
        <form id="studio-manual-form" class="card" style="padding:18px">
          <div class="form-grid">
            <div class="field">
              <label>Claim Type</label>
              <select name="claimType">
                <option value="expense">Employee Expense</option>
                <option value="invoice">Supplier Invoice (3-Way PO)</option>
              </select>
            </div>
            <div class="field">
              <label>Cost Centre</label>
              <select name="costCentre">${(state.costCentres || []).map(c => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select>
            </div>
            <div class="field" style="grid-column:1/-1"><label>Business Purpose</label><input name="purpose" placeholder="e.g., Client visit travel or supplier invoice" required></div>
            <div class="field"><label>Merchant / Supplier</label><input name="merchant" placeholder="e.g., Trainline or Vendor Ltd" required></div>
            <div class="field"><label>Category</label>
              <select name="category">
                <option value="meals">Meals &amp; Client Dining (Cap GBP 100)</option>
                <option value="lodging">Hotel &amp; Lodging (Cap GBP 350)</option>
                <option value="transport">Rail &amp; Ground Transport (Cap GBP 150)</option>
                <option value="flights">Airfare (Cap GBP 1,200)</option>
                <option value="consulting">Consulting &amp; Advisory (AP Invoice)</option>
                <option value="software">Software &amp; Cloud Services (AP Invoice)</option>
              </select>
            </div>
            <div class="field"><label>Amount</label><input name="amountDecimal" class="mono" placeholder="0.00" required></div>
            <div class="field"><label>Currency</label><select name="currency"><option value="GBP">GBP (£)</option><option value="EUR">EUR (€)</option><option value="USD">USD ($)</option></select></div>
            <div class="field"><label>Date</label><input name="date" type="date" value="${today}" required></div>
            <div class="field"><label>PO Number (optional, for 3-Way Match)</label><input name="poNumber" class="mono" placeholder="PO-4410"></div>
            <input type="hidden" name="dueDate" value="${due30}">
          </div>
          <div style="margin-top:14px;display:flex;justify-content:flex-end">
            <button type="submit" class="btn btn-brand">Create Draft &amp; Check Policy ${SVG.arrowRight}</button>
          </div>
        </form>
      ` : `
        <label class="dropzone" id="studio-dropzone">
          <input type="file" id="studio-file-input" accept=".pdf,image/png,image/jpeg,.txt" multiple>
          <div class="dropzone-left">
            <span class="icon-tile pine">${SVG.upload}</span>
            <div>
              <div style="font-weight:600;font-size:13.5px">Drop receipt PDFs or photos here, or click to select</div>
              <div class="muted">The Sprite agent inspects PDF metadata, extracts every item, and merges all files in your order into one Evidence Packet PDF.</div>
            </div>
          </div>
          <span class="btn btn-brand btn-sm">${SVG.plus} Select Files</span>
        </label>

        ${receipts.length > 0 ? `
          <div class="card" style="padding:16px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
              <div>
                <h3>Receipt Order (${receipts.length} file${receipts.length === 1 ? '' : 's'} · ${draft.mergedPacket?.totalPages ?? receipts.length} merged pages)</h3>
                <p class="muted">Drag rows or use arrows to reorder — the Cover-Indexed Evidence PDF re-merges automatically.</p>
              </div>
              <span class="badge ok">${SVG.check} Packet Merged</span>
            </div>
            <div class="rcpt-stack" id="studio-rcpt-stack">
              ${receipts.map((r, i) => {
                const pm = pageMap.get(r.id);
                return `
                  <div class="rcpt-card" draggable="true" data-rcpt-idx="${i}">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0">
                      <span class="rcpt-grip" title="Drag to reorder">${SVG.grip}</span>
                      <span class="rcpt-order-num">${i + 1}</span>
                      <div style="min-width:0">
                        <div style="font-weight:600;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.filename)}</div>
                        <div class="muted" style="font-size:11.5px">${r.pageCount || 1} page(s) · ${esc(r.pdfCreator || r.pdfProducer || 'PDF')} ${pm ? `· <strong class="mono" style="color:var(--pine)">${esc(pm.rangeLabel)}</strong>` : ''}</div>
                      </div>
                    </div>
                    <div style="display:flex;gap:5px;flex-shrink:0">
                      ${i > 0 ? `<button type="button" class="btn btn-secondary btn-xs" data-studio-move="${i}" data-to="${i - 1}" title="Move up">&uarr;</button>` : ''}
                      ${i < receipts.length - 1 ? `<button type="button" class="btn btn-secondary btn-xs" data-studio-move="${i}" data-to="${i + 1}" title="Move down">&darr;</button>` : ''}
                      <button type="button" class="btn btn-danger btn-xs" data-studio-del-rcpt="${esc(r.id)}" title="Remove receipt">${SVG.trash}</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      `}

      <div class="studio-foot">
        <span class="muted">${hasDraft ? `Draft <strong class="mono">${esc(draft.id)}</strong> · ${rcptCount} receipt(s) · ${lineCount} extracted item(s)` : 'Step 1 of 4 — Upload receipt PDFs/images or enter manually.'}</span>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn btn-secondary" id="studio-cancel-btn">Close</button>
          <button type="button" class="btn btn-brand" data-studio-step="2" ${!hasDraft ? 'disabled' : ''}>Review Items &amp; PDF ${SVG.arrowRight}</button>
        </div>
      </div>
    `;
    wireStudioStep1Events();
    return;
  }

  // ---- STEP 2: Review Agent-Extracted Items + Real Built-In PDF.js Canvas Viewer ----
  if (studioStep === 2 && draft) {
    const lines = draft.draftData?.lines || [];
    const ccy = draft.draftData?.reimbursementCurrency || state.baseCurrency || 'GBP';
    const totalMinor = lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
    const pdfUrl = `/api/claims/${encodeURIComponent(draft.id)}/packet.pdf?actorId=${encodeURIComponent(actorId)}&v=${studioPdfBust}`;

    const byCat = new Map();
    for (const l of lines) {
      const k = state.policy.categories[l.category]?.label || l.category;
      byCat.set(k, (byCat.get(k) || 0) + (l.amountMinor || 0));
    }
    const breakdownText = [...byCat.entries()].map(([k, v]) => `${k}: ${fmtMoney(v, ccy)}`).join('  ·  ');

    body.innerHTML = `
      ${busyBanner}
      <div class="studio-split">
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="card" style="padding:16px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
              <div>
                <h3>Extracted Line Items (${lines.length})</h3>
                <p class="muted">Edit any field inline. Click a page chip to jump the PDF viewer straight to that receipt.</p>
              </div>
              <strong class="mono" style="font-size:15px;color:var(--pine)">${fmtMoney(totalMinor, ccy)}</strong>
            </div>

            <div class="field" style="margin-bottom:10px">
              <label>Claim Purpose</label>
              <input id="studio-purpose-input" value="${esc(draft.draftData.purpose)}" placeholder="Trip or expense purpose">
            </div>

            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Merchant &amp; Description</th><th>Category</th><th class="td-right">Amount</th><th>Page</th><th></th></tr></thead>
                <tbody>
                  ${lines.map(l => `
                    <tr>
                      <td>
                        <input class="inline-input" data-inline-line="${esc(l.id)}" data-field="merchant" value="${esc(l.merchant)}" style="font-weight:600;margin-bottom:4px">
                        <input class="inline-input" data-inline-line="${esc(l.id)}" data-field="description" value="${esc(l.description || '')}" placeholder="Description" style="font-size:11.5px;color:var(--muted)">
                      </td>
                      <td>
                        <select class="inline-input" data-inline-line="${esc(l.id)}" data-field="category">
                          ${Object.entries(state.policy.categories).map(([k, v]) => `<option value="${esc(k)}" ${l.category === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
                        </select>
                      </td>
                      <td class="td-right" style="width:102px">
                        <input class="inline-input mono" data-inline-line="${esc(l.id)}" data-field="amountDecimal" value="${(l.amountMinor / 100).toFixed(2)}" style="text-align:right">
                      </td>
                      <td><button type="button" class="pdfv-bm" data-studio-jump-page="${l.mergedPage || 1}" title="Jump PDF viewer to page">${esc(l.mergedRange || `p.${l.mergedPage || 1}`)}</button></td>
                      <td><button type="button" class="btn btn-danger btn-xs" data-studio-del-line="${esc(l.id)}" title="Remove item">${SVG.trash}</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <button type="button" id="btn-studio-add-line" class="btn btn-secondary btn-xs">${SVG.plus} Add Line Item</button>
              <button type="button" id="btn-studio-voice-note" class="btn btn-soft btn-xs">${SVG.mic} Add Voice Note (Deepgram)</button>
            </div>
          </div>

          <div class="summary-box">AUTO-CALCULATED SUMMARY
${esc(breakdownText || 'No items yet')}
Total Claimed: ${fmtMoney(totalMinor, ccy)}</div>
        </div>

        <!-- Real Self-Hosted PDF.js Canvas Viewer -->
        <div id="studio-pdf-viewer"></div>
      </div>

      <div class="studio-foot">
        <button type="button" class="btn btn-secondary" data-studio-step="1">${SVG.arrowLeft} Back to Receipts</button>
        <button type="button" class="btn btn-brand" id="btn-studio-goto-policy">${SVG.shield} Check Against Policy ${SVG.arrowRight}</button>
      </div>
    `;
    wireStudioStep2Events(draft);
    mountPdfViewer($('#studio-pdf-viewer'), { pdfUrl, claim: draft, initialPage: 1, height: '500px', compact: true });
    return;
  }

  // ---- STEP 3: Pre-Submission Policy Check & Self-Fix ----
  if (studioStep === 3 && draft) {
    const chk = studioPolicyCheck;
    body.innerHTML = `
      ${busyBanner}
      ${!chk ? `<div class="card" style="text-align:center;padding:32px"><p class="muted">Running policy &amp; forensic checks…</p></div>` : `
        <div class="notice-strip ${chk.hardBlocks.length ? 'danger' : chk.unexplainedSoftCount ? 'warn' : 'ok'}" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <div>
            <strong>${chk.hardBlocks.length ? 'Blocked — resolve required items before submitting' : chk.unexplainedSoftCount ? 'Needs attention — adjust or add a justification below before submitting' : 'Policy Compliant — Ready to Submit'}</strong>
            <div style="font-size:12px;margin-top:2px">Checked against <strong>${esc(chk.policyVersion)}</strong> (Box Policy + Pinecone RAG) · Forensic Trust Score <strong>${chk.forensics.trustScore}/100</strong></div>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-soft btn-sm" id="btn-studio-explain-policy">${SVG.volume} Explain Policy Aloud</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-studio-recheck">${SVG.check} Re-Check</button>
          </div>
        </div>

        <div class="grid-2">
          <div class="card" style="padding:16px">
            <h3 style="margin-bottom:10px;color:var(--pine)">Passed Checks (${chk.passedChecks.length})</h3>
            <div class="checklist">
              ${chk.passedChecks.map(p => `<div class="check-row" style="background:var(--pine-soft);border-color:var(--pine-border);color:var(--pine)"><span>${SVG.check} ${esc(p)}</span></div>`).join('')}
            </div>
          </div>

          <div class="card" style="padding:16px">
            <h3 style="margin-bottom:10px">Exceptions &amp; Adjustments (${chk.hardBlocks.length + chk.softWarnings.length})</h3>
            ${chk.hardBlocks.length === 0 && chk.softWarnings.length === 0 ? `
              <div class="notice-strip ok">Zero cap breaches or missing-evidence warnings detected.</div>
            ` : `
              <div class="checklist">
                ${chk.hardBlocks.map(b => `
                  <div class="check-row" style="background:var(--crimson-soft);border-color:var(--crimson-border);flex-direction:column;align-items:stretch">
                    <div><strong style="color:var(--crimson)">Blocked · ${esc(b.ruleId)}</strong><div style="color:#991b1b">${esc(b.message)}</div></div>
                    <div style="display:flex;gap:6px;margin-top:6px">
                      <button type="button" class="btn btn-secondary btn-xs" data-studio-step="2">Edit Line in Step 2</button>
                      <button type="button" class="btn btn-soft btn-xs" data-explain-rule="${esc(b.ruleId)}">${SVG.volume} Explain Rule</button>
                    </div>
                  </div>
                `).join('')}
                ${chk.softWarnings.map(w => `
                  <div class="check-row" style="background:${w.hasExplanation ? 'var(--pine-soft)' : 'var(--ochre-soft)'};border-color:${w.hasExplanation ? 'var(--pine-border)' : 'var(--ochre-border)'};flex-direction:column;align-items:stretch">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                      <div>
                        <strong style="color:${w.hasExplanation ? 'var(--pine)' : 'var(--ochre)'}">${w.hasExplanation ? 'Justified' : 'Action Needed'} · ${esc(w.ruleId)}</strong>
                        <div>${esc(w.message)}</div>
                        ${w.explanation ? `<div class="muted" style="margin-top:3px">Justification: "${esc(w.explanation)}"</div>` : ''}
                      </div>
                      <span class="badge ${w.hasExplanation ? 'ok' : 'warn'}">${w.hasExplanation ? 'Ready' : 'Needs Note'}</span>
                    </div>
                    <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
                      <button type="button" class="btn btn-primary btn-xs" data-studio-fix-reason="${esc(w.lineId || '')}">${w.hasExplanation ? 'Edit Justification' : 'Add Justification'}</button>
                      <button type="button" class="btn btn-secondary btn-xs" data-studio-step="2">Adjust Amount</button>
                      <button type="button" class="btn btn-soft btn-xs" data-explain-rule="${esc(w.ruleId)}">${SVG.volume} Explain Aloud</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>

        <div class="summary-box">${esc(chk.autoSummaryText)}</div>
      `}

      <div class="studio-foot">
        <button type="button" class="btn btn-secondary" data-studio-step="2">${SVG.arrowLeft} Edit Items</button>
        <button type="button" class="btn btn-brand" data-studio-step="4" ${chk && !chk.readyToSubmit ? 'disabled' : ''}>Confirm Bank &amp; Attest ${SVG.arrowRight}</button>
      </div>
    `;
    return;
  }

  // ---- STEP 4: Payout Bank Account, Address, Attestation & Submit ----
  if (studioStep === 4 && draft) {
    const myAddresses = state.addresses?.[state.actor.id] || [];
    const myBank = state.bankProfiles?.[state.actor.id] || null;
    const lines = draft.draftData?.lines || [];
    const ccy = draft.draftData?.reimbursementCurrency || state.baseCurrency || 'GBP';
    const totalMinor = lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
    const approverName = studioPolicyCheck?.approver?.name || null;

    body.innerHTML = `
      ${busyBanner}
      <div class="card" style="padding:18px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <div>
            <h3>Final Confirmation &amp; Attestation</h3>
            <p class="muted">Confirm your reimbursement address, payout bank rail, and submit ${esc(draft.id)}.</p>
          </div>
          <strong class="mono" style="font-size:18px;color:var(--pine)">${fmtMoney(totalMinor, ccy)}</strong>
        </div>

        ${!approverName ? `<div class="notice-strip warn" style="margin-bottom:12px">Separation of Duties requires a second team member with the <strong>Approver</strong> role before this claim can be routed. <button type="button" class="btn btn-secondary btn-xs" id="btn-studio-goto-people" style="margin-left:6px">Invite Approver in Team &amp; RBAC &rarr;</button></div>` : ''}
        ${!myBank ? `<div class="notice-strip warn" style="margin-bottom:12px">No payout bank account saved yet. <button type="button" class="btn btn-secondary btn-xs" id="btn-studio-goto-bank" style="margin-left:6px">Add My Bank Account &rarr;</button></div>` : ''}

        <div class="form-grid">
          <div class="field">
            <label>Reimbursement Address</label>
            <select id="studio-address-sel">
              ${myAddresses.length ? myAddresses.map(a => `<option value="${esc(a.id)}">${esc(a.line1)}, ${esc(a.city)} ${esc(a.postcode)} (${esc(a.country)})</option>`).join('') : '<option value="">Not configured yet</option>'}
            </select>
          </div>
          <div class="field">
            <label>Payout Bank Account</label>
            <select id="studio-bank-sel">
              ${myBank ? `<option value="${esc(myBank.accountId)}">${esc(myBank.bankName || 'Bank')} · ${esc(myBank.maskedSummary)}</option>` : '<option value="">Not configured yet</option>'}
            </select>
          </div>
          <div class="field">
            <label>Payment Currency</label>
            <input value="${esc(ccy)}" class="mono" readonly>
          </div>
          <div class="field">
            <label>Assigned Independent Approver</label>
            <input value="${esc(approverName || 'Invite an Approver in Team & RBAC')}" readonly>
          </div>
        </div>

        <label class="attest-card" style="margin-top:16px">
          <input type="checkbox" id="studio-attest-check" checked>
          <span>I confirm that this expenditure (${fmtMoney(totalMinor, ccy)} across ${lines.length} item${lines.length === 1 ? '' : 's'}) was incurred solely for <strong>${esc(state.entityName)}</strong> activities and that my payout details are accurate.</span>
        </label>
      </div>

      <div class="studio-foot">
        <button type="button" class="btn btn-secondary" data-studio-step="3">${SVG.arrowLeft} Back to Policy Check</button>
        <button type="button" class="btn btn-brand" id="btn-studio-final-submit" ${!approverName ? 'disabled' : ''}>${SVG.send} Attest &amp; Submit Claim</button>
      </div>
    `;
  }
}

function wireStudioStep1Events() {
  const dz = $('#studio-dropzone');
  const fi = $('#studio-file-input');
  const handleFiles = async (fileList) => {
    const arr = Array.from(fileList || []);
    if (!arr.length) return;
    studioBusyText = `Inspecting ${arr.length} file(s), extracting line items & merging Evidence Packet PDF…`;
    renderStudio();
    try {
      const files = [];
      for (const f of arr) files.push({ filename: f.name, mimeType: f.type || 'application/pdf', base64Data: await fileToBase64(f) });
      const res = await api('/api/claims/upload', { method: 'POST', body: { claimId: studioDraftId, files } });
      studioDraftId = res.claim.id;
      selectedClaimId = res.claim.id;
      studioPdfBust++;
      showToast(`Extracted & merged ${arr.length} receipt(s) into ${res.claim.id}.`);
      await refreshState();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      studioBusyText = '';
      renderStudio();
    }
  };
  if (fi) fi.addEventListener('change', (e) => handleFiles(e.target.files));
  if (dz) {
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('dragover'); handleFiles(e.dataTransfer.files); });
  }

  document.querySelectorAll('#studio-rcpt-stack .rcpt-card').forEach(card => {
    card.addEventListener('dragstart', () => { studioDragFromIdx = Number(card.dataset.rcptIdx); card.classList.add('dragging'); });
    card.addEventListener('dragend', () => { card.classList.remove('dragging'); document.querySelectorAll('.rcpt-card.drag-over').forEach(c => c.classList.remove('drag-over')); });
    card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('drag-over'); });
    card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
    card.addEventListener('drop', async (e) => {
      e.preventDefault();
      card.classList.remove('drag-over');
      const toIdx = Number(card.dataset.rcptIdx);
      if (studioDragFromIdx === null || studioDragFromIdx === toIdx || !studioDraftId) return;
      studioBusyText = 'Reordering receipts & re-merging Cover-Indexed Evidence PDF…';
      renderStudio();
      try {
        await api(`/api/claims/${encodeURIComponent(studioDraftId)}/reorder`, { method: 'POST', body: { fromIndex: studioDragFromIdx, toIndex: toIdx } });
        studioPdfBust++;
        showToast('Receipts reordered & PDF re-merged.');
        await refreshState();
      } catch (err) { showToast(err.message, true); }
      finally { studioDragFromIdx = null; studioBusyText = ''; renderStudio(); }
    });
  });
}

function wireStudioStep2Events(draft) {
  const purposeInput = $('#studio-purpose-input');
  if (purposeInput) {
    purposeInput.addEventListener('change', async () => {
      try { await api(`/api/claims/${encodeURIComponent(draft.id)}/line`, { method: 'PATCH', body: { purpose: purposeInput.value } }); await refreshState(); }
      catch (err) { showToast(err.message, true); }
    });
  }
  document.querySelectorAll('[data-inline-line]').forEach(inp => {
    inp.addEventListener('change', async () => {
      try {
        await api(`/api/claims/${encodeURIComponent(draft.id)}/line`, { method: 'PATCH', body: { lineId: inp.dataset.inlineLine, [inp.dataset.field]: inp.value } });
        showToast('Line item updated.');
        await refreshState();
      } catch (err) { showToast(err.message, true); }
    });
  });
}

// =========================================================================
// WORKSPACE VIEWS (Calm Institutional FinTech)
// =========================================================================
function renderOverviewView() {
  const claims = state.claims || [];
  const totalMinor = claims.reduce((s, c) => s + (c.submission?.totalMinor ?? (c.draftData?.lines || []).reduce((x, l) => x + (l.amountMinor || 0), 0)), 0);
  const pendingCount = claims.filter(c => c.status === 'pendingApproval').length;
  const paidCount = claims.filter(c => c.status === 'paid').length;
  const liveConnectors = (state.connectors || []).filter(c => c.mode === 'LIVE_GATEWAY').length;
  const recentClaims = claims.slice(0, 6);
  const isAdmin = state.actor.roles.includes('admin');

  return `
    <div class="page-head">
      <div>
        <h1>Welcome, ${esc(state.actor.name.split(' ')[0])}</h1>
        <p class="sub">${esc(state.entityName)} · ${esc(state.actor.title || state.actor.roles.join(', '))} · Policy <span class="mono">${esc(state.policy.policyVersion)}</span></p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} File New Claim</button>
        ${isAdmin ? `<a href="#people" data-tab="people" class="btn btn-secondary">${SVG.userPlus} Onboard Team</a>` : ''}
        <a href="#guests" data-tab="guests" class="btn btn-secondary">${SVG.mail} Invite External</a>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Total Claim Volume</div>
          <div class="kpi-val">${fmtMoney(totalMinor, state.baseCurrency)}</div>
          <div class="kpi-foot">${claims.length} claim${claims.length === 1 ? '' : 's'} · ${paidCount} disbursed</div>
        </div>
        <span class="icon-tile pine">${SVG.file}</span>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Pending Approval</div>
          <div class="kpi-val">${pendingCount}</div>
          <div class="kpi-foot">${claims.filter(c => c.status === 'approved').length} ready to disburse</div>
        </div>
        <span class="icon-tile ochre">${SVG.check}</span>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Team &amp; External Guests</div>
          <div class="kpi-val">${state.personas.length} <span class="muted" style="font-size:13px;font-weight:500">/ ${(state.guestInvitations || []).length} guests</span></div>
          <div class="kpi-foot">${(state.costCentres || []).length} cost centre${(state.costCentres || []).length === 1 ? '' : 's'}</div>
        </div>
        <span class="icon-tile">${SVG.users}</span>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Fly.io Sprite Gateway</div>
          <div class="kpi-val">${liveConnectors}/${(state.connectors || []).length} Live</div>
          <div class="kpi-foot">0 secrets on compute</div>
        </div>
        <span class="icon-tile pine">${SVG.shield}</span>
      </div>
    </div>

    <!-- Restrained Spoken Policy Strip (Deepgram Aura-2 + Pinecone + Box) -->
    <div class="policy-bar">
      <div style="display:flex;align-items:center;gap:12px">
        <span class="icon-tile pine">${SVG.volume}</span>
        <div>
          <div style="font-weight:600;font-size:13.5px">Spoken Policy Guide <span class="muted" style="font-weight:400">· Deepgram Aura-2 &amp; Box Policy</span></div>
          <div class="policy-chips">
            <button type="button" class="chip-btn" data-explain-q="Explain hotel lodging cap and minibar rules">${SVG.play} Hotel Cap</button>
            <button type="button" class="chip-btn" data-explain-q="Explain meals and client dinner limits">${SVG.play} Meals &amp; Dinners</button>
            <button type="button" class="chip-btn" data-explain-q="Explain rail and transport policy limits">${SVG.play} Rail &amp; Travel</button>
            <button type="button" class="chip-btn" data-explain-q="Explain supplier invoice 3-way PO matching">${SVG.play} 3-Way PO</button>
          </div>
        </div>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="btn-overview-voice">${SVG.mic} Ask by Voice</button>
    </div>

    ${claims.length === 0 ? `
      <div class="empty-state">
        <div class="empty-icon">${SVG.file}</div>
        <h2>No expense claims yet</h2>
        <p>Start by filing your first claim in the Agentic Claim Studio (with built-in receipt ordering &amp; PDF viewer), onboarding your team via RBAC email invites, or inviting an external visitor.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} File New Claim</button>
          <a href="#people" data-tab="people" class="btn btn-secondary">${SVG.userPlus} Onboard Team</a>
          <a href="#profile" data-tab="profile" class="btn btn-secondary">${SVG.bank} Set Up My Bank</a>
          <button type="button" class="btn btn-secondary" id="btn-empty-box">${SVG.box} Import from Box</button>
        </div>
      </div>
    ` : `
      <div class="card">
        <div class="card-head compact">
          <div>
            <h2>My Recent Claims</h2>
            <p class="muted">Click any claim to inspect line items and the built-in PDF viewer.</p>
          </div>
          <a href="#claims" data-tab="claims" class="btn btn-secondary btn-sm">See All Claims ${SVG.arrowRight}</a>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Claim ID</th><th>Purpose</th><th>Status</th><th>Forensics</th><th class="td-right">Amount</th><th class="td-right">Action</th></tr></thead>
            <tbody>
              ${recentClaims.map(c => {
                const total = c.submission?.totalMinor ?? (c.draftData?.lines || []).reduce((s, l) => s + (l.amountMinor || 0), 0);
                const ccy = c.submission?.currency ?? c.draftData?.reimbursementCurrency ?? state.baseCurrency;
                const trust = c.forensics?.trustScore ?? 100;
                return `
                  <tr class="selectable" data-open-claim-detail="${esc(c.id)}">
                    <td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.id)}</td>
                    <td>
                      <div style="font-weight:600;color:var(--ink)">${esc(c.submission?.purpose || c.draftData?.purpose)}</div>
                      <div class="muted">${c.claimType === 'invoice' ? 'Supplier Invoice' : c.claimType === 'external_expense' ? 'External Visitor' : 'Employee Expense'} · ${esc(c.costCentre)}</div>
                    </td>
                    <td>${fmtStatusBadge(c.status)}</td>
                    <td><span class="badge ${trust >= 80 ? 'ok' : trust >= 50 ? 'warn' : 'danger'}">${trust}/100</span></td>
                    <td class="td-right mono" style="font-weight:600;color:var(--ink)">${fmtMoney(total, ccy)}</td>
                    <td class="td-right">
                      ${c.status === 'draft' ? `<button type="button" class="btn btn-brand btn-xs" data-resume-studio="${esc(c.id)}">Resume</button>` : `<button type="button" class="btn btn-secondary btn-xs" data-open-claim-detail="${esc(c.id)}">View PDF</button>`}
                    </td>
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

// ---- VIEW 2: My Bank & Address ----
function renderProfileView() {
  const myAddresses = state.addresses?.[state.actor.id] || [];
  const myBank = state.bankProfiles?.[state.actor.id] || null;
  return `
    <div class="page-head">
      <div><h1>My Bank Details &amp; Addresses</h1><p class="sub">Saved reimbursement addresses and payout bank account auto-populated on every claim.</p></div>
      <div class="page-actions"><button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} File New Claim</button></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-head compact">
          <div style="display:flex;align-items:center;gap:10px">
            <span class="icon-tile pine">${SVG.mapPin}</span>
            <div><h2>My Addresses</h2><p class="muted">Reimbursement address for statutory receipts and VAT records.</p></div>
          </div>
        </div>
        ${myAddresses.length ? `
          <div class="table-wrap" style="margin-bottom:14px">
            <table class="data-table">
              <thead><tr><th>Address</th><th>City &amp; Postcode</th><th>Country</th><th></th></tr></thead>
              <tbody>
                ${myAddresses.map(a => `
                  <tr>
                    <td><strong style="color:var(--ink)">${esc(a.line1)}</strong> ${a.isPrimary ? '<span class="badge ok">Primary</span>' : ''}</td>
                    <td>${esc(a.city)} <span class="mono muted">${esc(a.postcode)}</span></td>
                    <td>${esc(a.country)}</td>
                    <td class="td-right"><button type="button" class="btn btn-danger btn-xs" data-del-addr="${esc(a.id)}">${SVG.trash}</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p class="muted" style="margin-bottom:14px">No address saved yet.</p>'}

        <form id="address-form" class="form-grid" style="padding-top:12px;border-top:1px solid var(--line)">
          <div class="field"><label>Address Line 1</label><input name="line1" placeholder="Street & building number" required></div>
          <div class="field"><label>City</label><input name="city" placeholder="City" required></div>
          <div class="field"><label>Postcode / ZIP</label><input name="postcode" class="mono" placeholder="Postcode" required></div>
          <div class="field"><label>Country</label>
            <select name="country">
              <option value="United Kingdom">United Kingdom</option>
              <option value="European Union">European Union</option>
              <option value="United States">United States</option>
            </select>
          </div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-primary btn-sm">${SVG.plus} Save Address</button></div>
        </form>
      </div>

      <div class="card">
        <div class="card-head compact">
          <div style="display:flex;align-items:center;gap:10px">
            <span class="icon-tile pine">${SVG.bank}</span>
            <div><h2>My Payout Bank Account</h2><p class="muted">Validated via UK BACS / ISO 13616 IBAN / US ACH with BEC fraud protection.</p></div>
          </div>
        </div>
        ${myBank ? `
          <div class="notice-strip ${myBank.bankChangeAlert ? 'danger' : myBank.verifiedByFinance ? 'ok' : 'warn'}" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px">
            <div><strong>${esc(myBank.bankName || 'Registered Bank')}</strong><div class="mono" style="margin-top:2px">${esc(myBank.maskedSummary)}</div></div>
            <span class="badge ${myBank.bankChangeAlert ? 'danger' : myBank.verifiedByFinance ? 'ok' : 'warn'}">${myBank.bankChangeAlert ? 'BEC Hold' : myBank.verifiedByFinance ? 'Verified' : 'Pending Finance'}</span>
          </div>
        ` : '<div class="notice-strip warn" style="margin-bottom:14px">Add a payout bank account below to enable automated reimbursements.</div>'}

        <form id="bank-form" class="form-grid">
          <div class="field"><label>Account Holder Legal Name</label><input name="legalName" value="${esc(state.actor.name)}" required></div>
          <div class="field"><label>Bank Name</label><input name="bankName" value="${esc(myBank?.bankName || '')}" placeholder="e.g., Barclays Bank PLC" required></div>
          <div class="field"><label>Settlement Rail</label>
            <select name="rail" id="profile-rail-select">
              <option value="uk_bacs">UK BACS / Faster Payments (GBP)</option>
              <option value="sepa_iban">EU / International SEPA IBAN (EUR)</option>
              <option value="us_ach">US ACH Direct Deposit (USD)</option>
            </select>
          </div>
          <div class="field"><label>Email</label><input name="email" value="${esc(state.actor.email)}" required></div>
          <div class="field rail-uk"><label>UK Sort Code</label><input name="sortCode" class="mono" placeholder="20-45-12"></div>
          <div class="field rail-uk"><label>UK Account Number (8 digits)</label><input name="accountNumber" class="mono" placeholder="12345678"></div>
          <div class="field rail-sepa hidden"><label>IBAN</label><input name="iban" class="mono" placeholder="DE89370400440532013000"></div>
          <div class="field rail-sepa hidden"><label>BIC / SWIFT</label><input name="bic" class="mono" placeholder="COBADEFFXXX"></div>
          <div class="field rail-us hidden"><label>US ABA Routing (9 digits)</label><input name="routingNumber" class="mono" placeholder="021000021"></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-primary btn-sm">${SVG.shield} Save Payout Bank Account</button></div>
        </form>
      </div>
    </div>
  `;
}

// ---- VIEW 3: All Claims + Inline Built-In PDF.js Canvas Viewer ----
function renderClaimsView() {
  const all = state.claims || [];
  const filtered = claimFilter === 'all' ? all : all.filter(c => claimFilter === 'paid' ? (c.status === 'paid' || c.status === 'batchReserved') : c.status === claimFilter);
  const active = all.find(c => c.id === selectedClaimId) || filtered[0] || null;
  if (active && active.id !== selectedClaimId) selectedClaimId = active.id;

  return `
    <div class="page-head">
      <div><h1>All Claims &amp; Invoices</h1><p class="sub">Complete ledger with side-by-side line items and built-in PDF.js Evidence Viewer.</p></div>
      <div class="page-actions">
        <button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} File New Claim</button>
        <button type="button" id="btn-box-import" class="btn btn-secondary">${SVG.box} Import from Box</button>
      </div>
    </div>

    ${all.length === 0 ? `
      <div class="empty-state">
        <div class="empty-icon">${SVG.file}</div>
        <h2>No claims filed yet</h2>
        <p>Open the Agentic Claim Studio to upload &amp; order receipt PDFs/images, inspect extracted line items in the built-in PDF viewer, check policy, and submit.</p>
        <div class="empty-actions"><button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} File New Claim</button></div>
      </div>
    ` : `
      <div class="grid-main-side">
        <div class="card">
          <div class="card-head compact">
            <div><h2>Claims Register (${filtered.length})</h2><p class="muted">Select a claim to inspect its Evidence Packet PDF inline.</p></div>
            <div class="filter-bar">
              ${[['all', 'All'], ['draft', 'Draft'], ['pendingApproval', 'Pending'], ['approved', 'Approved'], ['paid', 'Disbursed']].map(([k, lbl]) => `
                <button type="button" class="filter-pill ${claimFilter === k ? 'active' : ''}" data-filter="${k}">${lbl}</button>
              `).join('')}
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>ID</th><th>Purpose</th><th>Status</th><th class="td-right">Amount</th></tr></thead>
              <tbody>
                ${filtered.length === 0 ? `<tr><td colspan="4" class="muted" style="text-align:center;padding:24px">No claims match this filter.</td></tr>` : filtered.map(c => {
                  const total = c.submission?.totalMinor ?? (c.draftData?.lines || []).reduce((s, l) => s + (l.amountMinor || 0), 0);
                  const ccy = c.submission?.currency ?? c.draftData?.reimbursementCurrency ?? state.baseCurrency;
                  return `
                    <tr class="selectable ${active && c.id === active.id ? 'selected' : ''}" data-select-claim="${esc(c.id)}">
                      <td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.id)}</td>
                      <td>
                        <div style="font-weight:600;color:var(--ink)">${esc(c.submission?.purpose || c.draftData?.purpose)}</div>
                        <div class="muted">${esc(c.costCentre)} · ${(c.receipts || []).length} receipt(s)</div>
                      </td>
                      <td>${fmtStatusBadge(c.status)}</td>
                      <td class="td-right mono" style="font-weight:600;color:var(--ink)">${fmtMoney(total, ccy)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
        ${active ? renderClaimDetailPanel(active) : '<div class="card"><p class="muted">Select a claim to inspect.</p></div>'}
      </div>
    `}
  `;
}

function renderClaimDetailPanel(claim) {
  const lines = claim.submission?.lines ?? claim.draftData?.lines ?? [];
  const total = claim.submission?.totalMinor ?? lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
  const ccy = claim.submission?.currency ?? claim.draftData?.reimbursementCurrency ?? state.baseCurrency;
  const isDraft = claim.status === 'draft' || claim.status === 'changesRequested';
  const isApprover = claim.status === 'pendingApproval' && (state.actor.roles.includes('approver') || state.actor.roles.includes('admin')) && claim.claimantId !== state.actor.id;

  return `
    <div class="card">
      <div class="card-head compact">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 class="mono">${esc(claim.id)}</h2>${fmtStatusBadge(claim.status)}
            <span class="badge ${claim.forensics.trustScore >= 80 ? 'ok' : 'danger'}">Trust ${claim.forensics.trustScore}/100</span>
          </div>
          <p class="muted" style="margin-top:3px">${esc(claim.submission?.purpose || claim.draftData?.purpose)}</p>
        </div>
        <strong class="mono" style="font-size:15px;color:var(--pine)">${fmtMoney(total, ccy)}</strong>
      </div>

      ${claim.mergedPacket?.boxPath ? `<div class="notice-strip ok" style="margin-bottom:10px"><strong>Archived in Box:</strong> <span class="mono">${esc(claim.mergedPacket.boxPath)}</span></div>` : ''}

      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px">
        ${isDraft ? `<button type="button" class="btn btn-brand btn-sm" data-resume-studio="${esc(claim.id)}">Open in Studio</button>` : ''}
        <button type="button" class="btn btn-secondary btn-sm" data-pdf="${esc(claim.id)}">${SVG.eye} Fullscreen PDF</button>
        <button type="button" class="btn btn-secondary btn-sm" data-brief="${esc(claim.id)}">${SVG.volume} 20s Brief</button>
        ${isApprover ? `<button type="button" class="btn btn-brand btn-sm" data-decide="${esc(claim.id)}" data-decision="approve">${SVG.check} Approve &amp; Box</button>` : ''}
      </div>

      <div class="table-wrap" style="margin-bottom:14px">
        <table class="data-table">
          <thead><tr><th>Merchant</th><th>Category</th><th>Page</th><th class="td-right">Amount</th></tr></thead>
          <tbody>
            ${lines.map(l => `
              <tr>
                <td><strong style="color:var(--ink)">${esc(l.merchant)}</strong><div class="muted">${esc(l.description || '')}</div></td>
                <td><span class="badge">${esc(l.category)}</span></td>
                <td><button type="button" class="pdfv-bm" data-detail-jump-page="${l.mergedPage || 1}">${esc(l.mergedRange || `p.${l.mergedPage || 1}`)}</button></td>
                <td class="td-right mono" style="font-weight:600">${fmtMoney(l.amountMinor, l.currency)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <!-- Built-In Inline PDF.js Canvas Viewer -->
      <div id="claim-detail-pdf-viewer" data-mount-claim-pdf="${esc(claim.id)}"></div>
    </div>
  `;
}

// ---- VIEW 4: Approvals Queue (with Inline Built-In PDF.js Viewer!) ----
function renderApprovalsView() {
  const pending = state.claims.filter(c => c.status === 'pendingApproval');
  const canApprove = state.actor.roles.includes('approver') || state.actor.roles.includes('admin');
  return `
    <div class="page-head">
      <div><h1>Approvals Queue</h1><p class="sub">WorkOS Separation of Duties · Built-in PDF Evidence Viewer · 20s Deepgram Briefs · Auto-archive to Box.</p></div>
      <div class="page-actions"><button type="button" class="btn btn-secondary" id="btn-sla-nudge">${SVG.mail} Send 48h SLA Reminders</button></div>
    </div>
    ${pending.length === 0 ? `<div class="empty-state"><div class="empty-icon">${SVG.check}</div><h2>Approvals queue is clear</h2><p>Submitted employee and external visitor claims appear here with their Cover-Indexed PDF viewer and Approval Brief.</p></div>` : pending.map(c => {
      const selfBlocked = c.claimantId === state.actor.id;
      const claimant = state.personas.find(p => p.id === c.claimantId)?.name || c.externalGuest?.name || c.claimantId;
      return `
        <div class="card">
          <div class="card-head compact">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <h2 class="mono">${esc(c.id)}</h2>${fmtStatusBadge(c.status)}
                <span class="badge ${c.forensics.trustScore >= 80 ? 'ok' : 'danger'}">Trust ${c.forensics.trustScore}/100</span>
              </div>
              <p class="muted" style="margin-top:4px">${esc(c.submission.purpose)} · Claimant: <strong>${esc(claimant)}</strong> · <span class="mono">${esc(c.costCentre)}</span></p>
            </div>
            <strong class="mono" style="font-size:17px;color:var(--pine)">${fmtMoney(c.submission.totalMinor, c.submission.currency)}</strong>
          </div>
          ${selfBlocked ? `<div class="notice-strip danger" style="margin-bottom:12px">Separation of Duties: You cannot approve your own claim. Switch to another Approver to review.</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
            <button type="button" class="btn btn-brand btn-sm" data-decide="${esc(c.id)}" data-decision="approve" ${!canApprove || selfBlocked || c.approverId !== state.actor.id ? 'disabled' : ''}>${SVG.check} Approve &amp; Archive to Box</button>
            <button type="button" class="btn btn-secondary btn-sm" data-brief="${esc(c.id)}">${SVG.volume} Play 20s Voice Brief</button>
            <button type="button" class="btn btn-secondary btn-sm" data-pdf="${esc(c.id)}">${SVG.eye} Fullscreen PDF</button>
            <button type="button" class="btn btn-danger btn-sm" data-decide="${esc(c.id)}" data-decision="requestChanges" ${!canApprove || selfBlocked || c.approverId !== state.actor.id ? 'disabled' : ''}>Request Revision</button>
          </div>
          <div data-mount-claim-pdf="${esc(c.id)}" data-compact-pdf="1"></div>
        </div>
      `;
    }).join('')}
  `;
}

// ---- VIEW 5: Disbursement & Bank Verification ----
function renderPayoutsView() {
  const approved = state.claims.filter(c => c.status === 'approved');
  const isFinance = state.actor.roles.includes('finance');
  const allBanks = Object.values(state.bankProfiles || {});
  return `
    <div class="page-head">
      <div><h1>Finance Disbursement &amp; Bank Security</h1><p class="sub">Verify onboarded bank rails, seal payout batches with automatic Fly.io Sprite Checkpoints, export BACS/SEPA XML, and mark disbursed.</p></div>
      <div class="page-actions"><button type="button" id="btn-create-batch" class="btn btn-brand" ${!isFinance || !approved.length ? 'disabled' : ''}>${SVG.bank} Seal ${esc(state.baseCurrency)} Batch (${approved.length} Ready)</button></div>
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Payout Batches</h2><p class="muted">Auto Sprite Checkpoint &rarr; UK BACS / SEPA XML / ERP CSV &rarr; Mark Disbursed.</p></div></div>
        ${(state.batches || []).length ? state.batches.map(b => `
          <div class="check-row" style="flex-direction:column;align-items:stretch;margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div><strong class="mono" style="color:var(--ink)">${esc(b.batchId)}</strong> <span class="badge ${b.status === 'disbursed' ? 'ok' : 'info'}">${b.status === 'disbursed' ? 'Disbursed' : 'Sealed'}</span></div>
              <strong class="mono">${fmtMoney(b.totalMinor, b.payoutCurrency)}</strong>
            </div>
            <div class="muted">${b.claimIds.length} claim(s) · Checkpoint <span class="mono">${esc(b.checkpointId)}</span></div>
            <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
              <a class="btn btn-secondary btn-xs" href="/api/finance/export/${encodeURIComponent(b.batchId)}/csv?actorId=${encodeURIComponent(actorId)}">${SVG.download} ERP CSV</a>
              <a class="btn btn-secondary btn-xs" href="/api/finance/export/${encodeURIComponent(b.batchId)}/bacs?actorId=${encodeURIComponent(actorId)}">${SVG.download} UK BACS</a>
              <a class="btn btn-secondary btn-xs" href="/api/finance/export/${encodeURIComponent(b.batchId)}/sepa?actorId=${encodeURIComponent(actorId)}">${SVG.download} SEPA XML</a>
              ${b.status !== 'disbursed' && isFinance ? `<button type="button" class="btn btn-brand btn-xs" data-disburse-batch="${esc(b.batchId)}">${SVG.check} Mark Disbursed</button>` : ''}
            </div>
          </div>
        `).join('') : '<p class="muted">No payout batches sealed yet.</p>'}
      </div>

      <div class="card">
        <div class="card-head compact"><div><h2>Bank Verification &amp; BEC Fraud Shield</h2><p class="muted">Verify onboarded employees and clear BEC holds before disbursement.</p></div></div>
        <div class="checklist">
          ${allBanks.length ? allBanks.map(b => `
            <div class="check-row">
              <div><strong style="color:var(--ink)">${esc(b.legalName)}</strong><div class="mono muted">${esc(b.maskedSummary)}</div></div>
              <div style="display:flex;gap:6px;align-items:center">
                ${b.bankChangeAlert ? `<span class="badge danger">BEC Hold</span>` : b.verifiedByFinance ? `<span class="badge ok">${SVG.check} Verified</span>` : `<span class="badge warn">Pending</span>`}
                ${(!b.verifiedByFinance || b.bankChangeAlert) && isFinance ? `<button type="button" class="btn btn-primary btn-xs" data-verify-bank="${esc(b.accountId)}">${SVG.check} Verify</button>` : ''}
              </div>
            </div>
          `).join('') : '<p class="muted">No bank accounts registered yet. Team members add theirs during onboarding or in My Bank &amp; Address.</p>'}
        </div>
      </div>
    </div>
  `;
}

// ---- VIEW 6: External Guests ----
function renderGuestsView() {
  const canInvite = state.actor.roles.includes('approver') || state.actor.roles.includes('admin');
  return `
    <div class="page-head"><div><h1>Zero-Seat External Visitors &amp; Contractors</h1><p class="sub">Invite visiting speakers, candidates, or contractors by email with OTP verification and built-in multi-receipt PDF merging.</p></div></div>
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Invite External Claimant</h2><p class="muted">Sends a SafeLinks-safe Magic Link and 6-digit OTP email via Resend.</p></div></div>
        <form id="guest-invite-form" class="form-grid">
          <div class="field"><label>Visitor Full Name</label><input name="guestName" placeholder="Full legal name" required></div>
          <div class="field"><label>Visitor Email</label><input name="guestEmail" type="email" placeholder="visitor@example.org" required></div>
          <div class="field"><label>Event / Engagement</label><input name="eventName" placeholder="e.g., Guest Lecture or Advisory Visit" required></div>
          <div class="field"><label>Cost Centre</label><select name="costCentre">${(state.costCentres || []).map(c => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-brand" ${!canInvite ? 'disabled' : ''}>${SVG.mail} Send External Invite &amp; OTP</button></div>
        </form>
      </div>
      <div class="card">
        <div class="card-head compact"><div><h2>External Invitations (${(state.guestInvitations || []).length})</h2><p class="muted">External visitors never consume corporate seats or see internal company data.</p></div></div>
        ${(state.guestInvitations || []).length === 0 ? '<p class="muted">No external visitors invited yet.</p>' : `
          <div class="table-wrap"><table class="data-table">
            <thead><tr><th>Visitor</th><th>Event</th><th>OTP</th><th>Status</th><th class="td-right">Portal</th></tr></thead>
            <tbody>${state.guestInvitations.map(g => `
              <tr>
                <td><strong style="color:var(--ink)">${esc(g.guestName)}</strong><div class="muted">${esc(g.guestEmail)}</div></td>
                <td>${esc(g.eventName)}</td><td class="mono">${esc(g.otpCode)}</td>
                <td><span class="badge ${g.status === 'submitted' ? 'ok' : 'info'}">${esc(g.status)}</span></td>
                <td class="td-right"><a class="btn btn-secondary btn-xs" href="/guest/${encodeURIComponent(g.token)}" target="_blank">Open ${SVG.external}</a></td>
              </tr>`).join('')}</tbody>
          </table></div>
        `}
      </div>
    </div>
  `;
}

// ---- VIEW 7: Team Onboarding & Full Enterprise RBAC (Single + Bulk + Inline Role Editor!) ----
function renderPeopleView() {
  const isAdmin = state.actor.roles.includes('admin');
  const invites = state.onboardingInvites || [];
  return `
    <div class="page-head">
      <div><h1>Team Onboarding &amp; RBAC</h1><p class="sub">Provision your entire organization, assign least-privilege roles, and send self-onboarding links so every employee sets up their bank rail.</p></div>
    </div>

    <div class="card">
      <div class="card-head compact"><div><h2>Organization Directory (${state.personas.length} member${state.personas.length === 1 ? '' : 's'})</h2><p class="muted">Manage RBAC permissions inline. Separation of Duties is enforced server-side.</p></div></div>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Member</th><th>Cost Centre</th><th>RBAC Roles</th><th>Bank Status</th><th class="td-right">Actions</th></tr></thead>
        <tbody>${state.personas.map(p => {
          const bp = state.bankProfiles?.[p.id];
          const isEditing = editingRolesUserId === p.id;
          return `
            <tr>
              <td><strong style="color:var(--ink)">${esc(p.name)}</strong> <span class="badge ${p.status === 'active' ? 'ok' : 'info'}">${esc(p.status)}</span><div class="mono muted">${esc(p.email)}</div></td>
              <td>${esc(p.department || '')} · <span class="mono">${esc(p.costCentre)}</span></td>
              <td>
                ${isEditing ? `
                  <form class="inline-roles-form" data-save-roles="${esc(p.id)}">
                    <div class="role-checks">
                      ${ALL_ASSIGNABLE_ROLES.map(r => `<label class="role-check"><input type="checkbox" name="roles" value="${r}" ${p.roles.includes(r) ? 'checked' : ''}>${r}</label>`).join('')}
                    </div>
                    <div style="margin-top:6px;display:flex;gap:6px">
                      <button type="submit" class="btn btn-brand btn-xs">Save Roles</button>
                      <button type="button" class="btn btn-secondary btn-xs" data-cancel-roles>Cancel</button>
                    </div>
                  </form>
                ` : p.roles.map(r => `<span class="badge">${esc(r)}</span>`).join(' ')}
              </td>
              <td>${bp ? (bp.verifiedByFinance ? '<span class="badge ok">Verified</span>' : '<span class="badge warn">Pending Finance</span>') : '<span class="muted">Not set</span>'}</td>
              <td class="td-right" style="white-space:nowrap">
                ${isAdmin && !isEditing ? `<button type="button" class="btn btn-secondary btn-xs" data-edit-roles="${esc(p.id)}">Edit Roles</button>` : ''}
                ${p.id === actorId ? '<span class="badge ok" style="margin-left:4px">Signed In</span>' : `<button type="button" class="btn btn-secondary btn-xs" style="margin-left:4px" data-jump-role="${esc(p.id)}">Act As</button>`}
              </td>
            </tr>
          `;
        }).join('')}</tbody>
      </table></div>
    </div>

    <div class="grid-2" style="margin-top:16px">
      <div class="card">
        <div class="card-head compact">
          <div><h2>Onboard Team Members</h2><p class="muted">Sends Resend onboarding emails with individual /onboard/:token bank setup links.</p></div>
          <div class="seg-control" style="width:190px">
            <button type="button" class="seg-opt ${peopleInviteMode === 'single' ? 'active' : ''}" data-invite-mode="single">Single</button>
            <button type="button" class="seg-opt ${peopleInviteMode === 'bulk' ? 'active' : ''}" data-invite-mode="bulk">Bulk CSV</button>
          </div>
        </div>

        ${peopleInviteMode === 'single' ? `
          <form id="invite-employee-form" class="form-grid">
            <div class="field"><label>Full Name</label><input name="name" placeholder="Full name" required></div>
            <div class="field"><label>Work Email</label><input name="email" type="email" placeholder="teammate@company.com" required></div>
            <div class="field"><label>Department</label><input name="department" placeholder="e.g., Engineering" required></div>
            <div class="field"><label>Cost Centre</label><select name="costCentre">${(state.costCentres || []).map(c => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select></div>
            <div class="field" style="grid-column:1/-1">
              <label>Assign RBAC Roles</label>
              <div class="role-checks">
                <label class="role-check"><input type="checkbox" name="roles" value="employee" checked>Employee</label>
                <label class="role-check"><input type="checkbox" name="roles" value="approver">Approver</label>
                <label class="role-check"><input type="checkbox" name="roles" value="finance">Finance Controller</label>
                <label class="role-check"><input type="checkbox" name="roles" value="legal">Legal / Compliance</label>
                <label class="role-check"><input type="checkbox" name="roles" value="auditor">Auditor</label>
                <label class="role-check"><input type="checkbox" name="roles" value="admin">Org Admin</label>
              </div>
            </div>
            <div style="grid-column:1/-1"><button type="submit" class="btn btn-brand" ${!isAdmin ? 'disabled' : ''}>${SVG.userPlus} Send Invite Email &amp; Onboarding Link</button></div>
          </form>
        ` : `
          <form id="bulk-invite-form">
            <div class="field">
              <label>Paste Team Roster (one per line: Name, Email, Department, Role)</label>
              <textarea name="roster" rows="5" class="mono" placeholder="Sarah Lin, sarah@company.com, Engineering, approver&#10;David Osei, david@company.com, Finance, finance&#10;Priya Nair, priya@company.com, Product, employee" required></textarea>
            </div>
            <button type="submit" class="btn btn-brand" style="margin-top:12px" ${!isAdmin ? 'disabled' : ''}>${SVG.userPlus} Invite Whole Team via Email</button>
          </form>
        `}

        ${invites.length ? `
          <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line)">
            <h3 style="margin-bottom:8px">Self-Onboarding Invitations (${invites.length})</h3>
            <div class="checklist">
              ${invites.map(inv => `
                <div class="check-row">
                  <div>
                    <strong style="color:var(--ink)">${esc(inv.name)}</strong> <span class="badge ${inv.status === 'completed' ? 'ok' : 'info'}">${esc(inv.status)}</span>
                    <div class="mono muted">OTP: ${esc(inv.otpCode)} · ${esc(inv.email)}</div>
                  </div>
                  <a class="btn btn-soft btn-xs" href="/onboard/${encodeURIComponent(inv.token)}" target="_blank">Open Portal ${SVG.external}</a>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <div class="card-head compact"><div><h2>OOO Approver Delegations</h2><p class="muted">Time-bounded 7-day approval coverage while preserving audit trail.</p></div></div>
        <form id="delegation-form" class="form-grid">
          <div class="field"><label>Delegating Approver</label><select name="fromAccountId">${state.personas.filter(p => p.roles.includes('approver')).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Delegate</label><select name="delegateId">${state.personas.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-secondary" ${!isAdmin || state.personas.length < 2 ? 'disabled' : ''}>Grant 7-Day Coverage</button></div>
        </form>
        <div class="checklist" style="margin-top:12px">
          ${(state.delegations || []).map(d => `<div class="check-row"><span><strong>${esc(d.delegationId)}</strong> · ${esc(d.fromAccountId)} &rarr; ${esc(d.delegateId)} (${d.revoked ? 'Revoked' : 'Active'})</span>${!d.revoked && isAdmin ? `<button type="button" class="btn btn-danger btn-xs" data-revoke-del="${esc(d.delegationId)}">Revoke</button>` : ''}</div>`).join('') || '<p class="muted">No active delegations.</p>'}
        </div>
      </div>
    </div>
  `;
}

// ---- VIEW 8, 9, 10, 11: Compliance, Email Outbox, Organization Setup, Sprite & Connectors ----
function renderComplianceView() {
  const isLegal = state.actor.roles.includes('legal') || state.actor.roles.includes('admin');
  return `
    <div class="page-head">
      <div><h1>Compliance, Legal Holds &amp; Audit</h1><p class="sub">Retention (${esc(state.retentionCode)}), UKBA/FCPA screening, GDPR Art. 17 controls, and Box Regulator Audit Rooms.</p></div>
      <div class="page-actions"><button type="button" id="btn-audit-pack" class="btn btn-brand" ${!isLegal ? 'disabled' : ''}>${SVG.box} Publish Box Audit Room</button></div>
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Legal Hold Preservation</h2><p class="muted">Triggers a Sprite Checkpoint and blocks GDPR Art. 17 erasure until formally released.</p></div></div>
        <form id="hold-form" class="form-grid">
          <div class="field"><label>Matter ID</label><input name="matterId" placeholder="AUDIT-2026-01" required></div>
          <div class="field"><label>Custodian</label><select name="targetId">${state.personas.map(p => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.id)})</option>`).join('')}</select></div>
          <div class="field" style="grid-column:1/-1"><label>Legal Basis</label><input name="reason" placeholder="Statutory tax or regulatory preservation" required></div>
          <div style="grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap">
            <button type="submit" class="btn btn-primary btn-sm" ${!isLegal ? 'disabled' : ''}>${SVG.shield} Place Legal Hold</button>
            <button type="button" id="btn-gdpr-test" class="btn btn-danger btn-sm" ${!isLegal ? 'disabled' : ''}>Test GDPR Art. 17 Erasure</button>
          </div>
        </form>
        <div class="checklist" style="margin-top:14px">
          ${(state.legalHolds || []).map(h => `<div class="check-row"><div><strong class="mono">${esc(h.holdId)} (${esc(h.matterId)})</strong> <span class="badge ${h.status === 'active' ? 'warn' : 'ok'}">${esc(h.status)}</span><div class="muted">${esc(h.targetId)} — ${esc(h.reason)}</div></div>${h.status === 'active' && isLegal ? `<button type="button" class="btn btn-secondary btn-xs" data-release-hold="${esc(h.holdId)}">Release</button>` : ''}</div>`).join('') || '<p class="muted">No active legal holds.</p>'}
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
      ${(state.emailOutbox || []).length === 0 ? '<p class="muted" style="text-align:center;padding:24px">No emails dispatched yet.</p>' : `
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
      <div><h1>Organization Setup &amp; Governance</h1><p class="sub">Legal entity, tax retention, Box Vault paths, cost centres, and workspace lifecycle.</p></div>
      <div class="page-actions">
        <span class="badge ${r.percent === 100 ? 'ok' : 'warn'}">${SVG.check} Readiness: ${r.passed}/${r.total} (${r.percent}%)</span>
        <button type="button" id="btn-factory-reset" class="btn btn-danger btn-sm">Reset Workspace</button>
      </div>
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
        <div class="card-head compact"><div><h2>Go-Live Readiness Checklist</h2><p class="muted">Continuous governance check across roles, cost centres, and connectors.</p></div></div>
        <div class="checklist">${r.checks.map(ch => `<div class="check-row"><span>${esc(ch.label)}</span><span class="badge ${ch.ok ? 'ok' : 'warn'}">${ch.ok ? 'Pass' : 'Action Needed'}</span></div>`).join('')}</div>
      </div>
    </div>
    <div class="card" style="margin-top:16px">
      <div class="card-head compact"><div><h2>Cost Centres &amp; Independent Approver Chains</h2><p class="muted">Assign distinct Primary and Backup Approvers for Separation of Duties.</p></div></div>
      <div class="table-wrap" style="margin-bottom:14px"><table class="data-table">
        <thead><tr><th>Code</th><th>Department</th><th>Primary Approver</th><th>Backup Approver</th><th>SLA</th></tr></thead>
        <tbody>${(state.costCentres || []).map(c => `<tr><td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.code)}</td><td>${esc(c.name)}</td><td>${esc(state.personas.find(p => p.id === c.primaryApproverId)?.name || c.primaryApproverId || '—')}</td><td>${esc(state.personas.find(p => p.id === c.backupApproverId)?.name || c.backupApproverId || 'Unassigned')}</td><td class="mono">${c.slaHours}h</td></tr>`).join('')}</tbody>
      </table></div>
      <form id="cc-form" class="form-grid">
        <div class="field"><label>Cost Centre Code</label><input name="code" class="mono" placeholder="ENG-UK" required></div>
        <div class="field"><label>Display Name</label><input name="name" placeholder="Engineering" required></div>
        <div class="field"><label>Primary Approver</label><select name="primaryApproverId">${state.personas.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Backup Approver (Must Differ)</label><select name="backupApproverId">${state.personas.slice().reverse().map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
        <div style="grid-column:1/-1"><button type="submit" class="btn btn-secondary" ${!isAdmin || state.personas.length < 2 ? 'disabled' : ''}>${SVG.plus} Save Cost Centre</button></div>
      </form>
    </div>
  `;
}

function renderConnectorsView() {
  const liveCount = (state.connectors || []).filter(c => c.mode === 'LIVE_GATEWAY').length;
  return `
    <div class="page-head">
      <div><h1>Fly.io Sprite &amp; Zero-Secret Connectors</h1><p class="sub">Persistent microVM <span class="mono">${esc(state.spriteId)}</span> (${state.runningOnSprite ? 'Live Fly.io Sprite' : 'Local Preview'}) · <strong>${liveCount}/${(state.connectors || []).length} Live</strong> · <strong>0 API keys on compute</strong>.</p></div>
      <div class="page-actions">
        <button type="button" id="btn-refresh-connectors" class="btn btn-soft">${SVG.check} Refresh Live Status</button>
        <button type="button" id="btn-checkpoint" class="btn btn-brand">${SVG.camera} Create Sprite Checkpoint</button>
      </div>
    </div>

    <div class="notice-strip ok" style="margin-bottom:16px">
      <strong>How to connect Box, Resend, Deepgram, Pinecone &amp; Gemini (Zero Keys on Disk):</strong>
      Click <strong>Connect in Fly.io &nearr;</strong> on any card below, authorize or paste your key in the Fly.io Dashboard (ensuring <span class="mono">${esc(state.spriteId)}</span> is selected), then return here and click <strong>Refresh Live Status</strong> — the connector upgrades instantly from Sandbox to <strong>Live Gateway</strong>.
    </div>

    <div class="grid-3">
      ${(state.connectors || []).map(c => `
        <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><strong style="color:var(--ink)">${esc(c.displayName)}</strong><span class="badge ${c.mode === 'LIVE_GATEWAY' ? 'ok' : 'info'}">${c.mode === 'LIVE_GATEWAY' ? 'Live Gateway' : 'Sandbox'}</span></div>
            <div class="muted" style="margin-top:2px;font-size:11.5px">${esc(c.category)} · ${esc(c.authKind || 'Gateway')}</div>
            <p class="muted" style="margin-top:8px">${esc(c.role)}</p>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding-top:10px;border-top:1px solid var(--line);flex-wrap:wrap">
            <button type="button" class="btn btn-secondary btn-xs" data-test-connector="${esc(c.id)}">Test Probe</button>
            ${c.mode !== 'LIVE_GATEWAY' && c.setupUrl ? `<a class="btn btn-brand btn-xs" href="${esc(c.setupUrl)}" target="_blank" rel="noopener">Connect in Fly.io ${SVG.external}</a>` : `<span class="badge ok">${SVG.check} Live Gateway</span>`}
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
        <div class="card-head compact"><div><h2>Sprite Whole-Disk Checkpoints</h2><p class="muted">Snapshots taken before Finance batch closures &amp; Legal Holds.</p></div></div>
        <div class="checklist">${(state.checkpoints || []).map(cp => `<div class="check-row"><div><strong class="mono" style="color:var(--ink)">${esc(cp.checkpointId)}</strong><div class="muted">${esc(cp.triggerReason)}</div></div><span class="badge info">${esc(cp.mode)}</span></div>`).join('') || '<p class="muted">No checkpoints recorded yet.</p>'}</div>
      </div>
    </div>
  `;
}

function mountVisibleInlinePdfViewers() {
  document.querySelectorAll('[data-mount-claim-pdf]').forEach(container => {
    const cid = container.dataset.mountClaimPdf;
    const claim = state.claims.find(c => c.id === cid);
    if (!claim) return;
    const compact = container.dataset.compactPdf === '1';
    const pdfUrl = `/api/claims/${encodeURIComponent(cid)}/packet.pdf?actorId=${encodeURIComponent(actorId)}&t=${Date.now()}`;
    mountPdfViewer(container, { pdfUrl, claim, initialPage: 1, height: compact ? '420px' : '480px', compact });
  });
}

function renderScreen() {
  const el = $('#screen');
  if (activeTab === 'claims') el.innerHTML = renderClaimsView();
  else if (activeTab === 'profile') el.innerHTML = renderProfileView();
  else if (activeTab === 'approvals') el.innerHTML = renderApprovalsView();
  else if (activeTab === 'payouts') el.innerHTML = renderPayoutsView();
  else if (activeTab === 'guests') el.innerHTML = renderGuestsView();
  else if (activeTab === 'people') el.innerHTML = renderPeopleView();
  else if (activeTab === 'compliance') el.innerHTML = renderComplianceView();
  else if (activeTab === 'notifications') el.innerHTML = renderNotificationsView();
  else if (activeTab === 'setup') el.innerHTML = renderSetupView();
  else if (activeTab === 'connectors') el.innerHTML = renderConnectorsView();
  else el.innerHTML = renderOverviewView();

  mountVisibleInlinePdfViewers();

  const prSel = $('#profile-rail-select');
  if (prSel) {
    const syncRail = () => {
      const r = prSel.value;
      document.querySelectorAll('.rail-uk').forEach(x => x.classList.toggle('hidden', r !== 'uk_bacs'));
      document.querySelectorAll('.rail-sepa').forEach(x => x.classList.toggle('hidden', r !== 'sepa_iban'));
      document.querySelectorAll('.rail-us').forEach(x => x.classList.toggle('hidden', r !== 'us_ach'));
    };
    prSel.addEventListener('change', syncRail);
    syncRail();
  }
}

function renderAll() {
  if (!state) return;
  const configured = Boolean(state.configured);
  $('#bootstrap-shell').classList.toggle('hidden', configured);
  $('#app-shell').classList.toggle('hidden', !configured);
  if (!configured) {
    renderBootstrapScreen();
    return;
  }
  renderChrome();
  renderAgentFeed();
  renderTraces();
  renderScreen();
}

// =========================================================================
// DELEGATED EVENTS
// =========================================================================
document.addEventListener('click', async (e) => {
  if (e.target.closest('#btn-bootstrap-sandbox')) {
    try {
      const res = await api('/api/demo/load', { method: 'POST' });
      actorId = res.defaultActorId || 'acct-alex';
      localStorage.setItem('claimit_actor', actorId);
      activeTab = 'overview'; location.hash = 'overview';
      showToast('Sandbox evaluation organization loaded.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-factory-reset')) {
    if (!confirm('Reset workspace to a clean unconfigured organization?')) return;
    try {
      await api('/api/demo/reset', { method: 'POST' });
      actorId = ''; localStorage.removeItem('claimit_actor');
      selectedClaimId = null; studioDraftId = null;
      showToast('Workspace reset to clean first-run setup.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const tab = e.target.closest('[data-tab]');
  if (tab) { e.preventDefault(); activeTab = tab.dataset.tab; location.hash = activeTab; renderAll(); return; }

  const jumpRole = e.target.closest('[data-jump-role]');
  if (jumpRole) { await switchPersona(jumpRole.dataset.jumpRole, jumpRole.dataset.jumpTab || null); return; }

  const editRoles = e.target.closest('[data-edit-roles]');
  if (editRoles) { editingRolesUserId = editRoles.dataset.editRoles; renderScreen(); return; }
  if (e.target.closest('[data-cancel-roles]')) { editingRolesUserId = null; renderScreen(); return; }

  const invMode = e.target.closest('[data-invite-mode]');
  if (invMode) { peopleInviteMode = invMode.dataset.inviteMode; renderScreen(); return; }

  if (e.target.closest('#btn-open-new-claim') || e.target.closest('[data-open-new-claim]')) { openClaimStudio(null, 1); return; }

  const resumeBtn = e.target.closest('[data-resume-studio]');
  if (resumeBtn) { openClaimStudio(resumeBtn.dataset.resumeStudio, 2); return; }

  // Jump inline PDF.js viewer to exact receipt page
  const studioJump = e.target.closest('[data-studio-jump-page]');
  if (studioJump) { getPdfViewer($('#studio-pdf-viewer'))?.jumpToPage(Number(studioJump.dataset.studioJumpPage)); return; }

  const detailJump = e.target.closest('[data-detail-jump-page]');
  if (detailJump) { getPdfViewer($('#claim-detail-pdf-viewer'))?.jumpToPage(Number(detailJump.dataset.detailJumpPage)); return; }

  if (e.target.closest('#btn-studio-sample-trip')) {
    studioBusyText = 'Generating 5 sample receipt PDFs, extracting line items & merging Cover-Indexed PDF…';
    renderStudio();
    try {
      const res = await api('/api/claims/sample-trip', { method: 'POST' });
      studioDraftId = res.claim.id; selectedClaimId = res.claim.id; studioPdfBust++; studioStep = 1;
      showToast(`5 sample receipts merged into ${res.claim.id}.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    finally { studioBusyText = ''; renderStudio(); }
    return;
  }

  if (e.target.closest('#btn-studio-box-pull')) {
    studioBusyText = 'Importing receipts from Box /ClaimIT/Inbox…';
    renderStudio();
    try {
      const res = await api('/api/connectors/box/ingest', { method: 'POST' });
      studioDraftId = res.claim.id; selectedClaimId = res.claim.id; studioPdfBust++; studioStep = 1;
      showToast(`Imported ${res.ingested} receipt(s) from Box into ${res.claim.id}.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    finally { studioBusyText = ''; renderStudio(); }
    return;
  }

  const studioModeBtn = e.target.closest('[data-studio-mode]');
  if (studioModeBtn) { studioMode = studioModeBtn.dataset.studioMode; renderStudio(); return; }

  const studioStepBtn = e.target.closest('[data-studio-step]');
  if (studioStepBtn && !studioStepBtn.disabled) {
    studioStep = Number(studioStepBtn.dataset.studioStep);
    renderStudio();
    if (studioStep === 3) await runStudioPolicyCheck();
    return;
  }

  if (e.target.closest('#btn-studio-goto-policy') || e.target.closest('#btn-studio-recheck')) { studioStep = 3; await runStudioPolicyCheck(); return; }
  if (e.target.closest('#btn-studio-explain-policy')) { await explainPolicy({ question: 'Explain our travel, lodging, meals, and receipt expense policy caps' }); return; }

  const studioMove = e.target.closest('[data-studio-move]');
  if (studioMove && studioDraftId) {
    studioBusyText = 'Reordering receipts & re-merging Evidence Packet PDF…';
    renderStudio();
    try {
      await api(`/api/claims/${encodeURIComponent(studioDraftId)}/reorder`, { method: 'POST', body: { fromIndex: Number(studioMove.dataset.studioMove), toIndex: Number(studioMove.dataset.to) } });
      studioPdfBust++;
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    finally { studioBusyText = ''; renderStudio(); }
    return;
  }

  const delRcpt = e.target.closest('[data-studio-del-rcpt]');
  if (delRcpt && studioDraftId) {
    try { await api(`/api/claims/${encodeURIComponent(studioDraftId)}/receipts/${encodeURIComponent(delRcpt.dataset.studioDelRcpt)}`, { method: 'DELETE' }); studioPdfBust++; await refreshState(); }
    catch (err) { showToast(err.message, true); }
    return;
  }

  const delLine = e.target.closest('[data-studio-del-line]');
  if (delLine && studioDraftId) {
    try { await api(`/api/claims/${encodeURIComponent(studioDraftId)}/lines/${encodeURIComponent(delLine.dataset.studioDelLine)}`, { method: 'DELETE' }); await refreshState(); }
    catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-studio-add-line') && studioDraftId) {
    const merchant = prompt('Merchant name:'); if (!merchant) return;
    const amountDecimal = prompt('Amount (decimal):'); if (!amountDecimal) return;
    try { await api(`/api/claims/${encodeURIComponent(studioDraftId)}/lines`, { method: 'POST', body: { merchant, amountDecimal, category: 'transport' } }); await refreshState(); }
    catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-studio-voice-note') && studioDraftId) { await startOrStopVoice(e.target.closest('button'), studioDraftId); return; }

  const fixReason = e.target.closest('[data-studio-fix-reason]');
  if (fixReason && studioDraftId) {
    const draft = getStudioDraft();
    const line = (draft?.draftData?.lines || []).find(l => l.id === fixReason.dataset.studioFixReason) || draft?.draftData?.lines?.[0];
    if (line) {
      const reason = prompt(`Policy justification for ${line.merchant}:`, line.exceptionReason || '');
      if (reason !== null && reason.trim()) {
        await api(`/api/claims/${encodeURIComponent(studioDraftId)}/line`, { method: 'PATCH', body: { lineId: line.id, exceptionReason: reason.trim() } });
        await refreshState();
        await runStudioPolicyCheck();
      }
    }
    return;
  }

  if (e.target.closest('#btn-studio-goto-bank')) { $('#claim-studio-modal').hidden = true; activeTab = 'profile'; location.hash = 'profile'; renderAll(); return; }
  if (e.target.closest('#btn-studio-goto-people')) { $('#claim-studio-modal').hidden = true; activeTab = 'people'; location.hash = 'people'; renderAll(); return; }

  if (e.target.closest('#btn-studio-final-submit') && studioDraftId) {
    const att = $('#studio-attest-check');
    if (att && !att.checked) { showToast('Tick the attestation checkbox before submitting.', true); return; }
    try {
      const res = await api(`/api/claims/${encodeURIComponent(studioDraftId)}/submit`, { method: 'POST', body: {} });
      $('#claim-studio-modal').hidden = true;
      selectedClaimId = res.claim.id; activeTab = 'claims'; location.hash = 'claims';
      showToast(`Submitted ${res.claim.id} — approver notified via Resend.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#studio-cancel-btn')) { $('#claim-studio-modal').hidden = true; return; }

  const openDetail = e.target.closest('[data-open-claim-detail]');
  if (openDetail && !e.target.closest('[data-resume-studio]')) { selectedClaimId = openDetail.dataset.openClaimDetail; activeTab = 'claims'; location.hash = 'claims'; renderAll(); return; }

  const selClaim = e.target.closest('[data-select-claim]');
  if (selClaim) { selectedClaimId = selClaim.dataset.selectClaim; renderScreen(); return; }

  const filt = e.target.closest('[data-filter]');
  if (filt) { claimFilter = filt.dataset.filter; renderScreen(); return; }

  const explainQ = e.target.closest('[data-explain-q]');
  if (explainQ) { await explainPolicy({ question: explainQ.dataset.explainQ }); return; }

  const explainRule = e.target.closest('[data-explain-rule]');
  if (explainRule) { await explainPolicy({ ruleId: explainRule.dataset.explainRule }); return; }

  if (e.target.closest('#btn-box-import') || e.target.closest('#btn-empty-box')) {
    try {
      const res = await api('/api/connectors/box/ingest', { method: 'POST' });
      selectedClaimId = res.claim.id; openClaimStudio(res.claim.id, 2);
      showToast(`Imported ${res.ingested} receipt(s) from Box into ${res.claim.id}.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-drawer-mic') || e.target.closest('#btn-overview-voice')) { await startOrStopVoice(e.target.closest('button'), activeTab === 'claims' ? selectedClaimId : null); return; }

  const pdfBtn = e.target.closest('[data-pdf]');
  if (pdfBtn) { openPdfModal(pdfBtn.dataset.pdf); return; }

  const briefBtn = e.target.closest('[data-brief]');
  if (briefBtn) {
    try { playSpokenAudio(await api(`/api/claims/${encodeURIComponent(briefBtn.dataset.brief)}/brief-audio`, { method: 'POST' }), 'Approval Brief'); await refreshState(); }
    catch (err) { showToast(err.message, true); }
    return;
  }

  const decBtn = e.target.closest('[data-decide]');
  if (decBtn) {
    try {
      const decision = decBtn.dataset.decision;
      await api(`/api/claims/${encodeURIComponent(decBtn.dataset.decide)}/decide`, { method: 'POST', body: { decision, reason: decision === 'approve' ? 'Approved via claimIT' : 'Clarification requested.', acknowledgeExceptions: true } });
      showToast(decision === 'approve' ? 'Approved, archived to Box & claimant notified.' : 'Returned for revision.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const disbBtn = e.target.closest('[data-disburse-batch]');
  if (disbBtn) {
    try {
      await api(`/api/finance/batches/${encodeURIComponent(disbBtn.dataset.disburseBatch)}/disburse`, { method: 'POST' });
      showToast(`Batch ${disbBtn.dataset.disburseBatch} marked Disbursed & confirmation emails sent.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const delAddr = e.target.closest('[data-del-addr]');
  if (delAddr) {
    try { await api(`/api/addresses/${encodeURIComponent(delAddr.dataset.delAddr)}`, { method: 'DELETE' }); showToast('Address removed.'); await refreshState(); }
    catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-create-batch')) {
    try { const res = await api('/api/finance/batch', { method: 'POST', body: { payoutCurrency: state.baseCurrency } }); showToast(`Batch ${res.batch.batchId} sealed + Checkpoint ${res.checkpoint.checkpointId}.`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.closest('#btn-sla-nudge')) {
    try { const res = await api('/api/notifications/sla-nudge', { method: 'POST' }); showToast(`Dispatched ${res.nudgesSent} SLA reminder(s) via Resend.`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.closest('#btn-audit-pack')) {
    try { const res = await api('/api/legal/audit-pack', { method: 'POST', body: { matterId: 'REGULATOR-AUDIT' } }); showToast(`Published Box Audit Room (${res.boxRoom.folderName}).`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.closest('#btn-gdpr-test')) {
    const targetId = state.personas[0]?.id;
    try { const res = await api('/api/legal/gdpr-pseudonymize', { method: 'POST', body: { targetAccountId: targetId } }); showToast(`Pseudonymised as ${res.pseudoId}.`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.closest('#btn-refresh-connectors')) {
    try {
      const res = await api('/api/connectors/refresh', { method: 'POST' });
      const live = (res.connectors || []).filter(c => c.mode === 'LIVE_GATEWAY').length;
      showToast(`Connector discovery refreshed: ${live}/${res.connectors.length} Live Gateway.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.dataset.testConnector) {
    try {
      const res = await api(`/api/connectors/${encodeURIComponent(e.target.dataset.testConnector)}/test`, { method: 'POST' });
      showToast(`${res.providerId.toUpperCase()} probe: HTTP ${res.statusCode} · ${res.mode} · 0 secrets on Sprite.`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.closest('#btn-checkpoint')) {
    try { const res = await api('/api/checkpoints', { method: 'POST', body: { label: 'manual-checkpoint' } }); showToast(`Sprite Checkpoint ${res.checkpoint.checkpointId} captured.`); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.dataset.verifyBank) {
    try { await api('/api/bank-profile/verify', { method: 'POST', body: { accountId: e.target.dataset.verifyBank } }); showToast('Bank account verified by Finance.'); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  } else if (e.target.dataset.releaseHold) {
    const note = prompt('Formal release note:', 'Audit completed and cleared.');
    if (note) { try { await api('/api/legal/holds/release', { method: 'POST', body: { holdId: e.target.dataset.releaseHold, releaseNote: note } }); showToast('Legal hold released.'); await refreshState(); } catch (err) { showToast(err.message, true); } }
  } else if (e.target.dataset.revokeDel) {
    try { await api('/api/people/delegations/revoke', { method: 'POST', body: { delegationId: e.target.dataset.revokeDel } }); showToast('Delegation revoked.'); await refreshState(); }
    catch (err) { showToast(err.message, true); }
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);
  const body = Object.fromEntries(fd.entries());
  try {
    if (form.id === 'bootstrap-form') {
      const res = await api('/api/org/bootstrap', { method: 'POST', body });
      actorId = res.admin.id;
      localStorage.setItem('claimit_actor', actorId);
      activeTab = 'overview'; location.hash = 'overview';
      showToast(`Organization "${res.entityName}" created. Signed in as ${res.admin.name}.`);
      await refreshState();
      return;
    }
    if (form.classList.contains('inline-roles-form')) {
      const roles = fd.getAll('roles');
      await api(`/api/people/${encodeURIComponent(form.dataset.saveRoles)}/roles`, { method: 'PATCH', body: { roles } });
      editingRolesUserId = null;
      showToast('RBAC roles updated.');
      await refreshState();
      return;
    }
    if (form.id === 'studio-manual-form') {
      const res = await api('/api/claims', { method: 'POST', body: { ...body, submitImmediately: false } });
      studioDraftId = res.claim.id; selectedClaimId = res.claim.id; studioPdfBust++; studioStep = 3;
      await refreshState();
      await runStudioPolicyCheck();
      return;
    }
    if (form.id === 'invite-employee-form') {
      const roles = fd.getAll('roles');
      const res = await api('/api/people/invite', { method: 'POST', body: { ...body, roles: roles.length ? roles : ['employee'] } });
      form.reset();
      showToast(`Onboarding invite emailed to ${res.user.name} (OTP: ${res.invite.otpCode}).`);
    } else if (form.id === 'bulk-invite-form') {
      const rows = String(body.roster || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const members = rows.map(line => {
        const [name, email, department = 'General', role = 'employee'] = line.split(',').map(s => s.trim());
        return { name, email, department, roles: [role.toLowerCase()] };
      });
      const res = await api('/api/people/invite-bulk', { method: 'POST', body: { members } });
      form.reset();
      showToast(`Invited ${res.invitedCount} team member(s) & dispatched onboarding emails.`);
    } else if (form.id === 'agent-form') {
      const input = $('#agent-input');
      const msg = input.value.trim(); if (!msg) return;
      input.value = '';
      const res = await api('/api/agent/chat', { method: 'POST', body: { message: msg, activeClaimId: selectedClaimId } });
      if (res.script) playSpokenAudio(res, 'Deepgram Policy Guide');
      if (res.claim?.id) selectedClaimId = res.claim.id;
    } else if (form.id === 'address-form') { await api('/api/addresses', { method: 'POST', body }); form.reset(); showToast('Address saved.'); }
    else if (form.id === 'bank-form') { const res = await api('/api/bank-profile', { method: 'POST', body }); showToast(res.bankChangeAlert ? 'BEC Hold triggered & Finance alerted.' : 'Payout bank rail saved.'); }
    else if (form.id === 'setup-form') { await api('/api/setup', { method: 'POST', body }); showToast('Organization configuration saved.'); }
    else if (form.id === 'cc-form') { await api('/api/setup/cost-centres', { method: 'POST', body }); form.reset(); showToast('Cost centre saved.'); }
    else if (form.id === 'delegation-form') { await api('/api/people/delegations', { method: 'POST', body }); showToast('7-day approval coverage granted.'); }
    else if (form.id === 'guest-invite-form') { const res = await api('/api/guests/invite', { method: 'POST', body }); form.reset(); showToast(`External invite emailed (OTP: ${res.invite.otpCode}).`); }
    else if (form.id === 'hold-form') { const res = await api('/api/legal/holds', { method: 'POST', body }); showToast(`Legal Hold placed + Checkpoint ${res.checkpoint.checkpointId}.`); }
    await refreshState();
  } catch (err) { showToast(err.message, true); }
});

window.addEventListener('DOMContentLoaded', async () => {
  $('#persona-select').addEventListener('change', async (e) => { await switchPersona(e.target.value); });
  $('#agent-toggle').addEventListener('click', () => { $('#trace-drawer').hidden = true; $('#agent-drawer').hidden = !$('#agent-drawer').hidden; });
  $('#agent-close').addEventListener('click', () => { $('#agent-drawer').hidden = true; });
  $('#trace-toggle').addEventListener('click', () => { $('#agent-drawer').hidden = true; $('#trace-drawer').hidden = !$('#trace-drawer').hidden; });
  $('#trace-close').addEventListener('click', () => { $('#trace-drawer').hidden = true; });
  $('#pdf-close').addEventListener('click', () => { $('#pdf-modal').hidden = true; $('#pdf-modal-mount').innerHTML = ''; });
  $('#studio-close').addEventListener('click', () => { $('#claim-studio-modal').hidden = true; });

  await refreshState();
  setupSse();
});
