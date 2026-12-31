// claimIT Sprite — Reactive Agentic-First Frontend
// Connects to the persistent Fly.io Sprite HTTP API & Server-Sent Events (SSE) stream.

let state = null;
let actorId = localStorage.getItem('claimit_actor') || 'acct-alex';
let activeTab = (location.hash || '#claims').replace('#', '') || 'claims';
let mediaRecorder = null;
let audioChunks = [];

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
  el.style.background = isErr ? '#991b1b' : '#0f5132';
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
  renderAll();
}

function setupSse() {
  const es = new EventSource('/api/events');
  es.addEventListener('connector_trace', (ev) => {
    if (!state) return;
    const trace = JSON.parse(ev.data);
    state.connectorTraces = [trace, ...(state.connectorTraces || [])].slice(0, 50);
    renderTraces();
  });
  es.addEventListener('agent_message', (ev) => {
    if (!state) return;
    const msg = JSON.parse(ev.data);
    state.agentFeed = [msg, ...(state.agentFeed || []).filter(m => m.id !== msg.id)].slice(0, 40);
    renderAgentFeed();
  });
  es.addEventListener('state_updated', () => {
    refreshState().catch(() => {});
  });
}

function openPdfModal(claimId, title) {
  $('#pdf-modal-title').textContent = title || `Evidence Packet — ${claimId}`;
  $('#pdf-modal-sub').textContent = `Served directly from persistent Fly.io Sprite NVMe disk (/api/claims/${claimId}/packet.pdf)`;
  const url = `/api/claims/${encodeURIComponent(claimId)}/packet.pdf?t=${Date.now()}`;
  $('#pdf-frame').src = url;
  $('#pdf-download-link').href = url;
  $('#pdf-modal').hidden = false;
}

function playBriefResponse(res) {
  if (res.audioBase64) {
    const audio = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
    audio.play().catch(() => {});
    showToast(`🔊 Playing Deepgram Aura-2 spoken brief (${res.mode})!`);
  } else if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(res.script);
    u.rate = 1.04;
    window.speechSynthesis.speak(u);
    showToast('🔊 Speaking 20s Executive Brief (Deepgram Aura-2 Sandbox + Browser Audio)');
  } else {
    showToast(`Brief generated: ${res.script.slice(0, 120)}...`);
  }
}

function renderHeaderAndSidebar() {
  const personas = state.personas || [];
  const select = $('#persona-select');
  select.innerHTML = personas.map(p =>
    `<option value="${esc(p.id)}" ${p.id === actorId ? 'selected' : ''}>${esc(p.name)} · ${esc(p.roles.join('/'))}</option>`
  ).join('');
  const current = personas.find(p => p.id === actorId) || personas[0];
  if (current) {
    const initials = current.name.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase();
    $('#persona-avatar').textContent = initials;
  }

  $('#cnt-claims').textContent = state.claims.length;
  $('#cnt-approvals').textContent = state.claims.filter(c => c.status === 'pendingApproval').length;
  $('#cnt-finance').textContent = state.claims.filter(c => c.status === 'approved').length;
  $('#cnt-legal').textContent = (state.legalHolds || []).filter(h => h.status === 'active').length;
  $('#cnt-guests').textContent = (state.guestInvitations || []).length;
  $('#cnt-conn').textContent = (state.connectors || []).length;

  $('#mini-connectors').innerHTML = (state.connectors || []).map(c => `
    <li>
      <span>${esc(c.displayName)}</span>
      <span class="mode-tag ${c.mode === 'LIVE_GATEWAY' ? 'live' : 'sim'}">${c.mode === 'LIVE_GATEWAY' ? 'LIVE' : 'SANDBOX'}</span>
    </li>
  `).join('');

  document.querySelectorAll('.nav a').forEach(a => {
    a.classList.toggle('active', a.dataset.tab === activeTab);
  });
}

