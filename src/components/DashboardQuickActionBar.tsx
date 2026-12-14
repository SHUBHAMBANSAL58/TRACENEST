import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Plus,
  Radar,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  recheckAllUserProducts,
  saveProductRecord,
  type BulkRecallScanSummary,
} from '../lib/dataService';
import {
  PRODUCT_CATEGORIES,
  type MatchStatus,
  type Product,
  type ProductCategory,
  type UserSessionProfile,
} from '../types/tracenest';

type CommandBanner =
  | {
      kind: 'scan';
      scopeLabel: string;
      summary: BulkRecallScanSummary;
    }
  | {
      kind: 'register';
      product: Product;
    };

type BatchScanScope = 'all' | 'missing_batch' | ProductCategory;

interface FloatingWidgetPrefs {
  scope: BatchScanScope;
  compact: boolean;
}

const WIDGET_PREFS_KEY = 'tracenest_floating_batch_widget';

function loadWidgetPrefs(): FloatingWidgetPrefs {
  try {
    const raw = window.localStorage.getItem(WIDGET_PREFS_KEY);
    if (!raw) return { scope: 'all', compact: false };
    const parsed = JSON.parse(raw) as Partial<FloatingWidgetPrefs>;
    const validScope =
      parsed.scope === 'all' ||
      parsed.scope === 'missing_batch' ||
      (parsed.scope && PRODUCT_CATEGORIES.includes(parsed.scope as ProductCategory))
        ? parsed.scope
        : 'all';
    return { scope: validScope, compact: Boolean(parsed.compact) };
  } catch {
    return { scope: 'all', compact: false };
  }
}

function formatStatusLabel(status: MatchStatus): string {
  if (status === 'confirmed_match') return 'Confirmed Recall Match';
  if (status === 'potential_match') return 'Potential Match (Verify Label)';
  return 'No Matching Notice';
}

