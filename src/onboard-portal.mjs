// Enterprise Employee Self-Onboarding Portal (Served natively at /onboard/:token)
// Triggered from the Resend Employee Onboarding Invite Email.
// Lets invited employees verify their 6-digit invite code, save their Address, and configure their Payout Bank Account.

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderEmployeeOnboardHtml(invite, user = null, entityName = 'Acme Enterprise Research Ltd') {
  if (!invite) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Employee Onboarding</title>
<style>body{font-family:Inter,system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:grid;place-items:center;min-height:100vh;margin:0}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:32px;max-width:440px;box-shadow:0 12px 32px rgba(15,23,42,.08)}</style></head>
<body><div class="card"><h2 style="margin:0 0 8px;font-size:18px">Onboarding invite unavailable</h2><p style="color:#475569;font-size:14px">This employee onboarding link is invalid or has expired. Ask your HR or Finance Admin to resend an invitation.</p><a href="/" style="color:#4f46e5;font-weight:600;font-size:13px">Return to claimIT</a></div></body></html>`;
  }

  const completed = invite.status === 'completed';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Welcome to ${esc(entityName)} — Employee Onboarding</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root{--bg:#f8fafc;--surface:#ffffff;--ink:#0f172a;--ink2:#334155;--muted:#64748b;--line:#e2e8f0;--accent:#4f46e5;--accent2:#6366f1;--emerald:#059669;--emerald-bg:#ecfdf5;--danger:#dc2626;--danger-bg:#fef2f2}
    *{box-sizing:border-box}
    body{margin:0;font-family:'Inter',system-ui,sans-serif;background:radial-gradient(circle at 15% 0%,rgba(79,70,229,.08),transparent 42%),radial-gradient(circle at 85% 10%,rgba(14,165,233,.07),transparent 38%),var(--bg);color:var(--ink);font-size:14px;line-height:1.5;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;min-height:100vh}
    .topbar{background:rgba(255,255,255,.88);backdrop-filter:blur(12px);border-bottom:1px solid var(--line);padding:14px 24px;position:sticky;top:0;z-index:10}
    .topbar-in{max-width:760px;margin:0 auto;display:flex;justify-content:space-between;align-items:center}
    .brand{font-family:'Plus Jakarta Sans',sans-serif;font-weight:800;font-size:16px;display:flex;align-items:center;gap:10px;letter-spacing:-0.02em}
    .brand-icon{width:32px;height:32px;border-radius:9px;background:linear-gradient(135deg,#4f46e5,#7c3aed);display:grid;place-items:center;color:#fff;box-shadow:0 4px 12px rgba(79,70,229,.28)}
    .tag{font-size:11px;font-weight:600;color:#4338ca;background:#eef2ff;border:1px solid #c7d2fe;padding:4px 10px;border-radius:99px}
    .wrap{max-width:760px;margin:32px auto 64px;padding:0 20px}
    h1{margin:0;font-family:'Plus Jakarta Sans',sans-serif;font-size:24px;font-weight:800;letter-spacing:-0.03em}
    h2{margin:0 0 14px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#4f46e5;display:flex;align-items:center;gap:8px}
    .sub{margin:6px 0 0;color:var(--muted);font-size:14px}
    .meta-bar{display:flex;flex-wrap:wrap;gap:16px;margin-top:18px;padding:14px 18px;background:var(--surface);border:1px solid var(--line);border-radius:12px;font-size:12.5px;color:var(--ink2);box-shadow:0 2px 6px rgba(15,23,42,.03)}
    .mono{font-family:'IBM Plex Mono',monospace;font-size:12px}
    .card{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:26px;margin-top:18px;box-shadow:0 6px 24px rgba(15,23,42,.05)}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    @media(max-width:620px){.grid{grid-template-columns:1fr}}
    label{display:block;font-size:12px;font-weight:600;color:var(--ink2);margin-bottom:5px}
    input,select{width:100%;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:13.5px;color:var(--ink);background:#fff;transition:all .15s}
    input:focus,select:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px rgba(79,70,229,.14)}
    .btn{margin-top:22px;width:100%;padding:12px 18px;border:0;border-radius:10px;background:linear-gradient(135deg,#4f46e5,#6366f1);color:#fff;font-family:'Plus Jakarta Sans',sans-serif;font-size:14px;font-weight:700;cursor:pointer;box-shadow:0 6px 16px rgba(79,70,229,.28);transition:transform .15s,box-shadow .15s}
    .btn:hover{transform:translateY(-1px);box-shadow:0 8px 22px rgba(79,70,229,.35)}
    .btn-link{display:inline-flex;align-items:center;gap:8px;margin-top:14px;padding:10px 18px;border-radius:9px;background:#0f172a;color:#fff;text-decoration:none;font-weight:600;font-size:13.5px}
    .msg{margin-top:16px;padding:14px 16px;border-radius:10px;font-size:13.5px;display:none}
    .msg.ok{display:block;background:var(--emerald-bg);color:var(--emerald);border:1px solid #a7f3d0}
    .msg.err{display:block;background:var(--danger-bg);color:var(--danger);border:1px solid #fecaca}
    .hidden{display:none}
    .steps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:20px}
    .step-pill{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-size:12px;color:var(--ink2);display:flex;align-items:center;gap:8px}
    .step-num{width:22px;height:22px;border-radius:99px;background:#eef2ff;color:#4f46e5;font-weight:700;display:grid;place-items:center;font-size:11px;flex-shrink:0}
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-in">
      <div class="brand">
        <div class="brand-icon">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="m9 12 2 2 4-4"/></svg>
        </div>
        <span>${esc(entityName)}</span>
      </div>
      <span class="tag">Employee Onboarding · Resend Verified</span>
    </div>
  </header>

  <div class="wrap">
    <h1>Welcome aboard, ${esc(invite.name)}</h1>
    <p class="sub">Complete your 60-second expense &amp; reimbursement setup so your claims pay out automatically without delays.</p>

    <div class="meta-bar">
      <div>Email: <strong class="mono">${esc(invite.email)}</strong></div>
      <div>Department: <strong>${esc(invite.department)}</strong></div>
      <div>Cost Centre: <strong class="mono">${esc(invite.costCentre)}</strong></div>
      <div>Roles: <strong>${esc((invite.roles || ['employee']).join(', '))}</strong></div>
      <div>Invite Code: <strong class="mono">${esc(invite.otpCode)}</strong></div>
    </div>

    <div class="steps">
      <div class="step-pill"><span class="step-num">1</span>Verify Invite OTP</div>
      <div class="step-pill"><span class="step-num">2</span>Save Home / Billing Address</div>
      <div class="step-pill"><span class="step-num">3</span>Set Up Payout Bank Account</div>
    </div>

    ${completed ? `
      <div class="card">
        <h2>Onboarding Complete</h2>
        <p style="margin:0 0 8px">Your employee profile, address, and payout bank rail are active for <strong>${esc(entityName)}</strong>. Finance has been notified to complete BEC verification on your bank account.</p>
        <a href="/?actorId=${esc(invite.userId)}" class="btn-link">Open My claimIT Workspace &rarr;</a>
      </div>
    ` : `
      <form id="onboard-form" class="card">
        <h2>1. Confirm Identity &amp; Invite Code</h2>
        <div class="grid">
          <div><label>6-Digit Onboarding Code (from Email)</label><input name="otpCode" class="mono" value="${esc(invite.otpCode)}" required maxlength="6"></div>
          <div><label>Legal Full Name (for Bank Payouts)</label><input name="legalName" value="${esc(invite.name)}" required></div>
        </div>

        <h2 style="margin-top:24px">2. Reimbursement Address</h2>
        <div class="grid">
          <div><label>Address Line 1</label><input name="line1" placeholder="24 High Street" value="24 High Street" required></div>
          <div><label>City</label><input name="city" placeholder="London" value="London" required></div>
          <div><label>Postcode / ZIP</label><input name="postcode" class="mono" placeholder="EC2N 4AH" value="EC2N 4AH" required></div>
          <div><label>Country</label>
            <select name="country">
              <option value="United Kingdom">United Kingdom</option>
              <option value="European Union">European Union</option>
              <option value="United States">United States</option>
            </select>
          </div>
        </div>

        <h2 style="margin-top:24px">3. Payout Bank Account (Encrypted &amp; BEC-Protected)</h2>
        <div class="grid">
          <div><label>Settlement Rail</label>
            <select name="rail" id="rail-select">
              <option value="uk_bacs">UK BACS / Faster Payments (GBP)</option>
              <option value="sepa_iban">EU / International SEPA IBAN (EUR)</option>
              <option value="us_ach">US ACH Direct Deposit (USD)</option>
            </select>
          </div>
          <div><label>Bank Name</label><input name="bankName" value="Barclays Bank PLC" required></div>
          <div class="rail-uk"><label>UK Sort Code</label><input name="sortCode" class="mono" value="20-45-12" placeholder="20-45-12"></div>
          <div class="rail-uk"><label>UK Account Number (8 digits)</label><input name="accountNumberUk" class="mono" value="48294999" placeholder="12345678"></div>
          <div class="rail-sepa hidden"><label>IBAN (ISO 13616 Mod-97 Validated)</label><input name="iban" class="mono" value="DE89370400440532013000"></div>
          <div class="rail-sepa hidden"><label>BIC / SWIFT</label><input name="bic" class="mono" value="COBADEFFXXX"></div>
          <div class="rail-us hidden"><label>US ABA Routing (9 digits)</label><input name="routingNumber" class="mono" value="021000021"></div>
          <div class="rail-us hidden"><label>US Account Number</label><input name="accountNumberUs" class="mono" value="987654321"></div>
        </div>

        <button type="submit" class="btn">Complete Onboarding &amp; Activate Account</button>
        <div id="result" class="msg"></div>
      </form>
      <script>
        const railSel = document.getElementById('rail-select');
        const toggleRail = () => {
          const r = railSel.value;
          document.querySelectorAll('.rail-uk').forEach(el => el.classList.toggle('hidden', r !== 'uk_bacs'));
          document.querySelectorAll('.rail-sepa').forEach(el => el.classList.toggle('hidden', r !== 'sepa_iban'));
          document.querySelectorAll('.rail-us').forEach(el => el.classList.toggle('hidden', r !== 'us_ach'));
        };
        railSel.addEventListener('change', toggleRail);
        toggleRail();

        document.getElementById('onboard-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const rail = fd.get('rail');
          const body = {
            otpCode: fd.get('otpCode'),
            legalName: fd.get('legalName'),
            address: { line1: fd.get('line1'), city: fd.get('city'), postcode: fd.get('postcode'), country: fd.get('country') },
            rail,
            bankName: fd.get('bankName'),
            sortCode: fd.get('sortCode'),
            iban: fd.get('iban'),
            bic: fd.get('bic'),
            routingNumber: fd.get('routingNumber'),
            accountNumber: rail === 'uk_bacs' ? fd.get('accountNumberUk') : fd.get('accountNumberUs')
          };
          const box = document.getElementById('result');
          const res = await fetch('/api/onboard/${esc(invite.token)}/complete', {
            method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
          });
          const data = await res.json();
          if (res.ok) {
            box.className = 'msg ok';
            box.innerHTML = '<strong>Onboarding Complete!</strong> Address saved and payout rail <strong>' + data.bankProfile.maskedSummary + '</strong> registered.<br><a href="/?actorId=' + encodeURIComponent(data.user.id) + '" class="btn-link">Launch My claimIT Workspace &rarr;</a>';
          } else {
            box.className = 'msg err';
            box.textContent = data.error || 'Onboarding failed.';
          }
        });
      </script>
    `}
  </div>
</body>
</html>`;
}
