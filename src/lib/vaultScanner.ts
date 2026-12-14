import { validateGtinBarcode } from './horizon';
import { matchesSerialSpec, normalizeIdentifier } from './matchingEngine';
import type { Product, RecallNotice } from '../types/tracenest';

export type ScanPayloadFormat =
  | 'gs1_digital_link'
  | 'tracenest_passport_url'
  | 'json_payload'
  | 'gtin_barcode'
  | 'identifier_code';

export interface ParsedScanPayload {
  raw: string;
  format: ScanPayloadFormat;
  barcode?: string;
  serialNumber?: string;
  modelNumber?: string;
  batchNumber?: string;
  passportShareId?: string;
  gtinValidation: ReturnType<typeof validateGtinBarcode> | null;
}

export type SerialVerificationState =
  | 'verified_match'
  | 'serial_mismatch'
  | 'serial_not_recorded_on_item'
  | 'not_checked';

export interface VaultScanLookupResult {
  product: Product;
  matchedBy: string[];
  serialVerification: SerialVerificationState;
  serialVerificationNote: string;
  serialRecallWarning: string | null;
}

export interface ScanEvaluationReport {
  parsed: ParsedScanPayload;
  effectiveSerial: string;
  matches: VaultScanLookupResult[];
  recallSerialNoticeHits: Array<{
    notice: RecallNotice;
    matchedSpec: string;
  }>;
  recallModelOrBatchHits: RecallNotice[];
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseScannedQrOrBarcode(rawInput: string): ParsedScanPayload {
  const raw = rawInput.trim();
  if (!raw) {
    return {
      raw: '',
      format: 'identifier_code',
      gtinValidation: null,
    };
  }

  // 1. JSON QR payload (e.g. {"barcode":"...","serialNumber":"...","modelNumber":"..."})
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const pick = (...keys: string[]) => {
        for (const k of keys) {
          const val = obj[k];
          if (typeof val === 'string' && val.trim()) return val.trim();
        }
        return undefined;
      };
      const barcode = pick('barcode', 'gtin', 'upc', 'ean');
      const serialNumber = pick('serialNumber', 'serial', 'sn');
      const modelNumber = pick('modelNumber', 'model', 'sku');
      const batchNumber = pick('batchNumber', 'batch', 'lotNumber', 'lot');
      const passportShareId = pick('passportShareId', 'shareId');
      return {
        raw,
        format: 'json_payload',
        barcode,
        serialNumber,
        modelNumber,
        batchNumber,
        passportShareId,
        gtinValidation: barcode ? validateGtinBarcode(barcode) : null,
      };
    } catch {
      // Fall through if malformed JSON
    }
  }

  // 2. GS1 Digital Link URL (e.g. https://id.gs1.org/01/08901234560012/21/AC1420?10=BATCH-2025-K09)
  if (/\/01\/[0-9]{8,14}/i.test(raw)) {
    const gtinMatch = raw.match(/\/01\/([0-9]{8,14})/i);
    const serialMatch = raw.match(/\/21\/([^/?#]+)/i);
    const batchPathMatch = raw.match(/\/10\/([^/?#]+)/i);
    let batchQuery: string | undefined;
    try {
      const url = new URL(raw.startsWith('http') ? raw : `https://id.gs1.org${raw.startsWith('/') ? '' : '/'}${raw}`);
      const q10 = url.searchParams.get('10');
      const q21 = url.searchParams.get('21');
      if (q10?.trim()) batchQuery = q10.trim();
      const barcode = gtinMatch?.[1];
      const serialNumber = serialMatch?.[1] ? safeDecode(serialMatch[1]) : q21?.trim() || undefined;
      const batchNumber = batchPathMatch?.[1] ? safeDecode(batchPathMatch[1]) : batchQuery;
      return {
        raw,
        format: 'gs1_digital_link',
        barcode,
        serialNumber,
        batchNumber,
        gtinValidation: barcode ? validateGtinBarcode(barcode) : null,
      };
    } catch {
      const barcode = gtinMatch?.[1];
      const serialNumber = serialMatch?.[1] ? safeDecode(serialMatch[1]) : undefined;
      const batchNumber = batchPathMatch?.[1] ? safeDecode(batchPathMatch[1]) : undefined;
      return {
        raw,
        format: 'gs1_digital_link',
        barcode,
        serialNumber,
        batchNumber,
        gtinValidation: barcode ? validateGtinBarcode(barcode) : null,
      };
    }
  }

  // 3. TRACENEST Public Passport URL (e.g. https://.../passport/abc123 or /passport/abc123)
  const passportMatch = raw.match(/\/passport\/([a-zA-Z0-9_-]+)/i);
  if (passportMatch?.[1]) {
    return {
      raw,
      format: 'tracenest_passport_url',
      passportShareId: passportMatch[1],
      gtinValidation: null,
    };
  }

  // 4. Key-value rating plate snippet (e.g. "GTIN:8901234560012 SN:AC1420 MOD:AC-EK100")
  if (/(?:GTIN|UPC|EAN|SN|SER|SERIAL|MOD|MODEL|LOT|BATCH)\s*[:=]/i.test(raw)) {
    const extractTag = (pattern: RegExp) => {
      const m = raw.match(pattern);
      return m?.[1]?.trim() || undefined;
    };
    const barcode = extractTag(/(?:GTIN|UPC|EAN|BARCODE)\s*[:=]\s*([0-9]{8,14})/i);
    const serialNumber = extractTag(/(?:SERIAL|SER|SN)\s*[:=]\s*([A-Za-z0-9._-]+)/i);
    const modelNumber = extractTag(/(?:MODEL|MOD|SKU)\s*[:=]\s*([A-Za-z0-9._-]+)/i);
    const batchNumber = extractTag(/(?:BATCH|LOT)\s*[:=]\s*([A-Za-z0-9._-]+)/i);
    if (barcode || serialNumber || modelNumber || batchNumber) {
      return {
        raw,
        format: 'identifier_code',
        barcode,
        serialNumber,
        modelNumber,
        batchNumber,
        gtinValidation: barcode ? validateGtinBarcode(barcode) : null,
      };
    }
  }

  // 5. Numeric GTIN / UPC / EAN barcode
  const digitsOnly = raw.replace(/\s+/g, '');
  if (/^\d{8,14}$/.test(digitsOnly)) {
    return {
      raw,
      format: 'gtin_barcode',
      barcode: digitsOnly,
      gtinValidation: validateGtinBarcode(digitsOnly),
    };
  }

  // 6. Plain identifier (serial, model, batch, or partial lookup string)
  return {
    raw,
    format: 'identifier_code',
    gtinValidation: null,
  };
}

function stripLeadingZeros(val: string): string {
  return val.replace(/^0+/, '') || '0';
}

export function evaluateVaultScanAndSerial(params: {
  rawScan: string;
  serialToVerify?: string;
  products: Product[];
  notices?: RecallNotice[];
}): ScanEvaluationReport {
  const { rawScan, serialToVerify, products, notices = [] } = params;
  const parsed = parseScannedQrOrBarcode(rawScan);
  const effectiveSerial = (serialToVerify?.trim() || parsed.serialNumber || '').trim();
  const normEffectiveSerial = normalizeIdentifier(effectiveSerial);

  const publishedNotices = notices.filter(
    (n) => n.status === 'published' && n.verificationStatus === 'verified',
  );

  const rawLower = parsed.raw.toLowerCase();
  const rawStripped = stripLeadingZeros(rawLower);
  const parsedBarcodeLower = parsed.barcode?.toLowerCase();
  const parsedBarcodeStripped = parsedBarcodeLower ? stripLeadingZeros(parsedBarcodeLower) : null;

  const matches: VaultScanLookupResult[] = [];

  for (const product of products) {
    const matchedBy: string[] = [];

    const pBarcode = (product.barcode || '').trim().toLowerCase();
    const pBarcodeStripped = pBarcode ? stripLeadingZeros(pBarcode) : '';
    const pModel = (product.modelNumber || '').trim().toLowerCase();
    const pSerial = (product.serialNumber || '').trim().toLowerCase();
    const pBatch = (product.batchNumber || '').trim().toLowerCase();
    const pLot = (product.lotNumber || '').trim().toLowerCase();
    const pPassport = (product.passportShareId || '').trim().toLowerCase();

    if (parsed.passportShareId && pPassport && pPassport === parsed.passportShareId.toLowerCase()) {
      matchedBy.push('Digital Passport QR');
    }

    if (
      pBarcode &&
      ((parsedBarcodeLower && (pBarcode === parsedBarcodeLower || pBarcodeStripped === parsedBarcodeStripped)) ||
        (rawLower && (pBarcode === rawLower || pBarcodeStripped === rawStripped)))
    ) {
      matchedBy.push('Barcode / GTIN');
    }

    if (
      pModel &&
      ((parsed.modelNumber && pModel === parsed.modelNumber.toLowerCase()) ||
        (rawLower && (pModel === rawLower || pModel.includes(rawLower))))
    ) {
      matchedBy.push('Model Number');
    }

    if (
      pSerial &&
      ((normEffectiveSerial && normalizeIdentifier(product.serialNumber) === normEffectiveSerial) ||
        (rawLower && (pSerial === rawLower || normalizeIdentifier(pSerial) === normalizeIdentifier(rawLower))))
    ) {
      matchedBy.push('Serial Number');
    }

    if (
      (pBatch || pLot) &&
      ((parsed.batchNumber &&
        (pBatch === parsed.batchNumber.toLowerCase() || pLot === parsed.batchNumber.toLowerCase())) ||
        (rawLower && (pBatch === rawLower || pLot === rawLower)))
    ) {
      matchedBy.push('Batch / Lot');
    }

    if (matchedBy.length === 0) continue;

    // Evaluate serial number verification against this Vault product
    const recordedNormSerial = normalizeIdentifier(product.serialNumber);
    let serialVerification: SerialVerificationState = 'not_checked';
    let serialVerificationNote = 'Enter or scan a serial number to verify unit identity.';

    const serialCandidate = effectiveSerial || (matchedBy.includes('Serial Number') ? parsed.raw : '');
    const serialCandidateNorm = normalizeIdentifier(serialCandidate);

    if (serialCandidateNorm) {
      if (!recordedNormSerial) {
        serialVerification = 'serial_not_recorded_on_item';
        serialVerificationNote = `No serial number is currently saved on "${product.name}". Candidate serial "${serialCandidate}" can be recorded in the dossier.`;
      } else if (recordedNormSerial === serialCandidateNorm) {
        serialVerification = 'verified_match';
        serialVerificationNote = `Serial "${product.serialNumber}" matches the registered Vault record.`;
      } else {
        serialVerification = 'serial_mismatch';
        serialVerificationNote = `Serial mismatch: Vault record stores "${product.serialNumber}", whereas scanned/entered serial is "${serialCandidate}".`;
      }
    } else if (recordedNormSerial) {
      serialVerificationNote = `Registered serial on file: ${product.serialNumber}. Enter or scan a unit serial above to verify match.`;
    }

    let serialRecallWarning: string | null = null;
    const serialForNoticeCheck = serialCandidate || product.serialNumber;
    if (serialForNoticeCheck) {
      for (const notice of publishedNotices) {
        const hitSpec = matchesSerialSpec(serialForNoticeCheck, notice.affectedSerialRanges);
        if (hitSpec) {
          serialRecallWarning = `Serial "${serialForNoticeCheck}" falls in affected recall range ${hitSpec} (${notice.noticeCode}: ${notice.brand}).`;
          break;
        }
      }
    }

    matches.push({
      product,
      matchedBy,
      serialVerification,
      serialVerificationNote,
      serialRecallWarning,
    });
  }

  // Independent recall notice serial/model/batch checks (even if item is not yet in Vault)
  const recallSerialNoticeHits: Array<{ notice: RecallNotice; matchedSpec: string }> = [];
  const recallModelOrBatchHits: RecallNotice[] = [];

  if (effectiveSerial) {
    for (const notice of publishedNotices) {
      const matchedSpec = matchesSerialSpec(effectiveSerial, notice.affectedSerialRanges);
      if (matchedSpec) {
        recallSerialNoticeHits.push({ notice, matchedSpec });
      }
    }
  }

  const probeModelOrBatch = normalizeIdentifier(parsed.modelNumber || parsed.batchNumber || (parsed.format === 'identifier_code' ? parsed.raw : ''));
  if (probeModelOrBatch) {
    for (const notice of publishedNotices) {
      const hitsModel = notice.affectedModels.some((m) => normalizeIdentifier(m) === probeModelOrBatch);
      const hitsBatch = notice.affectedBatches.some((b) => normalizeIdentifier(b) === probeModelOrBatch);
      if (hitsModel || hitsBatch) {
        recallModelOrBatchHits.push(notice);
      }
    }
  }

  return {
    parsed,
    effectiveSerial,
    matches,
    recallSerialNoticeHits,
    recallModelOrBatchHits,
  };
}
