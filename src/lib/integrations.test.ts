import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateOptionalNotificationIntegrations,
  hasRealCredentialValue,
} from './integrations';

describe('optional notification integrations', () => {
  it('treats missing environment variables as Not Configured', () => {
    const status = evaluateOptionalNotificationIntegrations({});
    assert.equal(status.twilio.configured, false);
    assert.equal(status.twilio.enabled, false);
    assert.equal(status.twilio.status, 'Not Configured');

    assert.equal(status.resend.configured, false);
    assert.equal(status.resend.enabled, false);
    assert.equal(status.resend.status, 'Not Configured');

    assert.equal(status.smtp.configured, false);
    assert.equal(status.smtp.enabled, false);
    assert.equal(status.smtp.status, 'Not Configured');

    assert.equal(status.emailDeliveryReady, false);
  });

  it('rejects partial credentials and placeholder secret strings', () => {
    assert.equal(hasRealCredentialValue(''), false);
    assert.equal(hasRealCredentialValue('   '), false);
    assert.equal(hasRealCredentialValue('MY_RESEND_API_KEY'), false);
    assert.equal(hasRealCredentialValue('YOUR_TWILIO_TOKEN'), false);
    assert.equal(hasRealCredentialValue('placeholder-secret'), false);

    const status = evaluateOptionalNotificationIntegrations({
      TWILIO_ACCOUNT_SID: 'AC123456',
      TWILIO_AUTH_TOKEN: 'YOUR_AUTH_TOKEN',
      TWILIO_FROM_NUMBER: '+14155550100',
      RESEND_API_KEY: 'placeholder',
      SMTP_HOST: 'smtp.example.org',
      SMTP_PORT: 'not-a-port',
      SMTP_USER: 'mailer',
      SMTP_PASS: 'secret',
    });

    assert.equal(status.twilio.status, 'Not Configured');
    assert.equal(status.resend.status, 'Not Configured');
    assert.equal(status.smtp.status, 'Not Configured');
    assert.equal(status.emailDeliveryReady, false);
  });

  it('marks integrations as Configured only when full valid credentials exist without leaking values', () => {
    const fakeSid = 'AC999888777';
    const fakeResend = 're_live_example_key_123';
    const fakePass = 'app-smtp-password';
    const status = evaluateOptionalNotificationIntegrations({
      TWILIO_ACCOUNT_SID: fakeSid,
      TWILIO_AUTH_TOKEN: 'token-value-123',
      TWILIO_FROM_NUMBER: '+14155550101',
      RESEND_API_KEY: fakeResend,
      SMTP_HOST: 'smtp.mailprovider.invalid',
      SMTP_PORT: '587',
      SMTP_USER: 'alerts@tracenest.invalid',
      SMTP_PASS: fakePass,
    });

    assert.equal(status.twilio.configured, true);
    assert.equal(status.twilio.status, 'Configured');
    assert.equal(status.resend.configured, true);
    assert.equal(status.resend.status, 'Configured');
    assert.equal(status.smtp.configured, true);
    assert.equal(status.smtp.status, 'Configured');
    assert.equal(status.emailDeliveryReady, true);

    const serialized = JSON.stringify(status);
    assert.equal(serialized.includes(fakeSid), false);
    assert.equal(serialized.includes(fakeResend), false);
    assert.equal(serialized.includes(fakePass), false);
  });
});
