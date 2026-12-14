import { Download, FileText } from 'lucide-react';
import {
  buildRecallInventoryAnalyticsReport,
  triggerAnalyticsCsvDownload,
} from '../lib/analyticsExport';
import { generateRecallAndInventoryAnalyticsPdf } from '../lib/pdfGenerators';
import type { Product, RecallNotice } from '../types/tracenest';

export interface AnalyticsExportResult {
  format: 'csv' | 'pdf';
  filename: string;
  productCount: number;
  noticeCount: number;
}

export function AnalyticsExportActions({
  products,
  notices,
  warrantyReminderDays = 30,
  filenamePrefix = 'tracenest-recall-inventory-analytics',
  csvLabel = 'Export Analytics CSV',
  pdfLabel = 'Export Analytics PDF',
  onExported,
}: {
  products: Product[];
  notices: RecallNotice[];
  warrantyReminderDays?: number;
  filenamePrefix?: string;
  csvLabel?: string;
  pdfLabel?: string;
  onExported?: (result: AnalyticsExportResult) => void;
}) {
  const disabled = products.length === 0 && notices.length === 0;

  const handleExportCsv = () => {
    const report = buildRecallInventoryAnalyticsReport({
      products,
      notices,
      warrantyReminderDays,
    });
    const res = triggerAnalyticsCsvDownload(
      report,
      `${filenamePrefix}-${report.referenceDateIso}.csv`,
    );
    onExported?.({
      format: 'csv',
      filename: res.filename,
      productCount: res.rowCount,
      noticeCount: res.noticeCount,
    });
  };

  const handleExportPdf = () => {
    const report = buildRecallInventoryAnalyticsReport({
      products,
      notices,
      warrantyReminderDays,
    });
    const res = generateRecallAndInventoryAnalyticsPdf(report, filenamePrefix);
    onExported?.({
      format: 'pdf',
      filename: res.filename,
      productCount: res.productCount,
      noticeCount: res.noticeCount,
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={handleExportCsv}
        disabled={disabled}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
      >
        <Download className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
        <span>{csvLabel}</span>
      </button>
      <button
        type="button"
        onClick={handleExportPdf}
        disabled={disabled}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
      >
        <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{pdfLabel}</span>
      </button>
    </div>
  );
}
