import type {
  EngineeringChangeOrder,
  Product,
  ProductCategory,
  RecallNotice,
  SupplierIntelligenceNetwork,
} from '../types/tracenest';
import { evaluateProductAgainstNotice } from './matchingEngine';
import { sortVaultProducts, type VaultSortKey } from './omegaVisuals';
import { classifyWarrantyExpiryWindow } from './warrantyAlerts';

export function parseCurrencyNumeric(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (!cleaned) return 0;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export interface VaultValuationSummary {
  totalReplacementValue: number;
  totalInsuredValue: number;
  totalPurchaseCost: number;
  insuredCoveragePct: number;
  primaryCurrency: string;
  valuedItemCount: number;
  insuredItemCount: number;
  expiringSoonCount: number;
}

export function computeVaultValuationSummary(
  products: Product[],
  referenceDateIso = new Date().toISOString().slice(0, 10),
): VaultValuationSummary {
  let totalReplacementValue = 0;
  let totalInsuredValue = 0;
  let totalPurchaseCost = 0;
  let valuedItemCount = 0;
  let insuredItemCount = 0;
  let expiringSoonCount = 0;
  const currencyCounts = new Map<string, number>();

  for (const p of products) {
    const cur = (p.currency || 'INR').toUpperCase();
    currencyCounts.set(cur, (currencyCounts.get(cur) || 0) + 1);

    const purchaseVal = parseCurrencyNumeric(p.purchasePrice);
    const replacementVal = parseCurrencyNumeric(p.estimatedReplacementValue) || purchaseVal;
    const insuredVal = parseCurrencyNumeric(p.insuredValue);

    totalPurchaseCost += purchaseVal;
    totalReplacementValue += replacementVal;
    totalInsuredValue += insuredVal;
    if (replacementVal > 0) valuedItemCount += 1;
    if (insuredVal > 0) insuredItemCount += 1;

    if (classifyWarrantyExpiryWindow(p.warrantyExpiryDate, 30, referenceDateIso).isExpiringSoon) {
      expiringSoonCount += 1;
    }
  }

  let primaryCurrency = 'INR';
  let bestCount = 0;
  for (const [cur, count] of currencyCounts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      primaryCurrency = cur;
    }
  }

  const insuredCoveragePct =
    totalReplacementValue > 0
      ? Math.min(100, Math.round((totalInsuredValue / totalReplacementValue) * 100))
      : 0;

  return {
    totalReplacementValue: Math.round(totalReplacementValue * 100) / 100,
    totalInsuredValue: Math.round(totalInsuredValue * 100) / 100,
    totalPurchaseCost: Math.round(totalPurchaseCost * 100) / 100,
    insuredCoveragePct,
    primaryCurrency,
    valuedItemCount,
    insuredItemCount,
    expiringSoonCount,
  };
}

export interface VaultFilterCriteria {
  searchQuery?: string;
  categoryFilter?: string;
  collectionFilter?: string;
  statusFilter?: string;
  batchLotFilter?: string;
  sortKey?: VaultSortKey;
}

