import type {
  EvidenceDocumentType,
  EvidenceRecord,
  EvidenceVerificationState,
  UserRole,
} from '../types/tracenest';

export const EVIDENCE_DOC_TYPE_LABELS: Record<EvidenceDocumentType, string> = {
  test_lab_report: 'Test Lab Report',
  conformity_declaration: 'Conformity Declaration (DoC)',
  warranty_receipt: 'Purchase Invoice / Warranty Proof',
  manual_spec: 'Technical Manual / Spec Sheet',
  safety_certificate: 'Safety / Compliance Reference',
  inspection_photo: 'Physical Label / Inspection Photo',
  other: 'Supporting Document',
};

export const EVIDENCE_STATE_LABELS: Record<EvidenceVerificationState, string> = {
  uploaded_unverified: 'Uploaded (Unverified)',
  under_review: 'Under Review',
  human_verified: 'Human Verified',
  rejected: 'Rejected',
};

export function isValidSha256Hex(value: string | undefined): boolean {
  return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value.trim());
}

export async function computeContentSha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const digestBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeBufferSha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digestBuffer = await globalThis.crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function evaluateEvidenceExpiry(
  expiresAt: string | undefined,
  referenceDateIso = new Date().toISOString().slice(0, 10),
  soonWindowDays = 30,
): { expired: boolean; expiringSoon: boolean; daysRemaining: number | null } {
  if (!expiresAt || !/^\d{4}-\d{2}-\d{2}/.test(expiresAt)) {
    return { expired: false, expiringSoon: false, daysRemaining: null };
  }
  const expMs = Date.parse(`${expiresAt.slice(0, 10)}T00:00:00.000Z`);
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(expMs) || Number.isNaN(refMs)) {
    return { expired: false, expiringSoon: false, daysRemaining: null };
  }
  const daysRemaining = Math.ceil((expMs - refMs) / (1000 * 60 * 60 * 24));
  return {
    expired: daysRemaining < 0,
    expiringSoon: daysRemaining >= 0 && daysRemaining <= soonWindowDays,
    daysRemaining,
  };
}

export function canTransitionEvidenceState(
  fromState: EvidenceVerificationState,
  toState: EvidenceVerificationState,
  actorRole: UserRole,
): { allowed: boolean; reason?: string } {
  if (fromState === toState) {
    return { allowed: true };
  }

  const isPrivileged = actorRole === 'reviewer' || actorRole === 'admin';

  if (toState === 'human_verified' || toState === 'rejected') {
    if (!isPrivileged) {
      return {
        allowed: false,
        reason: 'Only an authorized Reviewer or Admin can mark evidence as human_verified or rejected.',
      };
    }
    return { allowed: true };
  }

  if (toState === 'under_review') {
    if (fromState === 'uploaded_unverified' || fromState === 'rejected' || isPrivileged) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Only unverified or rejected records can be submitted for review.',
    };
  }

  if (toState === 'uploaded_unverified') {
    if (isPrivileged) return { allowed: true };
    return {
      allowed: false,
      reason: 'Cannot revert verified evidence without reviewer authorization.',
    };
  }

  return { allowed: false, reason: 'Unsupported verification transition.' };
}

export interface EvidenceGapItem {
  id: string;
  kind:
    | 'unverified_upload'
    | 'expired_evidence'
    | 'missing_checksum'
    | 'rejected_evidence'
    | 'missing_product_evidence';
  severity: 'critical' | 'warning';
  productId: string;
  evidenceId?: string;
  title: string;
  detail: string;
}

export interface EvidenceTrustSummary {
  totalCount: number;
  uploadedUnverifiedCount: number;
  underReviewCount: number;
  humanVerifiedCount: number;
  rejectedCount: number;
  expiredCount: number;
  expiringSoonCount: number;
  verifiedSharePct: number;
  hasUnverifiedOnly: boolean;
  trustStatusBanner: string;
  gaps: EvidenceGapItem[];
}

