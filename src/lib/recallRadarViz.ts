import { evaluateProductAgainstNotice } from './matchingEngine';
import type { Product, PublicProductPassport, RecallNotice } from '../types/tracenest';

export type RecallRadarRing = 'confirmed' | 'potential' | 'registry';

export interface RecallRadarMatchedProduct {
  productId: string;
  name: string;
  brand: string;
  matchStatus: 'confirmed_match' | 'potential_match';
  matchingRule: string;
  matchingIdentifiers: string[];
  evidence: string;
}

export interface RecallRadarPlotPoint {
  notice: RecallNotice;
  ring: RecallRadarRing;
  angleDeg: number;
  radiusRatio: number;
  x: number;
  y: number;
  sectorLabel: string;
  matchedProducts: RecallRadarMatchedProduct[];
}

export interface RecallRadarSector {
  label: string;
  angleDeg: number;
  count: number;
}

export interface RecallRadarProjection {
  points: RecallRadarPlotPoint[];
  confirmedCount: number;
  potentialCount: number;
  registryOnlyCount: number;
  sectors: RecallRadarSector[];
}

const RADAR_VIEWBOX_CENTER = 200;
const RADAR_MAX_RADIUS = 166;

const RING_RADII: Record<RecallRadarRing, [number, number]> = {
  confirmed: [0.22, 0.36],
  potential: [0.46, 0.62],
  registry: [0.73, 0.90],
};

function shortenAuthorityLabel(authority: string): string {
  const clean = authority.trim();
  if (!clean) return 'Official Source';
  const parenMatch = clean.match(/\(([A-Z0-9-]{2,14})\)/);
  if (parenMatch) return parenMatch[1];
  if (clean.length <= 16) return clean;
  return clean.split(/\s+/).slice(0, 2).join(' ');
}

export function buildRecallRadarPlotPoints(
  notices: RecallNotice[],
  products: Product[],
): RecallRadarProjection {
  if (notices.length === 0) {
    return {
      points: [],
      confirmedCount: 0,
      potentialCount: 0,
      registryOnlyCount: 0,
      sectors: [],
    };
  }

  // Group into deterministic authority sectors so radar blips cluster logically
  const authoritySet = new Map<string, string>();
  for (const notice of notices) {
    const rawAuth = notice.issuingAuthority.trim() || 'Official Registry';
    const short = shortenAuthorityLabel(rawAuth);
    if (!authoritySet.has(short)) authoritySet.set(short, rawAuth);
  }
  const sectorLabels = Array.from(authoritySet.keys()).sort((a, b) => a.localeCompare(b));
  const sectorCount = Math.max(1, sectorLabels.length);
  const sectorStepDeg = 360 / sectorCount;

  // Evaluate matches per notice
  const evaluatedByNotice = notices.map((notice) => {
    const matchedProducts: RecallRadarMatchedProduct[] = [];
    for (const product of products) {
      const res = evaluateProductAgainstNotice(product, notice);
      if (res.matchStatus === 'confirmed_match' || res.matchStatus === 'potential_match') {
        matchedProducts.push({
          productId: product.id,
          name: product.name,
          brand: product.brand,
          matchStatus: res.matchStatus,
          matchingRule: res.matchingRule,
          matchingIdentifiers: res.matchingIdentifiers,
          evidence: res.evidence,
        });
      }
    }
    const hasConfirmed = matchedProducts.some((m) => m.matchStatus === 'confirmed_match');
    const hasPotential = matchedProducts.some((m) => m.matchStatus === 'potential_match');
    const ring: RecallRadarRing = hasConfirmed
      ? 'confirmed'
      : hasPotential
        ? 'potential'
        : 'registry';

    return {
      notice,
      ring,
      sectorLabel: shortenAuthorityLabel(notice.issuingAuthority.trim() || 'Official Registry'),
      matchedProducts,
    };
  });

  // Bucket by (sectorLabel, ring) to distribute deterministically without collision
  const buckets = new Map<string, typeof evaluatedByNotice>();
  for (const item of evaluatedByNotice) {
    const key = `${item.sectorLabel}::${item.ring}`;
    const arr = buckets.get(key) || [];
    arr.push(item);
    buckets.set(key, arr);
  }

  for (const arr of buckets.values()) {
    arr.sort((a, b) => {
      const da = Date.parse(a.notice.publicationDate) || 0;
      const db = Date.parse(b.notice.publicationDate) || 0;
      if (db !== da) return db - da;
      return a.notice.id.localeCompare(b.notice.id);
    });
  }

  const sectorCounts = new Map<string, number>();
  const points: RecallRadarPlotPoint[] = [];

  for (const [key, bucket] of buckets.entries()) {
    const [sectorLabel, ring] = key.split('::') as [string, RecallRadarRing];
    const sectorIdx = sectorLabels.indexOf(sectorLabel);
    const sectorCenterDeg = -90 + sectorIdx * sectorStepDeg + sectorStepDeg * 0.5;
    const angularSpan = Math.min(46, sectorStepDeg * 0.68);
    const [rMin, rMax] = RING_RADII[ring];

    bucket.forEach((entry, idx) => {
      const frac = bucket.length === 1 ? 0.5 : idx / (bucket.length - 1);
      const angleDeg = sectorCenterDeg + (frac - 0.5) * angularSpan;
      const radiusRatio = rMin + ((idx % 3) / 2) * (rMax - rMin);
      const rad = (angleDeg * Math.PI) / 180;
      const rPx = radiusRatio * RADAR_MAX_RADIUS;
      const x = Number((RADAR_VIEWBOX_CENTER + Math.cos(rad) * rPx).toFixed(2));
      const y = Number((RADAR_VIEWBOX_CENTER + Math.sin(rad) * rPx).toFixed(2));

      sectorCounts.set(sectorLabel, (sectorCounts.get(sectorLabel) || 0) + 1);
      points.push({
        notice: entry.notice,
        ring,
        angleDeg: Number(angleDeg.toFixed(2)),
        radiusRatio: Number(radiusRatio.toFixed(3)),
        x,
        y,
        sectorLabel,
        matchedProducts: entry.matchedProducts,
      });
    });
  }

  // Sort final points so inner confirmed matches render on top / first in keyboard order
  const ringOrder: Record<RecallRadarRing, number> = { confirmed: 0, potential: 1, registry: 2 };
  points.sort((a, b) => {
    const rDiff = ringOrder[a.ring] - ringOrder[b.ring];
    if (rDiff !== 0) return rDiff;
    return a.notice.noticeCode.localeCompare(b.notice.noticeCode);
  });

  const sectors: RecallRadarSector[] = sectorLabels.map((label, idx) => ({
    label,
    angleDeg: Number((-90 + idx * sectorStepDeg).toFixed(2)),
    count: sectorCounts.get(label) || 0,
  }));

  return {
    points,
    confirmedCount: points.filter((p) => p.ring === 'confirmed').length,
    potentialCount: points.filter((p) => p.ring === 'potential').length,
    registryOnlyCount: points.filter((p) => p.ring === 'registry').length,
    sectors,
  };
}

