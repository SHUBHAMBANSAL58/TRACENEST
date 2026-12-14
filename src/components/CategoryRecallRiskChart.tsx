import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, BarChart3, PieChart as PieChartIcon } from 'lucide-react';
import {
  buildCategoryRecallRiskDistribution,
  type CategoryRecallRiskBucket,
} from '../lib/vaultAnalytics';
import type { Product, RecallNotice } from '../types/tracenest';

const CATEGORY_PIE_COLORS = [
  '#FF596E',
  '#FFBD57',
  '#35DFFF',
  '#9575FF',
  '#32D6A0',
  '#60A5FA',
  '#FB923C',
  '#94A3B8',
];

interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
  payload?: CategoryRecallRiskBucket;
}

function CategoryRiskTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const bucket = payload[0]?.payload;
  const heading = bucket?.category || label || 'Category';

  return (
    <div className="tn-popover rounded-xl px-3.5 py-2.5 text-xs border border-cyan-400/40 shadow-2xl space-y-1.5 min-w-[215px]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--tn-border)] pb-1">
        <p className="font-mono font-semibold text-[var(--tn-text-primary)]">{heading}</p>
        {bucket && (
          <span className="font-mono text-[10px] text-[var(--tn-cyan)] tabular-nums">
            {bucket.riskSharePct}% risk share
          </span>
        )}
      </div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={String(entry.dataKey || entry.name)}
            className="flex items-center justify-between gap-4"
          >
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
        {bucket && (
          <p className="pt-1 border-t border-[var(--tn-border)] text-[11px] font-mono text-[var(--tn-text-muted)] tabular-nums">
            {bucket.totalProducts} Vault asset{bucket.totalProducts === 1 ? '' : 's'} ·{' '}
            {bucket.publishedNotices} published notice{bucket.publishedNotices === 1 ? '' : 's'}
          </p>
        )}
      </div>
    </div>
  );
}

