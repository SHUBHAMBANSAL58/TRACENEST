import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCategoryRecallRiskDistribution,
  buildCategoryRecallTrends12Months,
  buildInventoryRiskForecast,
  buildProductRecallTrendsCsv,
  buildProductRecallTrendsOverTime,
  buildRiskForecastCsv,
  buildSupplierPerformanceData,
  computeVaultValuationSummary,
  extractDistinctBatchLots,
  filterVaultProducts,
} from './vaultAnalytics';
import { SEED_RECALL_NOTICES, createDemoProducts } from './seedData';
import type { SupplierIntelligenceNetwork } from '../types/tracenest';

test('computeVaultValuationSummary aggregates replacement and insured values', () => {
  const products = createDemoProducts('demo_1').map((p, idx) => ({
    ...p,
    estimatedReplacementValue: idx === 0 ? '4200' : p.purchasePrice,
    insuredValue: idx === 0 ? '4200' : idx === 1 ? '10000' : '0',
  }));
  const summary = computeVaultValuationSummary(products, '2026-12-10');
  assert.equal(summary.totalReplacementValue, 4200 + 12990 + 1899 + 4590);
  assert.equal(summary.totalInsuredValue, 14200);
  assert.equal(summary.insuredItemCount, 2);
  assert.equal(summary.expiringSoonCount, 1);
  assert.equal(summary.primaryCurrency, 'INR');
});

test('filterVaultProducts supports batch/lot filtering and extraction', () => {
  const products = createDemoProducts('demo_1');
  const lots = extractDistinctBatchLots(products);
  assert.ok(lots.includes('BATCH-2025-K09'));
  assert.ok(lots.includes('AH-2026-B4'));

  const batchMatch = filterVaultProducts(products, { batchLotFilter: 'BATCH-2025-K09' });
  assert.equal(batchMatch.length, 1);
  assert.equal(batchMatch[0].id, 'prod_demo_kettle');

  const missingBatch = filterVaultProducts(products, { batchLotFilter: '__missing__' });
  assert.equal(missingBatch.length, 1);
  assert.equal(missingBatch[0].id, 'prod_demo_powerbank');
});

test('buildCategoryRecallTrends12Months and buildInventoryRiskForecast return bounded series', () => {
  const products = createDemoProducts('demo_1');
  const trends = buildCategoryRecallTrends12Months(SEED_RECALL_NOTICES, products, '2026-12-10');
  assert.equal(trends.length, 12);
  const novPoint = trends.find((t) => t.monthKey === '2026-11');
  assert.ok(novPoint && novPoint.totalNotices >= 3);

  const forecast = buildInventoryRiskForecast(products, SEED_RECALL_NOTICES, '2026-12-10');
  assert.equal(forecast.length, 6);
  assert.equal(forecast[0].expiringWarranties, 2);
  assert.ok(forecast[0].confidenceHigh >= forecast[0].projectedRiskScore);

  const csv = buildRiskForecastCsv(forecast);
  assert.ok(csv.includes('Horizon,Month,Projected Risk Score'));
});

