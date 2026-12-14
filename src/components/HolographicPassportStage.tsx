import { useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Layers, Lock, QrCode, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { buildPassportCompletenessStats } from '../lib/recallRadarViz';
import { ProductImageFrame } from './ProductImageFrame';
import { MatchStatusSignal } from './StatusSignals';
import type { PublicProductPassport } from '../types/tracenest';

export function HolographicPassportStage({
  passport,
  snapshotDigest,
}: {
  passport: PublicProductPassport;
  snapshotDigest: string | null;
}) {
  const { isDark, reducedMotion } = useTheme();
  const [viewMode, setViewMode] = useState<'holographic' | 'flat'>('holographic');
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 30 });

  const completeness = useMemo(() => buildPassportCompletenessStats(passport), [passport]);
  const enableHolo = viewMode === 'holographic' && !reducedMotion;

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!enableHolo || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const ry = Number(((px - 0.5) * 11).toFixed(2));
    const rx = Number(((0.5 - py) * 9).toFixed(2));
    setTilt({
      rx,
      ry,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 30 });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
            Digital Product Passport Presentation
          </p>
          <p className="text-xs text-[var(--tn-text-muted)]">
            Owner-approved snapshot · {completeness.disclosedCount} of {completeness.totalOptionalFields} optional fields disclosed
          </p>
        </div>

        <div className="inline-flex rounded-lg p-0.5 tn-panel-elevated border border-[var(--tn-border)]">
          <button
            type="button"
            onClick={() => setViewMode('holographic')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'holographic'
                ? 'bg-blue-600 text-white'
                : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Holographic Stage
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('flat');
              resetTilt();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'flat'
                ? 'bg-blue-600 text-white'
                : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            Flat Document
          </button>
        </div>
      </div>

      <div style={{ perspective: '1150px' }}>
        <article
          onPointerMove={handlePointerMove}
          onPointerLeave={resetTilt}
          style={
            enableHolo
              ? {
                  transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                }
              : undefined
          }
          className={`tn-panel rounded-xl overflow-hidden relative ${
            enableHolo ? 'tn-passport-holo-card tn-rim-iridescent' : ''
          }`}
        >
          {enableHolo && (
            <div
              aria-hidden="true"
              className="tn-passport-sheen"
              style={{
                background: isDark
                  ? `radial-gradient(420px circle at ${tilt.gx}% ${tilt.gy}%, rgba(53, 223, 255, 0.2), rgba(149, 117, 255, 0.08) 45%, transparent 72%)`
                  : `radial-gradient(420px circle at ${tilt.gx}% ${tilt.gy}%, rgba(2, 132, 199, 0.14), rgba(109, 40, 217, 0.06) 45%, transparent 72%)`,
              }}
            />
          )}

          <div className="px-6 py-4 bg-slate-900 border-b border-slate-800 text-white flex flex-wrap items-center justify-between gap-2 relative z-10">
            <div className="flex items-center gap-2 text-xs font-medium">
              <QrCode className="w-4 h-4 text-cyan-300" aria-hidden="true" />
              <span>TRACENEST Public Digital Product Passport</span>
            </div>
            <span className="font-mono text-xs text-slate-300 tabular-nums">
              Share ID {passport.shareId} · Updated {passport.updatedAt.slice(0, 10)}
            </span>
          </div>

          <div className="p-6 sm:p-8 space-y-6 relative z-10">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
              <div className="sm:col-span-5">
                <ProductImageFrame
                  src={passport.imageUrl}
                  alt={passport.name}
                  category={passport.category}
                  className="w-full h-48"
                />
              </div>
              <div className="sm:col-span-7 space-y-3">
                <p className="text-xs text-[var(--tn-text-muted)]">
                  {passport.brand} · {passport.category}
                  {passport.collectionName ? ` · ${passport.collectionName}` : ''}
                </p>
                <h1 className="font-display text-2xl font-bold text-[var(--tn-text-primary)]">
                  {passport.name}
                </h1>
                {passport.highestMatchStatus && (
                  <MatchStatusSignal status={passport.highestMatchStatus} />
                )}

                <div className="pt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--tn-text-muted)]">Disclosed Field Coverage</span>
                    <span className="font-mono font-semibold text-[var(--tn-text-primary)] tabular-nums">
                      {completeness.disclosedCount}/{completeness.totalOptionalFields} ({completeness.completenessPct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-600 dark:bg-cyan-400 transition-[width] duration-300"
                      style={{ width: `${completeness.completenessPct}%` }}
                    />
                  </div>
                  {completeness.withheldLabels.length > 0 && (
                    <p className="text-[11px] text-[var(--tn-text-muted)]">
                      Withheld by owner: {completeness.withheldLabels.join(', ')}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <dl className="pt-5 border-t border-[var(--tn-border)] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[var(--tn-text-muted)]">Brand</dt>
                <dd className="font-medium text-[var(--tn-text-primary)]">{passport.brand}</dd>
              </div>
              {passport.manufacturer && (
                <div>
                  <dt className="text-xs text-[var(--tn-text-muted)]">Manufacturer</dt>
                  <dd className="font-medium text-[var(--tn-text-primary)]">{passport.manufacturer}</dd>
                </div>
              )}
              {passport.modelNumber && (
                <div>
                  <dt className="text-xs text-[var(--tn-text-muted)]">Model Number</dt>
                  <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">{passport.modelNumber}</dd>
                </div>
              )}
              {passport.batchNumber && (
                <div>
                  <dt className="text-xs text-[var(--tn-text-muted)]">Batch / Lot Number</dt>
                  <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">{passport.batchNumber}</dd>
                </div>
              )}
              {passport.roomLocation && (
                <div>
                  <dt className="text-xs text-[var(--tn-text-muted)]">Assigned Location</dt>
                  <dd className="text-[var(--tn-text-primary)]">{passport.roomLocation}</dd>
                </div>
              )}
              {passport.warrantyStatusLabel && (
                <div>
                  <dt className="text-xs text-[var(--tn-text-muted)]">Documented Warranty Status</dt>
                  <dd className="text-[var(--tn-text-primary)]">{passport.warrantyStatusLabel}</dd>
                </div>
              )}
              {passport.warrantyExpiryDate && (
                <div>
                  <dt className="text-xs text-[var(--tn-text-muted)]">Warranty Expiry Date</dt>
                  <dd className="font-mono text-[var(--tn-text-primary)] tabular-nums">{passport.warrantyExpiryDate}</dd>
                </div>
              )}
            </dl>

            <div className="p-4 rounded-lg tn-panel-elevated flex items-start gap-3 text-xs text-[var(--tn-text-secondary)]">
              <Lock className="w-4 h-4 text-[var(--tn-text-muted)] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1.5 min-w-0">
                <p className="font-semibold text-[var(--tn-text-primary)]">
                  Privacy &amp; Payload Integrity Disclosure
                </p>
                <p className="leading-relaxed">
                  Only owner-approved fields are displayed on this passport. Private purchase records (serial number, seller, purchase price, and owner notes) are withheld. TRACENEST evaluates verified notices in its registry and is not a government certification authority.
                </p>
                {snapshotDigest && (
                  <p className="font-mono text-[11px] text-[var(--tn-text-muted)] break-all tabular-nums">
                    Snapshot SHA-256 (payload integrity only, unsigned draft):{' '}
                    <span className="text-sky-600 dark:text-cyan-300">{snapshotDigest}</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
