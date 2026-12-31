// Enterprise Zero-Seat External Guest Portal (Served natively at /guest/:token)
// Clean institutional FinTech design — Warm Alabaster, Deep Charcoal & British Forest Pine.
// Multi-receipt upload & ordering, automatic Cover-Indexed PDF merging, and built-in PDF.js preview.

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderGuestPortalHtml(invite, existingClaim = null, entityName = 'claimIT Organization') {
  if (!invite) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>External Reimbursement Portal</title>
<style>body{font-family:Inter,system-ui,sans-serif;background:#F7F8F6;color:#111827;display:grid;place-items:center;min-height:100vh;margin:0}
.card{background:#fff;border:1px solid #E5E7E3;border-radius:12px;padding:32px;max-width:440px}</style></head>
<body><div class="card"><h2 style="margin:0 0 8px;font-size:18px">Invitation link unavailable</h2><p style="color:#4B5563;font-size:14px">This external reimbursement link is invalid or expired. Please contact your sponsor for a fresh invitation.</p><a href="/" style="color:#0F5132;font-weight:600;font-size:13px">Return to claimIT</a></div></body></html>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(entityName)} — External Visitor Expenses</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root{--bg:#F7F8F6;--surface:#FFFFFF;--ink:#111827;--ink2:#374151;--muted:#6B7280;--line:#E5E7E3;--pine:#0F5132;--pine-hover:#0B3D26;--pine-soft:#ECF5F0;--pine-border:#B8DEC9;--danger:#B42318;--danger-bg:#FEF3F2}
    *{box-sizing:border-box}
    body{margin:0;font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--ink);font-size:14px;line-height:1.5;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
    .topbar{background:var(--surface);border-bottom:1px solid var(--line);padding:14px 24px;position:sticky;top:0;z-index:10}
    .topbar-in{max-width:780px;margin:0 auto;display:flex;justify-content:space-between;align-items:center}
    .brand{font-family:'Plus Jakarta Sans',sans-serif;font-weight:700;font-size:15.5px;display:flex;align-items:center;gap:10px}
    .brand-icon{width:30px;height:30px;border-radius:8px;background:var(--pine);display:grid;place-items:center;color:#fff}
    .tag{font-size:11.5px;font-weight:600;color:var(--pine);background:var(--pine-soft);border:1px solid var(--pine-border);padding:3px 10px;border-radius:99px}
    .wrap{max-width:780px;margin:32px auto 64px;padding:0 20px}
    h1{margin:0;font-family:'Plus Jakarta Sans',sans-serif;font-size:23px;font-weight:700;letter-spacing:-0.025em}
    h2{margin:0 0 14px;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--pine)}
    .sub{margin:5px 0 0;color:var(--muted);font-size:13.5px}
    .meta-bar{display:flex;flex-wrap:wrap;gap:16px;margin-top:16px;padding:12px 16px;background:var(--surface);border:1px solid var(--line);border-radius:10px;font-size:12.5px;color:var(--ink2)}
    .mono{font-family:'IBM Plex Mono',monospace;font-size:12px}
    .card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:24px;margin-top:18px;box-shadow:0 1px 3px rgba(17,24,39,.04)}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    @media(max-width:600px){.grid{grid-template-columns:1fr}}
    label{display:block;font-size:12px;font-weight:600;color:var(--ink2);margin-bottom:5px}
    input,select{width:100%;padding:9px 12px;border:1px solid #D1D5DB;border-radius:8px;font-family:inherit;font-size:13.5px;color:var(--ink);background:#fff}
    input:focus,select:focus{outline:none;border-color:var(--pine);box-shadow:0 0 0 3px rgba(15,81,50,.1)}
    .drop{display:block;border:1.5px dashed var(--pine-border);border-radius:10px;padding:18px;text-align:center;cursor:pointer;background:var(--pine-soft)}
    .drop:hover{border-color:var(--pine)}
    .rcpt-list{margin-top:10px;display:flex;flex-direction:column;gap:6px}
    .rcpt-item{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:#fff;font-size:12.5px}
    .rcpt-btns{display:flex;gap:4px}
    .mini-btn{border:1px solid var(--line);background:#F9FAFB;border-radius:6px;padding:3px 8px;cursor:pointer;font-size:11.5px;font-weight:600;color:var(--ink2)}
    .mini-btn:hover{border-color:var(--pine);color:var(--pine)}
    .attest{display:flex;gap:10px;align-items:flex-start;margin-top:18px;padding:12px 14px;background:#F9FAFB;border:1px solid var(--line);border-radius:8px;font-size:12.5px;color:var(--ink2)}
    .attest input{width:16px;height:16px;margin-top:2px;flex-shrink:0;accent-color:var(--pine)}
    .btn{margin-top:18px;width:100%;padding:11px 16px;border:0;border-radius:8px;background:var(--pine);color:#fff;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer}
    .btn:hover{background:var(--pine-hover)}
    .msg{margin-top:14px;padding:12px 14px;border-radius:8px;font-size:13px;display:none}
    .msg.ok{display:block;background:var(--pine-soft);color:var(--pine);border:1px solid var(--pine-border)}
    .msg.err{display:block;background:var(--danger-bg);color:var(--danger);border:1px solid #FECDCA}
    .hidden{display:none}
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-in">
      <div class="brand">
        <div class="brand-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="m9 12 2 2 4-4"/></svg></div>
        <span>${esc(entityName)}</span>
      </div>
      <span class="tag">External Visitor Portal · Zero-Seat</span>
    </div>
  </header>

  <div class="wrap">
    <h1>${esc(invite.eventName)}</h1>
    <p class="sub">Invited visitor: <strong>${esc(invite.guestName)}</strong> (${esc(invite.guestEmail)}). Upload and order your receipts — claimIT automatically merges them into one Evidence Packet PDF.</p>

    <div class="meta-bar">
      <div>Cost Centre: <strong class="mono">${esc(invite.costCentre)}</strong></div>
      <div>Currency: <strong class="mono">${esc(invite.currency)}</strong></div>
      <div>Status: <strong>${esc(existingClaim ? existingClaim.status : invite.status)}</strong></div>
      <div>Verification Code: <strong class="mono">${esc(invite.otpCode)}</strong></div>
    </div>

    ${existingClaim ? `
      <div class="card">
        <h2>Payout Status Tracker</h2>
        <p style="margin:0 0 8px">Your reimbursement request <strong>${esc(existingClaim.id)}</strong> has been received and routed to your sponsor for approval.</p>
        <p class="sub">Current stage: <strong>${esc(existingClaim.status)}</strong> · Payable reference: <span class="mono">${esc(existingClaim.payableId)}</span></p>
        <p style="margin-top:16px"><a href="/api/claims/${esc(existingClaim.id)}/packet.pdf" target="_blank" style="color:#0F5132;font-weight:600;font-size:13px;margin-right:16px">Download Merged Evidence PDF &nearr;</a><a href="/app" style="color:#111827;font-weight:600;font-size:13px">Return to Workspace</a></p>
      </div>
    ` : `
      <form id="guest-form" class="card">
        <h2>1. Verification &amp; Multi-Receipt Upload (Auto-Merged PDF)</h2>
        <div class="grid">
          <div><label>6-Digit Verification Code (from Email)</label><input name="otpCode" class="mono" value="${esc(invite.otpCode)}" required maxlength="6"></div>
          <div><label>Category</label>
            <select name="category">
              <option value="transport">Rail &amp; Ground Transport</option>
              <option value="flights">Airfare</option>
              <option value="lodging">Hotel &amp; Lodging</option>
              <option value="meals">Meals</option>
            </select>
          </div>
          <div><label>Merchant / Provider</label><input name="merchant" placeholder="e.g., Trainline / Hotel" required></div>
          <div><label>Total Amount (${esc(invite.currency)})</label><input name="amountDecimal" class="mono" placeholder="145.00" required></div>
          <div style="grid-column:1/-1"><label>Business Description</label><input name="description" placeholder="Brief summary of trip or engagement expenses" required></div>
          <div style="grid-column:1/-1">
            <label>Upload &amp; Order Multiple Receipts (PDF / JPG / PNG — No Adobe Acrobat needed)</label>
            <label class="drop">
              <input type="file" id="guest-files" accept=".pdf,image/png,image/jpeg" multiple style="display:none">
              <span style="color:#0F5132;font-weight:600;font-size:13px">Click to select one or more receipt PDFs or photos — reorder below before submitting</span>
            </label>
            <div id="guest-rcpt-list" class="rcpt-list"></div>
          </div>
        </div>

        <h2 style="margin-top:24px">2. Visitor Address &amp; Bank Settlement Details</h2>
        <div class="grid">
          <div><label>Address Line 1</label><input name="addressLine1" placeholder="Street address" required></div>
          <div><label>City &amp; Postcode</label><input name="addressCity" placeholder="City, Postcode" required></div>
          <div><label>Settlement Rail</label>
            <select name="rail" id="rail-select">
              <option value="uk_bacs">UK BACS / Faster Payments</option>
              <option value="sepa_iban">International / SEPA IBAN (ISO 13616 Mod-97)</option>
              <option value="us_ach">US ACH (ABA Checksum)</option>
            </select>
          </div>
          <div><label>Account Holder Legal Name</label><input name="accountHolderName" value="${esc(invite.guestName)}" required></div>
          <div class="rail-uk"><label>UK Sort Code</label><input name="sortCode" class="mono" placeholder="20-45-12"></div>
          <div class="rail-uk"><label>UK Account Number</label><input name="accountNumberUk" class="mono" placeholder="12345678"></div>
          <div class="rail-sepa hidden"><label>IBAN</label><input name="iban" class="mono" placeholder="DE89370400440532013000"></div>
          <div class="rail-sepa hidden"><label>BIC / SWIFT</label><input name="bic" class="mono" placeholder="COBADEFFXXX"></div>
          <div class="rail-us hidden"><label>US ABA Routing (9 digits)</label><input name="routingNumber" class="mono" placeholder="021000021"></div>
          <div class="rail-us hidden"><label>US Account Number</label><input name="accountNumberUs" class="mono" placeholder="987654321"></div>
        </div>

        <label class="attest">
          <input type="checkbox" checked required>
          <span>I confirm that this expenditure has been incurred as a result of ${esc(entityName)} activities only, and that the bank details given are correct and can be used to pay this claim.</span>
        </label>

        <button type="submit" class="btn">Verify OTP, Merge Receipts &amp; Submit Claim</button>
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

        let uploadedFiles = [];
        const renderFiles = () => {
          const el = document.getElementById('guest-rcpt-list');
          el.innerHTML = uploadedFiles.map((f, i) =>
            '<div class="rcpt-item"><span><strong>#' + (i + 1) + '</strong> ' + f.filename + '</span><span class="rcpt-btns">' +
            (i > 0 ? '<button type="button" class="mini-btn" onclick="moveFile(' + i + ',-1)">&uarr;</button>' : '') +
            (i < uploadedFiles.length - 1 ? '<button type="button" class="mini-btn" onclick="moveFile(' + i + ',1)">&darr;</button>' : '') +
            '<button type="button" class="mini-btn" onclick="removeFile(' + i + ')">&times;</button></span></div>'
          ).join('');
        };
        window.moveFile = (idx, dir) => { const t = uploadedFiles[idx]; uploadedFiles.splice(idx, 1); uploadedFiles.splice(idx + dir, 0, t); renderFiles(); };
        window.removeFile = (idx) => { uploadedFiles.splice(idx, 1); renderFiles(); };

        document.getElementById('guest-files').addEventListener('change', async (e) => {
          for (const f of Array.from(e.target.files || [])) {
            const b64 = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.readAsDataURL(f); });
            uploadedFiles.push({ filename: f.name, mimeType: f.type || 'application/pdf', base64Data: b64 });
          }
          renderFiles();
        });

        document.getElementById('guest-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const rail = fd.get('rail');
          const body = {
            otpCode: fd.get('otpCode'), category: fd.get('category'), merchant: fd.get('merchant'),
            amountDecimal: fd.get('amountDecimal'), description: fd.get('description'),
            address: { line1: fd.get('addressLine1'), city: fd.get('addressCity') },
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
            box.innerHTML = '<strong>Reimbursement Submitted &amp; Receipts Merged.</strong> Reference <span class="mono">' + data.claimId + '</span> (' + data.totalFormatted + ') routed to your sponsor. Verified payout rail: ' + data.maskedBank + '. <a href="/api/claims/' + data.claimId + '/packet.pdf" target="_blank" style="color:#0F5132;font-weight:700">Open Merged PDF &nearr;</a>';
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
