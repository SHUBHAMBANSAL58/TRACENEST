import { validateGtinBarcode } from './horizon';
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
} from '../types/tracenest';

export type BulkImportFormat = 'csv' | 'json' | 'cyclonedx' | 'spdx';

export type BulkProductDraft = Omit<
  Product,
  'id' | 'ownerId' | 'highestMatchStatus' | 'lastCheckedAt' | 'createdAt' | 'updatedAt'
>;

export interface BulkImportRowPreview {
  rowIndex: number;
  status: 'valid' | 'duplicate' | 'error';
  message: string;
  draft: BulkProductDraft;
}

export interface BulkImportParseResult {
  format: BulkImportFormat;
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  errorCount: number;
  rows: BulkImportRowPreview[];
  validDrafts: BulkProductDraft[];
}

function normalizeCategory(raw?: string): ProductCategory {
  if (!raw) return 'Electronics';
  const trimmed = raw.trim().toLowerCase();
  const matched = PRODUCT_CATEGORIES.find((c) => c.toLowerCase() === trimmed);
  if (matched) return matched;
  if (trimmed.includes('appliance') || trimmed.includes('kettle') || trimmed.includes('kitchen')) {
    return 'Electrical appliances';
  }
  if (trimmed.includes('food')) return 'Food products';
  if (trimmed.includes('house')) return 'Household products';
  if (trimmed.includes('care')) return 'Personal care';
  if (trimmed.includes('toy')) return 'Toys';
  if (trimmed.includes('auto') || trimmed.includes('vehicle')) return 'Automotive products';
  return 'Electronics';
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

function parseCsvRecords(raw: string): Array<Record<string, string>> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[\s-]+/g, '_'));
  const records: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = (cols[idx] ?? '').trim();
    });
    records.push(rec);
  }
  return records;
}

function pickField(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim().length > 0) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return '';
}

function mapRawObjectToDraft(
  obj: Record<string, unknown>,
  sourceFormat: BulkImportFormat,
): BulkProductDraft {
  const name = pickField(obj, ['name', 'product_name', 'productname', 'title']);
  const brand = pickField(obj, ['brand', 'vendor', 'publisher', 'supplier', 'manufacturer']);
  const manufacturer = pickField(obj, ['manufacturer', 'originator', 'supplier', 'brand']);
  const modelNumber = pickField(obj, ['modelNumber', 'model_number', 'model', 'version', 'mpn']);
  const barcode = pickField(obj, ['barcode', 'gtin', 'ean', 'upc', 'cpe']);
  const batchNumber = pickField(obj, ['batchNumber', 'batch_number', 'batch']);
  const lotNumber = pickField(obj, ['lotNumber', 'lot_number', 'lot']);
  const serialNumber = pickField(obj, ['serialNumber', 'serial_number', 'serial']);
  const category = normalizeCategory(pickField(obj, ['category', 'type', 'domain']));
  const purl = pickField(obj, ['purl']);
  const notesField = pickField(obj, ['notes', 'description']);
  const combinedNotes = [notesField, purl ? `PURL: ${purl}` : '']
    .filter(Boolean)
    .join(' · ');

  return {
    name,
    brand: brand || manufacturer || 'Unspecified Brand',
    manufacturer: manufacturer || brand || undefined,
    category,
    collectionName: sourceFormat === 'cyclonedx' || sourceFormat === 'spdx' ? 'SBOM Import' : 'Bulk Import',
    roomLocation: pickField(obj, ['roomLocation', 'room_location', 'location']) || 'Staging Intake',
    barcode: barcode || undefined,
    modelNumber: modelNumber || undefined,
    serialNumber: serialNumber || undefined,
    batchNumber: batchNumber || undefined,
    lotNumber: lotNumber || undefined,
    purchaseDate: pickField(obj, ['purchaseDate', 'purchase_date']) || new Date().toISOString().slice(0, 10),
    purchasePrice: pickField(obj, ['purchasePrice', 'purchase_price']) || undefined,
    currency: pickField(obj, ['currency']) || 'USD',
    seller: pickField(obj, ['seller', 'vendor']) || undefined,
    warrantyProvider: pickField(obj, ['warrantyProvider', 'warranty_provider']) || undefined,
    warrantyExpiryDate: pickField(obj, ['warrantyExpiryDate', 'warranty_expiry_date']) || undefined,
    notes: combinedNotes || `Imported via ${sourceFormat.toUpperCase()} Bulk Import Studio.`,
    alertSubscription: true,
  };
}

