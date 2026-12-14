import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Columns3,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  GitCompare,
  LayoutGrid,
  Package,
  Pin,
  Plus,
  QrCode,
  RotateCcw,
  ScanBarcode,
  Search,
  ShieldCheck,
  Table as TableIcon,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { BulkImportStudioModal } from '../components/BulkImportStudioModal';
import { ComplianceAuditDrawer } from '../components/ComplianceAuditDrawer';
import { ProductImageFrame } from '../components/ProductImageFrame';
import { QrStickerPrintModal } from '../components/QrStickerPrintModal';
import { VaultDuplicateClustersBanner } from '../components/VaultDuplicateClustersBanner';
import { VaultQuickInspectDrawer } from '../components/VaultQuickInspectDrawer';
import { EmptyCommandState, GeometricLoader } from '../components/StatePrimitives';
import { MatchStatusSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import {
  addLifecycleEventRecord,
  fetchLifecycleEvents,
  fetchMatchesForProduct,
  fetchNotifications,
  fetchProducts,
  fetchPublishedAndAuthorizedNotices,
  removeProductRecord,
} from '../lib/dataService';
import { useInvestigationTray } from '../lib/investigationTray';
import { evaluateWarrantyStatus } from '../lib/lifecycle';
import { computeProductIdentifierReadiness } from '../lib/recallRadarViz';
import { type VaultSortKey } from '../lib/omegaVisuals';
import { generateRecallAndInventoryAnalyticsPdf, generateWarrantyClaimDossierPdf } from '../lib/pdfGenerators';
import {
  buildRecallInventoryAnalyticsReport,
  triggerAnalyticsCsvDownload,
} from '../lib/analyticsExport';
import {
  computeVaultValuationSummary,
  extractDistinctBatchLots,
  filterVaultProducts,
  isHighValueAsset,
} from '../lib/vaultAnalytics';
import { detectVaultDuplicateClusters } from '../lib/v14Dominion';
import { evaluateMaintenanceSchedules } from '../lib/v10Analytics';
import { triggerVaultCsvDownload } from '../lib/vaultExport';
import { classifyWarrantyExpiryWindow } from '../lib/warrantyAlerts';
import { PRODUCT_CATEGORIES, PRODUCT_COLLECTIONS, type Product } from '../types/tracenest';

const ALLOWED_STATUSES = new Set(['all', 'confirmed_match', 'potential_match', 'no_match']);

function formatCurrencyDisplay(amount: number, currency = 'INR'): string {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

export function VaultPage() {
  const { user, apiFetch } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramStatus = searchParams.get('status') || 'all';
  const initialStatus = ALLOWED_STATUSES.has(paramStatus) ? paramStatus : 'all';

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [collectionFilter, setCollectionFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
  const [batchLotFilter, setBatchLotFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<VaultSortKey>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'maintenance'>('grid');
  const [tableDensity, setTableDensity] = useState<'comfortable' | 'compact'>('comfortable');
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    brandCategory: true,
    model: true,
    batchLot: true,
    warranty: true,
    safety: true,
  });
  const [quickInspectProduct, setQuickInspectProduct] = useState<Product | null>(null);
  const { pinItem, isPinned } = useInvestigationTray();
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<{ filename: string; rowCount: number } | null>(null);

  // Interactive Vault Modals & Drawers
  const [csvMenuOpen, setCsvMenuOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<'lookup' | 'batch'>('lookup');
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrSelectedIds, setQrSelectedIds] = useState<string[] | undefined>(undefined);
  const [auditDrawerOpen, setAuditDrawerOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [lastBulkIds, setLastBulkIds] = useState<string[]>([]);
  const [undoingBulk, setUndoingBulk] = useState(false);
  const [dossierFeedback, setDossierFeedback] = useState<string | null>(null);
  const [loggingServiceId, setLoggingServiceId] = useState<string | null>(null);

  useEffect(() => {
    const next = searchParams.get('status') || 'all';
    if (ALLOWED_STATUSES.has(next)) {
      setStatusFilter(next);
    }
    const scanParam = searchParams.get('scan');
    const scannerParam = searchParams.get('scanner');
    if (scanParam === 'batch' || scanParam === 'lookup') {
      setScannerMode(scanParam);
      setScannerOpen(true);
    } else if (scannerParam === '1') {
      setScannerMode('lookup');
      setScannerOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!csvMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCsvMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [csvMenuOpen]);

  const handleStatusChange = (value: string) => {
    setStatusFilter(value);
    const next = new URLSearchParams(searchParams);
    if (value === 'all') {
      next.delete('status');
    } else {
      next.set('status', value);
    }
    setSearchParams(next, { replace: true });
  };

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const lifecycleQuery = useQuery({
    queryKey: ['lifecycle-events', user?.uid],
    queryFn: () => fetchLifecycleEvents(user!, apiFetch),
    enabled: Boolean(user),
  });

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: Boolean(user),
  });

  const deleteMutation = useMutation({
    mutationFn: (productId: string) => removeProductRecord(user!, productId, apiFetch),
    onSuccess: () => {
      setConfirmDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ['products', user?.uid] });
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.uid] });
      queryClient.invalidateQueries({ queryKey: ['compliance-audit', user?.uid] });
    },
  });

  const products = productsQuery.data || [];
  const lifecycleEvents = lifecycleQuery.data || [];
  const notices = noticesQuery.data || [];
  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;

  const distinctBatchLots = useMemo(() => extractDistinctBatchLots(products), [products]);

  const valuationSummary = useMemo(
    () => computeVaultValuationSummary(products),
    [products],
  );

  const duplicateReport = useMemo(
    () => detectVaultDuplicateClusters(products),
    [products],
  );

  const filtered = useMemo(
    () =>
      filterVaultProducts(products, {
        searchQuery,
        categoryFilter,
        collectionFilter,
        statusFilter,
        batchLotFilter,
        sortKey,
      }),
    [products, searchQuery, categoryFilter, collectionFilter, statusFilter, batchLotFilter, sortKey],
  );

  const highValueAssets = useMemo(
    () =>
      filtered.filter(
        (p) => isHighValueAsset(p) || Boolean(p.maintenanceIntervalDays) || Boolean(p.nextMaintenanceDate),
      ),
    [filtered],
  );

  const maintenanceMap = useMemo(() => {
    const evals = evaluateMaintenanceSchedules(highValueAssets, lifecycleEvents);
    return new Map(evals.map((e) => [e.productId, e]));
  }, [highValueAssets, lifecycleEvents]);

  const comparedProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds],
  );

  const toggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) {
        const next = prev.filter((id) => id !== productId);
        if (next.length < 2) setCompareOpen(false);
        return next;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), productId];
      }
      return [...prev, productId];
    });
  };

  const handleExportCsvSubset = (rows: Product[], label: 'all' | 'filtered') => {
    setCsvMenuOpen(false);
    if (rows.length === 0) return;
    const suffix = label === 'filtered' ? 'filtered' : 'all';
    const result = triggerVaultCsvDownload(
      rows,
      `tracenest-vault-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    setExportNotice({ filename: result.filename, rowCount: result.rowCount });
  };

  const handleExportAnalyticsReport = (format: 'csv' | 'pdf') => {
    setCsvMenuOpen(false);
    const report = buildRecallInventoryAnalyticsReport({
      products: filtered.length > 0 ? filtered : products,
      notices,
      warrantyReminderDays: user?.warrantyReminderDays ?? 30,
    });
    if (format === 'csv') {
      const res = triggerAnalyticsCsvDownload(report);
      setExportNotice({ filename: res.filename, rowCount: res.rowCount });
    } else {
      const res = generateRecallAndInventoryAnalyticsPdf(report);
      setDossierFeedback(
        `Exported recall & inventory analytics PDF (${res.productCount} products, ${res.noticeCount} notices) to ${res.filename}.`,
      );
    }
  };

  const handleDownloadClaimDossier = async (product: Product) => {
    if (!user) return;
    const warrantyEval = evaluateWarrantyStatus(
      product.warrantyExpiryDate,
      user.warrantyReminderDays ?? 30,
    );
    const productMatches = await fetchMatchesForProduct(user, product.id, apiFetch).catch(() => []);
    const productEvents = lifecycleEvents.filter((ev) => ev.productId === product.id);
    const filename = generateWarrantyClaimDossierPdf({
      product,
      warrantyEval,
      matches: productMatches,
      notices,
      events: productEvents,
    });
    setDossierFeedback(`Downloaded warranty & recall claim dossier ${filename}.`);
  };

  const handleQuickLogMaintenance = async (product: Product) => {
    if (!user) return;
    setLoggingServiceId(product.id);
    try {
      await addLifecycleEventRecord(
        user,
        product.id,
        {
          stage: 'MAINTENANCE',
          title: 'Scheduled High-Value Inspection & Service',
          description: `Logged routine preventative service for ${product.name} (${product.modelNumber || product.brand}).`,
          eventDate: new Date().toISOString().slice(0, 10),
          providerName: product.warrantyProvider || product.brand,
        },
        apiFetch,
      );
      await queryClient.invalidateQueries({ queryKey: ['lifecycle-events', user.uid] });
      setDossierFeedback(`Recorded service check for ${product.name}.`);
    } finally {
      setLoggingServiceId(null);
    }
  };

  const renderWarrantyBadge = (product: Product) => {
    const win = classifyWarrantyExpiryWindow(product.warrantyExpiryDate, user?.warrantyReminderDays ?? 30);
    if (win.isExpired) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-red-600 dark:text-red-400">
          Expired
        </span>
      );
    }
    if (win.isExpiringSoon) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-amber-700 dark:text-amber-300">
          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          Expiring in {win.daysRemaining}d
        </span>
      );
    }
    return null;
  };

  return (
    <AppShell
      title="My Product Vault"
      breadcrumb="TRACENEST / My Vault"
      unreadCount={unreadCount}
      primaryAction={
        <Link
          to="/vault/new"
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Add Product</span>
          <span className="sm:hidden">Add</span>
        </Link>
      }
    >
      {/* Dedicated Inventory List Header Operations Bar */}
      <div className="tn-panel rounded-2xl px-4 py-3 mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Package className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--tn-text-primary)] truncate">
              Inventory Vault Operations
            </p>
            <p className="text-[11px] text-[var(--tn-text-muted)] truncate">
              Optical barcode scan, Avery QR sheets, audit trail, and filtered CSV export
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setScannerMode('lookup');
              setScannerOpen(true);
            }}
            aria-label="Open optical barcode and QR scanner"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-xl transition-colors whitespace-nowrap"
          >
            <ScanBarcode className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <span>Scan Barcode / QR</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setQrSelectedIds(compareIds.length > 0 ? compareIds : filtered.map((p) => p.id));
              setQrModalOpen(true);
            }}
            disabled={products.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <span>Avery QR PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setBulkImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-xl transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <span>Bulk Import</span>
          </button>

          {lastBulkIds.length > 0 && (
            <button
              type="button"
              disabled={undoingBulk}
              onClick={async () => {
                if (!user) return;
                setUndoingBulk(true);
                try {
                  for (const id of lastBulkIds) {
                    await removeProductRecord(user, id, apiFetch);
                  }
                  const removed = lastBulkIds.length;
                  setLastBulkIds([]);
                  await queryClient.invalidateQueries({ queryKey: ['products', user.uid] });
                  await queryClient.invalidateQueries({ queryKey: ['notifications', user.uid] });
                  setDossierFeedback(`Undid last bulk import (${removed} product(s) removed).`);
                } finally {
                  setUndoingBulk(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 rounded-xl transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{undoingBulk ? 'Undoing...' : `Undo Import (${lastBulkIds.length})`}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAuditDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-xl transition-colors whitespace-nowrap"
          >
            <ClipboardList className="w-3.5 h-3.5 text-[var(--tn-violet)] shrink-0" aria-hidden="true" />
            <span>Audit Log</span>
          </button>

          {/* Export Reports Dropdown (Inventory CSV + Analytics PDF/CSV) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setCsvMenuOpen((v) => !v)}
              disabled={(products.length === 0 && notices.length === 0) || productsQuery.isLoading}
              aria-haspopup="menu"
              aria-expanded={csvMenuOpen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
              <span>Export Reports</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
            </button>

            {csvMenuOpen && (
              <div
                role="menu"
                aria-label="Inventory and Analytics Export Options"
                className="absolute right-0 mt-1.5 w-68 tn-popover rounded-xl border border-cyan-500/35 shadow-2xl py-1.5 z-40 text-xs"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={filtered.length === 0}
                  onClick={() => handleExportCsvSubset(filtered, 'filtered')}
                  className="w-full text-left px-3.5 py-2 hover:bg-cyan-500/10 flex items-center justify-between gap-2 text-[var(--tn-text-primary)] disabled:opacity-40"
                >
                  <span>Filtered Inventory CSV</span>
                  <span className="font-mono text-[11px] text-[var(--tn-cyan)]">{filtered.length}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={products.length === 0}
                  onClick={() => handleExportCsvSubset(products, 'all')}
                  className="w-full text-left px-3.5 py-2 hover:bg-cyan-500/10 flex items-center justify-between gap-2 text-[var(--tn-text-secondary)] disabled:opacity-40"
                >
                  <span>Full Vault Inventory CSV</span>
                  <span className="font-mono text-[11px]">{products.length}</span>
                </button>
                <div className="my-1 border-t border-[var(--tn-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportAnalyticsReport('pdf')}
                  className="w-full text-left px-3.5 py-2 hover:bg-cyan-500/10 flex items-center justify-between gap-2 text-[var(--tn-text-primary)]"
                >
                  <span>Recall &amp; Inventory Analytics PDF</span>
                  <span className="font-mono text-[10px] text-[var(--tn-cyan)]">PDF</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportAnalyticsReport('csv')}
                  className="w-full text-left px-3.5 py-2 hover:bg-cyan-500/10 flex items-center justify-between gap-2 text-[var(--tn-text-primary)]"
                >
                  <span>Recall &amp; Inventory Analytics CSV</span>
                  <span className="font-mono text-[10px] text-[var(--tn-cyan)]">CSV</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Banners */}
      {exportNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Exported <strong className="font-mono tabular-nums">{exportNotice.rowCount}</strong> vault product(s) to{' '}
              <span className="font-mono">{exportNotice.filename}</span>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            aria-label="Dismiss CSV export confirmation"
            className="p-1 rounded-md hover:bg-emerald-500/15 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {dossierFeedback && (
        <div
          role="status"
          className="mb-4 p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/35 flex items-center justify-between gap-3 text-xs sm:text-sm text-cyan-800 dark:text-cyan-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{dossierFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setDossierFeedback(null)}
            aria-label="Dismiss status message"
            className="p-1 rounded-md hover:bg-cyan-500/15 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Vault Valuation & Insurance Coverage Summary Card */}
      <section
        aria-label="Inventory replacement value and insured coverage summary"
        className="tn-panel rounded-2xl p-5 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--tn-text-muted)]">Est. Total Replacement Value</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            {formatCurrencyDisplay(valuationSummary.totalReplacementValue, valuationSummary.primaryCurrency)}
          </p>
          <p className="text-[11px] font-mono text-[var(--tn-text-muted)]">
            {valuationSummary.valuedItemCount} valued asset(s)
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--tn-text-muted)]">Cumulative Insured Value</p>
          <p className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatCurrencyDisplay(valuationSummary.totalInsuredValue, valuationSummary.primaryCurrency)}
          </p>
          <p className="text-[11px] font-mono text-[var(--tn-text-muted)]">
            {valuationSummary.insuredCoveragePct}% coverage across {valuationSummary.insuredItemCount} policy item(s)
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--tn-text-muted)]">30-Day Warranty Expirations</p>
          <p
            className={`font-display text-2xl font-bold tabular-nums ${
              valuationSummary.expiringSoonCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-[var(--tn-text-primary)]'
            }`}
          >
            {valuationSummary.expiringSoonCount}
          </p>
          <p className="text-[11px] text-[var(--tn-text-muted)]">
            Eligible for 1-click PDF claim dossier
          </p>
        </div>

        <div className="flex flex-col justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--tn-text-primary)]">
            <ShieldCheck className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
            <span>Vault Operations &amp; Labels</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setQrSelectedIds(filtered.map((p) => p.id));
                setQrModalOpen(true);
              }}
              disabled={filtered.length === 0}
              className="px-2.5 py-1.5 text-[11px] font-medium tn-panel-elevated hover:border-cyan-400/50 rounded-lg text-[var(--tn-text-primary)] disabled:opacity-50"
            >
              Print Avery QR PDF ({filtered.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setScannerMode('batch');
                setScannerOpen(true);
              }}
              className="px-2.5 py-1.5 text-[11px] font-medium tn-panel-elevated hover:border-cyan-400/50 rounded-lg text-[var(--tn-cyan)]"
            >
              Batch Scan Intake
            </button>
          </div>
        </div>
      </section>

      {/* Product Atlas Duplicate & Collision Detection */}
      {!productsQuery.isLoading && (
        <VaultDuplicateClustersBanner
          report={duplicateReport}
          onCompareCluster={(ids) => {
            setCompareIds(ids);
            setCompareOpen(true);
          }}
        />
      )}

      {/* Search & Filters (Including Batch/Lot Filter) */}
      <div className="tn-panel p-4 mb-6 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-3 relative">
          <Search
            className="w-4 h-4 text-[var(--tn-text-muted)] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <label htmlFor="vault-search" className="sr-only">
            Search registered products
          </label>
          <input
            id="vault-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, brand, model, serial..."
            className="tn-input w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <div className="md:col-span-2">
          <label htmlFor="vault-category" className="sr-only">
            Filter by category
          </label>
          <select
            id="vault-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="tn-input w-full px-3 py-2 text-sm"
          >
            <option value="all">All Categories</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="vault-collection" className="sr-only">
            Filter by collection
          </label>
          <select
            id="vault-collection"
            value={collectionFilter}
            onChange={(e) => setCollectionFilter(e.target.value)}
            className="tn-input w-full px-3 py-2 text-sm"
          >
            <option value="all">All Collections</option>
            {PRODUCT_COLLECTIONS.map((col) => (
              <option key={col} value={col}>
                {col}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="vault-batch" className="sr-only">
            Filter by batch or lot number
          </label>
          <select
            id="vault-batch"
            value={batchLotFilter}
            onChange={(e) => setBatchLotFilter(e.target.value)}
            className="tn-input w-full pl-3 pr-8 py-2 text-sm font-mono"
          >
            <option value="all">All Batches</option>
            <option value="__missing__">Missing Batch / Lot</option>
            {distinctBatchLots.map((batch) => (
              <option key={batch} value={batch}>
                {batch}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="vault-status" className="sr-only">
            Filter by match status
          </label>
          <select
            id="vault-status"
            value={statusFilter}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="tn-input w-full px-3 py-2 text-sm"
          >
            <option value="all">All Safety Statuses</option>
            <option value="confirmed_match">Confirmed Identifier Match</option>
            <option value="potential_match">Potential Match</option>
            <option value="no_match">No Matching Notice Found</option>
          </select>
        </div>

        <div className="md:col-span-12 pt-3 border-t border-[var(--tn-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex flex-wrap items-center p-0.5 rounded-lg tn-panel-elevated" role="group" aria-label="Saved vault views">
              <button
                type="button"
                onClick={() => {
                  handleStatusChange('all');
                  setBatchLotFilter('all');
                  setSortKey('newest');
                }}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                  statusFilter === 'all' && sortKey !== 'warranty_asc' && batchLotFilter !== '__missing__'
                    ? 'bg-sky-600 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold'
                    : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                All Products
              </button>
              <button
                type="button"
                onClick={() => {
                  handleStatusChange('confirmed_match');
                  setBatchLotFilter('all');
                  setSortKey('severity');
                }}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                  statusFilter === 'confirmed_match'
                    ? 'bg-red-600 text-white font-semibold'
                    : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                Recall Alerts
              </button>
              <button
                type="button"
                onClick={() => {
                  handleStatusChange('all');
                  setBatchLotFilter('all');
                  setSortKey('warranty_asc');
                }}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                  statusFilter === 'all' && sortKey === 'warranty_asc'
                    ? 'bg-sky-600 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold'
                    : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                Expiring Warranties
              </button>
              <button
                type="button"
                onClick={() => {
                  handleStatusChange('all');
                  setBatchLotFilter('__missing__');
                  setSortKey('severity');
                }}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                  batchLotFilter === '__missing__'
                    ? 'bg-amber-600 text-white font-semibold'
                    : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                Missing Batch/Lot
              </button>
            </div>
            <span className="font-mono text-[var(--tn-text-muted)] tabular-nums">
              Showing {filtered.length} of {products.length} product(s)
            </span>
            {compareIds.length > 0 && (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCompareOpen((v) => !v)}
                  disabled={comparedProducts.length < 2}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg whitespace-nowrap"
                >
                  <GitCompare className="w-3.5 h-3.5" aria-hidden="true" />
                  Compare ({comparedProducts.length}/3)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCompareIds([]);
                    setCompareOpen(false);
                  }}
                  className="text-xs text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 relative">
            {viewMode === 'table' && (
              <>
                <div className="inline-flex items-center p-0.5 rounded-lg tn-panel-elevated" role="group" aria-label="Table row density">
                  {(['comfortable', 'compact'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setTableDensity(d)}
                      className={`px-2 py-1 text-[11px] font-mono rounded-md capitalize ${
                        tableDensity === d
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                      }`}
                    >
                      {d === 'comfortable' ? 'Roomy' : 'Dense'}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setColumnsOpen((v) => !v)}
                    aria-expanded={columnsOpen}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated rounded-lg text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]"
                  >
                    <Columns3 className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                    Columns
                  </button>
                  {columnsOpen && (
                    <div className="absolute right-0 top-full mt-1.5 w-48 tn-popover rounded-xl p-3 z-30 space-y-1.5 text-xs">
                      {(
                        [
                          ['brandCategory', 'Brand & Category'],
                          ['model', 'Model Number'],
                          ['batchLot', 'Batch / Lot'],
                          ['warranty', 'Warranty Expiry'],
                          ['safety', 'Safety Status'],
                        ] as Array<[keyof typeof visibleCols, string]>
                      ).map(([colKey, label]) => (
                        <label key={colKey} className="flex items-center justify-between gap-2 cursor-pointer py-0.5">
                          <span className="text-[var(--tn-text-secondary)]">{label}</span>
                          <input
                            type="checkbox"
                            checked={visibleCols[colKey]}
                            onChange={(e) =>
                              setVisibleCols((prev) => ({ ...prev, [colKey]: e.target.checked }))
                            }
                            className="accent-cyan-500"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="flex items-center gap-1.5">
              <label htmlFor="vault-sort" className="text-xs text-[var(--tn-text-muted)] whitespace-nowrap">
                Sort:
              </label>
              <select
                id="vault-sort"
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as VaultSortKey)}
                className="tn-input px-2.5 py-1.5 text-xs rounded-lg"
              >
                <option value="newest">Recently Updated</option>
                <option value="name_asc">Name (A–Z)</option>
                <option value="warranty_asc">Warranty Expiry</option>
                <option value="severity">Recall Severity</option>
              </select>
            </div>

            <div className="inline-flex items-center p-0.5 rounded-lg tn-panel-elevated" role="group" aria-label="Vault layout switcher">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" aria-hidden="true" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('maintenance')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  viewMode === 'maintenance'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                Maintenance ({highValueAssets.length})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Side-by-Side Comparison Drawer */}
      {compareOpen && comparedProducts.length >= 2 && (
        <section className="tn-panel rounded-xl p-5 mb-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              <h2 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                Product Identifier &amp; Coverage Comparison ({comparedProducts.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setCompareOpen(false)}
              aria-label="Close comparison panel"
              className="p-1 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-x-auto border border-[var(--tn-border)] rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--tn-surface-elevated)] border-b border-[var(--tn-border)]">
                <tr>
                  <th className="py-2.5 px-3 font-mono text-[var(--tn-text-muted)] w-36">Attribute</th>
                  {comparedProducts.map((p) => (
                    <th key={p.id} className="py-2.5 px-3 font-semibold text-[var(--tn-text-primary)]">
                      <Link to={`/vault/${p.id}`} className="hover:text-sky-600 dark:hover:text-cyan-300">
                        {p.name}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tn-border)]">
                <tr>
                  <td className="py-2 px-3 text-[var(--tn-text-muted)]">Brand</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-2 px-3 text-[var(--tn-text-primary)]">{p.brand}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-[var(--tn-text-muted)]">Model Number</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-2 px-3 font-mono text-[var(--tn-text-primary)]">{p.modelNumber || 'Not recorded'}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-[var(--tn-text-muted)]">Batch / Lot</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-2 px-3 font-mono text-[var(--tn-text-secondary)]">{p.batchNumber || p.lotNumber || 'Not recorded'}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-[var(--tn-text-muted)]">Replacement Value</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-2 px-3 font-mono text-[var(--tn-text-primary)]">
                      {p.estimatedReplacementValue || p.purchasePrice ? `${p.currency || 'INR'} ${p.estimatedReplacementValue || p.purchasePrice}` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-[var(--tn-text-muted)]">Warranty Expiry</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-2 px-3 font-mono text-[var(--tn-text-primary)]">{p.warrantyExpiryDate || 'Not recorded'}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-3 text-[var(--tn-text-muted)]">Safety Status</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-2 px-3">
                      <MatchStatusSignal status={p.highestMatchStatus} />
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {productsQuery.isLoading ? (
        <div className="tn-panel p-12 flex justify-center">
          <GeometricLoader
            label="Synchronizing Digital Product Vault"
            sublabel="Indexing identifiers, safety notices, and warranty records..."
          />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyCommandState
          icon={Package}
          title={products.length === 0 ? 'No products registered yet' : 'No products match your filters'}
          description={
            products.length === 0
              ? 'Add your appliances, electronics, or packaged goods with model and batch numbers to evaluate them against verified safety notices.'
              : 'Clear your search query or adjust category, collection, batch/lot, and status filters.'
          }
          action={
            products.length === 0 ? (
              <Link
                to="/vault/new"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Register First Product
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setCollectionFilter('all');
                  setBatchLotFilter('all');
                  handleStatusChange('all');
                }}
                className="px-4 py-2 text-sm font-medium text-[var(--tn-text-primary)] bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Reset Filters
              </button>
            )
          }
        />
      ) : viewMode === 'maintenance' ? (
        <section aria-label="High-value asset maintenance schedule and service log" className="space-y-4">
          <div className="tn-panel rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                High-Value Asset Maintenance Schedule &amp; Service Log
              </h2>
              <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">
                Tracks preventative inspection intervals and service histories for insured and high-value items (≥ 4,000 valuation or custom cadence).
              </p>
            </div>
            <span className="font-mono text-xs text-[var(--tn-cyan)]">
              {highValueAssets.length} High-Value Asset(s)
            </span>
          </div>

          {highValueAssets.length === 0 ? (
            <EmptyCommandState
              icon={Wrench}
              title="No high-value assets matched current filters"
              description="Register replacement values or custom maintenance intervals to manage scheduled servicing here."
            />
          ) : (
            <div className="tn-panel rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--tn-surface-elevated)] border-b border-[var(--tn-border)] text-[var(--tn-text-muted)] font-mono">
                  <tr>
                    <th className="py-3 px-4">Asset</th>
                    <th className="py-3 px-4">Replacement / Insured</th>
                    <th className="py-3 px-4">Cadence</th>
                    <th className="py-3 px-4">Last Service</th>
                    <th className="py-3 px-4">Next Due &amp; Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tn-border)]">
                  {highValueAssets.map((product) => {
                    const sched = maintenanceMap.get(product.id);
                    const interval = product.maintenanceIntervalDays || sched?.recommendedIntervalDays || 180;
                    const nextDate = product.nextMaintenanceDate || sched?.nextDueDate || 'Unscheduled';
                    const state = sched?.state || 'unscheduled';
                    return (
                      <tr key={product.id} className="hover:bg-[var(--tn-surface-elevated)] transition-colors">
                        <td className="py-3 px-4">
                          <Link to={`/vault/${product.id}`} className="font-semibold text-[var(--tn-text-primary)] hover:text-cyan-400">
                            {product.name}
                          </Link>
                          <p className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                            {product.brand} · {product.modelNumber || '—'}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[var(--tn-text-secondary)]">
                          <div>{product.currency || 'INR'} {product.estimatedReplacementValue || product.purchasePrice || '0'}</div>
                          <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                            Insured: {product.currency || 'INR'} {product.insuredValue || '0'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[var(--tn-text-secondary)]">
                          Every {interval}d
                        </td>
                        <td className="py-3 px-4 font-mono text-[var(--tn-text-muted)]">
                          {sched?.lastMaintenanceDate || 'None logged'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-[var(--tn-text-primary)]">{nextDate}</div>
                          <span
                            className={`inline-block mt-0.5 text-[10px] font-mono font-semibold uppercase ${
                              state === 'overdue'
                                ? 'text-red-500'
                                : state === 'due_soon'
                                  ? 'text-amber-500'
                                  : 'text-emerald-500'
                            }`}
                          >
                            {state.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            disabled={loggingServiceId === product.id}
                            onClick={() => handleQuickLogMaintenance(product)}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
                          >
                            {loggingServiceId === product.id ? 'Logging...' : 'Log Service'}
                          </button>
                          <Link
                            to={`/vault/${product.id}`}
                            className="text-sky-600 dark:text-cyan-300 font-medium hover:underline"
                          >
                            Dossier
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : viewMode === 'table' ? (
        <div className="tn-panel rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--tn-surface-elevated)] border-b border-[var(--tn-border)] text-[var(--tn-text-muted)] font-mono">
              <tr>
                <th className="py-3 px-3 w-10">Cmp</th>
                <th className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => setSortKey(sortKey === 'name_asc' ? 'newest' : 'name_asc')}
                    className="inline-flex items-center gap-1 hover:text-[var(--tn-text-primary)]"
                  >
                    Product
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                {visibleCols.brandCategory && <th className="py-3 px-3">Brand &amp; Category</th>}
                {visibleCols.model && <th className="py-3 px-3">Model</th>}
                {visibleCols.batchLot && <th className="py-3 px-3">Batch / Lot</th>}
                {visibleCols.warranty && (
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => setSortKey(sortKey === 'warranty_asc' ? 'newest' : 'warranty_asc')}
                      className="inline-flex items-center gap-1 hover:text-[var(--tn-text-primary)]"
                    >
                      Warranty
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                )}
                {visibleCols.safety && (
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => setSortKey(sortKey === 'severity' ? 'newest' : 'severity')}
                      className="inline-flex items-center gap-1 hover:text-[var(--tn-text-primary)]"
                    >
                      Safety Status
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                )}
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tn-border)]">
              {filtered.map((product) => {
                const isCompared = compareIds.includes(product.id);
                const win = classifyWarrantyExpiryWindow(product.warrantyExpiryDate, user?.warrantyReminderDays ?? 30);
                const claimEligible =
                  win.isExpiringSoon ||
                  win.isExpired ||
                  product.highestMatchStatus !== 'no_match';
                const rowPad = tableDensity === 'compact' ? 'py-2 px-3' : 'py-3 px-3';
                const pinned = isPinned(`product:${product.id}`);

                return (
                  <tr key={product.id} className="hover:bg-[var(--tn-surface-elevated)] transition-colors">
                    <td className={rowPad}>
                      <input
                        type="checkbox"
                        checked={isCompared}
                        onChange={() => toggleCompare(product.id)}
                        aria-label={`Select ${product.name} for comparison`}
                        className="accent-cyan-500"
                      />
                    </td>
                    <td className={`${rowPad} font-semibold text-[var(--tn-text-primary)]`}>
                      <Link to={`/vault/${product.id}`} className="hover:text-sky-600 dark:hover:text-cyan-300">
                        {product.name}
                      </Link>
                      {tableDensity === 'comfortable' && (
                        <span className="block text-[11px] font-mono font-normal text-[var(--tn-text-muted)] tabular-nums">
                          Identifiers {computeProductIdentifierReadiness(product).presentCount}/4
                        </span>
                      )}
                    </td>
                    {visibleCols.brandCategory && (
                      <td className={`${rowPad} text-[var(--tn-text-secondary)]`}>
                        {product.brand} · {product.category}
                      </td>
                    )}
                    {visibleCols.model && (
                      <td className={`${rowPad} font-mono text-[var(--tn-text-primary)]`}>
                        {product.modelNumber || '—'}
                      </td>
                    )}
                    {visibleCols.batchLot && (
                      <td className={`${rowPad} font-mono text-[var(--tn-text-muted)]`}>
                        {product.batchNumber || product.lotNumber || '—'}
                      </td>
                    )}
                    {visibleCols.warranty && (
                      <td className={`${rowPad} font-mono tabular-nums text-[var(--tn-text-secondary)]`}>
                        <div className="flex flex-col items-start gap-0.5">
                          <span>{product.warrantyExpiryDate || '—'}</span>
                          {renderWarrantyBadge(product)}
                        </div>
                      </td>
                    )}
                    {visibleCols.safety && (
                      <td className={rowPad}>
                        <MatchStatusSignal status={product.highestMatchStatus} />
                      </td>
                    )}
                    <td className={`${rowPad} text-right whitespace-nowrap space-x-2`}>
                      <button
                        type="button"
                        onClick={() => setQuickInspectProduct(product)}
                        aria-label={`Quick inspect ${product.name}`}
                        className="inline-flex items-center gap-1 text-[var(--tn-text-secondary)] hover:text-[var(--tn-cyan)] font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          pinItem({
                            id: `product:${product.id}`,
                            kind: 'product',
                            label: product.name,
                            sublabel: `${product.brand}${product.modelNumber ? ` · ${product.modelNumber}` : ''}`,
                            to: `/vault/${product.id}`,
                          })
                        }
                        aria-pressed={pinned}
                        aria-label={pinned ? `Unpin ${product.name}` : `Pin ${product.name} to Investigation Tray`}
                        title={pinned ? 'Pinned in Investigation Tray' : 'Pin to Investigation Tray'}
                        className={`p-1 rounded transition-colors align-middle ${
                          pinned
                            ? 'text-[var(--tn-cyan)]'
                            : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      {claimEligible && (
                        <button
                          type="button"
                          onClick={() => handleDownloadClaimDossier(product)}
                          className="text-amber-600 dark:text-amber-300 font-medium hover:underline"
                        >
                          Claim PDF
                        </button>
                      )}
                      <Link
                        to={`/vault/${product.id}`}
                        className="text-sky-600 dark:text-cyan-300 font-medium hover:underline"
                      >
                        Dossier
                      </Link>
                      <Link
                        to={`/vault/${product.id}/edit`}
                        className="text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]"
                      >
                        Edit
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((product) => {
            const isCompared = compareIds.includes(product.id);
            const win = classifyWarrantyExpiryWindow(product.warrantyExpiryDate, user?.warrantyReminderDays ?? 30);
            const claimEligible =
              win.isExpiringSoon ||
              win.isExpired ||
              product.highestMatchStatus !== 'no_match';

            return (
              <article
                key={product.id}
                className="tn-panel-interactive rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <ProductImageFrame
                    src={product.imageUrl}
                    alt={product.name}
                    category={product.category}
                    className="w-full h-44 mb-4"
                  />
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-xs text-[var(--tn-text-muted)] truncate">
                      {product.brand} · {product.category}
                      {product.collectionName ? ` · ${product.collectionName}` : ''}
                    </p>
                    <label className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--tn-text-muted)] cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isCompared}
                        onChange={() => toggleCompare(product.id)}
                        aria-label={`Compare ${product.name}`}
                        className="accent-cyan-500"
                      />
                      Cmp
                    </label>
                  </div>
                  <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-2">
                    <Link
                      to={`/vault/${product.id}`}
                      className="hover:text-blue-600 dark:hover:text-cyan-300 transition-colors"
                    >
                      {product.name}
                    </Link>
                  </h2>
                  <dl className="text-xs text-[var(--tn-text-secondary)] font-mono tabular-nums space-y-1 mb-4">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--tn-text-muted)] font-sans">Model</dt>
                      <dd className="truncate">{product.modelNumber || 'Not recorded'}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--tn-text-muted)] font-sans">Batch / Lot</dt>
                      <dd className="truncate">{product.batchNumber || product.lotNumber || 'Not recorded'}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--tn-text-muted)] font-sans">Replacement Value</dt>
                      <dd className="truncate">
                        {product.estimatedReplacementValue || product.purchasePrice
                          ? `${product.currency || 'INR'} ${product.estimatedReplacementValue || product.purchasePrice}`
                          : 'Not recorded'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[var(--tn-text-muted)] font-sans">Warranty</dt>
                      <dd className="truncate flex items-center gap-1.5">
                        <span>{product.warrantyExpiryDate || 'Not recorded'}</span>
                        {renderWarrantyBadge(product)}
                      </dd>
                    </div>
                    {(() => {
                      const readiness = computeProductIdentifierReadiness(product);
                      return (
                        <div className="flex justify-between gap-2">
                          <dt className="text-[var(--tn-text-muted)] font-sans">Identifier Coverage</dt>
                          <dd
                            className={`truncate ${
                              readiness.presentCount === 4
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-[var(--tn-text-secondary)]'
                            }`}
                            title={
                              readiness.missingFields.length > 0
                                ? `Missing: ${readiness.missingFields.join(', ')}`
                                : 'All matching identifiers recorded'
                            }
                          >
                            {readiness.presentCount}/{readiness.totalCount}
                            {readiness.missingFields.length > 0
                              ? ` (Missing ${readiness.missingFields[0]})`
                              : ' Complete'}
                          </dd>
                        </div>
                      );
                    })()}
                  </dl>
                </div>

                <div className="pt-3.5 border-t border-[var(--tn-border)] space-y-3">
                  <MatchStatusSignal status={product.highestMatchStatus} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setQuickInspectProduct(product)}
                        className="px-2.5 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/50 rounded-lg transition-colors"
                      >
                        Quick Inspect
                      </button>
                      <Link
                        to={`/vault/${product.id}`}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
                      >
                        Dossier
                      </Link>
                      {claimEligible && (
                        <button
                          type="button"
                          onClick={() => handleDownloadClaimDossier(product)}
                          title="Generate 1-Click PDF Warranty Claim & Recall Dossier"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 bg-amber-500/12 border border-amber-500/35 hover:bg-amber-500/20 rounded-lg transition-colors"
                        >
                          <FileText className="w-3 h-3" aria-hidden="true" />
                          Claim PDF
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-pressed={isPinned(`product:${product.id}`)}
                        aria-label={
                          isPinned(`product:${product.id}`)
                            ? `Unpin ${product.name}`
                            : `Pin ${product.name} to Investigation Tray`
                        }
                        onClick={() =>
                          pinItem({
                            id: `product:${product.id}`,
                            kind: 'product',
                            label: product.name,
                            sublabel: `${product.brand}${product.modelNumber ? ` · ${product.modelNumber}` : ''}`,
                            to: `/vault/${product.id}`,
                          })
                        }
                        className={`p-1.5 rounded-lg transition-colors ${
                          isPinned(`product:${product.id}`)
                            ? 'text-[var(--tn-cyan)] bg-sky-500/10'
                            : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-cyan)]'
                        }`}
                      >
                        <Pin className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Print QR sticker for ${product.name}`}
                        onClick={() => {
                          setQrSelectedIds([product.id]);
                          setQrModalOpen(true);
                        }}
                        className="p-1.5 text-[var(--tn-text-muted)] hover:text-[var(--tn-cyan)] rounded-lg"
                      >
                        <QrCode className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <Link
                        to={`/vault/${product.id}/edit`}
                        className="px-2 py-1.5 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]"
                      >
                        Edit
                      </Link>
                      {confirmDeleteId === product.id ? (
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(product.id)}
                          disabled={deleteMutation.isPending}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
                        >
                          Confirm Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${product.name}`}
                          onClick={() => setConfirmDeleteId(product.id)}
                          className="p-1.5 text-[var(--tn-text-muted)] hover:text-red-600 dark:hover:text-red-400 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Interactive Modals & Drawers */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        products={products}
        notices={notices}
        initialMode={scannerMode}
        onBatchCommitted={() => {
          queryClient.invalidateQueries({ queryKey: ['products', user?.uid] });
          queryClient.invalidateQueries({ queryKey: ['notifications', user?.uid] });
          queryClient.invalidateQueries({ queryKey: ['compliance-audit', user?.uid] });
        }}
      />

      <QrStickerPrintModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        products={products}
        initialSelectedIds={qrSelectedIds}
      />

      <ComplianceAuditDrawer
        open={auditDrawerOpen}
        onClose={() => setAuditDrawerOpen(false)}
      />

      <BulkImportStudioModal
        open={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
        existingProducts={products}
        onImported={({ createdCount, matchCount, ids }) => {
          setLastBulkIds(ids);
          setDossierFeedback(
            `Imported ${createdCount} product(s) via Bulk Import Studio (${matchCount} recall match(es)).`,
          );
        }}
        onUndone={(deletedCount) => {
          setLastBulkIds([]);
          setDossierFeedback(`Undid last bulk import (${deletedCount} product(s) removed).`);
        }}
      />

      <VaultQuickInspectDrawer
        product={quickInspectProduct}
        onClose={() => setQuickInspectProduct(null)}
        onDownloadClaimDossier={(prod) => handleDownloadClaimDossier(prod)}
        onPrintQr={(prod) => {
          setQrSelectedIds([prod.id]);
          setQrModalOpen(true);
        }}
      />
    </AppShell>
  );
}