function renderAgentFeed() {
  const feed = (state.agentFeed || []).slice(0, 6);
  $('#agent-feed').innerHTML = feed.map(m => `
    <div class="feed-item ${m.role === 'user' ? 'user' : ''}">
      <strong>${m.role === 'user' ? `💬 ${esc(m.actorName || 'You')}` : `🤖 ${esc(m.title || 'claimIT Sprite')}`}</strong>
      <div>${esc(m.text)}</div>
      ${m.connectorsUsed?.length ? `<div class="conn-badges">${m.connectorsUsed.map(c => `<span class="conn-badge">🔌 ${esc(c)}</span>`).join('')}</div>` : ''}
    </div>
  `).join('');
}

function renderTraces() {
  const traces = state.connectorTraces || [];
  $('#trace-count').textContent = traces.length;
  $('#trace-list').innerHTML = traces.length === 0
    ? '<p class="muted">Trigger any connector action to watch live zero-secret gateway requests appear here.</p>'
    : traces.map(t => `
      <div class="trace-item">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong>${esc(t.provider)} · ${esc(t.method)} (${t.statusCode})</strong>
          <span class="mode-tag ${t.mode === 'LIVE_GATEWAY' ? 'live' : 'sim'}">${esc(t.mode)} · ${t.durationMs}ms</span>
        </div>
        <div class="trace-url">${esc(t.gatewayUrl)}</div>
        <div>${esc(t.summary)}</div>
        <div style="margin-top:4px;color:#065f46;font-weight:700">🔑 Auth Header Sent by Sprite: NONE (0 keys on disk)</div>
      </div>
    `).join('');
}

