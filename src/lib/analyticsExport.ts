import { evaluateProductAgainstAllNotices } from './matchingEngine';
import {
  buildCategoryRecallTrends12Months,
  buildInventoryRiskForecast,
  computeVaultValuationSummary,
  type CategoryTrendPoint,
  type RiskForecastPoint,
  type VaultValuationSummary,
} from './vaultAnalytics';
import { formatMatchStatusCsvLabel, sanitizeCsvCell } from './vaultExport';
import { classifyWarrantyExpiryWindow } from './warrantyAlerts';
import type { Product, RecallNotice } from '../types/tracenest';

export interface CategoryAnalyticsBreakdown {
  category: string;
  productCount: number;
  confirmedMatches: number;
  potentialMatches: number;
  noMatches: number;
  sharePct: number;
  replacementValue: number;
  publishedNotices: number;
}

export interface WarrantyAnalyticsBucket {
  bucket: 'Expired' | 'Expiring <=30d' | 'Active' | 'Unrecorded';
  count: number;
  sharePct: number;
}

export interface AuthorityNoticeBreakdown {
  authority: string;
  publishedCount: number;
  seedCount: number;
  latestPublicationDate: string;
}

export interface ProductAnalyticsLedgerRow {
  productId: string;
  name: string;
  brand: string;
  category: string;
  modelNumber: string;
  batchOrLot: string;
  serialNumber: string;
  barcode: string;
  warrantyExpiryDate: string;
  warrantyStanding: string;
  safetyStatusLabel: string;
  matchedNoticeCodes: string[];
}

export interface RecallInventoryAnalyticsReport {
  generatedAt: string;
  referenceDateIso: string;
  summary: {
    totalProducts: number;
    confirmedMatches: number;
    potentialMatches: number;
    clearProducts: number;
    missingIdentifiersCount: number;
    missingWarrantyCount: number;
    expiringSoonCount: number;
    expiredWarrantyCount: number;
    publishedNoticesCount: number;
    seedNoticesCount: number;
    valuation: VaultValuationSummary;
  };
  categories: CategoryAnalyticsBreakdown[];
  warrantyBuckets: WarrantyAnalyticsBucket[];
  authorities: AuthorityNoticeBreakdown[];
  trends12Months: CategoryTrendPoint[];
  riskForecast6Months: RiskForecastPoint[];
  productLedger: ProductAnalyticsLedgerRow[];
  notices: RecallNotice[];
}

