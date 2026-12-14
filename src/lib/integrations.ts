export type OptionalIntegrationStateLabel = 'Configured' | 'Not Configured';

export interface OptionalIntegrationChannelStatus {
  configured: boolean;
  enabled: boolean;
  status: OptionalIntegrationStateLabel;
  reason: string;
}

export interface NotificationIntegrationsStatus {
  twilio: OptionalIntegrationChannelStatus;
  resend: OptionalIntegrationChannelStatus;
  smtp: OptionalIntegrationChannelStatus;
  emailDeliveryReady: boolean;
}

const PLACEHOLDER_PATTERN =
  /^(my_|your_|replace_|placeholder|changeme|example|dummy|fake|unset|none|null|undefined|todo)/i;

export function hasRealCredentialValue(value: string | undefined | null): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (PLACEHOLDER_PATTERN.test(trimmed)) return false;
  return true;
}

function isValidPortValue(value: string | undefined | null): boolean {
  if (!hasRealCredentialValue(value)) return false;
  const parsed = Number(value!.trim());
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535;
}

export function evaluateOptionalNotificationIntegrations(
  env: Record<string, string | undefined>,
): NotificationIntegrationsStatus {
  const twilioConfigured =
    hasRealCredentialValue(env.TWILIO_ACCOUNT_SID) &&
    hasRealCredentialValue(env.TWILIO_AUTH_TOKEN) &&
    hasRealCredentialValue(env.TWILIO_FROM_NUMBER);

  const resendConfigured = hasRealCredentialValue(env.RESEND_API_KEY);

  const smtpConfigured =
    hasRealCredentialValue(env.SMTP_HOST) &&
    isValidPortValue(env.SMTP_PORT) &&
    hasRealCredentialValue(env.SMTP_USER) &&
    hasRealCredentialValue(env.SMTP_PASS);

  return {
    twilio: {
      configured: twilioConfigured,
      enabled: twilioConfigured,
      status: twilioConfigured ? 'Configured' : 'Not Configured',
      reason: twilioConfigured
        ? 'Twilio SMS delivery is active.'
        : 'Twilio SMS notifications are optional and currently unconfigured.',
    },
    resend: {
      configured: resendConfigured,
      enabled: resendConfigured,
      status: resendConfigured ? 'Configured' : 'Not Configured',
      reason: resendConfigured
        ? 'Resend email delivery is active.'
        : 'Resend email notifications are optional and currently unconfigured.',
    },
    smtp: {
      configured: smtpConfigured,
      enabled: smtpConfigured,
      status: smtpConfigured ? 'Configured' : 'Not Configured',
      reason: smtpConfigured
        ? 'SMTP email transport is configured.'
        : 'SMTP email delivery is optional and currently unconfigured.',
    },
    emailDeliveryReady: resendConfigured || smtpConfigured,
  };
}

export const DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS: NotificationIntegrationsStatus = {
  twilio: {
    configured: false,
    enabled: false,
    status: 'Not Configured',
    reason: 'Twilio SMS notifications are optional and currently unconfigured.',
  },
  resend: {
    configured: false,
    enabled: false,
    status: 'Not Configured',
    reason: 'Resend email notifications are optional and currently unconfigured.',
  },
  smtp: {
    configured: false,
    enabled: false,
    status: 'Not Configured',
    reason: 'SMTP email delivery is optional and currently unconfigured.',
  },
  emailDeliveryReady: false,
};