export function DashboardQuickActionBar({
  user,
  products,
  apiFetch,
  onChanged,
}: {
  user: UserSessionProfile | null;
  products: Product[];
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>;
  onChanged: () => void;
}) {
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [banner, setBanner] = useState<CommandBanner | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [widgetPrefs, setWidgetPrefs] = useState<FloatingWidgetPrefs>(loadWidgetPrefs);

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Electrical appliances');
  const [modelNumber, setModelNumber] = useState('');
  const [batchNumber, setBatchNumber] = useState('');

  const updateWidgetPrefs = (updater: (prev: FloatingWidgetPrefs) => FloatingWidgetPrefs) => {
    setWidgetPrefs((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(WIDGET_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const scopedProducts = useMemo(() => {
    if (widgetPrefs.scope === 'all') return products;
    if (widgetPrefs.scope === 'missing_batch') {
      return products.filter((p) => !p.batchNumber?.trim() && !p.lotNumber?.trim());
    }
    return products.filter((p) => p.category === widgetPrefs.scope);
  }, [products, widgetPrefs.scope]);

  const scopeLabel = useMemo(() => {
    if (widgetPrefs.scope === 'all') return 'All Vault Items';
    if (widgetPrefs.scope === 'missing_batch') return 'Missing Batch/Lot';
    return widgetPrefs.scope;
  }, [widgetPrefs.scope]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (configOpen) {
        setConfigOpen(false);
        return;
      }
      if (quickAddOpen) {
        setQuickAddOpen(false);
        return;
      }
      if (banner) {
        setBanner(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickAddOpen, configOpen, banner]);

  const registerMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Please sign in to register a product.');
      const trimmedName = name.trim();
      const trimmedBrand = brand.trim();
      if (!trimmedName || !trimmedBrand) {
        throw new Error('Product name and brand are required.');
      }
      return saveProductRecord(
        user,
        {
          name: trimmedName,
          brand: trimmedBrand,
          manufacturer: trimmedBrand,
          category,
          collectionName: 'Home',
          modelNumber: modelNumber.trim() || undefined,
          batchNumber: batchNumber.trim() || undefined,
          alertSubscription: true,
        },
        undefined,
        apiFetch,
      );
    },
    onSuccess: (created) => {
      setFormError(null);
      setName('');
      setBrand('');
      setModelNumber('');
      setBatchNumber('');
      setQuickAddOpen(false);
      setBanner({ kind: 'register', product: created });
      onChanged();
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to register product.');
    },
  });

  const scanMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Please sign in to run a batch recall scan.');
      if (scopedProducts.length === 0) {
        throw new Error(`No Vault items match the active scan scope (${scopeLabel}).`);
      }
      return recheckAllUserProducts(user, scopedProducts, apiFetch);
    },
    onSuccess: (summary) => {
      setQuickAddOpen(false);
      setConfigOpen(false);
      setBanner({ kind: 'scan', scopeLabel, summary });
      onChanged();
    },
  });

  const handleQuickRegisterSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    registerMutation.mutate();
  };

  if (!user) return null;

  return (
    <div
      role="region"
      aria-label="Customizable batch recall scan and quick action widget"
      className="relative z-30 flex items-center gap-1.5"
    >
      {/* Customizable Batch Scan Scope Configurator Popover */}
      {configOpen && (
        <div
          role="dialog"
          aria-label="Customize floating batch recall scan widget"
          className="absolute right-0 top-full mt-2 z-50 w-[min(360px,calc(100vw-2rem))] tn-popover rounded-2xl p-4 border border-[var(--tn-border-strong)] shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wide text-sky-600 dark:text-cyan-300">
                Widget Preferences
              </p>
              <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                Customize Batch Recall Scan
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setConfigOpen(false)}
              aria-label="Close widget preferences"
              className="p-1 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <label
              htmlFor="floating-batch-scope"
              className="block text-[11px] font-medium text-[var(--tn-text-secondary)] mb-1"
            >
              Instant Batch Scan Scope
            </label>
            <select
              id="floating-batch-scope"
              value={widgetPrefs.scope}
              onChange={(e) =>
                updateWidgetPrefs((prev) => ({
                  ...prev,
                  scope: e.target.value as BatchScanScope,
                }))
              }
              className="tn-input w-full px-2.5 py-1.5 text-xs rounded-lg"
            >
              <option value="all">All Vault Assets ({products.length})</option>
              <option value="missing_batch">
                Missing Batch / Lot ({products.filter((p) => !p.batchNumber?.trim() && !p.lotNumber?.trim()).length})
              </option>
              {PRODUCT_CATEGORIES.map((cat) => {
                const count = products.filter((p) => p.category === cat).length;
                return (
                  <option key={cat} value={cat}>
                    {cat} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <label className="flex items-center justify-between gap-2 text-xs text-[var(--tn-text-secondary)] cursor-pointer pt-1">
            <span>Compact Floating Bar Mode</span>
            <input
              type="checkbox"
              checked={widgetPrefs.compact}
              onChange={(e) =>
                updateWidgetPrefs((prev) => ({ ...prev, compact: e.target.checked }))
              }
              className="accent-cyan-500"
            />
          </label>

          <p className="text-[11px] text-[var(--tn-text-muted)] font-mono">
            Active target: {scopedProducts.length} asset(s) · Saved locally
          </p>
        </div>
      )}

      {/* Rapid Product Registration Popover */}
      {quickAddOpen && (
        <div
          role="dialog"
          aria-label="Rapid product registration"
          className="absolute right-0 top-full mt-2 z-50 w-[min(410px,calc(100vw-2rem))] tn-popover rounded-2xl p-4 sm:p-5 border border-[var(--tn-border-strong)] shadow-2xl space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wide text-sky-600 dark:text-cyan-300">
                Rapid Vault Entry
              </p>
              <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                Quick Product Registration
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/vault/new"
                className="text-[11px] font-medium text-sky-600 dark:text-cyan-300 hover:underline whitespace-nowrap"
              >
                Full Form →
              </Link>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                aria-label="Close rapid registration panel"
                className="p-1 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <form onSubmit={handleQuickRegisterSubmit} className="space-y-3">
            {formError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-700 dark:text-red-300"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="quick-reg-name"
                  className="block text-[11px] font-medium text-[var(--tn-text-secondary)] mb-1"
                >
                  Product Name *
                </label>
                <input
                  id="quick-reg-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Smart Kettle Pro"
                  required
                  maxLength={160}
                  className="tn-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-reg-brand"
                  className="block text-[11px] font-medium text-[var(--tn-text-secondary)] mb-1"
                >
                  Brand *
                </label>
                <input
                  id="quick-reg-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. AeroHome"
                  required
                  maxLength={120}
                  className="tn-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="quick-reg-category"
                  className="block text-[11px] font-medium text-[var(--tn-text-secondary)] mb-1"
                >
                  Category
                </label>
                <select
                  id="quick-reg-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProductCategory)}
                  className="tn-input w-full px-2.5 py-1.5 text-xs"
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="quick-reg-model"
                  className="block text-[11px] font-medium text-[var(--tn-text-secondary)] mb-1"
                >
                  Model Number
                </label>
                <input
                  id="quick-reg-model"
                  type="text"
                  value={modelNumber}
                  onChange={(e) => setModelNumber(e.target.value)}
                  placeholder="e.g. AK-900"
                  maxLength={100}
                  className="tn-input w-full px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="quick-reg-batch"
                className="block text-[11px] font-medium text-[var(--tn-text-secondary)] mb-1"
              >
                Batch / Lot Code (Optional)
              </label>
              <input
                id="quick-reg-batch"
                type="text"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder="e.g. B-2025-04"
                maxLength={100}
                className="tn-input w-full px-2.5 py-1.5 text-xs font-mono"
              />
            </div>

            <div className="pt-1 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--tn-text-muted)]">
                Auto-evaluates published safety notices
              </span>
              <button
                type="submit"
                disabled={registerMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {registerMutation.isPending ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    Registering...
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Register Now
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Result Feedback Banner */}
      {banner && (
        <div
          role="status"
          aria-live="polite"
          className="absolute right-0 top-full mt-2 z-50 w-[min(410px,calc(100vw-2rem))] tn-popover rounded-xl px-3.5 py-2.5 border border-[var(--tn-border-strong)] shadow-xl flex items-start justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2 min-w-0">
            {banner.kind === 'scan' ? (
              banner.summary.confirmedCount > 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
              )
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
            )}

            <div className="min-w-0 space-y-0.5">
              {banner.kind === 'scan' ? (
                <>
                  <p className="font-semibold text-[var(--tn-text-primary)]">
                    Batch Recall Scan Complete ({banner.summary.scannedCount} scanned · {banner.scopeLabel})
                  </p>
                  <p className="font-mono text-[11px] text-[var(--tn-text-secondary)] tabular-nums">
                    {banner.summary.confirmedCount} confirmed · {banner.summary.potentialCount} potential ·{' '}
                    {banner.summary.newNotifications} alert(s)
                  </p>
                  <Link
                    to={banner.summary.confirmedCount > 0 ? '/vault?status=confirmed_match' : '/notifications'}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-cyan-300 hover:underline pt-0.5"
                  >
                    {banner.summary.confirmedCount > 0 ? 'Inspect Matches' : 'View Notifications'}
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <>
                  <p className="font-semibold text-[var(--tn-text-primary)] truncate">
                    Registered {banner.product.name}
                  </p>
                  <p className="text-[11px] text-[var(--tn-text-secondary)]">
                    Safety check: {formatStatusLabel(banner.product.highestMatchStatus)}
                  </p>
                  <Link
                    to={`/vault/${banner.product.id}`}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-cyan-300 hover:underline pt-0.5"
                  >
                    Open Product Dossier
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss quick-action status"
            className="p-1 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] rounded-md shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Scan Error Feedback */}
      {scanMutation.isError && (
        <div
          role="alert"
          className="absolute right-0 top-full mt-2 z-50 w-[min(410px,calc(100vw-2rem))] tn-popover rounded-xl px-3.5 py-2.5 border border-red-500/40 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2"
        >
          <span>
            {scanMutation.error instanceof Error
              ? scanMutation.error.message
              : 'Unable to complete batch recall scan.'}
          </span>
          <button
            type="button"
            onClick={() => scanMutation.reset()}
            aria-label="Dismiss scan error"
            className="p-1 rounded-md shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Quick Command Bar */}
      <div className="tn-panel-elevated rounded-lg border border-[var(--tn-border)] p-0.5 flex items-center gap-1">
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setBanner(null);
            setConfigOpen(false);
            setQuickAddOpen((prev) => !prev);
          }}
          aria-expanded={quickAddOpen}
          className={`inline-flex items-center gap-1.5 ${
            widgetPrefs.compact ? 'px-2.5 py-1.5' : 'px-3 sm:px-3.5 py-2'
          } text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
            quickAddOpen
              ? 'bg-cyan-500 text-slate-950'
              : 'bg-blue-600 hover:bg-blue-500 text-white'
          }`}
        >
          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{widgetPrefs.compact ? 'Register' : 'Quick Register'}</span>
        </button>

        <button
          type="button"
          onClick={() => scanMutation.mutate()}
          disabled={scopedProducts.length === 0 || scanMutation.isPending}
          title={`Scan ${scopedProducts.length} Vault item(s) · Scope: ${scopeLabel}`}
          className={`inline-flex items-center gap-1.5 ${
            widgetPrefs.compact ? 'px-2.5 py-1.5' : 'px-3 sm:px-3.5 py-2'
          } text-xs font-semibold rounded-xl tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0`}
        >
          {scanMutation.isPending ? (
            <RefreshCw className="w-3.5 h-3.5 text-[var(--tn-cyan)] animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Radar className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
          )}
          <span>
            {scanMutation.isPending
              ? 'Scanning...'
              : widgetPrefs.compact
                ? `Scan (${scopedProducts.length})`
                : `Batch Scan (${scopedProducts.length})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setBanner(null);
            setQuickAddOpen(false);
            setConfigOpen((prev) => !prev);
          }}
          aria-expanded={configOpen}
          aria-label="Customize batch recall scan widget"
          title="Customize batch scan scope & layout"
          className={`p-2 rounded-xl transition-colors shrink-0 ${
            configOpen
              ? 'bg-sky-500/20 text-[var(--tn-cyan)]'
              : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
