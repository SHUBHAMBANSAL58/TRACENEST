import { useMemo } from 'react';
import {
  Area,
  AreaChart,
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
import { Download, FileText, Info, ShieldAlert, TrendingUp } from 'lucide-react';
import { evaluateForecastTransparency } from '../lib/forecastTransparency';
import { generateRiskForecastPdf } from '../lib/pdfGenerators';
import {
  buildCategoryRecallTrends12Months,
  buildInventoryRiskForecast,
  buildRiskForecastCsv,
} from '../lib/vaultAnalytics';
import type { Product, RecallNotice } from '../types/tracenest';

function triggerBlobDownload(filename: string, content: string | Blob, mimeType?: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

function GlassChartTooltip({
  active,
  payload,
  label,
  suffix = '',
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
  suffix?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="tn-popover rounded-xl px-3.5 py-2.5 text-xs border border-cyan-400/40 shadow-2xl space-y-1.5 min-w-[185px]">
      <p className="font-mono font-semibold text-[var(--tn-text-primary)] border-b border-[var(--tn-border)] pb-1">
        {label}
      </p>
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
              {suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardRiskCharts({
  products,
  notices,
  stacked = false,
  compact = false,
}: {
  products: Product[];
  notices: RecallNotice[];
  stacked?: boolean;
  compact?: boolean;
}) {
  const trendData = useMemo(
    () => buildCategoryRecallTrends12Months(notices, products),
    [notices, products],
  );

  const forecastData = useMemo(
    () => buildInventoryRiskForecast(products, notices),
    [products, notices],
  );

  const transparency = useMemo(
    () => evaluateForecastTransparency(products, notices),
    [products, notices],
  );

  const peakPredictedPct = useMemo(
    () => Math.max(0, ...forecastData.map((point) => point.projectedRiskScore)),
    [forecastData],
  );

  const handleExportForecastCsv = () => {
    const csv = buildRiskForecastCsv(forecastData);
    triggerBlobDownload(
      `tracenest-risk-forecast-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
  };

  const handleExportForecastPdf = () => {
    generateRiskForecastPdf({
      forecast: forecastData,
      trends: trendData,
      productCount: products.length,
    });
  };

  return (
    <section
      aria-label="Recall risk trend analytics and predictive forecasting"
      className={`grid grid-cols-1 ${stacked ? '' : 'xl:grid-cols-12'} ${compact ? 'gap-4' : 'gap-6'}`}
    >
      {/* 12-Month Recall Risk Trends by Product Category */}
      <div className={`${stacked ? '' : 'xl:col-span-6'} tn-panel rounded-2xl ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'} flex flex-col gap-4 min-w-0`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                12-Month Recall Risk Trends by Category
              </h2>
            </div>
            <p className="text-xs text-[var(--tn-text-secondary)] mt-1">
              Rolling category notice velocity and composite exposure index across the last 12 months.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[var(--tn-cyan)] px-2 py-0.5 rounded-md tn-panel-elevated">
            {notices.length} Published Notices
          </span>
        </div>

        <div className="h-[260px] w-full" data-testid="chart-12m-recall-trends">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="tnGradAppliances" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#35DFFF" stopOpacity={0.38} />
                  <stop offset="95%" stopColor="#35DFFF" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="tnGradElectronics" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#9575FF" stopOpacity={0.36} />
                  <stop offset="95%" stopColor="#9575FF" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="tnGradFoodCare" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FFBD57" stopOpacity={0.34} />
                  <stop offset="95%" stopColor="#FFBD57" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
              <XAxis
                dataKey="monthLabel"
                tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ stroke: 'rgba(53,223,255,0.45)', strokeWidth: 1.5, strokeDasharray: '4 4' }}
                content={<GlassChartTooltip />}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area
                type="monotone"
                dataKey="appliances"
                name="Appliances"
                stroke="#35DFFF"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#tnGradAppliances)"
                animationDuration={850}
              />
              <Area
                type="monotone"
                dataKey="electronics"
                name="Electronics"
                stroke="#9575FF"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#tnGradElectronics)"
                animationDuration={950}
              />
              <Area
                type="monotone"
                dataKey="foodAndCare"
                name="Food & Care"
                stroke="#FFBD57"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#tnGradFoodCare)"
                animationDuration={1050}
              />
              <Line
                type="monotone"
                dataKey="riskIndex"
                name="Risk Index"
                stroke="#FF596E"
                strokeWidth={2}
                dot={{ r: 2.5, fill: '#FF596E' }}
                activeDot={{ r: 5, stroke: '#fff', strokeWidth: 1.5 }}
                animationDuration={1100}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Predictive Inventory Risk Forecasting with One-Click PDF & CSV Export */}
      <div className={`${stacked ? '' : 'xl:col-span-6'} tn-panel rounded-2xl ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'} flex flex-col gap-4 min-w-0`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--tn-violet)]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Predictive Inventory Risk Forecasting
              </h2>
            </div>
            <p className="text-xs text-[var(--tn-text-secondary)] mt-1">
              6-month projected recall &amp; warranty risk horizon ({peakPredictedPct}% peak forecast across {products.length} item{products.length === 1 ? '' : 's'}).
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportForecastCsv}
              disabled={transparency.status !== 'ready'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportForecastPdf}
              disabled={transparency.status !== 'ready'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap disabled:opacity-45"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              Export PDF
            </button>
          </div>
        </div>

        {transparency.status === 'insufficient_data' ? (
          <div
            data-testid="forecast-insufficient-data"
            className="h-[260px] rounded-xl tn-panel-elevated border border-dashed border-[var(--tn-border-strong)] p-5 flex flex-col items-center justify-center text-center space-y-2"
          >
            <Info className="w-6 h-6 text-amber-500 dark:text-amber-300" aria-hidden="true" />
            <p className="text-sm font-semibold text-[var(--tn-text-primary)]">
              Insufficient Historical Data for Forecast
            </p>
            <p className="text-xs text-[var(--tn-text-secondary)] max-w-md">
              TRACENEST requires at least {transparency.minRequiredProducts} registered products and{' '}
              {transparency.minRequiredNotices} published safety notice before projecting a 6-month risk horizon.
              Current inputs: {transparency.productCount} product(s) and {transparency.publishedNoticeCount}{' '}
              notice(s).
            </p>
          </div>
        ) : (
          <div className="h-[260px] w-full" data-testid="chart-predictive-risk-forecast">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={forecastData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="tnForecastBand" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#9575FF" stopOpacity={0.34} />
                    <stop offset="95%" stopColor="#35DFFF" stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
                <XAxis
                  dataKey="horizonLabel"
                  tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(53,223,255,0.08)' }}
                  content={<GlassChartTooltip suffix="%" />}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="confidenceHigh"
                  name="Upper Confidence"
                  stroke="rgba(149, 117, 255, 0.55)"
                  strokeDasharray="4 4"
                  fill="url(#tnForecastBand)"
                  animationDuration={800}
                />
                <Bar
                  dataKey="projectedRiskScore"
                  name="Projected Risk"
                  fill="#35DFFF"
                  radius={[6, 6, 0, 0]}
                  barSize={22}
                  animationDuration={950}
                />
                <Line
                  type="monotone"
                  dataKey="mitigationTarget"
                  name="Mitigated Target"
                  stroke="#39D6A3"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#39D6A3' }}
                  activeDot={{ r: 5.5, stroke: '#fff', strokeWidth: 1.5 }}
                  animationDuration={1100}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}

        <details
          data-testid="forecast-methodology-disclosure"
          className="rounded-xl tn-panel-elevated px-3.5 py-2.5 text-[11px] text-[var(--tn-text-secondary)]"
        >
          <summary className="cursor-pointer font-medium text-[var(--tn-text-primary)] flex items-center justify-between gap-2">
            <span>Forecast Methodology, Assumptions &amp; Limitations</span>
            <span className="font-mono text-[10px] text-[var(--tn-text-muted)]">
              {transparency.status === 'ready' ? 'Heuristic Index' : 'Gated'}
            </span>
          </summary>
          <div className="mt-2.5 pt-2.5 border-t border-[var(--tn-border)] space-y-1.5 leading-relaxed">
            <p>
              <strong className="text-[var(--tn-text-primary)]">Input data:</strong>{' '}
              {transparency.inputDataSummary}
            </p>
            <p>
              <strong className="text-[var(--tn-text-primary)]">Method:</strong>{' '}
              {transparency.methodSummary}
            </p>
            <p>
              <strong className="text-[var(--tn-text-primary)]">Horizon:</strong>{' '}
              {transparency.horizonSummary}
            </p>
            <p>
              <strong className="text-[var(--tn-text-primary)]">Assumptions:</strong>{' '}
              {transparency.assumptions.join(' ')}
            </p>
            <p>
              <strong className="text-[var(--tn-text-primary)]">Limitations:</strong>{' '}
              {transparency.limitations.join(' ')}
            </p>
          </div>
        </details>
      </div>
    </section>
  );
}
