import type {
  NotificationItem,
  Product,
  ProductMatch,
  RecallNotice,
  UserRole,
} from '../types/tracenest';

function isPrivateOrReservedIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) {
    return false;
  }
  const octets = parts.map((p) => Number(p));
  if (octets.some((o) => o < 0 || o > 255)) {
    return true;
  }
  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateOrReservedIpv6(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host.includes(':')) return false;
  const clean = host.split('%')[0];
  if (clean === '::' || clean === '::1') return true;
  if (/^(0+:){7}0*[01]$/.test(clean)) return true;
  if (/^(fe[89ab][0-9a-f]|fc[0-9a-f]{2}|fd[0-9a-f]{2}|ff[0-9a-f]{2}):/i.test(clean)) {
    return true; // link-local fe80::/10, ULA fc00::/7, multicast ff00::/8
  }
  if (clean.startsWith('::ffff:')) {
    const mapped = clean.slice('::ffff:'.length);
    if (isPrivateOrReservedIpv4(mapped)) return true;
    const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      if (isPrivateOrReservedIpv4(ipv4)) return true;
    }
    return true;
  }
  return false;
}

export function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
    if (!hostname) return false;
    if (
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      hostname.endsWith('.localdomain')
    ) {
      return false;
    }
    if (isPrivateOrReservedIpv4(hostname) || isPrivateOrReservedIpv6(hostname)) {
      return false;
    }
    // Reject single-label intranet hostnames without dots (e.g. http://metadata or http://redis)
    if (!hostname.includes(':') && !hostname.includes('.')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function safeExternalHref(rawUrl: string | undefined | null): string | undefined {
  if (!rawUrl) return undefined;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

export function isValidImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return /^\/[a-zA-Z0-9_.\-/]+$/.test(trimmed) && !trimmed.includes('..');
  }
  return isValidHttpUrl(trimmed);
}

const ALLOWED_WEBHOOK_HOSTS: Record<'slack' | 'discord', readonly string[]> = {
  slack: ['hooks.slack.com'],
  discord: ['discord.com', 'discordapp.com'],
};

export function isAllowedWebhookUrl(rawUrl: string, provider?: 'slack' | 'discord'): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = provider
      ? ALLOWED_WEBHOOK_HOSTS[provider]
      : [...ALLOWED_WEBHOOK_HOSTS.slack, ...ALLOWED_WEBHOOK_HOSTS.discord];
    if (!allowedHosts.includes(host)) return false;
    if (host === 'hooks.slack.com') {
      return parsed.pathname.startsWith('/services/');
    }
    return parsed.pathname.startsWith('/api/webhooks/');
  } catch {
    return false;
  }
}

export function isValidE164PhoneNumber(raw: string): boolean {
  const cleaned = raw.trim();
  if (!cleaned) return true;
  return /^\+[1-9]\d{6,14}$/.test(cleaned);
}

export interface NoticeValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateNoticeForWorkflow(
  notice: Partial<RecallNotice>,
  targetAction: 'save_draft' | 'verify' | 'publish',
): NoticeValidationResult {
  const errors: string[] = [];

  if (!notice.title || notice.title.trim().length < 4) {
    errors.push('Notice title must be at least 4 characters.');
  }
  if (!notice.productName || notice.productName.trim().length < 2) {
    errors.push('Affected product name is required.');
  }
  if (!notice.brand || notice.brand.trim().length < 1) {
    errors.push('Brand name is required.');
  }
  if (!notice.issuingAuthority || notice.issuingAuthority.trim().length < 2) {
    errors.push('Issuing authority is required.');
  }
  if (!notice.sourceUrl || !isValidHttpUrl(notice.sourceUrl)) {
    errors.push('A valid public http(s) official source URL is required.');
  }
  if (!notice.officialDescription || notice.officialDescription.trim().length < 10) {
    errors.push('Official description must be at least 10 characters.');
  }
  if (!notice.recommendedAction || notice.recommendedAction.trim().length < 5) {
    errors.push('Recommended consumer action from the original source is required.');
  }

  if (targetAction === 'verify' || targetAction === 'publish') {
    const hasIdentifier =
      (notice.affectedModels?.length ?? 0) > 0 ||
      (notice.affectedBatches?.length ?? 0) > 0 ||
      (notice.affectedSerialRanges?.length ?? 0) > 0;
    if (!hasIdentifier) {
      errors.push('At least one affected identifier (model, batch/lot, or serial range) is required for verification.');
    }
    if (!notice.publicationDate || notice.publicationDate.trim().length < 4) {
      errors.push('Official publication date is required before verification.');
    }
  }

  if (targetAction === 'publish') {
    if (notice.verificationStatus !== 'verified') {
      errors.push('Notice must pass human verification before publication.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function buildNotificationDedupeKey(
  ownerId: string,
  productId: string,
  noticeId: string,
  matchStatus: 'confirmed_match' | 'potential_match',
): string {
  return `${ownerId}::${productId}::${noticeId}::${matchStatus}`;
}

export function shouldCreateNotification(
  match: ProductMatch,
  product: Product,
  notice: RecallNotice,
  existingNotifications: NotificationItem[],
): boolean {
  if (match.matchStatus === 'no_match') return false;
  if (!product.alertSubscription) return false;
  if (notice.status !== 'published' || notice.verificationStatus !== 'verified') return false;

  const key = buildNotificationDedupeKey(
    match.ownerId,
    match.productId,
    match.noticeId,
    match.matchStatus,
  );

  return !existingNotifications.some((n) => n.dedupeKey === key);
}

export function canAccessProduct(actorUid: string, actorRole: UserRole, product: Product): boolean {
  if (actorRole === 'admin') return true;
  return product.ownerId === actorUid;
}

export function canViewNotice(actorRole: UserRole | null, notice: RecallNotice): boolean {
  if (notice.status === 'published') return true;
  return actorRole === 'reviewer' || actorRole === 'admin';
}

export function canCreateOrEditNotice(actorRole: UserRole | null): boolean {
  return actorRole === 'reviewer' || actorRole === 'admin';
}

export function canVerifyNotice(actorRole: UserRole | null): boolean {
  return actorRole === 'reviewer' || actorRole === 'admin';
}

export function canPublishOrWithdrawNotice(actorRole: UserRole | null): boolean {
  return actorRole === 'admin';
}

export function canManageUsers(actorRole: UserRole | null): boolean {
  return actorRole === 'admin';
}

export function canViewAuditLogs(actorRole: UserRole | null): boolean {
  return actorRole === 'reviewer' || actorRole === 'admin';
}
