import { evaluateCyberSupportStatus } from './apex';
import { validateGtinBarcode } from './horizon';
import { evaluateWarrantyStatus } from './lifecycle';
import type {
  AnalyticsQueryIntent,
  AnalyticsQueryMatchRow,
  AnalyticsQueryPlan,
  AnalyticsQueryResult,
  BomNode,
  CyberPassport,
  DppInteroperabilityEnvelope,
  MaintenanceScheduleEvaluation,
  PortfolioDataQualitySummary,
  Product,
  ProductCategory,
  ProductLifecycleEvent,
  QualityCaseRecord,
} from '../types/tracenest';

const CATEGORY_MAINTENANCE_INTERVAL_DAYS: Record<ProductCategory, number> = {
  'Electrical appliances': 180,
  Electronics: 365,
  'Automotive products': 180,
  'Household products': 365,
  'Personal care': 180,
  Toys: 365,
  'Food products': 30,
  'Other categories': 365,
};

const INTENT_DEFINITIONS: Record<
  AnalyticsQueryIntent,
  { title: string; filterSummary: string }
> = {
  incomplete_passports: {
    title: 'Incomplete Digital Product Passports',
    filterSummary: 'Products missing modelNumber, batch/lot code, serialNumber, or warrantyExpiryDate.',
  },
  expiring_warranties: {
    title: 'Warranties Expiring Soon or Expired',
    filterSummary: 'Products with warrantyExpiryDate within reminder window or already expired.',
  },
  needs_safety_review: {
    title: 'Products Needing Safety or Recall Review',
    filterSummary: 'Products with confirmed_match or potential_match safety notice status.',
  },
  overdue_maintenance: {
    title: 'Overdue or Unscheduled Maintenance Items',
    filterSummary: 'Products past recommended category inspection cadence or due within 14 days.',
  },
  data_quality_issues: {
    title: 'Data-Quality & Identifier Anomalies',
    filterSummary: 'Products with invalid GTIN check digits, leading-zero barcode collisions, or duplicate serials.',
  },
  unverified_cyber_sboms: {
    title: 'Electronics / Appliances Pending Cyber SBOM Review',
    filterSummary: 'Connected products missing a verified Cyber Passport or with pending reviewStatus.',
  },
  single_source_exposure: {
    title: 'Products With Single-Source or EOL BOM Parts',
    filterSummary: 'Products linked to BomNode records in single_source_risk, nrnd, or eol state.',
  },
  open_capa_cases: {
    title: 'Products With Open Quality / CAPA Investigations',
    filterSummary: 'Products with non-closed QualityCaseRecord records.',
  },
};

export const ANALYTICS_SAMPLE_PROMPTS: string[] = [
  'Which products have incomplete passports?',
  'Show items with expiring warranties.',
  'List products needing safety review.',
  'Which products have overdue maintenance?',
  'Which items have data quality or barcode issues?',
  'Which connected products have unverified cyber SBOMs?',
];

