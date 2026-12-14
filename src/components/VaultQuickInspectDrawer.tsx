import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  Edit3,
  FileText,
  Pin,
  QrCode,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useInvestigationTray } from '../lib/investigationTray';
import { computeProductIdentifierReadiness } from '../lib/recallRadarViz';
import type { Product } from '../types/tracenest';
import { ProductImageFrame } from './ProductImageFrame';
import { MatchStatusSignal } from './StatusSignals';

export function VaultQuickInspectDrawer({
  product,
  onClose,
  onDownloadClaimDossier,
  onPrintQr,
}: {
  product: Product | null;
  onClose: () => void;
  onDownloadClaimDossier: (product: Product) => void;
  onPrintQr: (product: Product) => void;
}) {
  const { pinItem, isPinned } = useInvestigationTray();

  if (!product) return null;

  const readiness = computeProductIdentifierReadiness(product);
  const trayId = `product:${product.id}`;
  const pinned = isPinned(trayId);
  const aiQuestion = `Review safety notices, identifier readiness, and warranty status for ${product.name} (${product.brand}${product.modelNumber ? `, model ${product.modelNumber}` : ''}).`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/65"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Quick inspect ${product.name}`}
        className="relative z-10 w-full max-w-md h-full tn-popover border-l border-[var(--tn-border-strong)] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--tn-border)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase text-[var(--tn-cyan)]">
              Vault Quick Inspection
            </p>
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)] truncate">
              {product.name}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                pinItem({
                  id: trayId,
                  kind: 'product',
                  label: product.name,
                  sublabel: `${product.brand}${product.modelNumber ? ` · ${product.modelNumber}` : ''}`,
                  to: `/vault/${product.id}`,
                })
              }
              aria-pressed={pinned}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                pinned
                  ? 'bg-sky-500/15 border-cyan-400/50 text-[var(--tn-cyan)]'
                  : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              <Pin className="w-3.5 h-3.5" aria-hidden="true" />
              {pinned ? 'Pinned' : 'Pin'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick inspection drawer"
              className="p-1.5 rounded-lg text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <ProductImageFrame
            src={product.imageUrl}
            alt={product.name}
            category={product.category}
            className="w-full h-44"
          />

          <div className="space-y-2">
            <p className="text-xs text-[var(--tn-text-muted)]">
              {product.brand} · {product.category}
              {product.collectionName ? ` · ${product.collectionName}` : ''}
            </p>
            <MatchStatusSignal status={product.highestMatchStatus} pulseHighRisk />
          </div>

          <dl className="tn-panel-elevated rounded-xl p-4 space-y-2 text-xs font-mono tabular-nums">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--tn-text-muted)] font-sans">Model Number</dt>
              <dd className="text-[var(--tn-text-primary)]">{product.modelNumber || 'Missing'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--tn-text-muted)] font-sans">Batch / Lot</dt>
              <dd className="text-[var(--tn-text-primary)]">{product.batchNumber || product.lotNumber || 'Missing'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--tn-text-muted)] font-sans">Serial Number</dt>
              <dd className="text-[var(--tn-text-primary)]">{product.serialNumber || 'Missing'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--tn-text-muted)] font-sans">Barcode / GTIN</dt>
              <dd className="text-[var(--tn-text-primary)]">{product.barcode || 'Missing'}</dd>
            </div>
            <div className="flex justify-between gap-2 pt-1.5 border-t border-[var(--tn-border)]">
              <dt className="text-[var(--tn-text-muted)] font-sans">Warranty Expiry</dt>
              <dd className="text-[var(--tn-text-primary)]">{product.warrantyExpiryDate || 'Not recorded'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--tn-text-muted)] font-sans">Valuation</dt>
              <dd className="text-[var(--tn-text-primary)]">
                {product.estimatedReplacementValue || product.purchasePrice
                  ? `${product.currency || 'INR'} ${product.estimatedReplacementValue || product.purchasePrice}`
                  : 'Not recorded'}
              </dd>
            </div>
          </dl>

          <div className="tn-panel-elevated rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--tn-text-primary)]">Identifier Readiness</span>
              <span className="font-mono text-[var(--tn-cyan)] tabular-nums">
                {readiness.presentCount}/{readiness.totalCount} fields
              </span>
            </div>
            {readiness.missingFields.length === 0 ? (
              <p className="text-xs text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                All recall matching identifiers are recorded.
              </p>
            ) : (
              <p className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Missing: {readiness.missingFields.join(', ')}. Adding missing codes improves recall precision.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)]">
              Contextual AI &amp; Provenance Actions
            </p>
            <div className="grid grid-cols-1 gap-2">
              <Link
                to={`/intelligence?tab=assistant&productId=${encodeURIComponent(product.id)}&q=${encodeURIComponent(aiQuestion)}`}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium tn-panel-interactive rounded-xl text-[var(--tn-text-primary)]"
              >
                <span className="inline-flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
                  Ask Grounded AI About This Product
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--tn-text-muted)]" aria-hidden="true" />
              </Link>
              <Link
                to={`/intelligence?tab=reports&report=product_provenance&productId=${encodeURIComponent(product.id)}`}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium tn-panel-interactive rounded-xl text-[var(--tn-text-primary)]"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-4 h-4 text-violet-500" aria-hidden="true" />
                  Open Product Provenance Report
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--tn-text-muted)]" aria-hidden="true" />
              </Link>
              <Link
                to={`/warranty`}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium tn-panel-interactive rounded-xl text-[var(--tn-text-primary)]"
              >
                <span className="inline-flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                  Manage Warranty &amp; Claims
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--tn-text-muted)]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--tn-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPrintQr(product)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated rounded-lg text-[var(--tn-text-primary)] hover:border-cyan-400/50"
            >
              <QrCode className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
              QR Label
            </button>
            <button
              type="button"
              onClick={() => onDownloadClaimDossier(product)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated rounded-lg text-[var(--tn-text-primary)] hover:border-cyan-400/50"
            >
              <FileText className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              Claim PDF
            </button>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/vault/${product.id}/edit`}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium tn-panel-elevated rounded-lg text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
              Edit
            </Link>
            <Link
              to={`/vault/${product.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
            >
              Full Dossier
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
