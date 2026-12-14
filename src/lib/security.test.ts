import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotificationDedupeKey,
  canAccessProduct,
  canCreateOrEditNotice,
  canPublishOrWithdrawNotice,
  canVerifyNotice,
  canViewAuditLogs,
  canViewNotice,
  isValidHttpUrl,
  isValidImageUrl,
  safeExternalHref,
  shouldCreateNotification,
  validateNoticeForWorkflow,
} from './security';
import type { NotificationItem, Product, ProductMatch, RecallNotice } from '../types/tracenest';

const sampleProduct: Product = {
  id: 'p1',
  ownerId: 'u1',
  name: 'Kettle',
  brand: 'AromaCraft',
  category: 'Electrical appliances',
  alertSubscription: true,
  highestMatchStatus: 'confirmed_match',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const sampleNotice: RecallNotice = {
  id: 'n1',
  noticeCode: 'BIS-01',
  title: 'Kettle Notice',
  productName: 'Kettle',
  brand: 'AromaCraft',
  category: 'Electrical appliances',
  affectedModels: ['AC-1'],
  affectedBatches: ['B-1'],
  affectedSerialRanges: [],
  issuingAuthority: 'BIS',
  publicationDate: '2026-11-01',
  sourceUrl: 'https://www.bis.gov.in/',
  officialDescription: 'Official description with enough detail.',
  recommendedAction: 'Stop using immediately.',
  status: 'published',
  verificationStatus: 'verified',
  isSeedData: false,
  createdByUid: 'admin1',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

test('isValidHttpUrl allows public https URLs and blocks javascript or private SSRF addresses', () => {
  assert.equal(isValidHttpUrl('https://www.bis.gov.in/recalls'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('http://127.0.0.1:8080/admin'), false);
  assert.equal(isValidHttpUrl('http://169.254.169.254/latest/meta-data/'), false);
});

test('isValidImageUrl permits local assets and public HTTPS URLs while blocking javascript, data, protocol-relative, and traversal strings', () => {
  assert.equal(isValidImageUrl(''), true);
  assert.equal(isValidImageUrl('/src/assets/images/kettle.jpg'), true);
  assert.equal(isValidImageUrl('https://cdn.example.com/kettle.png'), true);
  assert.equal(isValidImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidImageUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isValidImageUrl('//evil.example.com/x.png'), false);
  assert.equal(isValidImageUrl('/src/../secret.txt'), false);
  assert.equal(isValidImageUrl('http://169.254.169.254/img.png'), false);
});

test('validateNoticeForWorkflow requires identifiers and verification before publish', () => {
  const unverified = validateNoticeForWorkflow(
    { ...sampleNotice, verificationStatus: 'pending' },
    'publish',
  );
  assert.equal(unverified.valid, false);

  const missingIdentifiers = validateNoticeForWorkflow(
    { ...sampleNotice, affectedModels: [], affectedBatches: [], affectedSerialRanges: [] },
    'verify',
  );
  assert.equal(missingIdentifiers.valid, false);

  const validPublish = validateNoticeForWorkflow(sampleNotice, 'publish');
  assert.equal(validPublish.valid, true);
});

test('shouldCreateNotification deduplicates identical alerts and skips unverified drafts', () => {
  const match: ProductMatch = {
    id: 'p1__n1',
    ownerId: 'u1',
    productId: 'p1',
    noticeId: 'n1',
    matchStatus: 'confirmed_match',
    matchingRule: 'RULE_1',
    matchingIdentifiers: ['B-1'],
    evidence: 'Exact batch match',
    algorithmVersion: '1.0.0',
    evaluatedAt: '2026-12-01T00:00:00.000Z',
  };

  assert.equal(shouldCreateNotification(match, sampleProduct, sampleNotice, []), true);

  const existing: NotificationItem[] = [
    {
      id: 'notif_1',
      ownerId: 'u1',
      productId: 'p1',
      noticeId: 'n1',
      dedupeKey: buildNotificationDedupeKey('u1', 'p1', 'n1', 'confirmed_match'),
      matchStatus: 'confirmed_match',
      title: 'Alert',
      message: 'Msg',
      deliveryChannel: 'in_app',
      deliveryStatus: 'delivered',
      isRead: false,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  assert.equal(shouldCreateNotification(match, sampleProduct, sampleNotice, existing), false);
  assert.equal(
    shouldCreateNotification(match, sampleProduct, { ...sampleNotice, status: 'draft' }, []),
    false,
  );
});

test('RBAC permission checks isolate consumer, reviewer, and admin privileges', () => {
  assert.equal(canAccessProduct('u1', 'consumer', sampleProduct), true);
  assert.equal(canAccessProduct('u2', 'consumer', sampleProduct), false);
  assert.equal(canAccessProduct('u2', 'admin', sampleProduct), true);

  assert.equal(canViewNotice(null, sampleNotice), true);
  assert.equal(canViewNotice('consumer', { ...sampleNotice, status: 'draft' }), false);
  assert.equal(canViewNotice('reviewer', { ...sampleNotice, status: 'draft' }), true);

  assert.equal(canCreateOrEditNotice('consumer'), false);
  assert.equal(canVerifyNotice('reviewer'), true);
  assert.equal(canPublishOrWithdrawNotice('reviewer'), false);
  assert.equal(canPublishOrWithdrawNotice('admin'), true);
  assert.equal(canViewAuditLogs('consumer'), false);
  assert.equal(canViewAuditLogs('reviewer'), true);
});

test('isValidHttpUrl blocks IPv6 private/loopback/mapped, CGNAT, credentials, and internal single-label hosts', () => {
  assert.equal(isValidHttpUrl('http://0.0.0.0/admin'), false);
  assert.equal(isValidHttpUrl('http://100.64.0.1/internal'), false);
  assert.equal(isValidHttpUrl('http://[::1]:3000/'), false);
  assert.equal(isValidHttpUrl('http://[::ffff:127.0.0.1]/'), false);
  assert.equal(isValidHttpUrl('http://[fe80::1]/'), false);
  assert.equal(isValidHttpUrl('http://[fd00::1]/'), false);
  assert.equal(isValidHttpUrl('https://user:pass@example.com/path'), false);
  assert.equal(isValidHttpUrl('http://service.local/api'), false);
  assert.equal(isValidHttpUrl('http://metadata.internal/latest'), false);
  assert.equal(isValidHttpUrl('http://redis:6379/'), false);
  assert.equal(isValidHttpUrl('https://recalls.consumer.gov/alert?id=42'), true);
});

test('safeExternalHref allows only http and https protocols and blocks active script schemes', () => {
  assert.equal(safeExternalHref('https://www.bis.gov.in/recalls'), 'https://www.bis.gov.in/recalls');
  assert.equal(safeExternalHref('http://example.com/notice'), 'http://example.com/notice');
  assert.equal(safeExternalHref('javascript:alert(document.cookie)'), undefined);
  assert.equal(safeExternalHref('data:text/html,<script>alert(1)</script>'), undefined);
  assert.equal(safeExternalHref('vbscript:msgbox(1)'), undefined);
  assert.equal(safeExternalHref(''), undefined);
  assert.equal(safeExternalHref(null), undefined);
});
