import test from 'node:test';
import assert from 'node:assert/strict';
import {
  removeInvestigationTrayItem,
  sanitizeInvestigationTray,
  upsertInvestigationTrayItem,
} from './investigationTray';

test('investigationTray deduplicates, caps length, sanitizes routes, and removes entries safely', () => {
  const dirty = sanitizeInvestigationTray([
    { id: 'prod:1', kind: 'product', label: 'AeroHeat Kettle', to: '/vault/1' },
    { id: 'prod:1', kind: 'product', label: 'Duplicate Ignored', to: '/vault/1' },
    { id: 'bad_route', kind: 'notice', label: 'XSS check', to: 'javascript:alert(1)' },
    { id: '', kind: 'product', label: 'No ID' },
  ]);
  assert.equal(dirty.length, 2);
  assert.equal(dirty[0].label, 'AeroHeat Kettle');
  assert.equal(dirty[1].to, '/dashboard');

  const updated = upsertInvestigationTrayItem(dirty, {
    id: 'notice:bis-1',
    kind: 'notice',
    label: 'BIS-2025-104',
    sublabel: 'Confirmed Recall',
    to: '/radar/bis-1',
  });
  assert.equal(updated.length, 3);
  assert.equal(updated[0].id, 'notice:bis-1');

  const removed = removeInvestigationTrayItem(updated, 'prod:1');
  assert.equal(removed.length, 2);
  assert.ok(removed.every((i) => i.id !== 'prod:1'));
});
