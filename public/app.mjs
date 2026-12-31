// claimIT Enterprise v5 — Agentic Claim Studio, Employee Self-Onboarding & Full RBAC Lifecycle
// 4-Step Agentic Studio (Upload & Drag-Order Receipts -> Auto-Extract & Live Merged PDF -> Pre-Submit Policy Check -> Bank, Attest & Submit)
// Employee Self-Onboarding (/onboard/:token) · Saved Addresses & Bank Accounts · Deepgram Spoken Policy · Box Vault · Resend · Sprite Checkpoints

const urlParams = new URLSearchParams(location.search);
let state = null;
let actorId = urlParams.get('actorId') || localStorage.getItem('claimit_actor') || 'acct-alex';
if (urlParams.get('actorId')) localStorage.setItem('claimit_actor', actorId);
let activeTab = (location.hash || '#overview').replace('#', '') || 'overview';
let selectedClaimId = null;
let claimFilter = 'all';

// Agentic Claim Studio modal state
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
  plus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  upload: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  box: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
  mic: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/></svg>`,
  volume: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  shield: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  eye: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  check: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  send: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  file: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
  mail: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`,
  bank: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>`,
  play: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>`,
  arrowRight: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
  arrowLeft: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  download: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  camera: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  external: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  userPlus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>`,
  grip: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/></svg>`,
  sparkles: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg>`,
  trash: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
  mapPin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`
};

const PAGE_TITLES = {
  overview: 'Overview',
  claims: 'All Claims',
  profile: 'My Bank & Address',
  approvals: 'Approvals',
  payouts: 'Disbursement & Batches',
  guests: 'External Guests',
  people: 'People & RBAC',
  compliance: 'Compliance & Audit',
  notifications: 'Email Outbox',
  setup: 'Enterprise Setup',
  connectors: 'Sprite & Connectors'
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
    batchReserved: ['Batch Sealed', 'violet'],
    paid: ['Disbursed', 'ok'],
    changesRequested: ['Changes Requested', 'warn'],
    rejected: ['Rejected', 'danger']
  };
  const [label, tone] = map[status] || [status, ''];
  return `<span class="badge ${tone}">${esc(label)}</span>`;
}

// Tasteful celebratory particle burst on Claim Submit / Batch Disburse
function launchConfetti() {
  const canvas = $('#confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ['#4f46e5', '#7c3aed', '#10b981', '#2563eb', '#f59e0b'];
  const particles = Array.from({ length: 68 }, () => ({
    x: canvas.width * (0.25 + Math.random() * 0.5),
    y: canvas.height * 0.28,
    vx: (Math.random() - 0.5) * 9,
    vy: -Math.random() * 8 - 2,
    size: 4 + Math.random() * 5,
    rot: Math.random() * 360,
    vrot: (Math.random() - 0.5) * 12,
    color: colors[Math.floor(Math.random() * colors.length)],
    life: 75 + Math.random() * 35
  }));
  let frame = 0;
  const tick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of particles) {
      if (p.life <= 0) continue;
      alive = true;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.24;
      p.rot += p.vrot;
      p.life -= 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 30));
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    if (alive && frame++ < 130) requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
  requestAnimationFrame(tick);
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

function setSpeakingIndicator(active, label = 'Deepgram Speaking') {
  const pill = $('#speaking-pill');
  if (!pill) return;
  pill.classList.toggle('hidden', !active);
  if (label) $('#speaking-label').textContent = label;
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
    u.rate = 1.04;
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
  showToast(`Switched persona to ${state.actor.name} (${state.actor.roles.join(', ')}).`);
}

// ---- Left Rail, Topbar & Drawers ----
function renderChrome() {
  if (!state) return;
  $('#rail-entity').textContent = state.entityName;
  $('#topbar-org').textContent = state.entityId;
  $('#topbar-page').textContent = PAGE_TITLES[activeTab] || 'Overview';
  $('#sprite-status-title').textContent = state.runningOnSprite ? `Sprite: ${state.spriteId}` : `Local: ${state.spriteId}`;

  const demoBtn = $('#btn-demo-toggle');
  const demoLabel = $('#demo-toggle-label');
  const hasData = state.claims.length > 0 || state.demoMode;
  demoLabel.textContent = hasData ? 'Reset Clean Workspace' : 'Load Demo Data';
  demoBtn.className = hasData ? 'btn btn-secondary btn-sm' : 'btn btn-soft-accent btn-sm';

  const pendingApprovals = state.claims.filter(c => c.status === 'pendingApproval').length;
  const approvedReady = state.claims.filter(c => c.status === 'approved').length;
  const activeHolds = (state.legalHolds || []).filter(h => h.status === 'active').length;
  $('#cnt-claims').textContent = String(state.claims.length);
  $('#cnt-approvals').textContent = String(pendingApprovals);
  $('#cnt-payouts').textContent = String(approvedReady);
  $('#cnt-guests').textContent = String((state.guestInvitations || []).length);
  $('#cnt-holds').textContent = String(activeHolds);
  $('#cnt-emails').textContent = String((state.emailOutbox || []).length);
  $('#trace-count').textContent = String((state.connectorTraces || []).length);

  document.querySelectorAll('.rail-item[data-tab]').forEach(el => {
    el.classList.toggle('active', el.dataset.tab === activeTab);
  });

  const sel = $('#persona-select');
  sel.innerHTML = (state.personas || []).map(p =>
    `<option value="${esc(p.id)}" ${p.id === actorId ? 'selected' : ''}>${esc(p.name)} — ${esc(p.title || p.roles.join(', '))}</option>`
  ).join('');
  const initials = (state.actor?.name || 'AR').split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase();
  $('#persona-avatar').textContent = initials;
}

