import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoProducts, SEED_RECALL_NOTICES } from './seedData';
import { evaluateVaultScanAndSerial, parseScannedQrOrBarcode } from './vaultScanner';

const PRODUCTS = createDemoProducts('user_demo');

test('parseScannedQrOrBarcode parses GS1 Digital Link URLs, JSON payloads, passport URLs, and GTINs', () => {
  const gs1 = parseScannedQrOrBarcode(
    'https://id.gs1.org/01/08901234560012/21/AC1420?10=BATCH-2025-K09',
  );
  assert.equal(gs1.format, 'gs1_digital_link');
  assert.equal(gs1.barcode, '08901234560012');
  assert.equal(gs1.serialNumber, 'AC1420');
  assert.equal(gs1.batchNumber, 'BATCH-2025-K09');

  const jsonQr = parseScannedQrOrBarcode(
    JSON.stringify({ barcode: '8901234560036', serialNumber: 'VG884210', modelNumber: 'VG-10K-SLIM' }),
  );
  assert.equal(jsonQr.format, 'json_payload');
  assert.equal(jsonQr.barcode, '8901234560036');
  assert.equal(jsonQr.serialNumber, 'VG884210');
  assert.equal(jsonQr.modelNumber, 'VG-10K-SLIM');

  const passport = parseScannedQrOrBarcode('https://tracenest.app/passport/share_kettle_01');
  assert.equal(passport.format, 'tracenest_passport_url');
  assert.equal(passport.passportShareId, 'share_kettle_01');

  const plainGtin = parseScannedQrOrBarcode('8901234560029');
  assert.equal(plainGtin.format, 'gtin_barcode');
  assert.equal(plainGtin.barcode, '8901234560029');
});

test('evaluateVaultScanAndSerial verifies matching serial and detects recall serial range hits', () => {
  const res = evaluateVaultScanAndSerial({
    rawScan: 'https://id.gs1.org/01/08901234560012/21/AC1420?10=BATCH-2025-K09',
    products: PRODUCTS,
    notices: SEED_RECALL_NOTICES,
  });

  assert.equal(res.matches.length, 1);
  assert.equal(res.matches[0].product.id, 'prod_demo_kettle');
  assert.equal(res.matches[0].serialVerification, 'verified_match');
  assert.ok(res.matches[0].serialRecallWarning);
  assert.match(res.matches[0].serialRecallWarning!, /AC1000-AC1850/);
  assert.equal(res.recallSerialNoticeHits.length, 1);
  assert.equal(res.recallSerialNoticeHits[0].notice.noticeCode, 'SEED-BIS-2026-014');
});

test('evaluateVaultScanAndSerial flags serial number mismatches against stored Vault record', () => {
  const res = evaluateVaultScanAndSerial({
    rawScan: '8901234560012',
    serialToVerify: 'AC9999',
    products: PRODUCTS,
    notices: SEED_RECALL_NOTICES,
  });

  assert.equal(res.matches.length, 1);
  assert.equal(res.matches[0].serialVerification, 'serial_mismatch');
  assert.match(res.matches[0].serialVerificationNote, /AC1420/);
  assert.match(res.matches[0].serialVerificationNote, /AC9999/);
  assert.equal(res.recallSerialNoticeHits.length, 0);
});

test('evaluateVaultScanAndSerial looks up items directly by serial number or model', () => {
  const bySerial = evaluateVaultScanAndSerial({
    rawScan: 'AH992014',
    products: PRODUCTS,
    notices: SEED_RECALL_NOTICES,
  });

  assert.equal(bySerial.matches.length, 1);
  assert.equal(bySerial.matches[0].product.id, 'prod_demo_purifier');
  assert.ok(bySerial.matches[0].matchedBy.includes('Serial Number'));
  assert.equal(bySerial.matches[0].serialVerification, 'verified_match');
});
