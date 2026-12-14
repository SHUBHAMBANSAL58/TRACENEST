import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Pause, Play, Radar, ShieldAlert } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { buildRecallRadarPlotPoints, type RecallRadarPlotPoint } from '../lib/recallRadarViz';
import { safeExternalHref } from '../lib/security';
import { NoticeVerificationSignal } from './StatusSignals';
import type { Product, RecallNotice } from '../types/tracenest';

export function RecallRadarScope({
  notices,
  products,
  selectedNoticeId,
  onSelectNotice,
}: {
  notices: RecallNotice[];
  products: Product[];
  selectedNoticeId: string | null;
  onSelectNotice: (noticeId: string) => void;
}) {
  const { isDark, reducedMotion, focusMode, isSoftwareGl } = useTheme();
  const [sweepPaused, setSweepPaused] = useState(false);
  const sweepGradientId = useId();

  const projection = useMemo(
    () => buildRecallRadarPlotPoints(notices, products),
    [notices, products],
  );

  const selectedPoint: RecallRadarPlotPoint | null = useMemo(() => {
    if (projection.points.length === 0) return null;
    if (selectedNoticeId) {
      const found = projection.points.find((p) => p.notice.id === selectedNoticeId);
      if (found) return found;
    }
    return projection.points[0];
  }, [projection.points, selectedNoticeId]);

  useEffect(() => {
    if (selectedPoint && selectedPoint.notice.id !== selectedNoticeId) {
      onSelectNotice(selectedPoint.notice.id);
    }
  }, [selectedPoint, selectedNoticeId, onSelectNotice]);

  if (projection.points.length === 0) return null;

  const animateSweep = !reducedMotion && !focusMode && !isSoftwareGl && !sweepPaused;
  const maxRadius = 166;
  const confirmedR = Math.round(0.36 * maxRadius);
  const potentialR = Math.round(0.62 * maxRadius);
  const registryR = Math.round(0.90 * maxRadius);

  const ringStroke = isDark ? 'rgba(53, 223, 255, 0.2)' : 'rgba(2, 132, 199, 0.22)';
  const crosshairStroke = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.11)';
  const labelFill = isDark ? '#94A3B8' : '#475569';

  const getBlipColor = (ring: RecallRadarPlotPoint['ring']) => {
    if (ring === 'confirmed') return isDark ? '#FF596E' : '#DC2626';
    if (ring === 'potential') return isDark ? '#FFBD57' : '#D97706';
    return isDark ? '#35DFFF' : '#0284C7';
  };

  return (
    <section
      aria-label="Interactive Recall Radar Scope"
      className="tn-hero-chamber rounded-xl p-5 sm:p-6 mb-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--tn-border)] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Radar className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Recall Radar Scope
            </h2>
          </div>
          <p className="text-xs text-[var(--tn-text-secondary)]">
            Plots verified registry bulletins by issuing authority sector and Vault match ring. Click any blip to inspect identifier evidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-current" aria-hidden="true" />
            {projection.confirmedCount} Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-current" aria-hidden="true" />
            {projection.potentialCount} Potential
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-cyan-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-current" aria-hidden="true" />
            {projection.registryOnlyCount} Registry
          </span>
          {!reducedMotion && !isSoftwareGl && !focusMode && (
            <button
              type="button"
              onClick={() => setSweepPaused((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-sans font-medium tn-panel-elevated rounded-md text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]"
            >
              {sweepPaused ? (
                <>
                  <Play className="w-3 h-3" aria-hidden="true" />
                  Resume Sweep
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  Pause Sweep
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Polar Radar SVG */}
        <div className="lg:col-span-6 flex justify-center">
          <div className="w-full max-w-[380px] aspect-square relative">
            <svg
              viewBox="0 0 400 400"
              className="w-full h-full overflow-visible select-none"
              role="img"
              aria-label={`Recall radar displaying ${projection.points.length} verified notices across ${projection.sectors.length} issuing authority sectors`}
            >
              <defs>
                <radialGradient id={sweepGradientId} cx="50%" cy="50%" r="50%">
                  <stop
                    offset="0%"
                    stopColor={isDark ? 'rgba(53, 223, 255, 0.04)' : 'rgba(2, 132, 199, 0.04)'}
                  />
                  <stop
                    offset="100%"
                    stopColor={isDark ? 'rgba(53, 223, 255, 0.22)' : 'rgba(2, 132, 199, 0.14)'}
                  />
                </radialGradient>
              </defs>

              {/* Ambient Radar Disc Background */}
              <circle
                cx={200}
                cy={200}
                r={registryR + 12}
                fill={isDark ? 'rgba(6, 13, 28, 0.72)' : 'rgba(241, 245, 249, 0.85)'}
                stroke={ringStroke}
                strokeWidth={1.2}
              />

              {/* Concentric Severity / Proximity Rings */}
              <circle
                cx={200}
                cy={200}
                r={registryR}
                fill="none"
                stroke={ringStroke}
                strokeWidth={1}
                strokeDasharray="3 4"
              />
              <circle
                cx={200}
                cy={200}
                r={potentialR}
                fill="none"
                stroke={isDark ? 'rgba(255, 189, 87, 0.28)' : 'rgba(217, 119, 6, 0.28)'}
                strokeWidth={1}
                strokeDasharray="3 4"
              />
              <circle
                cx={200}
                cy={200}
                r={confirmedR}
                fill={isDark ? 'rgba(255, 89, 110, 0.06)' : 'rgba(220, 38, 38, 0.05)'}
                stroke={isDark ? 'rgba(255, 89, 110, 0.36)' : 'rgba(220, 38, 38, 0.32)'}
                strokeWidth={1.2}
              />

              {/* Crosshairs */}
              <line x1={200} y1={26} x2={200} y2={374} stroke={crosshairStroke} strokeWidth={1} />
              <line x1={26} y1={200} x2={374} y2={200} stroke={crosshairStroke} strokeWidth={1} />

              {/* Authority Sector Dividers & Labels */}
              {projection.sectors.map((sector) => {
                const divRad = (sector.angleDeg * Math.PI) / 180;
                const lx = 200 + Math.cos(divRad) * (registryR + 12);
                const ly = 200 + Math.sin(divRad) * (registryR + 12);

                const midDeg =
                  sector.angleDeg + 360 / Math.max(1, projection.sectors.length) / 2;
                const midRad = (midDeg * Math.PI) / 180;
                const labelR = registryR + 24;
                const tx = 200 + Math.cos(midRad) * labelR;
                const ty = 200 + Math.sin(midRad) * labelR;
                const anchor =
                  Math.cos(midRad) > 0.25 ? 'start' : Math.cos(midRad) < -0.25 ? 'end' : 'middle';

                return (
                  <g key={sector.label}>
                    <line
                      x1={200}
                      y1={200}
                      x2={lx}
                      y2={ly}
                      stroke={crosshairStroke}
                      strokeWidth={0.9}
                    />
                    <text
                      x={tx}
                      y={ty}
                      textAnchor={anchor}
                      dominantBaseline="middle"
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                      fill={labelFill}
                    >
                      {sector.label}
                    </text>
                  </g>
                );
              })}

              {/* Animated Sweep Sector (paused automatically when reducedMotion / focusMode / softwareGl) */}
              {animateSweep && (
                <g
                  style={{
                    transformOrigin: '200px 200px',
                    animation: 'tn-orbit-spin 11s linear infinite',
                  }}
                >
                  <path
                    d={`M 200 200 L 200 ${200 - registryR - 10} A ${registryR + 10} ${registryR + 10} 0 0 1 ${
                      200 + Math.sin(0.55) * (registryR + 10)
                    } ${200 - Math.cos(0.55) * (registryR + 10)} Z`}
                    fill={`url(#${sweepGradientId})`}
                  />
                </g>
              )}

              {/* Center Vault Anchor */}
              <circle
                cx={200}
                cy={200}
                r={5.5}
                fill={isDark ? '#35DFFF' : '#0284C7'}
              />
              <text
                x={200}
                y={214}
                textAnchor="middle"
                fontSize="8.5"
                fontFamily="var(--font-mono)"
                fill={labelFill}
              >
                VAULT
              </text>

              {/* Interactive Notice Blips */}
              {projection.points.map((point) => {
                const isSelected = selectedPoint?.notice.id === point.notice.id;
                const color = getBlipColor(point.ring);
                return (
                  <g
                    key={point.notice.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${point.notice.noticeCode} ${point.notice.title}, ${point.ring} ring`}
                    onClick={() => onSelectNotice(point.notice.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectNotice(point.notice.id);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    {isSelected && (
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={13}
                        fill="none"
                        stroke={color}
                        strokeWidth={1.6}
                        strokeDasharray="2 2"
                      />
                    )}
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={isSelected ? 7.5 : 5.5}
                      fill={color}
                      stroke={isDark ? '#030610' : '#FFFFFF'}
                      strokeWidth={1.6}
                    />
                    <circle cx={point.x} cy={point.y} r={14} fill="transparent" />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Selected Notice & Match Inspector */}
        {selectedPoint && (
          <div className="lg:col-span-6 tn-surface-precision rounded-xl p-5 space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <NoticeVerificationSignal
                  status={selectedPoint.notice.status}
                  verificationStatus={selectedPoint.notice.verificationStatus}
                  isSeedData={selectedPoint.notice.isSeedData}
                />
                <span className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                  {selectedPoint.notice.noticeCode}
                </span>
              </div>
              <h3 className="font-display text-base sm:text-lg font-semibold text-[var(--tn-text-primary)]">
                {selectedPoint.notice.title}
              </h3>
              <p className="text-xs text-[var(--tn-text-secondary)]">
                {selectedPoint.notice.brand} · {selectedPoint.notice.issuingAuthority} · Published{' '}
                {selectedPoint.notice.publicationDate}
              </p>
            </div>

            <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed line-clamp-3">
              {selectedPoint.notice.officialDescription}
            </p>

            <div className="rounded-lg p-3.5 border border-[var(--tn-border)] bg-[var(--tn-surface)] space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--tn-text-primary)]">
                <ShieldAlert className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
                <span>Vault Identifier Match Evaluation</span>
              </div>
              {selectedPoint.matchedProducts.length > 0 ? (
                <div className="space-y-2">
                  {selectedPoint.matchedProducts.map((match) => (
                    <div
                      key={match.productId}
                      className="text-xs rounded-md p-2.5 bg-[var(--tn-surface-elevated)] border border-[var(--tn-border)] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={`/vault/${match.productId}`}
                          className="font-semibold text-[var(--tn-text-primary)] hover:text-[var(--tn-cyan)] truncate"
                        >
                          {match.name} ({match.brand})
                        </Link>
                        <span
                          className={`font-mono text-[11px] font-semibold shrink-0 ${
                            match.matchStatus === 'confirmed_match'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {match.matchStatus === 'confirmed_match' ? 'Confirmed' : 'Potential'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--tn-text-secondary)] leading-relaxed">
                        {match.evidence}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--tn-text-muted)]">
                  No registered Vault item matches this notice by brand, model, batch, or serial range. Absence of a match is not a guarantee of safety.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                to={`/radar/${selectedPoint.notice.id}`}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
              >
                Open Notice &amp; AI Explain
              </Link>
              {safeExternalHref(selectedPoint.notice.sourceUrl) && (
                <a
                  href={safeExternalHref(selectedPoint.notice.sourceUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated rounded-lg hover:border-[var(--tn-cyan)]/45 transition-colors"
                >
                  Official Source
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
