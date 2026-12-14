import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BULK_IMPORT_SAMPLES,
  detectBulkImportFormat,
  parseBulkImportInput,
} from './bulkImport';
import { createDemoProducts } from './seedData';

test('parseBulkImportInput parses CSV with quoted values, validates GTIN check digits, and flags duplicates', () => {
  const existing = createDemoProducts('usr_test');
  const existingBarcode = existing.find((p) => p.barcode)?.barcode || '8901425009123';

  const csv = [
    'name,brand,category,barcode,modelNumber,batchNumber',
    '"Helios Smart Plug, Gen 2",VoltEdge,Electronics,4006381333931,VE-SP200,B-01',
    `Duplicate Kettle,AromaCraft,Electrical appliances,${existingBarcode},UNIQUE-M9,B-02`,
    'Bad Barcode Item,VoltEdge,Electronics,4006381333939,VE-BAD,B-03',
  ].join('\n');

  const res = parseBulkImportInput(csv, existing);
  assert.equal(res.format, 'csv');
  assert.equal(res.totalRows, 3);
  assert.equal(res.validCount, 1);
  assert.equal(res.duplicateCount, 1);
  assert.equal(res.errorCount, 1);
  assert.equal(res.validDrafts[0].name, 'Helios Smart Plug, Gen 2');
});

test('parseBulkImportInput detects and parses CycloneDX SBOM, SPDX SBOM, and JSON arrays', () => {
  const cdx = parseBulkImportInput(BULK_IMPORT_SAMPLES.cyclonedx, []);
  assert.equal(cdx.format, 'cyclonedx');
  assert.equal(cdx.validCount, 3);
  assert.equal(cdx.errorCount, 0);

  const spdx = parseBulkImportInput(BULK_IMPORT_SAMPLES.spdx, []);
  assert.equal(spdx.format, 'spdx');
  assert.equal(spdx.validCount, 2);

  const jsonInput = JSON.stringify([
    { name: 'Thermal Relay Unit', brand: 'VoltEdge', modelNumber: 'VE-TR10', barcode: '4006381333931' },
    { name: 'Thermal Relay Unit Clone', brand: 'VoltEdge', modelNumber: 'VE-TR10' }, // duplicate brand+model
  ]);
  const jsonRes = parseBulkImportInput(jsonInput, []);
  assert.equal(jsonRes.format, 'json');
  assert.equal(jsonRes.validCount, 1);
  assert.equal(jsonRes.duplicateCount, 1);
});

test('detectBulkImportFormat handles malformed JSON gracefully', () => {
  assert.equal(detectBulkImportFormat('{not valid json'), 'csv');
  const forcedErr = parseBulkImportInput('{not valid json', [], 'json');
  assert.equal(forcedErr.errorCount, 1);
});
