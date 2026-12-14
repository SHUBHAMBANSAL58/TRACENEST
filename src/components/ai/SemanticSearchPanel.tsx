import { useState } from 'react';
import { BookmarkPlus, CheckCircle2, Search, Sparkles, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { saveAiWorkspaceRecord } from '../../lib/firestoreSync';
import type { Product, RecallNotice } from '../../types/tracenest';
import { GeometricLoader } from '../StatePrimitives';

export function SemanticSearchPanel({
  products,
  notices,
}: {
  products: Product[];
  notices: RecallNotice[];
}) {
  const { user, apiFetch } = useAuth();
  const [queryText, setQueryText] = useState('lithium battery overheating thermal USB-C recall');
  const [queryMedia, setQueryMedia] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<
    Array<{ id: string; title: string; subtitle: string; category: string; similarityScore: number }>
  >([]);
  const [dims, setDims] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      setQueryMedia({
        base64: raw.split(',')[1] || '',
        mimeType: file.type,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const runSearch = async () => {
    if (!user) return;
    setError(null);
    setSavedMsg(null);
    setSearching(true);
    try {
      const candidates = [
        ...products.map((p) => ({
          id: `product:${p.id}`,
          title: `${p.brand} ${p.name}`,
          subtitle: `Vault Asset · Model ${p.modelNumber || 'N/A'} · ${p.highestMatchStatus}`,
          category: p.category,
          textToEmbed: `Product ${p.name} by ${p.brand}. Category ${p.category}. Model ${p.modelNumber || ''}. Batch ${p.batchNumber || ''}. Notes: ${p.notes || ''}`,
        })),
        ...notices.map((n) => ({
          id: `notice:${n.id}`,
          title: `${n.noticeCode} · ${n.title}`,
          subtitle: `${n.brand} · ${n.issuingAuthority}`,
          category: n.category,
          textToEmbed: `Safety Notice ${n.noticeCode} ${n.title} for ${n.productName} by ${n.brand}. Models: ${n.affectedModels.join(', ')}. ${n.officialDescription}`,
        })),
      ].slice(0, 32);

      if (candidates.length === 0) {
        throw new Error('Add at least one Vault product or wait for safety notices to load.');
      }

      const res = await apiFetch<{
        dimensions: number;
        matches: Array<{ id: string; title: string; subtitle: string; category: string; similarityScore: number }>;
      }>('/api/ai/semantic-search', {
        method: 'POST',
        body: JSON.stringify({
          queryText: queryText.trim() || undefined,
          queryMediaBase64: queryMedia?.base64,
          queryMediaMimeType: queryMedia?.mimeType,
          candidates,
        }),
      });
      setDims(res.dimensions);
      setResults(res.matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Semantic embedding search failed.');
    } finally {
      setSearching(false);
    }
  };

  const saveMatches = async () => {
    if (results.length === 0) return;
    await saveAiWorkspaceRecord(user, {
      recordType: 'semantic_search',
      title: `Semantic Match: ${queryText || queryMedia?.name || 'Media Query'}`,
      summary: `Top match: ${results[0]?.title} (${Math.round((results[0]?.similarityScore || 0) * 100)}% similarity)`,
      payload: { queryText, results: results.slice(0, 8) },
    });
    setSavedMsg('Saved semantic search snapshot to Cloud Vault.');
  };

  return (
    <div className="tn-panel p-6 space-y-5">
      <div className="flex items-start gap-3">
        <Sparkles className="w-5 h-5 text-[var(--tn-cyan)] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
            Multimodal Semantic Search &amp; Match (`gemini-embedding-2`)
          </h3>
          <p className="text-xs text-[var(--tn-text-muted)]">
            Search your Vault assets &amp; verified safety bulletins by concept or photo using cosine-ranked multimodal embeddings.
          </p>
        </div>
      </div>

      {!user ? (
        <p className="text-sm text-[var(--tn-text-secondary)] py-6 text-center">
          Sign in or launch Demo Workspace to rank products and notices via multimodal semantic vectors.
        </p>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Describe a hazard symptom, material, or product concept..."
              className="tn-input flex-1 px-3.5 py-2 text-sm"
            />
            <label
              htmlFor="semantic-media-upload"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {queryMedia ? queryMedia.name : 'Attach Query Photo'}
            </label>
            <input
              id="semantic-media-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleMediaUpload}
              className="sr-only"
            />
            <button
              type="button"
              disabled={searching || (!queryText.trim() && !queryMedia)}
              onClick={runSearch}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50 whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              {searching ? 'Embedding...' : 'Rank Matches'}
            </button>
          </div>

          {searching && <GeometricLoader variant="ai" label="Computing Gemini Embedding Vectors" />}
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
              {error}
            </div>
          )}

          {results.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[var(--tn-text-muted)]">
                  Ranked {results.length} records · {dims}-dim vector space
                </span>
                <button
                  type="button"
                  onClick={saveMatches}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Save Ranking
                </button>
              </div>
              {savedMsg && (
                <p className="inline-flex items-center gap-1 text-xs text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {savedMsg}
                </p>
              )}

              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {results.slice(0, 10).map((item) => {
                  const pct = Math.max(0, Math.min(100, Math.round(item.similarityScore * 100)));
                  return (
                    <div key={item.id} className="tn-panel-elevated rounded-lg p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--tn-text-primary)] truncate">
                          {item.title}
                        </span>
                        <span className="font-mono text-cyan-400 font-semibold shrink-0 tabular-nums">
                          {(item.similarityScore * 100).toFixed(1)}% match
                        </span>
                      </div>
                      <p className="text-[var(--tn-text-muted)] truncate">
                        {item.subtitle} · {item.category}
                      </p>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-cyan-400 to-blue-500"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
