// Enterprise Zero-Seat External Guest Portal (Served natively at /guest/:token)
// Clean institutional design, 6-digit Email OTP verification, real receipt PDF/photo upload,
// rail-aware UK BACS / ISO 13616 Mod-97 IBAN / US ACH validation, and live payout tracker.

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderGuestPortalHtml(invite, existingClaim = null, entityName = 'Acme Enterprise Research Ltd') {
  if (!invite) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>External Reimbursement Portal</title>
<style>body{font-family:Inter,system-ui,sans-serif;background:#f7f8fa;color:#101828;display:grid;place-items:center;min-height:100vh;margin:0}
.card{background:#fff;border:1px solid #e4e7ec;border-radius:10px;padding:32px;max-width:440px}</style></head>
<body><div class="card"><h2 style="margin:0 0 8px;font-size:18px">Invitation link unavailable</h2><p style="color:#475467;font-size:14px">This external reimbursement link is invalid or expired. Please contact your sponsor for a fresh invitation.</p><a href="/" style="color:#0f172a;font-weight:600;font-size:13px">Return to claimIT</a></div></body></html>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(entityName)} — External Reimbursement Portal</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root{--bg:#f7f8fa;--surface:#ffffff;--ink:#101828;--ink2:#344054;--muted:#667085;--line:#e4e7ec;--navy:#0f172a;--emerald:#047857;--emerald-bg:#ecfdf5;--danger:#b42318;--danger-bg:#fef3f2}
    *{box-sizing:border-box}
    body{margin:0;font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--ink);font-size:14px;line-height:1.5;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
    .topbar{background:var(--surface);border-bottom:1px solid var(--line);padding:14px 24px}
    .topbar-in{max-width:720px;margin:0 auto;display:flex;justify-content:space-between;align-items:center}
    .brand{font-weight:700;font-size:15px;display:flex;align-items:center;gap:8px}
    .tag{font-size:11px;font-weight:600;color:var(--muted);border:1px solid var(--line);padding:3px 8px;border-radius:6px;background:#f9fafb}
    .wrap{max-width:720px;margin:32px auto 64px;padding:0 20px}
    h1{margin:0;font-size:20px;font-weight:600;letter-spacing:-0.02em}
    h2{margin:0 0 14px;font-size:14px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:var(--muted)}
    .sub{margin:4px 0 0;color:var(--muted);font-size:13.5px}
    .meta-bar{display:flex;flex-wrap:wrap;gap:16px;margin-top:14px;padding:12px 16px;background:var(--surface);border:1px solid var(--line);border-radius:8px;font-size:12.5px;color:var(--ink2)}
    .mono{font-family:'IBM Plex Mono',monospace;font-size:12px}
    .card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:24px;margin-top:16px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    @media(max-width:600px){.grid{grid-template-columns:1fr}}
    label{display:block;font-size:12px;font-weight:500;color:var(--ink2);margin-bottom:5px}
    input,select{width:100%;padding:9px 11px;border:1px solid #d0d5dd;border-radius:6px;font-family:inherit;font-size:13.5px;color:var(--ink);background:#fff}
    input:focus,select:focus{outline:none;border-color:var(--navy);box-shadow:0 0 0 3px rgba(15,23,42,.08)}
    .drop{border:1px dashed #cbd5e1;border-radius:8px;padding:18px;text-align:center;cursor:pointer;background:#fcfcfd}
    .drop:hover{border-color:var(--navy);background:#f8fafc}
    .btn{margin-top:20px;width:100%;padding:11px 16px;border:0;border-radius:6px;background:var(--navy);color:#fff;font-family:inherit;font-size:13.5px;font-weight:600;cursor:pointer}
    .btn:hover{background:#1e293b}
    .msg{margin-top:14px;padding:12px 14px;border-radius:6px;font-size:13px;display:none}
    .msg.ok{display:block;background:var(--emerald-bg);color:var(--emerald);border:1px solid #a7f3d0}
    .msg.err{display:block;background:var(--danger-bg);color:var(--danger);border:1px solid #fecdca}
    .hidden{display:none}
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-in">
      <div class="brand">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="m9 12 2 2 4-4"/></svg>
        <span>${esc(entityName)}</span>
      </div>
      <span class="tag">External Guest Portal · Zero-Seat</span>
    </div>
  </header>

  <div class="wrap">
    <h1>${esc(invite.eventName)}</h1>
    <p class="sub">Invited guest: <strong>${esc(invite.guestName)}</strong> (${esc(invite.guestEmail)}). No corporate account is required.</p>

    <div class="meta-bar">
      <div>Cost Centre: <strong class="mono">${esc(invite.costCentre)}</strong></div>
      <div>Currency: <strong class="mono">${esc(invite.currency)}</strong></div>
      <div>Status: <strong>${esc(existingClaim ? existingClaim.status : invite.status)}</strong></div>
      <div>Demo OTP: <strong class="mono">${esc(invite.otpCode)}</strong></div>
    </div>

    ${existingClaim ? `
      <div class="card">
        <h2>Payout Status Tracker</h2>
        <p style="margin:0 0 8px">Your reimbursement request <strong>${esc(existingClaim.id)}</strong> has been received and routed to your sponsor for approval.</p>
        <p class="sub">Current stage: <strong>${esc(existingClaim.status)}</strong> · Payable reference: <span class="mono">${esc(existingClaim.payableId)}</span></p>
        <p style="margin-top:16px"><a href="/" style="color:#0f172a;font-weight:600;font-size:13px">Open claimIT Enterprise Console</a></p>
      </div>
    ` : `
      <form id="guest-form" class="card">
        <h2>1. Verification &amp; Expense Summary</h2>
        <div class="grid">
          <div><label>6-Digit Verification Code (Email OTP)</label><input name="otpCode" class="mono" value="${esc(invite.otpCode)}" required maxlength="6"></div>
          <div><label>Category</label>
            <select name="category">
              <option value="transport">Rail &amp; Ground Transport</option>
              <option value="flights">Airfare</option>
              <option value="lodging">Hotel &amp; Lodging</option>
              <option value="meals">Meals</option>
            </select>
          </div>
          <div><label>Merchant / Provider</label><input name="merchant" value="Scandinavian Airlines / Heathrow Express" required></div>
          <div><label>Amount (${esc(invite.currency)})</label><input name="amountDecimal" class="mono" value="285.00" required></div>
          <div style="grid-column:1/-1"><label>Business Description</label><input name="description" value="Round-trip travel for Winter Symposium keynote" required></div>
          <div style="grid-column:1/-1">
            <label>Receipt Evidence (Optional PDF / JPG / PNG)</label>
            <label class="drop">
              <input type="file" id="guest-file" accept=".pdf,image/png,image/jpeg" style="display:none">
              <span id="guest-file-label" style="color:#475467;font-size:13px">Click to attach receipt PDF or photo (merged automatically into Evidence Packet)</span>
            </label>
          </div>
        </div>

        <h2 style="margin-top:24px">2. Bank Settlement Details (Encrypted &amp; Masked)</h2>
        <div class="grid">
          <div><label>Settlement Rail</label>
            <select name="rail" id="rail-select">
              <option value="sepa_iban">International / SEPA IBAN (ISO 13616 Mod-97)</option>
              <option value="uk_bacs">UK BACS / Faster Payments</option>
              <option value="us_ach">US ACH (ABA Checksum)</option>
            </select>
          </div>
          <div><label>Account Holder Legal Name</label><input name="accountHolderName" value="${esc(invite.guestName)}" required></div>
          <div class="rail-sepa"><label>IBAN</label><input name="iban" class="mono" value="DE89370400440532013000"></div>
          <div class="rail-sepa"><label>BIC / SWIFT</label><input name="bic" class="mono" value="COBADEFFXXX"></div>
          <div class="rail-uk hidden"><label>UK Sort Code</label><input name="sortCode" class="mono" placeholder="20-45-12"></div>
          <div class="rail-uk hidden"><label>UK Account Number</label><input name="accountNumberUk" class="mono" placeholder="12345678"></div>
          <div class="rail-us hidden"><label>US ABA Routing (9 digits)</label><input name="routingNumber" class="mono" placeholder="021000021"></div>
          <div class="rail-us hidden"><label>US Account Number</label><input name="accountNumberUs" class="mono" placeholder="987654321"></div>
        </div>

        <button type="submit" class="btn">Verify OTP &amp; Submit Reimbursement</button>
        <div id="result" class="msg"></div>
      </form>
      <script>
        const railSel = document.getElementById('rail-select');
        const toggleRail = () => {
          const r = railSel.value;
          document.querySelectorAll('.rail-sepa').forEach(el => el.classList.toggle('hidden', r !== 'sepa_iban'));
          document.querySelectorAll('.rail-uk').forEach(el => el.classList.toggle('hidden', r !== 'uk_bacs'));
          document.querySelectorAll('.rail-us').forEach(el => el.classList.toggle('hidden', r !== 'us_ach'));
        };
        railSel.addEventListener('change', toggleRail);
        toggleRail();

        let uploadedFiles = [];
        document.getElementById('guest-file').addEventListener('change', async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          document.getElementById('guest-file-label').textContent = 'Attached: ' + f.name;
          const b64 = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.readAsDataURL(f); });
          uploadedFiles = [{ filename: f.name, mimeType: f.type || 'application/pdf', base64Data: b64 }];
        });

        document.getElementById('guest-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const rail = fd.get('rail');
          const body = {
            otpCode: fd.get('otpCode'), category: fd.get('category'), merchant: fd.get('merchant'),
            amountDecimal: fd.get('amountDecimal'), description: fd.get('description'),
            rail, accountHolderName: fd.get('accountHolderName'),
            iban: fd.get('iban'), bic: fd.get('bic'), sortCode: fd.get('sortCode'),
            routingNumber: fd.get('routingNumber'),
            accountNumber: rail === 'uk_bacs' ? fd.get('accountNumberUk') : fd.get('accountNumberUs'),
            files: uploadedFiles
          };
          const box = document.getElementById('result');
          const res = await fetch('/api/guests/${esc(invite.token)}/submit', {
            method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
          });
          const data = await res.json();
          if (res.ok) {
            box.className = 'msg ok';
            box.innerHTML = '<strong>Reimbursement Submitted.</strong> Reference <span class="mono">' + data.claimId + '</span> (' + data.totalFormatted + ') routed to your sponsor. Verified payout rail: ' + data.maskedBank + '.';
          } else {
            box.className = 'msg err';
            box.textContent = data.error || 'Submission failed.';
          }
        });
      </script>
    `}
  </div>
</body>
</html>`;
}