export function CategoryRecallRiskChart({
  products,
  notices,
  compact = false,
}: {
  products: Product[];
  notices: RecallNotice[];
  compact?: boolean;
}) {
  const [chartView, setChartView] = useState<'stacked_bars' | 'risk_share'>('stacked_bars');

  const buckets = useMemo(
    () => buildCategoryRecallRiskDistribution(products, notices),
    [products, notices],
  );

  const exposedBuckets = useMemo(
    () => buckets.filter((b) => b.riskWeight > 0),
    [buckets],
  );

  const topRiskCategory = exposedBuckets[0] || buckets[0] || null;
  const totalFlagged = useMemo(
    () => buckets.reduce((acc, b) => acc + b.flaggedCount, 0),
    [buckets],
  );

  return (
    <section
      aria-label="Recall risk distribution by product category"
      data-testid="category-recall-risk-section"
      className={`tn-panel rounded-2xl ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'} flex flex-col gap-4 min-w-0`}
    >
      {/* Header & View Mode Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Recall Risk Distribution by Product Category
            </h2>
          </div>
          <p className="text-xs text-[var(--tn-text-secondary)] mt-1">
            Breakdown of confirmed recall matches, potential label reviews, cleared Vault assets, and active notices per category.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex p-0.5 rounded-lg tn-panel-elevated border border-[var(--tn-border)]"
            role="group"
            aria-label="Select category risk chart mode"
          >
            <button
              type="button"
              onClick={() => setChartView('stacked_bars')}
              aria-pressed={chartView === 'stacked_bars'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                chartView === 'stacked_bars'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              <BarChart3 className="w-3 h-3" aria-hidden="true" />
              Risk Breakdown
            </button>
            <button
              type="button"
              onClick={() => setChartView('risk_share')}
              aria-pressed={chartView === 'risk_share'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                chartView === 'risk_share'
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              <PieChartIcon className="w-3 h-3" aria-hidden="true" />
              Exposure Share
            </button>
          </div>
        </div>
      </div>

      {/* Category Exposure KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="tn-panel-elevated rounded-xl px-3.5 py-2.5 flex flex-col gap-0.5 min-w-0">
          <span className="text-[11px] text-[var(--tn-text-muted)]">Top Exposed Category</span>
          <span className="font-mono font-semibold text-[var(--tn-text-primary)]">
            {topRiskCategory ? `${topRiskCategory.shortLabel} (${topRiskCategory.riskSharePct}%)` : 'None'}
          </span>
        </div>
        <div className="tn-panel-elevated rounded-xl px-3.5 py-2.5 flex flex-col gap-0.5 min-w-0">
          <span className="text-[11px] text-[var(--tn-text-muted)]">Active Categories</span>
          <span className="font-mono font-semibold text-[var(--tn-cyan)] tabular-nums">
            {buckets.length} monitored
          </span>
        </div>
        <div className="tn-panel-elevated rounded-xl px-3.5 py-2.5 flex flex-col gap-0.5 min-w-0">
          <span className="text-[11px] text-[var(--tn-text-muted)]">Flagged Assets</span>
          <Link
            to="/vault?status=confirmed_match"
            className="font-mono font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 tabular-nums w-fit"
          >
            {totalFlagged} item{totalFlagged === 1 ? '' : 's'}
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {buckets.length === 0 ? (
        <div className="h-[240px] rounded-xl tn-panel-elevated border border-dashed border-[var(--tn-border-strong)] flex items-center justify-center text-xs text-[var(--tn-text-muted)] px-4 text-center">
          Register products in your Vault or sync published notices to visualize recall risk distribution across product categories.
        </div>
      ) : chartView === 'stacked_bars' ? (
        <div className="h-[265px] w-full" data-testid="chart-category-recall-distribution">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={buckets} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: 'var(--tn-text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(53,223,255,0.08)' }}
                content={<CategoryRiskTooltip />}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar
                dataKey="confirmedMatches"
                name="Confirmed Match"
                stackId="vault"
                fill="#FF596E"
                radius={[0, 0, 0, 0]}
                barSize={26}
              />
              <Bar
                dataKey="potentialMatches"
                name="Potential Match"
                stackId="vault"
                fill="#FFBD57"
                radius={[0, 0, 0, 0]}
                barSize={26}
              />
              <Bar
                dataKey="clearProducts"
                name="No Match / Clear"
                stackId="vault"
                fill="#32D6A0"
                radius={[4, 4, 0, 0]}
                barSize={26}
              />
              <Bar
                dataKey="publishedNotices"
                name="Published Notices"
                fill="#35DFFF"
                radius={[4, 4, 0, 0]}
                barSize={14}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-6 h-[250px] w-full" data-testid="chart-category-risk-share">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip content={<CategoryRiskTooltip />} />
                <Pie
                  data={exposedBuckets.length > 0 ? exposedBuckets : buckets}
                  dataKey={exposedBuckets.length > 0 ? 'riskWeight' : 'totalProducts'}
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={88}
                  paddingAngle={3}
                  isAnimationActive={false}
                  stroke="rgba(15, 23, 42, 0.55)"
                  strokeWidth={2}
                >
                  {(exposedBuckets.length > 0 ? exposedBuckets : buckets).map((entry, idx) => (
                    <Cell
                      key={entry.category}
                      fill={CATEGORY_PIE_COLORS[idx % CATEGORY_PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="md:col-span-6 space-y-2 text-xs">
            {buckets.map((bucket, idx) => (
              <li
                key={bucket.category}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl tn-panel-elevated"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: CATEGORY_PIE_COLORS[idx % CATEGORY_PIE_COLORS.length],
                    }}
                  />
                  <span className="font-medium text-[var(--tn-text-primary)] truncate">
                    {bucket.category}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
                  <span className="text-[var(--tn-text-muted)]">
                    {bucket.confirmedMatches}C · {bucket.potentialMatches}P · {bucket.publishedNotices}N
                  </span>
                  <span className="font-semibold text-[var(--tn-cyan)] w-9 text-right">
                    {bucket.riskSharePct}%
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
