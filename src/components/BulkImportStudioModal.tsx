import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  BULK_IMPORT_SAMPLES,
  type BulkImportFormat,
  parseBulkImportInput,
} from '../lib/bulkImport';
import { createProductsBatch, removeProductRecord } from '../lib/dataService';
import type { Product } from '../types/tracenest';

export interface BulkImportStudioModalProps {
  open: boolean;
  onClose: () => void;
  existingProducts: Product[];
  onImported?: (summary: { createdCount: number; matchCount: number; ids: string[] }) => void;
  onUndone?: (deletedCount: number) => void;
}

export function BulkImportStudioModal({
  open,
  onClose,
  existingProducts,
  onImported,
  onUndone,
}: BulkImportStudioModalProps) {
  const { user, apiFetch } = useAuth();
  const queryClient = useQueryClient();

  const [rawInput, setRawInput] = useState(BULK_IMPORT_SAMPLES.csv);
  const [formatOverride, setFormatOverride] = useState<BulkImportFormat | 'auto'>('auto');
  const [committing, setCommitting] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastImportedIds, setLastImportedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const preview = useMemo(
    () =>
      parseBulkImportInput(
        rawInput,
        existingProducts,
        formatOverride === 'auto' ? undefined : formatOverride,
      ),
    [rawInput, existingProducts, formatOverride],
  );

  if (!open) return null;

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRawInput(text);
      setFormatOverride('auto');
      setErrorMsg(null);
      setFeedback(`Loaded ${file.name} (${text.length.toLocaleString()} bytes) for dry-run validation.`);
    };
    reader.onerror = () => {
      setErrorMsg('Unable to read uploaded file.');
    };
    reader.readAsText(file);
  };

  const handleCommit = async () => {
    if (!user || preview.validDrafts.length === 0) return;
    setCommitting(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const createdIds: string[] = [];
      let totalMatches = 0;
      const chunkSize = 25;
      for (let i = 0; i < preview.validDrafts.length; i += chunkSize) {
        const chunk = preview.validDrafts.slice(i, i + chunkSize);
        const res = await createProductsBatch(
          user,
          chunk,
          `Bulk Import Studio (${preview.format.toUpperCase()})`,
          apiFetch,
        );
        res.products.forEach((p) => createdIds.push(p.id));
        totalMatches += res.matchCount;
      }
      setLastImportedIds(createdIds);
      await queryClient.invalidateQueries({ queryKey: ['products', user.uid] });
      await queryClient.invalidateQueries({ queryKey: ['notifications', user.uid] });
      await queryClient.invalidateQueries({ queryKey: ['compliance-audit', user.uid] });
      setFeedback(
        `Committed ${createdIds.length} product(s) to Vault (${totalMatches} recall match(es) detected).`,
      );
      onImported?.({ createdCount: createdIds.length, matchCount: totalMatches, ids: createdIds });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk import commit failed.');
    } finally {
      setCommitting(false);
    }
  };

  const handleUndo = async () => {
    if (!user || lastImportedIds.length === 0) return;
    setUndoing(true);
    setErrorMsg(null);
    try {
      let deleted = 0;
      for (const productId of lastImportedIds) {
        await removeProductRecord(user, productId, apiFetch);
        deleted += 1;
      }
      setLastImportedIds([]);
      await queryClient.invalidateQueries({ queryKey: ['products', user.uid] });
      await queryClient.invalidateQueries({ queryKey: ['notifications', user.uid] });
      await queryClient.invalidateQueries({ queryKey: ['compliance-audit', user.uid] });
      setFeedback(`Rolled back and removed ${deleted} product(s) from the last batch import.`);
      onUndone?.(deleted);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Undo import encountered an error.');
    } finally {
      setUndoing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
    >
      <div className="tn-panel w-full max-w-4xl max-h-[90vh] rounded-2xl overflow-hidden flex flex-col border border-[var(--tn-border-strong)] shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--tn-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="bulk-import-title" className="font-display text-base font-semibold text-[var(--tn-text-primary)] truncate">
                Multi-Format Bulk Import Studio
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)] truncate">
                CSV spreadsheets, JSON catalogs, CycloneDX &amp; SPDX SBOMs with GTIN check-digit &amp; duplicate validation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Bulk Import Studio"
            className="p-1.5 rounded-lg text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] hover:bg-[var(--tn-surface-elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Format Bar & Sample Presets */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="bulk-file-upload"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium tn-panel-elevated hover:border-cyan-400/50 rounded-lg cursor-pointer text-[var(--tn-text-primary)]"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                Upload CSV / JSON / SBOM
              </label>
              <input
                id="bulk-file-upload"
                type="file"
                accept=".csv,.json,.txt"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
                className="sr-only"
              />

              <button
                type="button"
                onClick={() => {
                  setFormatOverride('auto');
                  setRawInput(BULK_IMPORT_SAMPLES.csv);
                }}
                className="px-2.5 py-1.5 tn-panel-elevated hover:border-cyan-400/50 rounded-lg text-[var(--tn-text-secondary)]"
              >
                CSV Sample
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormatOverride('auto');
                  setRawInput(BULK_IMPORT_SAMPLES.cyclonedx);
                }}
                className="px-2.5 py-1.5 tn-panel-elevated hover:border-cyan-400/50 rounded-lg text-[var(--tn-text-secondary)]"
              >
                CycloneDX SBOM
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormatOverride('auto');
                  setRawInput(BULK_IMPORT_SAMPLES.spdx);
                }}
                className="px-2.5 py-1.5 tn-panel-elevated hover:border-cyan-400/50 rounded-lg text-[var(--tn-text-secondary)]"
              >
                SPDX SBOM
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="bulk-format-select" className="text-[var(--tn-text-muted)]">
                Parser:
              </label>
              <select
                id="bulk-format-select"
                value={formatOverride}
                onChange={(e) => setFormatOverride(e.target.value as BulkImportFormat | 'auto')}
                className="tn-input px-2.5 py-1.5 rounded-lg font-mono"
              >
                <option value="auto">Auto-Detect ({preview.format.toUpperCase()})</option>
                <option value="csv">CSV</option>
                <option value="json">JSON</option>
                <option value="cyclonedx">CycloneDX SBOM</option>
                <option value="spdx">SPDX SBOM</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="bulk-raw-textarea" className="sr-only">
              Raw bulk import payload
            </label>
            <textarea
              id="bulk-raw-textarea"
              rows={6}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="Paste CSV lines, JSON array, CycloneDX 1.5, or SPDX 2.3 JSON..."
              className="tn-input w-full p-3 font-mono text-[11px] rounded-xl"
            />
          </div>

          {errorMsg && (
            <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}
          {feedback && (
            <div role="status" className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2">
              <span>{feedback}</span>
              {lastImportedIds.length > 0 && (
                <button
                  type="button"
                  disabled={undoing}
                  onClick={handleUndo}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 text-white hover:bg-amber-500 font-medium"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  {undoing ? 'Undoing...' : `Undo Last Import (${lastImportedIds.length})`}
                </button>
              )}
            </div>
          )}

          {/* Validation Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
            <div className="tn-panel-elevated rounded-lg p-3">
              <span className="text-[var(--tn-text-muted)] block">Detected Format</span>
              <span className="text-sm font-bold text-[var(--tn-cyan)] uppercase">{preview.format}</span>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3">
              <span className="text-[var(--tn-text-muted)] block">Valid Rows</span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{preview.validCount}</span>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3">
              <span className="text-[var(--tn-text-muted)] block">Duplicates Skipped</span>
              <span className="text-sm font-bold text-amber-600 dark:text-amber-400">{preview.duplicateCount}</span>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3">
              <span className="text-[var(--tn-text-muted)] block">Validation Errors</span>
              <span className="text-sm font-bold text-red-600 dark:text-red-400">{preview.errorCount}</span>
            </div>
          </div>

          {/* Dry-Run Preview Table */}
          <div className="border border-[var(--tn-border)] rounded-xl overflow-x-auto max-h-60">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--tn-surface-elevated)] border-b border-[var(--tn-border)] font-mono text-[var(--tn-text-muted)] sticky top-0">
                <tr>
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Product Name</th>
                  <th className="py-2 px-3">Brand / Model</th>
                  <th className="py-2 px-3">GTIN / Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tn-border)]">
                {preview.rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[var(--tn-text-muted)]">
                      Paste or upload rows above to preview validation results.
                    </td>
                  </tr>
                ) : (
                  preview.rows.map((row) => (
                    <tr key={row.rowIndex}>
                      <td className="py-2 px-3 font-mono tabular-nums text-[var(--tn-text-muted)]">{row.rowIndex}</td>
                      <td className="py-2 px-3 font-mono">
                        {row.status === 'valid' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Valid
                          </span>
                        ) : row.status === 'duplicate' ? (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                            Duplicate
                          </span>
                        ) : (
                          <span className="text-red-600 dark:text-red-400 font-semibold">Error</span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-semibold text-[var(--tn-text-primary)]">
                        {row.draft.name || '—'}
                      </td>
                      <td className="py-2 px-3 text-[var(--tn-text-secondary)]">
                        {row.draft.brand} · <span className="font-mono">{row.draft.modelNumber || '—'}</span>
                      </td>
                      <td className="py-2 px-3 text-[var(--tn-text-muted)]">
                        {row.draft.barcode ? <span className="font-mono mr-2">{row.draft.barcode}</span> : null}
                        <span>{row.message}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--tn-border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            {lastImportedIds.length > 0 && (
              <button
                type="button"
                disabled={undoing}
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-500/12 border border-amber-500/35 hover:bg-amber-500/20 rounded-lg"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Undo Last Import ({lastImportedIds.length})
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg"
            >
              Close
            </button>
            <button
              type="button"
              disabled={committing || preview.validDrafts.length === 0 || !user}
              onClick={handleCommit}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
            >
              {committing
                ? 'Committing...'
                : `Commit ${preview.validDrafts.length} Valid Item(s)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