export function buildRecallInventoryAnalyticsReport(params: {
  products: Product[];
  notices: RecallNotice[];
  referenceDateIso?: string;
  warrantyReminderDays?: number;
}): RecallInventoryAnalyticsReport {
  const referenceDateIso = params.referenceDateIso || new Date().toISOString().slice(0, 10);
  const warrantyReminderDays = params.warrantyReminderDays ?? 30;
  const products = params.products;
  const publishedNotices = params.notices.filter((n) => n.status === 'published');

  const valuation = computeVaultValuationSummary(products, referenceDateIso);
  const confirmedMatches = products.filter((p) => p.highestMatchStatus === 'confirmed_match').length;
  const potentialMatches = products.filter((p) => p.highestMatchStatus === 'potential_match').length;
  const clearProducts = products.filter((p) => p.highestMatchStatus === 'no_match').length;

  const missingIdentifiersCount = products.filter(
    (p) => !p.modelNumber?.trim() && !p.batchNumber?.trim() && !p.lotNumber?.trim() && !p.serialNumber?.trim(),
  ).length;
  const missingWarrantyCount = products.filter((p) => !p.warrantyExpiryDate?.trim()).length;

  let expiredWarrantyCount = 0;
  let expiringSoonCount = 0;
  let activeWarrantyCount = 0;

  const categoryAccumulator = new Map<string, CategoryAnalyticsBreakdown>();
  const ensureCat = (category: string) => {
    const existing = categoryAccumulator.get(category);
    if (existing) return existing;
    const created: CategoryAnalyticsBreakdown = {
      category,
      productCount: 0,
      confirmedMatches: 0,
      potentialMatches: 0,
      noMatches: 0,
      sharePct: 0,
      replacementValue: 0,
      publishedNotices: 0,
    };
    categoryAccumulator.set(category, created);
    return created;
  };

  const noticeById = new Map(publishedNotices.map((n) => [n.id, n]));
  const productLedger: ProductAnalyticsLedgerRow[] = [];

  for (const product of products) {
    const catRow = ensureCat(product.category);
    catRow.productCount += 1;
    if (product.highestMatchStatus === 'confirmed_match') catRow.confirmedMatches += 1;
    else if (product.highestMatchStatus === 'potential_match') catRow.potentialMatches += 1;
    else catRow.noMatches += 1;

    const rawReplacement = Number.parseFloat(
      String(product.estimatedReplacementValue || product.purchasePrice || '0').replace(/[^0-9.-]/g, ''),
    );
    if (Number.isFinite(rawReplacement) && rawReplacement > 0) {
      catRow.replacementValue += rawReplacement;
    }

    const win = classifyWarrantyExpiryWindow(
      product.warrantyExpiryDate,
      warrantyReminderDays,
      referenceDateIso,
    );
    let warrantyStanding = 'Unrecorded';
    if (!product.warrantyExpiryDate?.trim()) {
      warrantyStanding = 'Unrecorded';
    } else if (win.isExpired) {
      expiredWarrantyCount += 1;
      warrantyStanding = 'Expired';
    } else if (win.isExpiringSoon) {
      expiringSoonCount += 1;
      warrantyStanding = `Expiring in ${win.daysRemaining}d`;
    } else {
      activeWarrantyCount += 1;
      warrantyStanding = 'Active';
    }

    const evalRes = evaluateProductAgainstAllNotices(product, publishedNotices);
    const matchedNoticeCodes = evalRes.matches
      .map((m) => noticeById.get(m.noticeId)?.noticeCode || m.noticeId)
      .filter(Boolean);

    productLedger.push({
      productId: product.id,
      name: product.name,
      brand: product.brand,
      category: product.category,
      modelNumber: product.modelNumber || '',
      batchOrLot: product.batchNumber || product.lotNumber || '',
      serialNumber: product.serialNumber || '',
      barcode: product.barcode || '',
      warrantyExpiryDate: product.warrantyExpiryDate || '',
      warrantyStanding,
      safetyStatusLabel: formatMatchStatusCsvLabel(product.highestMatchStatus),
      matchedNoticeCodes,
    });
  }

  for (const notice of publishedNotices) {
    const catRow = ensureCat(notice.category);
    catRow.publishedNotices += 1;
  }

  const totalProducts = products.length;
  const categories = Array.from(categoryAccumulator.values())
    .map((c) => ({
      ...c,
      replacementValue: Math.round(c.replacementValue * 100) / 100,
      sharePct: totalProducts > 0 ? Math.round((c.productCount / totalProducts) * 100) : 0,
    }))
    .sort((a, b) => b.productCount - a.productCount || b.publishedNotices - a.publishedNotices);

  const pct = (n: number) => (totalProducts > 0 ? Math.round((n / totalProducts) * 100) : 0);
  const warrantyBuckets: WarrantyAnalyticsBucket[] = [
    { bucket: 'Active', count: activeWarrantyCount, sharePct: pct(activeWarrantyCount) },
    { bucket: 'Expiring <=30d', count: expiringSoonCount, sharePct: pct(expiringSoonCount) },
    { bucket: 'Expired', count: expiredWarrantyCount, sharePct: pct(expiredWarrantyCount) },
    { bucket: 'Unrecorded', count: missingWarrantyCount, sharePct: pct(missingWarrantyCount) },
  ];

  const authMap = new Map<string, AuthorityNoticeBreakdown>();
  for (const notice of publishedNotices) {
    const key = notice.issuingAuthority || 'Unspecified Authority';
    const cur = authMap.get(key) || {
      authority: key,
      publishedCount: 0,
      seedCount: 0,
      latestPublicationDate: '',
    };
    cur.publishedCount += 1;
    if (notice.isSeedData) cur.seedCount += 1;
    if (notice.publicationDate > cur.latestPublicationDate) {
      cur.latestPublicationDate = notice.publicationDate;
    }
    authMap.set(key, cur);
  }
  const authorities = Array.from(authMap.values()).sort(
    (a, b) => b.publishedCount - a.publishedCount || a.authority.localeCompare(b.authority),
  );

  return {
    generatedAt: new Date().toISOString(),
    referenceDateIso,
    summary: {
      totalProducts,
      confirmedMatches,
      potentialMatches,
      clearProducts,
      missingIdentifiersCount,
      missingWarrantyCount,
      expiringSoonCount,
      expiredWarrantyCount,
      publishedNoticesCount: publishedNotices.length,
      seedNoticesCount: publishedNotices.filter((n) => n.isSeedData).length,
      valuation,
    },
    categories,
    warrantyBuckets,
    authorities,
    trends12Months: buildCategoryRecallTrends12Months(publishedNotices, products, referenceDateIso),
    riskForecast6Months: buildInventoryRiskForecast(products, publishedNotices, referenceDateIso),
    productLedger,
    notices: publishedNotices,
  };
}

