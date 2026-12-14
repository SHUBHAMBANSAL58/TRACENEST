import { useState } from 'react';
import { BookmarkPlus, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { saveAiWorkspaceRecord } from '../../lib/firestoreSync';
import { GeometricLoader } from '../StatePrimitives';

export function DocAnalyzerPanel() {
  const { user, apiFetch } = useAuth();
  const [fileInfo, setFileInfo] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    sizeKb: number;
  } | null>(null);
  const [question, setQuestion] = useState(
    'Summarize key compliance requirements, extract part numbers or tables, and list actionable risk gaps.',
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<{
    filename: string;
    detectedFormat: string;
    sectionCount: number;
    warnings: string[];
    analysis: string;
    previewExcerpt: string;
    totalChunks?: number;
    retrievedChunkIds?: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 16 * 1024 * 1024) {
      setError('File exceeds 16 MB maximum upload size.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      setFileInfo({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64: raw.split(',')[1] || '',
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
      });
      setError(null);
      setResult(null);
      setSavedMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const runAnalysis = async () => {
    if (!fileInfo || !user) return;
    setError(null);
    setSavedMsg(null);
    setAnalyzing(true);
    try {
      const res = await apiFetch<NonNullable<typeof result>>('/api/ai/analyze-document', {
        method: 'POST',
        body: JSON.stringify({
          filename: fileInfo.name,
          mimeType: fileInfo.mimeType,
          fileBase64: fileInfo.base64,
          question,
        }),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze uploaded document.');
    } finally {
      setAnalyzing(false);
    }
  };

  const saveReport = async () => {
    if (!result) return;
    await saveAiWorkspaceRecord(user, {
      recordType: 'document_analysis',
      title: `Doc Brief: ${result.filename}`,
      summary: result.analysis.slice(0, 260),
      payload: result,
    });
    setSavedMsg('Saved document analysis to Cloud Vault.');
  };

  return (
    <div className="tn-panel p-6 space-y-5">
      <div className="flex items-start gap-3">
        <FileSpreadsheet className="w-5 h-5 text-[var(--tn-cyan)] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
            Universal Document &amp; Office Analyzer (`PDF`, `DOCX`, `XLSX`, `PPTX`, `CSV`, `Images`)
          </h3>
          <p className="text-xs text-[var(--tn-text-muted)]">
            Native multimodal PDF/Image inspection plus structured server-side parsing for Office spreadsheets, Word specs, and slide decks.
          </p>
        </div>
      </div>

      {!user ? (
        <p className="text-sm text-[var(--tn-text-secondary)] py-6 text-center">
          Sign in or activate Demo Workspace to analyze uploaded specifications, BOM sheets, or compliance PDFs.
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <label
              htmlFor="universal-doc-input"
              className="block border-2 border-dashed border-[var(--tn-border-strong)] hover:border-cyan-400/60 rounded-xl p-6 text-center cursor-pointer transition-colors"
            >
              <Upload className="w-6 h-6 mx-auto text-[var(--tn-cyan)] mb-2" aria-hidden="true" />
              <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
                {fileInfo ? `${fileInfo.name} (${fileInfo.sizeKb} KB)` : 'Select PDF, DOCX, XLSX, PPTX, CSV, TXT, or Image'}
              </p>
              <p className="text-[11px] text-[var(--tn-text-muted)] mt-1">
                Parsed cleanly and grounded in `gemini-4-hydrogen`
              </p>
              <input
                id="universal-doc-input"
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.md,image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <div>
              <label className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                Analysis Prompt
              </label>
              <textarea
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                className="tn-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            <button
              type="button"
              disabled={!fileInfo || analyzing}
              onClick={runAnalysis}
              className="w-full py-2.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
            >
              {analyzing ? 'Extracting & Analyzing...' : 'Analyze Document'}
            </button>

            {analyzing && <GeometricLoader variant="ai" label="Parsing Multi-Format Document" />}
            {error && (
              <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
                {error}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 tn-panel-elevated rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                Extracted Intelligence &amp; Structured Tables
              </h4>
              {result && (
                <button
                  type="button"
                  onClick={saveReport}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Save Analysis
                </button>
              )}
            </div>

            {savedMsg && (
              <p className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                {savedMsg}
              </p>
            )}

            {!result ? (
              <p className="text-xs text-[var(--tn-text-muted)]">
                Upload a document and click Analyze to extract Markdown summaries, spreadsheets, or compliance tables.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="font-mono text-[11px] text-cyan-400">
                  Format: {result.detectedFormat.toUpperCase()} · {result.sectionCount} section(s)
                  {typeof result.totalChunks === 'number' && result.totalChunks > 0
                    ? ` · RAG: ${result.retrievedChunkIds?.length ?? 0}/${result.totalChunks} chunks retrieved`
                    : ''}
                </p>
                {result.warnings.length > 0 && (
                  <p className="text-xs text-amber-400">{result.warnings.join(' · ')}</p>
                )}
                <div className="max-h-[380px] overflow-y-auto text-sm text-[var(--tn-text-primary)] whitespace-pre-wrap leading-relaxed pr-1">
                  {result.analysis}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
