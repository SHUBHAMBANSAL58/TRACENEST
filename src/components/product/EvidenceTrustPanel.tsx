import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileUp,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  EVIDENCE_DOC_TYPE_LABELS,
  EVIDENCE_STATE_LABELS,
  computeBufferSha256Hex,
  evaluateEvidenceExpiry,
  evaluateEvidenceTrustSummary,
} from '../../lib/evidenceEngine';
import { safeExternalHref } from '../../lib/security';
import type {
  EvidenceDocumentType,
  EvidenceRecord,
  EvidenceVerificationState,
  UserRole,
} from '../../types/tracenest';

export interface CreateEvidenceInput {
  title: string;
  docType: EvidenceDocumentType;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  sha256Digest?: string;
  contentForHash?: string;
  sourceUrl?: string;
  issuerName?: string;
  issuedAt?: string;
  expiresAt?: string;
  notes?: string;
}

export function EvidenceTrustPanel({
  productId,
  evidenceRecords,
  userRole,
  onCreateEvidence,
  onTransitionEvidence,
  onDeleteEvidence,
  creatingEvidence = false,
  updatingEvidenceId = null,
}: {
  productId: string;
  evidenceRecords: EvidenceRecord[];
  userRole?: UserRole;
  onCreateEvidence: (input: CreateEvidenceInput) => Promise<void>;
  onTransitionEvidence: (
    record: EvidenceRecord,
    nextState: EvidenceVerificationState,
    reviewerNotes?: string,
  ) => Promise<void>;
  onDeleteEvidence: (record: EvidenceRecord) => Promise<void>;
  creatingEvidence?: boolean;
  updatingEvidenceId?: string | null;
}) {
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState<EvidenceDocumentType>('warranty_receipt');
  const [sourceUrl, setSourceUrl] = useState('');
  const [issuerName, setIssuerName] = useState('');
  const [issuedAt, setIssuedAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [notes, setNotes] = useState('');
  const [fileMeta, setFileMeta] = useState<{
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    sha256Digest: string;
  } | null>(null);
  const [hashingFile, setHashingFile] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const summary = evaluateEvidenceTrustSummary(evidenceRecords, [productId]);
  const isPrivileged = userRole === 'reviewer' || userRole === 'admin';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setFileMeta(null);
      return;
    }
    setHashingFile(true);
    setFormError(null);
    try {
      const buf = await file.arrayBuffer();
      const digest = await computeBufferSha256Hex(buf);
      setFileMeta({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSizeBytes: file.size,
        sha256Digest: digest,
      });
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, ''));
      }
    } catch {
      setFormError('Unable to compute SHA-256 digest for the selected file.');
    } finally {
      setHashingFile(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setFormError('Please provide a descriptive evidence title (at least 2 characters).');
      return;
    }
    if (sourceUrl.trim() && !/^https?:\/\//i.test(sourceUrl.trim())) {
      setFormError('Source URL must begin with http:// or https://.');
      return;
    }

    try {
      await onCreateEvidence({
        title: cleanTitle,
        docType,
        ...(fileMeta
          ? {
              fileName: fileMeta.fileName,
              mimeType: fileMeta.mimeType,
              fileSizeBytes: fileMeta.fileSizeBytes,
              sha256Digest: fileMeta.sha256Digest,
            }
          : {
              contentForHash: `${productId}|${cleanTitle}|${docType}|${sourceUrl.trim()}|${issuerName.trim()}|${notes.trim()}`,
            }),
        ...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}),
        ...(issuerName.trim() ? { issuerName: issuerName.trim() } : {}),
        ...(issuedAt.trim() ? { issuedAt: issuedAt.trim() } : {}),
        ...(expiresAt.trim() ? { expiresAt: expiresAt.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      setTitle('');
      setSourceUrl('');
      setIssuerName('');
      setIssuedAt('');
      setExpiresAt('');
      setNotes('');
      setFileMeta(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to attach evidence record.');
    }
  };

  const handleCopyDigest = async (id: string, digest: string) => {
    try {
      await navigator.clipboard.writeText(digest);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleStateAction = async (
    record: EvidenceRecord,
    nextState: EvidenceVerificationState,
  ) => {
    setActionError(null);
    try {
      await onTransitionEvidence(record, nextState);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update evidence state.');
    }
  };

  return (
    <section className="tn-panel rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
            Cryptographic Evidence Vault &amp; Verification State
          </h3>
          <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
            Attaches SHA-256 hashed proof documents and enforces strict separation between owner uploads and human-verified compliance evidence.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
          <span className="px-2 py-1 rounded border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
            {summary.humanVerifiedCount} Human Verified
          </span>
          <span className="px-2 py-1 rounded border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300">
            {summary.uploadedUnverifiedCount + summary.underReviewCount} Pending Verification
          </span>
          {summary.expiredCount > 0 && (
            <span className="px-2 py-1 rounded border border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300">
              {summary.expiredCount} Expired
            </span>
          )}
        </div>
      </div>

      {/* Explicit Trust Gate Banner */}
      <div
        className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
          summary.hasUnverifiedOnly || summary.expiredCount > 0
            ? 'bg-amber-500/10 border-amber-500/35 text-amber-900 dark:text-amber-200'
            : summary.humanVerifiedCount > 0
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-900 dark:text-emerald-200'
              : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-secondary)]'
        }`}
      >
        {summary.hasUnverifiedOnly ? (
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" aria-hidden="true" />
        ) : summary.humanVerifiedCount > 0 ? (
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
        ) : (
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[var(--tn-text-muted)]" aria-hidden="true" />
        )}
        <div className="space-y-1">
          <p className="font-semibold">{summary.trustStatusBanner}</p>
          <p className="text-[11px] opacity-85">
            New uploads start as <span className="font-mono">uploaded_unverified</span>. Only an authorized Reviewer or Admin can grant <span className="font-mono">human_verified</span> sign-off.
          </p>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-700 dark:text-red-300">
          {actionError}
        </div>
      )}

      {/* Existing Evidence Records List */}
      {evidenceRecords.length === 0 ? (
        <p className="text-xs text-[var(--tn-text-muted)]">
          No evidence documents attached to this product yet. Use the form below to hash and register supporting proof.
        </p>
      ) : (
        <div className="space-y-3">
          {evidenceRecords.map((rec) => {
            const expiry = evaluateEvidenceExpiry(rec.expiresAt);
            const busy = updatingEvidenceId === rec.id;
            const stateTone =
              rec.verificationState === 'human_verified'
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                : rec.verificationState === 'rejected'
                  ? 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/35'
                  : rec.verificationState === 'under_review'
                    ? 'bg-sky-500/12 text-sky-700 dark:text-cyan-300 border-sky-500/35'
                    : 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/35';

            return (
              <div key={rec.id} className="tn-panel-elevated rounded-lg p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--tn-text-primary)]">{rec.title}</span>
                      <span className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border uppercase tracking-wide ${stateTone}`}>
                        {EVIDENCE_STATE_LABELS[rec.verificationState]}
                      </span>
                      {expiry.expired && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono rounded border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          Expired {rec.expiresAt}
                        </span>
                      )}
                      {!expiry.expired && expiry.expiringSoon && (
                        <span className="px-2 py-0.5 text-[10px] font-mono rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                          Expires in {expiry.daysRemaining}d
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--tn-text-muted)]">
                      {EVIDENCE_DOC_TYPE_LABELS[rec.docType]}
                      {rec.issuerName ? ` · Issuer: ${rec.issuerName}` : ''}
                      {rec.issuedAt ? ` · Issued: ${rec.issuedAt}` : ''}
                      {rec.fileName ? ` · File: ${rec.fileName}` : ''}
                      {rec.fileSizeBytes ? ` (${Math.max(1, Math.round(rec.fileSizeBytes / 1024))} KB)` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {(rec.verificationState === 'uploaded_unverified' || rec.verificationState === 'rejected') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStateAction(rec, 'under_review')}
                        className="px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-cyan-300 bg-sky-500/10 border border-sky-500/35 hover:bg-sky-500/20 rounded-md disabled:opacity-50"
                      >
                        Submit for Review
                      </button>
                    )}
                    {isPrivileged && rec.verificationState !== 'human_verified' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStateAction(rec, 'human_verified')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/35 hover:bg-emerald-500/20 rounded-md disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        Verify
                      </button>
                    )}
                    {isPrivileged && rec.verificationState !== 'rejected' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStateAction(rec, 'rejected')}
                        className="px-2.5 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/35 hover:bg-red-500/20 rounded-md disabled:opacity-50"
                      >
                        Reject
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDeleteEvidence(rec)}
                      aria-label={`Delete evidence ${rec.title}`}
                      className="p-1.5 text-[var(--tn-text-muted)] hover:text-red-600 dark:hover:text-red-400 rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {rec.notes && (
                  <p className="text-[var(--tn-text-secondary)] leading-relaxed">{rec.notes}</p>
                )}
                {rec.reviewerNotes && (
                  <p className="text-[11px] text-[var(--tn-text-muted)] italic">
                    Reviewer note: {rec.reviewerNotes}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--tn-border)] font-mono text-[11px] text-[var(--tn-text-muted)]">
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums">SHA-256: {rec.sha256Digest.slice(0, 20)}…</span>
                    <button
                      type="button"
                      onClick={() => handleCopyDigest(rec.id, rec.sha256Digest)}
                      className="inline-flex items-center gap-1 text-[10px] text-sky-600 dark:text-cyan-400 hover:underline"
                    >
                      {copiedId === rec.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedId === rec.id ? 'Copied' : 'Copy hash'}
                    </button>
                  </div>
                  {safeExternalHref(rec.sourceUrl) && (
                    <a
                      href={safeExternalHref(rec.sourceUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-600 dark:text-cyan-400 hover:underline"
                    >
                      Source Link
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Attach New Evidence Record Form */}
      <form onSubmit={handleSubmit} className="pt-4 border-t border-[var(--tn-border)] space-y-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[var(--tn-text-primary)]">
          <FileUp className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
          Attach Evidence Document or Cryptographic Reference
        </div>

        {formError && (
          <div role="alert" className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/35 text-red-700 dark:text-red-300">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label htmlFor="evd-title" className="block text-[var(--tn-text-muted)] mb-1">
              Document Title *
            </label>
            <input
              id="evd-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., BIS CRS R-Number Test Report"
              className="w-full px-2.5 py-1.5 tn-input rounded-md"
            />
          </div>
          <div>
            <label htmlFor="evd-doctype" className="block text-[var(--tn-text-muted)] mb-1">
              Evidence Type
            </label>
            <select
              id="evd-doctype"
              value={docType}
              onChange={(e) => setDocType(e.target.value as EvidenceDocumentType)}
              className="w-full px-2.5 py-1.5 tn-input rounded-md"
            >
              {(Object.keys(EVIDENCE_DOC_TYPE_LABELS) as EvidenceDocumentType[]).map((key) => (
                <option key={key} value={key}>
                  {EVIDENCE_DOC_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="evd-file" className="block text-[var(--tn-text-muted)] mb-1">
              Compute File SHA-256 (optional)
            </label>
            <input
              id="evd-file"
              type="file"
              onChange={handleFileChange}
              className="w-full text-[11px] text-[var(--tn-text-secondary)] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[11px] file:font-medium file:bg-blue-600 file:text-white hover:file:bg-blue-500"
            />
          </div>
        </div>

        {fileMeta && (
          <div className="p-2.5 rounded-md tn-panel-elevated font-mono text-[11px] text-emerald-700 dark:text-emerald-300 break-all">
            {hashingFile
              ? 'Computing SHA-256...'
              : `${fileMeta.fileName} (${Math.max(1, Math.round(fileMeta.fileSizeBytes / 1024))} KB) · SHA-256: ${fileMeta.sha256Digest}`}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="evd-issuer" className="block text-[var(--tn-text-muted)] mb-1">
              Issuer / Lab
            </label>
            <input
              id="evd-issuer"
              type="text"
              value={issuerName}
              onChange={(e) => setIssuerName(e.target.value)}
              placeholder="e.g., Intertek / Retail Desk"
              className="w-full px-2.5 py-1.5 tn-input rounded-md"
            />
          </div>
          <div>
            <label htmlFor="evd-issued" className="block text-[var(--tn-text-muted)] mb-1">
              Issued Date
            </label>
            <input
              id="evd-issued"
              type="date"
              value={issuedAt}
              onChange={(e) => setIssuedAt(e.target.value)}
              className="w-full px-2.5 py-1.5 tn-input rounded-md"
            />
          </div>
          <div>
            <label htmlFor="evd-expires" className="block text-[var(--tn-text-muted)] mb-1">
              Expiry Date
            </label>
            <input
              id="evd-expires"
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full px-2.5 py-1.5 tn-input rounded-md"
            />
          </div>
          <div>
            <label htmlFor="evd-url" className="block text-[var(--tn-text-muted)] mb-1">
              Reference URL
            </label>
            <input
              id="evd-url"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-2.5 py-1.5 tn-input rounded-md"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Scope notes, test standard ID, or purchase invoice ref..."
            aria-label="Evidence notes"
            className="flex-1 px-2.5 py-1.5 tn-input rounded-md"
          />
          <button
            type="submit"
            disabled={creatingEvidence || hashingFile}
            className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md whitespace-nowrap disabled:opacity-60"
          >
            {creatingEvidence ? 'Registering...' : 'Register Evidence'}
          </button>
        </div>
      </form>
    </section>
  );
}