export function detectBulkImportFormat(rawText: string): BulkImportFormat {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown> | unknown[];
      if (!Array.isArray(parsed) && parsed && typeof parsed === 'object') {
        if (parsed.bomFormat === 'CycloneDX' || typeof parsed.specVersion === 'string') {
          if (parsed.bomFormat === 'CycloneDX') return 'cyclonedx';
        }
        if (typeof parsed.spdxVersion === 'string' || Array.isArray(parsed.packages)) {
          return 'spdx';
        }
      }
      return 'json';
    } catch {
      return 'csv';
    }
  }
  return 'csv';
}

export function parseBulkImportInput(
  rawText: string,
  existingProducts: Product[],
  forcedFormat?: BulkImportFormat,
): BulkImportParseResult {
  const format = forcedFormat ?? detectBulkImportFormat(rawText);
  const rawObjects: Array<Record<string, unknown>> = [];

  if (format === 'csv') {
    rawObjects.push(...parseCsvRecords(rawText));
  } else {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        format,
        totalRows: 0,
        validCount: 0,
        duplicateCount: 0,
        errorCount: 1,
        rows: [
          {
            rowIndex: 1,
            status: 'error',
            message: 'Malformed JSON payload. Check brackets, quotes, and commas.',
            draft: mapRawObjectToDraft({}, format),
          },
        ],
        validDrafts: [],
      };
    }

    if (format === 'cyclonedx' && parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const cdx = parsed as {
        metadata?: { component?: Record<string, unknown> };
        components?: Array<Record<string, unknown>>;
      };
      if (cdx.metadata?.component && typeof cdx.metadata.component === 'object') {
        rawObjects.push({
          ...cdx.metadata.component,
          category: 'Electronics',
        });
      }
      if (Array.isArray(cdx.components)) {
        for (const comp of cdx.components) {
          rawObjects.push({
            ...comp,
            category: 'Electronics',
          });
        }
      }
    } else if (format === 'spdx' && parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const spdx = parsed as { packages?: Array<Record<string, unknown>> };
      if (Array.isArray(spdx.packages)) {
        for (const pkg of spdx.packages) {
          rawObjects.push({
            name: pkg.name,
            brand: pkg.supplier || pkg.originator || 'SPDX Supplier',
            manufacturer: pkg.originator || pkg.supplier,
            modelNumber: pkg.versionInfo || pkg.SPDXID,
            description: pkg.description || pkg.downloadLocation,
            category: 'Electronics',
          });
        }
      }
    } else if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item === 'object') {
          rawObjects.push(item as Record<string, unknown>);
        }
      }
    } else if (parsed && typeof parsed === 'object') {
      const container = parsed as { products?: unknown[]; items?: unknown[] };
      const list = Array.isArray(container.products)
        ? container.products
        : Array.isArray(container.items)
          ? container.items
          : [parsed];
      for (const item of list) {
        if (item && typeof item === 'object') {
          rawObjects.push(item as Record<string, unknown>);
        }
      }
    }
  }

  const existingBarcodes = new Set(
    existingProducts.map((p) => (p.barcode || '').trim().toLowerCase()).filter(Boolean),
  );
  const existingBrandModels = new Set(
    existingProducts
      .filter((p) => p.brand && p.modelNumber)
      .map((p) => `${p.brand.trim().toLowerCase()}::${p.modelNumber!.trim().toLowerCase()}`),
  );

  const seenBarcodesInBatch = new Set<string>();
  const seenBrandModelInBatch = new Set<string>();
  const rows: BulkImportRowPreview[] = [];
  const validDrafts: BulkProductDraft[] = [];

  rawObjects.forEach((rawObj, idx) => {
    const draft = mapRawObjectToDraft(rawObj, format);
    const rowIndex = idx + 1;

    if (!draft.name || draft.name.length < 2) {
      rows.push({
        rowIndex,
        status: 'error',
        message: 'Missing required product name (min 2 chars).',
        draft,
      });
      return;
    }

    if (draft.barcode) {
      const normBarcode = draft.barcode.trim().toLowerCase();
      if (existingBarcodes.has(normBarcode) || seenBarcodesInBatch.has(normBarcode)) {
        rows.push({
          rowIndex,
          status: 'duplicate',
          message: `Duplicate GTIN/barcode (${draft.barcode}) already exists in Vault or batch.`,
          draft,
        });
        return;
      }
      const gtin = validateGtinBarcode(draft.barcode);
      if (!gtin.validFormat || !gtin.validCheckDigit) {
        const reason = gtin.validFormat
          ? `expected check digit ${gtin.expectedCheckDigit}, got ${gtin.actualCheckDigit}`
          : 'expected 8, 12, 13, or 14 digits';
        rows.push({
          rowIndex,
          status: 'error',
          message: `Invalid GTIN/UPC barcode "${draft.barcode}": ${reason}`,
          draft,
        });
        return;
      }
      seenBarcodesInBatch.add(normBarcode);
    }

    if (draft.brand && draft.modelNumber) {
      const bmKey = `${draft.brand.trim().toLowerCase()}::${draft.modelNumber.trim().toLowerCase()}`;
      if (existingBrandModels.has(bmKey) || seenBrandModelInBatch.has(bmKey)) {
        rows.push({
          rowIndex,
          status: 'duplicate',
          message: `Duplicate Brand + Model (${draft.brand} · ${draft.modelNumber}) already in Vault or batch.`,
          draft,
        });
        return;
      }
      seenBrandModelInBatch.add(bmKey);
    }

    rows.push({
      rowIndex,
      status: 'valid',
      message: 'Ready to commit to Vault & evaluate recalls.',
      draft,
    });
    validDrafts.push(draft);
  });

  return {
    format,
    totalRows: rows.length,
    validCount: validDrafts.length,
    duplicateCount: rows.filter((r) => r.status === 'duplicate').length,
    errorCount: rows.filter((r) => r.status === 'error').length,
    rows,
    validDrafts,
  };
}