export function planAnalyticsQuery(
  rawQuery: string,
  overrideIntent?: AnalyticsQueryIntent,
): AnalyticsQueryPlan {
  const query = (rawQuery || '').trim();
  const q = query.toLowerCase();
  const matchedKeywords: string[] = [];

  let intent: AnalyticsQueryIntent = overrideIntent || 'incomplete_passports';

  if (!overrideIntent) {
    if (/maint|service|filter|clean|inspect|overdue/.test(q)) {
      intent = 'overdue_maintenance';
      matchedKeywords.push('maintenance/overdue');
    } else if (/warrant|expir|coverage|renew/.test(q)) {
      intent = 'expiring_warranties';
      matchedKeywords.push('warranty/expiring');
    } else if (/recall|safety|match|alert|hazard|notice/.test(q)) {
      intent = 'needs_safety_review';
      matchedKeywords.push('safety/recall');
    } else if (/\bcapa\b|defect|quality case/.test(q)) {
      intent = 'open_capa_cases';
      matchedKeywords.push('capa/quality');
    } else if (/barcode|gtin|serial|duplicat|quality|anomal|collision|checksum/.test(q)) {
      intent = 'data_quality_issues';
      matchedKeywords.push('barcode/data-quality');
    } else if (/cyber|sbom|firmware|cve|security/.test(q)) {
      intent = 'unverified_cyber_sboms';
      matchedKeywords.push('cyber/sbom');
    } else if (/bom|supplier|single.?source|eol|obsole/.test(q)) {
      intent = 'single_source_exposure';
      matchedKeywords.push('supply/bom');
    } else {
      intent = 'incomplete_passports';
      matchedKeywords.push('passport/completeness');
    }
  } else {
    matchedKeywords.push(overrideIntent);
  }

  const def = INTENT_DEFINITIONS[intent];
  return {
    intent,
    title: def.title,
    filterSummary: def.filterSummary,
    plannerSource: overrideIntent ? 'gemini_constrained' : 'deterministic_planner',
    scopeOwnerOnly: true,
    matchedKeywords,
  };
}

