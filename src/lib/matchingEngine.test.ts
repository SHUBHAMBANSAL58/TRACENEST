import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateProductAgainstAllNotices,
  evaluateProductAgainstNotice,
  MATCHING_ALGORITHM_VERSION,
  matchesSerialSpec,
  normalizeIdentifier,
} from './matchingEngine';
import type { Product, RecallNotice } from '../types/tracenest';

const baseProduct: Product = {
  id: 'prod_1',
  ownerId: 'user_1',
  name: 'Precision Pour Electric Kettle 1.0L',
  brand: 'AromaCraft',
  manufacturer: 'AromaCraft Home Appliances',
  category: 'Electrical appliances',
  modelNumber: 'AC-EK100',
  serialNumber: 'AC1420',
  batchNumber: 'BATCH-2025-K09',
  lotNumber: '',
  alertSubscription: true,
  highestMatchStatus: 'no_match',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const baseNotice: RecallNotice = {
  id: 'notice_1',
  noticeCode: 'TEST-2026-01',
  title: 'Kettle Thermal Cutout Notice',
  productName: 'Precision Pour Electric Kettle',
  brand: 'AromaCraft',
  manufacturer: 'AromaCraft Home Appliances',
  category: 'Electrical appliances',
  affectedModels: ['AC-EK100'],
  affectedBatches: ['BATCH-2025-K09'],
  affectedSerialRanges: ['AC1000-AC1850'],
  issuingAuthority: 'BIS',
  publicationDate: '2026-11-18',
  sourceUrl: 'https://www.bis.gov.in/',
  officialDescription: 'Sample notice description for automated test coverage.',
  recommendedAction: 'Unplug and contact service center.',
  status: 'published',
  verificationStatus: 'verified',
  isSeedData: true,
  createdByUid: 'admin_1',
  createdAt: '2026-11-18T00:00:00.000Z',
  updatedAt: '2026-11-18T00:00:00.000Z',
};

test('normalizeIdentifier strips separators and uppercases consistently', () => {
  assert.equal(normalizeIdentifier(' ac-ek 100 '), 'ACEK100');
  assert.equal(normalizeIdentifier('lot_2025/88a'), 'LOT202588A');
  assert.equal(normalizeIdentifier(undefined), '');
});

test('matchesSerialSpec matches exact serials and alphanumeric ranges', () => {
  assert.equal(matchesSerialSpec('AC1420', ['AC1000-AC1850']), 'AC1000-AC1850');
  assert.equal(matchesSerialSpec('AC1999', ['AC1000-AC1850']), null);
  assert.equal(matchesSerialSpec('SN-9901', ['SN9901']), 'SN9901');
});

test('Rule 1 confirms exact batch match when normalized identifiers align', () => {
  const result = evaluateProductAgainstNotice(
    { ...baseProduct, batchNumber: 'batch 2025 k09' },
    baseNotice,
  );
  assert.equal(result.matchStatus, 'confirmed_match');
  assert.equal(result.matchingRule, 'RULE_1_EXACT_BATCH_OR_LOT');
  assert.equal(result.algorithmVersion, MATCHING_ALGORITHM_VERSION);
});

test('Rule 2 returns potential_match when model matches but notice specifies batches and product has no batch', () => {
  const result = evaluateProductAgainstNotice(
    { ...baseProduct, batchNumber: '', lotNumber: '' },
    baseNotice,
  );
  assert.equal(result.matchStatus, 'potential_match');
  assert.equal(result.matchingRule, 'RULE_2_EXACT_MODEL_BATCH_UNCONFIRMED');
});

test('Rule 2 excludes product when model matches but recorded batch is outside affected batches', () => {
  const result = evaluateProductAgainstNotice(
    { ...baseProduct, batchNumber: 'SAFE-BATCH-999' },
    baseNotice,
  );
  assert.equal(result.matchStatus, 'no_match');
  assert.equal(result.matchingRule, 'RULE_2_MODEL_BATCH_EXCLUDED');
});

test('Rule 2 confirms exact model match when notice does not restrict by batch', () => {
  const noticeWithoutBatches: RecallNotice = {
    ...baseNotice,
    affectedBatches: [],
  };
  const result = evaluateProductAgainstNotice(
    { ...baseProduct, batchNumber: '' },
    noticeWithoutBatches,
  );
  assert.equal(result.matchStatus, 'confirmed_match');
  assert.equal(result.matchingRule, 'RULE_2_EXACT_MODEL');
});

test('Rule 3 confirms serial range match when model/batch differ', () => {
  const noticeSerialOnly: RecallNotice = {
    ...baseNotice,
    affectedModels: ['OTHER-MODEL'],
    affectedBatches: [],
    affectedSerialRanges: ['AC1000-AC1850'],
  };
  const result = evaluateProductAgainstNotice(
    { ...baseProduct, batchNumber: '', modelNumber: 'AC-EK200', serialNumber: 'AC1500' },
    noticeSerialOnly,
  );
  assert.equal(result.matchStatus, 'confirmed_match');
  assert.equal(result.matchingRule, 'RULE_3_SERIAL_MATCH_OR_RANGE');
});

test('Rule 4 returns potential_match for matching brand and product family without model/batch match', () => {
  const result = evaluateProductAgainstNotice(
    { ...baseProduct, modelNumber: '', batchNumber: '', serialNumber: '' },
    baseNotice,
  );
  assert.equal(result.matchStatus, 'potential_match');
  assert.equal(result.matchingRule, 'RULE_4_BRAND_PRODUCT_FAMILY');
});

test('Unverified or draft notices are never matched for consumers', () => {
  const draftNotice: RecallNotice = {
    ...baseNotice,
    status: 'draft',
    verificationStatus: 'pending',
  };
  const summary = evaluateProductAgainstAllNotices(baseProduct, [draftNotice]);
  assert.equal(summary.matches.length, 0);
  assert.equal(summary.highestMatchStatus, 'no_match');
});

test('evaluateProductAgainstAllNotices ranks confirmed_match above potential_match', () => {
  const noticePotential: RecallNotice = {
    ...baseNotice,
    id: 'notice_2',
    affectedModels: ['DIFF'],
    affectedBatches: [],
    affectedSerialRanges: [],
  };
  const summary = evaluateProductAgainstAllNotices(baseProduct, [noticePotential, baseNotice]);
  assert.equal(summary.highestMatchStatus, 'confirmed_match');
  assert.equal(summary.matches.length, 2);
});
