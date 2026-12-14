import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWarrantyExpiryDedupeKey,
  buildWarrantyExpiryNotification,
  classifyWarrantyExpiryWindow,
} from './warrantyAlerts';
import { isAllowedWebhookUrl, isValidE164PhoneNumber } from './security';
import type { Product } from '../types/tracenest';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod_1',
    ownerId: 'usr_1',
    name: 'Aera Pure H13 HEPA Air Purifier',
    brand: 'AeraHome',
    category: 'Electrical appliances',
    warrantyProvider: 'AeraHome Care',
    warrantyExpiryDate: '2026-12-28',
    alertSubscription: true,
    highestMatchStatus: 'no_match',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('classifyWarrantyExpiryWindow flags items expiring within 30 days', () => {
  const within = classifyWarrantyExpiryWindow('2026-12-28', 30, '2026-12-10');
  assert.equal(within.isExpiringSoon, true);
  assert.equal(within.isExpired, false);
  assert.equal(within.daysRemaining, 18);
  assert.equal(within.badgeLabel, 'Expiring in 18d');

  const outside = classifyWarrantyExpiryWindow('2027-02-15', 30, '2026-12-10');
  assert.equal(outside.isExpiringSoon, false);
  assert.equal(outside.badgeLabel, null);

  const expired = classifyWarrantyExpiryWindow('2026-12-01', 30, '2026-12-10');
  assert.equal(expired.isExpiringSoon, false);
  assert.equal(expired.isExpired, true);
});

test('buildWarrantyExpiryNotification creates deduplicated warranty_expiring alert', () => {
  const product = makeProduct();
  const notif = buildWarrantyExpiryNotification(product, 'usr_1', [], {
    referenceDateIso: '2026-12-10',
    nowIso: '2026-12-10T10:00:00.000Z',
    idFactory: () => 'notif_test_1',
  });
  assert.ok(notif);
  assert.equal(notif.matchStatus, 'warranty_expiring');
  assert.equal(notif.dedupeKey, buildWarrantyExpiryDedupeKey('usr_1', 'prod_1', '2026-12-28'));

  const duplicate = buildWarrantyExpiryNotification(product, 'usr_1', [notif], {
    referenceDateIso: '2026-12-10',
  });
  assert.equal(duplicate, null);
});

test('isAllowedWebhookUrl restricts to HTTPS Slack and Discord endpoints only', () => {
  assert.equal(isAllowedWebhookUrl('https://hooks.slack.com/services/T000/B000/XXXX', 'slack'), true);
  assert.equal(isAllowedWebhookUrl('https://discord.com/api/webhooks/12345/abcdef', 'discord'), true);
  assert.equal(isAllowedWebhookUrl('http://hooks.slack.com/services/T000/B000/XXXX', 'slack'), false);
  assert.equal(isAllowedWebhookUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isAllowedWebhookUrl('https://localhost:3000/api/internal'), false);
  assert.equal(isAllowedWebhookUrl('https://hooks.slack.com/services/T000/B000/XXXX', 'discord'), false);
});

test('isValidE164PhoneNumber validates international numbers safely', () => {
  assert.equal(isValidE164PhoneNumber('+14155552671'), true);
  assert.equal(isValidE164PhoneNumber('+919876543210'), true);
  assert.equal(isValidE164PhoneNumber('9876543210'), false);
  assert.equal(isValidE164PhoneNumber('+012345'), false);
});
