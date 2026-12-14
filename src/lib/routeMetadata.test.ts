import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRouteMetadata } from './routeMetadata';

test('resolveRouteMetadata returns indexable metadata for public catalog pages', () => {
  const home = resolveRouteMetadata('/');
  assert.match(home.title, /TRACENEST/);
  assert.equal(home.robots, 'index, follow');
  assert.equal(home.isNotFound, undefined);

  const radarNotice = resolveRouteMetadata('/radar/notice-123');
  assert.match(radarNotice.title, /Recall Radar/);
  assert.equal(radarNotice.robots, 'index, follow');
});

test('resolveRouteMetadata enforces noindex on private workspace, auth, and shared passport routes', () => {
  for (const privatePath of [
    '/dashboard',
    '/vault/',
    '/vault/prod-9',
    '/vault/prod-9/edit',
    '/admin/audit-logs',
    '/settings',
    '/login',
    '/passport/share-abc',
  ]) {
    const meta = resolveRouteMetadata(privatePath);
    assert.equal(meta.robots, 'noindex, nofollow', `Expected noindex for ${privatePath}`);
  }
});

test('resolveRouteMetadata marks unknown routes as 404 noindex', () => {
  const missing = resolveRouteMetadata('/this/route/does-not-exist');
  assert.equal(missing.isNotFound, true);
  assert.equal(missing.robots, 'noindex, nofollow');
  assert.match(missing.title, /404/);
});
