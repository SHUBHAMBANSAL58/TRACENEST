import { jsPDF } from 'jspdf';
import type { WarrantyEvaluation } from './lifecycle';
import type {
  Product,
  ProductLifecycleEvent,
  ProductMatch,
  RecallNotice,
} from '../types/tracenest';
import type { CategoryTrendPoint, RiskForecastPoint } from './vaultAnalytics';
import type { RecallInventoryAnalyticsReport } from './analyticsExport';

export type AveryLayoutId = '5160' | '5163' | '5164';

export interface AveryLabelLayoutSpec {
  id: AveryLayoutId;
  name: string;
  description: string;
  cols: number;
  rows: number;
  pageWidthPt: number; // Letter = 612pt
  pageHeightPt: number; // Letter = 792pt
  marginLeftPt: number;
  marginTopPt: number;
  labelWidthPt: number;
  labelHeightPt: number;
  colGapPt: number;
  rowGapPt: number;
}

// 1 inch = 72 points on standard US Letter (8.5 x 11 in = 612 x 792 pt)
export const AVERY_LABEL_SPECS: Record<AveryLayoutId, AveryLabelLayoutSpec> = {
  '5160': {
    id: '5160',
    name: 'Avery 5160 (Address 1" x 2-5/8")',
    description: '30 labels per sheet (3 × 10) — compact vault SKU & bin QR tags',
    cols: 3,
    rows: 10,
    pageWidthPt: 612,
    pageHeightPt: 792,
    marginLeftPt: 13.5, // 0.1875"
    marginTopPt: 36, // 0.5"
    labelWidthPt: 189, // 2.625"
    labelHeightPt: 72, // 1.0"
    colGapPt: 9, // 0.125"
    rowGapPt: 0,
  },
  '5163': {
    id: '5163',
    name: 'Avery 5163 (Shipping 2" x 4")',
    description: '10 labels per sheet (2 × 5) — asset passport & batch verification stickers',
    cols: 2,
    rows: 5,
    pageWidthPt: 612,
    pageHeightPt: 792,
    marginLeftPt: 11.5, // ~0.16"
    marginTopPt: 36, // 0.5"
    labelWidthPt: 288, // 4.0"
    labelHeightPt: 144, // 2.0"
    colGapPt: 13, // ~0.18"
    rowGapPt: 0,
  },
  '5164': {
    id: '5164',
    name: 'Avery 5164 (Large Asset 3-1/3" x 4")',
    description: '6 labels per sheet (2 × 3) — heavy equipment & warranty dossier QR plates',
    cols: 2,
    rows: 3,
    pageWidthPt: 612,
    pageHeightPt: 792,
    marginLeftPt: 11.5,
    marginTopPt: 36, // 0.5"
    labelWidthPt: 288, // 4.0"
    labelHeightPt: 240, // 3.333"
    colGapPt: 13,
    rowGapPt: 0,
  },
};

export interface LabelSlotCoordinate {
  pageIndex: number;
  col: number;
  row: number;
  xPt: number;
  yPt: number;
  widthPt: number;
  heightPt: number;
}

export function computeAverySlotCoordinate(
  itemIndex: number,
  layoutId: AveryLayoutId,
): LabelSlotCoordinate {
  const spec = AVERY_LABEL_SPECS[layoutId];
  const perPage = spec.cols * spec.rows;
  const pageIndex = Math.floor(itemIndex / perPage);
  const slotInPage = itemIndex % perPage;
  const row = Math.floor(slotInPage / spec.cols);
  const col = slotInPage % spec.cols;

  const xPt = spec.marginLeftPt + col * (spec.labelWidthPt + spec.colGapPt);
  const yPt = spec.marginTopPt + row * (spec.labelHeightPt + spec.rowGapPt);

  return {
    pageIndex,
    col,
    row,
    xPt,
    yPt,
    widthPt: spec.labelWidthPt,
    heightPt: spec.labelHeightPt,
  };
}

