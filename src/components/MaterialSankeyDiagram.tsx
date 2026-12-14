import { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';
import type { MaterialFlowSankeyData, MaterialFlowSankeyNode } from '../types/tracenest';

export function MaterialSankeyDiagram({ data }: { data: MaterialFlowSankeyData }) {
  const { isDark } = useTheme();

  const layout = useMemo(() => {
    const colX: Record<0 | 1 | 2, number> = { 0: 24, 1: 310, 2: 596 };
    const nodeWidth = 210;
    const width = 830;
    const colPositions = new Map<string, { x: number; y: number; h: number; node: MaterialFlowSankeyNode }>();

    const total = Math.max(1, data.totalMassGrams);
    const maxColumnHeight = 250;

    ([0, 1, 2] as const).forEach((col) => {
      const colNodes = data.nodes.filter((n) => n.column === col);
      let cursorY = 24;
      for (const node of colNodes) {
        const h = Math.max(32, Math.round((node.grams / total) * maxColumnHeight));
        colPositions.set(node.id, {
          x: colX[col],
          y: cursorY,
          h,
          node,
        });
        cursorY += h + 16;
      }
    });

    const maxBottom = Math.max(
      260,
      ...Array.from(colPositions.values()).map((p) => p.y + p.h + 24),
    );

    const sourceOffsets = new Map<string, number>();
    const targetOffsets = new Map<string, number>();

    const ribbons = data.links
      .map((link) => {
        const src = colPositions.get(link.sourceId);
        const dst = colPositions.get(link.targetId);
        if (!src || !dst) return null;

        const thickness = Math.max(
          4,
          Math.min(src.h, dst.h, Math.round((link.grams / total) * maxColumnHeight)),
        );
        const syOffset = sourceOffsets.get(link.sourceId) ?? 0;
        const tyOffset = targetOffsets.get(link.targetId) ?? 0;
        sourceOffsets.set(link.sourceId, syOffset + thickness);
        targetOffsets.set(link.targetId, tyOffset + thickness);

        const y1Top = src.y + Math.min(src.h - thickness, syOffset);
        const y1Bot = y1Top + thickness;
        const y2Top = dst.y + Math.min(dst.h - thickness, tyOffset);
        const y2Bot = y2Top + thickness;
        const x1 = src.x + nodeWidth;
        const x2 = dst.x;
        const cx = (x1 + x2) / 2;
        const d = [
          `M ${x1} ${y1Top}`,
          `C ${cx} ${y1Top}, ${cx} ${y2Top}, ${x2} ${y2Top}`,
          `L ${x2} ${y2Bot}`,
          `C ${cx} ${y2Bot}, ${cx} ${y1Bot}, ${x1} ${y1Bot}`,
          'Z',
        ].join(' ');

        return {
          id: link.id,
          d,
          label: link.label,
          tone: src.node.tone,
        };
      })
      .filter(Boolean) as Array<{
      id: string;
      d: string;
      label: string;
      tone: 'nominal' | 'warning' | 'neutral';
    }>;

    return {
      width,
      height: maxBottom,
      nodeWidth,
      positions: Array.from(colPositions.values()),
      ribbons,
    };
  }, [data]);

  if (data.nodes.length === 0 || data.totalMassGrams === 0) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900/70 p-6 text-sm text-[var(--tn-text-secondary)]">
        No material mass declarations recorded for this product yet. Add a material declaration below to build a mass-conserved flow diagram.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--tn-text-secondary)]">
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span>
            Total Mass: <strong className="text-[var(--tn-text-primary)]">{data.totalMassGrams} g</strong>
          </span>
          <span>
            Recycled Content:{' '}
            <strong className="text-[var(--tn-text-primary)]">{data.recycledSharePct}%</strong> ({data.recycledMassGrams} g)
          </span>
          <span>
            Unattributed HW BOM Nodes:{' '}
            <strong className="text-[var(--tn-text-primary)]">{data.unattributedBomCount}</strong>
          </span>
        </div>
        <span className="text-[var(--tn-text-muted)]">Material Inputs → Subassemblies → Recovery / Residual</span>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-950/70 overflow-x-auto">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="w-full min-w-[680px] h-auto block"
          role="img"
          aria-label="Mass-conserved product material flow Sankey diagram"
        >
          <text x={24} y={14} className="fill-slate-500 dark:fill-slate-400 text-[10px] font-semibold">
            MATERIAL INPUTS
          </text>
          <text x={310} y={14} className="fill-slate-500 dark:fill-slate-400 text-[10px] font-semibold">
            BOM ASSEMBLIES
          </text>
          <text x={596} y={14} className="fill-slate-500 dark:fill-slate-400 text-[10px] font-semibold">
            END-OF-LIFE STREAM
          </text>

          {layout.ribbons.map((ribbon) => (
            <path
              key={ribbon.id}
              d={ribbon.d}
              fill={ribbon.tone === 'warning' ? '#f59e0b' : isDark ? '#38bdf8' : '#3b82f6'}
              fillOpacity={isDark ? 0.34 : 0.28}
            >
              <title>{ribbon.label}</title>
            </path>
          ))}

          {layout.positions.map(({ x, y, h, node }) => {
            const fill = isDark
              ? node.tone === 'warning'
                ? '#332712'
                : '#141f35'
              : node.tone === 'warning'
                ? '#fffbeb'
                : '#f8fafc';
            const stroke =
              node.tone === 'warning'
                ? '#d97706'
                : isDark
                  ? '#334155'
                  : '#cbd5e1';
            return (
              <g key={node.id}>
                <rect
                  x={x}
                  y={y}
                  width={layout.nodeWidth}
                  height={h}
                  rx={8}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={1.25}
                />
                <text
                  x={x + 10}
                  y={y + Math.min(20, h / 2 + 4)}
                  className="fill-slate-900 dark:fill-slate-100 text-[11px] font-medium"
                >
                  {node.label.length > 29 ? `${node.label.slice(0, 28)}…` : node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <p className="text-xs text-[var(--tn-text-muted)]">{data.nonCertificationNotice}</p>
    </div>
  );
}
