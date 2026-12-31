// Real PDF Generation, Reordering, Packet Merging & Page-Map Indexing (powered by pdf-lib)
// Runs natively on the Fly.io Sprite (server-side) and in Browser preview.

import { computeDeterministicChecksum } from './export.mjs';

export function reorderStack(items, fromIndex, toIndex) {
  if (!Array.isArray(items) || fromIndex === toIndex) return [...(items ?? [])];
  if (fromIndex < 0 || fromIndex >= items.length || toIndex < 0 || toIndex >= items.length) {
    return [...items];
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function insertStackAt(items, index, newItems) {
  const copy = [...(items ?? [])];
  const clamped = Math.max(0, Math.min(index, copy.length));
  copy.splice(clamped, 0, ...(Array.isArray(newItems) ? newItems : [newItems]));
  return copy;
}

export function computePacketPageMap(items, includeCoverIndex = true) {
  const pageMap = new Map();
  let cursor = includeCoverIndex ? 2 : 1;
  for (const item of items) {
    const count = Math.max(1, Number(item.pageCount || item.pages?.length || 1));
    const startPage = cursor;
    const endPage = cursor + count - 1;
    pageMap.set(item.id, {
      receiptId: item.id,
      filename: item.filename,
      startPage,
      endPage,
      pageCount: count,
      rangeLabel: count === 1 ? `p.${startPage}` : `p.${startPage}-${endPage}`
    });
    cursor += count;
  }
  return {
    totalPages: Math.max(1, cursor - 1),
    coverPage: includeCoverIndex ? 1 : null,
    pageMap
  };
}

function sanitizePdfText(text) {
  return String(text ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u00A3/g, 'GBP ')
    .replace(/\u20AC/g, 'EUR ')
    .replace(/\u00A5/g, 'JPY ')
    .replace(/[^\x20-\x7E\n]/g, ' ');
}

export async function generateReceiptPdfBytes(pdfLib, receipt) {
  const { PDFDocument, StandardFonts, rgb } = pdfLib;
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const pages = receipt.pages?.length
    ? receipt.pages
    : [{ page: 1, label: receipt.filename, ocrText: `Document: ${receipt.filename}` }];

  for (const p of pages) {
    const page = doc.addPage([595.28, 841.89]);
    const { width, height } = page.getSize();

    page.drawRectangle({ x: 0, y: height - 68, width, height: 68, color: rgb(0.95, 0.97, 0.96) });
    page.drawLine({ start: { x: 0, y: height - 68 }, end: { x: width, y: height - 68 }, thickness: 1, color: rgb(0.82, 0.87, 0.84) });

    page.drawText(sanitizePdfText(receipt.filename), {
      x: 42, y: height - 34, size: 14, font: fontBold, color: rgb(0.11, 0.16, 0.14)
    });
    page.drawText(sanitizePdfText(`${p.label ?? ''}  |  Page ${p.page} of ${pages.length}`), {
      x: 42, y: height - 52, size: 9.5, font: fontReg, color: rgb(0.32, 0.4, 0.36)
    });

    const lines = sanitizePdfText(p.ocrText ?? '').split('\n');
    let y = height - 108;
    for (const rawLine of lines) {
      if (y < 72) break;
      const isTotal = /TOTAL|GROSS|REIMBURSABLE|AMOUNT DUE|FARE/i.test(rawLine);
      page.drawText(rawLine.slice(0, 86), {
        x: 46, y,
        size: isTotal ? 11.5 : 10.5,
        font: isTotal ? fontBold : fontMono,
        color: isTotal ? rgb(0.09, 0.36, 0.26) : rgb(0.16, 0.2, 0.18)
      });
      y -= isTotal ? 22 : 17;
    }

    page.drawLine({ start: { x: 42, y: 52 }, end: { x: width - 42, y: 52 }, thickness: 0.75, color: rgb(0.85, 0.88, 0.86) });
    page.drawText(
      sanitizePdfText(`claimIT Sprite Verified Evidence  |  SHA-256: ${(receipt.sha256 ?? '').slice(0, 18)}...  |  Page ${p.page}/${pages.length}`),
      { x: 42, y: 36, size: 8, font: fontReg, color: rgb(0.42, 0.48, 0.45) }
    );
  }
  return doc.save();
}

export async function mergeEvidencePacket(pdfLib, items, options = {}) {
  const {
    claimId = 'CLM-DRAFT',
    claimType = 'expense',
    purpose = 'Expense Claim',
    claimantName = 'Claimant',
    costCentre = '',
    includeCoverIndex = true
  } = options;

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Add at least one receipt or invoice PDF before merging.');
  }

  const { PDFDocument, StandardFonts, rgb } = pdfLib;
  const merged = await PDFDocument.create();
  const fontBold = await merged.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await merged.embedFont(StandardFonts.Helvetica);

  const prepared = [];
  for (const item of items) {
    const bytes = item.pdfBytes ?? item.rawBytes ?? null;
    const isPdf = (item.mediaType === 'application/pdf') || /\.pdf$/i.test(item.filename ?? '');
    const isPng = (item.mediaType === 'image/png') || /\.png$/i.test(item.filename ?? '');
    const isJpg = (item.mediaType === 'image/jpeg') || /\.jpe?g$/i.test(item.filename ?? '');

    if (bytes && isPdf) {
      const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
      prepared.push({ item, kind: 'pdf', srcDoc, pageCount: srcDoc.getPageCount() });
    } else if (bytes && (isPng || isJpg)) {
      prepared.push({ item, kind: isPng ? 'png' : 'jpg', bytes, pageCount: 1 });
    } else {
      const synthBytes = await generateReceiptPdfBytes(pdfLib, item);
      const srcDoc = await PDFDocument.load(synthBytes);
      prepared.push({ item, kind: 'pdf', srcDoc, pageCount: srcDoc.getPageCount() });
    }
  }

  const pageMap = new Map();
  let cursor = includeCoverIndex ? 2 : 1;
  for (const entry of prepared) {
    const startPage = cursor;
    const endPage = cursor + entry.pageCount - 1;
    pageMap.set(entry.item.id, {
      receiptId: entry.item.id,
      filename: entry.item.filename,
      startPage,
      endPage,
      pageCount: entry.pageCount,
      rangeLabel: entry.pageCount === 1 ? `p.${startPage}` : `p.${startPage}-${endPage}`
    });
    cursor += entry.pageCount;
  }
  const totalPages = cursor - 1;

  if (includeCoverIndex) {
    const cover = merged.addPage([595.28, 841.89]);
    const { width, height } = cover.getSize();

    cover.drawRectangle({ x: 0, y: height - 110, width, height: 110, color: rgb(0.09, 0.34, 0.25) });
    cover.drawText('claimIT Sprite  |  Merged Evidence Packet', {
      x: 42, y: height - 48, size: 18, font: fontBold, color: rgb(1, 1, 1)
    });
    const typeLabel = claimType === 'invoice'
      ? 'Vendor / Contractor Invoice Payment Packet'
      : claimType === 'external_expense'
        ? 'External Visitor Expense Packet'
        : 'Employee Expense Reimbursement Packet';
    cover.drawText(sanitizePdfText(`${typeLabel}  -  ${claimId}`), {
      x: 42, y: height - 74, size: 11, font: fontReg, color: rgb(0.86, 0.95, 0.91)
    });
    cover.drawText(sanitizePdfText(`Total Pages: ${totalPages}  |  Included Documents: ${prepared.length}`), {
      x: 42, y: height - 92, size: 9.5, font: fontReg, color: rgb(0.86, 0.95, 0.91)
    });

    let y = height - 148;
    const metaRows = [
      ['Claimant / Vendor:', claimantName],
      ['Purpose / Reference:', purpose],
      ['Cost Centre:', costCentre || 'Unassigned'],
      ['Generated (UTC):', new Date().toISOString().slice(0, 19).replace('T', ' ')]
    ];
    for (const [k, v] of metaRows) {
      cover.drawText(k, { x: 42, y, size: 10, font: fontBold, color: rgb(0.28, 0.34, 0.31) });
      cover.drawText(sanitizePdfText(v).slice(0, 68), { x: 165, y, size: 10, font: fontReg, color: rgb(0.12, 0.16, 0.14) });
      y -= 20;
    }

    y -= 16;
    cover.drawText('Evidence Index (Merged Page Order)', {
      x: 42, y, size: 12, font: fontBold, color: rgb(0.11, 0.16, 0.14)
    });
    y -= 12;
    cover.drawLine({ start: { x: 42, y }, end: { x: width - 42, y }, thickness: 1, color: rgb(0.8, 0.85, 0.82) });
    y -= 20;

    let order = 1;
    for (const entry of prepared) {
      if (y < 64) break;
      const map = pageMap.get(entry.item.id);
      cover.drawText(`${order}.`, { x: 42, y, size: 10, font: fontBold, color: rgb(0.11, 0.36, 0.26) });
      cover.drawText(sanitizePdfText(entry.item.filename).slice(0, 56), {
        x: 64, y, size: 10, font: fontReg, color: rgb(0.12, 0.16, 0.14)
      });
      cover.drawText(sanitizePdfText(`${map.rangeLabel} (${map.pageCount} pg)`), {
        x: width - 145, y, size: 10, font: fontBold, color: rgb(0.11, 0.36, 0.26)
      });
      y -= 22;
      order++;
    }
  }

  for (const entry of prepared) {
    if (entry.kind === 'pdf') {
      const indices = entry.srcDoc.getPageIndices();
      const copied = await merged.copyPages(entry.srcDoc, indices);
      for (const p of copied) merged.addPage(p);
    } else {
      const page = merged.addPage([595.28, 841.89]);
      const img = entry.kind === 'png'
        ? await merged.embedPng(entry.bytes)
        : await merged.embedJpg(entry.bytes);
      const scale = Math.min(515 / img.width, 720 / img.height, 1);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      page.drawText(sanitizePdfText(entry.item.filename), {
        x: 40, y: 808, size: 10, font: fontBold, color: rgb(0.25, 0.3, 0.28)
      });
      page.drawImage(img, {
        x: (595.28 - drawW) / 2,
        y: 785 - drawH,
        width: drawW,
        height: drawH
      });
    }
  }

  const pdfBytes = await merged.save();
  const sample = `${claimId}:${totalPages}:${pdfBytes.length}:${Array.from(pdfBytes.slice(0, 64)).join(',')}`;
  const checksum = computeDeterministicChecksum(sample);

  return {
    filename: `claimIT-Packet-${claimId}.pdf`,
    pdfBytes,
    totalPages,
    coverPage: includeCoverIndex ? 1 : null,
    pageMap,
    checksum
  };
}
