import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { parseJsonResponse } from './authErrors';
import { buildPublicPassportPayload } from './lifecycle';
import { evaluateProductAgainstAllNotices } from './matchingEngine';
import { buildNotificationDedupeKey, shouldCreateNotification } from './security';
import { computeDigitalThreadImpact } from './titan';
import {
  SEED_OFFICIAL_SOURCES,
  SEED_RECALL_NOTICES,
  SEED_REGULATORY_DOCUMENTS,
  SEED_REGULATORY_SOURCES,
} from './seedData';
import { buildWarrantyExpiryNotification } from './warrantyAlerts';
import {
  DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS,
  type NotificationIntegrationsStatus,
} from './integrations';
import {
  computeContentSha256Hex,
  evaluateEvidenceTrustSummary,
  isValidSha256Hex,
  type EvidenceTrustSummary,
} from './evidenceEngine';
import type {
  AdrStatus,
  AiEngineeringDraft,
  AiEvalSuiteReport,
  AnalyticsQueryResult,
  ArchitecturalDecisionRecord,
  AuditLogEntry,
  AutonomousWorkflow,
  BomLifecycleState,
  BoundedOrchestratorResult,
  BomNode,
  BomNodeType,
  ClaimConflictCandidate,
  ClaimReconciliationRecord,
  ComplianceAuditEntry,
  ComplianceAuditEventType,
  ConfigurationBaseline,
  CyberAdvisoryRecord,
  CyberPassport,
  CyberReviewStatus,
  CyberSoftwareComponent,
  DigitalThreadImpactResult,
  EcoSeverity,
  EcoStatus,
  EngineeringChangeOrder,
  EvidenceDocumentType,
  EvidenceRecord,
  EvidenceVerificationState,
  FirmwareUpdateRecord,
  ForensicAuditReport,
  HorizonAgentExecutionLog,
  HorizonAgentId,
  HorizonAgentProfile,
  HorizonAgentRunResult,
  HorizonPipelineExecutionResult,
  IntegrationConnectorSpec,
  LifecycleStage,
  ManufacturingBatchRecord,
  MaterialDeclaration,
  MaterialReviewStatus,
  MbseInterfaceLink,
  MbseInterfaceType,
  NexusDecisionProposal,
  NexusOrchestrationResult,
  NexusProposalDomain,
  NotificationItem,
  OfficialSource,
  PassportShareSettings,
  Product,
  ProductCategory,
  ProductCollaborationNote,
  ProductCollaborationStatus,
  ProductLifecycleEvent,
  ProductMatch,
  ProductRequirement,
  PublicProductPassport,
  QualityCaseRecord,
  QualityCaseSeverity,
  QualityCaseStatus,
  QualityInspectionType,
  RecallActionOutcome,
  RecallActionRecord,
  RecallActionStage,
  RecallNotice,
  RegulatoryDocument,
  RegulatoryDocumentStatus,
  RegulatoryDraftAssessment,
  RegulatoryObligation,
  RegulatoryObligationStatus,
  RegulatorySource,
  ReleaseGateReport,
  RequirementStatus,
  RequirementType,
  RestrictedSubstanceEntry,
  ServiceSparePartRecord,
  TestLabReport,
  TrustScanQueryInput,
  TrustScanReport,
  UserRole,
  WorkInstructionRecord,
  WorkflowExecutionTrace,
  WorkflowStep,
  UserSessionProfile,
} from '../types/tracenest';

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function makeClientId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function fetchProducts(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<Product[]> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ products: Product[] }>('/api/products');
    return res.products;
  }

  const colPath = `users/${user.uid}/products`;
  try {
    const q = query(collection(db, 'users', user.uid, 'products'), where('ownerId', '==', user.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<Product, 'createdAt' | 'updatedAt' | 'lastCheckedAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
        lastCheckedAt: data.lastCheckedAt ? tsToIso(data.lastCheckedAt) : undefined,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function fetchPublishedAndAuthorizedNotices(
  user: UserSessionProfile | null,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RecallNotice[]> {
  if (!user || user.authMode !== 'firebase') {
    const res = await apiFetch<{ notices: RecallNotice[] }>('/api/notices');
    return res.notices;
  }

  const isPrivileged = user.role === 'reviewer' || user.role === 'admin';
  const colPath = 'notices';
  try {
    const q = isPrivileged
      ? query(collection(db, 'notices'), limit(100))
      : query(collection(db, 'notices'), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    const firestoreNotices = snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<RecallNotice, 'createdAt' | 'updatedAt' | 'lastReviewedAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
        lastReviewedAt: data.lastReviewedAt ? tsToIso(data.lastReviewedAt) : undefined,
      };
    });

    // Include seed notices if Firestore notices collection hasn't been populated yet
    const existingIds = new Set(firestoreNotices.map((n) => n.id));
    const fallbackSeeds = SEED_RECALL_NOTICES.filter(
      (s) => !existingIds.has(s.id) && (s.status === 'published' || isPrivileged),
    );
    return [...firestoreNotices, ...fallbackSeeds];
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function fetchSources(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<OfficialSource[]> {
  try {
    const res = await apiFetch<{ sources: OfficialSource[] }>('/api/sources');
    return res.sources;
  } catch {
    return SEED_OFFICIAL_SOURCES;
  }
}

export async function saveProductRecord(
  user: UserSessionProfile,
  payload: Omit<Product, 'id' | 'ownerId' | 'highestMatchStatus' | 'lastCheckedAt' | 'createdAt' | 'updatedAt'>,
  existingId: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<Product> {
  if (user.authMode !== 'firebase') {
    if (existingId) {
      const res = await apiFetch<{ product: Product }>(`/api/products/${existingId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      return res.product;
    }
    const res = await apiFetch<{ product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.product;
  }

  const productId = existingId || makeClientId('prod');
  const docPath = `users/${user.uid}/products/${productId}`;
  const docRef = doc(db, 'users', user.uid, 'products', productId);

  const notices = await fetchPublishedAndAuthorizedNotices(user, apiFetch);
  const draftProduct: Product = {
    ...payload,
    id: productId,
    ownerId: user.uid,
    highestMatchStatus: 'no_match',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const { matches, highestMatchStatus } = evaluateProductAgainstAllNotices(draftProduct, notices);

  const sanitizedPayload = Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined),
  );

  try {
    if (existingId) {
      await updateDoc(docRef, {
        ...sanitizedPayload,
        highestMatchStatus,
        lastCheckedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: productId,
        ownerId: user.uid,
        ...sanitizedPayload,
        highestMatchStatus,
        lastCheckedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const regEvtId = makeClientId('evt');
      await setDoc(doc(db, 'users', user.uid, 'lifecycleEvents', regEvtId), {
        id: regEvtId,
        ownerId: user.uid,
        productId,
        stage: 'REGISTRATION',
        title: 'Registered in TRACENEST Vault',
        description: `Product passport initialized for ${payload.brand} ${payload.name}.`,
        eventDate: new Date().toISOString().slice(0, 10),
        provenance: 'platform_generated_analysis',
        createdAt: serverTimestamp(),
      });
      if (payload.purchaseDate) {
        const buyEvtId = makeClientId('evt');
        await setDoc(doc(db, 'users', user.uid, 'lifecycleEvents', buyEvtId), {
          id: buyEvtId,
          ownerId: user.uid,
          productId,
          stage: 'PURCHASE',
          title: payload.seller ? `Purchased from ${payload.seller}` : 'Product Purchased',
          description: payload.purchasePrice
            ? `Recorded purchase for ${payload.currency || 'INR'} ${payload.purchasePrice}.`
            : 'Initial purchase date recorded.',
          eventDate: payload.purchaseDate,
          provenance: 'user_submitted_information',
          ...(payload.seller ? { providerName: payload.seller } : {}),
          ...(payload.purchasePrice ? { cost: payload.purchasePrice } : {}),
          createdAt: serverTimestamp(),
        });
      }
    }

    await recordComplianceAuditEntry(
      user,
      {
        eventType: existingId ? 'product_modified' : 'product_created',
        productId,
        productName: payload.name,
        batchOrLot: payload.batchNumber || payload.lotNumber || undefined,
        summary: existingId
          ? `Modified ${payload.brand} ${payload.name} in Vault.`
          : `Registered ${payload.brand} ${payload.name} in Vault.`,
      },
      apiFetch,
    ).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }

  await syncMatchesAndNotificationsInFirestore(user, { ...draftProduct, highestMatchStatus }, matches, notices);
  return { ...draftProduct, highestMatchStatus };
}

async function syncMatchesAndNotificationsInFirestore(
  user: UserSessionProfile,
  product: Product,
  matches: ProductMatch[],
  notices: RecallNotice[],
) {
  for (const match of matches) {
    const matchPath = `users/${user.uid}/matches/${match.id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'matches', match.id), {
        id: match.id,
        ownerId: user.uid,
        productId: match.productId,
        noticeId: match.noticeId,
        matchStatus: match.matchStatus,
        matchingRule: match.matchingRule,
        matchingIdentifiers: match.matchingIdentifiers,
        evidence: match.evidence,
        algorithmVersion: match.algorithmVersion,
        evaluatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, matchPath);
    }
  }

  const existingNotifs = await fetchNotifications(
    user,
    async <T,>() => ({ notifications: [] }) as T,
  );
  for (const match of matches) {
    const notice = notices.find((n) => n.id === match.noticeId);
    if (!notice) continue;
    if (shouldCreateNotification(match, product, notice, existingNotifs)) {
      const notifId = makeClientId('notif');
      const matchStatus = match.matchStatus as 'confirmed_match' | 'potential_match';
      const dedupeKey = buildNotificationDedupeKey(user.uid, product.id, notice.id, matchStatus);
      const notifPath = `users/${user.uid}/notifications/${notifId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'notifications', notifId), {
          id: notifId,
          ownerId: user.uid,
          productId: product.id,
          noticeId: notice.id,
          dedupeKey,
          matchStatus,
          title:
            matchStatus === 'confirmed_match'
              ? `Confirmed Identifier Match: ${product.name}`
              : `Potential Match Requires Review: ${product.name}`,
          message: `${match.evidence} Recommended action: ${notice.recommendedAction}`,
          deliveryChannel: user.emailAlertsEnabled ? 'email_and_in_app' : 'in_app',
          deliveryStatus: 'delivered',
          isRead: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, notifPath);
      }
    }
  }
}

export async function removeProductRecord(
  user: UserSessionProfile,
  productId: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<void> {
  if (user.authMode !== 'firebase') {
    await apiFetch(`/api/products/${productId}`, { method: 'DELETE' });
    return;
  }
  const docPath = `users/${user.uid}/products/${productId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function fetchMatchesForProduct(
  user: UserSessionProfile,
  productId: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ProductMatch[]> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ matches: ProductMatch[] }>(`/api/products/${productId}/matches`);
    return res.matches;
  }
  const colPath = `users/${user.uid}/matches`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'matches'),
      where('ownerId', '==', user.uid),
      where('productId', '==', productId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<ProductMatch, 'evaluatedAt'>),
        id: d.id,
        evaluatedAt: tsToIso(data.evaluatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function recheckProductSafety(
  user: UserSessionProfile,
  product: Product,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{ product: Product; matches: ProductMatch[]; newNotifications: number }> {
  if (user.authMode !== 'firebase') {
    return apiFetch(`/api/products/${product.id}/recheck`, { method: 'POST' });
  }
  const notices = await fetchPublishedAndAuthorizedNotices(user, apiFetch);
  const { matches, highestMatchStatus } = evaluateProductAgainstAllNotices(product, notices);
  const docPath = `users/${user.uid}/products/${product.id}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'products', product.id), {
      highestMatchStatus,
      lastCheckedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
  await syncMatchesAndNotificationsInFirestore(user, { ...product, highestMatchStatus }, matches, notices);
  await recordComplianceAuditEntry(
    user,
    {
      eventType: 'recall_check',
      productId: product.id,
      productName: product.name,
      batchOrLot: product.batchNumber || product.lotNumber || undefined,
      summary: `Executed recall check on ${product.name}: ${highestMatchStatus.replace('_', ' ')} (${matches.length} signal(s)).`,
    },
    apiFetch,
  ).catch(() => {});
  return {
    product: { ...product, highestMatchStatus, lastCheckedAt: new Date().toISOString() },
    matches,
    newNotifications: matches.length,
  };
}

export interface BulkRecallScanSummary {
  scannedCount: number;
  confirmedCount: number;
  potentialCount: number;
  noMatchCount: number;
  newNotifications: number;
  scannedAt: string;
}

export async function recheckAllUserProducts(
  user: UserSessionProfile,
  products: Product[],
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<BulkRecallScanSummary> {
  let confirmedCount = 0;
  let potentialCount = 0;
  let noMatchCount = 0;
  let newNotifications = 0;

  for (const product of products) {
    const res = await recheckProductSafety(user, product, apiFetch);
    newNotifications += res.newNotifications;
    if (res.product.highestMatchStatus === 'confirmed_match') {
      confirmedCount += 1;
    } else if (res.product.highestMatchStatus === 'potential_match') {
      potentialCount += 1;
    } else {
      noMatchCount += 1;
    }
  }

  return {
    scannedCount: products.length,
    confirmedCount,
    potentialCount,
    noMatchCount,
    newNotifications,
    scannedAt: new Date().toISOString(),
  };
}

export async function fetchNotifications(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<NotificationItem[]> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
    return res.notifications;
  }
  const colPath = `users/${user.uid}/notifications`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'notifications'),
      where('ownerId', '==', user.uid),
      limit(100),
    );
    const snap = await getDocs(q);
    const list: NotificationItem[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<NotificationItem, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });

    // Surface dynamic 30-day warranty expiry alerts in Firebase mode too
    const products = await fetchProducts(user, apiFetch);
    for (const p of products) {
      const warNotif = buildWarrantyExpiryNotification(p, user.uid, list, {
        windowDays: Math.min(30, user.warrantyReminderDays ?? 30),
        deliveryChannel: user.emailAlertsEnabled ? 'email_and_in_app' : 'in_app',
      });
      if (warNotif) {
        list.unshift(warNotif);
      }
    }

    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function markNotificationAsRead(
  user: UserSessionProfile,
  notificationId: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<void> {
  if (user.authMode !== 'firebase') {
    await apiFetch(`/api/notifications/${notificationId}/read`, { method: 'PATCH' });
    return;
  }
  const docPath = `users/${user.uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'notifications', notificationId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

// --- Admin Operations ---
export async function adminCreateNotice(
  user: UserSessionProfile,
  payload: Record<string, unknown>,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RecallNotice> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ notice: RecallNotice }>('/api/admin/notices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.notice;
  }

  const noticeId = makeClientId('notice');
  const docPath = `notices/${noticeId}`;
  try {
    await setDoc(doc(db, 'notices', noticeId), {
      id: noticeId,
      ...payload,
      status: 'pending_verification',
      verificationStatus: 'pending',
      isSeedData: Boolean(payload.isSeedData),
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await appendFirestoreAuditLog(user.uid, 'NOTICE_DRAFT_CREATED', 'RecallNotice', noticeId, `Created draft notice ${String(payload.noticeCode)}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }

  return {
    id: noticeId,
    ...(payload as any),
    status: 'pending_verification',
    verificationStatus: 'pending',
    createdByUid: user.uid,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function adminVerifyNotice(
  user: UserSessionProfile,
  noticeId: string,
  decision: 'verified' | 'rejected',
  evidenceNotes: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<void> {
  if (user.authMode !== 'firebase') {
    await apiFetch(`/api/admin/notices/${noticeId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ decision, evidenceNotes }),
    });
    return;
  }

  const docPath = `notices/${noticeId}`;
  try {
    await updateDoc(doc(db, 'notices', noticeId), {
      verificationStatus: decision,
      status: decision === 'verified' ? 'verified' : 'rejected',
      verifiedByUid: user.uid,
      lastReviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...(evidenceNotes ? { evidenceNotes } : {}),
    });
    await appendFirestoreAuditLog(
      user.uid,
      decision === 'verified' ? 'NOTICE_VERIFIED' : 'NOTICE_REJECTED',
      'RecallNotice',
      noticeId,
      `${decision === 'verified' ? 'Verified' : 'Rejected'} notice ${noticeId}.`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function adminPublishNotice(
  user: UserSessionProfile,
  noticeId: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<number> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ newNotifications: number }>(`/api/admin/notices/${noticeId}/publish`, {
      method: 'POST',
    });
    return res.newNotifications;
  }

  const docPath = `notices/${noticeId}`;
  try {
    await updateDoc(doc(db, 'notices', noticeId), {
      status: 'published',
      verificationStatus: 'verified',
      verifiedByUid: user.uid,
      lastReviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await appendFirestoreAuditLog(user.uid, 'NOTICE_PUBLISHED', 'RecallNotice', noticeId, `Published notice ${noticeId}.`);
    // Recalculate current admin's own vault products
    const myProducts = await fetchProducts(user, apiFetch);
    let created = 0;
    for (const p of myProducts) {
      const r = await recheckProductSafety(user, p, apiFetch);
      created += r.newNotifications;
    }
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function adminWithdrawNotice(
  user: UserSessionProfile,
  noticeId: string,
  reason: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<void> {
  if (user.authMode !== 'firebase') {
    await apiFetch(`/api/admin/notices/${noticeId}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return;
  }
  const docPath = `notices/${noticeId}`;
  try {
    await updateDoc(doc(db, 'notices', noticeId), {
      status: 'withdrawn',
      evidenceNotes: reason,
      updatedAt: serverTimestamp(),
    });
    await appendFirestoreAuditLog(user.uid, 'NOTICE_WITHDRAWN', 'RecallNotice', noticeId, `Withdrew notice ${noticeId}.`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

async function appendFirestoreAuditLog(
  actorUid: string,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
) {
  const logId = makeClientId('audit');
  await setDoc(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid,
    action,
    targetType,
    targetId,
    summary,
    createdAt: serverTimestamp(),
  });
}

export async function fetchAuditLogs(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<AuditLogEntry[]> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs');
    return res.logs;
  }
  const colPath = 'auditLogs';
  try {
    const q = query(collection(db, 'auditLogs'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<AuditLogEntry, 'createdAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function fetchAdminUsers(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<Array<{ uid: string; email?: string; displayName: string; role: UserRole; createdAt: string }>> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ users: any[] }>('/api/admin/users');
    return res.users;
  }
  const colPath = 'users';
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        displayName: data.displayName || d.id,
        role: (data.role as UserRole) || 'consumer',
        createdAt: tsToIso(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function adminUpdateUserRole(
  user: UserSessionProfile,
  targetUid: string,
  role: UserRole,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<void> {
  if (user.authMode !== 'firebase') {
    await apiFetch(`/api/admin/users/${targetUid}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    return;
  }
  const docPath = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role,
      updatedAt: serverTimestamp(),
    });
    await appendFirestoreAuditLog(user.uid, 'USER_ROLE_UPDATED', 'User', targetUid, `Changed role for ${targetUid} to ${role}.`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

// --- Release 2: Lifecycle Events, Recall Actions, QR Passports & TrustScan ---

export async function fetchLifecycleEvents(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  productId?: string,
): Promise<ProductLifecycleEvent[]> {
  if (user.authMode !== 'firebase') {
    const endpoint = productId ? `/api/products/${productId}/events` : '/api/lifecycle-events';
    const res = await apiFetch<{ events: ProductLifecycleEvent[] }>(endpoint);
    return res.events;
  }

  const colPath = `users/${user.uid}/lifecycleEvents`;
  try {
    const q = productId
      ? query(
          collection(db, 'users', user.uid, 'lifecycleEvents'),
          where('ownerId', '==', user.uid),
          where('productId', '==', productId),
          limit(100),
        )
      : query(
          collection(db, 'users', user.uid, 'lifecycleEvents'),
          where('ownerId', '==', user.uid),
          limit(200),
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as Omit<ProductLifecycleEvent, 'createdAt'>),
          id: d.id,
          createdAt: tsToIso(data.createdAt),
        };
      })
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function addLifecycleEventRecord(
  user: UserSessionProfile,
  productId: string,
  input: {
    stage: LifecycleStage;
    title: string;
    description: string;
    eventDate: string;
    providerName?: string;
    cost?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ProductLifecycleEvent> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ event: ProductLifecycleEvent }>(`/api/products/${productId}/events`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.event;
  }

  const eventId = makeClientId('evt');
  const docPath = `users/${user.uid}/lifecycleEvents/${eventId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'lifecycleEvents', eventId), {
      id: eventId,
      ownerId: user.uid,
      productId,
      stage: input.stage,
      title: input.title,
      description: input.description,
      eventDate: input.eventDate,
      provenance: 'user_submitted_information',
      ...(input.providerName ? { providerName: input.providerName } : {}),
      ...(input.cost ? { cost: input.cost } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }

  return {
    id: eventId,
    ownerId: user.uid,
    productId,
    stage: input.stage,
    title: input.title,
    description: input.description,
    eventDate: input.eventDate,
    provenance: 'user_submitted_information',
    providerName: input.providerName,
    cost: input.cost,
    createdAt: new Date().toISOString(),
  };
}

export async function fetchRecallActions(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  productId?: string,
): Promise<RecallActionRecord[]> {
  if (user.authMode !== 'firebase') {
    const endpoint = productId ? `/api/recall-actions?productId=${encodeURIComponent(productId)}` : '/api/recall-actions';
    const res = await apiFetch<{ actions: RecallActionRecord[] }>(endpoint);
    return res.actions;
  }

  const colPath = `users/${user.uid}/recallActions`;
  try {
    const q = productId
      ? query(
          collection(db, 'users', user.uid, 'recallActions'),
          where('ownerId', '==', user.uid),
          where('productId', '==', productId),
          limit(100),
        )
      : query(
          collection(db, 'users', user.uid, 'recallActions'),
          where('ownerId', '==', user.uid),
          limit(100),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<RecallActionRecord, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function upsertRecallActionRecord(
  user: UserSessionProfile,
  input: {
    productId: string;
    noticeId: string;
    stage: RecallActionStage;
    outcome: RecallActionOutcome;
    notes: string;
    referenceNumber?: string;
    existingActionId?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RecallActionRecord> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ action: RecallActionRecord }>('/api/recall-actions', {
      method: 'POST',
      body: JSON.stringify({
        productId: input.productId,
        noticeId: input.noticeId,
        stage: input.stage,
        outcome: input.outcome,
        notes: input.notes,
        referenceNumber: input.referenceNumber || '',
      }),
    });
    return res.action;
  }

  const actionId = input.existingActionId || `${input.productId}_${input.noticeId}`;
  const docPath = `users/${user.uid}/recallActions/${actionId}`;
  try {
    if (input.existingActionId) {
      await updateDoc(doc(db, 'users', user.uid, 'recallActions', actionId), {
        stage: input.stage,
        outcome: input.outcome,
        notes: input.notes,
        ...(input.referenceNumber ? { referenceNumber: input.referenceNumber } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', user.uid, 'recallActions', actionId), {
        id: actionId,
        ownerId: user.uid,
        productId: input.productId,
        noticeId: input.noticeId,
        stage: input.stage,
        outcome: input.outcome,
        notes: input.notes,
        ...(input.referenceNumber ? { referenceNumber: input.referenceNumber } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, input.existingActionId ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }

  const now = new Date().toISOString();
  return {
    id: actionId,
    ownerId: user.uid,
    productId: input.productId,
    noticeId: input.noticeId,
    stage: input.stage,
    outcome: input.outcome,
    notes: input.notes,
    referenceNumber: input.referenceNumber,
    createdAt: now,
    updatedAt: now,
  };
}

export async function shareProductPassport(
  user: UserSessionProfile,
  product: Product,
  shareSettings: PassportShareSettings,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{ product: Product; passport: PublicProductPassport }> {
  if (user.authMode !== 'firebase') {
    return apiFetch(`/api/products/${product.id}/passport-share`, {
      method: 'POST',
      body: JSON.stringify({ shareSettings }),
    });
  }

  const shareId = product.passportShareId || makeClientId('tnp');
  const passport = buildPublicPassportPayload(product, shareId, shareSettings);

  try {
    await updateDoc(doc(db, 'users', user.uid, 'products', product.id), {
      passportShareId: shareId,
      shareSettings,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'publicPassports', shareId), {
      ...passport,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `publicPassports/${shareId}`);
  }

  return {
    product: { ...product, passportShareId: shareId, shareSettings, updatedAt: new Date().toISOString() },
    passport,
  };
}

export async function revokeProductPassport(
  user: UserSessionProfile,
  product: Product,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<void> {
  if (user.authMode !== 'firebase') {
    await apiFetch(`/api/products/${product.id}/passport-share`, { method: 'DELETE' });
    return;
  }

  const shareId = product.passportShareId;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'products', product.id), {
      passportShareId: '',
      updatedAt: serverTimestamp(),
    });
    if (shareId) {
      await deleteDoc(doc(db, 'publicPassports', shareId));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `publicPassports/${shareId || product.id}`);
  }
}

export async function fetchPublicPassport(shareId: string): Promise<PublicProductPassport | null> {
  try {
    const res = await fetch(`/api/passports/${encodeURIComponent(shareId)}`);
    if (res.ok) {
      const { data } = await parseJsonResponse<{ passport?: PublicProductPassport }>(res);
      if (data?.passport) return data.passport;
    }
  } catch {
    // Fall through to Firestore check
  }

  try {
    const snap = await getDoc(doc(db, 'publicPassports', shareId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...(data as Omit<PublicProductPassport, 'updatedAt'>),
      shareId: snap.id,
      updatedAt: tsToIso(data.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function runTrustScanCheck(
  input: TrustScanQueryInput,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<TrustScanReport> {
  const res = await apiFetch<{ report: TrustScanReport }>('/api/trustscan/check', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.report;
}

// --- Release 3 (Apex Phase 1): Cyber Passport & Regulatory Intelligence ---

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined));
}

export async function fetchCyberPassports(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  scope: 'mine' | 'review_queue' = 'mine',
): Promise<CyberPassport[]> {
  if (user.authMode !== 'firebase') {
    const querySuffix = scope === 'review_queue' ? '?scope=review_queue' : '';
    const res = await apiFetch<{ passports: CyberPassport[] }>(`/api/cyber/passports${querySuffix}`);
    return res.passports;
  }

  const colPath = `users/${user.uid}/cyberPassports`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'cyberPassports'),
      where('ownerId', '==', user.uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<CyberPassport, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function parseSbomPreview(
  sbomJson: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{
  format: 'cyclonedx_json' | 'spdx_json';
  title: string;
  components: CyberSoftwareComponent[];
  dependencies: Array<{ ref: string; dependsOn: string[] }>;
}> {
  const res = await apiFetch<{
    parsed: {
      format: 'cyclonedx_json' | 'spdx_json';
      title: string;
      components: CyberSoftwareComponent[];
      dependencies: Array<{ ref: string; dependsOn: string[] }>;
    };
  }>('/api/cyber/sbom/parse', {
    method: 'POST',
    body: JSON.stringify({ sbomJson }),
  });
  return res.parsed;
}

export async function saveCyberPassportRecord(
  user: UserSessionProfile,
  input: {
    productId: string;
    productName: string;
    brand: string;
    firmwareVersion: string;
    osOrRuntime?: string;
    supportEndDate?: string;
    sbomJson?: string;
    existingPassport?: CyberPassport;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<CyberPassport> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ passport: CyberPassport }>('/api/cyber/passports', {
      method: 'POST',
      body: JSON.stringify({
        productId: input.productId,
        firmwareVersion: input.firmwareVersion,
        osOrRuntime: input.osOrRuntime || '',
        supportEndDate: input.supportEndDate || '',
        ...(input.sbomJson ? { sbomJson: input.sbomJson } : {}),
      }),
    });
    return res.passport;
  }

  let parsedSbom: Awaited<ReturnType<typeof parseSbomPreview>> | null = null;
  if (input.sbomJson && input.sbomJson.trim()) {
    parsedSbom = await parseSbomPreview(input.sbomJson, apiFetch);
  }

  const cyberId = input.existingPassport?.id || makeClientId('cyber');
  const docPath = `users/${user.uid}/cyberPassports/${cyberId}`;
  const nowIso = new Date().toISOString();

  try {
    if (input.existingPassport) {
      const updatePayload = stripUndefined({
        firmwareVersion: input.firmwareVersion,
        osOrRuntime: input.osOrRuntime || undefined,
        supportEndDate: input.supportEndDate || undefined,
        ...(parsedSbom
          ? {
              sbomFormat: parsedSbom.format,
              sbomDocumentTitle: parsedSbom.title,
              components: parsedSbom.components,
              dependencies: parsedSbom.dependencies,
            }
          : {}),
        reviewStatus: 'pending_review',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', user.uid, 'cyberPassports', cyberId), updatePayload);
      return {
        ...input.existingPassport,
        firmwareVersion: input.firmwareVersion,
        osOrRuntime: input.osOrRuntime || undefined,
        supportEndDate: input.supportEndDate || undefined,
        sbomFormat: parsedSbom ? parsedSbom.format : input.existingPassport.sbomFormat,
        sbomDocumentTitle: parsedSbom ? parsedSbom.title : input.existingPassport.sbomDocumentTitle,
        components: parsedSbom ? parsedSbom.components : input.existingPassport.components,
        dependencies: parsedSbom ? parsedSbom.dependencies : input.existingPassport.dependencies,
        reviewStatus: 'pending_review',
        updatedAt: nowIso,
      };
    }

    const initialUpdate: FirmwareUpdateRecord = {
      id: makeClientId('fw'),
      version: input.firmwareVersion,
      releaseDate: nowIso.slice(0, 10),
      notes: 'Initial firmware version recorded in Cyber Passport.',
    };
    const newDoc = stripUndefined({
      id: cyberId,
      ownerId: user.uid,
      productId: input.productId,
      productName: input.productName,
      brand: input.brand,
      firmwareVersion: input.firmwareVersion,
      osOrRuntime: input.osOrRuntime || undefined,
      supportEndDate: input.supportEndDate || undefined,
      sbomFormat: parsedSbom ? parsedSbom.format : 'manual',
      sbomDocumentTitle: parsedSbom?.title,
      components: parsedSbom ? parsedSbom.components : [],
      dependencies: parsedSbom ? parsedSbom.dependencies : [],
      advisories: [],
      updateHistory: [initialUpdate],
      reviewStatus: 'pending_review',
      provenance: 'user_submitted_information',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', user.uid, 'cyberPassports', cyberId), newDoc);
    return {
      id: cyberId,
      ownerId: user.uid,
      productId: input.productId,
      productName: input.productName,
      brand: input.brand,
      firmwareVersion: input.firmwareVersion,
      osOrRuntime: input.osOrRuntime || undefined,
      supportEndDate: input.supportEndDate || undefined,
      sbomFormat: parsedSbom ? parsedSbom.format : 'manual',
      sbomDocumentTitle: parsedSbom?.title,
      components: parsedSbom ? parsedSbom.components : [],
      dependencies: parsedSbom ? parsedSbom.dependencies : [],
      advisories: [],
      updateHistory: [initialUpdate],
      reviewStatus: 'pending_review',
      provenance: 'user_submitted_information',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, input.existingPassport ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }
}

export async function importCyberPassportSbom(
  user: UserSessionProfile,
  passport: CyberPassport,
  sbomJson: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<CyberPassport> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ passport: CyberPassport }>(`/api/cyber/passports/${passport.id}/sbom`, {
      method: 'POST',
      body: JSON.stringify({ sbomJson }),
    });
    return res.passport;
  }

  const parsed = await parseSbomPreview(sbomJson, apiFetch);
  const docPath = `users/${user.uid}/cyberPassports/${passport.id}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'cyberPassports', passport.id), {
      sbomFormat: parsed.format,
      sbomDocumentTitle: parsed.title,
      components: parsed.components,
      dependencies: parsed.dependencies,
      reviewStatus: 'pending_review',
      updatedAt: serverTimestamp(),
    });
    return {
      ...passport,
      sbomFormat: parsed.format,
      sbomDocumentTitle: parsed.title,
      components: parsed.components,
      dependencies: parsed.dependencies,
      reviewStatus: 'pending_review',
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function addCyberComponentRecord(
  user: UserSessionProfile,
  passport: CyberPassport,
  component: Omit<CyberSoftwareComponent, 'id' | 'sourceType'>,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<CyberPassport> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ passport: CyberPassport }>(
      `/api/cyber/passports/${passport.id}/components`,
      {
        method: 'POST',
        body: JSON.stringify(component),
      },
    );
    return res.passport;
  }

  const nextComp: CyberSoftwareComponent = {
    ...(stripUndefined(component as Record<string, unknown>) as Omit<CyberSoftwareComponent, 'id' | 'sourceType'>),
    id: makeClientId('cmp'),
    sourceType: 'manual',
  };
  const updatedComponents = [...passport.components, nextComp];
  const docPath = `users/${user.uid}/cyberPassports/${passport.id}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'cyberPassports', passport.id), {
      components: updatedComponents,
      reviewStatus: 'pending_review',
      updatedAt: serverTimestamp(),
    });
    return {
      ...passport,
      components: updatedComponents,
      reviewStatus: 'pending_review',
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function addCyberAdvisoryRecord(
  user: UserSessionProfile,
  passport: CyberPassport,
  advisory: Omit<CyberAdvisoryRecord, 'id' | 'provenance'>,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<CyberPassport> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ passport: CyberPassport }>(
      `/api/cyber/passports/${passport.id}/advisories`,
      {
        method: 'POST',
        body: JSON.stringify(advisory),
      },
    );
    return res.passport;
  }

  const nextAdv: CyberAdvisoryRecord = {
    ...advisory,
    id: makeClientId('adv'),
    provenance: 'user_submitted_information',
  };
  const updatedAdvisories = [nextAdv, ...passport.advisories];
  const docPath = `users/${user.uid}/cyberPassports/${passport.id}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'cyberPassports', passport.id), {
      advisories: updatedAdvisories,
      reviewStatus: 'pending_review',
      updatedAt: serverTimestamp(),
    });
    return {
      ...passport,
      advisories: updatedAdvisories,
      reviewStatus: 'pending_review',
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function addFirmwareUpdateRecord(
  user: UserSessionProfile,
  passport: CyberPassport,
  update: Omit<FirmwareUpdateRecord, 'id'>,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<CyberPassport> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ passport: CyberPassport }>(
      `/api/cyber/passports/${passport.id}/updates`,
      {
        method: 'POST',
        body: JSON.stringify(update),
      },
    );
    return res.passport;
  }

  const nextUpdate = stripUndefined({
    ...update,
    id: makeClientId('fw'),
  }) as unknown as FirmwareUpdateRecord;
  const updatedHistory = [nextUpdate, ...passport.updateHistory];
  const docPath = `users/${user.uid}/cyberPassports/${passport.id}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'cyberPassports', passport.id), {
      firmwareVersion: update.version,
      updateHistory: updatedHistory,
      updatedAt: serverTimestamp(),
    });
    return {
      ...passport,
      firmwareVersion: update.version,
      updateHistory: updatedHistory,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function reviewCyberPassportRecord(
  user: UserSessionProfile,
  passport: CyberPassport,
  decision: Extract<CyberReviewStatus, 'verified' | 'rejected'>,
  reviewerNotes: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<CyberPassport> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ passport: CyberPassport }>(
      `/api/admin/cyber/${passport.id}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, reviewerNotes }),
      },
    );
    return res.passport;
  }

  const docPath = `users/${passport.ownerId}/cyberPassports/${passport.id}`;
  try {
    await updateDoc(
      doc(db, 'users', passport.ownerId, 'cyberPassports', passport.id),
      stripUndefined({
        reviewStatus: decision,
        reviewedByUid: user.uid,
        reviewerNotes: reviewerNotes || undefined,
        updatedAt: serverTimestamp(),
      }),
    );
    await appendFirestoreAuditLog(
      user.uid,
      decision === 'verified' ? 'CYBER_PASSPORT_VERIFIED' : 'CYBER_PASSPORT_REJECTED',
      'CyberPassport',
      passport.id,
      `${decision === 'verified' ? 'Verified' : 'Rejected'} cyber passport for ${passport.productName}.`,
    );
    return {
      ...passport,
      reviewStatus: decision,
      reviewedByUid: user.uid,
      reviewerNotes,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function fetchRegulatorySources(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RegulatorySource[]> {
  try {
    const res = await apiFetch<{ sources: RegulatorySource[] }>('/api/regulatory/sources');
    return res.sources;
  } catch {
    return SEED_REGULATORY_SOURCES;
  }
}

export async function fetchRegulatoryDocuments(
  user: UserSessionProfile | null,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RegulatoryDocument[]> {
  if (!user || user.authMode !== 'firebase') {
    const res = await apiFetch<{ documents: RegulatoryDocument[] }>('/api/regulatory/documents');
    return res.documents;
  }

  const isPrivileged = user.role === 'reviewer' || user.role === 'admin';
  const colPath = 'regulatoryDocuments';
  try {
    const q = isPrivileged
      ? query(collection(db, 'regulatoryDocuments'), limit(100))
      : query(collection(db, 'regulatoryDocuments'), where('status', '==', 'approved'), limit(100));
    const snap = await getDocs(q);
    const docs = snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<RegulatoryDocument, 'createdAt' | 'updatedAt' | 'approvedAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
        approvedAt: data.approvedAt ? tsToIso(data.approvedAt) : undefined,
      };
    });
    const existingIds = new Set(docs.map((d) => d.id));
    const fallbackSeeds = SEED_REGULATORY_DOCUMENTS.filter(
      (s) => !existingIds.has(s.id) && (s.status === 'approved' || isPrivileged),
    );
    return [...docs, ...fallbackSeeds];
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function createRegulatoryDocumentRecord(
  user: UserSessionProfile,
  input: {
    regCode: string;
    title: string;
    sourceId: string;
    sourceName: string;
    jurisdiction: string;
    applicableCategories: ProductCategory[];
    versionNumber: string;
    effectiveDate: string;
    summary: string;
    clauseText: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RegulatoryDocument> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ document: RegulatoryDocument }>('/api/regulatory/documents', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.document;
  }

  const docId = makeClientId('regdoc');
  const nowIso = new Date().toISOString();
  const versionObj = {
    versionNumber: input.versionNumber,
    effectiveDate: input.effectiveDate,
    summary: input.summary,
    clauseText: input.clauseText,
    createdByUid: user.uid,
    createdAt: nowIso,
  };
  const docPath = `regulatoryDocuments/${docId}`;
  try {
    await setDoc(doc(db, 'regulatoryDocuments', docId), {
      id: docId,
      regCode: input.regCode,
      title: input.title,
      sourceId: input.sourceId,
      sourceName: input.sourceName,
      jurisdiction: input.jurisdiction,
      applicableCategories: input.applicableCategories,
      status: 'under_review',
      currentVersion: input.versionNumber,
      versions: [versionObj],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await appendFirestoreAuditLog(
      user.uid,
      'REGULATORY_DOC_CREATED',
      'RegulatoryDocument',
      docId,
      `Created regulatory record ${input.regCode} (${input.versionNumber}).`,
    );
    return {
      id: docId,
      regCode: input.regCode,
      title: input.title,
      sourceId: input.sourceId,
      sourceName: input.sourceName,
      jurisdiction: input.jurisdiction,
      applicableCategories: input.applicableCategories,
      status: 'under_review',
      currentVersion: input.versionNumber,
      versions: [versionObj],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function addRegulatoryVersionRecord(
  user: UserSessionProfile,
  regDoc: RegulatoryDocument,
  input: {
    versionNumber: string;
    effectiveDate: string;
    summary: string;
    clauseText: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RegulatoryDocument> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ document: RegulatoryDocument }>(
      `/api/regulatory/documents/${regDoc.id}/versions`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
    return res.document;
  }

  const nowIso = new Date().toISOString();
  const nextVersions = [
    ...regDoc.versions,
    {
      ...input,
      createdByUid: user.uid,
      createdAt: nowIso,
    },
  ];
  const docPath = `regulatoryDocuments/${regDoc.id}`;
  try {
    await updateDoc(doc(db, 'regulatoryDocuments', regDoc.id), {
      currentVersion: input.versionNumber,
      versions: nextVersions,
      status: 'under_review',
      updatedAt: serverTimestamp(),
    });
    await appendFirestoreAuditLog(
      user.uid,
      'REGULATORY_VERSION_ADDED',
      'RegulatoryDocument',
      regDoc.id,
      `Added version ${input.versionNumber} to ${regDoc.regCode}.`,
    );
    return {
      ...regDoc,
      currentVersion: input.versionNumber,
      versions: nextVersions,
      status: 'under_review',
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function reviewRegulatoryDocumentRecord(
  user: UserSessionProfile,
  regDoc: RegulatoryDocument,
  status: Extract<RegulatoryDocumentStatus, 'approved' | 'superseded' | 'under_review'>,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RegulatoryDocument> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ document: RegulatoryDocument }>(
      `/api/regulatory/documents/${regDoc.id}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      },
    );
    return res.document;
  }

  const nowIso = new Date().toISOString();
  const docPath = `regulatoryDocuments/${regDoc.id}`;
  try {
    await updateDoc(
      doc(db, 'regulatoryDocuments', regDoc.id),
      stripUndefined({
        status,
        reviewerUid: user.uid,
        ...(status === 'approved' ? { approvedAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      }),
    );
    await appendFirestoreAuditLog(
      user.uid,
      `REGULATORY_DOC_${status.toUpperCase()}`,
      'RegulatoryDocument',
      regDoc.id,
      `Marked ${regDoc.regCode} as ${status}.`,
    );
    return {
      ...regDoc,
      status,
      reviewerUid: user.uid,
      approvedAt: status === 'approved' ? nowIso : regDoc.approvedAt,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function fetchRegulatoryObligations(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RegulatoryObligation[]> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ obligations: RegulatoryObligation[] }>('/api/regulatory/obligations');
    return res.obligations;
  }

  const colPath = `users/${user.uid}/regulatoryObligations`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'regulatoryObligations'),
      where('ownerId', '==', user.uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as Omit<RegulatoryObligation, 'createdAt' | 'updatedAt'>),
          id: d.id,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function createRegulatoryObligationRecord(
  user: UserSessionProfile,
  input: {
    documentId: string;
    regCode: string;
    title: string;
    category: ProductCategory;
    dueDate: string;
    evidenceNotes?: string;
    assigneeLabel?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RegulatoryObligation> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ obligation: RegulatoryObligation }>('/api/regulatory/obligations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.obligation;
  }

  const obId = makeClientId('ob');
  const nowIso = new Date().toISOString();
  const docPath = `users/${user.uid}/regulatoryObligations/${obId}`;
  try {
    await setDoc(
      doc(db, 'users', user.uid, 'regulatoryObligations', obId),
      stripUndefined({
        id: obId,
        ownerId: user.uid,
        documentId: input.documentId,
        regCode: input.regCode,
        title: input.title,
        category: input.category,
        dueDate: input.dueDate,
        status: 'not_started',
        evidenceNotes: input.evidenceNotes || '',
        assigneeLabel: input.assigneeLabel || undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return {
      id: obId,
      ownerId: user.uid,
      documentId: input.documentId,
      regCode: input.regCode,
      title: input.title,
      category: input.category,
      dueDate: input.dueDate,
      status: 'not_started',
      evidenceNotes: input.evidenceNotes || '',
      assigneeLabel: input.assigneeLabel || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function updateRegulatoryObligationRecord(
  user: UserSessionProfile,
  obId: string,
  updates: {
    status?: RegulatoryObligationStatus;
    evidenceNotes?: string;
    dueDate?: string;
    assigneeLabel?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RegulatoryObligation | null> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ obligation: RegulatoryObligation }>(
      `/api/regulatory/obligations/${obId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(updates),
      },
    );
    return res.obligation;
  }

  const docPath = `users/${user.uid}/regulatoryObligations/${obId}`;
  try {
    await updateDoc(
      doc(db, 'users', user.uid, 'regulatoryObligations', obId),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      }),
    );
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function runRegulatoryDraftAssessment(
  documentId: string,
  products: Product[],
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<RegulatoryDraftAssessment> {
  const res = await apiFetch<{ assessment: RegulatoryDraftAssessment }>('/api/ai/regulatory-assess', {
    method: 'POST',
    body: JSON.stringify({ documentId, products }),
  });
  return res.assessment;
}

// --- Release 4 (TITAN Phase 1): Requirements, Multi-Level BOM & ECO Digital Thread ---

export async function fetchEngineeringRequirements(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  productId?: string,
): Promise<ProductRequirement[]> {
  if (user.authMode !== 'firebase') {
    const q = productId ? `?productId=${encodeURIComponent(productId)}` : '';
    const res = await apiFetch<{ requirements: ProductRequirement[] }>(`/api/engineering/requirements${q}`);
    return res.requirements;
  }

  const colPath = `users/${user.uid}/requirements`;
  try {
    const q = productId
      ? query(
          collection(db, 'users', user.uid, 'requirements'),
          where('ownerId', '==', user.uid),
          where('productId', '==', productId),
          limit(100),
        )
      : query(
          collection(db, 'users', user.uid, 'requirements'),
          where('ownerId', '==', user.uid),
          limit(150),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<ProductRequirement, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function createEngineeringRequirement(
  user: UserSessionProfile,
  input: {
    productId: string;
    reqCode: string;
    title: string;
    description: string;
    reqType: RequirementType;
    priority: 'critical' | 'high' | 'standard';
    linkedRegDocId?: string;
    linkedBomIds?: string[];
    testEvidenceRef?: string;
    provenance?: ProductRequirement['provenance'];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ProductRequirement> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ requirement: ProductRequirement }>('/api/engineering/requirements', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.requirement;
  }

  const reqId = makeClientId('req');
  const nowIso = new Date().toISOString();
  const docPath = `users/${user.uid}/requirements/${reqId}`;
  const docPayload = stripUndefined({
    id: reqId,
    ownerId: user.uid,
    productId: input.productId,
    reqCode: input.reqCode.trim(),
    title: input.title.trim(),
    description: input.description.trim(),
    reqType: input.reqType,
    status: 'draft',
    priority: input.priority,
    linkedRegDocId: input.linkedRegDocId?.trim() || undefined,
    linkedBomIds: Array.isArray(input.linkedBomIds) ? input.linkedBomIds : [],
    testEvidenceRef: input.testEvidenceRef?.trim() || undefined,
    provenance: input.provenance || 'user_submitted_information',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'users', user.uid, 'requirements', reqId), docPayload);
    return {
      id: reqId,
      ownerId: user.uid,
      productId: input.productId,
      reqCode: input.reqCode.trim(),
      title: input.title.trim(),
      description: input.description.trim(),
      reqType: input.reqType,
      status: 'draft',
      priority: input.priority,
      linkedRegDocId: input.linkedRegDocId?.trim() || undefined,
      linkedBomIds: Array.isArray(input.linkedBomIds) ? input.linkedBomIds : [],
      testEvidenceRef: input.testEvidenceRef?.trim() || undefined,
      provenance: input.provenance || 'user_submitted_information',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function reviewEngineeringRequirement(
  user: UserSessionProfile,
  reqItem: ProductRequirement,
  decision: Extract<RequirementStatus, 'approved' | 'superseded' | 'in_review'>,
  reviewerNotes: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ProductRequirement> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ requirement: ProductRequirement }>(
      `/api/admin/engineering/requirements/${reqItem.id}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, reviewerNotes }),
      },
    );
    return res.requirement;
  }

  const docPath = `users/${reqItem.ownerId}/requirements/${reqItem.id}`;
  try {
    await updateDoc(
      doc(db, 'users', reqItem.ownerId, 'requirements', reqItem.id),
      stripUndefined({
        status: decision,
        reviewerUid: user.uid,
        reviewerNotes: reviewerNotes?.trim() || undefined,
        updatedAt: serverTimestamp(),
      }),
    );
    await appendFirestoreAuditLog(
      user.uid,
      `REQUIREMENT_${decision.toUpperCase()}`,
      'ProductRequirement',
      reqItem.id,
      `Marked requirement ${reqItem.reqCode} as ${decision}.`,
    );
    return {
      ...reqItem,
      status: decision,
      reviewerUid: user.uid,
      reviewerNotes,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteEngineeringRequirement(
  user: UserSessionProfile,
  reqId: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<void> {
  if (user.authMode !== 'firebase') {
    await apiFetch(`/api/engineering/requirements/${reqId}`, { method: 'DELETE' });
    return;
  }
  const docPath = `users/${user.uid}/requirements/${reqId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'requirements', reqId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function fetchBomNodes(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  productId?: string,
): Promise<BomNode[]> {
  if (user.authMode !== 'firebase') {
    const q = productId ? `?productId=${encodeURIComponent(productId)}` : '';
    const res = await apiFetch<{ bomNodes: BomNode[] }>(`/api/engineering/bom${q}`);
    return res.bomNodes;
  }

  const colPath = `users/${user.uid}/bomNodes`;
  try {
    const q = productId
      ? query(
          collection(db, 'users', user.uid, 'bomNodes'),
          where('ownerId', '==', user.uid),
          where('productId', '==', productId),
          limit(150),
        )
      : query(
          collection(db, 'users', user.uid, 'bomNodes'),
          where('ownerId', '==', user.uid),
          limit(200),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<BomNode, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function createBomNodeRecord(
  user: UserSessionProfile,
  input: {
    productId: string;
    parentId?: string;
    partNumber: string;
    revision: string;
    name: string;
    nodeType: BomNodeType;
    quantity: number;
    unit: string;
    supplierName?: string;
    lifecycleState: BomLifecycleState;
    cyberComponentId?: string;
    specNotes?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<BomNode> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ bomNode: BomNode }>('/api/engineering/bom', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.bomNode;
  }

  const bomId = makeClientId('bom');
  const nowIso = new Date().toISOString();
  const docPath = `users/${user.uid}/bomNodes/${bomId}`;
  const docPayload = stripUndefined({
    id: bomId,
    ownerId: user.uid,
    productId: input.productId,
    parentId: input.parentId?.trim() || undefined,
    partNumber: input.partNumber.trim(),
    revision: input.revision.trim(),
    name: input.name.trim(),
    nodeType: input.nodeType,
    quantity: input.quantity,
    unit: input.unit.trim() || 'pcs',
    supplierName: input.supplierName?.trim() || undefined,
    lifecycleState: input.lifecycleState,
    cyberComponentId: input.cyberComponentId?.trim() || undefined,
    specNotes: input.specNotes?.trim() || undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'users', user.uid, 'bomNodes', bomId), docPayload);
    return {
      id: bomId,
      ownerId: user.uid,
      productId: input.productId,
      parentId: input.parentId?.trim() || undefined,
      partNumber: input.partNumber.trim(),
      revision: input.revision.trim(),
      name: input.name.trim(),
      nodeType: input.nodeType,
      quantity: input.quantity,
      unit: input.unit.trim() || 'pcs',
      supplierName: input.supplierName?.trim() || undefined,
      lifecycleState: input.lifecycleState,
      cyberComponentId: input.cyberComponentId?.trim() || undefined,
      specNotes: input.specNotes?.trim() || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function deleteBomNodeRecord(
  user: UserSessionProfile,
  bomId: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<void> {
  if (user.authMode !== 'firebase') {
    await apiFetch(`/api/engineering/bom/${bomId}`, { method: 'DELETE' });
    return;
  }
  const docPath = `users/${user.uid}/bomNodes/${bomId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'bomNodes', bomId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function fetchEngineeringChanges(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  productId?: string,
): Promise<EngineeringChangeOrder[]> {
  if (user.authMode !== 'firebase') {
    const q = productId ? `?productId=${encodeURIComponent(productId)}` : '';
    const res = await apiFetch<{ ecos: EngineeringChangeOrder[] }>(`/api/engineering/ecos${q}`);
    return res.ecos;
  }

  const colPath = `users/${user.uid}/engineeringChanges`;
  try {
    const q = productId
      ? query(
          collection(db, 'users', user.uid, 'engineeringChanges'),
          where('ownerId', '==', user.uid),
          where('productId', '==', productId),
          limit(100),
        )
      : query(
          collection(db, 'users', user.uid, 'engineeringChanges'),
          where('ownerId', '==', user.uid),
          limit(100),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<EngineeringChangeOrder, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function createEngineeringChangeRecord(
  user: UserSessionProfile,
  input: {
    productId: string;
    ecoNumber: string;
    title: string;
    reason: string;
    severity: EcoSeverity;
    targetBomIds: string[];
    targetRequirementIds: string[];
  },
  context: {
    bomNodes: BomNode[];
    requirements: ProductRequirement[];
    products: Product[];
    cyberPassports: CyberPassport[];
    regulatoryDocuments: RegulatoryDocument[];
    matches: ProductMatch[];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{ eco: EngineeringChangeOrder; impact: DigitalThreadImpactResult }> {
  if (user.authMode !== 'firebase') {
    return apiFetch<{ eco: EngineeringChangeOrder; impact: DigitalThreadImpactResult }>(
      '/api/engineering/ecos',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  }

  const impact = computeDigitalThreadImpact({
    targetBomIds: input.targetBomIds,
    targetRequirementIds: input.targetRequirementIds,
    ...context,
  });

  const ecoId = makeClientId('eco');
  const nowIso = new Date().toISOString();
  const docPath = `users/${user.uid}/engineeringChanges/${ecoId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'engineeringChanges', ecoId), {
      id: ecoId,
      ownerId: user.uid,
      productId: input.productId,
      ecoNumber: input.ecoNumber.trim(),
      title: input.title.trim(),
      reason: input.reason.trim(),
      severity: input.severity,
      status: 'impact_analyzed',
      targetBomIds: input.targetBomIds,
      targetRequirementIds: input.targetRequirementIds,
      impactSummary: impact.summary,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      eco: {
        id: ecoId,
        ownerId: user.uid,
        productId: input.productId,
        ecoNumber: input.ecoNumber.trim(),
        title: input.title.trim(),
        reason: input.reason.trim(),
        severity: input.severity,
        status: 'impact_analyzed',
        targetBomIds: input.targetBomIds,
        targetRequirementIds: input.targetRequirementIds,
        impactSummary: impact.summary,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      impact,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function reviewEngineeringChangeRecord(
  user: UserSessionProfile,
  eco: EngineeringChangeOrder,
  decision: Extract<EcoStatus, 'approved' | 'rejected' | 'implemented'>,
  reviewerNotes: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<EngineeringChangeOrder> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ eco: EngineeringChangeOrder }>(
      `/api/admin/engineering/ecos/${eco.id}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, reviewerNotes }),
      },
    );
    return res.eco;
  }

  const docPath = `users/${eco.ownerId}/engineeringChanges/${eco.id}`;
  try {
    await updateDoc(
      doc(db, 'users', eco.ownerId, 'engineeringChanges', eco.id),
      stripUndefined({
        status: decision,
        reviewerUid: user.uid,
        reviewerNotes: reviewerNotes?.trim() || undefined,
        updatedAt: serverTimestamp(),
      }),
    );
    await appendFirestoreAuditLog(
      user.uid,
      `ECO_${decision.toUpperCase()}`,
      'EngineeringChangeOrder',
      eco.id,
      `Marked ${eco.ecoNumber} as ${decision}.`,
    );
    return {
      ...eco,
      status: decision,
      reviewerUid: user.uid,
      reviewerNotes,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function runEngineeringImpactAnalysis(
  user: UserSessionProfile,
  targetBomIds: string[],
  targetRequirementIds: string[],
  context: {
    bomNodes: BomNode[];
    requirements: ProductRequirement[];
    products: Product[];
    cyberPassports: CyberPassport[];
    regulatoryDocuments: RegulatoryDocument[];
    matches: ProductMatch[];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<DigitalThreadImpactResult> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ impact: DigitalThreadImpactResult }>('/api/engineering/impact-analyze', {
      method: 'POST',
      body: JSON.stringify({ targetBomIds, targetRequirementIds }),
    });
    return res.impact;
  }
  return computeDigitalThreadImpact({
    targetBomIds,
    targetRequirementIds,
    ...context,
  });
}

export async function extractEngineeringDraftWithAi(
  input: { text: string; productName?: string },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<AiEngineeringDraft> {
  const res = await apiFetch<{ draft: AiEngineeringDraft }>('/api/ai/engineering-extract', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.draft;
}

// --- Horizon Omega V30 Client Helpers ---

export async function fetchHorizonAgentsAndLogs(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{ agents: HorizonAgentProfile[]; logs: HorizonAgentExecutionLog[] }> {
  return apiFetch<{ agents: HorizonAgentProfile[]; logs: HorizonAgentExecutionLog[] }>(
    '/api/horizon/agents/logs',
  );
}

export async function runHorizonAgent(
  input: {
    agentId: HorizonAgentId;
    prompt: string;
    productId?: string;
    clientContextText?: string;
    clientEvidenceRefs?: string[];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<HorizonAgentRunResult> {
  return apiFetch<HorizonAgentRunResult>('/api/horizon/agents/run', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function runHorizonAgentPipeline(
  input: {
    specialistAgentId: HorizonAgentId;
    verifierAgentId?: 'ORACLE' | 'GUARDIAN';
    prompt: string;
    productId?: string;
    clientContextText?: string;
    clientEvidenceRefs?: string[];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<HorizonPipelineExecutionResult> {
  const res = await apiFetch<{ result: HorizonPipelineExecutionResult }>('/api/horizon/agents/pipeline', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.result;
}

export async function approveHorizonAgentLog(
  logId: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<HorizonAgentExecutionLog> {
  const res = await apiFetch<{ log: HorizonAgentExecutionLog }>(
    `/api/horizon/agents/logs/${logId}/review`,
    { method: 'POST' },
  );
  return res.log;
}

export async function runForensicsScan(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ForensicAuditReport> {
  const res = await apiFetch<{ report: ForensicAuditReport }>('/api/horizon/forensics/scan', {
    method: 'POST',
  });
  return res.report;
}

export async function fetchMbseSuite(
  productId: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{
  interfaces: MbseInterfaceLink[];
  baselines: ConfigurationBaseline[];
  adrs: ArchitecturalDecisionRecord[];
  releaseGate: ReleaseGateReport | null;
}> {
  const qs = productId ? `?productId=${encodeURIComponent(productId)}` : '';
  return apiFetch(`/api/horizon/mbse${qs}`);
}

export async function createMbseInterfaceRecord(
  input: {
    productId: string;
    interfaceCode: string;
    title: string;
    interfaceType: MbseInterfaceType;
    sourceBomId: string;
    targetBomId: string;
    protocolOrSpec: string;
    safetyCritical: boolean;
    verifiedByRequirementId?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<MbseInterfaceLink> {
  const res = await apiFetch<{ mbseInterface: MbseInterfaceLink }>('/api/horizon/mbse/interfaces', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.mbseInterface;
}

export async function createConfigurationBaselineRecord(
  input: {
    productId: string;
    baselineTag: string;
    title: string;
    snapshotVersion: string;
    notes: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ConfigurationBaseline> {
  const res = await apiFetch<{ baseline: ConfigurationBaseline }>('/api/horizon/mbse/baselines', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.baseline;
}

export async function createAdrRecord(
  input: {
    productId: string;
    adrNumber: string;
    title: string;
    context: string;
    decision: string;
    consequences: string;
    status: AdrStatus;
    linkedRequirementIds: string[];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ArchitecturalDecisionRecord> {
  const res = await apiFetch<{ adr: ArchitecturalDecisionRecord }>('/api/horizon/mbse/adrs', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.adr;
}

export async function fetchHorizonWorkflows(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{ workflows: AutonomousWorkflow[]; traces: WorkflowExecutionTrace[] }> {
  return apiFetch('/api/horizon/workflows');
}

export async function createHorizonWorkflow(
  input: {
    name: string;
    version: string;
    description: string;
    triggerType: AutonomousWorkflow['triggerType'];
    steps: WorkflowStep[];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<AutonomousWorkflow> {
  const res = await apiFetch<{ workflow: AutonomousWorkflow }>('/api/horizon/workflows', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.workflow;
}

export async function activateHorizonWorkflow(
  workflowId: string,
  humanApprovalConfirmed: boolean,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<AutonomousWorkflow> {
  const res = await apiFetch<{ workflow: AutonomousWorkflow }>(
    `/api/horizon/workflows/${workflowId}/activate`,
    {
      method: 'POST',
      body: JSON.stringify({ humanApprovalConfirmed }),
    },
  );
  return res.workflow;
}

export async function runHorizonWorkflowReplay(
  workflowId: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<WorkflowExecutionTrace> {
  const res = await apiFetch<{ trace: WorkflowExecutionTrace }>(
    `/api/horizon/workflows/${workflowId}/run`,
    { method: 'POST' },
  );
  return res.trace;
}

// --- Release 7 (GOD MODE V3.0 OMNIVERSE): Quality CAPA Cases, Claim Reconciliations, AI Eval & Connectors ---

export async function fetchOmniverseQualityCases(
  productId: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<QualityCaseRecord[]> {
  const qs = productId ? `?productId=${encodeURIComponent(productId)}` : '';
  const res = await apiFetch<{ cases: QualityCaseRecord[] }>(`/api/omniverse/cases${qs}`);
  return res.cases;
}

export async function createOmniverseQualityCase(
  input: {
    productId: string;
    caseNumber: string;
    title: string;
    inspectionType: QualityInspectionType;
    severity: QualityCaseSeverity;
    defectSummary: string;
    containmentAction: string;
    rootCause: string;
    capaPlan: string;
    linkedBomIds?: string[];
    linkedEcoId?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<QualityCaseRecord> {
  const res = await apiFetch<{ qualityCase: QualityCaseRecord }>('/api/omniverse/cases', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.qualityCase;
}

export async function updateOmniverseQualityCase(
  caseId: string,
  patch: {
    status?: QualityCaseStatus;
    containmentAction?: string;
    rootCause?: string;
    capaPlan?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<QualityCaseRecord> {
  const res = await apiFetch<{ qualityCase: QualityCaseRecord }>(`/api/omniverse/cases/${caseId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return res.qualityCase;
}

export async function fetchOmniverseConflicts(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{
  conflicts: ClaimConflictCandidate[];
  reconciliations: ClaimReconciliationRecord[];
}> {
  return apiFetch('/api/omniverse/conflicts');
}

export async function reconcileOmniverseClaim(
  input: {
    conflictKey: string;
    productId: string;
    fieldLabel: string;
    preservedClaims: Array<{ sourceLabel: string; value: string }>;
    chosenResolution: string;
    adjudicationNotes: string;
    status: 'resolved_human_verified' | 'escalated_pending_evidence';
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ClaimReconciliationRecord> {
  const res = await apiFetch<{ reconciliation: ClaimReconciliationRecord }>('/api/omniverse/reconcile', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.reconciliation;
}

export async function runOmniverseAiEval(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<AiEvalSuiteReport> {
  const res = await apiFetch<{ report: AiEvalSuiteReport }>('/api/omniverse/ai-eval', {
    method: 'POST',
  });
  return res.report;
}

export async function fetchOmniverseConnectors(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  gchatConnected = false,
): Promise<IntegrationConnectorSpec[]> {
  const qs = gchatConnected ? '?gchatConnected=1' : '';
  const res = await apiFetch<{ connectors: IntegrationConnectorSpec[] }>(`/api/omniverse/connectors${qs}`);
  return res.connectors;
}

// --- Release 8 (TITAN SINGULARITY V4.0): Systems 81-120 & NEXUS AI Brain ---

export interface TitanWorkspacePayload {
  products: Product[];
  bomNodes: BomNode[];
  requirements: ProductRequirement[];
  ecos: EngineeringChangeOrder[];
  qualityCases: QualityCaseRecord[];
  cyberPassports: CyberPassport[];
  matches: ProductMatch[];
  notices: RecallNotice[];
  lifecycleEvents: ProductLifecycleEvent[];
  materials: MaterialDeclaration[];
  testLabReports: TestLabReport[];
  workInstructions: WorkInstructionRecord[];
  manufacturingBatches: ManufacturingBatchRecord[];
  spareParts: ServiceSparePartRecord[];
  nexusProposals: NexusDecisionProposal[];
}

export async function fetchTitanWorkspace(
  productId: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<TitanWorkspacePayload> {
  const qs = productId ? `?productId=${encodeURIComponent(productId)}` : '';
  return apiFetch<TitanWorkspacePayload>(`/api/titan/workspace${qs}`);
}

export async function createTitanMaterial(
  input: {
    productId: string;
    bomNodeId?: string;
    materialCode: string;
    materialName: string;
    materialClass: MaterialDeclaration['materialClass'];
    massGrams: number;
    recycledPct: number;
    recyclablePct: number;
    originCountry: string;
    supplierName: string;
    supplierLotCode: string;
    restrictedSubstances?: RestrictedSubstanceEntry[];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<MaterialDeclaration> {
  const res = await apiFetch<{ material: MaterialDeclaration }>('/api/titan/materials', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.material;
}

export async function reviewTitanMaterial(
  materialId: string,
  reviewStatus: MaterialReviewStatus,
  reviewerNotes: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<MaterialDeclaration> {
  const res = await apiFetch<{ material: MaterialDeclaration }>(
    `/api/titan/materials/${materialId}/review`,
    {
      method: 'PATCH',
      body: JSON.stringify({ reviewStatus, reviewerNotes }),
    },
  );
  return res.material;
}

export async function createTitanLabReport(
  input: {
    productId: string;
    reportCode: string;
    procedureName: string;
    labName: string;
    equipmentId: string;
    calibrationExpiresAt: string;
    sampleBatch: string;
    measuredOutcome: string;
    passed: boolean;
    linkedRequirementId?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<TestLabReport> {
  const res = await apiFetch<{ labReport: TestLabReport }>('/api/titan/lab-reports', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.labReport;
}

export async function completeTitanWorkInstruction(
  wiId: string,
  notes: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<WorkInstructionRecord> {
  const res = await apiFetch<{ workInstruction: WorkInstructionRecord }>(
    `/api/titan/work-instructions/${wiId}/complete`,
    {
      method: 'POST',
      body: JSON.stringify({ notes }),
    },
  );
  return res.workInstruction;
}

export async function orchestrateNexusBrain(
  input: {
    query: string;
    productId?: string;
    draftProposalDomain?: NexusProposalDomain;
    useAiSynthesis?: boolean;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<NexusOrchestrationResult> {
  return apiFetch<NexusOrchestrationResult>('/api/nexus/orchestrate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function decideNexusProposal(
  proposalId: string,
  decision: 'approved' | 'rejected',
  notes: string | undefined,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<NexusDecisionProposal> {
  const res = await apiFetch<{ proposal: NexusDecisionProposal }>(
    `/api/nexus/proposals/${proposalId}/decide`,
    {
      method: 'POST',
      body: JSON.stringify({ decision, notes }),
    },
  );
  return res.proposal;
}

// --- Release 9 (GODMODE INFINITY V10.0): Bounded Orchestrator & Constrained NL Analytics ---

export async function runBoundedHorizonOrchestration(
  input: {
    query: string;
    productId?: string;
    clientContextText?: string;
    clientEvidenceRefs?: string[];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<BoundedOrchestratorResult> {
  const res = await apiFetch<{ result: BoundedOrchestratorResult }>('/api/horizon/orchestrate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.result;
}

export async function runNaturalLanguageAnalyticsQuery(
  input: {
    query: string;
    optionalProducts?: Product[];
    optionalEvents?: ProductLifecycleEvent[];
    optionalCyberPassports?: CyberPassport[];
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<AnalyticsQueryResult> {
  const res = await apiFetch<{ result: AnalyticsQueryResult }>('/api/analytics/query', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.result;
}

// --- Batch Vault Intake, Compliance Audit Trail & Alert Dispatchers ---

export async function createProductsBatch(
  user: UserSessionProfile,
  items: Array<Omit<Product, 'id' | 'ownerId' | 'highestMatchStatus' | 'lastCheckedAt' | 'createdAt' | 'updatedAt'>>,
  sourceLabel: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{ products: Product[]; matchCount: number }> {
  if (user.authMode !== 'firebase') {
    return apiFetch<{ products: Product[]; matchCount: number }>('/api/products/batch', {
      method: 'POST',
      body: JSON.stringify({ sourceLabel, items }),
    });
  }

  const created: Product[] = [];
  let matchCount = 0;
  for (const item of items) {
    const prod = await saveProductRecord(user, item, undefined, apiFetch);
    created.push(prod);
    if (prod.highestMatchStatus !== 'no_match') {
      matchCount += 1;
    }
  }
  await recordComplianceAuditEntry(
    user,
    {
      eventType: 'batch_import',
      itemCount: created.length,
      batchOrLot: created.map((c) => c.batchNumber || c.lotNumber).filter(Boolean).slice(0, 3).join(', ') || undefined,
      summary: `Batch imported ${created.length} product(s) via ${sourceLabel} (${matchCount} match(es)).`,
    },
    apiFetch,
  ).catch(() => {});

  return { products: created, matchCount };
}

export async function fetchComplianceAuditLogs(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ComplianceAuditEntry[]> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ entries: ComplianceAuditEntry[] }>('/api/compliance-audit');
    return res.entries;
  }
  const colPath = `users/${user.uid}/complianceAuditLogs`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'complianceAuditLogs'),
      where('ownerId', '==', user.uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as Omit<ComplianceAuditEntry, 'timestamp'>),
          id: d.id,
          timestamp: tsToIso(data.timestamp),
        };
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function recordComplianceAuditEntry(
  user: UserSessionProfile,
  input: {
    eventType: ComplianceAuditEventType;
    productId?: string;
    productName?: string;
    batchOrLot?: string;
    itemCount?: number;
    summary: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ComplianceAuditEntry> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ entry: ComplianceAuditEntry }>('/api/compliance-audit', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.entry;
  }
  const logId = makeClientId('caud');
  const docPath = `users/${user.uid}/complianceAuditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'complianceAuditLogs', logId), {
      id: logId,
      ownerId: user.uid,
      actorUid: user.uid,
      eventType: input.eventType,
      ...(input.productId ? { productId: input.productId } : {}),
      ...(input.productName ? { productName: input.productName } : {}),
      ...(input.batchOrLot ? { batchOrLot: input.batchOrLot } : {}),
      ...(input.itemCount !== undefined ? { itemCount: input.itemCount } : {}),
      summary: input.summary.slice(0, 500),
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
  return {
    id: logId,
    ownerId: user.uid,
    actorUid: user.uid,
    actorLabel: user.displayName,
    ...input,
    timestamp: new Date().toISOString(),
  };
}

export async function testWebhookChannel(
  input: { provider: 'slack' | 'discord'; webhookUrl: string; message?: string },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{ delivered: boolean; provider: string; status?: number; error?: string }> {
  return apiFetch('/api/integrations/webhooks/test', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function broadcastWebhooks(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{ results: Array<{ provider: string; delivered: boolean; error?: string }>; summaryLine: string }> {
  return apiFetch('/api/integrations/webhooks/broadcast', {
    method: 'POST',
  });
}

export async function fetchNotificationIntegrationsStatus(): Promise<NotificationIntegrationsStatus> {
  try {
    const resp = await fetch('/api/integrations/status', {
      method: 'GET',
      credentials: 'same-origin',
    });
    if (!resp.ok) return DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS;
    const { data } = await parseJsonResponse<Partial<NotificationIntegrationsStatus>>(resp);
    if (!data?.twilio || !data?.resend || !data?.smtp) {
      return DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS;
    }
    return {
      twilio: data.twilio,
      resend: data.resend,
      smtp: data.smtp,
      emailDeliveryReady: Boolean(data.emailDeliveryReady),
    };
  } catch {
    return DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS;
  }
}

export async function dispatchEmailDigest(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{
  delivered: boolean;
  configured: boolean;
  status?: 'Configured' | 'Not Configured';
  transport: string;
  recipient: string;
  subject: string;
  previewText: string;
  highRiskCount: number;
  detail: string;
}> {
  return apiFetch('/api/integrations/email-digest/dispatch', {
    method: 'POST',
  });
}

export async function dispatchSmsAlert(
  input: { toPhoneNumber?: string; message?: string },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<{
  configured: boolean;
  delivered: boolean;
  status?: 'Configured' | 'Not Configured';
  toPhoneNumber: string;
  messageSid?: string;
  previewMessage: string;
  detail?: string;
  error?: string;
}> {
  return apiFetch('/api/integrations/sms/dispatch', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchProductCollaborations(
  user: UserSessionProfile,
  productId: string,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ProductCollaborationNote[]> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ notes: ProductCollaborationNote[] }>(
      `/api/products/${encodeURIComponent(productId)}/collaborations`,
    );
    return res.notes;
  }
  const colPath = `users/${user.uid}/collaborationNotes`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', user.uid, 'collaborationNotes'), where('productId', '==', productId)),
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as Omit<ProductCollaborationNote, 'id' | 'createdAt' | 'updatedAt'>),
          id: d.id,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function addProductCollaborationNote(
  user: UserSessionProfile,
  productId: string,
  input: { note: string; assignee?: string; workspaceName?: string },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ProductCollaborationNote> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ note: ProductCollaborationNote }>(
      `/api/products/${encodeURIComponent(productId)}/collaborations`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
    return res.note;
  }
  const noteId = makeClientId('collab');
  const now = new Date().toISOString();
  const docPath = `users/${user.uid}/collaborationNotes/${noteId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'collaborationNotes', noteId), {
      id: noteId,
      productId,
      ownerId: user.uid,
      authorUid: user.uid,
      authorName: user.displayName,
      note: input.note.trim(),
      ...(input.assignee?.trim() ? { assignee: input.assignee.trim() } : {}),
      ...(input.workspaceName?.trim() ? { workspaceName: input.workspaceName.trim() } : {}),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
  return {
    id: noteId,
    productId,
    ownerId: user.uid,
    authorUid: user.uid,
    authorName: user.displayName,
    note: input.note.trim(),
    assignee: input.assignee?.trim() || undefined,
    workspaceName: input.workspaceName?.trim() || undefined,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateProductCollaborationNoteStatus(
  user: UserSessionProfile,
  productId: string,
  noteId: string,
  status: ProductCollaborationStatus,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<ProductCollaborationNote> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ note: ProductCollaborationNote }>(
      `/api/products/${encodeURIComponent(productId)}/collaborations/${encodeURIComponent(noteId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    );
    return res.note;
  }
  const docPath = `users/${user.uid}/collaborationNotes/${noteId}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'collaborationNotes', noteId), {
      status,
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(doc(db, 'users', user.uid, 'collaborationNotes', noteId));
    const data = snap.data() || {};
    return {
      ...(data as Omit<ProductCollaborationNote, 'id' | 'createdAt' | 'updatedAt'>),
      id: noteId,
      productId,
      ownerId: user.uid,
      authorUid: String(data.authorUid || user.uid),
      authorName: String(data.authorName || user.displayName),
      note: String(data.note || ''),
      status,
      createdAt: tsToIso(data.createdAt),
      updatedAt: tsToIso(data.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

// --- Release 03 & 04: Dedicated Evidence Trust Engine ---

export async function fetchEvidenceRecords(
  user: UserSessionProfile,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  productId?: string,
  scope: 'mine' | 'review_queue' = 'mine',
): Promise<{ records: EvidenceRecord[]; summary: EvidenceTrustSummary }> {
  if (user.authMode !== 'firebase') {
    const params = new URLSearchParams();
    if (productId) params.set('productId', productId);
    if (scope === 'review_queue') params.set('scope', 'review_queue');
    const qs = params.toString();
    return apiFetch<{ records: EvidenceRecord[]; summary: EvidenceTrustSummary }>(
      `/api/evidence${qs ? `?${qs}` : ''}`,
    );
  }

  const colPath = `users/${user.uid}/evidenceRecords`;
  try {
    const q = productId
      ? query(
          collection(db, 'users', user.uid, 'evidenceRecords'),
          where('ownerId', '==', user.uid),
          where('productId', '==', productId),
          limit(100),
        )
      : query(
          collection(db, 'users', user.uid, 'evidenceRecords'),
          where('ownerId', '==', user.uid),
          limit(200),
        );
    const snap = await getDocs(q);
    const records: EvidenceRecord[] = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as Omit<EvidenceRecord, 'id' | 'createdAt' | 'updatedAt'>),
          id: d.id,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const prodIds = productId
      ? [productId]
      : (await fetchProducts(user, apiFetch)).map((p) => p.id);
    const summary = evaluateEvidenceTrustSummary(records, prodIds);
    return { records, summary };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function createEvidenceRecord(
  user: UserSessionProfile,
  input: {
    productId: string;
    title: string;
    docType: EvidenceDocumentType;
    fileName?: string;
    mimeType?: string;
    fileSizeBytes?: number;
    sha256Digest?: string;
    contentForHash?: string;
    sourceUrl?: string;
    issuerName?: string;
    issuedAt?: string;
    expiresAt?: string;
    notes?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<EvidenceRecord> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ record: EvidenceRecord }>('/api/evidence', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.record;
  }

  let sha256Digest = input.sha256Digest?.trim().toLowerCase() || '';
  if (!isValidSha256Hex(sha256Digest)) {
    const material =
      input.contentForHash ||
      `${input.productId}|${input.title}|${input.fileName || ''}|${input.sourceUrl || ''}|${Date.now()}`;
    sha256Digest = await computeContentSha256Hex(material);
  }

  const evidenceId = makeClientId('evd');
  const docPath = `users/${user.uid}/evidenceRecords/${evidenceId}`;
  const nowIso = new Date().toISOString();

  const payload = stripUndefined({
    id: evidenceId,
    ownerId: user.uid,
    productId: input.productId,
    title: input.title.trim(),
    docType: input.docType,
    verificationState: 'uploaded_unverified' as EvidenceVerificationState,
    fileName: input.fileName?.trim() || undefined,
    mimeType: input.mimeType?.trim() || undefined,
    fileSizeBytes: input.fileSizeBytes,
    sha256Digest,
    sourceUrl: input.sourceUrl?.trim() || undefined,
    issuerName: input.issuerName?.trim() || undefined,
    issuedAt: input.issuedAt?.trim() || undefined,
    expiresAt: input.expiresAt?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'users', user.uid, 'evidenceRecords', evidenceId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }

  return {
    id: evidenceId,
    ownerId: user.uid,
    productId: input.productId,
    title: input.title.trim(),
    docType: input.docType,
    verificationState: 'uploaded_unverified',
    fileName: input.fileName?.trim() || undefined,
    mimeType: input.mimeType?.trim() || undefined,
    fileSizeBytes: input.fileSizeBytes,
    sha256Digest,
    sourceUrl: input.sourceUrl?.trim() || undefined,
    issuerName: input.issuerName?.trim() || undefined,
    issuedAt: input.issuedAt?.trim() || undefined,
    expiresAt: input.expiresAt?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function updateEvidenceRecord(
  user: UserSessionProfile,
  evidence: EvidenceRecord,
  patch: {
    verificationState?: EvidenceVerificationState;
    reviewerNotes?: string;
    title?: string;
    docType?: EvidenceDocumentType;
    sourceUrl?: string;
    issuerName?: string;
    issuedAt?: string;
    expiresAt?: string;
    notes?: string;
  },
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<EvidenceRecord> {
  if (user.authMode !== 'firebase') {
    const res = await apiFetch<{ record: EvidenceRecord }>(
      `/api/evidence/${encodeURIComponent(evidence.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
    );
    return res.record;
  }

  const targetOwnerId = evidence.ownerId || user.uid;
  const docPath = `users/${targetOwnerId}/evidenceRecords/${evidence.id}`;
  const isReviewerAction =
    patch.verificationState === 'human_verified' ||
    patch.verificationState === 'rejected' ||
    patch.reviewerNotes !== undefined;
  const nowIso = new Date().toISOString();

  const updatePayload = isReviewerAction
    ? stripUndefined({
        verificationState: patch.verificationState ?? evidence.verificationState,
        reviewerUid: user.uid,
        reviewerNotes: patch.reviewerNotes?.trim() || undefined,
        ...(patch.verificationState === 'human_verified' ? { verifiedAt: nowIso } : {}),
        updatedAt: serverTimestamp(),
      })
    : stripUndefined({
        ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
        ...(patch.docType !== undefined ? { docType: patch.docType } : {}),
        ...(patch.sourceUrl !== undefined ? { sourceUrl: patch.sourceUrl.trim() } : {}),
        ...(patch.issuerName !== undefined ? { issuerName: patch.issuerName.trim() } : {}),
        ...(patch.issuedAt !== undefined ? { issuedAt: patch.issuedAt.trim() } : {}),
        ...(patch.expiresAt !== undefined ? { expiresAt: patch.expiresAt.trim() } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes.trim() } : {}),
        ...(patch.verificationState !== undefined ? { verificationState: patch.verificationState } : {}),
        updatedAt: serverTimestamp(),
      });

  try {
    await updateDoc(doc(db, 'users', targetOwnerId, 'evidenceRecords', evidence.id), updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }

  return {
    ...evidence,
    ...patch,
    ...(isReviewerAction
      ? {
          reviewerUid: user.uid,
          verifiedAt: patch.verificationState === 'human_verified' ? nowIso : evidence.verifiedAt,
        }
      : {}),
    updatedAt: nowIso,
  };
}

export async function deleteEvidenceRecord(
  user: UserSessionProfile,
  evidence: EvidenceRecord,
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
): Promise<void> {
  if (user.authMode !== 'firebase') {
    await apiFetch(`/api/evidence/${encodeURIComponent(evidence.id)}`, {
      method: 'DELETE',
    });
    return;
  }
  const targetOwnerId = evidence.ownerId || user.uid;
  const docPath = `users/${targetOwnerId}/evidenceRecords/${evidence.id}`;
  try {
    await deleteDoc(doc(db, 'users', targetOwnerId, 'evidenceRecords', evidence.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}