export function evaluateEvidenceTrustSummary(
  records: EvidenceRecord[],
  productIds: string[] = [],
  referenceDateIso = new Date().toISOString().slice(0, 10),
): EvidenceTrustSummary {
  let uploadedUnverifiedCount = 0;
  let underReviewCount = 0;
  let humanVerifiedCount = 0;
  let rejectedCount = 0;
  let expiredCount = 0;
  let expiringSoonCount = 0;
  const gaps: EvidenceGapItem[] = [];
  const productCoverage = new Set<string>();

  for (const rec of records) {
    productCoverage.add(rec.productId);
    if (rec.verificationState === 'uploaded_unverified') {
      uploadedUnverifiedCount += 1;
      gaps.push({
        id: `gap-unver-${rec.id}`,
        kind: 'unverified_upload',
        severity: 'warning',
        productId: rec.productId,
        evidenceId: rec.id,
        title: `Unverified Evidence: ${rec.title}`,
        detail: 'Document has been uploaded by owner and hashed, but has not passed human reviewer verification.',
      });
    } else if (rec.verificationState === 'under_review') {
      underReviewCount += 1;
    } else if (rec.verificationState === 'human_verified') {
      humanVerifiedCount += 1;
    } else if (rec.verificationState === 'rejected') {
      rejectedCount += 1;
      gaps.push({
        id: `gap-rej-${rec.id}`,
        kind: 'rejected_evidence',
        severity: 'critical',
        productId: rec.productId,
        evidenceId: rec.id,
        title: `Rejected Evidence: ${rec.title}`,
        detail: rec.reviewerNotes || 'Evidence was rejected during review and should be replaced.',
      });
    }

    if (!isValidSha256Hex(rec.sha256Digest)) {
      gaps.push({
        id: `gap-hash-${rec.id}`,
        kind: 'missing_checksum',
        severity: 'warning',
        productId: rec.productId,
        evidenceId: rec.id,
        title: `Missing SHA-256 Digest: ${rec.title}`,
        detail: 'Record lacks a valid 64-character SHA-256 integrity hash.',
      });
    }

    const expiry = evaluateEvidenceExpiry(rec.expiresAt, referenceDateIso);
    if (expiry.expired) {
      expiredCount += 1;
      gaps.push({
        id: `gap-exp-${rec.id}`,
        kind: 'expired_evidence',
        severity: 'critical',
        productId: rec.productId,
        evidenceId: rec.id,
        title: `Expired Evidence: ${rec.title}`,
        detail: `Evidence validity expired on ${rec.expiresAt}. Upload a renewed document.`,
      });
    } else if (expiry.expiringSoon) {
      expiringSoonCount += 1;
    }
  }

  for (const pid of productIds) {
    if (!productCoverage.has(pid)) {
      gaps.push({
        id: `gap-prod-${pid}`,
        kind: 'missing_product_evidence',
        severity: 'warning',
        productId: pid,
        title: 'Product Has No Attached Evidence Records',
        detail: 'Attach purchase proof, specification sheet, or conformity documentation for audit completeness.',
      });
    }
  }

  const totalCount = records.length;
  const verifiedSharePct = totalCount > 0 ? Math.round((humanVerifiedCount / totalCount) * 100) : 0;
  const hasUnverifiedOnly = totalCount > 0 && humanVerifiedCount === 0;

  let trustStatusBanner = 'No evidence documents attached yet.';
  if (totalCount > 0) {
    if (hasUnverifiedOnly) {
      trustStatusBanner =
        'Uploaded evidence only — zero human-verified records yet. Do not treat unverified uploads as certified compliance proof.';
    } else if (uploadedUnverifiedCount > 0 || underReviewCount > 0) {
      trustStatusBanner = `${humanVerifiedCount} human-verified record(s); ${uploadedUnverifiedCount + underReviewCount} additional record(s) still awaiting verification.`;
    } else {
      trustStatusBanner = `All ${humanVerifiedCount} attached evidence record(s) carry human reviewer sign-off and SHA-256 digests.`;
    }
  }

  return {
    totalCount,
    uploadedUnverifiedCount,
    underReviewCount,
    humanVerifiedCount,
    rejectedCount,
    expiredCount,
    expiringSoonCount,
    verifiedSharePct,
    hasUnverifiedOnly,
    trustStatusBanner,
    gaps,
  };
}
