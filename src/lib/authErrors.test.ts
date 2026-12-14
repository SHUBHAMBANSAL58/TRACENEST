import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatApiHttpError,
  formatFirebaseAuthError,
  parseJsonResponse,
} from './authErrors';

test('parseJsonResponse parses valid JSON and rejects plain-text Vercel 404 bodies safely', async () => {
  const plainNotFound = new Response('The page could not be found\n', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
  const parsed404 = await parseJsonResponse(plainNotFound);
  assert.equal(parsed404.data, null);
  assert.match(parsed404.rawText, /The page could not be found/);
  assert.match(
    formatApiHttpError(404, parsed404.data, 'Login failed.'),
    /API route not found \(HTTP 404\)/,
  );

  const jsonErr = new Response(JSON.stringify({ error: 'Invalid email or password.' }), {
    status: 401,
    headers: { 'content-type': 'application/json' },
  });
  const parsed401 = await parseJsonResponse<{ error?: string }>(jsonErr);
  assert.deepEqual(parsed401.data, { error: 'Invalid email or password.' });
  assert.equal(formatApiHttpError(401, parsed401.data, 'Login failed.'), 'Invalid email or password.');

  const html502 = new Response('<!DOCTYPE html><html><body>Bad Gateway</body></html>', {
    status: 502,
    headers: { 'content-type': 'text/html' },
  });
  const parsed502 = await parseJsonResponse(html502);
  assert.equal(parsed502.data, null);
  assert.match(formatApiHttpError(502, parsed502.data, 'Fallback'), /HTTP 502/);
});

test('formatFirebaseAuthError translates auth/unauthorized-domain into actionable guidance', () => {
  const err = Object.assign(new Error('Firebase: Error (auth/unauthorized-domain).'), {
    code: 'auth/unauthorized-domain',
  });
  const msg = formatFirebaseAuthError(err, {
    hostname: 'tracenest-ten.vercel.app',
    projectId: 'molten-gradient-rbvhw',
  });
  assert.match(msg, /tracenest-ten\.vercel\.app/);
  assert.match(msg, /Authorized domains/);
  assert.match(msg, /molten-gradient-rbvhw/);

  const popupErr = new Error('Firebase: Error (auth/popup-blocked).');
  assert.match(formatFirebaseAuthError(popupErr), /blocked the Google Sign-In popup/i);
});
