import type { MatchStatus, Product, ProductMatch, RecallNotice } from '../types/tracenest';

export const MATCHING_ALGORITHM_VERSION = '1.0.0';

export function normalizeIdentifier(value?: string | null): string {
  if (!value) return '';
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeText(value?: string | null): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value?: string | null): string[] {
  const normalized = normalizeText(value);
  if (!normalized) return [];
  const stopWords = new Set(['the', 'and', 'for', 'with', 'pro', 'plus', 'series', 'unit', 'pack']);
  return normalized.split(' ').filter((token) => token.length >= 2 && !stopWords.has(token));
}

function brandsCompatible(product: Product, notice: RecallNotice): boolean {
  const pBrand = normalizeText(product.brand);
  const pMfg = normalizeText(product.manufacturer);
  const nBrand = normalizeText(notice.brand);
  const nMfg = normalizeText(notice.manufacturer);

  if (!pBrand || !nBrand) return false;
  if (pBrand === nBrand || pBrand.includes(nBrand) || nBrand.includes(pBrand)) return true;
  if (pMfg && nMfg && (pMfg === nMfg || pMfg.includes(nMfg) || nMfg.includes(pMfg))) return true;
  if (pMfg && nBrand && (pMfg === nBrand || pMfg.includes(nBrand))) return true;
  if (pBrand && nMfg && (pBrand === nMfg || nMfg.includes(pBrand))) return true;
  return false;
}

function parseSerialRange(rangeSpec: string): { prefix: string; start: number; end: number } | null {
  const trimmed = rangeSpec.trim().toUpperCase();
  const sepMatch = trimmed.match(/^([A-Z0-9_-]+?)\s*(?:-|\.\.|TO)\s*([A-Z0-9_-]+)$/);
  if (!sepMatch) return null;

  const left = sepMatch[1].replace(/[^A-Z0-9]/g, '');
  const right = sepMatch[2].replace(/[^A-Z0-9]/g, '');

  const leftParts = left.match(/^([A-Z]*)(\d+)$/);
  const rightParts = right.match(/^([A-Z]*)(\d+)$/);
  if (!leftParts || !rightParts) return null;
  if (leftParts[1] !== rightParts[1]) return null;

  const start = Number.parseInt(leftParts[2], 10);
  const end = Number.parseInt(rightParts[2], 10);
  if (Number.isNaN(start) || Number.isNaN(end) || start > end) return null;

  return { prefix: leftParts[1], start, end };
}

export function matchesSerialSpec(serialNumber: string | undefined, affectedSerialRanges: string[]): string | null {
  const normSerial = normalizeIdentifier(serialNumber);
  if (!normSerial) return null;

  for (const spec of affectedSerialRanges) {
    const normSpec = normalizeIdentifier(spec);
    if (normSpec && normSpec === normSerial) {
      return spec;
    }
    const parsedRange = parseSerialRange(spec);
    if (parsedRange) {
      const serialParts = normSerial.match(/^([A-Z]*)(\d+)$/);
      if (serialParts && serialParts[1] === parsedRange.prefix) {
        const serialNum = Number.parseInt(serialParts[2], 10);
        if (!Number.isNaN(serialNum) && serialNum >= parsedRange.start && serialNum <= parsedRange.end) {
          return spec;
        }
      }
    }
  }
  return null;
}

export interface MatchEvaluationOptions {
  includeUnpublishedForAdminPreview?: boolean;
  evaluatedAt?: string;
}