export interface PassportCompletenessSummary {
  disclosedCount: number;
  totalOptionalFields: number;
  completenessPct: number;
  disclosedLabels: string[];
  withheldLabels: string[];
}

export function buildPassportCompletenessStats(
  passport: PublicProductPassport,
): PassportCompletenessSummary {
  const checks: Array<{ label: string; present: boolean }> = [
    { label: 'Model Number', present: Boolean(passport.modelNumber?.trim()) },
    { label: 'Batch / Lot Code', present: Boolean(passport.batchNumber?.trim()) },
    { label: 'Warranty Status', present: Boolean(passport.warrantyStatusLabel?.trim()) },
    { label: 'Safety Match Status', present: passport.highestMatchStatus !== undefined },
    {
      label: 'Collection / Room',
      present: Boolean(passport.collectionName?.trim() || passport.roomLocation?.trim()),
    },
  ];

  const disclosedLabels = checks.filter((c) => c.present).map((c) => c.label);
  const withheldLabels = checks.filter((c) => !c.present).map((c) => c.label);
  const disclosedCount = disclosedLabels.length;
  const totalOptionalFields = checks.length;
  const completenessPct = Math.round((disclosedCount / totalOptionalFields) * 100);

  return {
    disclosedCount,
    totalOptionalFields,
    completenessPct,
    disclosedLabels,
    withheldLabels,
  };
}

export interface ProductIdentifierReadiness {
  presentCount: number;
  totalCount: number;
  presentFields: string[];
  missingFields: string[];
}

export function computeProductIdentifierReadiness(product: Product): ProductIdentifierReadiness {
  const checks: Array<{ label: string; present: boolean }> = [
    { label: 'Model', present: Boolean(product.modelNumber?.trim()) },
    { label: 'Batch / Lot', present: Boolean(product.batchNumber?.trim() || product.lotNumber?.trim()) },
    { label: 'Serial', present: Boolean(product.serialNumber?.trim()) },
    { label: 'Warranty', present: Boolean(product.warrantyExpiryDate?.trim()) },
  ];
  const presentFields = checks.filter((c) => c.present).map((c) => c.label);
  const missingFields = checks.filter((c) => !c.present).map((c) => c.label);
  return {
    presentCount: presentFields.length,
    totalCount: checks.length,
    presentFields,
    missingFields,
  };
}