export const BULK_IMPORT_SAMPLES: Record<Exclude<BulkImportFormat, 'json'>, string> = {
  csv: [
    'name,brand,category,barcode,modelNumber,batchNumber,roomLocation',
    'Smart Thermal Sensor Node,VoltEdge,Electronics,4006381333931,VE-THM-900,BATCH-2026-A1,Server Closet',
    'Precision Air Quality Dock,PureAir,Electrical appliances,036000291452,PA-AQ-320,LOT-2026-B4,Studio',
  ].join('\n'),
  cyclonedx: JSON.stringify(
    {
      bomFormat: 'CycloneDX',
      specVersion: '1.5',
      metadata: {
        component: {
          name: 'Apex Edge Gateway X4',
          publisher: 'ApexHardware',
          version: 'AX-GW400',
        },
      },
      components: [
        {
          name: 'TPM2 Hardware Root Module',
          publisher: 'SiliconTrust',
          version: 'ST-TPM210',
          purl: 'pkg:generic/silicontrust-tpm@2.1.0',
        },
        {
          name: 'PMIC Voltage Regulator Board',
          publisher: 'VoltEdge',
          version: 'VE-PMIC88',
        },
      ],
    },
    null,
    2,
  ),
  spdx: JSON.stringify(
    {
      spdxVersion: 'SPDX-2.3',
      name: 'omniverse-hardware-bom',
      packages: [
        {
          name: 'CellGuard BMS Firmware Controller',
          SPDXID: 'SPDXRef-BMS-204',
          versionInfo: 'CG-BMS-204',
          supplier: 'VoltaGrid',
          description: 'Dual-stage lithium cell telemetry controller',
        },
        {
          name: 'OpticSense Infrared Array',
          SPDXID: 'SPDXRef-OPT-55',
          versionInfo: 'OS-IR55',
          supplier: 'LumenOptics',
        },
      ],
    },
    null,
    2,
  ),
};