function csvLine(cells: Array<string | number>): string {
  return cells.map((c) => sanitizeCsvCell(c)).join(',');
}

export function buildRecallAndInventoryAnalyticsCsv(
  report: RecallInventoryAnalyticsReport,
  options: { includeBom?: boolean } = {},
): string {
  const lines: string[] = [];

  lines.push(csvLine(['SECTION', 'METRIC_OR_KEY', 'VALUE', 'NOTES_OR_CONTEXT']));
  lines.push(csvLine(['Executive Summary', 'Report Date', report.referenceDateIso, 'TRACENEST Recall & Inventory Analytics']));
  lines.push(csvLine(['Executive Summary', 'Total Tracked Products', report.summary.totalProducts, 'Authorized Vault assets']));
  lines.push(csvLine(['Executive Summary', 'Confirmed Recall Matches', report.summary.confirmedMatches, 'Exact batch, model, or serial matches']));
  lines.push(csvLine(['Executive Summary', 'Potential Recall Matches', report.summary.potentialMatches, 'Brand/category matches awaiting confirmation']));
  lines.push(csvLine(['Executive Summary', 'Clear / No Match Items', report.summary.clearProducts, 'No published notice match detected']));
  lines.push(csvLine(['Executive Summary', 'Missing Identifiers', report.summary.missingIdentifiersCount, 'Products lacking model, batch, and serial']));
  lines.push(csvLine(['Executive Summary', 'Missing Warranty Dates', report.summary.missingWarrantyCount, 'Products without recorded warranty expiry']));
  lines.push(csvLine(['Executive Summary', 'Expiring Warranties (30d)', report.summary.expiringSoonCount, 'Eligible for claim/inspection']));
  lines.push(csvLine(['Executive Summary', 'Expired Warranties', report.summary.expiredWarrantyCount, 'Past recorded warranty expiry date']));
  lines.push(csvLine(['Executive Summary', 'Published Recall Notices', report.summary.publishedNoticesCount, `${report.summary.seedNoticesCount} sample seed notice(s)`]));
  lines.push(
    csvLine([
      'Executive Summary',
      'Estimated Replacement Value',
      `${report.summary.valuation.primaryCurrency} ${report.summary.valuation.totalReplacementValue}`,
      `${report.summary.valuation.insuredCoveragePct}% insured coverage`,
    ]),
  );

  lines.push('');
  lines.push(
    csvLine([
      'Category Analytics',
      'Category',
      'Product Count',
      'Portfolio Share (%)',
      'Confirmed Matches',
      'Potential Matches',
      'No Match',
      'Est. Replacement Value',
      'Published Recall Notices',
    ]),
  );
  for (const cat of report.categories) {
    lines.push(
      csvLine([
        'Category Analytics',
        cat.category,
        cat.productCount,
        cat.sharePct,
        cat.confirmedMatches,
        cat.potentialMatches,
        cat.noMatches,
        cat.replacementValue,
        cat.publishedNotices,
      ]),
    );
  }

  lines.push('');
  lines.push(csvLine(['Warranty Analytics', 'Status Bucket', 'Product Count', 'Share (%)']));
  for (const bucket of report.warrantyBuckets) {
    lines.push(csvLine(['Warranty Analytics', bucket.bucket, bucket.count, bucket.sharePct]));
  }

  lines.push('');
  lines.push(
    csvLine([
      'Authority Analytics',
      'Issuing Authority',
      'Published Notices',
      'Sample Seed Notices',
      'Latest Publication Date',
    ]),
  );
  for (const auth of report.authorities) {
    lines.push(
      csvLine([
        'Authority Analytics',
        auth.authority,
        auth.publishedCount,
        auth.seedCount,
        auth.latestPublicationDate || 'N/A',
      ]),
    );
  }

  lines.push('');
  lines.push(
    csvLine([
      'Product Safety Ledger',
      'Product ID',
      'Product Name',
      'Brand',
      'Category',
      'Model Number',
      'Batch / Lot',
      'Serial Number',
      'Barcode / GTIN',
      'Warranty Expiry',
      'Warranty Standing',
      'Recall Safety Status',
      'Matched Notice Codes',
    ]),
  );
  for (const row of report.productLedger) {
    lines.push(
      csvLine([
        'Product Safety Ledger',
        row.productId,
        row.name,
        row.brand,
        row.category,
        row.modelNumber,
        row.batchOrLot,
        row.serialNumber,
        row.barcode,
        row.warrantyExpiryDate,
        row.warrantyStanding,
        row.safetyStatusLabel,
        row.matchedNoticeCodes.join('; '),
      ]),
    );
  }

  lines.push('');
  lines.push(
    csvLine([
      'Published Notices',
      'Notice Code',
      'Title',
      'Brand',
      'Category',
      'Affected Models',
      'Affected Batches',
      'Affected Serial Ranges',
      'Issuing Authority',
      'Publication Date',
      'Sample Seed',
    ]),
  );
  for (const n of report.notices) {
    lines.push(
      csvLine([
        'Published Notices',
        n.noticeCode,
        n.title,
        n.brand,
        n.category,
        n.affectedModels.join('; '),
        n.affectedBatches.join('; '),
        n.affectedSerialRanges.join('; '),
        n.issuingAuthority,
        n.publicationDate,
        n.isSeedData ? 'Yes' : 'No',
      ]),
    );
  }

  const csv = lines.join('\r\n');
  return options.includeBom ? `\uFEFF${csv}` : csv;
}

export function formatAnalyticsCsvFilename(prefix = 'tracenest-recall-inventory-analytics', date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${prefix}-${yyyy}-${mm}-${dd}.csv`;
}

export function triggerAnalyticsCsvDownload(
  report: RecallInventoryAnalyticsReport,
  filename?: string,
): { filename: string; rowCount: number; noticeCount: number; csv: string } {
  const resolvedName = filename || formatAnalyticsCsvFilename();
  const csv = buildRecallAndInventoryAnalyticsCsv(report, { includeBom: true });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', resolvedName);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return {
    filename: resolvedName,
    rowCount: report.productLedger.length,
    noticeCount: report.notices.length,
    csv,
  };
}
