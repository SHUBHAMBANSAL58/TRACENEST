import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bot,
  CalendarClock,
  ChevronRight,
  ExternalLink,
  FileCheck2,
  Network,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pin,
  Plus,
  Radar,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { CategoryRecallRiskChart } from '../components/CategoryRecallRiskChart';
import {
  DashboardExecutiveReportsDeck,
  DashboardQualityWarrantyBand,
  DashboardQuickActionDeck,
} from '../components/DashboardCenterZones';
import { DashboardQuickActionBar } from '../components/DashboardQuickActionBar';
import {
  DashboardQuickActionDrawer,
  type QuickActionDrawerTab,
} from '../components/DashboardQuickActionDrawer';
import { DashboardRiskCharts } from '../components/DashboardRiskCharts';
import { DashboardLeftSidePanel, DashboardRightSidePanel } from '../components/DashboardSidePanels';
import { ProductGalaxyModal } from '../components/ProductGalaxyModal';
import { ProductRecallTrendsChart } from '../components/ProductRecallTrendsChart';
import { AnimatedCounter, GeometricLoader } from '../components/StatePrimitives';
import { MatchStatusSignal, NoticeVerificationSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  WORKSPACE_MODE_SPECS,
  buildUnifiedIntelligenceFeed,
  computeNexusOverviewMetrics,
} from '../lib/apexReality';
import { safeExternalHref } from '../lib/security';
import {
  fetchBomNodes,
  fetchCyberPassports,
  fetchEngineeringChanges,
  fetchEvidenceRecords,
  fetchHorizonWorkflows,
  fetchLifecycleEvents,
  fetchNotifications,
  fetchProducts,
  fetchPublishedAndAuthorizedNotices,
} from '../lib/dataService';
import { useInvestigationTray } from '../lib/investigationTray';
import { buildProductKnowledgeGraph } from '../lib/lifecycle';
import {
  HERO_CHAMBER_VARIANTS,
  KPI_CARD_VARIANTS,
  STAGGER_GRID_VARIANTS,
  TIMELINE_ITEM_VARIANTS,
} from '../lib/motionPresets';
import {
  DEFAULT_DASHBOARD_PREFS,
  computePortfolioCompleteness,
  computeWarrantyWindowStats,
  resolveDashboardSectionOrder,
  sanitizeDashboardPrefs,
  type DashboardLayoutPrefs,
  type DashboardZoneKey,
} from '../lib/omegaVisuals';
import { buildGroundedDashboardIntelligenceSnapshot } from '../lib/reportStudio';
import { auditPortfolioDataQuality } from '../lib/v10Analytics';

const HeroIntelligenceCore3D = lazy(() =>
  import('../components/HeroIntelligenceCore3D').then((m) => ({
    default: m.HeroIntelligenceCore3D,
  })),
);