function renderClaimCard(c, context = 'claims') {
  const lines = c.submission?.lines ?? c.draftData?.lines ?? [];
  const total = c.submission?.totalMinor ?? lines.reduce((s, l) => s + (l.amountMinor || 0), 0);
  const ccy = c.submission?.currency ?? c.draftData?.reimbursementCurrency ?? 'GBP';
  const f = c.forensics;
  const claimant = state.personas.find(p => p.id === c.claimantId)?.name ?? c.externalGuest?.name ?? c.claimantId;
  const approver = state.personas.find(p => p.id === c.approverId)?.name ?? c.approverId ?? 'Auto-routed on submit';
  const po = c.submission?.policy?.poMatch;
  const isOwner = c.claimantId === actorId;
  const isApprover = c.approverId === actorId && state.actor.roles.includes('approver') && c.claimantId !== actorId;

  return `
    <article class="claim-card">
      <div class="claim-top">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <strong>${esc(c.id)}</strong>
            <span class="status-pill ${c.status === 'approved' || c.status === 'paid' ? 'ok' : c.status === 'pendingApproval' ? 'info' : c.status === 'rejected' ? 'danger' : 'warn'}">${esc(c.status)}</span>
            <span class="status-pill ${f.tone}">${esc(f.laneLabel)} · Trust ${f.trustScore}/100</span>
            ${c.claimType === 'invoice' ? '<span class="status-pill info">Supplier Invoice AP</span>' : ''}
            ${po?.matched ? `<span class="status-pill ok">✓ ${esc(po.matchLevel)} PO Matched (${esc(po.poNumber)})</span>` : ''}
          </div>
          <h3 style="margin:6px 0 2px;font-size:16px">${esc(c.submission?.purpose || c.draftData?.purpose || 'Untitled Draft')}</h3>
          <p class="muted">Claimant: <strong>${esc(claimant)}</strong> · Cost Centre: <strong>${esc(c.costCentre || 'ENG-PLAT')}</strong> · Approver: <strong>${esc(approver)}</strong></p>
        </div>
        <div style="text-align:right">
          <div style="font-size:20px;font-weight:800">${fmtMoney(total, ccy)}</div>
          <div class="muted">${esc(f.payoutEstimate)}</div>
        </div>
      </div>

      ${f.findings?.length ? `
        <div class="forensic-box ${f.tone}">
          <strong>Pre-Payment Forensic Shield (${f.findings.length} finding${f.findings.length > 1 ? 's' : ''})</strong>
          <ul style="margin:6px 0 0;padding-left:18px">
            ${f.findings.map(x => `<li><strong>${esc(x.title)}</strong>: ${esc(x.detail)}</li>`).join('')}
          </ul>
        </div>
      ` : ''}

      <table class="line-table">
        <thead><tr><th>Date</th><th>Merchant &amp; Description</th><th>Category</th><th>Amount</th><th>Evidence</th></tr></thead>
        <tbody>
          ${lines.map(l => `
            <tr>
              <td>${esc(l.date)}</td>
              <td><strong>${esc(l.merchant)}</strong><br><span class="muted">${esc(l.description)}</span>${l.exceptionReason ? `<br><em style="color:#92400e">Note: ${esc(l.exceptionReason)}</em>` : ''}</td>
              <td>${esc(l.category)}</td>
              <td><strong>${fmtMoney(l.amountMinor, l.currency)}</strong></td>
              <td>${l.receiptId ? `📄 ${esc(l.mergedRange || `p.${l.receiptPage || 1}`)}` : '⚠️ No receipt'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      ${c.splitAllocations?.length ? `
        <div class="split-bar">
          ${c.splitAllocations.map(s => `
            <div class="split-pill">
              <strong>${esc(s.code)}</strong> (${s.percent}% · ${esc(s.formatted)}) — Burn: ${s.pctBefore}% → <strong>${s.pctAfter}%</strong>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${c.receipts?.length ? `
        <div class="receipt-stack">
          ${c.receipts.map((r, idx) => `
            <span class="receipt-chip">
              📄 ${esc(r.filename)} (${r.pageCount || 1}p)
              ${c.status === 'draft' && idx > 0 ? `<button type="button" data-reorder="${esc(c.id)}" data-from="${idx}" data-to="${idx - 1}" title="Move left">↑</button>` : ''}
              ${c.status === 'draft' && idx < c.receipts.length - 1 ? `<button type="button" data-reorder="${esc(c.id)}" data-from="${idx}" data-to="${idx + 1}" title="Move right">↓</button>` : ''}
            </span>
          `).join('')}
        </div>
      ` : ''}

      ${c.mergedPacket?.boxFileId || c.mergedPacket?.s3Uri ? `
        <div style="margin-top:10px;font-size:12px;color:#065f46">
          ${c.mergedPacket.boxFileId ? `📦 Archived to Box: <code>${esc(c.mergedPacket.boxFileId)}</code> · ` : ''}
          ${c.mergedPacket.s3Uri ? `☁️ AWS S3 7y Lock: <code>${esc(c.mergedPacket.s3Uri)}</code>` : ''}
        </div>
      ` : ''}

      <div class="actions-row">
        <button type="button" class="btn-ghost btn-sm" data-pdf="${esc(c.id)}" data-title="${esc(c.id)} — Evidence Packet">👁️ Merge &amp; Inspect PDF Packet</button>
        <button type="button" class="btn-ghost btn-sm" data-brief="${esc(c.id)}">🔊 Play 20s Deepgram Brief</button>
        ${(c.status === 'draft' || c.status === 'changesRequested') && isOwner ? `<button type="button" class="btn-primary btn-sm" data-submit="${esc(c.id)}">🚀 Submit via WorkOS Route</button>` : ''}
        ${c.status === 'pendingApproval' && isApprover ? `
          <button type="button" class="btn-primary btn-sm" data-decide="${esc(c.id)}" data-decision="approve">✅ Approve &amp; Dual-Archive (Box + AWS S3)</button>
          <button type="button" class="btn-danger btn-sm" data-decide="${esc(c.id)}" data-decision="requestChanges">↩️ Request Changes</button>
        ` : ''}
        ${c.status === 'pendingApproval' && !isApprover ? `<span class="muted" style="align-self:center">Switch persona to <strong>${esc(approver)}</strong> to approve (Separation of Duties enforced).</span>` : ''}
      </div>
    </article>
  `;
}

function renderScreen() {
  const el = $('#screen');

  if (activeTab === 'claims') {
    const greenCount = state.claims.filter(c => c.forensics.lane === 'green_lane').length;
    const heldCount = state.claims.filter(c => c.forensics.lane === 'forensic_hold').length;
    const totalMinor = state.claims.reduce((s, c) => s + (c.submission?.totalMinor ?? (c.draftData?.lines ?? []).reduce((a, l) => a + l.amountMinor, 0)), 0);
    el.innerHTML = `
      <div class="kpi-row">
        <div class="kpi"><div class="label">Total Active Claims</div><div class="val">${state.claims.length}</div></div>
        <div class="kpi"><div class="label">⚡ Green Lane Verified</div><div class="val" style="color:var(--accent)">${greenCount}</div></div>
        <div class="kpi"><div class="label">🛡️ Forensic Holds Caught</div><div class="val" style="color:var(--danger)">${heldCount}</div></div>
        <div class="kpi"><div class="label">Pipeline Value (GBP)</div><div class="val">${fmtMoney(totalMinor, 'GBP')}</div></div>
      </div>
      ${state.claims.map(c => renderClaimCard(c, 'claims')).join('')}
    `;
  } else if (activeTab === 'approvals') {
    const pending = state.claims.filter(c => c.status === 'pendingApproval');
    el.innerHTML = `
      <div class="card" style="margin-bottom:14px">
        <h2 style="margin:0">Approvals &amp; Spoken Executive Briefings</h2>
        <p class="muted">Click <strong>🔊 Play 20s Deepgram Brief</strong> on any pending claim to hear the Trust Score, exceptions, and totals — or say <em>"Approve CLM-101"</em> into the mic! (Switch persona to <strong>Samira Patel</strong> to approve Alex's claims.)</p>
      </div>
      ${pending.length ? pending.map(c => renderClaimCard(c, 'approvals')).join('') : '<div class="card"><p class="muted">No claims currently waiting for approval.</p></div>'}
    `;
  } else if (activeTab === 'finance') {
    const approved = state.claims.filter(c => c.status === 'approved');
    const isFinance = state.actor.roles.includes('finance');
    const myBank = state.bankProfiles[actorId];
    el.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <h2 style="margin:0">Finance Payout Batches &amp; AWS S3 Vault</h2>
          <p class="muted">Closing a batch triggers an automatic <strong>Fly.io Sprite Checkpoint</strong>, vaults the formula-safe CSV to <strong>AWS S3 Object Lock (7y)</strong>, and streams to <strong>WorkOS Audit Logs</strong>.</p>
          <p style="margin:12px 0"><strong>${approved.length}</strong> approved claim(s) ready for batching (${approved.map(c => c.id).join(', ') || 'none'}).</p>
          ${isFinance
            ? `<button type="button" id="btn-create-batch" class="btn-primary">📦 Seal GBP Payout Batch + Sprite Checkpoint + AWS S3</button>`
            : `<p class="muted">Switch persona to <strong>Marcus Sterling (Finance Ops)</strong> to seal payout batches &amp; download BACS/SEPA files.</p>`}

          <div style="margin-top:16px">
            ${(state.batches || []).map(b => `
              <div class="claim-card" style="margin-bottom:10px;padding:12px">
                <strong>${esc(b.batchId)}</strong> · ${fmtMoney(b.totalMinor, b.payoutCurrency)} (${b.claimIds.length} claims)<br>
                <span class="muted">Checkpoint: <code>${esc(b.checkpointId)}</code> · S3: <code>${esc(b.s3Uri)}</code></span>
                <div class="actions-row" style="margin-top:8px">
                  <a class="btn-ghost btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/csv?actorId=${encodeURIComponent(actorId)}">⬇️ ERP CSV</a>
                  <a class="btn-ghost btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/bacs?actorId=${encodeURIComponent(actorId)}">⬇️ UK BACS</a>
                  <a class="btn-ghost btn-sm" href="/api/finance/export/${encodeURIComponent(b.batchId)}/sepa?actorId=${encodeURIComponent(actorId)}">⬇️ SEPA pain.001 XML</a>
                </div>
              </div>
            `).join('') || '<p class="muted">No batches closed yet.</p>'}
          </div>
        </div>

        <div class="card">
          <h2 style="margin:0">Bank Details &amp; BEC Fraud Shield</h2>
          <p class="muted">Editing a verified bank account triggers an automatic <strong>BEC Fraud Hold</strong> (blocking BACS/SEPA export until Finance callback verification) and logs to WorkOS.</p>
          ${myBank ? `<p style="margin-top:10px">Current (${esc(myBank.legalName)}): <strong>${esc(myBank.maskedSummary)}</strong> ${myBank.bankChangeAlert ? '<span class="status-pill danger">🚨 BEC HOLD</span>' : '<span class="status-pill ok">✓ Verified</span>'}</p>` : ''}
          <form id="bank-form" class="form-grid">
            <div><label>Legal Name</label><input name="legalName" value="${esc(state.actor.name)}" required></div>
            <div><label>Email</label><input name="email" value="${esc(state.actor.email)}" required></div>
            <div><label>UK Sort Code (6 digits)</label><input name="sortCode" value="20-45-99" required></div>
            <div><label>UK Account (8 digits)</label><input name="accountNumber" value="88124409" required></div>
            <div style="grid-column:1/-1"><button type="submit" class="btn-ghost btn-sm">Update Bank Details (Test BEC Fraud Shield)</button></div>
          </form>
        </div>
      </div>
    `;
  } else if (activeTab === 'legal') {
    const isLegal = state.actor.roles.includes('legal') || state.actor.roles.includes('admin');
    el.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <h2 style="margin:0">Legal Holds &amp; GDPR Art. 17 Governance</h2>
          <p class="muted">Placing a Legal Hold triggers an immutable <strong>Fly.io Sprite Checkpoint</strong> and strictly blocks GDPR Art. 17 pseudonymisation until formally released.</p>
          <form id="hold-form" class="form-grid">
            <div><label>Matter ID</label><input name="matterId" value="HMRC-2026-Q4" required></div>
            <div><label>Target Custodian</label><input name="targetId" value="acct-alex" required></div>
            <div style="grid-column:1/-1"><label>Legal Reason</label><input name="reason" value="Statutory Q4 UKRI Grant & VAT Audit Preservation" required></div>
            <div style="grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap">
              <button type="submit" class="btn-primary btn-sm" ${!isLegal ? 'disabled' : ''}>⚖️ Place Legal Hold + Sprite Checkpoint</button>
              <button type="button" id="btn-gdpr-test" class="btn-danger btn-sm" ${!isLegal ? 'disabled' : ''}>🔒 Test GDPR Art. 17 Pseudonymisation</button>
            </div>
          </form>
          ${!isLegal ? '<p class="muted" style="margin-top:8px">Switch persona to <strong>Elena Vance (General Counsel)</strong> to manage Legal Holds &amp; Audit Packs.</p>' : ''}
          <div style="margin-top:14px">
            ${(state.legalHolds || []).map(h => `
              <div class="forensic-box ${h.status === 'active' ? 'warn' : 'ok'}">
                <strong>${esc(h.holdId)} (${esc(h.matterId)}) — ${esc(h.status.toUpperCase())}</strong><br>
                Target: <code>${esc(h.targetId)}</code> · ${esc(h.reason)}
              </div>
            `).join('') || '<p class="muted">No active legal holds.</p>'}
          </div>
        </div>

        <div class="card">
          <h2 style="margin:0">1-Click Regulator Audit Pack (Box + AWS S3)</h2>
          <p class="muted">Compiles GDPR Art. 30 RoPA, UKBA/FCPA hospitality findings, RBAC matrix, and SHA-256 ledger into a <strong>Box Regulator Audit Room</strong> + <strong>AWS S3 7-Year Object Lock</strong>.</p>
          <div class="actions-row">
            <button type="button" id="btn-audit-pack" class="btn-primary btn-sm">📦 Compile Audit Pack → Box Room + AWS S3</button>
            <button type="button" id="btn-checkpoint" class="btn-ghost btn-sm">📸 Create Fly.io Sprite Checkpoint</button>
          </div>
          <h4 style="margin:16px 0 6px">Fly.io Sprite Whole-Disk Checkpoints</h4>
          ${(state.checkpoints || []).map(cp => `
            <div class="trace-item"><strong>${esc(cp.checkpointId)}</strong> · ${esc(cp.label)} <span class="mode-tag sim">${esc(cp.mode)}</span><br><span class="muted">${esc(cp.triggerReason)}</span></div>
          `).join('') || '<p class="muted">No checkpoints recorded yet.</p>'}
        </div>
      </div>
    `;
  } else if (activeTab === 'guests') {
    el.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <h2 style="margin:0">Zero-Seat External Guest Invitations</h2>
          <p class="muted">Visiting speakers &amp; contractors submit expenses via a standalone Sprite URL (<code>/guest/:token</code>) with 6-digit OTP + validated IBAN/BACS/ACH bank details — no corporate seat required.</p>
          <form id="guest-invite-form" class="form-grid">
            <div><label>Guest Name</label><input name="guestName" value="Prof. Henrik Lind" required></div>
            <div><label>Guest Email</label><input name="guestEmail" value="h.lind@eth.ch" required></div>
            <div><label>Event / Purpose</label><input name="eventName" value="AI Safety Colloquium Keynote" required></div>
            <div><label>Cost Centre</label><input name="costCentre" value="ENG-PLAT" required></div>
            <div style="grid-column:1/-1"><button type="submit" class="btn-primary btn-sm">🎟️ Generate Magic Link &amp; 6-Digit OTP</button></div>
          </form>
        </div>
        <div class="card">
          <h2 style="margin:0">Active Guest Portal Links</h2>
          ${(state.guestInvitations || []).map(g => `
            <div class="claim-card" style="margin-top:10px;padding:12px">
              <strong>${esc(g.guestName)}</strong> (${esc(g.eventName)})<br>
              <span class="muted">OTP: <strong>${esc(g.otpCode)}</strong> · Status: <strong>${esc(g.status)}</strong>${g.claimId ? ` · Claim: <strong>${esc(g.claimId)}</strong>` : ''}</span>
              <div class="actions-row" style="margin-top:8px">
                <a class="btn-primary btn-sm" href="/guest/${encodeURIComponent(g.token)}" target="_blank">Open Guest Portal ↗</a>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  } else if (activeTab === 'connectors') {
    el.innerHTML = `
      <div class="card" style="margin-bottom:14px">
        <h2 style="margin:0">Fly.io Sprites Zero-Secret Connector Architecture</h2>
        <p class="muted">All 4 Hack-mas partners (<strong>Box, Pinecone, Deepgram, WorkOS</strong>), both native <strong>AWS</strong> connectors (<strong>Amazon Bedrock + AWS S3</strong>), and community connectors (<strong>AgentMail + Stripe</strong>) route via <code>sprite-env connectors find</code> with <strong>0 credentials on disk</strong>.</p>
      </div>
      <div class="grid-3">
        ${(state.connectors || []).map(c => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <strong>${esc(c.displayName)}</strong>
              <span class="mode-tag ${c.mode === 'LIVE_GATEWAY' ? 'live' : 'sim'}">${esc(c.mode)}</span>
            </div>
            <div style="margin:5px 0"><span class="conn-badge">${esc(c.prizeBadge)}</span></div>
            <p class="muted">${esc(c.role)}</p>
            <div class="trace-url">${esc(c.gatewayBaseUrl || c.defaultGatewayHint)}</div>
            <div style="font-size:11.5px;color:#065f46;font-weight:700">🔐 Secrets on Sprite: 0</div>
          </div>
        `).join('')}
      </div>
      <div class="grid-2" style="margin-top:14px">
        <div class="card">
          <h3 style="margin:0 0 8px">📦 Box Archived Packets &amp; Audit Rooms</h3>
          ${(state.boxArchived || []).map(f => `<div class="trace-item"><strong>${esc(f.filename)}</strong><br><span class="muted">${esc(f.boxPath)} · ${esc(f.boxFileId)}</span></div>`).join('') || '<p class="muted">Approve a claim to auto-archive to Box.</p>'}
          ${(state.boxAuditRooms || []).map(r => `<div class="trace-item"><strong>Audit Room: ${esc(r.folderName)}</strong><br><span class="muted">${esc(r.shareUrl)}</span></div>`).join('')}
        </div>
        <div class="card">
          <h3 style="margin:0 0 8px">☁️ AWS S3 7-Year Object Lock Vault</h3>
          ${(state.s3Archived || []).map(o => `<div class="trace-item"><strong>${esc(o.s3Uri)}</strong><br><span class="muted">Lock: ${esc(o.objectLockMode)} until ${esc(o.retainUntilDate)} · SHA ${esc(o.checksum.slice(0, 12))}</span></div>`).join('') || '<p class="muted">Approve a claim, close a batch, or export an audit pack to archive to AWS S3.</p>'}
        </div>
      </div>
    `;
  }
}

function renderAll() {
  renderHeaderAndSidebar();
  renderAgentFeed();
  renderTraces();
  renderScreen();
}

// ---- Global Event Delegation ----
document.addEventListener('click', async (e) => {
  const tabLink = e.target.closest('.nav a[data-tab]');
  if (tabLink) {
    e.preventDefault();
    activeTab = tabLink.dataset.tab;
    location.hash = activeTab;
    renderAll();
    return;
  }

  const chip = e.target.closest('.chip');
  if (chip) {
    try {
      if (chip.dataset.action === 'box-ingest') {
        const res = await api('/api/connectors/box/ingest', { method: 'POST' });
        showToast(res.ingested ? `📦 Ingested ${res.ingested} receipts from Box & merged PDF!` : 'Box inbox already synced.');
      } else if (chip.dataset.action === 'fraud-test') {
        const res = await api('/api/claims/fraud-stress-test', { method: 'POST' });
        showToast(`🛡️ Forensic Shield caught ${res.claim.forensics.findings.length} fraud signals on ${res.claim.id}!`);
      } else if (chip.dataset.action === 'agentmail') {
        const res = await api('/api/connectors/agentmail/poll', { method: 'POST' });
        showToast(res.ingested ? `📧 Ingested ${res.ingested} forwarded receipt(s) via AgentMail!` : 'AgentMail inbox caught up.');
      } else if (chip.dataset.action === 'stripe') {
        const res = await api('/api/connectors/stripe/reconcile', { method: 'POST' });
        showToast(`💳 Stripe read-only check matched ${res.matches.length} charge(s)!`);
      } else if (chip.dataset.action === 'workos') {
        const res = await api('/api/connectors/workos/sync', { method: 'POST' });
        showToast(`🪪 WorkOS Directory synced ${res.users.length} identities & org-chart managers!`);
      } else if (chip.dataset.chat) {
        await api('/api/agent/chat', { method: 'POST', body: { message: chip.dataset.chat } });
        showToast('📚 Policy RAG answered via Pinecone + Box!');
      }
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const pdfBtn = e.target.closest('[data-pdf]');
  if (pdfBtn) { openPdfModal(pdfBtn.dataset.pdf, pdfBtn.dataset.title); return; }

  const briefBtn = e.target.closest('[data-brief]');
  if (briefBtn) {
    try {
      const res = await api(`/api/claims/${encodeURIComponent(briefBtn.dataset.brief)}/brief-audio`, { method: 'POST' });
      playBriefResponse(res);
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
      showToast('Reordered PDF stack & rebuilt indexed Evidence Packet!');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const subBtn = e.target.closest('[data-submit]');
  if (subBtn) {
    try {
      await api(`/api/claims/${encodeURIComponent(subBtn.dataset.submit)}/submit`, { method: 'POST', body: {} });
      showToast('🚀 Claim submitted & routed via WorkOS org chart!');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  const decBtn = e.target.closest('[data-decide]');
  if (decBtn) {
    try {
      const decision = decBtn.dataset.decision;
      const reason = decision === 'approve' ? 'Approved via claimIT Sprite workspace' : 'Please clarify receipt breakdown.';
      await api(`/api/claims/${encodeURIComponent(decBtn.dataset.decide)}/decide`, {
        method: 'POST',
        body: { decision, reason, acknowledgeExceptions: true }
      });
      showToast(decision === 'approve' ? '✅ Approved & dual-archived to Box + AWS S3!' : 'Returned for changes.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
    return;
  }

  if (e.target.id === 'btn-create-batch') {
    try {
      const res = await api('/api/finance/batch', { method: 'POST', body: { payoutCurrency: 'GBP' } });
      showToast(`🏦 Sealed ${res.batch.batchId} + Sprite Checkpoint ${res.checkpoint.checkpointId} + AWS S3!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'btn-audit-pack') {
    try {
      const res = await api('/api/legal/audit-pack', { method: 'POST', body: { matterId: 'HMRC-2026-AUDIT' } });
      showToast(`📦 Audit Pack vaulted to AWS S3 & shared in Box Room (${res.boxRoom.folderName})!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'btn-checkpoint') {
    try {
      const res = await api('/api/checkpoints', { method: 'POST', body: { label: 'manual-snapshot' } });
      showToast(`📸 Created Sprite Checkpoint ${res.checkpoint.checkpointId}!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'btn-gdpr-test') {
    try {
      const res = await api('/api/legal/gdpr-pseudonymize', { method: 'POST', body: { targetAccountId: 'acct-alex' } });
      showToast(`Pseudonymised as ${res.pseudoId} (tax ledger preserved).`);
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
      await api('/api/agent/chat', { method: 'POST', body: { message: msg } });
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'bank-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('/api/bank-profile', { method: 'POST', body: Object.fromEntries(fd.entries()) });
      showToast(res.bankChangeAlert ? '🚨 BEC Fraud Hold triggered! Finance callback required.' : 'Bank profile saved.');
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'hold-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('/api/legal/holds', { method: 'POST', body: Object.fromEntries(fd.entries()) });
      showToast(`⚖️ Legal Hold placed + Sprite Checkpoint ${res.checkpoint.checkpointId} created!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  } else if (e.target.id === 'guest-invite-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('/api/guests/invite', { method: 'POST', body: Object.fromEntries(fd.entries()) });
      showToast(`🎟️ Guest link ready! OTP: ${res.invite.otpCode}`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  }
});

window.addEventListener('DOMContentLoaded', async () => {
  $('#persona-select').addEventListener('change', async (e) => {
    actorId = e.target.value;
    localStorage.setItem('claimit_actor', actorId);
    await refreshState();
    showToast(`Switched WorkOS persona to ${state.actor.name}`);
  });

  $('#trace-toggle').addEventListener('click', () => {
    const d = $('#trace-drawer');
    d.hidden = !d.hidden;
  });
  $('#trace-close').addEventListener('click', () => { $('#trace-drawer').hidden = true; });
  $('#pdf-close').addEventListener('click', () => { $('#pdf-modal').hidden = true; $('#pdf-frame').src = 'about:blank'; });
  $('#sweater-toggle').addEventListener('click', () => {
    document.body.classList.toggle('ugly-sweater');
    showToast(document.body.classList.contains('ugly-sweater') ? '🎄 Hack-mas Ugly Sweater Mode Activated!' : '✨ Back to Executive Fintech Mode');
  });

  $('#btn-voice-demo').addEventListener('click', async () => {
    try {
      const res = await api('/api/agent/voice', {
        method: 'POST',
        body: { transcript: 'I just paid 68 pounds 50 at Dishoom Edinburgh for a client dinner with Samira Patel, split 60 percent UKRI grant and 40 percent engineering.' }
      });
      showToast(`🎙️ Deepgram Nova-3 drafted ${res.claim.id} with 60/40 split funding!`);
      await refreshState();
    } catch (err) { showToast(err.message, true); }
  });

  $('#btn-mic').addEventListener('click', async () => {
    const btn = $('#btn-mic');
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      btn.classList.remove('recording');
      btn.textContent = '🎙️ Hold / Click Voice (Deepgram)';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (ev) => { if (ev.data.size > 0) audioChunks.push(ev.data); };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        try {
          const res = await api('/api/agent/voice', {
            method: 'POST',
            headers: { 'Content-Type': blob.type || 'audio/webm' },
            body: blob
          });
          showToast(`🎙️ Deepgram Nova-3: "${res.transcript.slice(0, 70)}..."`);
          await refreshState();
        } catch (err) { showToast(err.message, true); }
      };
      mediaRecorder.start();
      btn.classList.add('recording');
      btn.textContent = '⏹️ Stop & Send to Deepgram';
    } catch {
      // Graceful fallback if mic permission denied in browser
      const spoken = prompt('Microphone unavailable — enter a spoken expense phrase to run through Deepgram Nova-3:', 'I just paid 42 pounds at Heathrow Express for an airport transfer');
      if (spoken) {
        await api('/api/agent/voice', { method: 'POST', body: { transcript: spoken } });
        await refreshState();
      }
    }
  });

  await refreshState();
  setupSse();
});
