import { useCallback, useEffect, useState } from 'react';

export type InvestigationEntityKind =
  | 'product'
  | 'notice'
  | 'supplier'
  | 'evidence'
  | 'component'
  | 'passport'
  | 'regulation';

export interface InvestigationTrayItem {
  id: string;
  kind: InvestigationEntityKind;
  label: string;
  sublabel?: string;
  to: string;
  pinnedAt: string;
}

const TRAY_STORAGE_KEY = 'tracenest_investigation_tray_v20';
const TRAY_EVENT_NAME = 'tracenest:investigation-tray-changed';
const MAX_TRAY_ITEMS = 12;

export function sanitizeInvestigationTray(raw: unknown): InvestigationTrayItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: InvestigationTrayItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim().slice(0, 120) : '';
    const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 160) : '';
    const to = typeof rec.to === 'string' && rec.to.startsWith('/') ? rec.to.slice(0, 240) : '/dashboard';
    const kind =
      rec.kind === 'product' ||
      rec.kind === 'notice' ||
      rec.kind === 'supplier' ||
      rec.kind === 'evidence' ||
      rec.kind === 'component' ||
      rec.kind === 'passport' ||
      rec.kind === 'regulation'
        ? rec.kind
        : 'product';
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      kind,
      label,
      sublabel: typeof rec.sublabel === 'string' ? rec.sublabel.trim().slice(0, 160) : undefined,
      to,
      pinnedAt: typeof rec.pinnedAt === 'string' ? rec.pinnedAt : new Date().toISOString(),
    });
    if (out.length >= MAX_TRAY_ITEMS) break;
  }
  return out;
}

export function upsertInvestigationTrayItem(
  current: InvestigationTrayItem[],
  item: Omit<InvestigationTrayItem, 'pinnedAt'>,
): InvestigationTrayItem[] {
  const nextItem: InvestigationTrayItem = {
    ...item,
    pinnedAt: new Date().toISOString(),
  };
  const filtered = current.filter((existing) => existing.id !== item.id);
  return sanitizeInvestigationTray([nextItem, ...filtered]);
}

export function removeInvestigationTrayItem(
  current: InvestigationTrayItem[],
  id: string,
): InvestigationTrayItem[] {
  return current.filter((item) => item.id !== id);
}

export function readInvestigationTray(): InvestigationTrayItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TRAY_STORAGE_KEY);
    return raw ? sanitizeInvestigationTray(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function writeInvestigationTray(items: InvestigationTrayItem[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRAY_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(TRAY_EVENT_NAME));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function useInvestigationTray() {
  const [items, setItems] = useState<InvestigationTrayItem[]>(readInvestigationTray);

  useEffect(() => {
    const sync = () => setItems(readInvestigationTray());
    window.addEventListener(TRAY_EVENT_NAME, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TRAY_EVENT_NAME, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const pinItem = useCallback((item: Omit<InvestigationTrayItem, 'pinnedAt'>) => {
    const next = upsertInvestigationTrayItem(readInvestigationTray(), item);
    writeInvestigationTray(next);
    setItems(next);
  }, []);

  const unpinItem = useCallback((id: string) => {
    const next = removeInvestigationTrayItem(readInvestigationTray(), id);
    writeInvestigationTray(next);
    setItems(next);
  }, []);

  const clearTray = useCallback(() => {
    writeInvestigationTray([]);
    setItems([]);
  }, []);

  const isPinned = useCallback((id: string) => items.some((i) => i.id === id), [items]);

  return {
    items,
    pinItem,
    unpinItem,
    clearTray,
    isPinned,
  };
}
