// Standalone Zero-Seat External Guest Portal (Served natively from the Fly.io Sprite at /guest/:token)
// Zero external CDN dependencies, SafeLinks-safe 6-digit OTP verification, rail-aware UK BACS / IBAN / US ACH validation.

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderGuestPortalHtml(invite, existingClaim = null) {
  if (!invite) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>claimIT Guest Portal</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;background:#f4f7f5;color:#14211c;display:grid;place-items:center;min-height:100vh;margin:0}
.card{background:#fff;border:1px solid #d5e2db;border-radius:16px;padding:32px;max-width:440px;box-shadow:0 12px 30px rgba(15,45,35,.06)}</style></head>
<body><div class="card"><h2>Invitation Not Found</h2><p>This External Guest reimbursement link is invalid or has expired. Please ask your sponsor for a fresh invitation link.</p><a href="/">Return to claimIT Sprite</a></div></body></html>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>claimIT Sprite — External Guest Portal</title>
  <style>
    :root{--bg:#f4f7f5;--card:#fff;--ink:#13211c;--muted:#4d6359;--accent:#0f6b4e;--accent-2:#0b523c;--line:#d8e4dd;--danger:#b42318;--ok:#0f6b4e}
    *{box-sizing:border-box} body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.5}
    .wrap{max-width:680px;margin:32px auto;padding:0 18px}
    .badge{display:inline-flex;align-items:center;gap:6px;background:#e6f4ee;color:var(--accent);font-weight:600;font-size:12px;padding:5px 11px;border-radius:999px}
    .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:26px;margin-top:14px;box-shadow:0 8px 24px rgba(12,44,33,.05)}
    h1{margin:8px 0 4px;font-size:24px} h2{margin:0 0 12px;font-size:17px}
    p.sub{margin:0;color:var(--muted);font-size:14px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px} @media(max-width:600px){.grid{grid-template-columns:1fr}}
    label{display:block;font-size:12.5px;font-weight:600;color:#273b33;margin-bottom:5px}
    input,select{width:100%;padding:10px 12px;border:1px solid #c5d6cd;border-radius:10px;font-size:14px;background:#fff}
    input:focus,select:focus{outline:2px solid #9bd4be;border-color:var(--accent)}
    .btn{margin-top:18px;width:100%;padding:12px 18px;border:0;border-radius:10px;background:var(--accent);color:#fff;font-size:15px;font-weight:600;cursor:pointer}
    .btn:hover{background:var(--accent-2)}
    .msg{margin-top:14px;padding:12px 14px;border-radius:10px;font-size:14px;display:none}
    .msg.ok{display:block;background:#e7f6ef;color:#0b523c;border:1px solid #a7dfc5}
    .msg.err{display:block;background:#fef3f2;color:var(--danger);border:1px solid #fecdca}
    .meta{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px;font-size:13px;color:var(--muted)}
    .meta span{background:#f1f6f3;padding:4px 10px;border-radius:8px}
    .hidden{display:none}
  </style>
</head>
<body>
  <div class="wrap">
    <span class="badge">claimIT Sprite · Zero-Seat External Guest Portal</span>
    <h1>${esc(invite.eventName)}</h1>
    <p class="sub">Invited guest: <strong>${esc(invite.guestName)}</strong> (${esc(invite.guestEmail)}) · No account required.</p>
    <div class="meta">
      <span>Cost Centre: <strong>${esc(invite.costCentre)}</strong></span>
      <span>Currency: <strong>${esc(invite.currency)}</strong></span>
      <span>Status: <strong>${esc(existingClaim ? existingClaim.status : invite.status)}</strong></span>
      <span>Demo OTP: <strong>${esc(invite.otpCode)}</strong></span>
    </div>

    ${existingClaim ? `
      <div class="card">
        <h2>Live Payout Tracker — ${esc(existingClaim.id)}</h2>
        <p>Your reimbursement request has been received and routed to your sponsor.</p>
        <p><strong>Status:</strong> ${esc(existingClaim.status)} · <strong>Payable Ref:</strong> ${esc(existingClaim.payableId)}</p>
        <p><a href="/">Open claimIT Sprite Command Center</a></p>
      </div>
    ` : `
      <form id="guest-form" class="card">
        <h2>1. Verify Identity & Expense Details</h2>
        <div class="grid">
          <div><label>6-Digit Email OTP Code</label><input name="otpCode" value="${esc(invite.otpCode)}" required maxlength="6"></div>
          <div><label>Expense Category</label>
            <select name="category">
              <option value="transport">Rail / Ground Transport</option>
              <option value="flights">Airfare</option>
              <option value="lodging">Hotel & Lodging</option>
              <option value="meals">Meals</option>
            </select>
          </div>
          <div><label>Merchant / Airline / Hotel</label><input name="merchant" value="Scandinavian Airlines / Heathrow Express" required></div>
          <div><label>Amount (${esc(invite.currency)})</label><input name="amountDecimal" value="285.00" required></div>
          <div style="grid-column:1/-1"><label>Description</label><input name="description" value="Round-trip travel for winter symposium keynote" required></div>
        </div>

        <h2 style="margin-top:22px">2. Bank Payout Details (Validated & Masked Everywhere)</h2>
        <div class="grid">
          <div><label>Payout Rail</label>
            <select name="rail" id="rail-select">
              <option value="sepa_iban">International / SEPA IBAN (ISO 13616 Mod-97)</option>
              <option value="uk_bacs">UK BACS / Faster Payments</option>
              <option value="us_ach">US ACH (ABA Checksum)</option>
            </select>
          </div>
          <div><label>Account Holder Legal Name</label><input name="accountHolderName" value="${esc(invite.guestName)}" required></div>
          <div class="rail-sepa"><label>IBAN</label><input name="iban" value="DE89370400440532013000"></div>
          <div class="rail-sepa"><label>BIC / SWIFT</label><input name="bic" value="COBADEFFXXX"></div>
          <div class="rail-uk hidden"><label>UK Sort Code</label><input name="sortCode" placeholder="20-45-12"></div>
          <div class="rail-uk hidden"><label>UK Account Number</label><input name="accountNumberUk" placeholder="12345678"></div>
          <div class="rail-us hidden"><label>US ABA Routing (9 digits)</label><input name="routingNumber" placeholder="021000021"></div>
          <div class="rail-us hidden"><label>US Account Number</label><input name="accountNumberUs" placeholder="987654321"></div>
        </div>
        <button type="submit" class="btn">Verify OTP & Submit External Reimbursement</button>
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
        document.getElementById('guest-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const rail = fd.get('rail');
          const body = {
            otpCode: fd.get('otpCode'),
            category: fd.get('category'),
            merchant: fd.get('merchant'),
            amountDecimal: fd.get('amountDecimal'),
            description: fd.get('description'),
            rail,
            accountHolderName: fd.get('accountHolderName'),
            iban: fd.get('iban'),
            bic: fd.get('bic'),
            sortCode: fd.get('sortCode'),
            routingNumber: fd.get('routingNumber'),
            accountNumber: rail === 'uk_bacs' ? fd.get('accountNumberUk') : fd.get('accountNumberUs')
          };
          const box = document.getElementById('result');
          const res = await fetch('/api/guests/${esc(invite.token)}/submit', {
            method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
          });
          const data = await res.json();
          if (res.ok) {
            box.className = 'msg ok';
            box.innerHTML = '<strong>Submitted!</strong> Claim <b>' + data.claimId + '</b> (' + data.totalFormatted + ') routed to your sponsor. Bank verified: ' + data.maskedBank + '. <a href="/">Return to claimIT Sprite</a>';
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
