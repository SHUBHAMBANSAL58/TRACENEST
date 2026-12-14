import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bot, ExternalLink } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GeometricLoader } from '../components/StatePrimitives';
import { NoticeVerificationSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import { fetchPublishedAndAuthorizedNotices } from '../lib/dataService';
import { safeExternalHref } from '../lib/security';
import type { AIExplanationResult } from '../types/tracenest';

export function NoticeDetailsPage() {
  const { id } = useParams();
  const { user, apiFetch } = useAuth();
  const [explanation, setExplanation] = useState<AIExplanationResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
  });

  const notice = noticesQuery.data?.find((n) => n.id === id);

  const requestExplanation = async () => {
    if (!notice) return;
    setAiError(null);
    setAiLoading(true);
    try {
      const res = await apiFetch<{ explanation: AIExplanationResult }>('/api/ai/explain-notice', {
        method: 'POST',
        body: JSON.stringify({ noticeId: notice.id, notice }),
      });
      setExplanation(res.explanation);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to explain notice.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <AppShell
      title={notice ? notice.noticeCode : 'Recall Notice Details'}
      breadcrumb={`TRACENEST / Recall Radar / ${notice?.noticeCode || 'Notice'}`}
    >
      <Link
        to="/radar"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] mb-6"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        Back to Recall Radar
      </Link>

      {noticesQuery.isLoading ? (
        <div className="tn-panel rounded-xl p-8">
          <GeometricLoader label="Loading verified recall notice..." />
        </div>
      ) : !notice ? (
        <div className="tn-panel rounded-xl p-8 text-center">
          <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)] mb-2">
            Notice not found or unpublished
          </h2>
          <p className="text-sm text-[var(--tn-text-secondary)]">
            Only verified, published notices are visible in Recall Radar.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-6">
            <article className="tn-panel rounded-xl p-6 space-y-5">
              <NoticeVerificationSignal
                status={notice.status}
                verificationStatus={notice.verificationStatus}
                isSeedData={notice.isSeedData}
              />

              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--tn-text-primary)] mb-2">
                  {notice.title}
                </h2>
                <p className="text-sm text-[var(--tn-text-secondary)]">
                  {notice.brand} · {notice.productName} · {notice.category}
                </p>
              </div>

              <div className="pt-4 border-t border-[var(--tn-border)] space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--tn-text-muted)] mb-1.5">
                    Official Description
                  </h3>
                  <p className="text-sm text-[var(--tn-text-primary)] leading-relaxed">{notice.officialDescription}</p>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[var(--tn-text-muted)] mb-1.5">
                    Recommended Consumer Action (From Source)
                  </h3>
                  <p className="text-sm text-[var(--tn-text-primary)] tn-panel-elevated rounded-lg p-4 leading-relaxed">
                    {notice.recommendedAction}
                  </p>
                </div>

                {notice.evidenceNotes && (
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--tn-text-muted)] mb-1.5">
                      Verification &amp; Evidence Notes
                    </h3>
                    <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">{notice.evidenceNotes}</p>
                  </div>
                )}
              </div>

              <dl className="pt-4 border-t border-[var(--tn-border)] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <dt className="text-[var(--tn-text-muted)] mb-1">Affected Model Numbers</dt>
                  <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">
                    {notice.affectedModels.join(', ') || 'None specified'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--tn-text-muted)] mb-1">Affected Batch / Lot Numbers</dt>
                  <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">
                    {notice.affectedBatches.join(', ') || 'None specified'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--tn-text-muted)] mb-1">Affected Serial Ranges</dt>
                  <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">
                    {notice.affectedSerialRanges.join(', ') || 'None specified'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--tn-text-muted)] mb-1">Issuing Authority</dt>
                  <dd className="text-[var(--tn-text-primary)]">{notice.issuingAuthority}</dd>
                </div>
                <div>
                  <dt className="text-[var(--tn-text-muted)] mb-1">Publication Date</dt>
                  <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">{notice.publicationDate}</dd>
                </div>
                <div>
                  <dt className="text-[var(--tn-text-muted)] mb-1">Last Reviewed</dt>
                  <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">
                    {notice.lastReviewedAt ? notice.lastReviewedAt.slice(0, 10) : 'Pending'}
                  </dd>
                </div>
              </dl>

              <div className="pt-4 border-t border-[var(--tn-border)]">
                {safeExternalHref(notice.sourceUrl) && (
                  <a
                    href={safeExternalHref(notice.sourceUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                  >
                    Open Original Official Source
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          </div>

          {/* Right: AI Notice Explainer */}
          <aside className="lg:col-span-5">
            <div className="tn-panel rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-sky-600 dark:text-cyan-400" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  AI Notice Explainer
                </h2>
              </div>
              <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">
                Generates a plain-language breakdown strictly grounded in this notice record and linked source. It never invents batches or severities.
              </p>

              <button
                type="button"
                disabled={aiLoading}
                onClick={requestExplanation}
                className="w-full py-2.5 px-4 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-60"
              >
                {aiLoading ? 'Generating Grounded Explanation...' : 'Explain This Notice Simply'}
              </button>

              {aiLoading && (
                <GeometricLoader variant="ai" label="Grounding explanation strictly in verified notice..." />
              )}

              {aiError && (
                <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                  {aiError}
                </div>
              )}

              {explanation && (
                <div className="pt-4 border-t border-[var(--tn-border)] space-y-4 text-xs leading-relaxed">
                  <div>
                    <h3 className="font-semibold text-[var(--tn-text-primary)] mb-1">What happened?</h3>
                    <p className="text-[var(--tn-text-secondary)]">{explanation.whatHappened}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[var(--tn-text-primary)] mb-1">Which products are affected?</h3>
                    <p className="text-[var(--tn-text-secondary)]">{explanation.affectedProducts}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[var(--tn-text-primary)] mb-1">Identifiers to check</h3>
                    <ul className="list-disc pl-4 font-mono text-[var(--tn-text-primary)] space-y-0.5">
                      {explanation.identifiersToCheck.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[var(--tn-text-primary)] mb-1">Recommended action</h3>
                    <p className="text-[var(--tn-text-secondary)]">{explanation.recommendedAction}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[var(--tn-text-primary)] mb-1">Original source</h3>
                    <p className="text-[var(--tn-text-muted)] break-words">{explanation.originalSource}</p>
                  </div>
                  <div className="p-3 rounded-lg tn-panel-elevated text-[var(--tn-text-secondary)]">
                    <span className="font-semibold text-[var(--tn-text-primary)]">Coverage &amp; Uncertainty: </span>
                    {explanation.uncertaintyNote}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
