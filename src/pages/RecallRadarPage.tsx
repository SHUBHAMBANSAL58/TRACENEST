import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Columns3,
  ExternalLink,
  ListFilter,
  Radar,
  Radio,
  Search,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { AnalyticsExportActions, type AnalyticsExportResult } from '../components/AnalyticsExportActions';
import { AppShell } from '../components/AppShell';
import { RecallRadarScope } from '../components/RecallRadarScope';
import { EmptyCommandState, GeometricLoader } from '../components/StatePrimitives';
import { NoticeVerificationSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import {
  fetchNotifications,
  fetchProducts,
  fetchPublishedAndAuthorizedNotices,
  fetchSources,
} from '../lib/dataService';
import { useInvestigationTray } from '../lib/investigationTray';
import { safeExternalHref } from '../lib/security';
import { PRODUCT_CATEGORIES } from '../types/tracenest';

type RadarColumnKey = 'authority' | 'category' | 'models' | 'published';

export function RecallRadarPage() {
  const { user, apiFetch } = useAuth();
  const { isPinned, pinItem, unpinItem } = useInvestigationTray();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [authorityFilter, setAuthorityFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'scope' | 'list' | 'table'>('scope');
  const [tableDensity, setTableDensity] = useState<'roomy' | 'dense'>('roomy');
  const [sortBy, setSortBy] = useState<'publicationDate' | 'noticeCode' | 'brand'>('publicationDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Record<RadarColumnKey, boolean>>({
    authority: true,
    category: true,
    models: true,
    published: true,
  });
  const [exportNotice, setExportNotice] = useState<AnalyticsExportResult | null>(null);

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
  });

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const sourcesQuery = useQuery({
    queryKey: ['sources'],
    queryFn: () => fetchSources(apiFetch),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const publishedNotices = (noticesQuery.data || []).filter((n) => n.status === 'published');
  const products = productsQuery.data || [];
  const sources = sourcesQuery.data || [];
  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;

  const authorities = Array.from(new Set(publishedNotices.map((n) => n.issuingAuthority)));

  const filtered = publishedNotices.filter((n) => {
    if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
    if (authorityFilter !== 'all' && n.issuingAuthority !== authorityFilter) return false;
    if (dateFrom && n.publicationDate < dateFrom) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return [
      n.noticeCode,
      n.title,
      n.productName,
      n.brand,
      n.manufacturer,
      n.issuingAuthority,
      ...n.affectedModels,
      ...n.affectedBatches,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const sortedNotices = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'noticeCode') {
        cmp = a.noticeCode.localeCompare(b.noticeCode);
      } else if (sortBy === 'brand') {
        cmp = a.brand.localeCompare(b.brand);
      } else {
        cmp = a.publicationDate.localeCompare(b.publicationDate);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sortBy, sortDir]);

  const toggleSort = (field: 'publicationDate' | 'noticeCode' | 'brand') => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'publicationDate' ? 'desc' : 'asc');
    }
  };

  return (
    <AppShell
      title="Recall Radar"
      breadcrumb="TRACENEST / Recall Radar"
      unreadCount={unreadCount}
    >
      {/* Coverage & Provenance Notice + Analytics Exports */}
      <div className="tn-panel rounded-xl p-5 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--tn-text-primary)]">
            Verified Safety &amp; Recall Notice Registry
          </p>
          <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed max-w-3xl">
            Every notice listed here has passed human verification against an official source URL. Records marked as Sample Seed Notice exist to demonstrate identifier matching and do not represent live government bulletins.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex rounded-lg p-0.5 tn-panel-elevated border border-[var(--tn-border)]">
            <button
              type="button"
              onClick={() => setViewMode('scope')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'scope'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              <Radar className="w-3.5 h-3.5" aria-hidden="true" />
              Radar Scope
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'list'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" aria-hidden="true" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'table'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
              Enterprise Table
            </button>
          </div>
          <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
            {filtered.length} of {publishedNotices.length} Notices
          </span>
          <AnalyticsExportActions
            products={products}
            notices={filtered}
            warrantyReminderDays={user?.warrantyReminderDays ?? 30}
            filenamePrefix="tracenest-recall-analytics"
            csvLabel="Export Recall CSV"
            pdfLabel="Export Recall PDF"
            onExported={setExportNotice}
          />
        </div>
      </div>

      {exportNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Exported {exportNotice.format.toUpperCase()} recall &amp; inventory report ({exportNotice.noticeCount} notices, {exportNotice.productCount} products) to{' '}
              <span className="font-mono">{exportNotice.filename}</span>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            aria-label="Dismiss recall export confirmation"
            className="p-1 rounded-md hover:bg-emerald-500/15 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="tn-panel rounded-xl p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-5 relative">
          <Search className="w-4 h-4 text-[var(--tn-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <label htmlFor="radar-search" className="sr-only">
            Search recall notices
          </label>
          <input
            id="radar-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search brand, product, model, manufacturer, or code..."
            className="w-full pl-9 pr-3 py-2 text-sm tn-input rounded-lg"
          />
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="radar-category" className="sr-only">
            Category
          </label>
          <select
            id="radar-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm tn-input rounded-lg"
          >
            <option value="all">All Categories</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="radar-authority" className="sr-only">
            Issuing authority
          </label>
          <select
            id="radar-authority"
            value={authorityFilter}
            onChange={(e) => setAuthorityFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm tn-input rounded-lg"
          >
            <option value="all">All Authorities</option>
            {authorities.map((auth) => (
              <option key={auth} value={auth}>
                {auth}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="radar-date" className="sr-only">
            Published on or after
          </label>
          <input
            id="radar-date"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-2 text-sm tn-input rounded-lg"
          />
        </div>
      </div>

      {/* Notices List */}
      {noticesQuery.isLoading ? (
        <div className="tn-panel rounded-xl p-6 mb-6">
          <GeometricLoader label="Synchronizing verified recall bulletins..." />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mb-10">
          <EmptyCommandState
            icon={<Radio className="w-5 h-5" />}
            title="No matching notices found"
            description="Try clearing search filters. Absence of a notice in TRACENEST does not indicate complete recall coverage."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setAuthorityFilter('all');
                  setDateFrom('');
                }}
                className="px-4 py-2 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg"
              >
                Reset Filters
              </button>
            }
          />
        </div>
      ) : (
        <>
          {viewMode === 'scope' && (
            <RecallRadarScope
              notices={filtered}
              products={products}
              selectedNoticeId={selectedNoticeId}
              onSelectNotice={setSelectedNoticeId}
            />
          )}

          {viewMode === 'table' ? (
            <section className="tn-panel rounded-xl p-5 mb-10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                    Enterprise Recall Notice Registry
                  </h2>
                  <p className="text-xs text-[var(--tn-text-muted)]">
                    Sort by notice code, brand, or publication date, customize columns, or pin notices to the Investigation Tray.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="inline-flex rounded-lg p-0.5 tn-panel-elevated border border-[var(--tn-border)]">
                    <button
                      type="button"
                      onClick={() => setTableDensity('roomy')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                        tableDensity === 'roomy'
                          ? 'bg-blue-600 text-white'
                          : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                      }`}
                    >
                      Roomy
                    </button>
                    <button
                      type="button"
                      onClick={() => setTableDensity('dense')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                        tableDensity === 'dense'
                          ? 'bg-blue-600 text-white'
                          : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                      }`}
                    >
                      Dense
                    </button>
                  </div>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setColumnsOpen((v) => !v)}
                      aria-expanded={columnsOpen}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg tn-panel-elevated border border-[var(--tn-border)] text-[var(--tn-text-primary)] hover:border-cyan-400/40 whitespace-nowrap"
                    >
                      <Columns3 className="w-3.5 h-3.5" aria-hidden="true" />
                      Columns
                    </button>
                    {columnsOpen && (
                      <div className="absolute right-0 mt-1.5 w-48 tn-panel rounded-xl p-2.5 shadow-xl z-20 space-y-1.5 border border-[var(--tn-border-strong)]">
                        {(
                          [
                            ['authority', 'Authority'],
                            ['category', 'Category'],
                            ['models', 'Affected Models'],
                            ['published', 'Published Date'],
                          ] as Array<[RadarColumnKey, string]>
                        ).map(([colKey, colLabel]) => (
                          <label
                            key={colKey}
                            className="flex items-center gap-2 text-xs text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] cursor-pointer px-1 py-0.5"
                          >
                            <input
                              type="checkbox"
                              checked={visibleCols[colKey]}
                              onChange={(e) =>
                                setVisibleCols((prev) => ({
                                  ...prev,
                                  [colKey]: e.target.checked,
                                }))
                              }
                            />
                            <span>{colLabel}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                  <Link
                    to="/intelligence?tab=reports&report=recall_investigation"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-cyan-300 hover:bg-sky-500/20 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Recall Dossier
                  </Link>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
                      <th className="py-2.5 pr-4 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('noticeCode')}
                          className="inline-flex items-center gap-1 hover:text-[var(--tn-text-primary)] whitespace-nowrap"
                        >
                          Notice Code
                          <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </th>
                      <th className="py-2.5 pr-4 font-medium">Bulletin &amp; Product</th>
                      <th className="py-2.5 pr-4 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('brand')}
                          className="inline-flex items-center gap-1 hover:text-[var(--tn-text-primary)] whitespace-nowrap"
                        >
                          Brand
                          <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </th>
                      {visibleCols.authority && <th className="py-2.5 pr-4 font-medium">Authority</th>}
                      {visibleCols.category && <th className="py-2.5 pr-4 font-medium">Category</th>}
                      {visibleCols.models && <th className="py-2.5 pr-4 font-medium">Affected Models</th>}
                      {visibleCols.published && (
                        <th className="py-2.5 pr-4 font-medium">
                          <button
                            type="button"
                            onClick={() => toggleSort('publicationDate')}
                            className="inline-flex items-center gap-1 hover:text-[var(--tn-text-primary)] whitespace-nowrap"
                          >
                            Published
                            <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </th>
                      )}
                      <th className="py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--tn-border)]">
                    {sortedNotices.map((notice) => {
                      const pinned = isPinned(notice.id);
                      const cellPad = tableDensity === 'dense' ? 'py-2' : 'py-3.5';
                      return (
                        <tr key={notice.id} className="hover:bg-slate-500/5">
                          <td className={`${cellPad} pr-4 font-mono text-[var(--tn-text-primary)] whitespace-nowrap tabular-nums`}>
                            {notice.noticeCode}
                          </td>
                          <td className={`${cellPad} pr-4 min-w-[220px]`}>
                            <Link
                              to={`/radar/${notice.id}`}
                              className="font-semibold text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-400 block"
                            >
                              {notice.title}
                            </Link>
                            <NoticeVerificationSignal
                              status={notice.status}
                              verificationStatus={notice.verificationStatus}
                              isSeedData={notice.isSeedData}
                            />
                          </td>
                          <td className={`${cellPad} pr-4 text-[var(--tn-text-secondary)] whitespace-nowrap`}>
                            {notice.brand}
                          </td>
                          {visibleCols.authority && (
                            <td className={`${cellPad} pr-4 text-[var(--tn-text-secondary)] whitespace-nowrap`}>
                              {notice.issuingAuthority}
                            </td>
                          )}
                          {visibleCols.category && (
                            <td className={`${cellPad} pr-4 text-[var(--tn-text-secondary)] whitespace-nowrap`}>
                              {notice.category}
                            </td>
                          )}
                          {visibleCols.models && (
                            <td className={`${cellPad} pr-4 font-mono text-[var(--tn-text-muted)] max-w-[180px] truncate`}>
                              {notice.affectedModels.join(', ') || 'None specified'}
                            </td>
                          )}
                          {visibleCols.published && (
                            <td className={`${cellPad} pr-4 font-mono text-[var(--tn-text-muted)] whitespace-nowrap tabular-nums`}>
                              {notice.publicationDate}
                            </td>
                          )}
                          <td className={`${cellPad} text-right`}>
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  if (pinned) {
                                    unpinItem(notice.id);
                                  } else {
                                    pinItem({
                                      id: notice.id,
                                      kind: 'notice',
                                      label: `${notice.noticeCode} · ${notice.productName}`,
                                      sublabel: `${notice.issuingAuthority} · ${notice.publicationDate}`,
                                      to: `/radar/${notice.id}`,
                                    });
                                  }
                                }}
                                aria-label={pinned ? `Unpin ${notice.noticeCode}` : `Pin ${notice.noticeCode}`}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap transition-colors ${
                                  pinned
                                    ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                                    : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                                }`}
                              >
                                {pinned ? (
                                  <BookmarkCheck className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <Bookmark className="w-3 h-3" aria-hidden="true" />
                                )}
                                {pinned ? 'Pinned' : 'Pin'}
                              </button>
                              <Link
                                to={`/radar/${notice.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-medium whitespace-nowrap"
                              >
                                AI Explain
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <div className="space-y-4 mb-10">
              {sortedNotices.map((notice) => {
                const isSelected = selectedNoticeId === notice.id;
                const pinned = isPinned(notice.id);
                return (
                  <article
                    key={notice.id}
                    onClick={() => setSelectedNoticeId(notice.id)}
                    className={`tn-panel-interactive tn-radar-row rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 cursor-pointer ${
                      isSelected ? 'border-[var(--tn-cyan)]/60' : ''
                    }`}
                  >
                    <div className="space-y-2 min-w-0">
                      <NoticeVerificationSignal
                        status={notice.status}
                        verificationStatus={notice.verificationStatus}
                        isSeedData={notice.isSeedData}
                      />
                      <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                        <Link to={`/radar/${notice.id}`} className="hover:text-sky-600 dark:hover:text-cyan-400">
                          {notice.title}
                        </Link>
                      </h2>
                      <p className="text-sm text-[var(--tn-text-secondary)] line-clamp-2">{notice.officialDescription}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[var(--tn-text-muted)] tabular-nums">
                        <span>{notice.noticeCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{notice.brand}</span>
                        <span aria-hidden="true">·</span>
                        <span>Models: {notice.affectedModels.join(', ') || 'None specified'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Batches: {notice.affectedBatches.join(', ') || 'None specified'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Published {notice.publicationDate}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (pinned) {
                            unpinItem(notice.id);
                          } else {
                            pinItem({
                              id: notice.id,
                              kind: 'notice',
                              label: `${notice.noticeCode} · ${notice.productName}`,
                              sublabel: `${notice.issuingAuthority} · ${notice.publicationDate}`,
                              to: `/radar/${notice.id}`,
                            });
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
                          pinned
                            ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                            : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                        }`}
                      >
                        {pinned ? (
                          <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {pinned ? 'Pinned' : 'Pin'}
                      </button>
                      {safeExternalHref(notice.sourceUrl) && (
                        <a
                          href={safeExternalHref(notice.sourceUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated rounded-lg hover:border-cyan-400/40 whitespace-nowrap"
                        >
                          Official Source
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                      <Link
                        to={`/radar/${notice.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap"
                      >
                        View Notice &amp; AI Explain
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Official Source Registry */}
      <section className="tn-panel rounded-xl p-6">
        <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-1">
          Official Source Registry &amp; Provenance
        </h2>
        <p className="text-xs text-[var(--tn-text-secondary)] mb-4">
          Automated external ingestion is only enabled for verified APIs; all other bulletins enter via administrator-assisted manual import and human verification.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
                <th className="py-2.5 pr-4 font-medium">Authority</th>
                <th className="py-2.5 pr-4 font-medium">Jurisdiction</th>
                <th className="py-2.5 pr-4 font-medium">Ingestion Mode</th>
                <th className="py-2.5 pr-4 font-medium">Last Synced</th>
                <th className="py-2.5 font-medium text-right">Official Portal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tn-border)]">
              {sources.map((src) => (
                <tr key={src.id} className="hover:bg-slate-500/5">
                  <td className="py-3 pr-4 font-medium text-[var(--tn-text-primary)]">
                    {src.name} ({src.shortCode})
                  </td>
                  <td className="py-3 pr-4 text-[var(--tn-text-secondary)]">{src.jurisdiction}</td>
                  <td className="py-3 pr-4 text-[var(--tn-text-secondary)]">
                    {src.ingestionMode === 'manual_import' ? 'Admin-Assisted Import' : 'Verified Feed'}
                  </td>
                  <td className="py-3 pr-4 font-mono text-[var(--tn-text-muted)] tabular-nums">
                    {src.lastSyncedAt ? src.lastSyncedAt.slice(0, 10) : 'N/A'}
                  </td>
                  <td className="py-3 text-right">
                    {safeExternalHref(src.officialUrl) && (
                      <a
                        href={safeExternalHref(src.officialUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sky-600 dark:text-cyan-400 hover:underline"
                      >
                        Visit Portal
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
