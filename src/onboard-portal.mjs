// Enterprise Employee Self-Onboarding Portal (Served natively at /onboard/:token)
// Clean institutional FinTech design — Warm Alabaster, Deep Charcoal & British Forest Pine.
// Lets invited team members verify their OTP, save their Address, and configure Payout Bank Details.

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderEmployeeOnboardHtml(invite, user = null, entityName = 'claimIT Organization') {
  if (!invite) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Employee Onboarding</title>
<style>body{font-family:Inter,system-ui,sans-serif;background:#F7F8F6;color:#111827;display:grid;place-items:center;min-height:100vh;margin:0}
.card{background:#fff;border:1px solid #E5E7E3;border-radius:12px;padding:32px;max-width:440px}</style></head>
<body><div class="card"><h2 style="margin:0 0 8px;font-size:18px">Onboarding invite unavailable</h2><p style="color:#4B5563;font-size:14px">This invitation link is invalid or expired. Ask your Organization Admin to issue a new invite.</p><a href="/" style="color:#0F5132;font-weight:600;font-size:13px">Return to claimIT</a></div></body></html>`;
  }

  const completed = invite.status === 'completed';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Welcome to ${esc(entityName)} — Team Onboarding</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root{--bg:#F7F8F6;--surface:#FFFFFF;--ink:#111827;--ink2:#374151;--muted:#6B7280;--line:#E5E7E3;--pine:#0F5132;--pine-hover:#0B3D26;--pine-soft:#ECF5F0;--pine-border:#B8DEC9;--danger:#B42318;--danger-bg:#FEF3F2}
    *{box-sizing:border-box}
    body{margin:0;font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--ink);font-size:14px;line-height:1.5;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;min-height:100vh}
    .topbar{background:var(--surface);border-bottom:1px solid var(--line);padding:14px 24px;position:sticky;top:0;z-index:10}
    .topbar-in{max-width:740px;margin:0 auto;display:flex;justify-content:space-between;align-items:center}
    .brand{font-family:'Plus Jakarta Sans',sans-serif;font-weight:700;font-size:15.5px;display:flex;align-items:center;gap:10px;letter-spacing:-0.02em}
    .brand-icon{width:30px;height:30px;border-radius:8px;background:var(--pine);display:grid;place-items:center;color:#fff}
    .tag{font-size:11.5px;font-weight:600;color:var(--pine);background:var(--pine-soft);border:1px solid var(--pine-border);padding:3px 10px;border-radius:99px}
    .wrap{max-width:740px;margin:32px auto 64px;padding:0 20px}
    h1{margin:0;font-family:'Plus Jakarta Sans',sans-serif;font-size:23px;font-weight:700;letter-spacing:-0.025em}
    h2{margin:0 0 14px;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--pine)}
    .sub{margin:6px 0 0;color:var(--muted);font-size:14px}
    .meta-bar{display:flex;flex-wrap:wrap;gap:16px;margin-top:16px;padding:12px 16px;background:var(--surface);border:1px solid var(--line);border-radius:10px;font-size:12.5px;color:var(--ink2)}
    .mono{font-family:'IBM Plex Mono',monospace;font-size:12px}
    .card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:24px;margin-top:16px;box-shadow:0 1px 3px rgba(17,24,39,.04)}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    @media(max-width:620px){.grid{grid-template-columns:1fr}}
    label{display:block;font-size:12px;font-weight:600;color:var(--ink2);margin-bottom:5px}
    input,select{width:100%;padding:9px 12px;border:1px solid #D1D5DB;border-radius:8px;font-family:inherit;font-size:13.5px;color:var(--ink);background:#fff}
    input:focus,select:focus{outline:none;border-color:var(--pine);box-shadow:0 0 0 3px rgba(15,81,50,.1)}
    .btn{margin-top:22px;width:100%;padding:11px 18px;border:0;border-radius:8px;background:var(--pine);color:#fff;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;transition:background .15s}
    .btn:hover{background:var(--pine-hover)}
    .btn-link{display:inline-flex;align-items:center;gap:8px;margin-top:14px;padding:10px 18px;border-radius:8px;background:var(--ink);color:#fff;text-decoration:none;font-weight:600;font-size:13.5px}
    .msg{margin-top:16px;padding:14px 16px;border-radius:8px;font-size:13.5px;display:none}
    .msg.ok{display:block;background:var(--pine-soft);color:var(--pine);border:1px solid var(--pine-border)}
    .msg.err{display:block;background:var(--danger-bg);color:var(--danger);border:1px solid #FECDCA}
    .hidden{display:none}
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-in">
      <div class="brand">
        <div class="brand-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="m9 12 2 2 4-4"/></svg>
        </div>
        <span>${esc(entityName)}</span>
      </div>
      <span class="tag">Team Member Onboarding</span>
    </div>
  </header>

  <div class="wrap">
    <h1>Welcome, ${esc(invite.name)}</h1>
    <p class="sub">Complete your reimbursement profile so claims route cleanly and pay straight into your bank account.</p>

    <div class="meta-bar">
      <div>Email: <strong class="mono">${esc(invite.email)}</strong></div>
      <div>Department: <strong>${esc(invite.department)}</strong></div>
      <div>Cost Centre: <strong class="mono">${esc(invite.costCentre)}</strong></div>
      <div>Roles: <strong>${esc((invite.roles || ['employee']).join(', '))}</strong></div>
      <div>Invite Code: <strong class="mono">${esc(invite.otpCode)}</strong></div>
    </div>

    ${completed ? `
      <div class="card">
        <h2>Onboarding Complete</h2>
        <p style="margin:0 0 8px">Your employee profile, reimbursement address, and payout bank rail are active for <strong>${esc(entityName)}</strong>.</p>
        <a href="/app?actorId=${esc(invite.userId)}" class="btn-link">Open Workspace &rarr;</a>
      </div>
    ` : `
      <form id="onboard-form" class="card">
        <h2>1. Confirm Identity &amp; Invite Code</h2>
        <div class="grid">
          <div><label>6-Digit Verification Code</label><input name="otpCode" class="mono" placeholder="Enter 6-digit code" value="${esc(invite.otpCode)}" required maxlength="6"></div>
          <div><label>Legal Full Name (Bank Account Holder)</label><input name="legalName" value="${esc(invite.name)}" required></div>
        </div>

        <h2 style="margin-top:24px">2. Reimbursement Address</h2>
        <div class="grid">
          <div><label>Address Line 1</label><input name="line1" placeholder="Street & building number" required></div>
          <div><label>City</label><input name="city" placeholder="London" required></div>
          <div><label>Postcode / ZIP</label><input name="postcode" class="mono" placeholder="EC2N 4AH" required></div>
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
          <div><label>Bank Name</label><input name="bankName" placeholder="e.g., Barclays Bank PLC" required></div>
          <div class="rail-uk"><label>UK Sort Code</label><input name="sortCode" class="mono" placeholder="20-45-12"></div>
          <div class="rail-uk"><label>UK Account Number (8 digits)</label><input name="accountNumberUk" class="mono" placeholder="12345678"></div>
          <div class="rail-sepa hidden"><label>IBAN (ISO 13616 Mod-97 Validated)</label><input name="iban" class="mono" placeholder="DE89370400440532013000"></div>
          <div class="rail-sepa hidden"><label>BIC / SWIFT</label><input name="bic" class="mono" placeholder="COBADEFFXXX"></div>
          <div class="rail-us hidden"><label>US ABA Routing (9 digits)</label><input name="routingNumber" class="mono" placeholder="021000021"></div>
          <div class="rail-us hidden"><label>US Account Number</label><input name="accountNumberUs" class="mono" placeholder="987654321"></div>
        </div>

        <button type="submit" class="btn">Complete Setup &amp; Activate Account</button>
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
            box.innerHTML = '<strong>Profile Activated.</strong> Address saved and payout rail <strong>' + data.bankProfile.maskedSummary + '</strong> registered.<br><a href="/app?actorId=' + encodeURIComponent(data.user.id) + '" class="btn-link">Open My Workspace &rarr;</a>';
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
