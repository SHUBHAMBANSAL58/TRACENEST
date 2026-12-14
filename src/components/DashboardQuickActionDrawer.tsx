import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileUp,
  QrCode,
  Radar,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  BULK_IMPORT_SAMPLES,
  parseBulkImportInput,
  type BulkImportFormat,
} from '../lib/bulkImport';
import {
  createProductsBatch,
  recheckAllUserProducts,
  removeProductRecord,
  shareProductPassport,
  type BulkRecallScanSummary,
} from '../lib/dataService';
import { DEFAULT_PASSPORT_SHARE_SETTINGS } from '../lib/lifecycle';
import {
  PRODUCT_CATEGORIES,
  type PassportShareSettings,
  type Product,
  type ProductCategory,
  type PublicProductPassport,
  type UserSessionProfile,
} from '../types/tracenest';

export type QuickActionDrawerTab = 'import' | 'passport' | 'scan';
type ScanScope = 'all' | 'missing_batch' | ProductCategory;

export interface DashboardQuickActionDrawerProps {
  open: boolean;
  initialTab?: QuickActionDrawerTab;
  onClose: () => void;
  user: UserSessionProfile | null;
  products: Product[];
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>;
}

const DRAWER_TABS: Array<{
  id: QuickActionDrawerTab;
  label: string;
  subtitle: string;
}> = [
  {
    id: 'import',
    label: 'Import',
    subtitle: 'Catalog & SBOM',
  },
  {
    id: 'passport',
    label: 'Passport',
    subtitle: 'QR & Visibility',
  },
  {
    id: 'scan',
    label: 'Safety Scan',
    subtitle: 'Recall Check',
  },
];