test('buildProductRecallTrendsOverTime tracks published, cumulative, and vault-matched recalls over 6M, 12M, and 24M windows', () => {
  const products = createDemoProducts('demo_1');
  const trends6 = buildProductRecallTrendsOverTime(SEED_RECALL_NOTICES, products, {
    months: 6,
    anchorDateIso: '2026-12-10',
  });
  assert.equal(trends6.length, 6);
  assert.equal(trends6[5].monthKey, '2026-12');
  const nov = trends6.find((pt) => pt.monthKey === '2026-11');
  assert.ok(nov);
  assert.equal(nov.publishedNotices, 3);
  assert.equal(nov.cumulativeNotices, 3);
  assert.equal(nov.confirmedExposure, 1);
  assert.equal(nov.potentialExposure, 1);
  assert.equal(nov.vaultMatchedExposure, 2);
  assert.equal(nov.distinctAuthorities, 2);

  const trends24 = buildProductRecallTrendsOverTime(SEED_RECALL_NOTICES, products, {
    months: 24,
    anchorDateIso: '2026-12-10',
  });
  assert.equal(trends24.length, 24);
  assert.equal(trends24[23].cumulativeNotices, 3);

  const historicalNotices = [
    ...SEED_RECALL_NOTICES,
    {
      ...SEED_RECALL_NOTICES[0],
      id: 'notice_old_2025',
      noticeCode: 'OLD-2025-01',
      publicationDate: '2025-03-10',
    },
  ];
  const withPreWindow = buildProductRecallTrendsOverTime(historicalNotices, products, {
    months: 6,
    anchorDateIso: '2026-12-10',
  });
  assert.equal(withPreWindow[0].cumulativeNotices, 1);
  assert.equal(withPreWindow[5].cumulativeNotices, 4);

  const csv = buildProductRecallTrendsCsv(trends6);
  assert.ok(csv.includes('Month Key,Month Label,Published Notices,Cumulative Notices'));
  assert.ok(csv.includes('2026-11'));
});

test('buildSupplierPerformanceData scores suppliers deterministically', () => {
  const network: SupplierIntelligenceNetwork = {
    totalSuppliers: 2,
    singleSourcePartCount: 1,
    eolOrNrndPartCount: 0,
    unattributedBomCount: 0,
    concentrationAlertCount: 1,
    topConcentrationSupplier: 'Shenzhen Thermal Corp',
    suppliers: [
      {
        supplierKey: 'shenzhen_thermal_corp',
        supplierName: 'Shenzhen Thermal Corp',
        domains: ['hardware_bom'],
        bomPartCount: 4,
        sbomPackageCount: 0,
        productIds: ['prod_demo_kettle'],
        productNames: ['Precision Kettle'],
        singleSourceCount: 1,
        eolOrNrndCount: 0,
        activeMatchCount: 1,
        safetyEcoCount: 1,
        cyberAdvisoryCount: 0,
        concentrationPct: 40,
        riskTier: 'critical',
        mitigationNotes: [],
      },
      {
        supplierKey: 'cleanair_components_ltd',
        supplierName: 'CleanAir Components Ltd',
        domains: ['hardware_bom', 'software_sbom'],
        bomPartCount: 5,
        sbomPackageCount: 2,
        productIds: ['prod_demo_purifier'],
        productNames: ['HEPA Purifier'],
        singleSourceCount: 0,
        eolOrNrndCount: 0,
        activeMatchCount: 0,
        safetyEcoCount: 0,
        cyberAdvisoryCount: 0,
        concentrationPct: 25,
        riskTier: 'nominal',
        mitigationNotes: [],
      },
    ],
  };
  const rows = buildSupplierPerformanceData(network, []);
  assert.equal(rows[0].supplierName, 'Shenzhen Thermal Corp');
  assert.ok(rows[0].resilienceScore < rows[1].resilienceScore);
});

test('buildCategoryRecallRiskDistribution aggregates recall risk counts and share by category', () => {
  const products = createDemoProducts('demo_1');
  const buckets = buildCategoryRecallRiskDistribution(products, SEED_RECALL_NOTICES);
  assert.ok(buckets.length >= 3);

  const appliances = buckets.find((b) => b.category === 'Electrical appliances');
  assert.ok(appliances);
  assert.equal(appliances.confirmedMatches, 1);
  assert.equal(appliances.clearProducts, 2);
  assert.equal(appliances.publishedNotices, 1);
  assert.ok(appliances.riskSharePct > 0);

  const electronics = buckets.find((b) => b.category === 'Electronics');
  assert.ok(electronics);
  assert.equal(electronics.potentialMatches, 1);
  assert.equal(electronics.publishedNotices, 1);

  const food = buckets.find((b) => b.category === 'Food products');
  assert.ok(food);
  assert.equal(food.publishedNotices, 1);

  // Highest risk category should be sorted first
  assert.ok(buckets[0].riskWeight >= buckets[buckets.length - 1].riskWeight);
});

