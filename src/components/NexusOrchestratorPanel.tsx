import React, { useState } from 'react';
import { Bot, CheckCircle2, Play, ShieldAlert, XCircle } from 'lucide-react';
import { GeometricLoader } from './StatePrimitives';
import type {
  NexusDecisionProposal,
  NexusOrchestrationResult,
  NexusProposalDomain,
} from '../types/tracenest';

export function NexusOrchestratorPanel({
  productId,
  productName,
  proposals,
  userRole,
  onOrchestrate,
  onDecideProposal,
}: {
  productId: string;
  productName: string;
  proposals: NexusDecisionProposal[];
  userRole: string;
  onOrchestrate: (input: {
    query: string;
    productId: string;
    draftProposalDomain?: NexusProposalDomain;
    useAiSynthesis?: boolean;
  }) => Promise<NexusOrchestrationResult>;
  onDecideProposal: (
    proposalId: string,
    decision: 'approved' | 'rejected',
    notes?: string,
  ) => Promise<void>;
}) {
  const [query, setQuery] = useState(
    'Trace single-source PM2.5 sensor exposure across BOM, ECO-2026-014, lab calibration, and CAPA-2026-011',
  );
  const [draftDomain, setDraftDomain] = useState<'' | NexusProposalDomain>('quality_capa');
  const [useAiSynthesis, setUseAiSynthesis] = useState(true);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<NexusOrchestrationResult | null>(null);
  const [busyProposalId, setBusyProposalId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await onOrchestrate({
        query: query.trim(),
        productId,
        draftProposalDomain: draftDomain || undefined,
        useAiSynthesis,
      });
      setResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'NEXUS orchestration failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleDecide = async (proposalId: string, decision: 'approved' | 'rejected') => {
    setBusyProposalId(proposalId);
    setErrorMsg(null);
    try {
      await onDecideProposal(
        proposalId,
        decision,
        decision === 'approved'
          ? 'Confirmed via NEXUS Decision Approval Center.'
          : 'Declined in NEXUS Decision Approval Center.',
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to record decision.');
    } finally {
      setBusyProposalId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="tn-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-[var(--tn-text-primary)]">
                NEXUS AI Brain — Graph-RAG Orchestrator
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Inspects linked Vault, BOM, Material, Lab Report, and CAPA records for{' '}
                <strong className="text-[var(--tn-text-primary)]">{productName}</strong>. Never auto-applies changes without human sign-off.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-[var(--tn-text-muted)]">
            Role: {userRole.toUpperCase()}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="nexus-query-input"
              className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1"
            >
              Cross-Domain Engineering &amp; Lifecycle Query
            </label>
            <textarea
              id="nexus-query-input"
              rows={2}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="tn-input w-full px-3 py-2 text-sm"
              placeholder="Ask NEXUS to trace suppliers, BOM risks, requirement gaps, or draft a governance proposal..."
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="nexus-proposal-domain"
                  className="text-xs font-medium text-[var(--tn-text-secondary)] whitespace-nowrap"
                >
                  Draft Proposal:
                </label>
                <select
                  id="nexus-proposal-domain"
                  value={draftDomain}
                  onChange={(e) => setDraftDomain(e.target.value as '' | NexusProposalDomain)}
                  className="tn-input px-2.5 py-1.5 text-xs"
                >
                  <option value="">Read-Only Graph Analysis</option>
                  <option value="quality_capa">Quality CAPA State Advancement</option>
                  <option value="bom_lifecycle">BOM Lifecycle Risk Resolution</option>
                  <option value="material_review">Material Review Promotion (Reviewer)</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--tn-text-secondary)]">
                <input
                  type="checkbox"
                  checked={useAiSynthesis}
                  onChange={(e) => setUseAiSynthesis(e.target.checked)}
                />
                Include Gemini synthesis
              </label>
            </div>

            <button
              type="submit"
              disabled={running || !query.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {running ? 'Running Graph-RAG…' : 'Run NEXUS Analysis'}
            </button>
          </div>
        </form>

        {running && (
          <GeometricLoader
            variant="ai"
            label="Traversing Cross-Domain GraphRAG"
            sublabel="Correlating BOM, lab reports, and CAPA proposals..."
          />
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {result && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--tn-text-primary)]">
                Synthesis Mode:{' '}
                <span className="font-mono text-blue-600 dark:text-cyan-300">{result.aiSynthesisStatus}</span>
              </span>
              <span className="text-xs font-mono text-[var(--tn-text-muted)] tabular-nums">
                {result.retrieval.matchedNodes.length} nodes · {result.retrieval.traversedEdges.length} edges
              </span>
            </div>

            {result.injectionBlocked && (
              <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Prompt-Injection Guardrail Triggered</p>
                  <p className="mt-0.5">{result.aiNarrative}</p>
                </div>
              </div>
            )}

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 space-y-1.5">
              <p className="text-sm text-[var(--tn-text-primary)] leading-relaxed">{result.aiNarrative}</p>
              <p className="text-xs text-[var(--tn-text-muted)]">{result.aiDisclaimer}</p>
            </div>

            <div>
              <p className="text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Grounded Record Citations ({result.retrieval.citations.length})
              </p>
              <div className="flex flex-wrap gap-2 text-xs font-mono text-[var(--tn-text-secondary)]">
                {result.retrieval.citations.map((cite) => (
                  <span
                    key={cite}
                    className="px-2 py-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded"
                  >
                    {cite}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Decision & Approval Center */}
      <div className="tn-panel p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[var(--tn-text-primary)]">
              Decision &amp; Approval Center
            </h3>
            <p className="text-xs text-[var(--tn-text-muted)]">
              AI-drafted state transitions remain quarantined in <span className="font-mono">pending_approval</span> until an authorized human confirms.
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--tn-text-secondary)] tabular-nums">
            {proposals.filter((p) => p.status === 'pending_approval').length} pending
          </span>
        </div>

        {proposals.length === 0 ? (
          <p className="text-sm text-[var(--tn-text-muted)] py-4">
            No decision proposals drafted for this product yet.
          </p>
        ) : (
          <div className="space-y-3">
            {proposals.map((prop) => {
              const isPending = prop.status === 'pending_approval';
              const needsReviewer =
                prop.permissionRequired === 'reviewer_or_admin' &&
                userRole !== 'reviewer' &&
                userRole !== 'admin';
              return (
                <div
                  key={prop.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 bg-slate-50/70 dark:bg-slate-900/60"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono text-[var(--tn-text-muted)]">
                        <span>{prop.proposalCode}</span>
                        <span>·</span>
                        <span>{prop.targetType}</span>
                        <span>·</span>
                        <span
                          className={
                            prop.status === 'approved_applied'
                              ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                              : prop.status === 'rejected'
                                ? 'text-red-700 dark:text-red-300 font-semibold'
                                : 'text-amber-700 dark:text-amber-300 font-semibold'
                          }
                        >
                          {prop.status}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[var(--tn-text-primary)] mt-1">{prop.title}</p>
                    </div>
                    <span className="text-xs text-[var(--tn-text-muted)] whitespace-nowrap">
                      Permission: <strong className="text-[var(--tn-text-primary)]">{prop.permissionRequired}</strong>
                    </span>
                  </div>

                  <p className="text-xs text-[var(--tn-text-secondary)]">{prop.rationale}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70">
                      <p className="font-medium text-[var(--tn-text-muted)] mb-1">Current State (Before)</p>
                      <pre className="font-mono text-[var(--tn-text-primary)] whitespace-pre-wrap">
                        {JSON.stringify(prop.originalValues)}
                      </pre>
                    </div>
                    <div className="p-2.5 rounded-lg border border-blue-500/30 bg-blue-500/10">
                      <p className="font-medium text-blue-700 dark:text-cyan-300 mb-1">Proposed State (After)</p>
                      <pre className="font-mono text-[var(--tn-text-primary)] whitespace-pre-wrap">
                        {JSON.stringify(prop.proposedValues)}
                      </pre>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-xs text-[var(--tn-text-muted)]">
                      Sources: <span className="font-mono">{prop.sourceRefs.join(', ')}</span>
                    </div>
                    {isPending ? (
                      <div className="flex items-center gap-2">
                        {needsReviewer && (
                          <span className="text-xs text-amber-700 dark:text-amber-300">
                            Requires Reviewer/Admin role
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={busyProposalId === prop.id || needsReviewer}
                          onClick={() => handleDecide(prop.id, 'approved')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Approve &amp; Apply
                        </button>
                        <button
                          type="button"
                          disabled={busyProposalId === prop.id}
                          onClick={() => handleDecide(prop.id, 'rejected')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg whitespace-nowrap"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--tn-text-secondary)]">
                        Reviewed by <span className="font-mono">{prop.reviewedByUid}</span>
                        {prop.reviewNotes ? ` — ${prop.reviewNotes}` : ''}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