export function evaluateMaintenanceSchedules(
  products: Product[],
  lifecycleEvents: ProductLifecycleEvent[],
  referenceDateIso = new Date().toISOString().slice(0, 10),
): MaintenanceScheduleEvaluation[] {
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00.000Z`);

  return products.map((product) => {
    const intervalDays = CATEGORY_MAINTENANCE_INTERVAL_DAYS[product.category] ?? 365;
    const maintenanceEvents = lifecycleEvents
      .filter(
        (ev) =>
          ev.productId === product.id &&
          (ev.stage === 'MAINTENANCE' || ev.stage === 'REPAIR'),
      )
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));

    const anchorDate =
      maintenanceEvents[0]?.eventDate ||
      product.purchaseDate ||
      product.createdAt.slice(0, 10);
    const anchorMs = Date.parse(`${anchorDate.slice(0, 10)}T00:00:00.000Z`);

    if (Number.isNaN(anchorMs) || Number.isNaN(refMs)) {
      return {
        productId: product.id,
        productName: product.name,
        brand: product.brand,
        category: product.category,
        recommendedIntervalDays: intervalDays,
        daysOverdueOrRemaining: null,
        state: 'unscheduled',
        recommendation: 'Record purchase or last service date to track maintenance intervals.',
      };
    }

    const nextDueMs = anchorMs + intervalDays * 24 * 60 * 60 * 1000;
    const nextDueDate = new Date(nextDueMs).toISOString().slice(0, 10);
    const daysDelta = Math.ceil((nextDueMs - refMs) / (1000 * 60 * 60 * 24));

    if (daysDelta < 0) {
      return {
        productId: product.id,
        productName: product.name,
        brand: product.brand,
        category: product.category,
        recommendedIntervalDays: intervalDays,
        lastMaintenanceDate: maintenanceEvents[0]?.eventDate,
        nextDueDate,
        daysOverdueOrRemaining: daysDelta,
        state: 'overdue',
        recommendation: `Inspection overdue by ${Math.abs(daysDelta)} day(s) (recommended every ${intervalDays}d). Log maintenance after inspection.`,
      };
    }

    if (daysDelta <= 14) {
      return {
        productId: product.id,
        productName: product.name,
        brand: product.brand,
        category: product.category,
        recommendedIntervalDays: intervalDays,
        lastMaintenanceDate: maintenanceEvents[0]?.eventDate,
        nextDueDate,
        daysOverdueOrRemaining: daysDelta,
        state: 'due_soon',
        recommendation: `Routine check due in ${daysDelta} day(s) on ${nextDueDate}.`,
      };
    }

    return {
      productId: product.id,
      productName: product.name,
      brand: product.brand,
      category: product.category,
      recommendedIntervalDays: intervalDays,
      lastMaintenanceDate: maintenanceEvents[0]?.eventDate,
      nextDueDate,
      daysOverdueOrRemaining: daysDelta,
      state: 'up_to_date',
      recommendation: `Current until ${nextDueDate} (${daysDelta} day(s) remaining).`,
    };
  });
}

export function auditPortfolioDataQuality(params: {
  products: Product[];
  lifecycleEvents: ProductLifecycleEvent[];
  cyberPassports?: CyberPassport[];
  referenceDateIso?: string;
}): PortfolioDataQualitySummary {
  const { products, lifecycleEvents, cyberPassports = [], referenceDateIso } = params;
  const issues: PortfolioDataQualitySummary['issues'] = [];

  const serialGroups = new Map<string, Product[]>();
  const strippedBarcodeGroups = new Map<string, Product[]>();
  let completePassportCount = 0;
  let evidenceBackedCount = 0;

  for (const p of products) {
    const hasCoreFields =
      Boolean(p.modelNumber?.trim()) &&
      Boolean(p.batchNumber?.trim() || p.lotNumber?.trim()) &&
      Boolean(p.warrantyExpiryDate?.trim());
    if (hasCoreFields) completePassportCount += 1;

    const hasEvidence =
      lifecycleEvents.some((ev) => ev.productId === p.id) ||
      cyberPassports.some((c) => c.productId === p.id && c.reviewStatus === 'verified') ||
      Boolean(p.barcode?.trim() && validateGtinBarcode(p.barcode).validCheckDigit);
    if (hasEvidence) evidenceBackedCount += 1;

    if (p.barcode?.trim()) {
      const check = validateGtinBarcode(p.barcode);
      if (!check.validFormat || !check.validCheckDigit) {
        issues.push({
          id: `dq-gtin-${p.id}`,
          productId: p.id,
          productName: p.name,
          severity: 'warning',
          issueLabel: check.validFormat
            ? `Invalid GTIN check digit (${p.barcode})`
            : `Non-standard barcode length (${p.barcode})`,
        });
      }
      const stripped = check.cleaned.replace(/^0+/, '');
      if (stripped) {
        const list = strippedBarcodeGroups.get(stripped) || [];
        list.push(p);
        strippedBarcodeGroups.set(stripped, list);
      }
    }

    const serial = p.serialNumber?.trim().toUpperCase();
    if (serial) {
      const list = serialGroups.get(serial) || [];
      list.push(p);
      serialGroups.set(serial, list);
    }

    if (!p.modelNumber?.trim() && !p.batchNumber?.trim()) {
      issues.push({
        id: `dq-id-${p.id}`,
        productId: p.id,
        productName: p.name,
        severity: 'warning',
        issueLabel: 'Missing both modelNumber and batchNumber',
      });
    }
  }

  for (const [serial, group] of serialGroups.entries()) {
    if (group.length > 1) {
      for (const p of group) {
        issues.push({
          id: `dq-dupserial-${serial}-${p.id}`,
          productId: p.id,
          productName: p.name,
          severity: 'critical',
          issueLabel: `Duplicate serial "${serial}" shared across ${group.length} items`,
        });
      }
    }
  }

  for (const [stripped, group] of strippedBarcodeGroups.entries()) {
    const distinctRaw = new Set(group.map((p) => (p.barcode || '').trim()));
    if (distinctRaw.size > 1) {
      for (const p of group) {
        issues.push({
          id: `dq-lz-${stripped}-${p.id}`,
          productId: p.id,
          productName: p.name,
          severity: 'critical',
          issueLabel: `Leading-zero barcode collision (${Array.from(distinctRaw).join(' vs ')})`,
        });
      }
    }
  }

  const maintenance = evaluateMaintenanceSchedules(products, lifecycleEvents, referenceDateIso);
  const overdueMaintenanceCount = maintenance.filter((m) => m.state === 'overdue').length;
  const openMaintenanceCount = maintenance.filter(
    (m) => m.state === 'overdue' || m.state === 'due_soon',
  ).length;

  return {
    auditedAt: new Date().toISOString(),
    totalProducts: products.length,
    passportCoveragePct:
      products.length > 0 ? Math.round((completePassportCount / products.length) * 100) : 0,
    evidenceCoveragePct:
      products.length > 0 ? Math.round((evidenceBackedCount / products.length) * 100) : 0,
    openMaintenanceCount,
    overdueMaintenanceCount,
    dataQualityIssueCount: issues.length,
    issues,
  };
}

export function executeConstrainedAnalyticsQuery(params: {
  query: string;
  plan: AnalyticsQueryPlan;
  products: Product[];
  lifecycleEvents: ProductLifecycleEvent[];
  cyberPassports: CyberPassport[];
  bomNodes: BomNode[];
  qualityCases: QualityCaseRecord[];
  reminderWindowDays?: number;
  referenceDateIso?: string;
}): AnalyticsQueryResult {
  const {
    query,
    plan,
    products,
    lifecycleEvents,
    cyberPassports,
    bomNodes,
    qualityCases,
    reminderWindowDays = 30,
    referenceDateIso = new Date().toISOString().slice(0, 10),
  } = params;

  const matches: AnalyticsQueryMatchRow[] = [];

  if (plan.intent === 'incomplete_passports') {
    for (const p of products) {
      const missing: string[] = [];
      if (!p.modelNumber?.trim()) missing.push('modelNumber');
      if (!p.batchNumber?.trim() && !p.lotNumber?.trim()) missing.push('batch/lot');
      if (!p.serialNumber?.trim()) missing.push('serialNumber');
      if (!p.warrantyExpiryDate?.trim()) missing.push('warrantyExpiryDate');
      if (!p.barcode?.trim()) missing.push('barcode/GTIN');
      if (missing.length > 0) {
        matches.push({
          productId: p.id,
          productName: p.name,
          brand: p.brand,
          modelNumber: p.modelNumber,
          statusLabel: `Missing ${missing.length} field(s)`,
          reason: `Missing: ${missing.join(', ')}`,
          targetRoute: `/vault/${p.id}/edit`,
        });
      }
    }
  } else if (plan.intent === 'expiring_warranties') {
    for (const p of products) {
      const w = evaluateWarrantyStatus(p.warrantyExpiryDate, reminderWindowDays, referenceDateIso);
      if (w.status === 'expiring_soon' || w.status === 'expired') {
        matches.push({
          productId: p.id,
          productName: p.name,
          brand: p.brand,
          modelNumber: p.modelNumber,
          statusLabel: w.status === 'expired' ? 'Expired' : 'Expiring Soon',
          reason: w.label,
          targetRoute: `/vault/${p.id}`,
        });
      }
    }
  } else if (plan.intent === 'needs_safety_review') {
    for (const p of products) {
      if (p.highestMatchStatus === 'confirmed_match' || p.highestMatchStatus === 'potential_match') {
        matches.push({
          productId: p.id,
          productName: p.name,
          brand: p.brand,
          modelNumber: p.modelNumber,
          statusLabel:
            p.highestMatchStatus === 'confirmed_match' ? 'Confirmed Recall Match' : 'Potential Match',
          reason:
            p.highestMatchStatus === 'confirmed_match'
              ? 'Exact model/batch/serial match against a verified published safety notice.'
              : 'Brand/product family similarity requires manual packaging inspection.',
          targetRoute: `/vault/${p.id}`,
        });
      }
    }
  } else if (plan.intent === 'overdue_maintenance') {
    const schedules = evaluateMaintenanceSchedules(products, lifecycleEvents, referenceDateIso);
    for (const s of schedules) {
      if (s.state === 'overdue' || s.state === 'due_soon') {
        matches.push({
          productId: s.productId,
          productName: s.productName,
          brand: s.brand,
          statusLabel: s.state === 'overdue' ? 'Overdue' : 'Due Soon',
          reason: s.recommendation,
          targetRoute: '/warranty',
        });
      }
    }
  } else if (plan.intent === 'data_quality_issues') {
    const dq = auditPortfolioDataQuality({
      products,
      lifecycleEvents,
      cyberPassports,
      referenceDateIso,
    });
    for (const issue of dq.issues) {
      const prod = products.find((p) => p.id === issue.productId);
      matches.push({
        productId: issue.productId,
        productName: issue.productName,
        brand: prod?.brand || 'Unknown',
        modelNumber: prod?.modelNumber,
        statusLabel: issue.severity === 'critical' ? 'Critical Anomaly' : 'Warning',
        reason: issue.issueLabel,
        targetRoute: `/vault/${issue.productId}`,
      });
    }
  } else if (plan.intent === 'unverified_cyber_sboms') {
    for (const p of products) {
      if (p.category !== 'Electronics' && p.category !== 'Electrical appliances') continue;
      const cyber = cyberPassports.find((c) => c.productId === p.id);
      if (!cyber) {
        matches.push({
          productId: p.id,
          productName: p.name,
          brand: p.brand,
          modelNumber: p.modelNumber,
          statusLabel: 'No Cyber Passport',
          reason: 'Connected category product has no SBOM or firmware passport linked yet.',
          targetRoute: '/cyber',
        });
      } else {
        const eos = evaluateCyberSupportStatus(cyber.supportEndDate, referenceDateIso);
        if (cyber.reviewStatus !== 'verified' || eos.status === 'end_of_support') {
          matches.push({
            productId: p.id,
            productName: p.name,
            brand: p.brand,
            modelNumber: p.modelNumber,
            statusLabel: cyber.reviewStatus !== 'verified' ? `Status: ${cyber.reviewStatus}` : 'EOS Reached',
            reason:
              cyber.reviewStatus !== 'verified'
                ? 'Cyber Passport awaits reviewer verification.'
                : eos.label,
            targetRoute: '/cyber',
          });
        }
      }
    }
  } else if (plan.intent === 'single_source_exposure') {
    for (const p of products) {
      const riskyNodes = bomNodes.filter(
        (b) =>
          b.productId === p.id &&
          (b.lifecycleState === 'single_source_risk' ||
            b.lifecycleState === 'eol' ||
            b.lifecycleState === 'nrnd'),
      );
      if (riskyNodes.length > 0) {
        matches.push({
          productId: p.id,
          productName: p.name,
          brand: p.brand,
          modelNumber: p.modelNumber,
          statusLabel: `${riskyNodes.length} BOM Risk(s)`,
          reason: `Exposed parts: ${riskyNodes.map((n) => `${n.partNumber} (${n.lifecycleState})`).join(', ')}`,
          targetRoute: '/supply-chain',
        });
      }
    }
  } else if (plan.intent === 'open_capa_cases') {
    for (const qc of qualityCases) {
      if (qc.status === 'closed') continue;
      const prod = products.find((p) => p.id === qc.productId);
      matches.push({
        productId: qc.productId,
        productName: prod?.name || qc.productId,
        brand: prod?.brand || 'Unknown',
        modelNumber: prod?.modelNumber,
        statusLabel: `${qc.severity} · ${qc.status}`,
        reason: `${qc.caseNumber}: ${qc.title}`,
        targetRoute: '/omniverse?tab=cases',
      });
    }
  }

  return {
    query,
    plan,
    totalScannedProducts: products.length,
    matches,
    summary:
      matches.length === 0
        ? `Evaluated ${products.length} authorized Vault product(s) under constrained filter "${plan.title}": 0 matching records found.`
        : `Evaluated ${products.length} authorized Vault product(s) under constrained filter "${plan.title}": ${matches.length} matching record(s).`,
    safetyDisclosure:
      'Executed strictly via a read-only allowlisted query plan scoped to your authorized records. Never runs arbitrary queries or modifies records.',
    executedAt: new Date().toISOString(),
  };
}

export function buildGs1DigitalLinkUri(product: Product): {
  gs1DigitalLinkUri: string | null;
  gtin14Normalized: string | null;
  gtinCheckValid: boolean;
  missingForGs1: string[];
} {
  const missingForGs1: string[] = [];
  const rawBarcode = (product.barcode || '').trim();
  if (!rawBarcode) {
    missingForGs1.push('Valid 8/12/13/14-digit GTIN barcode');
    return {
      gs1DigitalLinkUri: null,
      gtin14Normalized: null,
      gtinCheckValid: false,
      missingForGs1,
    };
  }

  const check = validateGtinBarcode(rawBarcode);
  if (!check.validFormat) {
    missingForGs1.push('GTIN must be 8, 12, 13, or 14 numeric digits');
    return {
      gs1DigitalLinkUri: null,
      gtin14Normalized: null,
      gtinCheckValid: false,
      missingForGs1,
    };
  }

  const gtin14Normalized = check.cleaned.padStart(14, '0');
  let uri = `https://id.gs1.org/01/${encodeURIComponent(gtin14Normalized)}`;
  if (product.serialNumber?.trim()) {
    uri += `/21/${encodeURIComponent(product.serialNumber.trim())}`;
  }
  const batch = (product.batchNumber || product.lotNumber || '').trim();
  if (batch) {
    uri += `?10=${encodeURIComponent(batch)}`;
  }

  return {
    gs1DigitalLinkUri: uri,
    gtin14Normalized,
    gtinCheckValid: check.validCheckDigit,
    missingForGs1: check.validCheckDigit
      ? []
      : [`GTIN check digit invalid (expected ${check.expectedCheckDigit}, got ${check.actualCheckDigit})`],
  };
}