function renderAgentFeed() {
  const el = $('#agent-feed');
  if (!el || !state) return;
  el.innerHTML = (state.agentFeed || []).map(m => `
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

function openPdfModal(claimId) {
  const claim = state.claims.find(c => c.id === claimId);
  if (!claim) return;
  const pdfUrl = `/api/claims/${encodeURIComponent(claimId)}/packet.pdf?actorId=${encodeURIComponent(actorId)}&t=${Date.now()}`;
  $('#pdf-modal-title').textContent = `Merged Evidence Packet — ${claimId}`;
  $('#pdf-modal-sub').textContent = `${claim.mergedPacket?.totalPages ?? '?'} pages · SHA-256 ${(claim.mergedPacket?.checksum || '').slice(0, 14)}`;
  $('#pdf-download-link').href = pdfUrl;
  $('#pdf-frame').src = pdfUrl;
  $('#pdf-modal').hidden = false;
}

// =========================================================================
// 4-STEP AGENTIC CLAIM STUDIO (Replaces Adobe Acrobat & Manual Calculators!)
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
  studioBusyText = 'Checking every line item against Box Policy & Pinecone RAG...';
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

  // Update 4-step stepper pill states
  document.querySelectorAll('#studio-stepper .step-tab').forEach(btn => {
    const s = Number(btn.dataset.studioStep);
    btn.classList.toggle('active', s === studioStep);
    btn.classList.toggle('done', s < studioStep && hasDraft);
    btn.disabled = s > 1 && !hasDraft;
  });

  const body = $('#studio-body');
  const busyBanner = studioBusyText ? `<div class="agent-banner">${SVG.sparkles} <span>${esc(studioBusyText)}</span></div>` : '';

  // ---- STEP 1: Upload & Order Receipts (Adobe Acrobat Killer!) ----
  if (studioStep === 1) {
    const receipts = draft?.receipts || [];
    const pageMap = new Map(draft?.mergedPacket?.pageMapEntries || []);
    const today = new Date().toISOString().slice(0, 10);
    const due30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    body.innerHTML = `
      ${busyBanner}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div class="seg-control" style="max-width:440px">
          <button type="button" class="seg-opt ${studioMode === 'receipts' ? 'active' : ''}" data-studio-mode="receipts">Agentic Receipt Upload &amp; Order</button>
          <button type="button" class="seg-opt ${studioMode === 'manual' ? 'active' : ''}" data-studio-mode="manual">Manual / Supplier Invoice</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" id="btn-studio-sample-trip" class="btn btn-soft-accent btn-sm">${SVG.sparkles} Try 5-Receipt Trip (Demo PDFs)</button>
          <button type="button" id="btn-studio-box-pull" class="btn btn-cobalt btn-sm">${SVG.box} Import from Box</button>
        </div>
      </div>

      ${studioMode === 'manual' ? `
        <form id="studio-manual-form" class="card" style="padding:18px">
          <div class="form-grid">
            <div class="field">
              <label>Claim Type</label>
              <select name="claimType" id="studio-manual-type">
                <option value="expense">Employee Expense</option>
                <option value="invoice">Supplier Invoice (3-Way PO)</option>
              </select>
            </div>
            <div class="field">
              <label>Cost Centre</label>
              <select name="costCentre">${state.costCentres.map(c => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select>
            </div>
            <div class="field" style="grid-column:1/-1"><label>Business Purpose</label><input name="purpose" placeholder="e.g., Edinburgh Client Workshop or Q4 Cloud Advisory" required></div>
            <div class="field"><label>Merchant / Supplier</label><input name="merchant" placeholder="e.g., Trainline or Northstar Advisory" required></div>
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
            <div class="field"><label>Amount</label><input name="amountDecimal" class="mono" placeholder="145.00" required></div>
            <div class="field"><label>Currency</label><select name="currency"><option value="GBP">GBP (£)</option><option value="EUR">EUR (€)</option><option value="USD">USD ($)</option></select></div>
            <div class="field"><label>Date</label><input name="date" type="date" value="${today}" required></div>
            <div class="field"><label>PO Number (optional, for 3-Way Match)</label><input name="poNumber" class="mono" placeholder="PO-4410"></div>
            <input type="hidden" name="dueDate" value="${due30}">
          </div>
          <div style="margin-top:14px;display:flex;justify-content:flex-end">
            <button type="submit" class="btn btn-brand">${SVG.sparkles} Create Draft &amp; Run Policy Check ${SVG.arrowRight}</button>
          </div>
        </form>
      ` : `
        <label class="dropzone" id="studio-dropzone">
          <input type="file" id="studio-file-input" accept=".pdf,image/png,image/jpeg,.txt" multiple>
          <div class="dropzone-left">
            <span class="icon-tile indigo">${SVG.upload}</span>
            <div>
              <div style="font-weight:700;font-size:14px">Drop multiple receipt PDFs or photos here (no Adobe Acrobat needed)</div>
              <div class="muted">Our Sprite Agent inspects PDF metadata, extracts every item automatically, and merges them in your exact order.</div>
            </div>
          </div>
          <span class="btn btn-brand btn-sm">${SVG.plus} Add Receipts</span>
        </label>

        ${receipts.length > 0 ? `
          <div class="card" style="padding:16px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
              <div>
                <h3>Order Your Receipts (${receipts.length} files · ${draft.mergedPacket?.totalPages ?? receipts.length} merged pages)</h3>
                <p class="muted">Drag cards up/down or use arrows — the Cover-Indexed Evidence PDF re-merges automatically on your Fly.io Sprite.</p>
              </div>
              <span class="badge ok">${SVG.check} Merged PDF Ready</span>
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
                        <div class="muted" style="font-size:11.5px">${r.pageCount || 1} page(s) · Producer: ${esc(r.pdfCreator || r.pdfProducer || 'PDF')} ${pm ? `· <strong class="mono" style="color:var(--indigo)">Merged ${esc(pm.rangeLabel)}</strong>` : ''}</div>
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
        ` : `
          <div class="notice-strip" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <span><strong>Tip for live demos:</strong> Click <strong>Try 5-Receipt Trip (Demo PDFs)</strong> above to generate 5 real PDF receipts (Hotel, Chatham&rarr;London Trainline, London&rarr;Edinburgh Trainline, 25 Dec &amp; 26 Dec Dinners) and watch the agent order, merge, and extract them instantly!</span>
          </div>
        `}
      `}

      <div class="studio-foot">
        <span class="muted">${hasDraft ? `Active Draft: <strong class="mono">${esc(draft.id)}</strong> · ${rcptCount} receipt(s) · ${lineCount} extracted item(s)` : 'Step 1 of 4 — Start by uploading receipts or trying the 5-receipt demo.'}</span>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn btn-secondary" id="studio-cancel-btn">Close</button>
          <button type="button" class="btn btn-brand" data-studio-step="2" ${!hasDraft ? 'disabled' : ''}>Review Extracted Items &amp; PDF ${SVG.arrowRight}</button>
        </div>
      </div>
    `;
    wireStudioStep1Events();
    return;
  }

  // ---- STEP 2: Review Agent-Extracted Items + Live Inline Merged PDF ----
  if (studioStep === 2 && draft) {
    const lines = draft.draftData?.lines || [];
    const ccy = draft.draftData?.reimbursementCurrency || 'GBP';
    const totalMinor = lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
    const pdfUrl = `/api/claims/${encodeURIComponent(draft.id)}/packet.pdf?actorId=${encodeURIComponent(actorId)}&v=${studioPdfBust}`;

    // Auto-calculate category breakdown string
    const byCat = new Map();
    for (const l of lines) {
      const k = state.policy.categories[l.category]?.label || l.category;
      byCat.set(k, (byCat.get(k) || 0) + (l.amountMinor || 0));
    }
    const breakdownText = [...byCat.entries()].map(([k, v]) => `${k}: ${fmtMoney(v, ccy)}`).join('  ·  ');

    body.innerHTML = `
      ${busyBanner}
      <div class="studio-split">
        <!-- Left: Editable Agent-Extracted Line Items -->
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="card" style="padding:16px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
              <div>
                <h3>Agent-Extracted Expense Items (${lines.length})</h3>
                <p class="muted">Extracted automatically from your receipts — edit any field inline or add a missing item.</p>
              </div>
              <strong class="mono" style="font-size:15px;color:var(--indigo)">${fmtMoney(totalMinor, ccy)}</strong>
            </div>

            <div class="field" style="margin-bottom:10px">
              <label>Claim Title / Business Purpose</label>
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
                        <input class="inline-input" data-inline-line="${esc(l.id)}" data-field="description" value="${esc(l.description || '')}" placeholder="Description / note" style="font-size:11.5px;color:var(--muted)">
                      </td>
                      <td>
                        <select class="inline-input" data-inline-line="${esc(l.id)}" data-field="category">
                          ${Object.entries(state.policy.categories).map(([k, v]) => `<option value="${esc(k)}" ${l.category === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
                        </select>
                      </td>
                      <td class="td-right" style="width:104px">
                        <input class="inline-input mono" data-inline-line="${esc(l.id)}" data-field="amountDecimal" value="${(l.amountMinor / 100).toFixed(2)}" style="text-align:right">
                      </td>
                      <td><span class="badge info mono">${esc(l.mergedRange || `p.${l.mergedPage || 1}`)}</span></td>
                      <td><button type="button" class="btn btn-danger btn-xs" data-studio-del-line="${esc(l.id)}" title="Remove item">${SVG.trash}</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <button type="button" id="btn-studio-add-line" class="btn btn-secondary btn-xs">${SVG.plus} Add Line Item</button>
              <button type="button" id="btn-studio-voice-note" class="btn btn-violet btn-xs">${SVG.mic} Speak Context / 60-40 Split (Deepgram)</button>
            </div>
          </div>

          <div class="summary-box">AUTO-CALCULATED SUMMARY (ZERO MANUAL CALCULATOR)
${esc(breakdownText || 'No items yet')}
Total Claimed: ${fmtMoney(totalMinor, ccy)}</div>
        </div>

        <!-- Right: Live Inline Merged Evidence PDF Viewer (No Adobe Acrobat!) -->
        <div class="studio-pdf-box">
          <div class="studio-pdf-bar">
            <div><strong style="color:var(--ink)">Merged Evidence PDF</strong> <span class="muted">(${draft.mergedPacket?.totalPages ?? '?'} pages · Cover-Indexed)</span></div>
            <a class="btn btn-secondary btn-xs" href="${pdfUrl}" target="_blank" rel="noopener">Open Fullscreen ${SVG.external}</a>
          </div>
          <iframe src="${pdfUrl}" title="Live Merged Evidence Packet PDF"></iframe>
        </div>
      </div>

      <div class="studio-foot">
        <button type="button" class="btn btn-secondary" data-studio-step="1">${SVG.arrowLeft} Back to Receipt Order</button>
        <button type="button" class="btn btn-brand" id="btn-studio-goto-policy">${SVG.shield} Check Against Policy (Prevent Rejection) ${SVG.arrowRight}</button>
      </div>
    `;
    wireStudioStep2Events(draft);
    return;
  }

  // ---- STEP 3: Pre-Submission Policy Check & Self-Fix (Never Get Rejected!) ----
  if (studioStep === 3 && draft) {
    const chk = studioPolicyCheck;
    body.innerHTML = `
      ${busyBanner}
      ${!chk ? `<div class="card" style="text-align:center;padding:32px"><p class="muted">Running automated policy &amp; forensic checks...</p></div>` : `
        <div class="notice-strip ${chk.hardBlocks.length ? 'danger' : chk.softWarnings.length ? 'warn' : 'ok'}" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <div>
            <strong>${chk.hardBlocks.length ? 'Action Required — Fix blocked item(s) before submitting' : chk.softWarnings.length ? 'Almost ready — Soft policy warning(s) can be adjusted or explained below' : '100% Policy Compliant — Green Lane Ready!'}</strong>
            <div style="font-size:12px;margin-top:2px">Checked against <strong>${esc(chk.policyVersion)}</strong> (Box Policy + Pinecone RAG) · Forensic Trust Score <strong>${chk.forensics.trustScore}/100</strong></div>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-violet btn-sm" id="btn-studio-explain-policy">${SVG.volume} Explain Policy Aloud (Deepgram)</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-studio-recheck">${SVG.check} Re-Check</button>
          </div>
        </div>

        <div class="grid-2">
          <div class="card" style="padding:16px">
            <h3 style="margin-bottom:10px;color:var(--emerald)">Passed Controls (${chk.passedChecks.length})</h3>
            <div class="checklist">
              ${chk.passedChecks.map(p => `<div class="check-row" style="background:var(--emerald-soft);border-color:var(--emerald-border);color:#065f46"><span>${SVG.check} ${esc(p)}</span></div>`).join('')}
            </div>
          </div>

          <div class="card" style="padding:16px">
            <h3 style="margin-bottom:10px">Warnings &amp; Adjustments (${chk.hardBlocks.length + chk.softWarnings.length})</h3>
            ${chk.hardBlocks.length === 0 && chk.softWarnings.length === 0 ? `
              <div class="notice-strip ok">Zero warnings or cap breaches detected. Your claim is structured for fast-track approval.</div>
            ` : `
              <div class="checklist">
                ${chk.hardBlocks.map(b => `
                  <div class="check-row" style="background:var(--crimson-soft);border-color:var(--crimson-border);flex-direction:column;align-items:stretch">
                    <div><strong style="color:var(--crimson)">Blocked · ${esc(b.ruleId)}</strong><div style="color:#991b1b">${esc(b.message)}</div></div>
                    <div style="display:flex;gap:6px;margin-top:6px">
                      <button type="button" class="btn btn-secondary btn-xs" data-studio-step="2">Adjust Line in Step 2</button>
                      <button type="button" class="btn btn-violet btn-xs" data-explain-rule="${esc(b.ruleId)}">${SVG.volume} Explain Rule</button>
                    </div>
                  </div>
                `).join('')}
                ${chk.softWarnings.map(w => `
                  <div class="check-row" style="background:${w.hasExplanation ? 'var(--emerald-soft)' : 'var(--amber-soft)'};border-color:${w.hasExplanation ? 'var(--emerald-border)' : 'var(--amber-border)'};flex-direction:column;align-items:stretch">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                      <div>
                        <strong style="color:${w.hasExplanation ? 'var(--emerald)' : 'var(--amber)'}">${w.hasExplanation ? 'Explained' : 'Action Needed'} · ${esc(w.ruleId)}</strong>
                        <div style="color:${w.hasExplanation ? '#065f46' : '#92400e'}">${esc(w.message)}</div>
                        ${w.explanation ? `<div class="muted" style="margin-top:3px">Justification: "${esc(w.explanation)}"</div>` : ''}
                      </div>
                      <span class="badge ${w.hasExplanation ? 'ok' : 'warn'}">${w.hasExplanation ? 'Ready' : 'Needs Note'}</span>
                    </div>
                    <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
                      <button type="button" class="btn btn-primary btn-xs" data-studio-fix-reason="${esc(w.lineId || '')}">${w.hasExplanation ? 'Edit Justification' : 'Add Justification (1-Click Fix)'}</button>
                      <button type="button" class="btn btn-secondary btn-xs" data-studio-step="2">Adjust Amount</button>
                      <button type="button" class="btn btn-violet btn-xs" data-explain-rule="${esc(w.ruleId)}">${SVG.volume} Explain Aloud</button>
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

  // ---- STEP 4: Payout Bank Account, Address, Statutory Attestation & Submit ----
  if (studioStep === 4 && draft) {
    const myAddresses = state.addresses?.[state.actor.id] || [];
    const myBank = state.bankProfiles?.[state.actor.id] || null;
    const lines = draft.draftData?.lines || [];
    const ccy = draft.draftData?.reimbursementCurrency || 'GBP';
    const totalMinor = lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
    const approverName = studioPolicyCheck?.approver?.name || 'Independent Cost Centre Approver';

    body.innerHTML = `
      ${busyBanner}
      <div class="card" style="padding:18px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <div>
            <h3>Final Confirmation &amp; Statutory Attestation</h3>
            <p class="muted">Confirm your payout bank details, address, and submit ${esc(draft.id)} to ${esc(approverName)}.</p>
          </div>
          <strong class="mono" style="font-size:18px;color:var(--indigo)">${fmtMoney(totalMinor, ccy)}</strong>
        </div>

        ${!myBank ? `<div class="notice-strip warn" style="margin-bottom:12px">You haven't configured a payout bank account yet. <button type="button" class="btn btn-secondary btn-xs" id="btn-studio-goto-bank">Set Up My Bank Details &rarr;</button></div>` : ''}

        <div class="form-grid">
          <div class="field">
            <label>Reimbursement Address</label>
            <select id="studio-address-sel">
              ${myAddresses.length ? myAddresses.map(a => `<option value="${esc(a.id)}">${esc(a.line1)}, ${esc(a.city)} ${esc(a.postcode)} (${esc(a.country)})</option>`).join('') : '<option value="">Default Corporate Address</option>'}
            </select>
          </div>
          <div class="field">
            <label>Payout Bank Account</label>
            <select id="studio-bank-sel">
              ${myBank ? `<option value="${esc(myBank.accountId)}">${esc(myBank.bankName || 'Bank')} · ${esc(myBank.maskedSummary)} ${myBank.verifiedByFinance ? '(Finance Verified)' : '(Pending Finance Verification)'}</option>` : '<option value="">No bank account saved yet</option>'}
            </select>
          </div>
          <div class="field">
            <label>Payment Currency</label>
            <input value="${esc(ccy)}" class="mono" readonly>
          </div>
          <div class="field">
            <label>Routed Approver (WorkOS Separation of Duties)</label>
            <input value="${esc(approverName)}" readonly>
          </div>
        </div>

        <label class="attest-card" style="margin-top:16px">
          <input type="checkbox" id="studio-attest-check" checked>
          <span>I confirm that this expenditure (${fmtMoney(totalMinor, ccy)} across ${lines.length} extracted item(s)) has been incurred as a result of <strong>${esc(state.entityName)}</strong> business activities only, all receipts are genuine, and the selected bank details are correct for payout.</span>
        </label>
      </div>

      <div class="studio-foot">
        <button type="button" class="btn btn-secondary" data-studio-step="3">${SVG.arrowLeft} Back to Policy Check</button>
        <button type="button" class="btn btn-brand" id="btn-studio-final-submit">${SVG.send} Attest &amp; Submit Claim Now</button>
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
    studioBusyText = `Sprite Agent inspecting ${arr.length} file(s), extracting line items & merging Cover-Indexed PDF...`;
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

  // HTML5 Drag-and-Drop Reordering for Receipts (Adobe Acrobat Killer!)
  const cards = document.querySelectorAll('#studio-rcpt-stack .rcpt-card');
  cards.forEach(card => {
    card.addEventListener('dragstart', () => {
      studioDragFromIdx = Number(card.dataset.rcptIdx);
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
      document.querySelectorAll('.rcpt-card.drag-over').forEach(c => c.classList.remove('drag-over'));
    });
    card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('drag-over'); });
    card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
    card.addEventListener('drop', async (e) => {
      e.preventDefault();
      card.classList.remove('drag-over');
      const toIdx = Number(card.dataset.rcptIdx);
      if (studioDragFromIdx === null || studioDragFromIdx === toIdx || !studioDraftId) return;
      studioBusyText = 'Reordering receipts & re-merging Cover-Indexed Evidence PDF...';
      renderStudio();
      try {
        await api(`/api/claims/${encodeURIComponent(studioDraftId)}/reorder`, { method: 'POST', body: { fromIndex: studioDragFromIdx, toIndex: toIdx } });
        studioPdfBust++;
        showToast('Receipts reordered & PDF re-merged automatically.');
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
      const lineId = inp.dataset.inlineLine;
      const field = inp.dataset.field;
      try {
        await api(`/api/claims/${encodeURIComponent(draft.id)}/line`, { method: 'PATCH', body: { lineId, [field]: inp.value } });
        showToast('Line item updated.');
        await refreshState();
      } catch (err) { showToast(err.message, true); }
    });
  });
}

// =========================================================================
// MAIN WORKSPACE VIEWS
// =========================================================================

// ---- VIEW 1: Overview (Interactive RBAC Journey + Policy Voice + Recent Claims) ----
function renderOverviewView() {
  const claims = state.claims || [];
  const totalMinor = claims.reduce((s, c) => s + (c.submission?.totalMinor ?? (c.draftData?.lines || []).reduce((x, l) => x + (l.amountMinor || 0), 0)), 0);
  const pendingCount = claims.filter(c => c.status === 'pendingApproval').length;
  const approvedCount = claims.filter(c => c.status === 'approved').length;
  const paidCount = claims.filter(c => c.status === 'paid').length;
  const liveConnectors = (state.connectors || []).filter(c => c.mode === 'LIVE_GATEWAY').length;
  const recentClaims = claims.slice(0, 6);

  return `
    <div class="page-head">
      <div>
        <h1>Welcome back, ${esc(state.actor.name.split(' ')[0])}</h1>
        <p class="sub">${esc(state.entityName)} · Signed in as <strong>${esc(state.actor.title || state.actor.roles.join(', '))}</strong> · Policy <span class="mono">${esc(state.policy.policyVersion)}</span></p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} File New Claim</button>
        <button type="button" id="btn-overview-sample-trip" class="btn btn-soft-accent">${SVG.sparkles} 5-Receipt Trip Studio</button>
        <button type="button" id="btn-overview-voice" class="btn btn-violet">${SVG.mic} Speak Policy / Expense</button>
      </div>
    </div>

    <!-- 5-Stage Interactive Enterprise RBAC Demo Strip -->
    <div class="journey-strip">
      <button type="button" class="journey-card" data-jump-role="acct-marcus" data-jump-tab="people">
        <span class="journey-step">1 · Onboard</span>
        <span class="journey-title">Invite &amp; Bank Setup</span>
        <span class="journey-role">Admin &rarr; Employee Email</span>
      </button>
      <button type="button" class="journey-card" data-jump-role="acct-alex" data-jump-studio="1">
        <span class="journey-step">2 · Agentic Claim</span>
        <span class="journey-title">Order, Extract &amp; Check</span>
        <span class="journey-role">Employee (Alex)</span>
      </button>
      <button type="button" class="journey-card" data-jump-role="acct-samira" data-jump-tab="approvals">
        <span class="journey-step">3 · Approve + Box</span>
        <span class="journey-title">20s Voice Brief &amp; Archive</span>
        <span class="journey-role">Approver (Samira)</span>
      </button>
      <button type="button" class="journey-card" data-jump-role="acct-marcus" data-jump-tab="payouts">
        <span class="journey-step">4 · Disburse</span>
        <span class="journey-title">Batch, Checkpoint &amp; Pay</span>
        <span class="journey-role">Finance (Marcus)</span>
      </button>
      <button type="button" class="journey-card" data-jump-role="acct-elena" data-jump-tab="compliance">
        <span class="journey-step">5 · Compliance</span>
        <span class="journey-title">Holds &amp; Audit Room</span>
        <span class="journey-role">Counsel (Elena)</span>
      </button>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Total Volume</div>
          <div class="kpi-val">${fmtMoney(totalMinor, state.baseCurrency)}</div>
          <div class="kpi-foot">${claims.length} claim${claims.length === 1 ? '' : 's'} · ${paidCount} disbursed</div>
        </div>
        <span class="icon-tile indigo">${SVG.file}</span>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Pending Approval</div>
          <div class="kpi-val">${pendingCount}</div>
          <div class="kpi-foot">${approvedCount} ready for disbursement</div>
        </div>
        <span class="icon-tile amber">${SVG.check}</span>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Lifecycle Emails</div>
          <div class="kpi-val">${(state.emailOutbox || []).length}</div>
          <div class="kpi-foot">Resend · Zero-PII alerts</div>
        </div>
        <span class="icon-tile cobalt">${SVG.mail}</span>
      </div>
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Fly.io Sprite</div>
          <div class="kpi-val">${liveConnectors}/${(state.connectors || []).length} Live</div>
          <div class="kpi-foot">${(state.checkpoints || []).length} checkpoints · 0 keys</div>
        </div>
        <span class="icon-tile emerald">${SVG.shield}</span>
      </div>
    </div>

    <!-- Deepgram Spoken Policy Advisor Spotlight -->
    <div class="policy-spotlight">
      <div style="display:flex;align-items:flex-start;gap:14px;flex:1;min-width:260px">
        <span class="icon-tile violet" style="width:40px;height:40px;border-radius:11px">${SVG.volume}</span>
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2>Spoken Policy Advisor</h2>
            <span class="badge violet">Deepgram Aura-2 + Pinecone + Box</span>
          </div>
          <p class="muted" style="margin-top:3px">Hear exact spending caps, receipt rules, and 3-way PO rules explained aloud before filing so your claim passes first time.</p>
          <div class="policy-chips">
            <button type="button" class="chip-btn" data-explain-q="Explain hotel lodging cap and minibar rules">${SVG.play} Hotel &amp; Minibar</button>
            <button type="button" class="chip-btn" data-explain-q="Explain meals and client dinner limits">${SVG.play} Meals &amp; Dinners</button>
            <button type="button" class="chip-btn" data-explain-q="Explain rail and transport policy limits">${SVG.play} Rail &amp; Transport</button>
            <button type="button" class="chip-btn" data-explain-q="Explain supplier invoice 3-way PO matching">${SVG.play} Supplier 3-Way PO</button>
          </div>
        </div>
      </div>
      <button type="button" class="btn btn-violet" data-explain-q="Give me a quick overview of our expense policy limits">${SVG.volume} Listen to Policy</button>
    </div>

    <!-- My Recent Claims -->
    ${claims.length === 0 ? `
      <div class="empty-state">
        <div class="empty-icon">${SVG.sparkles}</div>
        <h2>Your workspace is clean and ready</h2>
        <p>No prefilled clutter. Launch the <strong>4-Step Agentic Claim Studio</strong> to drop &amp; order receipts (replacing Adobe Acrobat and manual calculators!), import from Box, or load the full Enterprise Demo Dataset.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} Open Agentic Claim Studio</button>
          <button type="button" class="btn btn-soft-accent" id="btn-empty-trip">${SVG.sparkles} Try 5-Receipt Trip Demo</button>
          <button type="button" class="btn btn-cobalt" id="btn-empty-box">${SVG.box} Import from Box</button>
          <button type="button" class="btn btn-secondary" id="btn-empty-demo">${SVG.play} Load Full Demo Dataset</button>
        </div>
      </div>
    ` : `
      <div class="card">
        <div class="card-head compact">
          <div>
            <h2>My Recent Claims</h2>
            <p class="muted">Click any claim to inspect its merged PDF packet, forensic score, or resume editing in the Agentic Studio.</p>
          </div>
          <a href="#claims" data-tab="claims" class="btn btn-secondary btn-sm">See All Claims ${SVG.arrowRight}</a>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Claim ID</th><th>Purpose &amp; Type</th><th>Status</th><th>Forensics</th><th class="td-right">Amount</th><th class="td-right">Action</th></tr></thead>
            <tbody>
              ${recentClaims.map(c => {
                const total = c.submission?.totalMinor ?? (c.draftData?.lines || []).reduce((s, l) => s + (l.amountMinor || 0), 0);
                const ccy = c.submission?.currency ?? c.draftData?.reimbursementCurrency ?? 'GBP';
                const trust = c.forensics?.trustScore ?? 100;
                return `
                  <tr class="selectable" data-open-claim-detail="${esc(c.id)}">
                    <td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.id)}</td>
                    <td>
                      <div style="font-weight:600;color:var(--ink)">${esc(c.submission?.purpose || c.draftData?.purpose)}</div>
                      <div class="muted">${c.claimType === 'invoice' ? 'Supplier Invoice' : c.claimType === 'external_expense' ? 'External Guest' : 'Employee Expense'} · ${esc(c.costCentre)}</div>
                    </td>
                    <td>${fmtStatusBadge(c.status)}</td>
                    <td><span class="badge ${trust >= 80 ? 'ok' : trust >= 50 ? 'warn' : 'danger'}">${trust}/100</span></td>
                    <td class="td-right mono" style="font-weight:600;color:var(--ink)">${fmtMoney(total, ccy)}</td>
                    <td class="td-right">
                      ${c.status === 'draft' ? `<button type="button" class="btn btn-brand btn-xs" data-resume-studio="${esc(c.id)}">Open Studio</button>` : `<button type="button" class="btn btn-secondary btn-xs" data-open-claim-detail="${esc(c.id)}">View</button>`}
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

// ---- VIEW 2: My Bank & Address (Real Employee Self-Service Profile!) ----
function renderProfileView() {
  const myAddresses = state.addresses?.[state.actor.id] || [];
  const myBank = state.bankProfiles?.[state.actor.id] || null;
  return `
    <div class="page-head">
      <div>
        <h1>My Bank Details &amp; Addresses</h1>
        <p class="sub">Manage your reimbursement address and payout bank rail — auto-filled when submitting claims.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} File New Claim</button>
      </div>
    </div>

    <div class="grid-2">
      <!-- Saved Addresses -->
      <div class="card">
        <div class="card-head compact">
          <div style="display:flex;align-items:center;gap:10px">
            <span class="icon-tile indigo">${SVG.mapPin}</span>
            <div><h2>My Addresses</h2><p class="muted">Used on statutory expense attestations and VAT receipts.</p></div>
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
        ` : '<p class="muted" style="margin-bottom:14px">No saved address yet. Add your reimbursement address below.</p>'}

        <form id="address-form" class="form-grid" style="padding-top:12px;border-top:1px solid var(--line)">
          <div class="field"><label>Address Line 1</label><input name="line1" placeholder="24 High Street" required></div>
          <div class="field"><label>City</label><input name="city" placeholder="Chatham / London" required></div>
          <div class="field"><label>Postcode / ZIP</label><input name="postcode" class="mono" placeholder="ME4 6UP" required></div>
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

      <!-- Saved Bank Account -->
      <div class="card">
        <div class="card-head compact">
          <div style="display:flex;align-items:center;gap:10px">
            <span class="icon-tile emerald">${SVG.bank}</span>
            <div><h2>My Payout Bank Account</h2><p class="muted">Validated via UK BACS / ISO 13616 IBAN / US ACH with BEC protection.</p></div>
          </div>
        </div>

        ${myBank ? `
          <div class="notice-strip ${myBank.bankChangeAlert ? 'danger' : myBank.verifiedByFinance ? 'ok' : 'warn'}" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px">
            <div>
              <strong>${esc(myBank.bankName || 'Registered Bank')}</strong>
              <div class="mono" style="margin-top:2px">${esc(myBank.maskedSummary)}</div>
            </div>
            <span class="badge ${myBank.bankChangeAlert ? 'danger' : myBank.verifiedByFinance ? 'ok' : 'warn'}">${myBank.bankChangeAlert ? 'BEC Hold' : myBank.verifiedByFinance ? 'Finance Verified' : 'Pending Verification'}</span>
          </div>
        ` : '<div class="notice-strip warn" style="margin-bottom:14px">No payout bank account configured yet. Add one below to enable fast reimbursement.</div>'}

        <form id="bank-form" class="form-grid">
          <div class="field"><label>Account Holder Legal Name</label><input name="legalName" value="${esc(state.actor.name)}" required></div>
          <div class="field"><label>Bank Name</label><input name="bankName" value="${esc(myBank?.bankName || 'Barclays Bank PLC')}" required></div>
          <div class="field"><label>Settlement Rail</label>
            <select name="rail" id="profile-rail-select">
              <option value="uk_bacs">UK BACS / Faster Payments (GBP)</option>
              <option value="sepa_iban">EU / International SEPA IBAN (EUR)</option>
              <option value="us_ach">US ACH Direct Deposit (USD)</option>
            </select>
          </div>
          <div class="field"><label>Notification Email</label><input name="email" value="${esc(state.actor.email)}" required></div>
          <div class="field rail-uk"><label>UK Sort Code</label><input name="sortCode" class="mono" value="20-45-99"></div>
          <div class="field rail-uk"><label>UK Account Number (8 digits)</label><input name="accountNumber" class="mono" value="88124999"></div>
          <div class="field rail-sepa hidden"><label>IBAN</label><input name="iban" class="mono" placeholder="DE89370400440532013000"></div>
          <div class="field rail-sepa hidden"><label>BIC / SWIFT</label><input name="bic" class="mono" placeholder="COBADEFFXXX"></div>
          <div class="field rail-us hidden"><label>US ABA Routing (9 digits)</label><input name="routingNumber" class="mono" placeholder="021000021"></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-primary btn-sm">${SVG.shield} Save / Update Payout Bank Account</button></div>
        </form>
      </div>
    </div>
  `;
}

// ---- VIEW 3: All Claims Register & Inspector ----
function renderClaimsView() {
  const all = state.claims || [];
  const filtered = claimFilter === 'all' ? all : all.filter(c => {
    if (claimFilter === 'paid') return c.status === 'paid' || c.status === 'batchReserved';
    return c.status === claimFilter;
  });
  const active = all.find(c => c.id === selectedClaimId) || filtered[0] || null;
  if (active && active.id !== selectedClaimId) selectedClaimId = active.id;

  return `
    <div class="page-head">
      <div>
        <h1>All Claims &amp; Invoices</h1>
        <p class="sub">Complete ledger of employee expenses, 3-way PO supplier invoices, and external guest claims.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} File New Claim</button>
        <button type="button" id="btn-box-import" class="btn btn-cobalt">${SVG.box} Import from Box</button>
        <button type="button" id="btn-fraud-demo" class="btn btn-secondary">${SVG.shield} Fraud Test</button>
      </div>
    </div>

    ${all.length === 0 ? `
      <div class="empty-state">
        <div class="empty-icon">${SVG.file}</div>
        <h2>No claims filed yet</h2>
        <p>Launch the 4-Step Agentic Claim Studio to upload &amp; order receipts, inspect extracted line items, check policy aloud, and submit.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-brand" data-open-new-claim>${SVG.plus} Open Agentic Claim Studio</button>
          <button type="button" class="btn btn-soft-accent" id="btn-empty-trip">${SVG.sparkles} Try 5-Receipt Trip Demo</button>
        </div>
      </div>
    ` : `
      <div class="grid-main-side">
        <div class="card">
          <div class="card-head compact">
            <div><h2>Claims Register (${filtered.length})</h2><p class="muted">Select any row to view extracted items, merged PDF, and Box archive status.</p></div>
            <div class="filter-bar">
              ${[['all', 'All'], ['draft', 'Draft'], ['pendingApproval', 'Pending'], ['approved', 'Approved'], ['paid', 'Disbursed']].map(([k, lbl]) => `
                <button type="button" class="filter-pill ${claimFilter === k ? 'active' : ''}" data-filter="${k}">${lbl}</button>
              `).join('')}
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>ID</th><th>Purpose</th><th>Status</th><th>Trust</th><th class="td-right">Amount</th></tr></thead>
              <tbody>
                ${filtered.length === 0 ? `<tr><td colspan="5" class="muted" style="text-align:center;padding:24px">No claims match this filter.</td></tr>` : filtered.map(c => {
                  const total = c.submission?.totalMinor ?? (c.draftData?.lines || []).reduce((s, l) => s + (l.amountMinor || 0), 0);
                  const ccy = c.submission?.currency ?? c.draftData?.reimbursementCurrency ?? 'GBP';
                  const trust = c.forensics?.trustScore ?? 100;
                  return `
                    <tr class="selectable ${active && c.id === active.id ? 'selected' : ''}" data-select-claim="${esc(c.id)}">
                      <td class="mono" style="font-weight:600;color:var(--ink)">${esc(c.id)}</td>
                      <td>
                        <div style="font-weight:600;color:var(--ink)">${esc(c.submission?.purpose || c.draftData?.purpose)}</div>
                        <div class="muted">${esc(c.costCentre)} · ${(c.receipts || []).length} file(s)</div>
                      </td>
                      <td>${fmtStatusBadge(c.status)}</td>
                      <td><span class="badge ${trust >= 80 ? 'ok' : trust >= 50 ? 'warn' : 'danger'}">${trust}/100</span></td>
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
  const ccy = claim.submission?.currency ?? claim.draftData?.reimbursementCurrency ?? 'GBP';
  const isDraft = claim.status === 'draft' || claim.status === 'changesRequested';
  const isApprover = claim.status === 'pendingApproval' && (state.actor.roles.includes('approver') || state.actor.roles.includes('admin')) && claim.claimantId !== state.actor.id;

  return `
    <div class="card">
      <div class="card-head compact">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 class="mono">${esc(claim.id)}</h2>
            ${fmtStatusBadge(claim.status)}
          </div>
          <p class="muted" style="margin-top:3px">${esc(claim.submission?.purpose || claim.draftData?.purpose)}</p>
        </div>
        <strong class="mono" style="font-size:15px;color:var(--indigo)">${fmtMoney(total, ccy)}</strong>
      </div>

      ${claim.mergedPacket?.boxPath ? `<div class="notice-strip ok" style="margin-bottom:12px"><strong>Archived in Box:</strong> <span class="mono">${esc(claim.mergedPacket.boxPath)}</span></div>` : ''}
      ${(claim.forensics?.findings || []).length ? `
        <div class="notice-strip ${claim.forensics.highRiskCount ? 'danger' : 'warn'}" style="margin-bottom:12px">
          <strong>Forensic Shield (${claim.forensics.trustScore}/100):</strong>
          ${claim.forensics.findings.map(f => `<div style="margin-top:4px"><strong>${esc(f.title)}:</strong> ${esc(f.detail)}</div>`).join('')}
        </div>
      ` : ''}

      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:14px">
        ${isDraft ? `<button type="button" class="btn btn-brand btn-sm" data-resume-studio="${esc(claim.id)}">${SVG.sparkles} Open in Agentic Studio</button>` : ''}
        <button type="button" class="btn btn-secondary btn-sm" data-pdf="${esc(claim.id)}">${SVG.eye} Merged PDF (${claim.mergedPacket?.totalPages ?? (claim.receipts || []).length}p)</button>
        <button type="button" class="btn btn-violet btn-sm" data-brief="${esc(claim.id)}">${SVG.volume} 20s Voice Brief</button>
        ${isApprover ? `<button type="button" class="btn btn-soft-accent btn-sm" data-decide="${esc(claim.id)}" data-decision="approve">${SVG.check} Approve &amp; Box</button>` : ''}
      </div>

      <h3 style="margin-bottom:8px">Extracted Line Items (${lines.length})</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Merchant</th><th>Category</th><th class="td-right">Amount</th></tr></thead>
          <tbody>
            ${lines.map(l => `
              <tr>
                <td><strong style="color:var(--ink)">${esc(l.merchant)}</strong><div class="muted">${esc(l.description || '')}</div></td>
                <td><span class="badge">${esc(l.category)}</span></td>
                <td class="td-right mono" style="font-weight:600">${fmtMoney(l.amountMinor, l.currency)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ---- VIEW 4: Approvals Queue ----
function renderApprovalsView() {
  const pending = state.claims.filter(c => c.status === 'pendingApproval');
  const canApprove = state.actor.roles.includes('approver') || state.actor.roles.includes('admin');
  return `
    <div class="page-head">
      <div><h1>Approvals Queue</h1><p class="sub">WorkOS Separation of Duties enforced · Listen to 20s Deepgram Approval Briefs &amp; auto-archive to Box.</p></div>
      <div class="page-actions"><button type="button" class="btn btn-secondary" id="btn-sla-nudge">${SVG.mail} Send 48h SLA Reminders</button></div>
    </div>
    ${!canApprove ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Samira Patel (VP Engineering)</strong> to approve claims. <button type="button" class="btn btn-secondary btn-xs" data-jump-role="acct-samira" data-jump-tab="approvals" style="margin-left:8px">Switch to Samira &rarr;</button></div>` : ''}
    ${pending.length === 0 ? `<div class="empty-state"><div class="empty-icon">${SVG.check}</div><h2>Approvals queue is clear</h2><p>Submitted employee expenses and external guest claims appear here with their Cover-Indexed PDF and 20-second Deepgram Spoken Brief.</p></div>` : pending.map(c => {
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
              <p class="muted" style="margin-top:4px">${esc(c.submission.purpose)} · Claimant: <strong>${esc(claimant)}</strong> · Cost Centre <span class="mono">${esc(c.costCentre)}</span></p>
            </div>
            <strong class="mono" style="font-size:17px;color:var(--indigo)">${fmtMoney(c.submission.totalMinor, c.submission.currency)}</strong>
          </div>
          ${selfBlocked ? `<div class="notice-strip danger" style="margin-bottom:12px">Separation of Duties: You cannot approve your own claim. Switch persona to Samira Patel.</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-violet btn-sm" data-brief="${esc(c.id)}">${SVG.volume} Play 20s Approval Brief</button>
            <button type="button" class="btn btn-secondary btn-sm" data-pdf="${esc(c.id)}">${SVG.eye} Inspect Merged PDF</button>
            <button type="button" class="btn btn-brand btn-sm" data-decide="${esc(c.id)}" data-decision="approve" ${!canApprove || selfBlocked ? 'disabled' : ''}>${SVG.check} Approve &amp; Archive to Box</button>
            <button type="button" class="btn btn-danger btn-sm" data-decide="${esc(c.id)}" data-decision="request_changes" ${!canApprove || selfBlocked ? 'disabled' : ''}>Request Revision</button>
          </div>
        </div>
      `;
    }).join('')}
  `;
}

// ---- VIEW 5: Disbursement, Batches & Bank Verification (Finance Controller) ----
function renderPayoutsView() {
  const approved = state.claims.filter(c => c.status === 'approved');
  const isFinance = state.actor.roles.includes('finance');
  const allBanks = Object.values(state.bankProfiles || {});
  return `
    <div class="page-head">
      <div><h1>Finance Disbursement &amp; Bank Security</h1><p class="sub">Verify onboarded bank accounts, seal payout batches with automatic Fly.io Sprite Checkpoints, export BACS/SEPA XML, and mark disbursed.</p></div>
      <div class="page-actions"><button type="button" id="btn-create-batch" class="btn btn-brand" ${!isFinance || !approved.length ? 'disabled' : ''}>${SVG.bank} Seal GBP Batch (${approved.length} Approved)</button></div>
    </div>
    ${!isFinance ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Marcus Sterling (Finance Controller)</strong> to verify bank accounts, seal batches, and disburse funds. <button type="button" class="btn btn-secondary btn-xs" data-jump-role="acct-marcus" data-jump-tab="payouts" style="margin-left:8px">Switch to Marcus &rarr;</button></div>` : ''}
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Payout Batches &amp; Disbursement</h2><p class="muted">Auto Sprite Checkpoint &rarr; BACS / SEPA XML / ERP CSV &rarr; Mark Disbursed (Resend Paid emails).</p></div></div>
        ${(state.batches || []).length ? state.batches.map(b => `
          <div class="check-row" style="flex-direction:column;align-items:stretch;margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div><strong class="mono" style="color:var(--ink)">${esc(b.batchId)}</strong> <span class="badge ${b.status === 'disbursed' ? 'ok' : 'violet'}">${b.status === 'disbursed' ? 'Disbursed' : 'Sealed · Ready to Pay'}</span></div>
              <strong class="mono">${fmtMoney(b.totalMinor, b.payoutCurrency)}</strong>
            </div>
            <div class="muted">${b.claimIds.length} claim(s) · Sprite Checkpoint <span class="mono">${esc(b.checkpointId)}</span></div>
            <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
              <a class="btn btn-secondary btn-xs" href="/api/finance/export/${encodeURIComponent(b.batchId)}/csv?actorId=${encodeURIComponent(actorId)}">${SVG.download} ERP CSV</a>
              <a class="btn btn-secondary btn-xs" href="/api/finance/export/${encodeURIComponent(b.batchId)}/bacs?actorId=${encodeURIComponent(actorId)}">${SVG.download} UK BACS</a>
              <a class="btn btn-secondary btn-xs" href="/api/finance/export/${encodeURIComponent(b.batchId)}/sepa?actorId=${encodeURIComponent(actorId)}">${SVG.download} SEPA XML</a>
              ${b.status !== 'disbursed' && isFinance ? `<button type="button" class="btn btn-soft-accent btn-xs" data-disburse-batch="${esc(b.batchId)}">${SVG.check} Mark Disbursed</button>` : ''}
            </div>
          </div>
        `).join('') : '<p class="muted">No payout batches sealed yet. Approve a claim first, then seal a batch here.</p>'}
      </div>

      <div class="card">
        <div class="card-head compact"><div><h2>Bank Verification &amp; BEC Fraud Shield</h2><p class="muted">Newly onboarded employees &amp; modified bank details require Finance verification before payout.</p></div></div>
        <div class="checklist">
          ${allBanks.map(b => `
            <div class="check-row">
              <div><strong style="color:var(--ink)">${esc(b.legalName)}</strong><div class="mono muted">${esc(b.maskedSummary)}</div></div>
              <div style="display:flex;gap:6px;align-items:center">
                ${b.bankChangeAlert ? `<span class="badge danger">BEC Hold</span>` : b.verifiedByFinance ? `<span class="badge ok">${SVG.check} Verified</span>` : `<span class="badge warn">Pending Review</span>`}
                ${(!b.verifiedByFinance || b.bankChangeAlert) && isFinance ? `<button type="button" class="btn btn-primary btn-xs" data-verify-bank="${esc(b.accountId)}">${SVG.check} Verify</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

// ---- VIEW 6: External Guests ----
function renderGuestsView() {
  const canInvite = state.actor.roles.includes('approver') || state.actor.roles.includes('admin');
  return `
    <div class="page-head"><div><h1>Zero-Seat External Guests</h1><p class="sub">Invite visiting speakers or contractors via Magic Link + 6-digit Email OTP — built-in multi-receipt ordering &amp; PDF merging.</p></div></div>
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Issue Guest Invitation</h2><p class="muted">Sends a SafeLinks-safe Magic Link and 6-digit OTP email via Resend.</p></div></div>
        <form id="guest-invite-form" class="form-grid">
          <div class="field"><label>Guest Full Name</label><input name="guestName" placeholder="Dr. Henrik Lind" required></div>
          <div class="field"><label>Guest Email</label><input name="guestEmail" type="email" placeholder="h.lind@eth.ch" required></div>
          <div class="field"><label>Event / Engagement</label><input name="eventName" placeholder="AI Symposium Keynote" required></div>
          <div class="field"><label>Cost Centre</label><select name="costCentre">${state.costCentres.map(c => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-brand" ${!canInvite ? 'disabled' : ''}>${SVG.mail} Send Guest Invite &amp; OTP</button></div>
        </form>
      </div>
      <div class="card">
        <div class="card-head compact"><div><h2>Active Guest Invitations</h2><p class="muted">Guests upload &amp; order receipts and validate IBAN/BACS/ACH bank details directly.</p></div></div>
        ${(state.guestInvitations || []).length === 0 ? '<p class="muted">No external guests invited yet.</p>' : `
          <div class="table-wrap"><table class="data-table">
            <thead><tr><th>Guest</th><th>Event</th><th>OTP</th><th>Status</th><th class="td-right">Portal</th></tr></thead>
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

// ---- VIEW 7: People, Onboarding & Enterprise RBAC Matrix ----
function renderPeopleView() {
  const isAdmin = state.actor.roles.includes('admin');
  const invites = state.onboardingInvites || [];
  return `
    <div class="page-head">
      <div><h1>People, Onboarding &amp; Enterprise RBAC</h1><p class="sub">Invite employees by email to self-onboard their Address &amp; Bank details, and demo least-privilege roles across the enterprise.</p></div>
    </div>
    ${!isAdmin ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Marcus Sterling (Finance &amp; Admin)</strong> to invite employees or manage delegations. <button type="button" class="btn btn-secondary btn-xs" data-jump-role="acct-marcus" data-jump-tab="people" style="margin-left:8px">Switch to Marcus &rarr;</button></div>` : ''}

    <div class="card">
      <div class="card-head compact"><div><h2>Enterprise RBAC Directory (${state.personas.length} users)</h2><p class="muted">Click "Act As" to demo Separation of Duties across Employee, Approver, Finance Disbursement &amp; Compliance Auditor roles.</p></div></div>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>User</th><th>Department &amp; CC</th><th>RBAC Roles</th><th>Bank Status</th><th class="td-right">Demo Persona</th></tr></thead>
        <tbody>${state.personas.map(p => {
          const bp = state.bankProfiles?.[p.id];
          return `
            <tr>
              <td><strong style="color:var(--ink)">${esc(p.name)}</strong> <span class="badge ${p.status === 'active' ? 'ok' : 'info'}">${esc(p.status)}</span><div class="mono muted">${esc(p.email)}</div></td>
              <td>${esc(p.department)} · <span class="mono">${esc(p.costCentre)}</span></td>
              <td>${p.roles.map(r => `<span class="badge violet">${esc(r)}</span>`).join(' ')}</td>
              <td>${bp ? (bp.verifiedByFinance ? '<span class="badge ok">Verified</span>' : '<span class="badge warn">Pending Finance</span>') : '<span class="muted">Not set</span>'}</td>
              <td class="td-right">${p.id === actorId ? '<span class="badge info">Active</span>' : `<button type="button" class="btn btn-secondary btn-xs" data-jump-role="${esc(p.id)}">Act As</button>`}</td>
            </tr>
          `;
        }).join('')}</tbody>
      </table></div>
    </div>

    <div class="grid-2" style="margin-top:16px">
      <div class="card">
        <div class="card-head compact"><div><h2>Invite Employee (Email &rarr; Bank Setup)</h2><p class="muted">Sends a Resend onboarding email with a live self-onboarding link &amp; 6-digit OTP.</p></div></div>
        <form id="invite-employee-form" class="form-grid">
          <div class="field"><label>Full Name</label><input name="name" placeholder="Jordan Taylor" required></div>
          <div class="field"><label>Corporate Email</label><input name="email" type="email" placeholder="jordan.taylor@acme-enterprise.io" required></div>
          <div class="field"><label>Department</label><input name="department" value="Platform Engineering" required></div>
          <div class="field"><label>RBAC Role</label><select name="role"><option value="employee">Employee (Claimant)</option><option value="approver">Department Approver</option><option value="finance">Finance Controller (Disburse)</option><option value="auditor">Compliance Auditor</option><option value="legal">Legal Counsel</option></select></div>
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-brand" ${!isAdmin ? 'disabled' : ''}>${SVG.userPlus} Send Invite Email &amp; Onboarding Link</button></div>
        </form>

        ${invites.length ? `
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">
            <h3 style="margin-bottom:8px">Employee Self-Onboarding Links</h3>
            <div class="checklist">
              ${invites.map(inv => `
                <div class="check-row">
                  <div>
                    <strong style="color:var(--ink)">${esc(inv.name)}</strong> <span class="badge ${inv.status === 'completed' ? 'ok' : 'info'}">${esc(inv.status)}</span>
                    <div class="mono muted">OTP: ${esc(inv.otpCode)} · ${esc(inv.email)}</div>
                  </div>
                  <a class="btn btn-soft-accent btn-xs" href="/onboard/${encodeURIComponent(inv.token)}" target="_blank">Open Onboarding ${SVG.external}</a>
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
          <div style="grid-column:1/-1"><button type="submit" class="btn btn-secondary" ${!isAdmin ? 'disabled' : ''}>Grant 7-Day Coverage</button></div>
        </form>
        <div class="checklist" style="margin-top:12px">
          ${(state.delegations || []).map(d => `<div class="check-row"><span><strong>${esc(d.delegationId)}</strong> · ${esc(d.fromAccountId)} &rarr; ${esc(d.delegateId)} (${d.revoked ? 'Revoked' : 'Active'})</span>${!d.revoked && isAdmin ? `<button type="button" class="btn btn-danger btn-xs" data-revoke-del="${esc(d.delegationId)}">Revoke</button>` : ''}</div>`).join('') || '<p class="muted">No active delegations.</p>'}
        </div>
      </div>
    </div>
  `;
}

// ---- VIEW 8, 9, 10, 11: Compliance, Email Outbox, Setup, Sprite & Connectors ----
function renderComplianceView() {
  const isLegal = state.actor.roles.includes('legal') || state.actor.roles.includes('admin');
  return `
    <div class="page-head">
      <div><h1>Compliance, Legal Holds &amp; Audit</h1><p class="sub">Retention (${esc(state.retentionCode)}), UKBA/FCPA screening, GDPR Art. 17 controls, and Box Regulator Audit Rooms.</p></div>
      <div class="page-actions"><button type="button" id="btn-audit-pack" class="btn btn-cobalt" ${!isLegal ? 'disabled' : ''}>${SVG.box} Publish Box Regulator Audit Room</button></div>
    </div>
    ${!isLegal ? `<div class="notice-strip warn" style="margin-bottom:16px">Switch persona to <strong>Elena Vance (General Counsel)</strong> to manage Legal Holds &amp; Audit Rooms. <button type="button" class="btn btn-secondary btn-xs" data-jump-role="acct-elena" data-jump-tab="compliance" style="margin-left:8px">Switch to Elena &rarr;</button></div>` : ''}
    <div class="grid-2">
      <div class="card">
        <div class="card-head compact"><div><h2>Legal Hold Preservation</h2><p class="muted">Triggers a Fly.io Sprite Checkpoint and strictly blocks GDPR Art. 17 erasure.</p></div></div>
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
      ${(state.emailOutbox || []).length === 0 ? '<p class="muted" style="text-align:center;padding:24px">No emails dispatched yet. Invite an employee, submit a claim, or disburse a payout batch to see live Resend emails here.</p>' : `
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
      <div><h1>Enterprise Setup &amp; Go-Live Readiness</h1><p class="sub">Configure legal entity, statutory retention, Box paths, Resend sender, and independent cost centres.</p></div>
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
      <div><h1>Fly.io Sprite &amp; Zero-Secret Connectors</h1><p class="sub">Persistent microVM <span class="mono">${esc(state.spriteId)}</span> (${state.runningOnSprite ? 'Live Fly.io Sprite' : 'Local Preview'}) · SQLite WAL + NVMe Merged PDFs · <strong>0 raw API keys on compute</strong>.</p></div>
      <div class="page-actions"><button type="button" id="btn-checkpoint" class="btn btn-brand">${SVG.camera} Create Sprite Checkpoint</button></div>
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
            ${c.mode !== 'LIVE_GATEWAY' && c.setupUrl ? `<a class="btn btn-secondary btn-xs" href="${esc(c.setupUrl)}" target="_blank" rel="noopener">Connect ${SVG.external}</a>` : `<span class="badge ok">${SVG.check} Live</span>`}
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
        <div class="card-head compact"><div><h2>Sprite Whole-Disk Checkpoints</h2><p class="muted">Instant filesystem snapshots taken automatically before batch closures &amp; legal holds.</p></div></div>
        <div class="checklist">${(state.checkpoints || []).map(cp => `<div class="check-row"><div><strong class="mono" style="color:var(--ink)">${esc(cp.checkpointId)}</strong><div class="muted">${esc(cp.triggerReason)}</div></div><span class="badge info">${esc(cp.mode)}</span></div>`).join('') || '<p class="muted">No checkpoints recorded yet.</p>'}</div>
      </div>
    </div>
  `;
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
  renderChrome();
  renderAgentFeed();
  renderTraces();
  renderScreen();
}

// =========================================================================
// DELEGATED CLICK & FORM HANDLERS
// =========================================================================
document.addEventListener('click', async (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { e.preventDefault(); activeTab = tab.dataset.tab; location.hash = activeTab; renderAll(); return; }

  const jumpRole = e.target.closest('[data-jump-role]');
  if (jumpRole) {
    const targetRole = jumpRole.dataset.jumpRole;
    const targetTab = jumpRole.dataset.jumpTab || null;
    await switchPersona(targetRole, targetTab);
    if (jumpRole.dataset.jumpStudio) openClaimStudio(null, 1);
    return;
  }

  if (e.target.closest('#btn-open-new-claim') || e.target.closest('[data-open-new-claim]')) { openClaimStudio(null, 1); return; }

  const resumeBtn = e.target.closest('[data-resume-studio]');
  if (resumeBtn) { openClaimStudio(resumeBtn.dataset.resumeStudio, 2); return; }

  // 1-Click 5-Receipt Edinburgh Trip Studio (from Overview or Step 1)
  if (e.target.closest('#btn-overview-sample-trip') || e.target.closest('#btn-empty-trip') || e.target.closest('#btn-studio-sample-trip')) {
    if ($('#claim-studio-modal').hidden) openClaimStudio(null, 1);
    studioBusyText = 'Generating 5 real trip receipt PDFs, extracting every item & merging 7-page Cover-Indexed PDF...';
    renderStudio();
    try {
      const res = await api('/api/claims/sample-trip', { method: 'POST' });
      studioDraftId = res.claim.id;
      selectedClaimId = res.claim.id;
      studioPdfBust++;
      studioStep = 1;
      showToast(`5 real receipts extracted & merged into ${res.claim.id} — drag to reorder, then review!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    finally { studioBusyText = ''; renderStudio(); }
    return;
  }

  if (e.target.closest('#btn-studio-box-pull')) {
    studioBusyText = 'Pulling dropped receipts from Box /ClaimIT/Inbox & applying Pinecone GL memory...';
    renderStudio();
    try {
      const res = await api('/api/connectors/box/ingest', { method: 'POST' });
      studioDraftId = res.claim.id;
      selectedClaimId = res.claim.id;
      studioPdfBust++;
      studioStep = 1;
      showToast(`Imported ${res.ingested} receipts from Box into ${res.claim.id}.`);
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

  if (e.target.closest('#btn-studio-goto-policy') || e.target.closest('#btn-studio-recheck')) {
    studioStep = 3;
    await runStudioPolicyCheck();
    return;
  }

  if (e.target.closest('#btn-studio-explain-policy')) {
    await explainPolicy({ question: 'Explain our travel, lodging, meals, and receipt expense policy caps' });
    return;
  }

  const studioMove = e.target.closest('[data-studio-move]');
  if (studioMove && studioDraftId) {
    studioBusyText = 'Reordering receipts & re-merging Cover-Indexed PDF...';
    renderStudio();
    try {
      await api(`/api/claims/${encodeURIComponent(studioDraftId)}/reorder`, { method: 'POST', body: { fromIndex: Number(studioMove.dataset.studioMove), toIndex: Number(studioMove.dataset.to) } });
      studioPdfBust++;
      showToast('Receipts reordered & PDF re-merged.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    finally { studioBusyText = ''; renderStudio(); }
    return;
  }

  const delRcpt = e.target.closest('[data-studio-del-rcpt]');
  if (delRcpt && studioDraftId) {
    try {
      await api(`/api/claims/${encodeURIComponent(studioDraftId)}/receipts/${encodeURIComponent(delRcpt.dataset.studioDelRcpt)}`, { method: 'DELETE' });
      studioPdfBust++;
      showToast('Receipt removed & PDF updated.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const delLine = e.target.closest('[data-studio-del-line]');
  if (delLine && studioDraftId) {
    try {
      await api(`/api/claims/${encodeURIComponent(studioDraftId)}/lines/${encodeURIComponent(delLine.dataset.studioDelLine)}`, { method: 'DELETE' });
      showToast('Line item removed.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-studio-add-line') && studioDraftId) {
    const merchant = prompt('Merchant name:', 'Local Taxi / Cafe');
    if (!merchant) return;
    const amountDecimal = prompt('Amount (decimal):', '18.50');
    if (!amountDecimal) return;
    try {
      await api(`/api/claims/${encodeURIComponent(studioDraftId)}/lines`, { method: 'POST', body: { merchant, amountDecimal, category: 'transport', description: 'Added in Agentic Claim Studio' } });
      showToast('Line item added.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#btn-studio-voice-note') && studioDraftId) {
    await startOrStopVoice(e.target.closest('button'), studioDraftId);
    return;
  }

  const fixReason = e.target.closest('[data-studio-fix-reason]');
  if (fixReason && studioDraftId) {
    const draft = getStudioDraft();
    const targetId = fixReason.dataset.studioFixReason;
    const line = (draft?.draftData?.lines || []).find(l => l.id === targetId) || draft?.draftData?.lines?.[0];
    if (line) {
      const reason = prompt(`Add policy justification for ${line.merchant}:`, line.exceptionReason || 'Intercity peak rail return fare for confirmed client workshop.');
      if (reason !== null && reason.trim()) {
        await api(`/api/claims/${encodeURIComponent(studioDraftId)}/line`, { method: 'PATCH', body: { lineId: line.id, exceptionReason: reason.trim() } });
        await refreshState();
        await runStudioPolicyCheck();
      }
    }
    return;
  }

  if (e.target.closest('#btn-studio-goto-bank')) {
    $('#claim-studio-modal').hidden = true;
    activeTab = 'profile'; location.hash = 'profile';
    renderAll();
    return;
  }

  if (e.target.closest('#btn-studio-final-submit') && studioDraftId) {
    const att = $('#studio-attest-check');
    if (att && !att.checked) { showToast('Please tick the statutory attestation checkbox before submitting.', true); return; }
    try {
      const res = await api(`/api/claims/${encodeURIComponent(studioDraftId)}/submit`, { method: 'POST', body: {} });
      $('#claim-studio-modal').hidden = true;
      selectedClaimId = res.claim.id;
      activeTab = 'claims'; location.hash = 'claims';
      launchConfetti();
      showToast(`Submitted ${res.claim.id} — approver notified by Resend email!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.closest('#studio-cancel-btn')) { $('#claim-studio-modal').hidden = true; return; }

  // Claim Detail, Filters, Demos, Approvals, Disbursement, Compliance
  const openDetail = e.target.closest('[data-open-claim-detail]');
  if (openDetail && !e.target.closest('[data-resume-studio]')) {
    selectedClaimId = openDetail.dataset.openClaimDetail;
    activeTab = 'claims'; location.hash = 'claims';
    renderAll();
    return;
  }

  const selClaim = e.target.closest('[data-select-claim]');
  if (selClaim) { selectedClaimId = selClaim.dataset.selectClaim; renderScreen(); return; }

  const filt = e.target.closest('[data-filter]');
  if (filt) { claimFilter = filt.dataset.filter; renderScreen(); return; }

  const explainQ = e.target.closest('[data-explain-q]');
  if (explainQ) { await explainPolicy({ question: explainQ.dataset.explainQ }); return; }

  const explainRule = e.target.closest('[data-explain-rule]');
  if (explainRule) { await explainPolicy({ ruleId: explainRule.dataset.explainRule }); return; }

  if (e.target.closest('#btn-demo-toggle') || e.target.closest('#btn-empty-demo')) {
    const hasData = state.claims.length > 0 || state.demoMode;
    try {
      if (hasData && e.target.closest('#btn-demo-toggle')) {
        await api('/api/demo/reset', { method: 'POST' });
        selectedClaimId = null; studioDraftId = null;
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
      openClaimStudio(res.claim.id, 2);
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
      if (decision === 'approve') launchConfetti();
      showToast(decision === 'approve' ? 'Approved, archived to Box & claimant notified!' : 'Returned for revision.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const disbBtn = e.target.closest('[data-disburse-batch]');
  if (disbBtn) {
    try {
      await api(`/api/finance/batches/${encodeURIComponent(disbBtn.dataset.disburseBatch)}/disburse`, { method: 'POST' });
      launchConfetti();
      showToast(`Batch ${disbBtn.dataset.disburseBatch} marked DISBURSED & Paid emails sent via Resend!`);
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
    try { const res = await api('/api/finance/batch', { method: 'POST', body: { payoutCurrency: 'GBP' } }); showToast(`Batch ${res.batch.batchId} sealed + Fly.io Sprite Checkpoint ${res.checkpoint.checkpointId}!`); await refreshState(); }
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
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  try {
    if (e.target.id === 'studio-manual-form') {
      const res = await api('/api/claims', { method: 'POST', body: { ...body, submitImmediately: false } });
      studioDraftId = res.claim.id;
      selectedClaimId = res.claim.id;
      studioPdfBust++;
      studioStep = 3;
      await refreshState();
      await runStudioPolicyCheck();
      return;
    }
    if (e.target.id === 'agent-form') {
      const input = $('#agent-input');
      const msg = input.value.trim();
      if (!msg) return;
      input.value = '';
      const res = await api('/api/agent/chat', { method: 'POST', body: { message: msg, activeClaimId: selectedClaimId } });
      if (res.script) playSpokenAudio(res, 'Deepgram Policy Guide');
      if (res.claim?.id) selectedClaimId = res.claim.id;
    } else if (e.target.id === 'address-form') { await api('/api/addresses', { method: 'POST', body }); e.target.reset(); showToast('Reimbursement address saved.'); }
    else if (e.target.id === 'bank-form') { const res = await api('/api/bank-profile', { method: 'POST', body }); showToast(res.bankChangeAlert ? 'BEC Fraud Hold triggered & Finance alerted.' : 'Bank payout rail saved.'); }
    else if (e.target.id === 'setup-form') { await api('/api/setup', { method: 'POST', body }); showToast('Enterprise configuration saved.'); }
    else if (e.target.id === 'cc-form') { await api('/api/setup/cost-centres', { method: 'POST', body }); e.target.reset(); showToast('Cost centre saved.'); }
    else if (e.target.id === 'invite-employee-form') { const res = await api('/api/people/invite', { method: 'POST', body: { ...body, roles: [body.role || 'employee'] } }); e.target.reset(); showToast(`Invite email sent to ${res.user.name} (OTP: ${res.invite.otpCode}). Open Onboarding link below!`); }
    else if (e.target.id === 'delegation-form') { await api('/api/people/delegations', { method: 'POST', body }); showToast('7-day approval coverage granted.'); }
    else if (e.target.id === 'guest-invite-form') { const res = await api('/api/guests/invite', { method: 'POST', body }); e.target.reset(); showToast(`Guest invite emailed (OTP: ${res.invite.otpCode}).`); }
    else if (e.target.id === 'hold-form') { const res = await api('/api/legal/holds', { method: 'POST', body }); showToast(`Legal Hold placed + Checkpoint ${res.checkpoint.checkpointId}.`); }
    await refreshState();
  } catch (err) { showToast(err.message, true); }
});

window.addEventListener('DOMContentLoaded', async () => {
  $('#persona-select').addEventListener('change', async (e) => { await switchPersona(e.target.value); });
  $('#agent-toggle').addEventListener('click', () => { $('#trace-drawer').hidden = true; $('#agent-drawer').hidden = !$('#agent-drawer').hidden; });
  $('#agent-close').addEventListener('click', () => { $('#agent-drawer').hidden = true; });
  $('#trace-toggle').addEventListener('click', () => { $('#agent-drawer').hidden = true; $('#trace-drawer').hidden = !$('#trace-drawer').hidden; });
  $('#trace-close').addEventListener('click', () => { $('#trace-drawer').hidden = true; });
  $('#pdf-close').addEventListener('click', () => { $('#pdf-modal').hidden = true; $('#pdf-frame').src = 'about:blank'; });
  $('#studio-close').addEventListener('click', () => { $('#claim-studio-modal').hidden = true; });

  await refreshState();
  setupSse();
});