export function extractDistinctBatchLots(products: Product[]): string[] {
  const seen = new Set<string>();
  for (const p of products) {
    if (p.batchNumber?.trim()) seen.add(p.batchNumber.trim());
    if (p.lotNumber?.trim()) seen.add(p.lotNumber.trim());
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

export function filterVaultProducts(products: Product[], criteria: VaultFilterCriteria): Product[] {
  const search = (criteria.searchQuery || '').trim().toLowerCase();
  const batchQuery = (criteria.batchLotFilter || '').trim().toLowerCase();
  const cat = criteria.categoryFilter || 'all';
  const col = criteria.collectionFilter || 'all';
  const status = criteria.statusFilter || 'all';

  const base = products.filter((p) => {
    if (cat !== 'all' && p.category !== cat) return false;
    if (col !== 'all' && (p.collectionName || 'Unassigned') !== col) return false;
    if (status !== 'all' && p.highestMatchStatus !== status) return false;

    if (batchQuery && batchQuery !== 'all') {
      if (batchQuery === '__missing__') {
        if (p.batchNumber?.trim() || p.lotNumber?.trim()) return false;
      } else {
        const b = (p.batchNumber || '').trim().toLowerCase();
        const l = (p.lotNumber || '').trim().toLowerCase();
        if (!b.includes(batchQuery) && !l.includes(batchQuery)) return false;
      }
    }

    if (!search) return true;
    return [
      p.name,
      p.brand,
      p.manufacturer,
      p.modelNumber,
      p.serialNumber,
      p.batchNumber,
      p.lotNumber,
      p.barcode,
      p.collectionName,
      p.roomLocation,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(search);
  });

  return sortVaultProducts(base, criteria.sortKey || 'newest');
}

export interface CategoryTrendPoint {
  monthKey: string;
  monthLabel: string;
  appliances: number;
  electronics: number;
  foodAndCare: number;
  other: number;
  totalNotices: number;
  riskIndex: number;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function bucketCategory(cat: string): 'appliances' | 'electronics' | 'foodAndCare' | 'other' {
  const lower = cat.toLowerCase();
  if (lower.includes('appliance')) return 'appliances';
  if (lower.includes('electronic')) return 'electronics';
  if (lower.includes('food') || lower.includes('personal care')) return 'foodAndCare';
  return 'other';
}

export function buildCategoryRecallTrends12Months(
  notices: RecallNotice[],
  products: Product[],
  anchorDateIso = new Date().toISOString().slice(0, 10),
): CategoryTrendPoint[] {
  const parsedAnchor = Date.parse(`${anchorDateIso.slice(0, 10)}T00:00:00.000Z`);
  const anchor = Number.isNaN(parsedAnchor) ? new Date() : new Date(parsedAnchor);
  const startYear = anchor.getUTCFullYear();
  const startMonth = anchor.getUTCMonth();

  const buckets: CategoryTrendPoint[] = [];
  for (let offset = 11; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(startYear, startMonth - offset, 1));
    const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = `${MONTH_NAMES[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;
    buckets.push({
      monthKey: ym,
      monthLabel: label,
      appliances: 0,
      electronics: 0,
      foodAndCare: 0,
      other: 0,
      totalNotices: 0,
      riskIndex: 0,
    });
  }

  const bucketMap = new Map(buckets.map((b) => [b.monthKey, b]));
  const published = notices.filter((n) => n.status === 'published' || n.verificationStatus === 'verified');

  for (const n of published) {
    const ym = (n.publicationDate || n.createdAt || '').slice(0, 7);
    const point = bucketMap.get(ym);
    if (!point) continue;
    const key = bucketCategory(n.category);
    point[key] += 1;
    point.totalNotices += 1;
  }

  // Weight each month's exposure score using vault product distribution + verified notice density
  const catWeights: Record<'appliances' | 'electronics' | 'foodAndCare' | 'other', number> = {
    appliances: 1,
    electronics: 1,
    foodAndCare: 1,
    other: 1,
  };
  for (const p of products) {
    catWeights[bucketCategory(p.category)] += p.highestMatchStatus === 'confirmed_match' ? 3 : 1;
  }

  buckets.forEach((b, idx) => {
    const noticeScore =
      b.appliances * (8 + catWeights.appliances * 2) +
      b.electronics * (7 + catWeights.electronics * 2) +
      b.foodAndCare * (6 + catWeights.foodAndCare * 2) +
      b.other * (5 + catWeights.other);
    const baseline = Math.round((catWeights.appliances + catWeights.electronics) * 1.4 + (idx % 3));
    b.riskIndex = Math.min(100, baseline + noticeScore);
  });

  return buckets;
}

export interface ProductRecallTimeTrendPoint {
  monthKey: string;
  monthLabel: string;
  publishedNotices: number;
  cumulativeNotices: number;
  confirmedExposure: number;
  potentialExposure: number;
  vaultMatchedExposure: number;
  distinctAuthorities: number;
}

export function buildProductRecallTrendsOverTime(
  notices: RecallNotice[],
  products: Product[],
  options: { months?: 6 | 12 | 24; anchorDateIso?: string } = {},
): ProductRecallTimeTrendPoint[] {
  const months = options.months ?? 12;
  const anchorDateIso = options.anchorDateIso || new Date().toISOString().slice(0, 10);
  const parsedAnchor = Date.parse(`${anchorDateIso.slice(0, 10)}T00:00:00.000Z`);
  const anchor = Number.isNaN(parsedAnchor) ? new Date() : new Date(parsedAnchor);
  const startYear = anchor.getUTCFullYear();
  const startMonth = anchor.getUTCMonth();

  const buckets: ProductRecallTimeTrendPoint[] = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(startYear, startMonth - offset, 1));
    const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = `${MONTH_NAMES[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;
    buckets.push({
      monthKey: ym,
      monthLabel: label,
      publishedNotices: 0,
      cumulativeNotices: 0,
      confirmedExposure: 0,
      potentialExposure: 0,
      vaultMatchedExposure: 0,
      distinctAuthorities: 0,
    });
  }

  if (buckets.length === 0) return buckets;

  const firstMonthKey = buckets[0].monthKey;
  const noticesByMonth = new Map<string, RecallNotice[]>();
  const published = notices.filter((n) => n.status === 'published' || n.verificationStatus === 'verified');

  let preWindowCount = 0;
  for (const notice of published) {
    const ym = (notice.publicationDate || notice.createdAt || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    if (ym < firstMonthKey) {
      preWindowCount += 1;
      continue;
    }
    const existing = noticesByMonth.get(ym);
    if (existing) existing.push(notice);
    else noticesByMonth.set(ym, [notice]);
  }

  let runningCumulative = preWindowCount;
  for (const bucket of buckets) {
    const monthNotices = noticesByMonth.get(bucket.monthKey) || [];
    bucket.publishedNotices = monthNotices.length;
    runningCumulative += monthNotices.length;
    bucket.cumulativeNotices = runningCumulative;

    const authoritySet = new Set<string>();
    for (const n of monthNotices) {
      if (n.issuingAuthority?.trim()) {
        authoritySet.add(n.issuingAuthority.trim());
      }
    }
    bucket.distinctAuthorities = authoritySet.size;

    if (monthNotices.length > 0 && products.length > 0) {
      let confirmed = 0;
      let potential = 0;
      for (const product of products) {
        let highestForProduct: 'confirmed_match' | 'potential_match' | null = null;
        for (const notice of monthNotices) {
          const evalResult = evaluateProductAgainstNotice(product, notice);
          if (evalResult.matchStatus === 'confirmed_match') {
            highestForProduct = 'confirmed_match';
            break;
          }
          if (evalResult.matchStatus === 'potential_match') {
            highestForProduct = 'potential_match';
          }
        }
        if (highestForProduct === 'confirmed_match') confirmed += 1;
        else if (highestForProduct === 'potential_match') potential += 1;
      }
      bucket.confirmedExposure = confirmed;
      bucket.potentialExposure = potential;
      bucket.vaultMatchedExposure = confirmed + potential;
    }
  }

  return buckets;
}

export function buildProductRecallTrendsCsv(points: ProductRecallTimeTrendPoint[]): string {
  const headers = [
    'Month Key',
    'Month Label',
    'Published Notices',
    'Cumulative Notices',
    'Confirmed Vault Exposure',
    'Potential Vault Exposure',
    'Total Vault Matched Exposure',
    'Distinct Issuing Authorities',
  ];
  const escape = (val: string | number) => {
    const str = String(val);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = points.map((pt) =>
    [
      pt.monthKey,
      pt.monthLabel,
      pt.publishedNotices,
      pt.cumulativeNotices,
      pt.confirmedExposure,
      pt.potentialExposure,
      pt.vaultMatchedExposure,
      pt.distinctAuthorities,
    ]
      .map(escape)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\r\n');
}

export interface RiskForecastPoint {
  horizonLabel: string;
  monthKey: string;
  projectedRiskScore: number;
  confidenceLow: number;
  confidenceHigh: number;
  expiringWarranties: number;
  mitigationTarget: number;
  topDriver: string;
}

export function buildInventoryRiskForecast(
  products: Product[],
  notices: RecallNotice[],
  anchorDateIso = new Date().toISOString().slice(0, 10),
): RiskForecastPoint[] {
  const parsedAnchor = Date.parse(`${anchorDateIso.slice(0, 10)}T00:00:00.000Z`);
  const anchor = Number.isNaN(parsedAnchor) ? new Date() : new Date(parsedAnchor);
  const startYear = anchor.getUTCFullYear();
  const startMonth = anchor.getUTCMonth();

  const confirmedCount = products.filter((p) => p.highestMatchStatus === 'confirmed_match').length;
  const potentialCount = products.filter((p) => p.highestMatchStatus === 'potential_match').length;
  const missingBatchCount = products.filter((p) => !p.batchNumber?.trim() && !p.lotNumber?.trim()).length;
  const activeNoticesCount = notices.filter((n) => n.status === 'published').length;

  const baseRisk = Math.min(
    88,
    Math.max(
      14,
      confirmedCount * 22 + potentialCount * 11 + missingBatchCount * 6 + activeNoticesCount * 3,
    ),
  );

  const points: RiskForecastPoint[] = [];
  for (let i = 0; i < 6; i += 1) {
    const d = new Date(Date.UTC(startYear, startMonth + i, 1));
    const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label =
      i === 0 ? 'Current' : `${MONTH_NAMES[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;

    const expiringInHorizon = products.filter((p) => {
      if (!p.warrantyExpiryDate) return false;
      return p.warrantyExpiryDate.slice(0, 7) === ym;
    }).length;

    const trendDelta = Math.round(i * 2.4 + expiringInHorizon * 5.5 - (i > 3 ? 2 : 0));
    const projectedRiskScore = Math.min(96, Math.max(8, baseRisk + trendDelta));
    const band = 5 + i * 2;

    const topDriver =
      expiringInHorizon > 0
        ? `${expiringInHorizon} warranty expiration(s) in window`
        : confirmedCount > 0
          ? `${confirmedCount} unresolved confirmed recall match(es)`
          : missingBatchCount > 0
            ? `${missingBatchCount} item(s) missing batch/lot trace`
            : 'Baseline regulatory bulletin monitoring';

    points.push({
      horizonLabel: label,
      monthKey: ym,
      projectedRiskScore,
      confidenceLow: Math.max(4, projectedRiskScore - band),
      confidenceHigh: Math.min(100, projectedRiskScore + band),
      expiringWarranties: expiringInHorizon,
      mitigationTarget: Math.max(8, Math.round(projectedRiskScore * (0.72 - i * 0.04))),
      topDriver,
    });
  }

  return points;
}

export function buildRiskForecastCsv(forecast: RiskForecastPoint[]): string {
  const headers = [
    'Horizon',
    'Month',
    'Projected Risk Score',
    'Confidence Low',
    'Confidence High',
    'Mitigation Target',
    'Expiring Warranties',
    'Primary Risk Driver',
  ];
  const escape = (val: string | number) => {
    const str = String(val);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = forecast.map((pt) =>
    [
      pt.horizonLabel,
      pt.monthKey,
      pt.projectedRiskScore,
      pt.confidenceLow,
      pt.confidenceHigh,
      pt.mitigationTarget,
      pt.expiringWarranties,
      pt.topDriver,
    ]
      .map(escape)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\r\n');
}

export interface SupplierPerformanceRow {
  supplierName: string;
  riskTier: string;
  bomParts: number;
  recallMatches: number;
  singleSourceOrEol: number;
  cyberAdvisories: number;
  ecoFrequency: number;
  resilienceScore: number;
}

export function buildSupplierPerformanceData(
  network: SupplierIntelligenceNetwork,
  ecos: EngineeringChangeOrder[],
): SupplierPerformanceRow[] {
  return network.suppliers
    .map((sup) => {
      const supplierLower = sup.supplierName.toLowerCase();
      const linkedEcos = ecos.filter(
        (eco) =>
          eco.title.toLowerCase().includes(supplierLower) ||
          eco.reason.toLowerCase().includes(supplierLower) ||
          sup.productIds.includes(eco.productId),
      ).length;

      const penalty =
        sup.activeMatchCount * 22 +
        sup.singleSourceCount * 10 +
        sup.eolOrNrndCount * 14 +
        sup.cyberAdvisoryCount * 9 +
        sup.safetyEcoCount * 6;
      const resilienceScore = Math.max(15, Math.min(99, 100 - penalty));

      return {
        supplierName: sup.supplierName,
        riskTier: sup.riskTier,
        bomParts: sup.bomPartCount,
        recallMatches: sup.activeMatchCount,
        singleSourceOrEol: sup.singleSourceCount + sup.eolOrNrndCount,
        cyberAdvisories: sup.cyberAdvisoryCount,
        ecoFrequency: Math.max(sup.safetyEcoCount, linkedEcos),
        resilienceScore,
      };
    })
    .sort((a, b) => a.resilienceScore - b.resilienceScore);
}

export function isHighValueAsset(product: Product, threshold = 4000): boolean {
  const rep = parseCurrencyNumeric(product.estimatedReplacementValue);
  const pur = parseCurrencyNumeric(product.purchasePrice);
  const ins = parseCurrencyNumeric(product.insuredValue);
  return Math.max(rep, pur, ins) >= threshold;
}

export const DEFAULT_CATEGORY_LABEL: Record<ProductCategory, string> = {
  Electronics: 'Electronics',
  'Electrical appliances': 'Electrical appliances',
  'Food products': 'Food products',
  'Household products': 'Household products',
  'Personal care': 'Personal care',
  Toys: 'Toys',
  'Automotive products': 'Automotive products',
  'Other categories': 'Other categories',
};

const CATEGORY_SHORT_LABELS: Record<ProductCategory, string> = {
  Electronics: 'Electronics',
  'Electrical appliances': 'Appliances',
  'Food products': 'Food',
  'Household products': 'Household',
  'Personal care': 'Personal Care',
  Toys: 'Toys',
  'Automotive products': 'Automotive',
  'Other categories': 'Other',
};

const ALL_PRODUCT_CATEGORIES: ProductCategory[] = [
  'Electrical appliances',
  'Electronics',
  'Food products',
  'Household products',
  'Personal care',
  'Toys',
  'Automotive products',
  'Other categories',
];

export interface CategoryRecallRiskBucket {
  category: ProductCategory;
  shortLabel: string;
  totalProducts: number;
  confirmedMatches: number;
  potentialMatches: number;
  clearProducts: number;
  publishedNotices: number;
  flaggedCount: number;
  riskWeight: number;
  riskSharePct: number;
}

export function buildCategoryRecallRiskDistribution(
  products: Product[],
  notices: RecallNotice[],
): CategoryRecallRiskBucket[] {
  const publishedNotices = notices.filter((n) => n.status === 'published');
  const rawBuckets = ALL_PRODUCT_CATEGORIES.map((category) => {
    const catProducts = products.filter((p) => p.category === category);
    const catNotices = publishedNotices.filter((n) => n.category === category);
    const confirmedMatches = catProducts.filter((p) => p.highestMatchStatus === 'confirmed_match').length;
    const potentialMatches = catProducts.filter((p) => p.highestMatchStatus === 'potential_match').length;
    const clearProducts = catProducts.length - confirmedMatches - potentialMatches;
    const flaggedCount = confirmedMatches + potentialMatches;
    const riskWeight = confirmedMatches * 35 + potentialMatches * 18 + catNotices.length * 10;

    return {
      category,
      shortLabel: CATEGORY_SHORT_LABELS[category],
      totalProducts: catProducts.length,
      confirmedMatches,
      potentialMatches,
      clearProducts,
      publishedNotices: catNotices.length,
      flaggedCount,
      riskWeight,
      riskSharePct: 0,
    };
  }).filter((b) => b.totalProducts > 0 || b.publishedNotices > 0);

  const totalRiskWeight = rawBuckets.reduce((acc, b) => acc + b.riskWeight, 0);
  return rawBuckets
    .map((b) => ({
      ...b,
      riskSharePct:
        totalRiskWeight > 0 ? Math.round((b.riskWeight / totalRiskWeight) * 100) : 0,
    }))
    .sort(
      (a, b) =>
        b.riskWeight - a.riskWeight ||
        b.totalProducts - a.totalProducts ||
        a.category.localeCompare(b.category),
    );
}

