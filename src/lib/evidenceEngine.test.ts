import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionEvidenceState,
  computeContentSha256Hex,
  evaluateEvidenceExpiry,
  evaluateEvidenceTrustSummary,
  isValidSha256Hex,
} from './evidenceEngine';
import type { EvidenceRecord } from '../types/tracenest';

const SAMPLE_HASH = 'a'.repeat(64);

function makeRecord(overrides: Partial<EvidenceRecord> = {}): EvidenceRecord {
  return {
    id: 'ev_01',
    ownerId: 'user_1',
    productId: 'prod_1',
    title: 'Sample Conformity Declaration',
    docType: 'conformity_declaration',
    verificationState: 'uploaded_unverified',
    sha256Digest: SAMPLE_HASH,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('computeContentSha256Hex computes valid deterministic 64-char SHA-256 digests', async () => {
  const hash1 = await computeContentSha256Hex('TRACENEST-EVIDENCE-PAYLOAD');
  const hash2 = await computeContentSha256Hex('TRACENEST-EVIDENCE-PAYLOAD');
  const hash3 = await computeContentSha256Hex('MODIFIED-PAYLOAD');

  assert.equal(hash1, hash2);
  assert.notEqual(hash1, hash3);
  assert.ok(isValidSha256Hex(hash1));
  assert.equal(isValidSha256Hex('short'), false);
});

test('canTransitionEvidenceState blocks consumer self-certification and allows reviewer verification', () => {
  const selfVerify = canTransitionEvidenceState('uploaded_unverified', 'human_verified', 'consumer');
  assert.equal(selfVerify.allowed, false);

  const submitReview = canTransitionEvidenceState('uploaded_unverified', 'under_review', 'consumer');
  assert.equal(submitReview.allowed, true);

  const reviewerVerify = canTransitionEvidenceState('under_review', 'human_verified', 'reviewer');
  assert.equal(reviewerVerify.allowed, true);

  const adminReject = canTransitionEvidenceState('under_review', 'rejected', 'admin');
  assert.equal(adminReject.allowed, true);
});

test('evaluateEvidenceExpiry classifies expired and expiring soon evidence accurately', () => {
  const expired = evaluateEvidenceExpiry('2026-05-01', '2026-06-01');
  assert.equal(expired.expired, true);
  assert.equal(expired.expiringSoon, false);

  const soon = evaluateEvidenceExpiry('2026-06-20', '2026-06-01');
  assert.equal(soon.expired, false);
  assert.equal(soon.expiringSoon, true);
  assert.equal(soon.daysRemaining, 19);

  const active = evaluateEvidenceExpiry('2027-06-01', '2026-06-01');
  assert.equal(active.expired, false);
  assert.equal(active.expiringSoon, false);
});

test('evaluateEvidenceTrustSummary cleanly separates uploaded_unverified from human_verified and detects gaps', () => {
  const records: EvidenceRecord[] = [
    makeRecord({ id: 'ev_1', productId: 'prod_1', verificationState: 'uploaded_unverified' }),
    makeRecord({ id: 'ev_2', productId: 'prod_2', verificationState: 'human_verified', expiresAt: '2026-01-01' }),
    makeRecord({ id: 'ev_3', productId: 'prod_2', verificationState: 'rejected', reviewerNotes: 'Blurry label' }),
  ];

  const summary = evaluateEvidenceTrustSummary(records, ['prod_1', 'prod_2', 'prod_3'], '2026-06-01');
  assert.equal(summary.totalCount, 3);
  assert.equal(summary.uploadedUnverifiedCount, 1);
  assert.equal(summary.humanVerifiedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.expiredCount, 1);
  assert.equal(summary.verifiedSharePct, 33);
  assert.equal(summary.hasUnverifiedOnly, false);

  const gapKinds = new Set(summary.gaps.map((g) => g.kind));
  assert.ok(gapKinds.has('unverified_upload'));
  assert.ok(gapKinds.has('expired_evidence'));
  assert.ok(gapKinds.has('rejected_evidence'));
  assert.ok(gapKinds.has('missing_product_evidence'));
});