export function DashboardQuickActionDrawer({
  open,
  initialTab = 'import',
  onClose,
  user,
  products,
  apiFetch,
}: DashboardQuickActionDrawerProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<QuickActionDrawerTab>(initialTab);

  // Import workflow state
  const [importPreset, setImportPreset] = useState<'csv' | 'cyclonedx' | 'spdx' | 'custom'>('csv');
  const [importRaw, setImportRaw] = useState<string>(BULK_IMPORT_SAMPLES.csv);
  const [importSummary, setImportSummary] = useState<{
    createdProducts: Product[];
    matchCount: number;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Rapid passport workflow state
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [shareSettings, setShareSettings] = useState<PassportShareSettings>(
    DEFAULT_PASSPORT_SHARE_SETTINGS,
  );
  const [generatedPassport, setGeneratedPassport] = useState<{
    product: Product;
    passport: PublicProductPassport;
  } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Safety scan workflow state
  const [scanScope, setScanScope] = useState<ScanScope>('all');
  const [scanResult, setScanResult] = useState<{
    summary: BulkRecallScanSummary;
    scopeLabel: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (products.length === 0) {
      setSelectedProductId('');
      return;
    }
    if (!selectedProductId || !products.some((p) => p.id === selectedProductId)) {
      setSelectedProductId(products[0].id);
    }
  }, [products, selectedProductId]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0] || null,
    [products, selectedProductId],
  );

  useEffect(() => {
    if (selectedProduct?.shareSettings) {
      setShareSettings(selectedProduct.shareSettings);
    } else {
      setShareSettings(DEFAULT_PASSPORT_SHARE_SETTINGS);
    }
  }, [selectedProduct?.id, selectedProduct?.shareSettings]);

  const activeShareId =
    generatedPassport && selectedProduct && generatedPassport.product.id === selectedProduct.id
      ? generatedPassport.passport.shareId || generatedPassport.product.passportShareId || ''
      : selectedProduct?.passportShareId || '';

  const publicPassportUrl =
    activeShareId && typeof window !== 'undefined'
      ? `${window.location.origin}/passport/${activeShareId}`
      : '';

  useEffect(() => {
    let active = true;
    if (!publicPassportUrl) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(publicPassportUrl, {
      width: 176,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [publicPassportUrl]);

  const importPreview = useMemo(
    () => parseBulkImportInput(importRaw, products),
    [importRaw, products],
  );

  const scopedScanProducts = useMemo(() => {
    if (scanScope === 'all') return products;
    if (scanScope === 'missing_batch') {
      return products.filter((p) => !p.batchNumber?.trim() && !p.lotNumber?.trim());
    }
    return products.filter((p) => p.category === scanScope);
  }, [products, scanScope]);

  const scanScopeLabel = useMemo(() => {
    if (scanScope === 'all') return 'All Vault Assets';
    if (scanScope === 'missing_batch') return 'Missing Batch / Lot';
    return scanScope;
  }, [scanScope]);

  const invalidateDashboardQueries = async () => {
    if (!user) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['products', user.uid] }),
      queryClient.invalidateQueries({ queryKey: ['notifications', user.uid] }),
      queryClient.invalidateQueries({ queryKey: ['lifecycle-events', user.uid] }),
      queryClient.invalidateQueries({ queryKey: ['compliance-audit', user.uid] }),
    ]);
  };

  const importMutation = useMutation({
    mutationFn: async (overrideDrafts?: typeof importPreview.validDrafts) => {
      if (!user) throw new Error('Sign in required to import products.');
      const drafts = overrideDrafts ?? importPreview.validDrafts;
      if (drafts.length === 0) {
        throw new Error('No new non-duplicate rows ready to import. Choose another preset or generate a unique asset.');
      }
      const res = await createProductsBatch(
        user,
        drafts,
        `Quick-Action Drawer (${importPreview.format.toUpperCase()})`,
        apiFetch,
      );
      return res;
    },
    onSuccess: async (res) => {
      setImportError(null);
      setImportSummary({ createdProducts: res.products, matchCount: res.matchCount });
      if (res.products[0]) {
        setSelectedProductId(res.products[0].id);
      }
      await invalidateDashboardQueries();
    },
    onError: (err) => {
      setImportError(err instanceof Error ? err.message : 'Unable to import products.');
    },
  });

  const undoImportMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!user) return 0;
      let removed = 0;
      for (const id of ids) {
        await removeProductRecord(user, id, apiFetch);
        removed += 1;
      }
      return removed;
    },
    onSuccess: async () => {
      setImportSummary(null);
      await invalidateDashboardQueries();
    },
    onError: (err) => {
      setImportError(err instanceof Error ? err.message : 'Unable to undo import batch.');
    },
  });

  const passportMutation = useMutation({
    mutationFn: async () => {
      if (!user || !selectedProduct) {
        throw new Error('Select a Vault product before generating a passport.');
      }
      return shareProductPassport(user, selectedProduct, shareSettings, apiFetch);
    },
    onSuccess: async (res) => {
      setGeneratedPassport(res);
      await queryClient.invalidateQueries({ queryKey: ['products', user?.uid] });
    },
  });

  const scanMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sign in required to run a safety scan.');
      if (scopedScanProducts.length === 0) {
        throw new Error(`No Vault assets match scope "${scanScopeLabel}".`);
      }
      const summary = await recheckAllUserProducts(user, scopedScanProducts, apiFetch);
      return { summary, scopeLabel: scanScopeLabel };
    },
    onSuccess: async (res) => {
      setScanResult(res);
      await invalidateDashboardQueries();
    },
  });

  const handleSelectPreset = (preset: 'csv' | 'cyclonedx' | 'spdx') => {
    setImportPreset(preset);
    setImportRaw(BULK_IMPORT_SAMPLES[preset]);
    setImportError(null);
    setImportSummary(null);
  };

  const handleUploadFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setImportPreset('custom');
      setImportRaw(content);
      setImportError(null);
      setImportSummary(null);
    };
    reader.onerror = () => setImportError('Unable to read uploaded file.');
    reader.readAsText(file);
  };

  const handleOneClickFreshPack = () => {
    const suffix = String(Date.now()).slice(-4);
    const jsonDraft = JSON.stringify(
      [
        {
          name: `Apex Thermal Relay Module ${suffix}`,
          brand: 'VoltEdge',
          category: 'Electronics',
          modelNumber: `VE-TR-${suffix}`,
          batchNumber: `BATCH-Q-${suffix}`,
          roomLocation: 'Operations Lab',
        },
        {
          name: `PureAir HEPA Pro Core ${suffix}`,
          brand: 'PureAir',
          category: 'Electrical appliances',
          modelNumber: `PA-HP-${suffix}`,
          batchNumber: `LOT-Q-${suffix}`,
          roomLocation: 'Main Facility',
        },
      ],
      null,
      2,
    );
    setImportPreset('custom');
    setImportRaw(jsonDraft);
    const parsed = parseBulkImportInput(jsonDraft, products, 'json' as BulkImportFormat);
    if (parsed.validDrafts.length > 0) {
      importMutation.mutate(parsed.validDrafts);
    }
  };

  const handleCopyLink = () => {
    if (!publicPassportUrl) return;
    navigator.clipboard?.writeText(publicPassportUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const flaggedProducts = useMemo(
    () =>
      scopedScanProducts.filter(
        (p) => p.highestMatchStatus === 'confirmed_match' || p.highestMatchStatus === 'potential_match',
      ),
    [scopedScanProducts],
  );

  if (!open || !user) return null;

  const drawerNode = (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-action-drawer-title"
      onClick={onClose}
    >
      <aside
        data-testid="dashboard-quick-action-drawer"
        className="w-full sm:w-[490px] max-w-full h-full bg-white dark:bg-[#091122] border-l border-[var(--tn-border-strong)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--tn-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-5 h-5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-sky-600 dark:text-cyan-300">
                Rapid Operations
              </p>
              <h2
                id="quick-action-drawer-title"
                className="font-display text-base font-semibold text-[var(--tn-text-primary)] truncate"
              >
                Quick Actions
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick-action drawer"
            className="p-2 rounded-lg tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Workflow Segmented Switcher */}
        <div
          className="px-5 py-3 border-b border-[var(--tn-border)] grid grid-cols-3 gap-1.5 bg-[var(--tn-surface-elevated)]"
          role="tablist"
          aria-label="Quick action workflows"
        >
          {DRAWER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 py-2 rounded-lg text-left transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'tn-panel text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                <span className="block text-xs font-semibold truncate">{tab.label}</span>
                <span
                  className={`block text-[10px] truncate mt-0.5 ${
                    active ? 'text-blue-100' : 'text-[var(--tn-text-muted)]'
                  }`}
                >
                  {tab.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* TAB 1: ONE-CLICK PRODUCT IMPORT */}
          {activeTab === 'import' && (
            <div className="space-y-4">
              <div className="tn-panel-elevated rounded-xl p-4 space-y-3 border border-[var(--tn-border)]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                      One-Click Catalog &amp; SBOM Import
                    </h3>
                    <p className="text-[11px] text-[var(--tn-text-secondary)] mt-0.5">
                      Import validated CSV, JSON, CycloneDX, or SPDX assets directly into your Vault with automatic safety rule matching.
                    </p>
                  </div>
                </div>

                {/* Preset & File Controls */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSelectPreset('csv')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                      importPreset === 'csv'
                        ? 'bg-sky-600 text-white'
                        : 'tn-panel text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                    }`}
                  >
                    CSV Pack
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPreset('cyclonedx')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                      importPreset === 'cyclonedx'
                        ? 'bg-sky-600 text-white'
                        : 'tn-panel text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                    }`}
                  >
                    CycloneDX SBOM
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPreset('spdx')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                      importPreset === 'spdx'
                        ? 'bg-sky-600 text-white'
                        : 'tn-panel text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                    }`}
                  >
                    SPDX SBOM
                  </button>

                  <label
                    htmlFor="drawer-import-file"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg tn-panel text-[var(--tn-text-primary)] hover:border-cyan-400/50 cursor-pointer ml-auto"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                    Upload File
                  </label>
                  <input
                    id="drawer-import-file"
                    type="file"
                    accept=".csv,.json,.txt"
                    onChange={(e) => handleUploadFile(e.target.files?.[0])}
                    className="sr-only"
                  />
                </div>

                <div>
                  <label htmlFor="drawer-import-payload" className="sr-only">
                    Quick import CSV or JSON payload
                  </label>
                  <textarea
                    id="drawer-import-payload"
                    rows={5}
                    value={importRaw}
                    onChange={(e) => setImportRaw(e.target.value)}
                    className="tn-input w-full p-2.5 font-mono text-[11px] rounded-lg"
                  />
                </div>

                {/* Live Validation Counters */}
                <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                  <div className="tn-panel rounded-lg p-2.5">
                    <span className="text-[10px] text-[var(--tn-text-muted)] block">Ready</span>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {importPreview.validCount}
                    </span>
                  </div>
                  <div className="tn-panel rounded-lg p-2.5">
                    <span className="text-[10px] text-[var(--tn-text-muted)] block">Duplicates</span>
                    <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                      {importPreview.duplicateCount}
                    </span>
                  </div>
                  <div className="tn-panel rounded-lg p-2.5">
                    <span className="text-[10px] text-[var(--tn-text-muted)] block">Errors</span>
                    <span className="text-sm font-bold text-red-600 dark:text-red-400">
                      {importPreview.errorCount}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={importMutation.isPending || importPreview.validCount === 0}
                    onClick={() => importMutation.mutate(undefined)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap"
                  >
                    {importMutation.isPending ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {importMutation.isPending
                      ? 'Importing...'
                      : `One-Click Import (${importPreview.validCount})`}
                  </button>

                  {importPreview.validCount === 0 && (
                    <button
                      type="button"
                      disabled={importMutation.isPending}
                      onClick={handleOneClickFreshPack}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold tn-panel text-sky-700 dark:text-cyan-300 border border-sky-500/35 hover:bg-sky-500/10 rounded-xl whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      Import Fresh Sample Pack
                    </button>
                  )}
                </div>
              </div>

              {importError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-500/10 border border-red-500/35 text-red-700 dark:text-red-300"
                >
                  {importError}
                </div>
              )}

              {importSummary && (
                <div
                  role="status"
                  className="tn-panel-elevated rounded-xl p-4 border border-emerald-500/35 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-semibold text-[var(--tn-text-primary)]">
                          Imported {importSummary.createdProducts.length} product(s) to Vault
                        </p>
                        <p className="text-[11px] text-[var(--tn-text-secondary)] font-mono">
                          {importSummary.matchCount} recall signal(s) detected during intake
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={undoImportMutation.isPending}
                      onClick={() =>
                        undoImportMutation.mutate(importSummary.createdProducts.map((p) => p.id))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Undo
                    </button>
                  </div>

                  <ul className="space-y-1.5">
                    {importSummary.createdProducts.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg tn-panel"
                      >
                        <span className="truncate font-medium text-[var(--tn-text-primary)]">
                          {item.name}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProductId(item.id);
                              setActiveTab('passport');
                            }}
                            className="text-[11px] font-medium text-sky-600 dark:text-cyan-300 hover:underline"
                          >
                            Passport →
                          </button>
                          <Link
                            to={`/vault/${item.id}`}
                            onClick={onClose}
                            className="text-[11px] text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]"
                          >
                            View
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: RAPID PASSPORT GENERATION */}
          {activeTab === 'passport' && (
            <div className="space-y-4">
              <div className="tn-panel-elevated rounded-xl p-4 space-y-3.5 border border-[var(--tn-border)]">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    Rapid Digital Product Passport &amp; QR Generator
                  </h3>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-0.5">
                    Publish a verifiable public Digital Product Passport and scannable QR tag for any registered Vault product.
                  </p>
                </div>

                {products.length === 0 ? (
                  <div className="p-4 rounded-xl tn-panel text-center space-y-2">
                    <p className="text-[var(--tn-text-muted)]">
                      No products in your Vault yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('import')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium"
                    >
                      Go to One-Click Import
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="drawer-passport-product"
                        className="block text-[11px] font-medium text-[var(--tn-text-secondary)] mb-1"
                      >
                        Select Vault Asset
                      </label>
                      <select
                        id="drawer-passport-product"
                        value={selectedProduct?.id || ''}
                        onChange={(e) => {
                          setSelectedProductId(e.target.value);
                          setGeneratedPassport(null);
                        }}
                        className="tn-input w-full px-3 py-2 text-xs rounded-lg"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — {p.brand} {p.passportShareId ? '(Passport Active)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <fieldset className="space-y-1.5 pt-1">
                      <legend className="text-[11px] font-semibold text-[var(--tn-text-primary)] mb-1">
                        Public Visibility Controls
                      </legend>
                      {(
                        [
                          ['showModelNumber', 'Include Model Number'],
                          ['showBatchNumber', 'Include Batch / Lot Number'],
                          ['showWarrantyStatus', 'Include Documented Warranty Status'],
                          ['showSafetyStatus', 'Include Safety Notice Match Status'],
                          ['showCategoryAndRoom', 'Include Category & Room Location'],
                        ] as Array<[keyof PassportShareSettings, string]>
                      ).map(([key, label]) => (
                        <label key={key} className="flex items-center gap-2 cursor-pointer text-[var(--tn-text-secondary)]">
                          <input
                            type="checkbox"
                            checked={shareSettings[key]}
                            onChange={(e) =>
                              setShareSettings((prev) => ({
                                ...prev,
                                [key]: e.target.checked,
                              }))
                            }
                            className="h-3.5 w-3.5 rounded accent-cyan-500"
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </fieldset>

                    <button
                      type="button"
                      disabled={passportMutation.isPending || !selectedProduct}
                      onClick={() => passportMutation.mutate()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-45 rounded-xl transition-colors"
                    >
                      {passportMutation.isPending ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {passportMutation.isPending
                        ? 'Publishing Passport...'
                        : selectedProduct?.passportShareId
                          ? 'Refresh Digital Passport & QR'
                          : 'Generate Digital Passport & QR'}
                    </button>
                  </>
                )}
              </div>

              {passportMutation.isError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-500/10 border border-red-500/35 text-red-700 dark:text-red-300"
                >
                  {passportMutation.error instanceof Error
                    ? passportMutation.error.message
                    : 'Unable to publish Digital Product Passport.'}
                </div>
              )}

              {activeShareId && selectedProduct && (
                <div
                  role="status"
                  className="tn-panel-elevated rounded-xl p-4 border border-cyan-500/35 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase text-[var(--tn-cyan)]">
                        Active Digital Passport
                      </p>
                      <p className="font-semibold text-[var(--tn-text-primary)]">
                        {selectedProduct.name}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                        ID: {activeShareId}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Published
                    </span>
                  </div>

                  {qrDataUrl && (
                    <div className="flex items-center gap-4 p-3 rounded-xl tn-panel">
                      <img
                        src={qrDataUrl}
                        alt={`QR Code for ${selectedProduct.name} Digital Product Passport`}
                        className="w-24 h-24 rounded-lg bg-white p-1 shrink-0"
                      />
                      <div className="min-w-0 space-y-2">
                        <p className="text-[11px] text-[var(--tn-text-secondary)] break-all font-mono">
                          {publicPassportUrl}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleCopyLink}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50"
                          >
                            {copiedLink ? (
                              <Check className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3 h-3" aria-hidden="true" />
                            )}
                            {copiedLink ? 'Copied' : 'Copy Link'}
                          </button>
                          <Link
                            to={`/passport/${activeShareId}`}
                            onClick={onClose}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium"
                          >
                            Open Passport
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: INSTANT SAFETY SCAN CHECKS */}
          {activeTab === 'scan' && (
            <div className="space-y-4">
              <div className="tn-panel-elevated rounded-xl p-4 space-y-3.5 border border-[var(--tn-border)]">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    Instant Safety &amp; Recall Scan Check
                  </h3>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-0.5">
                    Evaluate Vault items immediately against published recall notices, batch ranges, GTIN barcodes, and model numbers.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="drawer-scan-scope"
                    className="block text-[11px] font-medium text-[var(--tn-text-secondary)] mb-1"
                  >
                    Scan Scope ({scopedScanProducts.length} asset(s))
                  </label>
                  <select
                    id="drawer-scan-scope"
                    value={scanScope}
                    onChange={(e) => setScanScope(e.target.value as ScanScope)}
                    className="tn-input w-full px-3 py-2 text-xs rounded-lg"
                  >
                    <option value="all">All Vault Assets ({products.length})</option>
                    <option value="missing_batch">
                      Missing Batch / Lot ({products.filter((p) => !p.batchNumber?.trim() && !p.lotNumber?.trim()).length})
                    </option>
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat} ({products.filter((p) => p.category === cat).length})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={scanMutation.isPending || scopedScanProducts.length === 0}
                  onClick={() => scanMutation.mutate()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-45 rounded-xl transition-colors"
                >
                  {scanMutation.isPending ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Radar className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {scanMutation.isPending
                    ? `Scanning ${scopedScanProducts.length} asset(s)...`
                    : `Run Instant Safety Scan (${scopedScanProducts.length})`}
                </button>
              </div>

              {scanMutation.isError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-500/10 border border-red-500/35 text-red-700 dark:text-red-300"
                >
                  {scanMutation.error instanceof Error
                    ? scanMutation.error.message
                    : 'Unable to run instant safety scan.'}
                </div>
              )}

              {scanResult && (
                <div
                  role="status"
                  className="tn-panel-elevated rounded-xl p-4 border border-[var(--tn-border-strong)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {scanResult.summary.confirmedCount > 0 ? (
                        <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                      )}
                      <div>
                        <p className="font-semibold text-[var(--tn-text-primary)]">
                          Scan Complete · {scanResult.scopeLabel}
                        </p>
                        <p className="font-mono text-[10px] text-[var(--tn-text-muted)]">
                          {new Date(scanResult.summary.scannedAt).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                    <div className="tn-panel rounded-lg p-2.5">
                      <span className="text-[10px] text-[var(--tn-text-muted)] block">Scanned</span>
                      <span className="text-sm font-bold text-[var(--tn-text-primary)]">
                        {scanResult.summary.scannedCount}
                      </span>
                    </div>
                    <div className="tn-panel rounded-lg p-2.5">
                      <span className="text-[10px] text-[var(--tn-text-muted)] block">Confirmed</span>
                      <span className="text-sm font-bold text-red-600 dark:text-red-400">
                        {scanResult.summary.confirmedCount}
                      </span>
                    </div>
                    <div className="tn-panel rounded-lg p-2.5">
                      <span className="text-[10px] text-[var(--tn-text-muted)] block">Potential</span>
                      <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                        {scanResult.summary.potentialCount}
                      </span>
                    </div>
                    <div className="tn-panel rounded-lg p-2.5">
                      <span className="text-[10px] text-[var(--tn-text-muted)] block">New Alerts</span>
                      <span className="text-sm font-bold text-[var(--tn-cyan)]">
                        {scanResult.summary.newNotifications}
                      </span>
                    </div>
                  </div>

                  {flaggedProducts.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-semibold text-[var(--tn-text-primary)]">
                        Flagged Assets Requiring Action ({flaggedProducts.length})
                      </p>
                      <ul className="space-y-1.5 max-h-44 overflow-y-auto">
                        {flaggedProducts.map((p) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between gap-2 p-2 rounded-lg tn-panel"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[var(--tn-text-primary)] truncate">
                                {p.name}
                              </p>
                              <p className="text-[10px] font-mono text-[var(--tn-text-muted)]">
                                {p.highestMatchStatus === 'confirmed_match'
                                  ? 'Confirmed Recall Match'
                                  : 'Potential Match — Verify Batch'}
                              </p>
                            </div>
                            <Link
                              to={`/vault/${p.id}`}
                              onClick={onClose}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-cyan-300 hover:underline shrink-0"
                            >
                              Inspect
                              <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(drawerNode, document.body) : drawerNode;
}
