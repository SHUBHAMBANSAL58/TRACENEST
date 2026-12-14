import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { UserSessionProfile } from '../types/tracenest';

export type AiWorkspaceRecordType =
  | 'decision'
  | 'deep_research'
  | 'document_analysis'
  | 'map_hub'
  | 'semantic_search'
  | 'creative_asset';

export interface AiWorkspaceRecord {
  id: string;
  ownerId: string;
  recordType: AiWorkspaceRecordType;
  title: string;
  summary: string;
  payloadJson: string;
  createdAt: string;
  updatedAt: string;
}

const LOCAL_FALLBACK_KEY = 'tracenest_ai_workspace_records_local';

function sanitizeId(raw?: string): string {
  const cleaned = (raw || `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`).replace(
    /[^a-zA-Z0-9_-]/g,
    '_',
  );
  return cleaned.slice(0, 128) || 'rec_default';
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function saveAiWorkspaceRecord(
  user: UserSessionProfile | null,
  input: {
    id?: string;
    recordType: AiWorkspaceRecordType;
    title: string;
    summary: string;
    payload: unknown;
  },
): Promise<AiWorkspaceRecord> {
  const id = sanitizeId(input.id);
  const title = input.title.trim().slice(0, 200) || 'Untitled AI Record';
  const summary = input.summary.trim().slice(0, 2000) || 'Saved workspace insight';
  let payloadJson = JSON.stringify(input.payload ?? {});
  if (payloadJson.length > 25000) {
    payloadJson = JSON.stringify({
      truncated: true,
      excerpt: payloadJson.slice(0, 24000),
    });
  }

  const nowIso = new Date().toISOString();

  if (user && user.authMode === 'firebase') {
    const path = `users/${user.uid}/aiWorkspaceRecords/${id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'aiWorkspaceRecords', id), {
        id,
        ownerId: user.uid,
        recordType: input.recordType,
        title,
        summary,
        payloadJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    return {
      id,
      ownerId: user.uid,
      recordType: input.recordType,
      title,
      summary,
      payloadJson,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  // Local fallback for unauthenticated / non-Firebase demo mode
  const record: AiWorkspaceRecord = {
    id,
    ownerId: user?.uid || 'local_demo',
    recordType: input.recordType,
    title,
    summary,
    payloadJson,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  try {
    const existingRaw = window.localStorage.getItem(LOCAL_FALLBACK_KEY);
    const existing: AiWorkspaceRecord[] = existingRaw ? JSON.parse(existingRaw) : [];
    const next = [record, ...existing.filter((r) => r.id !== id)].slice(0, 50);
    window.localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return record;
}

export async function listAiWorkspaceRecords(
  user: UserSessionProfile | null,
  filterType?: AiWorkspaceRecordType,
): Promise<AiWorkspaceRecord[]> {
  if (user && user.authMode === 'firebase') {
    const colPath = `users/${user.uid}/aiWorkspaceRecords`;
    try {
      const q = query(
        collection(db, 'users', user.uid, 'aiWorkspaceRecords'),
        orderBy('updatedAt', 'desc'),
        limit(50),
      );
      const snap = await getDocs(q);
      const records: AiWorkspaceRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: String(data.ownerId || user.uid),
          recordType: data.recordType as AiWorkspaceRecordType,
          title: String(data.title || ''),
          summary: String(data.summary || ''),
          payloadJson: String(data.payloadJson || '{}'),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      });
      return filterType ? records.filter((r) => r.recordType === filterType) : records;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
  }

  try {
    const existingRaw = window.localStorage.getItem(LOCAL_FALLBACK_KEY);
    const existing: AiWorkspaceRecord[] = existingRaw ? JSON.parse(existingRaw) : [];
    return filterType ? existing.filter((r) => r.recordType === filterType) : existing;
  } catch {
    return [];
  }
}

export async function deleteAiWorkspaceRecord(
  user: UserSessionProfile | null,
  recordId: string,
): Promise<void> {
  const safeId = sanitizeId(recordId);
  if (user && user.authMode === 'firebase') {
    const path = `users/${user.uid}/aiWorkspaceRecords/${safeId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'aiWorkspaceRecords', safeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
    return;
  }

  try {
    const existingRaw = window.localStorage.getItem(LOCAL_FALLBACK_KEY);
    const existing: AiWorkspaceRecord[] = existingRaw ? JSON.parse(existingRaw) : [];
    window.localStorage.setItem(
      LOCAL_FALLBACK_KEY,
      JSON.stringify(existing.filter((r) => r.id !== safeId)),
    );
  } catch {
    // ignore
  }
}
