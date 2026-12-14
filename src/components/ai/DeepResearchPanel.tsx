import { useEffect, useState } from 'react';
import { BookmarkPlus, CheckCircle2, Microscope, Play, Square } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { saveAiWorkspaceRecord } from '../../lib/firestoreSync';
import { GeometricLoader } from '../StatePrimitives';

export function DeepResearchPanel() {
  const { user, apiFetch } = useAuth();
  const [topic, setTopic] = useState(
    'Compare EU Cyber Resilience Act (EU-CRA) SBOM disclosure requirements with India BIS CRS electronics safety rules for smart battery hubs in 2026.',
  );
  const [includeVisualization, setIncludeVisualization] = useState(true);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('idle');
  const [thoughts, setThoughts] = useState<string[]>([]);
  const [reportMarkdown, setReportMarkdown] = useState('');
  const [images, setImages] = useState<Array<{ dataUrl: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!interactionId || status !== 'in_progress') return;
    let active = true;
    const timer = window.setInterval(async () => {
      try {
        const res = await apiFetch<{
          status: string;
          error: string | null;
          thoughts: string[];
          reportMarkdown: string;
          images: Array<{ dataUrl: string }>;
        }>(`/api/ai/deep-research/${encodeURIComponent(interactionId)}`);
        if (!active) return;
        setThoughts(res.thoughts);
        if (res.reportMarkdown) setReportMarkdown(res.reportMarkdown);
        if (res.images.length > 0) setImages(res.images);
        setStatus(res.status);
        if (res.error) setError(String(res.error));
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Polling failed.');
        setStatus('failed');
      }
    }, 3500);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [apiFetch, interactionId, status]);

  const startResearch = async () => {
    if (!user || !topic.trim()) return;
    setError(null);
    setSavedMsg(null);
    setThoughts([]);
    setReportMarkdown('');
    setImages([]);
    setStatus('starting');
    try {
      const res = await apiFetch<{ interactionId: string; status: string }>('/api/ai/deep-research', {
        method: 'POST',
        body: JSON.stringify({ topic: topic.trim(), includeVisualization }),
      });
      setInteractionId(res.interactionId);
      setStatus(res.status || 'in_progress');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start Deep Research Agent.');
      setStatus('failed');
    }
  };

  const saveBrief = async () => {
    if (!reportMarkdown) return;
    await saveAiWorkspaceRecord(user, {
      recordType: 'deep_research',
      title: `Deep Research: ${topic.slice(0, 90)}`,
      summary: reportMarkdown.slice(0, 260),
      payload: { topic, thoughts, reportMarkdown },
    });
    setSavedMsg('Saved Deep Research brief to Cloud Vault.');
  };

  return (
    <div className="tn-panel p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Microscope className="w-5 h-5 text-[var(--tn-cyan)] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Autonomous Deep Research Agent (`deep-research-preview-04-2026`)
            </h3>
            <p className="text-xs text-[var(--tn-text-muted)]">
              Background multi-step regulatory &amp; supply intelligence investigation with transparent reasoning steps.
            </p>
          </div>
        </div>
        {status === 'in_progress' && (
          <button
            type="button"
            onClick={() => setStatus('cancelled')}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-700 hover:bg-slate-600 rounded-lg"
          >
            <Square className="w-3 h-3" aria-hidden="true" />
            Stop Polling
          </button>
        )}
      </div>

      {!user ? (
        <p className="text-sm text-[var(--tn-text-secondary)] py-6 text-center">
          Sign in or activate Demo Workspace to dispatch Deep Research investigations.
        </p>
      ) : (
        <div className="space-y-4">
          <textarea
            rows={3}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter a complex regulatory, recall forensics, or material sourcing research topic..."
            className="tn-input w-full px-3.5 py-2.5 text-sm"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--tn-text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={includeVisualization}
                onChange={(e) => setIncludeVisualization(e.target.checked)}
                className="rounded border-slate-600"
              />
              Enable autonomous visual charts (`visualization: auto`)
            </label>

            <button
              type="button"
              disabled={status === 'starting' || status === 'in_progress' || !topic.trim()}
              onClick={startResearch}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {status === 'in_progress' ? 'Investigating...' : 'Launch Deep Research'}
            </button>
          </div>

          {status === 'in_progress' && (
            <GeometricLoader
              variant="ai"
              label="Deep Research Agent Investigating"
              sublabel={`Interaction ${interactionId} · Polling autonomous search & synthesis steps...`}
            />
          )}

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs text-amber-300">
              {error}
            </div>
          )}

          {thoughts.length > 0 && (
            <div className="tn-panel-elevated rounded-xl p-4 space-y-2">
              <p className="font-mono text-[11px] uppercase text-[var(--tn-cyan)]">
                Research Trail &amp; Thinking Summaries ({thoughts.length})
              </p>
              <div className="max-h-36 overflow-y-auto space-y-1.5 text-xs text-[var(--tn-text-secondary)]">
                {thoughts.map((t, i) => (
                  <p key={i}>• {t}</p>
                ))}
              </div>
            </div>
          )}

          {reportMarkdown && (
            <div className="tn-panel-elevated rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                  Synthesized Research Dossier
                </h4>
                <button
                  type="button"
                  onClick={saveBrief}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Save Dossier
                </button>
              </div>
              {savedMsg && (
                <p className="inline-flex items-center gap-1 text-xs text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {savedMsg}
                </p>
              )}
              {images.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {images.map((img, i) => (
                    <img
                      key={i}
                      src={img.dataUrl}
                      alt={`Research chart ${i + 1}`}
                      className="rounded-lg border border-[var(--tn-border)] w-full object-contain max-h-64 bg-slate-950"
                    />
                  ))}
                </div>
              )}
              <div className="text-sm text-[var(--tn-text-primary)] whitespace-pre-wrap leading-relaxed max-h-[460px] overflow-y-auto pr-1">
                {reportMarkdown}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
