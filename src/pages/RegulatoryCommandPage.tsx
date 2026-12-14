import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitCompareArrows,
  Globe,
  Plus,
  Scale,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AnimatedCounter } from '../components/StatePrimitives';
import { useAuth } from '../context/AuthContext';
import { diffRegulationVersions, evaluateObligationStatus } from '../lib/apex';
import { safeExternalHref } from '../lib/security';
import {
  addRegulatoryVersionRecord,
  createRegulatoryDocumentRecord,
  createRegulatoryObligationRecord,
  fetchProducts,
  fetchRegulatoryDocuments,
  fetchRegulatoryObligations,
  fetchRegulatorySources,
  reviewRegulatoryDocumentRecord,
  runRegulatoryDraftAssessment,
  updateRegulatoryObligationRecord,
} from '../lib/dataService';
import {
  PRODUCT_CATEGORIES,
  type ProductCategory,
  type RegulatoryDocument,
  type RegulatoryDocumentStatus,
  type RegulatoryDraftAssessment,
  type RegulatoryObligationStatus,
} from '../types/tracenest';

const OBLIGATION_STATUS_OPTIONS: Array<{ value: RegulatoryObligationStatus; label: string }> = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'evidence_ready', label: 'Evidence Ready' },
  { value: 'approved', label: 'Approved' },
];

function RegStatusSignal({ status }: { status: RegulatoryDocumentStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Approved Reference
      </span>
    );
  }
  if (status === 'superseded') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--tn-text-muted)]">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Superseded
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Under Human Review
    </span>
  );
}

