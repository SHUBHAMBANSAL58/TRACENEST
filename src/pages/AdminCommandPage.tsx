import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { Bot, CheckCircle2, ExternalLink, FileCheck, ShieldAlert, XCircle } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AnimatedCounter, GeometricLoader } from '../components/StatePrimitives';
import { MatchStatusSignal, NoticeVerificationSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import {
  adminCreateNotice,
  adminPublishNotice,
  adminUpdateUserRole,
  adminVerifyNotice,
  adminWithdrawNotice,
  fetchAdminUsers,
  fetchAuditLogs,
  fetchPublishedAndAuthorizedNotices,
} from '../lib/dataService';
import { safeExternalHref } from '../lib/security';
import { PRODUCT_CATEGORIES, type ExtractedNoticeDraft, type Product, type ProductMatch, type UserRole } from '../types/tracenest';

export function AdminCommandPage() {
  const { user, apiFetch } = useAuth();
  const location = useLocation();
  const queryClient = useQueryClient();

  const initialTab = location.pathname.includes('verification')
    ? 'verification'
    : location.pathname.includes('notices')
      ? 'notices'
      : location.pathname.includes('users')
        ? 'users'
        : location.pathname.includes('audit')
          ? 'audit'
          : 'overview';

  const [tab, setTab] = useState<'overview' | 'notices' | 'verification' | 'users' | 'audit'>(initialTab);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Manual Notice / AI Extraction draft form
  const [noticeDocText, setNoticeDocText] = useState('');
  const [extractingNotice, setExtractingNotice] = useState(false);

  const [noticeCode, setNoticeCode] = useState('');
  const [title, setTitle] = useState('');
  const [productName, setProductName] = useState('');
  const [brand, setBrand] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [category, setCategory] = useState<string>(PRODUCT_CATEGORIES[0]);
  const [affectedModels, setAffectedModels] = useState('');
  const [affectedBatches, setAffectedBatches] = useState('');
  const [affectedSerialRanges, setAffectedSerialRanges] = useState('');
  const [issuingAuthority, setIssuingAuthority] = useState('Bureau of Indian Standards (BIS)');
  const [publicationDate, setPublicationDate] = useState('2026-12-05');
  const [sourceUrl, setSourceUrl] = useState('https://www.bis.gov.in/');
  const [officialDescription, setOfficialDescription] = useState('');
  const [recommendedAction, setRecommendedAction] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');
  const [isSeedData, setIsSeedData] = useState(false);
  const [creatingNotice, setCreatingNotice] = useState(false);

  // Match preview state
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewMatches, setPreviewMatches] = useState<Array<{ product: Product; match: ProductMatch }>>([]);

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: Boolean(user),
  });

  const auditLogsQuery = useQuery({
    queryKey: ['auditLogs', user?.uid],
    queryFn: () => fetchAuditLogs(user!, apiFetch),
    enabled: Boolean(user),
  });

  const usersQuery = useQuery({
    queryKey: ['adminUsers', user?.uid],
    queryFn: () => fetchAdminUsers(user!, apiFetch),
    enabled: Boolean(user && user.role === 'admin'),
  });

  const notices = noticesQuery.data || [];
  const auditLogs = auditLogsQuery.data || [];
  const users = usersQuery.data || [];

  const pendingNotices = notices.filter((n) => n.status === 'draft' || n.status === 'pending_verification');
  const verifiedNotices = notices.filter((n) => n.status === 'verified');
  const publishedNotices = notices.filter((n) => n.status === 'published');

  const handleExtractNoticeDraft = async () => {
    if (!noticeDocText.trim()) return;
    setError(null);
    setExtractingNotice(true);
    try {
      const res = await apiFetch<{ draft: ExtractedNoticeDraft }>('/api/ai/extract-notice', {
        method: 'POST',
        body: JSON.stringify({ documentText: noticeDocText }),
      });
      const d = res.draft;
      setNoticeCode(d.noticeCode || `DRAFT-${Date.now().toString().slice(-4)}`);
      setTitle(d.title || '');
      setProductName(d.productName || '');
      setBrand(d.brand || '');
      setManufacturer(d.manufacturer || '');
      setCategory(d.category || PRODUCT_CATEGORIES[0]);
      setAffectedModels(d.affectedModels.join(', '));
      setAffectedBatches(d.affectedBatches.join(', '));
      setAffectedSerialRanges(d.affectedSerialRanges.join(', '));
      if (d.issuingAuthority) setIssuingAuthority(d.issuingAuthority);
      if (d.publicationDate) setPublicationDate(d.publicationDate);
      if (d.sourceUrl) setSourceUrl(d.sourceUrl);
      setOfficialDescription(d.officialDescription || '');
      setRecommendedAction(d.recommendedAction || '');
      setEvidenceNotes(d.extractionNotes || '');
      setFeedback('AI extracted a draft notice. Verify all identifiers and source URL before submitting.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract draft notice.');
    } finally {
      setExtractingNotice(false);
    }
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setFeedback(null);
    setCreatingNotice(true);
    try {
      const splitList = (val: string) =>
        val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

      await adminCreateNotice(
        user,
        {
          noticeCode: noticeCode.trim(),
          title: title.trim(),
          productName: productName.trim(),
          brand: brand.trim(),
          manufacturer: manufacturer.trim(),
          category,
          affectedModels: splitList(affectedModels),
          affectedBatches: splitList(affectedBatches),
          affectedSerialRanges: splitList(affectedSerialRanges),
          issuingAuthority: issuingAuthority.trim(),
          publicationDate: publicationDate.trim(),
          sourceUrl: sourceUrl.trim(),
          evidenceNotes: evidenceNotes.trim(),
          officialDescription: officialDescription.trim(),
          recommendedAction: recommendedAction.trim(),
          isSeedData,
        },
        apiFetch,
      );
      setNoticeCode('');
      setTitle('');
      setProductName('');
      setBrand('');
      setAffectedModels('');
      setAffectedBatches('');
      setAffectedSerialRanges('');
      setOfficialDescription('');
      setRecommendedAction('');
      setEvidenceNotes('');
      setFeedback('Draft notice created and queued for human verification.');
      await queryClient.invalidateQueries({ queryKey: ['notices'] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs'] });
      setTab('verification');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create notice.');
    } finally {
      setCreatingNotice(false);
    }
  };

  const handleVerify = async (noticeId: string, decision: 'verified' | 'rejected') => {
    if (!user) return;
    setError(null);
    try {
      await adminVerifyNotice(
        user,
        noticeId,
        decision,
        decision === 'verified' ? 'Source link and identifiers verified by reviewer.' : 'Rejected during verification review.',
        apiFetch,
      );
      setFeedback(`Notice ${decision === 'verified' ? 'verified and ready to publish' : 'rejected'}.`);
      await queryClient.invalidateQueries({ queryKey: ['notices'] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification action failed.');
    }
  };

  const handlePublish = async (noticeId: string) => {
    if (!user) return;
    setError(null);
    try {
      const createdNotifications = await adminPublishNotice(user, noticeId, apiFetch);
      setFeedback(
        `Notice published to Recall Radar. Product matching recalculated (${createdNotifications} new notification(s) generated).`,
      );
      await queryClient.invalidateQueries({ queryKey: ['notices'] });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish notice.');
    }
  };

  const handleWithdraw = async (noticeId: string) => {
    if (!user) return;
    setError(null);
    try {
      await adminWithdrawNotice(user, noticeId, 'Withdrawn by administrator.', apiFetch);
      setFeedback('Notice withdrawn from active Recall Radar matching.');
      await queryClient.invalidateQueries({ queryKey: ['notices'] });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to withdraw notice.');
    }
  };

  const handlePreviewMatches = async (noticeId: string) => {
    setError(null);
    setPreviewingId(noticeId);
    try {
      const res = await apiFetch<{ matches: Array<{ product: Product; match: ProductMatch }> }>(
        `/api/admin/notices/${noticeId}/preview-matches`,
        { method: 'POST' },
      );
      setPreviewMatches(res.matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to preview matches.');
    }
  };

  const handleRoleChange = async (targetUid: string, role: UserRole) => {
    if (!user) return;
    setError(null);
    try {
      await adminUpdateUserRole(user, targetUid, role, apiFetch);
      setFeedback(`Updated role for user ${targetUid} to ${role}.`);
      await queryClient.invalidateQueries({ queryKey: ['adminUsers'] });
      await queryClient.invalidateQueries({ queryKey: ['auditLogs'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user role.');
    }
  };

  return (
    <AppShell
      title="Admin Command"
      breadcrumb="TRACENEST / Administration"
      primaryAction={
        <Link
          to="/radar"
          className="tn-panel-elevated px-4 py-2 text-xs sm:text-sm font-medium text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap transition-colors"
        >
          View Public Radar
        </Link>
      }
    >
      {/* Navigation Tabs */}
      <div className="tn-panel-elevated flex flex-wrap items-center gap-1 p-1 rounded-lg mb-6 w-fit">
        {(
          [
            ['overview', 'Overview'],
            ['notices', 'Create & Import Notice'],
            ['verification', `Verification Queue (${pendingNotices.length + verifiedNotices.length})`],
            ...(user?.role === 'admin' ? [['users', 'Users']] : []),
            ['audit', 'Audit Log'],
          ] as Array<[typeof tab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === key
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="mb-6 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div role="alert" className="mb-6 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="tn-panel rounded-xl p-5">
              <p className="text-xs text-[var(--tn-text-muted)] mb-1">Pending Verification</p>
              <p className="font-display text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                <AnimatedCounter value={pendingNotices.length} />
              </p>
            </div>
            <div className="tn-panel rounded-xl p-5">
              <p className="text-xs text-[var(--tn-text-muted)] mb-1">Verified Ready to Publish</p>
              <p className="font-display text-2xl font-bold text-blue-600 dark:text-cyan-400 tabular-nums">
                <AnimatedCounter value={verifiedNotices.length} />
              </p>
            </div>
            <div className="tn-panel rounded-xl p-5">
              <p className="text-xs text-[var(--tn-text-muted)] mb-1">Published Notices</p>
              <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
                <AnimatedCounter value={publishedNotices.length} />
              </p>
            </div>
            <div className="tn-panel rounded-xl p-5">
              <p className="text-xs text-[var(--tn-text-muted)] mb-1">Audit Trail Events</p>
              <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
                <AnimatedCounter value={auditLogs.length} />
              </p>
            </div>
          </div>

          <div className="tn-panel rounded-xl p-6">
            <div className="flex items-center gap-2 mb-3">
              <ShieldAlert className="w-4 h-4 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Governance &amp; Publication Pipeline
              </h2>
            </div>
            <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed mb-4">
              Draft or AI-extracted notices always enter Pending Verification. Only human-verified notices with valid public official source URLs and concrete product identifiers may be published to Recall Radar and evaluated against consumer Vault products.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setTab('notices')}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                Import or Create Notice
              </button>
              <button
                type="button"
                onClick={() => setTab('verification')}
                className="tn-panel-elevated px-4 py-2 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg transition-colors"
              >
                Open Verification Queue
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'notices' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Manual Creation Form */}
          <form
            onSubmit={handleCreateNotice}
            className="lg:col-span-8 tn-panel rounded-xl p-6 space-y-5"
          >
            <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
              Create Recall Notice Draft
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="adm-code" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Unique Notice Code *
                </label>
                <input
                  id="adm-code"
                  required
                  value={noticeCode}
                  onChange={(e) => setNoticeCode(e.target.value)}
                  placeholder="e.g., BIS-2026-099"
                  className="tn-input w-full px-3 py-2 text-sm font-mono rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="adm-pubdate" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Publication Date *
                </label>
                <input
                  id="adm-pubdate"
                  type="date"
                  required
                  value={publicationDate}
                  onChange={(e) => setPublicationDate(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="adm-title" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Notice Title *
                </label>
                <input
                  id="adm-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Official recall or safety advisory title"
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="adm-product" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Affected Product Name *
                </label>
                <input
                  id="adm-product"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="adm-brand" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Brand *
                </label>
                <input
                  id="adm-brand"
                  required
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="adm-mfg" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Manufacturer
                </label>
                <input
                  id="adm-mfg"
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="adm-cat" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Category *
                </label>
                <select
                  id="adm-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="adm-models" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Affected Models (comma-separated)
                </label>
                <input
                  id="adm-models"
                  value={affectedModels}
                  onChange={(e) => setAffectedModels(e.target.value)}
                  placeholder="VG-10K-SLIM, VG-10K-PRO"
                  className="tn-input w-full px-3 py-2 text-sm font-mono rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="adm-batches" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Affected Batches / Lots (comma-separated)
                </label>
                <input
                  id="adm-batches"
                  value={affectedBatches}
                  onChange={(e) => setAffectedBatches(e.target.value)}
                  placeholder="LOT-2025-88A, BATCH-02"
                  className="tn-input w-full px-3 py-2 text-sm font-mono rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="adm-serials" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Affected Serial Ranges (comma-separated)
                </label>
                <input
                  id="adm-serials"
                  value={affectedSerialRanges}
                  onChange={(e) => setAffectedSerialRanges(e.target.value)}
                  placeholder="AC1000-AC1850"
                  className="tn-input w-full px-3 py-2 text-sm font-mono rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="adm-auth" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Issuing Authority *
                </label>
                <input
                  id="adm-auth"
                  required
                  value={issuingAuthority}
                  onChange={(e) => setIssuingAuthority(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="adm-source" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Original Official Source URL *
                </label>
                <input
                  id="adm-source"
                  type="url"
                  required
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="adm-desc" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Official Description *
                </label>
                <textarea
                  id="adm-desc"
                  required
                  rows={3}
                  value={officialDescription}
                  onChange={(e) => setOfficialDescription(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="adm-action" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Recommended Consumer Action *
                </label>
                <textarea
                  id="adm-action"
                  required
                  rows={2}
                  value={recommendedAction}
                  onChange={(e) => setRecommendedAction(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="adm-evidence" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Verification Evidence Notes
                </label>
                <input
                  id="adm-evidence"
                  value={evidenceNotes}
                  onChange={(e) => setEvidenceNotes(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                />
              </div>

              <div className="sm:col-span-2 flex items-center gap-2">
                <input
                  id="adm-seed"
                  type="checkbox"
                  checked={isSeedData}
                  onChange={(e) => setIsSeedData(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-400 dark:border-slate-600 accent-blue-600"
                />
                <label htmlFor="adm-seed" className="text-xs text-[var(--tn-text-secondary)]">
                  Mark as Development Seed / Test Notice (clearly labeled in Recall Radar)
                </label>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--tn-border)] flex justify-end">
              <button
                type="submit"
                disabled={creatingNotice}
                className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60 transition-colors"
              >
                {creatingNotice ? 'Submitting Draft...' : 'Submit to Verification Queue'}
              </button>
            </div>
          </form>

          {/* AI Notice Extraction Importer */}
          <aside className="lg:col-span-4 tn-panel rounded-xl p-6 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                AI Notice Data Extraction
              </h3>
            </div>
            <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">
              Paste raw text from an official safety bulletin to populate a draft notice for human review. Extracted notices always require verification before publication.
            </p>
            <textarea
              rows={8}
              value={noticeDocText}
              onChange={(e) => setNoticeDocText(e.target.value)}
              placeholder="Paste official notice text, bulletin code, affected models/batches, and consumer instructions..."
              className="tn-input w-full px-3 py-2 text-xs rounded-lg"
            />
            {extractingNotice ? (
              <div className="py-2">
                <GeometricLoader variant="ai" label="Extracting regulatory notice fields..." />
              </div>
            ) : (
              <button
                type="button"
                disabled={extractingNotice || !noticeDocText.trim()}
                onClick={handleExtractNoticeDraft}
                className="w-full py-2 px-4 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 transition-colors"
              >
                Extract Into Draft Form
              </button>
            )}
          </aside>
        </div>
      )}

      {tab === 'verification' && (
        <div className="space-y-4">
          {notices.map((notice) => (
            <div key={notice.id} className="tn-panel rounded-xl p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <NoticeVerificationSignal
                    status={notice.status}
                    verificationStatus={notice.verificationStatus}
                    isSeedData={notice.isSeedData}
                  />
                  <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                    {notice.noticeCode} — {notice.title}
                  </h2>
                  <p className="text-xs text-[var(--tn-text-secondary)]">
                    {notice.brand} · {notice.productName} · Models:{' '}
                    <span className="font-mono">{notice.affectedModels.join(', ') || 'None'}</span> · Batches:{' '}
                    <span className="font-mono">{notice.affectedBatches.join(', ') || 'None'}</span>
                  </p>
                  <p className="text-xs text-[var(--tn-text-secondary)]">{notice.officialDescription}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {safeExternalHref(notice.sourceUrl) && (
                    <a
                      href={safeExternalHref(notice.sourceUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="tn-panel-elevated inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg transition-colors"
                    >
                      Source
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => handlePreviewMatches(notice.id)}
                    className="tn-panel-elevated px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg transition-colors"
                  >
                    Preview Matches
                  </button>

                  {notice.verificationStatus !== 'verified' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleVerify(notice.id, 'verified')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                      >
                        <FileCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerify(notice.id, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 rounded-lg transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </>
                  )}

                  {user?.role === 'admin' &&
                    notice.verificationStatus === 'verified' &&
                    notice.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => handlePublish(notice.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Publish &amp; Alert
                      </button>
                    )}

                  {user?.role === 'admin' && notice.status === 'published' && (
                    <button
                      type="button"
                      onClick={() => handleWithdraw(notice.id)}
                      className="tn-panel-elevated px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg transition-colors"
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              </div>

              {previewingId === notice.id && (
                <div className="pt-3 border-t border-[var(--tn-border)]">
                  <p className="text-xs font-semibold text-[var(--tn-text-primary)] mb-2">
                    Match Preview ({previewMatches.length} registered product(s))
                  </p>
                  {previewMatches.length === 0 ? (
                    <p className="text-xs text-[var(--tn-text-muted)]">No registered products match this notice.</p>
                  ) : (
                    <div className="space-y-2">
                      {previewMatches.map(({ product, match }) => (
                        <div
                          key={product.id}
                          className="tn-panel-elevated p-3 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-[var(--tn-text-primary)]">{product.name}</span>{' '}
                            <span className="font-mono text-[var(--tn-text-muted)]">
                              ({product.modelNumber || 'N/A'} / {product.batchNumber || 'N/A'})
                            </span>
                            <p className="text-[var(--tn-text-secondary)] mt-0.5">{match.evidence}</p>
                          </div>
                          <MatchStatusSignal status={match.matchStatus} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && user?.role === 'admin' && (
        <div className="tn-panel rounded-xl p-6 overflow-x-auto">
          <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-4">
            User &amp; Role Management
          </h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
                <th className="py-2.5 pr-4 font-medium">User</th>
                <th className="py-2.5 pr-4 font-medium">Email / UID</th>
                <th className="py-2.5 pr-4 font-medium">Role</th>
                <th className="py-2.5 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tn-border)]">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 pr-4 font-medium text-[var(--tn-text-primary)]">{u.displayName}</td>
                  <td className="py-3 pr-4 font-mono text-[var(--tn-text-muted)]">{u.email || u.uid}</td>
                  <td className="py-3 pr-4">
                    <select
                      aria-label={`Role for ${u.displayName}`}
                      value={u.role}
                      onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                      className="tn-input px-2.5 py-1 rounded-md text-xs"
                    >
                      <option value="consumer">Consumer</option>
                      <option value="reviewer">Reviewer</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </td>
                  <td className="py-3 font-mono text-[var(--tn-text-muted)] tabular-nums">{u.createdAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="tn-panel rounded-xl p-6 overflow-x-auto">
          <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-4">
            Administrative Audit Log
          </h2>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)]">No audit events recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
                  <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                  <th className="py-2.5 pr-4 font-medium">Actor</th>
                  <th className="py-2.5 pr-4 font-medium">Action</th>
                  <th className="py-2.5 font-medium">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tn-border)]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 pr-4 font-mono text-[var(--tn-text-muted)] tabular-nums whitespace-nowrap">
                      {log.createdAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-3 pr-4 text-[var(--tn-text-secondary)] whitespace-nowrap">
                      {log.actorLabel || log.actorUid}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[var(--tn-text-primary)] whitespace-nowrap">{log.action}</td>
                    <td className="py-3 text-[var(--tn-text-secondary)]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </AppShell>
  );
}
