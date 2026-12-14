import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Download, Info } from 'lucide-react';
import {
  buildProductRecallTrendsCsv,
  buildProductRecallTrendsOverTime,
  type ProductRecallTimeTrendPoint,
} from '../lib/vaultAnalytics';
import type { Product, RecallNotice } from '../types/tracenest';

function triggerCsvDownload(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface RecallTrendTooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
  payload?: ProductRecallTimeTrendPoint;
}

function RecallTrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: RecallTrendTooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  return (
    <div className="tn-popover rounded-xl px-3.5 py-2.5 text-xs border border-cyan-400/40 shadow-2xl space-y-1.5 min-w-[210px]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--tn-border)] pb-1">
        <p className="font-mono font-semibold text-[var(--tn-text-primary)]">{label}</p>
        {point && (
          <span className="font-mono text-[10px] text-[var(--tn-text-muted)]">
            {point.distinctAuthorities} authorit{point.distinctAuthorities === 1 ? 'y' : 'ies'}
          </span>
        )}
      </div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={String(entry.dataKey || entry.name)} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--tn-text-secondary)]">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#35DFFF' }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-[var(--tn-text-primary)] tabular-nums">
              {entry.value}
            </span>
          </div>
        ))}
        {point && point.vaultMatchedExposure > 0 && (
          <p className="pt-1 border-t border-[var(--tn-border)] text-[11px] font-mono text-[var(--tn-text-muted)] tabular-nums">
            {point.confirmedExposure} confirmed · {point.potentialExposure} potential
          </p>
        )}
      </div>
    </div>
  );
}

export function ProductRecallTrendsChart({
  products,
  notices,
  compact = false,
}: {
  products: Product[];
  notices: RecallNotice[];
  compact?: boolean;
}) {
  const [windowMonths, setWindowMonths] = useState<6 | 12 | 24>(12);

  const series = useMemo(
    () => buildProductRecallTrendsOverTime(notices, products, { months: windowMonths }),
    [notices, products, windowMonths],
  );

  const summary = useMemo(() => {
    const windowNotices = series.reduce((sum, pt) => sum + pt.publishedNotices, 0);
    const totalExposure = series.reduce((sum, pt) => sum + pt.vaultMatchedExposure, 0);
    const cumulativeTotal = series.length > 0 ? series[series.length - 1].cumulativeNotices : 0;
    let peakPoint: ProductRecallTimeTrendPoint | null = null;
    for (const pt of series) {
      if (!peakPoint || pt.publishedNotices > peakPoint.publishedNotices) {
        peakPoint = pt;
      }
    }
    return { windowNotices, totalExposure, cumulativeTotal, peakPoint };
  }, [series]);

  const xTicks = useMemo(() => {
    if (windowMonths === 6) return series.map((s) => s.monthLabel);
    const step = windowMonths === 24 ? 4 : 2;
    return series
      .filter((_, idx) => idx === series.length - 1 || (series.length - 1 - idx) % step === 0)
      .map((s) => s.monthLabel);
  }, [series, windowMonths]);

  const handleExportCsv = () => {
    const csv = buildProductRecallTrendsCsv(series);
    triggerCsvDownload(
      `tracenest-recall-trends-${windowMonths}m-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    );
  };

  return (
    <section
      aria-label="Product recall trends over time"
      data-testid="chart-product-recall-trends"
      className={`tn-panel rounded-2xl ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'} flex flex-col gap-4 min-w-0`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Product Recall Trends Over Time
            </h2>
          </div>
          <p className="text-xs text-[var(--tn-text-secondary)] mt-1">
            Monthly verified notice volume, cumulative recall growth, and Vault exposure over {windowMonths} months.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Recall trend horizon"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg tn-panel-elevated"
          >
            {([6, 12, 24] as const).map((months) => {
              const active = windowMonths === months;
              return (
                <button
                  key={months}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setWindowMonths(months)}
                  className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                  }`}
                >
                  {months}M
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={notices.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Unboxed Quantitative Telemetry Line */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pb-3 border-b border-[var(--tn-border)] text-xs tabular-nums">
        <div className="flex items-center gap-1.5">
          <span className="text-[var(--tn-text-muted)]">Window Notices</span>
          <span className="font-mono font-semibold text-[var(--tn-text-primary)]" data-testid="trends-window-notices">
            {summary.windowNotices}
          </span>
        </div>
        <span className="text-[var(--tn-border-strong)]" aria-hidden="true">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[var(--tn-text-muted)]">Cumulative Total</span>
          <span className="font-mono font-semibold text-violet-600 dark:text-violet-300" data-testid="trends-cumulative-total">
            {summary.cumulativeTotal}
          </span>
        </div>
        <span className="text-[var(--tn-border-strong)]" aria-hidden="true">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[var(--tn-text-muted)]">Vault Exposure</span>
          <span className="font-mono font-semibold text-red-600 dark:text-red-400" data-testid="trends-vault-exposure">
            {summary.totalExposure}
          </span>
        </div>
        <span className="text-[var(--tn-border-strong)]" aria-hidden="true">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[var(--tn-text-muted)]">Peak Month</span>
          <span className="font-mono font-semibold text-[var(--tn-text-primary)]">
            {summary.peakPoint && summary.peakPoint.publishedNotices > 0
              ? `${summary.peakPoint.monthLabel} (${summary.peakPoint.publishedNotices})`
              : 'No spikes'}
          </span>
        </div>
      </div>

      {notices.length === 0 ? (
        <div className="h-[250px] rounded-xl tn-panel-elevated border border-dashed border-[var(--tn-border-strong)] p-5 flex flex-col items-center justify-center text-center space-y-2.5">
          <Info className="w-6 h-6 text-[var(--tn-cyan)]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--tn-text-primary)]">
            No Published Recall Notices Yet
          </p>
          <p className="text-xs text-[var(--tn-text-secondary)] max-w-md">
            Once verified recall bulletins are published or imported into Recall Radar, monthly velocity and Vault exposure timelines will appear here.
          </p>
          <Link
            to="/radar"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
          >
            Open Recall Radar
          </Link>
        </div>
      ) : (
        <div className="h-[268px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={series} margin={{ top: 10, right: 8, left: -16, bottom: 4 }}>
              <defs>
                <linearGradient id="tnRecallCumulativeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#9575FF" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#9575FF" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
              <XAxis
                dataKey="monthLabel"
                ticks={xTicks}
                tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="monthly"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="cumulative"
                orientation="right"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(53,223,255,0.08)' }}
                content={<RecallTrendTooltip />}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              <Area
                yAxisId="cumulative"
                type="monotone"
                dataKey="cumulativeNotices"
                name="Cumulative Notices"
                stroke="#9575FF"
                strokeWidth={2}
                fill="url(#tnRecallCumulativeGrad)"
                animationDuration={250}
              />
              <Bar
                yAxisId="monthly"
                dataKey="publishedNotices"
                name="Published Recalls"
                fill="#35DFFF"
                radius={[5, 5, 0, 0]}
                barSize={windowMonths === 24 ? 10 : windowMonths === 12 ? 16 : 24}
                animationDuration={250}
              />
              <Line
                yAxisId="monthly"
                type="monotone"
                dataKey="vaultMatchedExposure"
                name="Vault Exposure"
                stroke="#FF596E"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#FF596E' }}
                activeDot={{ r: 5.5, stroke: '#fff', strokeWidth: 1.5 }}
                animationDuration={250}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