export function RegulatoryCommandPage() {
  const { user, apiFetch } = useAuth();
  const queryClient = useQueryClient();
  const isReviewerOrAdmin = user?.role === 'reviewer' || user?.role === 'admin';

  const [activeTab, setActiveTab] = useState<'regulations' | 'obligations' | 'sources'>('regulations');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [fromVersion, setFromVersion] = useState<string>('');
  const [toVersion, setToVersion] = useState<string>('');
  const [aiAssessment, setAiAssessment] = useState<RegulatoryDraftAssessment | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Reviewer create regulation form
  const [showNewRegForm, setShowNewRegForm] = useState(false);
  const [regCode, setRegCode] = useState('');
  const [regTitle, setRegTitle] = useState('');
  const [regSourceId, setRegSourceId] = useState('');
  const [regCategory, setRegCategory] = useState<ProductCategory>('Electronics');
  const [regVersion, setRegVersion] = useState('v1.0');
  const [regEffectiveDate, setRegEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [regSummary, setRegSummary] = useState('');
  const [regClauseText, setRegClauseText] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  // Reviewer append version form
  const [showAddVersionForm, setShowAddVersionForm] = useState(false);
  const [verNumber, setVerNumber] = useState('');
  const [verDate, setVerDate] = useState(new Date().toISOString().slice(0, 10));
  const [verSummary, setVerSummary] = useState('');
  const [verClauses, setVerClauses] = useState('');
  const [verError, setVerError] = useState<string | null>(null);

  // Obligation form & inline edits
  const [obDocId, setObDocId] = useState('');
  const [obTitle, setObTitle] = useState('');
  const [obCategory, setObCategory] = useState<ProductCategory>('Electronics');
  const [obDueDate, setObDueDate] = useState('2027-01-31');
  const [obAssignee, setObAssignee] = useState('');
  const [obNotes, setObNotes] = useState('');
  const [obError, setObError] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const sourcesQuery = useQuery({
    queryKey: ['regulatory-sources'],
    queryFn: () => fetchRegulatorySources(apiFetch),
  });

  const docsQuery = useQuery({
    queryKey: ['regulatory-documents', user?.uid, user?.role],
    queryFn: () => fetchRegulatoryDocuments(user, apiFetch),
    enabled: Boolean(user),
  });

  const obligationsQuery = useQuery({
    queryKey: ['regulatory-obligations', user?.uid],
    queryFn: () => fetchRegulatoryObligations(user!, apiFetch),
    enabled: Boolean(user),
  });

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const sources = sourcesQuery.data || [];
  const docs = docsQuery.data || [];
  const obligations = obligationsQuery.data || [];
  const products = productsQuery.data || [];

  useEffect(() => {
    if (sources.length > 0 && !regSourceId) {
      setRegSourceId(sources[0].id);
    }
  }, [sources, regSourceId]);

  useEffect(() => {
    if (docs.length > 0 && (!selectedDocId || !docs.some((d) => d.id === selectedDocId))) {
      setSelectedDocId(docs[0].id);
    }
    if (docs.length > 0 && !obDocId) {
      setObDocId(docs[0].id);
    }
  }, [docs, selectedDocId, obDocId]);

  const activeDoc: RegulatoryDocument | undefined = useMemo(
    () => docs.find((d) => d.id === selectedDocId),
    [docs, selectedDocId],
  );

  useEffect(() => {
    if (!activeDoc) return;
    const versions = activeDoc.versions;
    if (versions.length >= 2) {
      setFromVersion(versions[versions.length - 2].versionNumber);
      setToVersion(versions[versions.length - 1].versionNumber);
    } else if (versions.length === 1) {
      setFromVersion(versions[0].versionNumber);
      setToVersion(versions[0].versionNumber);
    }
    setAiAssessment(null);
    setAiError(null);
  }, [activeDoc?.id, activeDoc?.versions.length]);

  const diffLines = useMemo(() => {
    if (!activeDoc) return [];
    const older = activeDoc.versions.find((v) => v.versionNumber === fromVersion);
    const newer = activeDoc.versions.find((v) => v.versionNumber === toVersion);
    if (!older || !newer) return [];
    return diffRegulationVersions(older.clauseText, newer.clauseText);
  }, [activeDoc, fromVersion, toVersion]);

  const stats = useMemo(() => {
    const overdueCount = obligations.filter(
      (o) => evaluateObligationStatus(o.dueDate, o.status).isOverdue,
    ).length;
    const readyCount = obligations.filter(
      (o) => o.status === 'evidence_ready' || o.status === 'approved',
    ).length;
    const approvedDocs = docs.filter((d) => d.status === 'approved').length;
    return {
      totalDocs: docs.length,
      approvedDocs,
      totalObligations: obligations.length,
      overdueCount,
      readyCount,
    };
  }, [docs, obligations]);

  const createRegMutation = useMutation({
    mutationFn: () => {
      const src = sources.find((s) => s.id === regSourceId);
      if (!src) throw new Error('Select a regulatory authority source.');
      if (!regCode.trim() || !regTitle.trim() || !regClauseText.trim()) {
        throw new Error('Regulation code, title, and clause text are required.');
      }
      return createRegulatoryDocumentRecord(
        user!,
        {
          regCode: regCode.trim(),
          title: regTitle.trim(),
          sourceId: src.id,
          sourceName: src.name,
          jurisdiction: src.jurisdiction,
          applicableCategories: [regCategory],
          versionNumber: regVersion.trim() || 'v1.0',
          effectiveDate: regEffectiveDate,
          summary: regSummary.trim() || 'Initial regulatory baseline.',
          clauseText: regClauseText.trim(),
        },
        apiFetch,
      );
    },
    onSuccess: (created) => {
      setRegError(null);
      setShowNewRegForm(false);
      setRegCode('');
      setRegTitle('');
      setRegSummary('');
      setRegClauseText('');
      setSelectedDocId(created.id);
      queryClient.invalidateQueries({ queryKey: ['regulatory-documents'] });
    },
    onError: (err) => {
      setRegError(err instanceof Error ? err.message : 'Unable to create regulatory document.');
    },
  });

  const addVersionMutation = useMutation({
    mutationFn: () => {
      if (!activeDoc) throw new Error('No regulation selected.');
      if (!verNumber.trim() || !verClauses.trim()) {
        throw new Error('Version label and clause text are required.');
      }
      return addRegulatoryVersionRecord(
        user!,
        activeDoc,
        {
          versionNumber: verNumber.trim(),
          effectiveDate: verDate,
          summary: verSummary.trim() || 'Updated regulatory revision.',
          clauseText: verClauses.trim(),
        },
        apiFetch,
      );
    },
    onSuccess: () => {
      setVerError(null);
      setShowAddVersionForm(false);
      setVerNumber('');
      setVerSummary('');
      setVerClauses('');
      queryClient.invalidateQueries({ queryKey: ['regulatory-documents'] });
    },
    onError: (err) => {
      setVerError(err instanceof Error ? err.message : 'Unable to add version.');
    },
  });

  const reviewDocMutation = useMutation({
    mutationFn: (status: 'approved' | 'superseded' | 'under_review') =>
      reviewRegulatoryDocumentRecord(user!, activeDoc!, status, apiFetch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regulatory-documents'] });
    },
  });

  const createObMutation = useMutation({
    mutationFn: () => {
      const targetDoc = docs.find((d) => d.id === obDocId);
      if (!targetDoc) throw new Error('Select a regulatory document.');
      if (!obTitle.trim()) throw new Error('Enter an obligation title.');
      return createRegulatoryObligationRecord(
        user!,
        {
          documentId: targetDoc.id,
          regCode: targetDoc.regCode,
          title: obTitle.trim(),
          category: obCategory,
          dueDate: obDueDate,
          evidenceNotes: obNotes.trim(),
          assigneeLabel: obAssignee.trim() || undefined,
        },
        apiFetch,
      );
    },
    onSuccess: () => {
      setObError(null);
      setObTitle('');
      setObNotes('');
      setObAssignee('');
      queryClient.invalidateQueries({ queryKey: ['regulatory-obligations'] });
    },
    onError: (err) => {
      setObError(err instanceof Error ? err.message : 'Failed to create obligation.');
    },
  });

  const updateObMutation = useMutation({
    mutationFn: (vars: { id: string; status?: RegulatoryObligationStatus; evidenceNotes?: string }) =>
      updateRegulatoryObligationRecord(
        user!,
        vars.id,
        {
          status: vars.status,
          evidenceNotes: vars.evidenceNotes,
        },
        apiFetch,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regulatory-obligations'] });
    },
  });

  const aiAssessMutation = useMutation({
    mutationFn: () => runRegulatoryDraftAssessment(activeDoc!.id, products, apiFetch),
    onSuccess: (res) => {
      setAiError(null);
      setAiAssessment(res);
    },
    onError: (err) => {
      setAiError(err instanceof Error ? err.message : 'Unable to run AI draft assessment.');
    },
  });

  return (
    <AppShell
      title="Regulatory Command"
      breadcrumb="TRACENEST / Regulatory Intelligence"
      primaryAction={
        isReviewerOrAdmin ? (
          <button
            type="button"
            onClick={() => {
              setActiveTab('regulations');
              setShowNewRegForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            {showNewRegForm ? 'Close Form' : 'New Regulation'}
          </button>
        ) : undefined
      }
    >
      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="tn-panel rounded-xl p-4">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Monitored Regulations</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            <AnimatedCounter value={stats.approvedDocs} /> / <AnimatedCounter value={stats.totalDocs} />
          </p>
        </div>
        <div className="tn-panel rounded-xl p-4">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Tracked Obligations</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            <AnimatedCounter value={stats.totalObligations} />
          </p>
        </div>
        <div className="tn-panel rounded-xl p-4">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Overdue Deadlines</p>
          <p className="font-display text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
            <AnimatedCounter value={stats.overdueCount} />
          </p>
        </div>
        <div className="tn-panel rounded-xl p-4">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Evidence Ready / Approved</p>
          <p className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            <AnimatedCounter value={stats.readyCount} />
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('regulations')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
            activeTab === 'regulations'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
          }`}
        >
          <Scale className="w-3.5 h-3.5" aria-hidden="true" />
          Regulations &amp; Version Diff
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('obligations')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
            activeTab === 'obligations'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
          Obligations &amp; Compliance Calendar
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sources')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
            activeTab === 'sources'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
          }`}
        >
          <Globe className="w-3.5 h-3.5" aria-hidden="true" />
          Jurisdiction Sources ({sources.length})
        </button>
      </div>

      {/* TAB 1: Regulations, Version Comparison & AI Draft Assessment */}
      {activeTab === 'regulations' && (
        <div className="space-y-6">
          {showNewRegForm && isReviewerOrAdmin && (
            <section className="tn-panel rounded-xl p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Register New Regulatory Document (Enters Human Review)
              </h2>
              {regError && (
                <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                  {regError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label htmlFor="reg-code" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                    Regulation Code *
                  </label>
                  <input
                    id="reg-code"
                    type="text"
                    value={regCode}
                    onChange={(e) => setRegCode(e.target.value)}
                    placeholder="e.g., REG-IN-BIS-2027-01"
                    className="w-full px-3 py-2 font-mono tn-input rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="reg-title" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                    Document Title *
                  </label>
                  <input
                    id="reg-title"
                    type="text"
                    value={regTitle}
                    onChange={(e) => setRegTitle(e.target.value)}
                    placeholder="e.g., Smart Appliance Firmware Disclosure Requirement"
                    className="w-full px-3 py-2 tn-input rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="reg-source" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                    Authority Source
                  </label>
                  <select
                    id="reg-source"
                    value={regSourceId}
                    onChange={(e) => setRegSourceId(e.target.value)}
                    className="w-full px-3 py-2 tn-input rounded-lg"
                  >
                    {sources.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shortCode} · {s.jurisdiction}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-cat" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                    Primary Product Category
                  </label>
                  <select
                    id="reg-cat"
                    value={regCategory}
                    onChange={(e) => setRegCategory(e.target.value as ProductCategory)}
                    className="w-full px-3 py-2 tn-input rounded-lg"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="reg-ver" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                      Version
                    </label>
                    <input
                      id="reg-ver"
                      type="text"
                      value={regVersion}
                      onChange={(e) => setRegVersion(e.target.value)}
                      className="w-full px-2.5 py-2 font-mono tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-eff" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                      Effective Date
                    </label>
                    <input
                      id="reg-eff"
                      type="date"
                      value={regEffectiveDate}
                      onChange={(e) => setRegEffectiveDate(e.target.value)}
                      className="w-full px-2.5 py-2 tn-input rounded-lg"
                    />
                  </div>
                </div>
              </div>
              <div className="text-xs">
                <label htmlFor="reg-summary" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                  Summary
                </label>
                <input
                  id="reg-summary"
                  type="text"
                  value={regSummary}
                  onChange={(e) => setRegSummary(e.target.value)}
                  placeholder="Concise summary of applicability and changes..."
                  className="w-full px-3 py-2 tn-input rounded-lg"
                />
              </div>
              <div className="text-xs">
                <label htmlFor="reg-clauses" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                  Structured Clause Lines (one clause per line for deterministic diffing) *
                </label>
                <textarea
                  id="reg-clauses"
                  rows={4}
                  value={regClauseText}
                  onChange={(e) => setRegClauseText(e.target.value)}
                  placeholder={'Clause 1: ...\nClause 2: ...'}
                  className="w-full px-3 py-2 font-mono tn-input rounded-lg"
                />
              </div>
              <button
                type="button"
                disabled={createRegMutation.isPending}
                onClick={() => createRegMutation.mutate()}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
              >
                {createRegMutation.isPending ? 'Submitting...' : 'Create Draft Regulation'}
              </button>
            </section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Regulation Selector */}
            <aside className="lg:col-span-4 space-y-3">
              <h2 className="text-xs font-semibold text-[var(--tn-text-muted)] uppercase tracking-wider px-1">
                Regulatory Registry
              </h2>
              {docs.map((doc) => {
                const active = doc.id === activeDoc?.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'tn-panel-interactive text-[var(--tn-text-primary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-mono">{doc.regCode}</span>
                      <span className={active ? 'text-blue-100 font-mono' : 'text-[var(--tn-text-muted)] font-mono'}>
                        {doc.currentVersion} · {doc.jurisdiction}
                      </span>
                    </div>
                    <p className="font-display text-sm font-semibold mb-2">{doc.title}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className={active ? 'text-blue-100' : 'text-[var(--tn-text-secondary)]'}>
                        {doc.applicableCategories.join(', ')}
                      </span>
                      <span className={active ? 'text-white' : 'text-[var(--tn-text-muted)]'}>
                        {doc.versions.length} rev(s)
                      </span>
                    </div>
                  </button>
                );
              })}
            </aside>

            {/* Right: Active Regulation Version Diff, AI Draft Assessment & Reviewer Sign-Off */}
            {activeDoc && (
              <div className="lg:col-span-8 space-y-6">
                <section className="tn-panel rounded-xl p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-[var(--tn-text-muted)] mb-1">
                        {activeDoc.sourceName} ({activeDoc.jurisdiction}) ·{' '}
                        <span className="font-mono">{activeDoc.regCode}</span>
                      </p>
                      <h2 className="font-display text-xl font-bold text-[var(--tn-text-primary)]">
                        {activeDoc.title}
                      </h2>
                    </div>
                    <RegStatusSignal status={activeDoc.status} />
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--tn-text-secondary)] pt-2 border-t border-[var(--tn-border)]">
                    <span>
                      <strong className="text-[var(--tn-text-primary)]">Categories:</strong>{' '}
                      {activeDoc.applicableCategories.join(', ')}
                    </span>
                    <span className="font-mono tabular-nums">
                      <strong className="font-sans text-[var(--tn-text-primary)]">Current Version:</strong>{' '}
                      {activeDoc.currentVersion}
                    </span>
                  </div>

                  {isReviewerOrAdmin ? (
                    <div className="pt-4 border-t border-[var(--tn-border)] flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={reviewDocMutation.isPending}
                        onClick={() => reviewDocMutation.mutate('approved')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap transition-colors"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        Approve Regulation
                      </button>
                      <button
                        type="button"
                        disabled={reviewDocMutation.isPending}
                        onClick={() => reviewDocMutation.mutate('superseded')}
                        className="px-3.5 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-[var(--tn-border-strong)] rounded-lg whitespace-nowrap transition-colors"
                      >
                        Mark Superseded
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddVersionForm((v) => !v)}
                        className="px-3.5 py-1.5 text-xs font-medium text-blue-700 dark:text-cyan-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 rounded-lg whitespace-nowrap transition-colors"
                      >
                        {showAddVersionForm ? 'Cancel New Version' : 'Append Revision'}
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--tn-text-muted)] pt-2 border-t border-[var(--tn-border)]">
                      Only qualified compliance reviewers and platform administrators may create revisions or approve regulatory records.
                    </p>
                  )}

                  {showAddVersionForm && isReviewerOrAdmin && (
                    <div className="p-4 rounded-lg tn-panel-elevated space-y-3 text-xs">
                      <p className="font-semibold text-[var(--tn-text-primary)]">Append Regulatory Version</p>
                      {verError && (
                        <p role="alert" className="text-red-600 dark:text-red-400">
                          {verError}
                        </p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={verNumber}
                          onChange={(e) => setVerNumber(e.target.value)}
                          placeholder="Version (e.g. v3.0)"
                          aria-label="Revision version number"
                          className="px-2.5 py-1.5 font-mono tn-input rounded-md"
                        />
                        <input
                          type="date"
                          value={verDate}
                          onChange={(e) => setVerDate(e.target.value)}
                          aria-label="Revision effective date"
                          className="px-2.5 py-1.5 tn-input rounded-md"
                        />
                        <input
                          type="text"
                          value={verSummary}
                          onChange={(e) => setVerSummary(e.target.value)}
                          placeholder="Revision summary"
                          aria-label="Revision summary"
                          className="px-2.5 py-1.5 tn-input rounded-md"
                        />
                      </div>
                      <textarea
                        rows={4}
                        value={verClauses}
                        onChange={(e) => setVerClauses(e.target.value)}
                        placeholder="Updated full clause text (one clause per line)..."
                        aria-label="Revision clause text"
                        className="w-full px-2.5 py-1.5 font-mono tn-input rounded-md"
                      />
                      <button
                        type="button"
                        disabled={addVersionMutation.isPending}
                        onClick={() => addVersionMutation.mutate()}
                        className="px-3.5 py-1.5 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap transition-colors"
                      >
                        {addVersionMutation.isPending ? 'Saving...' : 'Save Revision for Review'}
                      </button>
                    </div>
                  )}
                </section>

                {/* Deterministic Clause Version Diff */}
                <section className="tn-panel rounded-xl p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <GitCompareArrows className="w-4 h-4 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
                      <div>
                        <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                          Regulation Version Comparison
                        </h3>
                        <p className="text-xs text-[var(--tn-text-muted)]">
                          Deterministic line-by-line clause diff across recorded revisions.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <label htmlFor="diff-from" className="sr-only">
                        Compare from version
                      </label>
                      <select
                        id="diff-from"
                        value={fromVersion}
                        onChange={(e) => setFromVersion(e.target.value)}
                        className="px-2.5 py-1.5 font-mono tn-input rounded-md"
                      >
                        {activeDoc.versions.map((v) => (
                          <option key={v.versionNumber} value={v.versionNumber}>
                            From {v.versionNumber}
                          </option>
                        ))}
                      </select>
                      <span className="text-[var(--tn-text-muted)]">to</span>
                      <label htmlFor="diff-to" className="sr-only">
                        Compare to version
                      </label>
                      <select
                        id="diff-to"
                        value={toVersion}
                        onChange={(e) => setToVersion(e.target.value)}
                        className="px-2.5 py-1.5 font-mono tn-input rounded-md"
                      >
                        {activeDoc.versions.map((v) => (
                          <option key={v.versionNumber} value={v.versionNumber}>
                            To {v.versionNumber}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="border border-[var(--tn-border)] rounded-lg divide-y divide-[var(--tn-border)] font-mono text-xs overflow-x-auto">
                    {diffLines.map((line, idx) => (
                      <div
                        key={idx}
                        className={`px-3 py-2 flex items-start gap-2 ${
                          line.type === 'added'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : line.type === 'removed'
                              ? 'bg-red-500/10 text-red-700 dark:text-red-300'
                              : 'tn-panel-elevated text-[var(--tn-text-secondary)]'
                        }`}
                      >
                        <span className="w-4 shrink-0 font-bold select-none">
                          {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                        </span>
                        <span className="leading-relaxed">{line.text}</span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Gemini AI Draft Applicability Assessment */}
                <section className="tn-panel rounded-xl p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
                      <div>
                        <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                          AI Draft Applicability Assessment
                        </h3>
                        <p className="text-xs text-[var(--tn-text-muted)]">
                          Evaluates your authorized Vault products against these clauses as a draft for qualified human review.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={aiAssessMutation.isPending}
                      onClick={() => aiAssessMutation.mutate()}
                      className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                    >
                      {aiAssessMutation.isPending ? 'Generating Draft...' : 'Run Draft Assessment'}
                    </button>
                  </div>

                  {aiError && (
                    <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                      {aiError}
                    </div>
                  )}

                  {aiAssessment && (
                    <div className="p-4 rounded-lg tn-panel-elevated space-y-3 text-xs">
                      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-semibold">
                        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        AI Draft — Requires Qualified Human Review (Not Legal Certification)
                      </div>
                      <p className="text-[var(--tn-text-primary)] leading-relaxed">{aiAssessment.applicabilitySummary}</p>
                      {aiAssessment.keyObligations.length > 0 && (
                        <div>
                          <p className="font-semibold text-[var(--tn-text-primary)] mb-1">Key Draft Obligations</p>
                          <ul className="list-disc pl-4 space-y-1 text-[var(--tn-text-secondary)]">
                            {aiAssessment.keyObligations.map((ob, i) => (
                              <li key={i}>{ob}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {aiAssessment.missingEvidenceWarnings.length > 0 && (
                        <div>
                          <p className="font-semibold text-[var(--tn-text-primary)] mb-1">Missing Evidence / Identifiers</p>
                          <ul className="list-disc pl-4 space-y-1 text-amber-700 dark:text-amber-300">
                            {aiAssessment.missingEvidenceWarnings.map((w, i) => (
                              <li key={i}>{w}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Obligations & Compliance Calendar */}
      {activeTab === 'obligations' && (
        <div className="space-y-6">
          <section className="tn-panel rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Add Compliance Obligation
            </h2>
            {obError && (
              <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                {obError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label htmlFor="ob-doc" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                  Regulation
                </label>
                <select
                  id="ob-doc"
                  value={obDocId}
                  onChange={(e) => setObDocId(e.target.value)}
                  className="w-full px-2.5 py-2 tn-input rounded-lg"
                >
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.regCode}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ob-cat" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                  Product Category
                </label>
                <select
                  id="ob-cat"
                  value={obCategory}
                  onChange={(e) => setObCategory(e.target.value as ProductCategory)}
                  className="w-full px-2.5 py-2 tn-input rounded-lg"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ob-due" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                  Target Due Date
                </label>
                <input
                  id="ob-due"
                  type="date"
                  value={obDueDate}
                  onChange={(e) => setObDueDate(e.target.value)}
                  className="w-full px-2.5 py-2 tn-input rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ob-assignee" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                  Reviewer / Owner
                </label>
                <input
                  id="ob-assignee"
                  type="text"
                  value={obAssignee}
                  onChange={(e) => setObAssignee(e.target.value)}
                  placeholder="e.g., Product Security Lead"
                  className="w-full px-2.5 py-2 tn-input rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label htmlFor="ob-title" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                  Obligation Action Item *
                </label>
                <input
                  id="ob-title"
                  type="text"
                  value={obTitle}
                  onChange={(e) => setObTitle(e.target.value)}
                  placeholder="e.g., Attach CycloneDX SBOM & confirm 5-year update disclosure"
                  className="w-full px-3 py-2 tn-input rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ob-notes" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                  Initial Evidence Notes
                </label>
                <input
                  id="ob-notes"
                  type="text"
                  value={obNotes}
                  onChange={(e) => setObNotes(e.target.value)}
                  placeholder="Optional evidence reference..."
                  className="w-full px-3 py-2 tn-input rounded-lg"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={createObMutation.isPending}
              onClick={() => createObMutation.mutate()}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
            >
              {createObMutation.isPending ? 'Adding...' : 'Add to Compliance Calendar'}
            </button>
          </section>

          <section className="tn-panel rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Compliance Calendar &amp; Obligation Status
            </h2>
            {obligations.length === 0 ? (
              <p className="text-sm text-[var(--tn-text-muted)]">No compliance obligations scheduled yet.</p>
            ) : (
              <div className="space-y-3">
                {obligations.map((ob) => {
                  const evalResult = evaluateObligationStatus(ob.dueDate, ob.status);
                  const noteVal = noteDrafts[ob.id] ?? ob.evidenceNotes;

                  return (
                    <div
                      key={ob.id}
                      className="p-4 rounded-xl tn-panel-elevated space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs text-[var(--tn-text-muted)]">
                            {ob.regCode} · {ob.category}
                            {ob.assigneeLabel ? ` · Owner: ${ob.assigneeLabel}` : ''}
                          </p>
                          <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                            {ob.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`font-mono text-xs tabular-nums font-medium ${
                              evalResult.isOverdue
                                ? 'text-red-600 dark:text-red-400'
                                : evalResult.effectiveStatus === 'approved'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-[var(--tn-text-secondary)]'
                            }`}
                          >
                            {ob.dueDate} · {evalResult.label}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                        <div className="sm:col-span-3">
                          <label htmlFor={`ob-st-${ob.id}`} className="sr-only">
                            Obligation status
                          </label>
                          <select
                            id={`ob-st-${ob.id}`}
                            value={ob.status}
                            onChange={(e) =>
                              updateObMutation.mutate({
                                id: ob.id,
                                status: e.target.value as RegulatoryObligationStatus,
                              })
                            }
                            className="w-full px-2.5 py-1.5 tn-input rounded-md"
                          >
                            {OBLIGATION_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-7">
                          <input
                            type="text"
                            value={noteVal}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [ob.id]: e.target.value }))
                            }
                            aria-label="Evidence notes"
                            placeholder="Record supporting evidence or review note..."
                            className="w-full px-2.5 py-1.5 tn-input rounded-md"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <button
                            type="button"
                            disabled={updateObMutation.isPending}
                            onClick={() =>
                              updateObMutation.mutate({
                                id: ob.id,
                                evidenceNotes: noteVal,
                              })
                            }
                            className="w-full px-3 py-1.5 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap transition-colors"
                          >
                            Save Note
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: Official Regulatory Sources */}
      {activeTab === 'sources' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {sources.map((src) => (
            <div key={src.id} className="tn-panel rounded-xl p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-semibold text-blue-600 dark:text-cyan-400">{src.shortCode}</span>
                <span className="text-[var(--tn-text-muted)]">{src.jurisdiction}</span>
              </div>
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">{src.name}</h2>
              <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">{src.coverageNotes}</p>
              {safeExternalHref(src.officialUrl) && (
                <a
                  href={safeExternalHref(src.officialUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline pt-1"
                >
                  Official Portal
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