export function generateBulkAveryQrPdf(params: {
  products: Product[];
  layoutId: AveryLayoutId;
  qrDataUrls: Record<string, string>;
  filename?: string;
}): { filename: string; pageCount: number; labelCount: number } {
  const { products, layoutId, qrDataUrls } = params;
  const spec = AVERY_LABEL_SPECS[layoutId];
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait' });
  const perPage = spec.cols * spec.rows;
  const totalPages = Math.max(1, Math.ceil(products.length / perPage));

  products.forEach((product, idx) => {
    const slot = computeAverySlotCoordinate(idx, layoutId);
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage('letter', 'portrait');
    }

    // Subtle alignment border for printable die-cut sheets
    doc.setDrawColor(210, 218, 228);
    doc.setLineWidth(0.5);
    doc.roundedRect(slot.xPt + 2, slot.yPt + 2, slot.widthPt - 4, slot.heightPt - 4, 4, 4);

    const padding = layoutId === '5160' ? 6 : 12;
    const qrSize =
      layoutId === '5160'
        ? slot.heightPt - 14
        : layoutId === '5163'
          ? slot.heightPt - 34
          : Math.min(132, slot.heightPt - 48);

    const qrUrl = qrDataUrls[product.id];
    if (qrUrl) {
      doc.addImage(qrUrl, 'PNG', slot.xPt + padding, slot.yPt + padding, qrSize, qrSize);
    }

    const textX = slot.xPt + padding + qrSize + 8;
    const textMaxW = Math.max(50, slot.widthPt - (qrSize + padding * 2 + 8));

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(layoutId === '5160' ? 7.5 : 10);
    const titleLines = doc.splitTextToSize(`${product.brand} · ${product.name}`, textMaxW);
    doc.text(titleLines.slice(0, 2), textX, slot.yPt + padding + 9);

    doc.setFont('courier', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.setFontSize(layoutId === '5160' ? 6.5 : 8);
    const metaLines: string[] = [];
    if (product.modelNumber) metaLines.push(`MOD: ${product.modelNumber}`);
    if (product.batchNumber || product.lotNumber) {
      metaLines.push(`LOT: ${product.batchNumber || product.lotNumber}`);
    }
    if (product.serialNumber && layoutId !== '5160') {
      metaLines.push(`SER: ${product.serialNumber}`);
    }
    if (product.barcode) metaLines.push(`UPC: ${product.barcode}`);
    if (product.warrantyExpiryDate && layoutId !== '5160') {
      metaLines.push(`WAR: ${product.warrantyExpiryDate}`);
    }

    let cursorY = slot.yPt + padding + (layoutId === '5160' ? 25 : 34);
    for (const line of metaLines.slice(0, layoutId === '5160' ? 3 : 5)) {
      doc.text(line.slice(0, 34), textX, cursorY);
      cursorY += layoutId === '5160' ? 8.5 : 12;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(layoutId === '5160' ? 5.5 : 7);
    doc.setTextColor(14, 116, 144);
    doc.text(
      `TRACENEST PASSPORT · ${product.highestMatchStatus.toUpperCase()}`,
      slot.xPt + padding,
      slot.yPt + slot.heightPt - 6,
    );
  });

  const filename = params.filename || `tracenest-avery-${layoutId}-qr-labels.pdf`;
  doc.save(filename);
  return { filename, pageCount: totalPages, labelCount: products.length };
}

export function generateWarrantyClaimDossierPdf(params: {
  product: Product;
  warrantyEval: WarrantyEvaluation;
  matches: ProductMatch[];
  notices: RecallNotice[];
  events: ProductLifecycleEvent[];
}): string {
  const { product, warrantyEval, matches, notices, events } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 44;

  // Header band
  doc.setFillColor(11, 15, 23);
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setTextColor(6, 182, 212);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.text('TRACENEST // PRODUCT SAFETY & WARRANTY CLAIM DOSSIER', 40, 30);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(`${product.brand} ${product.name}`.slice(0, 56), 40, 54);
  doc.setFont('courier', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(`Generated ${new Date().toISOString()} · Passport ID ${product.id}`, 40, 72);

  y = 112;
  const sectionHeading = (title: string) => {
    if (y > 740) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(title, 40, y);
    doc.setDrawColor(203, 213, 225);
    doc.line(40, y + 4, pageWidth - 40, y + 4);
    y += 18;
  };

  const addKv = (label: string, value: string) => {
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 40, y);
    doc.setFont('courier', 'normal');
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(value || 'Not recorded', pageWidth - 220);
    doc.text(wrapped, 185, y);
    y += Math.max(15, wrapped.length * 12);
  };

  sectionHeading('1. Asset Identification & Ownership Provenance');
  addKv('Product Name', product.name);
  addKv('Brand / Manufacturer', `${product.brand}${product.manufacturer ? ` / ${product.manufacturer}` : ''}`);
  addKv('Model Number', product.modelNumber || 'Not specified');
  addKv('Serial Number', product.serialNumber || 'Not specified');
  addKv('Batch / Lot Number', product.batchNumber || product.lotNumber || 'Not specified');
  addKv('SKU / UPC / EAN Barcode', product.barcode || 'Not specified');
  addKv('Purchase Date & Seller', `${product.purchaseDate || 'Unknown'} · ${product.seller || 'Direct / Unspecified'}`);
  addKv(
    'Valuation & Insurance',
    `Purchase: ${product.currency || 'INR'} ${product.purchasePrice || '0'} | Replacement: ${product.currency || 'INR'} ${product.estimatedReplacementValue || product.purchasePrice || '0'} | Insured: ${product.currency || 'INR'} ${product.insuredValue || '0'}`,
  );

  y += 6;
  sectionHeading('2. Manufacturer Warranty Status & Coverage Window');
  addKv('Warranty Provider', product.warrantyProvider || product.brand);
  addKv('Coverage Dates', `${product.warrantyStartDate || 'Purchase date'} -> ${product.warrantyExpiryDate || 'Not set'}`);
  addKv('Current Standing', `${warrantyEval.status.toUpperCase()} · ${warrantyEval.label}`);

  y += 6;
  sectionHeading('3. Active Safety Notices & Recall Exposure');
  if (matches.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(22, 101, 52);
    doc.text('No published safety recall matches detected as of dossier generation.', 40, y);
    y += 18;
  } else {
    for (const m of matches) {
      const notice = notices.find((n) => n.id === m.noticeId);
      addKv('Notice Code & Status', `${notice?.noticeCode || m.noticeId} (${m.matchStatus.toUpperCase()})`);
      addKv('Matched Identifiers', m.matchingIdentifiers.join(', ') || m.matchingRule);
      addKv('Authority Guidance', notice?.recommendedAction || m.evidence);
      y += 4;
    }
  }

  y += 6;
  sectionHeading('4. Chronological Service & Maintenance Evidence');
  if (events.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No service or maintenance history events recorded yet.', 40, y);
  } else {
    for (const ev of events.slice(0, 10)) {
      addKv(`${ev.eventDate} [${ev.stage}]`, `${ev.title} — ${ev.description}`);
    }
  }

  const slug = `${product.brand}-${product.modelNumber || product.id}`
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  const filename = `tracenest-warranty-dossier-${slug}.pdf`;
  doc.save(filename);
  return filename;
}

export function generateRiskForecastPdf(params: {
  forecast: RiskForecastPoint[];
  trends: CategoryTrendPoint[];
  productCount: number;
}): string {
  const { forecast, trends, productCount } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(11, 15, 23);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(6, 182, 212);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.text('TRACENEST // PREDICTIVE INVENTORY RISK FORECAST REPORT', 40, 30);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`6-Month Portfolio Risk & Recall Trend Forecast (${productCount} Assets)`, 40, 54);

  let y = 108;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Predictive Horizon Breakdown (Months 1-6)', 40, y);
  y += 18;

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.text('HORIZON     MONTH     SCORE   BAND        EXPIRING   PRIMARY DRIVER', 40, y);
  doc.line(40, y + 4, pageWidth - 40, y + 4);
  y += 16;

  doc.setFont('courier', 'normal');
  for (const pt of forecast) {
    const line = `${pt.horizonLabel.padEnd(11)} ${pt.monthKey.padEnd(9)} ${String(pt.projectedRiskScore).padStart(3)}/100  ${String(pt.confidenceLow).padStart(2)}-${String(pt.confidenceHigh).padStart(3)}     ${String(pt.expiringWarranties).padStart(3)}        ${pt.topDriver.slice(0, 34)}`;
    doc.text(line, 40, y);
    y += 15;
  }

  y += 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('12-Month Category Recall Frequency Summary', 40, y);
  y += 18;
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.text('MONTH     APPLIANCES   ELECTRONICS   FOOD/CARE   OTHER   TOTAL   RISK IDX', 40, y);
  doc.line(40, y + 4, pageWidth - 40, y + 4);
  y += 16;

  doc.setFont('courier', 'normal');
  for (const t of trends) {
    const row = `${t.monthKey.padEnd(9)} ${String(t.appliances).padStart(6)}       ${String(t.electronics).padStart(7)}       ${String(t.foodAndCare).padStart(6)}      ${String(t.other).padStart(4)}    ${String(t.totalNotices).padStart(4)}     ${String(t.riskIndex).padStart(4)}`;
    doc.text(row, 40, y);
    y += 14;
  }

  const filename = `tracenest-risk-forecast-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
}

export function buildRecallAndInventoryAnalyticsPdfDocument(
  report: RecallInventoryAnalyticsReport,
  filenamePrefix = 'tracenest-recall-inventory-analytics',
): { doc: jsPDF; filename: string; pageCount: number } {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 108;

  // Header band
  doc.setFillColor(11, 15, 23);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setTextColor(6, 182, 212);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.text('TRACENEST // RECALL & INVENTORY ANALYTICS REPORT', 40, 30);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(
    `Portfolio Safety & Inventory Intelligence (${report.summary.totalProducts} Assets · ${report.summary.publishedNoticesCount} Notices)`,
    40,
    53,
  );
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Reference Date: ${report.referenceDateIso} · Generated: ${report.generatedAt}`, 40, 70);

  const ensureSpace = (neededPt: number) => {
    if (y + neededPt > pageHeight - 44) {
      doc.addPage('a4', 'portrait');
      y = 48;
    }
  };

  const sectionHeading = (title: string) => {
    ensureSpace(36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(title, 40, y);
    doc.setDrawColor(203, 213, 225);
    doc.line(40, y + 4, pageWidth - 40, y + 4);
    y += 18;
  };

  sectionHeading('1. Executive Summary & Portfolio Posture');
  const kpiRows: Array<[string, string, string, string]> = [
    [
      'Total Tracked Assets',
      String(report.summary.totalProducts),
      'Published Recall Notices',
      String(report.summary.publishedNoticesCount),
    ],
    [
      'Confirmed Recall Matches',
      String(report.summary.confirmedMatches),
      'Potential Recall Matches',
      String(report.summary.potentialMatches),
    ],
    [
      'Missing Identifiers',
      String(report.summary.missingIdentifiersCount),
      'Missing Warranty Dates',
      String(report.summary.missingWarrantyCount),
    ],
    [
      'Expiring <=30d / Expired',
      `${report.summary.expiringSoonCount} / ${report.summary.expiredWarrantyCount}`,
      'Est. Replacement Value',
      `${report.summary.valuation.primaryCurrency} ${report.summary.valuation.totalReplacementValue.toLocaleString()} (${report.summary.valuation.insuredCoveragePct}% insured)`,
    ],
  ];

  for (const [k1, v1, k2, v2] of kpiRows) {
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k1, 40, y);
    doc.setFont('courier', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(v1, 165, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(k2, 305, y);
    doc.setFont('courier', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(v2.slice(0, 28), 430, y);
    y += 16;
  }

  y += 8;
  sectionHeading('2. Category Inventory & Recall Exposure Breakdown');
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('CATEGORY                 ASSETS   SHARE   CONFIRMED   POTENTIAL   NOTICES   VALUE', 40, y);
  doc.line(40, y + 4, pageWidth - 40, y + 4);
  y += 16;

  doc.setFont('courier', 'normal');
  doc.setTextColor(15, 23, 42);
  if (report.categories.length === 0) {
    doc.text('No category records available.', 40, y);
    y += 16;
  } else {
    for (const cat of report.categories) {
      ensureSpace(16);
      const line = `${cat.category.slice(0, 23).padEnd(24)} ${String(cat.productCount).padStart(4)}   ${String(cat.sharePct).padStart(3)}%   ${String(cat.confirmedMatches).padStart(6)}      ${String(cat.potentialMatches).padStart(6)}      ${String(cat.publishedNotices).padStart(5)}    ${String(Math.round(cat.replacementValue)).padStart(8)}`;
      doc.text(line, 40, y);
      y += 14;
    }
  }

  y += 8;
  sectionHeading('3. Warranty Coverage Distribution & Issuing Authorities');
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  const warrantyLine = report.warrantyBuckets
    .map((b) => `${b.bucket}: ${b.count} (${b.sharePct}%)`)
    .join('   |   ');
  doc.text(doc.splitTextToSize(warrantyLine, pageWidth - 80), 40, y);
  y += 20;

  if (report.authorities.length > 0) {
    doc.setFont('courier', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text('ISSUING AUTHORITY                                      NOTICES   SEED   LATEST DATE', 40, y);
    doc.line(40, y + 4, pageWidth - 40, y + 4);
    y += 15;
    doc.setFont('courier', 'normal');
    doc.setTextColor(15, 23, 42);
    for (const auth of report.authorities) {
      ensureSpace(16);
      doc.text(
        `${auth.authority.slice(0, 52).padEnd(54)} ${String(auth.publishedCount).padStart(4)}    ${String(auth.seedCount).padStart(3)}    ${auth.latestPublicationDate || 'N/A'}`,
        40,
        y,
      );
      y += 14;
    }
  }

  y += 8;
  sectionHeading('4. Product Safety & Identifier Verification Ledger');
  if (report.productLedger.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No products registered in Vault.', 40, y);
    y += 16;
  } else {
    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('PRODUCT / BRAND                MODEL        SERIAL      STATUS        MATCHED NOTICES', 40, y);
    doc.line(40, y + 4, pageWidth - 40, y + 4);
    y += 15;

    doc.setFont('courier', 'normal');
    doc.setTextColor(15, 23, 42);
    for (const row of report.productLedger) {
      ensureSpace(16);
      const label = `${row.brand} ${row.name}`.slice(0, 29).padEnd(30);
      const mod = (row.modelNumber || '—').slice(0, 11).padEnd(12);
      const ser = (row.serialNumber || '—').slice(0, 10).padEnd(11);
      const st = row.safetyStatusLabel.slice(0, 12).padEnd(13);
      const nts = (row.matchedNoticeCodes.join(', ') || 'None').slice(0, 22);
      doc.text(`${label} ${mod} ${ser} ${st} ${nts}`, 40, y);
      y += 14;
    }
  }

  y += 8;
  sectionHeading('5. Published Recall Notice Summary');
  if (report.notices.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No published recall notices matched current filter criteria.', 40, y);
  } else {
    for (const n of report.notices.slice(0, 25)) {
      ensureSpace(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${n.noticeCode} · ${n.brand} · ${n.category} (${n.publicationDate})`, 40, y);
      y += 12;
      doc.setFont('courier', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      const detail = `Models: ${n.affectedModels.join(', ') || '—'} | Batches: ${n.affectedBatches.join(', ') || '—'} | Serials: ${n.affectedSerialRanges.join(', ') || '—'}`;
      const wrapped = doc.splitTextToSize(detail, pageWidth - 80);
      doc.text(wrapped, 40, y);
      y += wrapped.length * 11 + 6;
    }
  }

  const filename = `${filenamePrefix}-${report.referenceDateIso}.pdf`;
  return {
    doc,
    filename,
    pageCount: doc.getNumberOfPages(),
  };
}

export function generateRecallAndInventoryAnalyticsPdf(
  report: RecallInventoryAnalyticsReport,
  filenamePrefix = 'tracenest-recall-inventory-analytics',
): { filename: string; pageCount: number; productCount: number; noticeCount: number } {
  const { doc, filename, pageCount } = buildRecallAndInventoryAnalyticsPdfDocument(report, filenamePrefix);
  doc.save(filename);
  return {
    filename,
    pageCount,
    productCount: report.summary.totalProducts,
    noticeCount: report.summary.publishedNoticesCount,
  };
}

