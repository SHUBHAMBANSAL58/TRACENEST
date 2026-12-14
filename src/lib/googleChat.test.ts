import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRecallDispatchMessage,
  GOOGLE_CHAT_CONSOLE_CONFIG_URL,
  parseGoogleChatApiError,
} from './googleChat';

describe('Google Chat Error Parser & Dispatch Formatter', () => {
  it('classifies HTTP 404 Chat app not found with Cloud Console link', () => {
    const body = JSON.stringify({
      error: {
        code: 404,
        message:
          'Google Chat app not found. To create a Chat app, you must turn on the Chat API and configure the app in the Google Cloud console.',
      },
    });
    const info = parseGoogleChatApiError(404, body);
    assert.equal(info.code, 'CHAT_APP_NOT_CONFIGURED');
    assert.equal(info.status, 404);
    assert.equal(info.consoleUrl, GOOGLE_CHAT_CONSOLE_CONFIG_URL);
    assert.match(info.message, /Google Chat app not found/i);
  });

  it('classifies HTTP 401 as requiring re-authentication', () => {
    const info = parseGoogleChatApiError(401, '{"error":{"message":"Invalid Credentials"}}');
    assert.equal(info.code, 'UNAUTHORIZED');
    assert.equal(info.requiresReauth, true);
  });

  it('classifies HTTP 403 with Business/Enterprise Workspace guidance', () => {
    const info = parseGoogleChatApiError(403, '{"error":{"message":"The caller does not have permission"}}');
    assert.equal(info.code, 'FORBIDDEN');
    assert.match(info.message, /Business or Enterprise Google Workspace/i);
  });

  it('formats structured recall dispatch message cleanly', () => {
    const msg = formatRecallDispatchMessage({
      brand: 'HearthLine',
      productName: 'QuickWave Convection 28L',
      modelNumber: 'QW-2800C',
      batchNumber: 'HL-BATCH-09B',
      noticeCode: 'BIS-2026-014',
      noticeTitle: 'Door Interlock Switch Inspection',
      severity: 'high',
      issuingAuthority: 'Central Consumer Protection Authority',
      actionRequired: 'Discontinue use and schedule latch inspection.',
    });
    assert.match(msg, /TRACENEST Safety & Passport Alert/);
    assert.match(msg, /BIS-2026-014/);
    assert.match(msg, /HIGH/);
    assert.match(msg, /HL-BATCH-09B/);
    assert.match(msg, /Discontinue use/);
  });
});
