import type { NotificationItem, Product } from '../types/tracenest';

export interface WarrantyExpiryClassification {
  isExpiringSoon: boolean;
  isExpired: boolean;
  daysRemaining: number | null;
  badgeLabel: string | null;
}

export function classifyWarrantyExpiryWindow(
  warrantyExpiryDate: string | undefined,
  windowDays = 30,
  referenceDateIso = new Date().toISOString().slice(0, 10),
): WarrantyExpiryClassification {
  if (!warrantyExpiryDate || !warrantyExpiryDate.trim()) {
    return { isExpiringSoon: false, isExpired: false, daysRemaining: null, badgeLabel: null };
  }
  const expiryMs = Date.parse(`${warrantyExpiryDate.slice(0, 10)}T00:00:00.000Z`);
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(expiryMs) || Number.isNaN(refMs)) {
    return { isExpiringSoon: false, isExpired: false, daysRemaining: null, badgeLabel: null };
  }

  const daysRemaining = Math.ceil((expiryMs - refMs) / (1000 * 60 * 60 * 24));
  if (daysRemaining < 0) {
    return {
      isExpiringSoon: false,
      isExpired: true,
      daysRemaining,
      badgeLabel: null,
    };
  }
  if (daysRemaining <= windowDays) {
    return {
      isExpiringSoon: true,
      isExpired: false,
      daysRemaining,
      badgeLabel: daysRemaining === 0 ? 'Warranty ends today' : `Expiring in ${daysRemaining}d`,
    };
  }
  return {
    isExpiringSoon: false,
    isExpired: false,
    daysRemaining,
    badgeLabel: null,
  };
}

export function buildWarrantyExpiryDedupeKey(
  ownerId: string,
  productId: string,
  warrantyExpiryDate: string,
): string {
  return `warranty_expiring::${ownerId}::${productId}::${warrantyExpiryDate.slice(0, 10)}`;
}

export function buildWarrantyExpiryNotification(
  product: Product,
  ownerId: string,
  existingNotifications: NotificationItem[],
  options?: {
    windowDays?: number;
    referenceDateIso?: string;
    deliveryChannel?: NotificationItem['deliveryChannel'];
    nowIso?: string;
    idFactory?: () => string;
  },
): NotificationItem | null {
  if (!product.warrantyExpiryDate?.trim()) return null;
  const windowDays = options?.windowDays ?? 30;
  const refIso = options?.referenceDateIso ?? new Date().toISOString().slice(0, 10);
  const check = classifyWarrantyExpiryWindow(product.warrantyExpiryDate, windowDays, refIso);
  if (!check.isExpiringSoon || check.daysRemaining === null) return null;

  const dedupeKey = buildWarrantyExpiryDedupeKey(ownerId, product.id, product.warrantyExpiryDate);
  if (existingNotifications.some((n) => n.dedupeKey === dedupeKey)) {
    return null;
  }

  const nowIso = options?.nowIso ?? new Date().toISOString();
  const id = options?.idFactory ? options.idFactory() : `notif_war_${product.id}_${Date.now()}`;
  const dayText = check.daysRemaining === 0 ? 'today' : `in ${check.daysRemaining} day(s)`;

  return {
    id,
    ownerId,
    productId: product.id,
    noticeId: `warranty_${product.id}`,
    dedupeKey,
    matchStatus: 'warranty_expiring',
    title: `Warranty Expiring ${check.daysRemaining === 0 ? 'Today' : `in ${check.daysRemaining}d`}: ${product.name}`,
    message: `Manufacturer warranty (${product.warrantyProvider || product.brand}) expires ${dayText} on ${product.warrantyExpiryDate}. Download your PDF Warranty Claim Dossier before coverage lapses.`,
    deliveryChannel: options?.deliveryChannel ?? 'in_app',
    deliveryStatus: 'delivered',
    isRead: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