export async function computeSha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const digestBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function buildDppInteroperabilityEnvelope(params: {
  product: Product;
  publicShareUrl?: string;
}): Promise<DppInteroperabilityEnvelope> {
  const gs1 = buildGs1DigitalLinkUri(params.product);
  const credentialBody = {
    '@context': [
      'https://www.w3.org/ns/credentials/v2',
      'https://schema.org/',
    ],
    id: `urn:tracenest:dpp:${params.product.id}`,
    type: ['VerifiableCredential', 'DigitalProductPassportDraft'],
    issuer: {
      id: 'urn:tracenest:platform:owner-recorded',
      name: 'TRACENEST Owner-Recorded Dossier (Unsigned Draft)',
    },
    validFrom: params.product.updatedAt,
    credentialSubject: {
      id: gs1.gs1DigitalLinkUri || `urn:tracenest:product:${params.product.id}`,
      name: params.product.name,
      brand: params.product.brand,
      manufacturer: params.product.manufacturer || null,
      category: params.product.category,
      modelNumber: params.product.modelNumber || null,
      batchNumber: params.product.batchNumber || null,
      gtin14: gs1.gtin14Normalized,
      gtinCheckDigitValid: gs1.gtinCheckValid,
      publicPassportUrl: params.publicShareUrl || null,
      safetyMatchStatus: params.product.highestMatchStatus,
    },
    tracenestMetadata: {
      signingStatus: 'unsigned_export_preview',
      legalCertification: 'not_legally_certified',
    },
  };

  const canonical = JSON.stringify(credentialBody);
  const sha256IntegrityDigest = await computeSha256Hex(canonical);

  return {
    gs1DigitalLinkUri: gs1.gs1DigitalLinkUri,
    gtin14Normalized: gs1.gtin14Normalized,
    gtinCheckValid: gs1.gtinCheckValid,
    missingForGs1: gs1.missingForGs1,
    sha256IntegrityDigest,
    integrityScopeNote:
      'SHA-256 integrity digest verifies that this exported JSON payload has not been altered since computation. It does NOT certify issuer authenticity or regulatory compliance.',
    w3cVerifiableCredentialDraft: {
      ...credentialBody,
      digestSha256: sha256IntegrityDigest,
    },
  };
}
