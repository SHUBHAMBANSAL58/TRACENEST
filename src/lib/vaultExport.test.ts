import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../types/tracenest';
import {
  VAULT_CSV_HEADERS,
  buildVaultCsvContent,
  formatVaultCsvFilename,
  sanitizeCsvCell,
} from './vaultExport';

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'prod_1',
    ownerId: 'user_1',
    name: 'AeroSteam Kettle, "Pro"',
    brand: 'AeroHome',
    manufacturer: 'AeroHome Appliances Ltd.',
    category: 'Electrical appliances',
    collectionName: 'Kitchen',
    roomLocation: 'Kitchen Counter',
    modelNumber: 'AK-900',
    batchNumber: 'B-2025-04',
    lotNumber: 'LOT-88',
    serialNumber: 'SN-12345',
    barcode: '8901234567890',
    purchaseDate: '2025-02-14',
    purchasePrice: '4999',
    currency: 'INR',
    seller: 'RetailMart',
    warrantyProvider: 'AeroCare',
    warrantyStartDate: '2025-02-14',
    warrantyExpiryDate: '2027-02-14',
    alertSubscription: true,
    highestMatchStatus: 'confirmed_match',
    lastCheckedAt: '2026-01-10T10:00:00.000Z',
    createdAt: '2025-02-14T10:00:00.000Z',
    updatedAt: '2026-01-10T10:00:00.000Z',
  },
  {
    id: 'prod_2',
    ownerId: 'user_1',
    name: '=HYPERLINK("https://evil.example","Click")',
    brand: '+Acme',
    category: 'Electronics',
    modelNumber: '-1+2',
    batchNumber: '@SUM(A1)',
    alertSubscription: false,
    highestMatchStatus: 'no_match',
    createdAt: '2025-03-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

describe('vaultExport', () => {
  it('sanitizes formula-injection prefixes and escapes RFC-4180 characters', () => {
    assert.equal(sanitizeCsvCell(undefined), '');
    assert.equal(sanitizeCsvCell(null), '');
    assert.equal(sanitizeCsvCell('Simple Brand'), 'Simple Brand');
    assert.equal(sanitizeCsvCell('a, b'), '"a, b"');
    assert.equal(sanitizeCsvCell('say "hi"'), '"say ""hi"""');
    assert.equal(sanitizeCsvCell('line1\nline2'), '"line1\nline2"');

    // Formula neutralization
    assert.equal(sanitizeCsvCell('=1+1'), "'=1+1");
    assert.equal(sanitizeCsvCell('+cmd|calc'), "'+cmd|calc");
    assert.equal(sanitizeCsvCell('-2+3'), "'-2+3");
    assert.equal(sanitizeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
    assert.equal(sanitizeCsvCell('  =IMPORTXML()'), "'  =IMPORTXML()");
    assert.equal(sanitizeCsvCell('\t=1'), "'\t=1");
  });

  it('produces headers-only CSV when the vault is empty', () => {
    const csv = buildVaultCsvContent([]);
    assert.equal(csv, VAULT_CSV_HEADERS.join(','));
    assert.equal(csv.split('\r\n').length, 1);
  });

  it('builds complete RFC-4180 CSV rows preserving product identifiers and safety status', () => {
    const csv = buildVaultCsvContent(SAMPLE_PRODUCTS);
    const lines = csv.split('\r\n');
    assert.equal(lines.length, 3);
    assert.ok(lines[0].startsWith('ID,Name,Brand,Manufacturer,Category'));
    assert.ok(lines[1].includes('"AeroSteam Kettle, ""Pro"""'));
    assert.ok(lines[1].includes('Confirmed Identifier Match'));
    assert.ok(lines[1].includes('Enabled'));
    assert.ok(lines[1].includes('2027-02-14'));

    // Formula payload neutralized in row 2
    assert.ok(lines[2].includes(`"'=HYPERLINK(""https://evil.example"",""Click"")"`));
    assert.ok(lines[2].includes(",'+Acme,"));
    assert.ok(lines[2].includes(",'-1+2,"));
    assert.ok(lines[2].includes(",'@SUM(A1),"));
    assert.ok(lines[2].includes('No Matching Notice Found'));
    assert.ok(lines[2].includes('Disabled'));
  });

  it('supports optional UTF-8 BOM and deterministic dated export filenames', () => {
    const withBom = buildVaultCsvContent(SAMPLE_PRODUCTS, { includeBom: true });
    assert.ok(withBom.startsWith('\uFEFFID,Name'));

    const filename = formatVaultCsvFilename(new Date('2026-12-09T12:00:00Z'));
    assert.equal(filename, 'tracenest-vault-2026-12-09.csv');
  });
});
