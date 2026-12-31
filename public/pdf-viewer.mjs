// claimIT Built-in Interactive PDF Viewer (Self-Hosted PDF.js Canvas Renderer)
// Supports HiDPI page rendering, Page X of N navigation, Zoom (- / + / Fit), Rotate 90°,
// Receipt bookmark jump pills, PDF View vs. OCR Text toggle, Print & Download.
// Zero external CDN required — served natively from /vendor/pdfjs/ on the Fly.io Sprite.

let pdfjsPromise = null;

async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('/vendor/pdfjs/pdf.min.mjs').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
      return lib;
    });
  }
  return pdfjsPromise;
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const activeViewers = new WeakMap();

export async function mountPdfViewer(container, {
  pdfUrl,
  claim = null,
  initialPage = 1,
  height = '500px',
  compact = false
} = {}) {
  if (!container || !pdfUrl) return null;

  // Clean up previous viewer on this container if any
  const prev = activeViewers.get(container);
  if (prev?.destroy) prev.destroy();

  const receipts = claim?.receipts || [];
  const pageMap = new Map(claim?.mergedPacket?.pageMapEntries || []);
  const bookmarks = [];
  if (claim?.mergedPacket?.coverPage) {
    bookmarks.push({ label: 'Cover Index', page: 1, range: 'p.1' });
  }
  receipts.forEach((r, idx) => {
    const pm = pageMap.get(r.id);
    bookmarks.push({
      label: `#${idx + 1} ${r.filename.replace(/\.[^.]+$/, '').slice(0, 22)}`,
      page: pm?.startPage || idx + 2,
      range: pm?.rangeLabel || `p.${idx + 2}`
    });
  });

  const ocrHtml = receipts.length
    ? receipts.map((r, i) => `
        <div class="pdfv-ocr-block">
          <div class="pdfv-ocr-head">
            <strong>#${i + 1} ${esc(r.filename)}</strong>
            <span class="mono muted">${esc(r.pdfCreator || r.pdfProducer || 'PDF')} · SHA ${esc((r.sha256 || '').slice(0, 12))}</span>
          </div>
          ${(r.pages || []).map(p => `<pre class="pdfv-ocr-pre">${esc(p.ocrText || '(No text layer)')}</pre>`).join('')}
        </div>
      `).join('')
    : '<p class="muted" style="padding:20px">No OCR text extracted for this packet.</p>';

  container.innerHTML = `
    <div class="pdfv" style="height:${height}">
      <div class="pdfv-bar">
        <div class="pdfv-group">
          <button type="button" class="pdfv-btn" data-pdfv="prev" title="Previous page" aria-label="Previous page">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <span class="pdfv-page-ctrl">
            <input type="number" class="pdfv-page-inp mono" data-pdfv="page-input" value="${initialPage}" min="1" aria-label="Current page">
            <span class="muted">of <strong data-pdfv="page-count">—</strong></span>
          </span>
          <button type="button" class="pdfv-btn" data-pdfv="next" title="Next page" aria-label="Next page">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>

        <div class="pdfv-group">
          <button type="button" class="pdfv-btn" data-pdfv="zoom-out" title="Zoom out" aria-label="Zoom out">&minus;</button>
          <span class="pdfv-zoom mono" data-pdfv="zoom-label">100%</span>
          <button type="button" class="pdfv-btn" data-pdfv="zoom-in" title="Zoom in" aria-label="Zoom in">+</button>
          <button type="button" class="pdfv-btn" data-pdfv="fit" title="Fit width">Fit</button>
          <button type="button" class="pdfv-btn" data-pdfv="rotate" title="Rotate 90°" aria-label="Rotate">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
          </button>
        </div>

        <div class="pdfv-group">
          <div class="pdfv-mode">
            <button type="button" class="pdfv-mode-btn active" data-pdfv="mode-pdf">PDF</button>
            <button type="button" class="pdfv-mode-btn" data-pdfv="mode-ocr">OCR Text</button>
          </div>
          <a class="pdfv-btn" href="${esc(pdfUrl)}" target="_blank" rel="noopener" title="Download / Open PDF">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          </a>
        </div>
      </div>

      ${bookmarks.length > 1 ? `
        <div class="pdfv-bookmarks" data-pdfv="bookmarks">
          ${bookmarks.map(b => `<button type="button" class="pdfv-bm" data-pdfv-jump="${b.page}">${esc(b.label)} <span class="mono">${esc(b.range)}</span></button>`).join('')}
        </div>
      ` : ''}

      <div class="pdfv-stage" data-pdfv="stage">
        <div class="pdfv-loading" data-pdfv="loading">Rendering Evidence Packet PDF…</div>
        <canvas class="pdfv-canvas" data-pdfv="canvas" hidden></canvas>
      </div>
      <div class="pdfv-ocr hidden" data-pdfv="ocr">${ocrHtml}</div>
    </div>
  `;

  const q = (sel) => container.querySelector(`[data-pdfv="${sel}"]`);
  const canvas = q('canvas');
  const stage = q('stage');
  const loadingEl = q('loading');
  const ocrEl = q('ocr');
  const pageInp = q('page-input');
  const pageCountEl = q('page-count');
  const zoomLabel = q('zoom-label');

  let pdfDoc = null;
  let pageNum = Math.max(1, Number(initialPage) || 1);
  let scale = compact ? 0.95 : 1.15;
  let fitWidth = true;
  let rotation = 0;
  let renderTask = null;
  let destroyed = false;

  const updateBookmarkHighlight = () => {
    container.querySelectorAll('.pdfv-bm').forEach(btn => {
      const p = Number(btn.dataset.pdfvJump);
      btn.classList.toggle('active', p === pageNum);
    });
  };

  const renderPage = async () => {
    if (!pdfDoc || destroyed) return;
    pageNum = Math.max(1, Math.min(pageNum, pdfDoc.numPages));
    pageInp.value = String(pageNum);
    pageInp.max = String(pdfDoc.numPages);
    pageCountEl.textContent = String(pdfDoc.numPages);
    updateBookmarkHighlight();

    try {
      if (renderTask) { try { renderTask.cancel(); } catch {} }
      const page = await pdfDoc.getPage(pageNum);
      if (destroyed) return;
      const baseVp = page.getViewport({ scale: 1, rotation });
      if (fitWidth && stage.clientWidth > 60) {
        scale = Math.max(0.5, Math.min(2.2, (stage.clientWidth - 36) / baseVp.width));
      }
      zoomLabel.textContent = `${Math.round(scale * 100)}%`;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale, rotation });
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      loadingEl.hidden = true;
      canvas.hidden = false;

      renderTask = page.render({ canvasContext: ctx, viewport });
      await renderTask.promise;
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') {
        loadingEl.hidden = false;
        loadingEl.textContent = 'Preview unavailable — click Download to open PDF.';
      }
    }
  };

  const controller = {
    jumpToPage(p) {
      pageNum = Number(p) || 1;
      stage.classList.remove('hidden');
      ocrEl.classList.add('hidden');
      q('mode-pdf').classList.add('active');
      q('mode-ocr').classList.remove('active');
      renderPage();
    },
    destroy() {
      destroyed = true;
      if (renderTask) { try { renderTask.cancel(); } catch {} }
      if (pdfDoc) { try { pdfDoc.destroy(); } catch {} }
    }
  };
  activeViewers.set(container, controller);

  container.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pdfv]');
    const jump = e.target.closest('[data-pdfv-jump]');
    if (jump) { controller.jumpToPage(Number(jump.dataset.pdfvJump)); return; }
    if (!btn) return;
    const act = btn.dataset.pdfv;
    if (act === 'prev' && pageNum > 1) { pageNum -= 1; renderPage(); }
    else if (act === 'next' && pdfDoc && pageNum < pdfDoc.numPages) { pageNum += 1; renderPage(); }
    else if (act === 'zoom-in') { fitWidth = false; scale = Math.min(2.6, scale + 0.2); renderPage(); }
    else if (act === 'zoom-out') { fitWidth = false; scale = Math.max(0.45, scale - 0.2); renderPage(); }
    else if (act === 'fit') { fitWidth = true; renderPage(); }
    else if (act === 'rotate') { rotation = (rotation + 90) % 360; renderPage(); }
    else if (act === 'mode-pdf') {
      stage.classList.remove('hidden'); ocrEl.classList.add('hidden');
      q('mode-pdf').classList.add('active'); q('mode-ocr').classList.remove('active');
    } else if (act === 'mode-ocr') {
      stage.classList.add('hidden'); ocrEl.classList.remove('hidden');
      q('mode-ocr').classList.add('active'); q('mode-pdf').classList.remove('active');
    }
  });

  pageInp.addEventListener('change', () => {
    pageNum = Number(pageInp.value) || 1;
    renderPage();
  });

  try {
    const pdfjs = await loadPdfJs();
    const loadingTask = pdfjs.getDocument({ url: pdfUrl, disableAutoFetch: false });
    pdfDoc = await loadingTask.promise;
    if (destroyed) return controller;
    await renderPage();
  } catch {
    if (!destroyed) {
      // Graceful fallback to native browser PDF embed
      stage.innerHTML = `<iframe src="${esc(pdfUrl)}" style="width:100%;height:100%;border:0" title="Evidence Packet PDF"></iframe>`;
    }
  }

  return controller;
}

export function getPdfViewer(container) {
  return activeViewers.get(container) || null;
}