export function evaluateProductAgainstNotice(
  product: Product,
  notice: RecallNotice,
  options: MatchEvaluationOptions = {},
): ProductMatch {
  const evaluatedAt = options.evaluatedAt ?? new Date().toISOString();
  const baseMatch: ProductMatch = {
    id: `${product.id}__${notice.id}`,
    ownerId: product.ownerId,
    productId: product.id,
    noticeId: notice.id,
    matchStatus: 'no_match',
    matchingRule: 'NO_MATCHING_NOTICE',
    matchingIdentifiers: [],
    evidence:
      'No matching notice has been identified in the currently monitored and available verified data. Absence of a match is not a certification of safety.',
    algorithmVersion: MATCHING_ALGORITHM_VERSION,
    evaluatedAt,
  };

  if (!options.includeUnpublishedForAdminPreview) {
    if (notice.status !== 'published' || notice.verificationStatus !== 'verified') {
      return {
        ...baseMatch,
        matchingRule: 'SKIPPED_UNVERIFIED_OR_UNPUBLISHED',
        evidence: 'Notice is not both verified and published; excluded from consumer matching.',
      };
    }
  }

  const compatibleBrand = brandsCompatible(product, notice);
  const pBatch = normalizeIdentifier(product.batchNumber);
  const pLot = normalizeIdentifier(product.lotNumber);
  const pModel = normalizeIdentifier(product.modelNumber);

  // Rule 1: Exact batch or lot identifier match
  const matchedBatch = notice.affectedBatches.find((b) => {
    const norm = normalizeIdentifier(b);
    return norm !== '' && (norm === pBatch || norm === pLot);
  });

  if (matchedBatch && (compatibleBrand || (!product.brand && !notice.brand))) {
    return {
      ...baseMatch,
      matchStatus: 'confirmed_match',
      matchingRule: 'RULE_1_EXACT_BATCH_OR_LOT',
      matchingIdentifiers: [matchedBatch],
      evidence: `Confirmed identifier match: Registered batch/lot "${product.batchNumber || product.lotNumber}" matches affected batch "${matchedBatch}" for ${notice.brand} (${notice.noticeCode}).`,
    };
  }

  // Rule 2: Exact model identifier match
  const matchedModel = notice.affectedModels.find((m) => {
    const norm = normalizeIdentifier(m);
    return norm !== '' && norm === pModel;
  });

  if (matchedModel && compatibleBrand) {
    // If notice also narrows down to specific batches and product has a DIFFERENT batch recorded, do not false-positive
    if (notice.affectedBatches.length > 0 && (pBatch || pLot)) {
      return {
        ...baseMatch,
        matchStatus: 'no_match',
        matchingRule: 'RULE_2_MODEL_BATCH_EXCLUDED',
        matchingIdentifiers: [matchedModel],
        evidence: `Model "${matchedModel}" matches ${notice.noticeCode}, but the registered batch/lot ("${product.batchNumber || product.lotNumber}") does not match the affected batches (${notice.affectedBatches.join(', ')}).`,
      };
    }

    if (notice.affectedBatches.length > 0 && !pBatch && !pLot) {
      return {
        ...baseMatch,
        matchStatus: 'potential_match',
        matchingRule: 'RULE_2_EXACT_MODEL_BATCH_UNCONFIRMED',
        matchingIdentifiers: [matchedModel],
        evidence: `Potential match: Model "${matchedModel}" matches ${notice.noticeCode}, but this notice is restricted to specific batch/lot numbers (${notice.affectedBatches.join(', ')}) and no batch/lot is recorded on your product.`,
      };
    }

    return {
      ...baseMatch,
      matchStatus: 'confirmed_match',
      matchingRule: 'RULE_2_EXACT_MODEL',
      matchingIdentifiers: [matchedModel],
      evidence: `Confirmed identifier match: Registered model "${product.modelNumber}" matches affected model "${matchedModel}" for ${notice.brand} (${notice.noticeCode}).`,
    };
  }

  // Rule 3: Exact serial number or affected serial range match
  const matchedSerialSpec = matchesSerialSpec(product.serialNumber, notice.affectedSerialRanges);
  if (matchedSerialSpec && compatibleBrand) {
    return {
      ...baseMatch,
      matchStatus: 'confirmed_match',
      matchingRule: 'RULE_3_SERIAL_MATCH_OR_RANGE',
      matchingIdentifiers: [matchedSerialSpec],
      evidence: `Confirmed identifier match: Registered serial number "${product.serialNumber}" falls within affected serial range "${matchedSerialSpec}" (${notice.noticeCode}).`,
    };
  }

  // Rule 4: Brand and product identifier / family combination
  const pNameTokens = tokenize(product.name);
  const nNameTokens = tokenize(notice.productName);
  const sharedTokens = pNameTokens.filter((token) => nNameTokens.includes(token));

  if (compatibleBrand && sharedTokens.length > 0) {
    return {
      ...baseMatch,
      matchStatus: 'potential_match',
      matchingRule: 'RULE_4_BRAND_PRODUCT_FAMILY',
      matchingIdentifiers: [product.brand, ...sharedTokens],
      evidence: `Potential match: The registered brand (${product.brand}) and product family (${sharedTokens.join(', ')}) correspond to ${notice.noticeCode}, but the exact affected model, batch, or serial number has not been confirmed.`,
    };
  }

  // Rule 5: Potential name or brand similarity within same category
  if (
    compatibleBrand &&
    normalizeText(product.category) === normalizeText(notice.category)
  ) {
    return {
      ...baseMatch,
      matchStatus: 'potential_match',
      matchingRule: 'RULE_5_BRAND_CATEGORY_SIMILARITY',
      matchingIdentifiers: [product.brand, product.category],
      evidence: `Potential match: Registered brand "${product.brand}" in category "${product.category}" matches ${notice.noticeCode}; verify model and batch identifiers against the official notice.`,
    };
  }

  if (sharedTokens.length >= 2) {
    return {
      ...baseMatch,
      matchStatus: 'potential_match',
      matchingRule: 'RULE_5_PRODUCT_NAME_SIMILARITY',
      matchingIdentifiers: sharedTokens,
      evidence: `Potential match: Product name keywords (${sharedTokens.join(', ')}) resemble ${notice.productName} in ${notice.noticeCode}, though brand/model confirmation is missing.`,
    };
  }

  return baseMatch;
}

export function rankHighestMatchStatus(matches: ProductMatch[]): MatchStatus {
  if (matches.some((m) => m.matchStatus === 'confirmed_match')) return 'confirmed_match';
  if (matches.some((m) => m.matchStatus === 'potential_match')) return 'potential_match';
  return 'no_match';
}

export function evaluateProductAgainstAllNotices(
  product: Product,
  notices: RecallNotice[],
  options: MatchEvaluationOptions = {},
): { matches: ProductMatch[]; highestMatchStatus: MatchStatus } {
  const activeNotices = options.includeUnpublishedForAdminPreview
    ? notices
    : notices.filter((n) => n.status === 'published' && n.verificationStatus === 'verified');

  const evaluated = activeNotices
    .map((notice) => evaluateProductAgainstNotice(product, notice, options))
    .filter((m) => m.matchStatus !== 'no_match');

  return {
    matches: evaluated,
    highestMatchStatus: rankHighestMatchStatus(evaluated),
  };
}