function InstrumentRingGauge({
  pct,
  strokeColor,
  trackClass = 'stroke-slate-200 dark:stroke-slate-800',
}: {
  pct: number;
  strokeColor: string;
  trackClass?: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 15;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <svg viewBox="0 0 38 38" className="w-10 h-10 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="19" cy="19" r={r} fill="none" strokeWidth="3.5" className={trackClass} />
      <circle
        cx="19"
        cy="19"
        r={r}
        fill="none"
        strokeWidth="3.5"
        stroke={strokeColor}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

const DASHBOARD_PREFS_KEY = 'tracenest_dashboard_prefs';

export function DashboardPage() {
  const { user, apiFetch } = useAuth();
  const {
    density: globalDensity,
    setDensity: setGlobalDensity,
    workspaceMode,
    setWorkspaceMode,
    playSound,
  } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { items: trayItems, pinItem, isPinned } = useInvestigationTray();
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [galaxyModalOpen, setGalaxyModalOpen] = useState(false);
  const [quickDrawerOpen, setQuickDrawerOpen] = useState(false);
  const [quickDrawerTab, setQuickDrawerTab] = useState<QuickActionDrawerTab>('import');
  const [prefs, setPrefs] = useState<DashboardLayoutPrefs>(() => {
    try {
      const saved = window.localStorage.getItem(DASHBOARD_PREFS_KEY);
      return saved ? sanitizeDashboardPrefs(JSON.parse(saved)) : { ...DEFAULT_DASHBOARD_PREFS };
    } catch {
      return { ...DEFAULT_DASHBOARD_PREFS };
    }
  });

  useEffect(() => {
    if (searchParams.get('galaxy') === '1') {
      setGalaxyModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('galaxy');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const updatePrefs = (updater: (prev: DashboardLayoutPrefs) => DashboardLayoutPrefs) => {
    setPrefs((prev) => {
      const next = sanitizeDashboardPrefs(updater(prev));
      try {
        window.localStorage.setItem(DASHBOARD_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const effectiveDensity: DashboardLayoutPrefs['density'] =
    globalDensity === 'compact' || prefs.density === 'compact' ? 'compact' : 'standard';

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const lifecycleEventsQuery = useQuery({
    queryKey: ['lifecycle-events', user?.uid],
    queryFn: () => fetchLifecycleEvents(user!, apiFetch),
    enabled: Boolean(user),
  });

  const evidenceQuery = useQuery({
    queryKey: ['evidence-records', user?.uid],
    queryFn: () => fetchEvidenceRecords(user!, apiFetch),
    enabled: Boolean(user),
  });

  const cyberPassportsQuery = useQuery({
    queryKey: ['cyber-passports', user?.uid, 'mine'],
    queryFn: () => fetchCyberPassports(user!, apiFetch, 'mine'),
    enabled: Boolean(user),
  });

  const bomNodesQuery = useQuery({
    queryKey: ['bom-nodes', user?.uid],
    queryFn: () => fetchBomNodes(user!, apiFetch),
    enabled: Boolean(user),
  });

  const ecosQuery = useQuery({
    queryKey: ['engineering-ecos', user?.uid],
    queryFn: () => fetchEngineeringChanges(user!, apiFetch),
    enabled: Boolean(user),
  });

  const workflowsQuery = useQuery({
    queryKey: ['horizon-workflows', user?.uid],
    queryFn: () => fetchHorizonWorkflows(apiFetch).catch(() => ({ workflows: [], traces: [] })),
    enabled: Boolean(user),
  });

  const products = productsQuery.data || [];
  const notices = (noticesQuery.data || []).filter((n) => n.status === 'published');
  const notifications = notificationsQuery.data || [];
  const lifecycleEvents = lifecycleEventsQuery.data || [];
  const evidenceRecords = evidenceQuery.data?.records || [];
  const cyberPassports = cyberPassportsQuery.data || [];
  const bomNodes = bomNodesQuery.data || [];
  const ecos = ecosQuery.data || [];
  const workflows = workflowsQuery.data?.workflows || [];

  const supplierRiskCount = useMemo(
    () =>
      bomNodes.filter(
        (b) => b.lifecycleState === 'single_source_risk' || b.lifecycleState === 'eol' || b.lifecycleState === 'nrnd',
      ).length,
    [bomNodes],
  );
  const openEcoCount = useMemo(
    () => ecos.filter((e) => e.status === 'draft' || e.status === 'impact_analyzed').length,
    [ecos],
  );
  const activeWorkflowCount = useMemo(
    () => workflows.filter((w) => w.status === 'active').length,
    [workflows],
  );
  const pendingApprovalCount = useMemo(
    () =>
      workflows.filter((w) => w.status === 'pending_approval' || w.status === 'draft').length +
      cyberPassports.filter((c) => c.reviewStatus === 'pending_review').length,
    [workflows, cyberPassports],
  );

  const confirmedCount = products.filter((p) => p.highestMatchStatus === 'confirmed_match').length;
  const potentialCount = products.filter((p) => p.highestMatchStatus === 'potential_match').length;
  const unreadNotifs = notifications.filter((n) => !n.isRead);

  const reminderDays = user?.warrantyReminderDays ?? 30;
  const now = Date.now();
  const reminderMs = reminderDays * 24 * 60 * 60 * 1000;
  const expiringWarranties = products.filter((p) => {
    if (!p.warrantyExpiryDate) return false;
    const exp = Date.parse(p.warrantyExpiryDate);
    if (Number.isNaN(exp)) return false;
    return exp >= now - 7 * 24 * 60 * 60 * 1000 && exp <= now + reminderMs;
  });

  const completeness = useMemo(() => computePortfolioCompleteness(products), [products]);
  const warrantyStats = useMemo(
    () => computeWarrantyWindowStats(products, reminderDays, now),
    [products, reminderDays, now],
  );
  const portfolioQuality = useMemo(
    () =>
      auditPortfolioDataQuality({
        products,
        lifecycleEvents,
        cyberPassports,
      }),
    [products, lifecycleEvents, cyberPassports],
  );
  const nexusMetrics = useMemo(
    () =>
      computeNexusOverviewMetrics({
        products,
        notices,
        evidenceRecords,
        notifications,
        lifecycleEvents,
        reminderDays,
        nowMs: now,
      }),
    [products, notices, evidenceRecords, notifications, lifecycleEvents, reminderDays, now],
  );
  const unifiedFeed = useMemo(
    () =>
      buildUnifiedIntelligenceFeed({
        products,
        notices,
        notifications,
        lifecycleEvents,
        evidenceRecords,
        reminderDays,
        nowMs: now,
        limit: 8,
      }),
    [products, notices, notifications, lifecycleEvents, evidenceRecords, reminderDays, now],
  );
  const galaxyGraph = useMemo(
    () =>
      buildProductKnowledgeGraph(products, notices, {
        bomNodes,
        lifecycleEvents,
        evidenceRecords,
        cyberPassports,
      }),
    [products, notices, bomNodes, lifecycleEvents, evidenceRecords, cyberPassports],
  );
  const galaxyRiskEdgeCount = useMemo(
    () =>
      galaxyGraph.edges.filter(
        (e) =>
          e.relation === 'CONFIRMED_MATCH' ||
          e.relation === 'POTENTIAL_MATCH' ||
          e.relation === 'SINGLE_SOURCE',
      ).length,
    [galaxyGraph.edges],
  );
  const isLoading = productsQuery.isLoading || noticesQuery.isLoading;

  const confirmedRatioPct =
    products.length > 0 ? Math.round((confirmedCount / products.length) * 100) : 0;
  const potentialRatioPct =
    products.length > 0 ? Math.round((potentialCount / products.length) * 100) : 0;

  const groundedAiSnapshot = useMemo(
    () =>
      buildGroundedDashboardIntelligenceSnapshot({
        products,
        notices,
        evidenceRecords,
        lifecycleEvents,
        notifications,
        cyberPassports,
        reminderDays,
        nowMs: now,
      }),
    [products, notices, evidenceRecords, lifecycleEvents, notifications, cyberPassports, reminderDays, now],
  );

  const formattedDate = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(now),
    [now],
  );

  const isExecutiveMode = workspaceMode === 'executive';
  const isSpatialMode = workspaceMode === 'spatial';
  const isAnalyticsMode = workspaceMode === 'analytics';
  const effectiveLeftCollapsed = isExecutiveMode || isSpatialMode ? true : prefs.leftPanelCollapsed;
  const effectiveRightCollapsed = isExecutiveMode || isSpatialMode ? true : prefs.rightPanelCollapsed;
  const anyPanelCollapsed = effectiveLeftCollapsed || effectiveRightCollapsed;
  const bothPanelsCollapsed = effectiveLeftCollapsed && effectiveRightCollapsed;
  const desktopGridTrackClass =
    effectiveLeftCollapsed && effectiveRightCollapsed
      ? 'xl:grid-cols-[52px_minmax(0,1fr)_52px]'
      : effectiveLeftCollapsed
        ? 'xl:grid-cols-[52px_minmax(0,1fr)_248px]'
        : effectiveRightCollapsed
          ? 'xl:grid-cols-[236px_minmax(0,1fr)_52px]'
          : 'xl:grid-cols-[236px_minmax(0,1fr)_248px]';
  const spaceYClass = effectiveDensity === 'compact' ? 'space-y-4' : 'space-y-6';

  const orderedZones = useMemo(
    () => resolveDashboardSectionOrder(workspaceMode, prefs.sectionOrder),
    [workspaceMode, prefs.sectionOrder],
  );

  const moveSection = (key: DashboardZoneKey, delta: -1 | 1) => {
    updatePrefs((p) => {
      const next = [...p.sectionOrder];
      const idx = next.indexOf(key);
      if (idx === -1) return p;
      const target = idx + delta;
      if (target < 0 || target >= next.length) return p;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...p, sectionOrder: next };
    });
  };

  return (
    <AppShell
      title={`Welcome back, ${user?.displayName.split(' ')[0] || 'Owner'}`}
      breadcrumb="TRACENEST / Nexus Command Centre"
      unreadCount={unreadNotifs.length}
      primaryAction={
        <Link
          to="/vault/new"
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Add Product</span>
          <span className="sm:hidden">Add</span>
        </Link>
      }
    >
      {productsQuery.isError && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/35 text-sm text-red-700 dark:text-red-300"
        >
          Unable to load your registered products. Please try refreshing the page.
        </div>
      )}

      {/* Dashboard Layout, Workspace Mode Switcher, Side Panel Toggles & Density Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 relative">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-xs font-mono text-[var(--tn-text-muted)] tabular-nums">
            NEXUS COMMAND CENTRE · {formattedDate} · {workspaceMode.toUpperCase()} MODE
          </p>
          <div
            role="group"
            aria-label="Dashboard workspace modes"
            className="flex flex-wrap max-w-full items-center gap-0.5 p-0.5 rounded-lg tn-panel-elevated border border-[var(--tn-border)]"
          >
            {WORKSPACE_MODE_SPECS.map((wsMode) => {
              const active = workspaceMode === wsMode.id;
              return (
                <button
                  key={wsMode.id}
                  type="button"
                  onClick={() => {
                    setWorkspaceMode(wsMode.id);
                    playSound('click');
                  }}
                  aria-pressed={active}
                  title={wsMode.description}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                  }`}
                >
                  {wsMode.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 relative">
          <button
            type="button"
            onClick={() => {
              setQuickDrawerTab('import');
              setQuickDrawerOpen(true);
            }}
            aria-expanded={quickDrawerOpen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Quick Actions
          </button>

          <DashboardQuickActionBar
            user={user}
            products={products}
            apiFetch={apiFetch}
            onChanged={() => {
              queryClient.invalidateQueries({ queryKey: ['products', user?.uid] });
              queryClient.invalidateQueries({ queryKey: ['notifications', user?.uid] });
              queryClient.invalidateQueries({ queryKey: ['lifecycle-events', user?.uid] });
            }}
          />
          <button
            type="button"
            onClick={() => updatePrefs((p) => ({ ...p, leftPanelCollapsed: !p.leftPanelCollapsed }))}
            aria-expanded={!effectiveLeftCollapsed}
            aria-controls="dashboard-left-panel"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {effectiveLeftCollapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            )}
            Safety Rail
          </button>

          <button
            type="button"
            onClick={() => updatePrefs((p) => ({ ...p, rightPanelCollapsed: !p.rightPanelCollapsed }))}
            aria-expanded={!effectiveRightCollapsed}
            aria-controls="dashboard-right-panel"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {effectiveRightCollapsed ? (
              <PanelRightOpen className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            ) : (
              <PanelRightClose className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            )}
            Portfolio Rail
          </button>

          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            aria-expanded={customizeOpen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            Customize View
          </button>

          {customizeOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 max-h-[78vh] overflow-y-auto tn-popover rounded-xl p-4 z-30 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase text-[var(--tn-text-muted)]">
                  Visible Modules
                </span>
                <button
                  type="button"
                  onClick={() => {
                    updatePrefs(() => ({ ...DEFAULT_DASHBOARD_PREFS, sectionOrder: [...DEFAULT_DASHBOARD_PREFS.sectionOrder] }));
                    setGlobalDensity('comfortable');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-cyan-300 hover:underline"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reset
                </button>
              </div>
              <div className="space-y-1.5">
                {(
                  [
                    ['showHeroReactor', '3D Showcase & Galaxy'],
                    ['showQuickActionDeck', 'Quick Action Deck'],
                    ['showGroundedAi', 'Grounded AI Brief'],
                    ['showExecutiveReports', 'Executive Reports Deck'],
                    ['showSafetyAlerts', 'Active Safety Rail'],
                    ['showProductActivity', 'Product Activity Stream'],
                    ['showNoticeFeed', 'Notice Chronology Feed'],
                    ['showCategorySplit', 'Category & Coverage Split'],
                    ['showCompleteness', 'Data Completeness'],
                    ['showWarrantyReminders', 'Warranty Reminders'],
                  ] as Array<
                    [
                      keyof Omit<
                        DashboardLayoutPrefs,
                        'density' | 'leftPanelCollapsed' | 'rightPanelCollapsed' | 'sectionOrder'
                      >,
                      string,
                    ]
                  >
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                    <span className="text-[var(--tn-text-secondary)]">{label}</span>
                    <input
                      type="checkbox"
                      checked={prefs[key]}
                      onChange={(e) => updatePrefs((p) => ({ ...p, [key]: e.target.checked }))}
                      className="accent-cyan-500"
                    />
                  </label>
                ))}
              </div>
              <div className="pt-2 border-t border-[var(--tn-border)] space-y-1.5">
                <span className="font-mono text-[11px] uppercase text-[var(--tn-text-muted)] block">
                  Command Canvas Order
                </span>
                <div className="space-y-1">
                  {prefs.sectionOrder.map((zoneKey, idx) => {
                    const labels: Record<DashboardZoneKey, string> = {
                      quick_actions: 'Quick Action Deck',
                      grounded_ai: 'Grounded AI Brief',
                      executive_reports: 'Executive Reports',
                      analytics: 'Recall Analytics Charts',
                      quality_warranty: 'Completeness & Warranty',
                      activity_feeds: 'Intelligence & Activity Feeds',
                    };
                    return (
                      <div
                        key={zoneKey}
                        className="flex items-center justify-between gap-2 px-2 py-1 rounded-md tn-panel-elevated"
                      >
                        <span className="text-[11px] text-[var(--tn-text-primary)] truncate">
                          {idx + 1}. {labels[zoneKey]}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSection(zoneKey, -1)}
                            aria-label={`Move ${labels[zoneKey]} up`}
                            className="p-1 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === prefs.sectionOrder.length - 1}
                            onClick={() => moveSection(zoneKey, 1)}
                            aria-label={`Move ${labels[zoneKey]} down`}
                            className="p-1 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="pt-2 border-t border-[var(--tn-border)] flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[var(--tn-text-muted)]">DENSITY</span>
                <div className="inline-flex p-0.5 rounded-lg tn-panel-elevated">
                  {(['standard', 'compact'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        updatePrefs((p) => ({ ...p, density: mode }));
                        setGlobalDensity(mode === 'compact' ? 'compact' : 'comfortable');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-mono rounded-md capitalize ${
                        effectiveDensity === mode
                          ? 'bg-blue-600 text-white'
                          : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Responsive Workspace Grid with Collapsible Left & Right Side Panels */}
      <div
        data-testid="dashboard-responsive-grid"
        className={`pb-20 grid grid-cols-1 lg:grid-cols-2 ${desktopGridTrackClass} ${
          effectiveDensity === 'compact' ? 'gap-4' : 'gap-5'
        } items-start`}
      >
        <DashboardLeftSidePanel
          collapsed={effectiveLeftCollapsed}
          onToggleCollapse={() =>
            updatePrefs((p) => ({ ...p, leftPanelCollapsed: !p.leftPanelCollapsed }))
          }
          density={effectiveDensity}
          showSafetyAlerts={prefs.showSafetyAlerts}
          notifications={notifications}
          notificationsLoading={notificationsQuery.isLoading}
          confirmedCount={confirmedCount}
          potentialCount={potentialCount}
          portfolioQuality={portfolioQuality}
          supplierRiskCount={supplierRiskCount}
          openEcoCount={openEcoCount}
          pendingApprovalCount={pendingApprovalCount}
        />

        {/* Center Responsive Intelligence Canvas */}
        <div
          data-testid="dashboard-center-canvas"
          className={`order-1 lg:col-span-2 xl:order-2 xl:col-span-1 min-w-0 ${spaceYClass}`}
        >
          {/* Section 1: Executive Welcome Header & Hero Chamber */}
          <motion.section
            variants={HERO_CHAMBER_VARIANTS}
            initial="hidden"
            animate="visible"
            className={`tn-hero-chamber rounded-2xl ${
              effectiveDensity === 'compact' ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
            } relative overflow-hidden`}
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none opacity-75"
              style={{
                background:
                  'radial-gradient(62% 85% at 12% 18%, rgba(52, 120, 255, 0.14), transparent 65%), radial-gradient(48% 72% at 88% 35%, rgba(67, 217, 255, 0.12), transparent 70%)',
              }}
            />
            <div
              className={`relative z-10 grid grid-cols-1 ${
                anyPanelCollapsed ? 'xl:grid-cols-12' : '2xl:grid-cols-12'
              } gap-5 items-stretch`}
            >
              <div
                className={`${
                  prefs.showHeroReactor
                    ? anyPanelCollapsed
                      ? 'xl:col-span-7'
                      : '2xl:col-span-7'
                    : anyPanelCollapsed
                      ? 'xl:col-span-12'
                      : '2xl:col-span-12'
                } flex flex-col justify-between gap-4`}
              >
                <div>
                  <p className="text-xs font-mono text-sky-600 dark:text-cyan-300 mb-2">
                    TRACENEST · PRODUCT INTELLIGENCE OPERATING SYSTEM
                  </p>
                  <h2
                    className="font-display font-bold tracking-tight text-[var(--tn-text-primary)] leading-[1.12]"
                    style={{ fontSize: 'clamp(1.4rem, 2.2vw, 2rem)', textWrap: 'balance' }}
                  >
                    EVERY PRODUCT HAS A STORY. WE CONNECT THE INTELLIGENCE.
                  </h2>
                  <p className="text-sm text-[var(--tn-text-secondary)] mt-2.5 max-w-2xl leading-relaxed">
                    Understand every item you own or engineer—from origin and components to verified evidence, maintenance schedules, safety monitoring, and Digital Product Passports.
                  </p>
                </div>

                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[var(--tn-text-muted)] tabular-nums">
                    <span>{products.length} Vault item(s)</span>
                    <span aria-hidden="true">·</span>
                    <span>{notices.length} verified notice(s)</span>
                    <span aria-hidden="true">·</span>
                    <span>{completeness.overallScorePct}% identifier completeness</span>
                    <span aria-hidden="true">·</span>
                    <span>{warrantyStats.activeCount + warrantyStats.expiringSoonCount} covered warranties</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to="/vault/new"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm shadow-blue-600/20"
                    >
                      <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Register Product
                    </Link>
                    <Link
                      to="/intelligence"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Bot className="w-4 h-4 text-sky-600 dark:text-cyan-300 shrink-0" aria-hidden="true" />
                      AI Command
                    </Link>
                    <Link
                      to="/insights"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Network className="w-4 h-4 text-violet-600 dark:text-violet-300 shrink-0" aria-hidden="true" />
                      3D Knowledge Galaxy
                    </Link>
                  </div>

                  <div
                    aria-label="Project Infinity spatial workspaces"
                    className="pt-3 border-t border-[var(--tn-border)] flex flex-wrap items-center gap-1.5"
                  >
                    {[
                      { code: 'A', label: 'Command', to: '/dashboard', active: true },
                      { code: 'B', label: 'Spatial Graph', to: '/insights', active: false },
                      { code: 'C', label: '3D Inspection', to: products[0] ? `/vault/${products[0].id}` : '/vault', active: false },
                      { code: 'D', label: 'Lifecycle', to: '/omniverse', active: false },
                      { code: 'E', label: 'Supply Chain', to: '/supply-chain', active: false },
                      { code: 'F', label: 'AI Lab', to: '/intelligence', active: false },
                      { code: 'G', label: 'Simulation', to: '/horizon', active: false },
                      { code: 'H', label: 'Engineering', to: '/engineering', active: false },
                    ].map((ws) => (
                      <Link
                        key={ws.code}
                        to={ws.to}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                          ws.active
                            ? 'bg-sky-500/15 border-cyan-400/45 text-[var(--tn-text-primary)] font-semibold'
                            : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:border-[var(--tn-border-strong)]'
                        }`}
                      >
                        <span className="text-[var(--tn-cyan)]">{ws.code}</span>
                        <span>{ws.label}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              {prefs.showHeroReactor && (
                <div className={`${anyPanelCollapsed ? 'xl:col-span-5' : '2xl:col-span-5'} flex flex-col gap-3`}>
                  <Suspense
                    fallback={
                      <div className="h-[220px] rounded-xl border border-[var(--tn-border)] bg-[#060C1B] flex items-center justify-center">
                        <GeometricLoader variant="scene" label="Initializing Infinity Reactor..." />
                      </div>
                    }
                  >
                    <HeroIntelligenceCore3D
                      products={products}
                      isSyncing={productsQuery.isFetching || noticesQuery.isFetching}
                      overdueMaintenanceCount={portfolioQuality.overdueMaintenanceCount}
                    />
                  </Suspense>

                  {/* Section 3B: Compact 3D Product Galaxy Preview & Launcher */}
                  <div className="tn-panel-elevated rounded-xl p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase text-[var(--tn-cyan)]">
                        3D Product Galaxy Showcase
                      </p>
                      <p className="text-xs font-semibold text-[var(--tn-text-primary)] truncate mt-0.5">
                        {galaxyGraph.nodes.length} entities · {galaxyGraph.edges.length} links · {galaxyRiskEdgeCount} risk edges
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGalaxyModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Network className="w-3.5 h-3.5" aria-hidden="true" />
                      Launch 3D Galaxy
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.section>

          {/* Section 2: 8 Real-Data Overview KPI Cards */}
          <motion.section
            aria-label="Safety, intelligence, and inventory metrics"
            variants={STAGGER_GRID_VARIANTS}
            initial="hidden"
            animate="visible"
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              bothPanelsCollapsed ? 'xl:grid-cols-4' : '2xl:grid-cols-4'
            } ${effectiveDensity === 'compact' ? 'gap-3' : 'gap-4'}`}
          >
            <motion.div variants={KPI_CARD_VARIANTS}>
              <Link
                to="/vault"
                className="tn-panel-interactive rounded-xl p-4 flex items-center justify-between gap-3 h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <Package className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-300 shrink-0" aria-hidden="true" />
                    <p className="text-xs font-medium text-[var(--tn-text-muted)] truncate">Registered Products</p>
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
                    {isLoading ? '—' : <AnimatedCounter value={nexusMetrics.registeredProducts} />}
                  </p>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 font-mono tabular-nums">
                    {completeness.overallScorePct}% ID coverage
                  </p>
                </div>
                <InstrumentRingGauge pct={completeness.overallScorePct} strokeColor="var(--tn-cyan)" />
              </Link>
            </motion.div>

            <motion.div variants={KPI_CARD_VARIANTS}>
              <Link
                to="/vault?status=confirmed_match"
                className="tn-panel-interactive rounded-xl p-4 flex items-center justify-between gap-3 h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <AlertOctagon className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
                    <p className="text-xs font-medium text-[var(--tn-text-muted)] truncate">Confirmed Matches</p>
                  </div>
                  <p className="font-display text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                    {isLoading ? '—' : <AnimatedCounter value={nexusMetrics.confirmedMatches} />}
                  </p>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 font-mono tabular-nums">
                    {confirmedRatioPct}% of Vault
                  </p>
                </div>
                <InstrumentRingGauge pct={confirmedRatioPct} strokeColor="var(--tn-red)" />
              </Link>
            </motion.div>

            <motion.div variants={KPI_CARD_VARIANTS}>
              <Link
                to="/vault?status=potential_match"
                className="tn-panel-interactive rounded-xl p-4 flex items-center justify-between gap-3 h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" aria-hidden="true" />
                    <p className="text-xs font-medium text-[var(--tn-text-muted)] truncate">Potential Matches</p>
                  </div>
                  <p className="font-display text-2xl font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                    {isLoading ? '—' : <AnimatedCounter value={nexusMetrics.potentialMatches} />}
                  </p>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 font-mono tabular-nums">
                    {potentialRatioPct}% verify label
                  </p>
                </div>
                <InstrumentRingGauge pct={potentialRatioPct} strokeColor="var(--tn-amber)" />
              </Link>
            </motion.div>

            <motion.div variants={KPI_CARD_VARIANTS}>
              <Link
                to="/warranty"
                className="tn-panel-interactive rounded-xl p-4 flex items-center justify-between gap-3 h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <CalendarClock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                    <p className="text-xs font-medium text-[var(--tn-text-muted)] truncate">Warranty Reminders</p>
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
                    {isLoading ? '—' : <AnimatedCounter value={nexusMetrics.warrantyReminders} />}
                  </p>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 font-mono tabular-nums">
                    Within {reminderDays}d window
                  </p>
                </div>
                <InstrumentRingGauge pct={warrantyStats.coveredSharePct} strokeColor="var(--tn-emerald)" />
              </Link>
            </motion.div>

            <motion.div variants={KPI_CARD_VARIANTS}>
              <Link
                to="/radar"
                className="tn-panel-interactive rounded-xl p-4 flex items-center justify-between gap-3 h-full"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <Radar className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-300 shrink-0" aria-hidden="true" />
                    <p className="text-xs font-medium text-[var(--tn-text-muted)] truncate">Active Safety Notices</p>
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
                    {isLoading ? '—' : <AnimatedCounter value={nexusMetrics.publishedNotices} />}
                  </p>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 font-mono tabular-nums">
                    Published registry
                  </p>
                </div>
              </Link>
            </motion.div>

            <motion.div variants={KPI_CARD_VARIANTS}>
              <Link
                to="/supply-chain?tab=evidence"
                className="tn-panel-interactive rounded-xl p-4 flex items-center justify-between gap-3 h-full"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                    <p className="text-xs font-medium text-[var(--tn-text-muted)] truncate">Evidence Records</p>
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
                    {evidenceQuery.isLoading ? '—' : <AnimatedCounter value={nexusMetrics.evidenceRecords} />}
                  </p>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 font-mono tabular-nums">
                    {portfolioQuality.evidenceCoveragePct}% asset coverage
                  </p>
                </div>
              </Link>
            </motion.div>

            <motion.div variants={KPI_CARD_VARIANTS}>
              <Link
                to="/notifications"
                className="tn-panel-interactive rounded-xl p-4 flex items-center justify-between gap-3 h-full"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" aria-hidden="true" />
                    <p className="text-xs font-medium text-[var(--tn-text-muted)] truncate">Attention Needed</p>
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
                    {isLoading ? '—' : <AnimatedCounter value={nexusMetrics.attentionNeededCount} />}
                  </p>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 font-mono tabular-nums">
                    Recalls or expiring warranties
                  </p>
                </div>
              </Link>
            </motion.div>

            <motion.div variants={KPI_CARD_VARIANTS}>
              <Link
                to="/insights"
                className="tn-panel-interactive rounded-xl p-4 flex items-center justify-between gap-3 h-full"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <Activity className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-300 shrink-0" aria-hidden="true" />
                    <p className="text-xs font-medium text-[var(--tn-text-muted)] truncate">Recent Updates (30d)</p>
                  </div>
                  <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
                    {isLoading ? '—' : <AnimatedCounter value={nexusMetrics.recentUpdatesCount} />}
                  </p>
                  <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 font-mono tabular-nums">
                    {supplierRiskCount} supply risk · {openEcoCount} ECO · {activeWorkflowCount} flows · {pendingApprovalCount} gates
                  </p>
                </div>
              </Link>
            </motion.div>
          </motion.section>

          {/* Ordered Dashboard Center Canvas Zones (C–K) */}
          {orderedZones.map((zoneKey) => {
            if (zoneKey === 'quick_actions') {
              if (!prefs.showQuickActionDeck) return null;
              return (
                <DashboardQuickActionDeck
                  key="quick_actions"
                  products={products}
                  compact={effectiveDensity === 'compact'}
                  onOpenDrawer={(tab) => {
                    setQuickDrawerTab(tab);
                    setQuickDrawerOpen(true);
                  }}
                />
              );
            }

            if (zoneKey === 'grounded_ai') {
              if (!prefs.showGroundedAi) return null;
              return (
                <section
                  key="grounded_ai"
                  aria-label="Grounded AI Intelligence Snapshot"
                  className={`tn-panel rounded-2xl ${effectiveDensity === 'compact' ? 'p-4' : 'p-5 sm:p-6'} min-w-0 space-y-4`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Bot className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
                        <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                          Grounded Intelligence Brief
                        </h2>
                      </div>
                      <p className="text-sm font-medium text-[var(--tn-text-primary)]">
                        {groundedAiSnapshot.headline}
                      </p>
                      <p className="text-xs text-[var(--tn-text-muted)]">
                        {groundedAiSnapshot.summary}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Link
                        to="/intelligence?tab=reports"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Open Report Studio
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        to="/intelligence?tab=assistant"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Ask Assistant
                      </Link>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {groundedAiSnapshot.highlights.map((hl) => {
                      const tone =
                        hl.severity === 'critical'
                          ? 'text-red-600 dark:text-red-400'
                          : hl.severity === 'warning'
                            ? 'text-amber-600 dark:text-amber-300'
                            : hl.severity === 'nominal'
                              ? 'text-emerald-600 dark:text-emerald-300'
                              : 'text-sky-600 dark:text-cyan-300';
                      const trayId = `brief:${hl.id}`;
                      const pinned = isPinned(trayId);
                      return (
                        <div
                          key={hl.id}
                          className="tn-panel-elevated rounded-xl p-3.5 flex flex-col justify-between gap-2 hover:border-[var(--tn-border-strong)] transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                            <span className={`font-semibold uppercase whitespace-nowrap shrink-0 ${tone}`}>
                              {hl.category}
                            </span>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[var(--tn-text-muted)] truncate" title={hl.sourceRef}>
                                {hl.sourceRef}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  pinItem({
                                    id: trayId,
                                    kind: hl.category === 'Safety Alert' ? 'notice' : 'evidence',
                                    label: hl.title,
                                    sublabel: hl.sourceRef,
                                    to: hl.to,
                                  })
                                }
                                aria-pressed={pinned}
                                aria-label={pinned ? `Unpin ${hl.title}` : `Pin ${hl.title} to Investigation Tray`}
                                title={pinned ? 'Remove from Investigation Tray' : 'Pin to Investigation Tray'}
                                className={`p-1 rounded transition-colors shrink-0 ${
                                  pinned
                                    ? 'text-[var(--tn-cyan)] bg-sky-500/15'
                                    : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                                }`}
                              >
                                <Pin className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          <Link to={hl.to} className="space-y-1 block">
                            <p className="text-xs font-semibold text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-300">
                              {hl.title}
                            </p>
                            <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">{hl.detail}</p>
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--tn-text-muted)]">
                    {groundedAiSnapshot.honestDisclosure}
                  </p>
                </section>
              );
            }

            if (zoneKey === 'executive_reports') {
              if (!prefs.showExecutiveReports) return null;
              return (
                <DashboardExecutiveReportsDeck
                  key="executive_reports"
                  compact={effectiveDensity === 'compact'}
                  pinnedTrayCount={trayItems.length}
                />
              );
            }

            if (zoneKey === 'analytics') {
              return (
                <div key="analytics" className={spaceYClass}>
                  {isAnalyticsMode && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <p className="text-xs font-mono text-[var(--tn-cyan)] uppercase">
                        Data Analysis Workspace · Recall Velocity, Category Risk &amp; Forecasting
                      </p>
                      <Link
                        to="/intelligence?tab=analytics"
                        className="text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline inline-flex items-center gap-1"
                      >
                        Natural-Language Analytics Query
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                  <ProductRecallTrendsChart
                    products={products}
                    notices={notices}
                    compact={effectiveDensity === 'compact'}
                  />
                  <CategoryRecallRiskChart
                    products={products}
                    notices={notices}
                    compact={effectiveDensity === 'compact'}
                  />
                  <DashboardRiskCharts
                    products={products}
                    notices={notices}
                    stacked={!bothPanelsCollapsed}
                    compact={effectiveDensity === 'compact'}
                  />
                </div>
              );
            }

            if (zoneKey === 'quality_warranty') {
              return (
                <DashboardQualityWarrantyBand
                  key="quality_warranty"
                  products={products}
                  completeness={completeness}
                  warrantyStats={warrantyStats}
                  expiringWarranties={expiringWarranties}
                  evidenceCoveragePct={portfolioQuality.evidenceCoveragePct}
                  reminderDays={reminderDays}
                  showCompleteness={prefs.showCompleteness}
                  showWarrantyReminders={prefs.showWarrantyReminders}
                  compact={effectiveDensity === 'compact'}
                />
              );
            }

            if (zoneKey === 'activity_feeds') {
              return (
                <div key="activity_feeds" className={spaceYClass}>
                  <section className={`tn-panel rounded-2xl ${effectiveDensity === 'compact' ? 'p-4' : 'p-5 sm:p-6'} min-w-0`}>
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div>
                        <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                          {workspaceMode === 'investigation'
                            ? 'Priority Investigation Trail · Unified Feed'
                            : 'Unified Intelligence Feed'}
                        </h2>
                        <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
                          Chronological stream across recall alerts, verified notices, lifecycle events, warranties, and evidence.
                        </p>
                      </div>
                      <Link
                        to={workspaceMode === 'investigation' ? '/radar' : '/notifications'}
                        className="text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline whitespace-nowrap inline-flex items-center gap-1"
                      >
                        {workspaceMode === 'investigation' ? 'Recall Radar' : 'All Alerts'}
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                    {unifiedFeed.length === 0 ? (
                      <p className="text-sm text-[var(--tn-text-secondary)]">
                        No recent intelligence activity recorded yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--tn-border)]">
                        {unifiedFeed.map((item) => {
                          const toneColor =
                            item.severity === 'critical'
                              ? 'text-red-600 dark:text-red-400'
                              : item.severity === 'warning'
                                ? 'text-amber-600 dark:text-amber-300'
                                : item.severity === 'nominal'
                                  ? 'text-emerald-600 dark:text-emerald-300'
                                  : 'text-sky-600 dark:text-cyan-300';
                          return (
                            <li key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 text-[11px] font-mono">
                                  <span className={`uppercase font-semibold ${toneColor}`}>{item.kind}</span>
                                  <span className="text-[var(--tn-text-muted)] tabular-nums">
                                    {item.timestamp.slice(0, 10)}
                                  </span>
                                </div>
                                <Link
                                  to={item.to}
                                  className="text-sm font-medium text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-300 block truncate mt-0.5"
                                >
                                  {item.title}
                                </Link>
                                <p className="text-xs text-[var(--tn-text-secondary)] truncate">
                                  {item.subtitle}
                                </p>
                              </div>
                              <Link
                                to={item.to}
                                className="text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline shrink-0 whitespace-nowrap mt-1"
                              >
                                Inspect
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>

                  {(prefs.showProductActivity || prefs.showNoticeFeed) && (
                    <div
                      className={`grid grid-cols-1 ${
                        bothPanelsCollapsed && prefs.showProductActivity && prefs.showNoticeFeed
                          ? 'xl:grid-cols-2'
                          : ''
                      } ${effectiveDensity === 'compact' ? 'gap-4' : 'gap-6'}`}
                    >
                      {prefs.showProductActivity && (
                        <section className={`tn-panel rounded-2xl ${effectiveDensity === 'compact' ? 'p-4' : 'p-5 sm:p-6'} min-w-0`}>
                          <div className="flex items-center justify-between mb-4">
                            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                              Product Activity Stream
                            </h2>
                            <Link
                              to="/vault"
                              className="text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline whitespace-nowrap"
                            >
                              Open My Vault
                            </Link>
                          </div>

                          {isLoading ? (
                            <GeometricLoader variant="skeleton" label="Loading product timeline..." />
                          ) : products.length === 0 ? (
                            <div className="py-8 text-center">
                              <p className="text-sm text-[var(--tn-text-secondary)] mb-4">
                                Your Product Vault is empty. Register an appliance, electronics device, or household item to begin monitoring.
                              </p>
                              <Link
                                to="/vault/new"
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500"
                              >
                                Register First Product
                              </Link>
                            </div>
                          ) : (
                            <ol className="relative border-l border-[var(--tn-border-strong)] ml-2 pl-5 space-y-4">
                              {products.slice(0, 5).map((product) => (
                                <motion.li
                                  key={product.id}
                                  variants={TIMELINE_ITEM_VARIANTS}
                                  className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                  <span
                                    aria-hidden="true"
                                    className={`w-2.5 h-2.5 rounded-full absolute -left-[25.5px] top-1.5 ring-4 ring-[var(--tn-surface)] ${
                                      product.highestMatchStatus === 'confirmed_match'
                                        ? 'bg-red-500'
                                        : product.highestMatchStatus === 'potential_match'
                                          ? 'bg-amber-400'
                                          : 'bg-cyan-400'
                                    }`}
                                  />
                                  <div className="min-w-0">
                                    <Link
                                      to={`/vault/${product.id}`}
                                      className="text-sm font-semibold text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-300 block truncate transition-colors"
                                    >
                                      {product.name}
                                    </Link>
                                    <p className="text-xs text-[var(--tn-text-muted)] font-mono tabular-nums truncate">
                                      {product.brand} · Model {product.modelNumber || 'N/A'} · Batch {product.batchNumber || 'N/A'}
                                    </p>
                                  </div>
                                  <MatchStatusSignal status={product.highestMatchStatus} pulseHighRisk />
                                </motion.li>
                              ))}
                            </ol>
                          )}
                        </section>
                      )}

                      {prefs.showNoticeFeed && (
                        <section className={`tn-panel rounded-2xl ${effectiveDensity === 'compact' ? 'p-4' : 'p-5 sm:p-6'} min-w-0`}>
                          <div className="flex items-center justify-between mb-4">
                            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                              Notice Chronology &amp; Authority Feed
                            </h2>
                            <Link
                              to="/radar"
                              className="text-xs font-medium text-sky-600 dark:text-cyan-300 hover:underline whitespace-nowrap"
                            >
                              Recall Radar
                            </Link>
                          </div>

                          {notices.length === 0 ? (
                            <p className="text-sm text-[var(--tn-text-secondary)]">No published notices available.</p>
                          ) : (
                            <ol className="relative border-l border-[var(--tn-border-strong)] ml-2 pl-5 space-y-4">
                              {notices.slice(0, 4).map((notice) => (
                                <li key={notice.id} className="relative space-y-1.5">
                                  <span
                                    aria-hidden="true"
                                    className="w-2.5 h-2.5 rounded-full bg-blue-500 absolute -left-[25.5px] top-1.5 ring-4 ring-[var(--tn-surface)]"
                                  />
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <NoticeVerificationSignal
                                      status={notice.status}
                                      verificationStatus={notice.verificationStatus}
                                      isSeedData={notice.isSeedData}
                                    />
                                    <span className="font-mono text-[11px] text-[var(--tn-text-muted)] tabular-nums">
                                      {notice.publicationDate} · {notice.noticeCode}
                                    </span>
                                  </div>
                                  <Link
                                    to={`/radar/${notice.id}`}
                                    className="text-sm font-semibold text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-300 block transition-colors"
                                  >
                                    {notice.title}
                                  </Link>
                                  <details className="group text-xs text-[var(--tn-text-secondary)]">
                                    <summary className="cursor-pointer inline-flex items-center gap-1 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] list-none">
                                      <ChevronRight className="w-3.5 h-3.5 transition-transform group-open:rotate-90" />
                                      <span>Summary &amp; Affected Models</span>
                                    </summary>
                                    <div className="mt-2 pl-4 border-l border-[var(--tn-border)] space-y-1">
                                      <p className="leading-relaxed">{notice.officialDescription}</p>
                                      <p className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                                        Models: {notice.affectedModels.join(', ') || 'See notice'}
                                      </p>
                                    </div>
                                  </details>
                                  <div className="flex items-center gap-4 text-xs pt-0.5">
                                    {safeExternalHref(notice.sourceUrl) && (
                                      <a
                                        href={safeExternalHref(notice.sourceUrl)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]"
                                      >
                                        Official Source
                                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                      </a>
                                    )}
                                  </div>
                                </li>
                              ))}
                            </ol>
                          )}
                        </section>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            return null;
          })}
        </div>

        <DashboardRightSidePanel
          collapsed={effectiveRightCollapsed}
          onToggleCollapse={() =>
            updatePrefs((p) => ({ ...p, rightPanelCollapsed: !p.rightPanelCollapsed }))
          }
          density={effectiveDensity}
          products={products}
          showCategorySplit={prefs.showCategorySplit}
          showCompleteness={prefs.showCompleteness}
          showWarrantyReminders={prefs.showWarrantyReminders}
          completeness={completeness}
          warrantyStats={warrantyStats}
          expiringWarranties={expiringWarranties}
          reminderDays={reminderDays}
        />
      </div>

      <ProductGalaxyModal
        open={galaxyModalOpen}
        onClose={() => setGalaxyModalOpen(false)}
        graph={galaxyGraph}
        products={products}
      />

      <DashboardQuickActionDrawer
        open={quickDrawerOpen}
        initialTab={quickDrawerTab}
        onClose={() => setQuickDrawerOpen(false)}
        user={user}
        products={products}
        apiFetch={apiFetch}
      />
    </AppShell>
  );
}
