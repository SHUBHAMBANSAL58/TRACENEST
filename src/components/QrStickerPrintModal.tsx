import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, FileText, Printer, QrCode, X } from 'lucide-react';
import {
  AVERY_LABEL_SPECS,
  type AveryLayoutId,
  generateBulkAveryQrPdf,
} from '../lib/pdfGenerators';
import type { Product } from '../types/tracenest';

export function QrStickerPrintModal({
  open,
  onClose,
  products,
  initialSelectedIds,
}: {
  open: boolean;
  onClose: () => void;
  products: Product[];
  initialSelectedIds?: string[];
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [layoutId, setLayoutId] = useState<AveryLayoutId>('5160');
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialSelectedIds && initialSelectedIds.length > 0) {
      setSelectedIds(initialSelectedIds);
    } else {
      setSelectedIds(products.map((p) => p.id));
    }
    setStatusMessage(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialSelectedIds, products, onClose]);

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIds.includes(p.id)),
    [products, selectedIds],
  );

  useEffect(() => {
    if (!open || selectedProducts.length === 0) return;
    let active = true;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://tracenest.app';

    Promise.all(
      selectedProducts.map(async (prod) => {
        const target = prod.passportShareId
          ? `${origin}/passport/${prod.passportShareId}`
          : `${origin}/vault/${prod.id}`;
        const url = await QRCode.toDataURL(target, {
          width: 180,
          margin: 1,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        return [prod.id, url] as const;
      }),
    )
      .then((entries) => {
        if (!active) return;
        setQrDataUrls(Object.fromEntries(entries));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [open, selectedProducts]);

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleDownloadAveryPdf = () => {
    if (selectedProducts.length === 0) return;
    const res = generateBulkAveryQrPdf({
      products: selectedProducts,
      layoutId,
      qrDataUrls,
    });
    setStatusMessage(
      `Downloaded ${res.filename} (${res.labelCount} QR label${res.labelCount === 1 ? '' : 's'} across ${res.pageCount} sheet${res.pageCount === 1 ? '' : 's'}).`,
    );
  };

  const handlePrintSheet = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  if (!open) return null;

  const activeSpec = AVERY_LABEL_SPECS[layoutId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk QR Sticker & Avery PDF Label Generator"
    >
      <div className="tn-panel rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl border border-cyan-500/35">
        <div className="p-5 border-b border-[var(--tn-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-[var(--tn-cyan)]">
              <QrCode className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Bulk QR Code Sticker &amp; Avery Label PDF Generator
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Print multi-item Digital Product Passport QR tags onto standard US Letter Avery die-cut sheets.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR sticker generator"
            className="p-1.5 rounded-lg text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] tn-panel-elevated"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Avery Template Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(Object.keys(AVERY_LABEL_SPECS) as AveryLayoutId[]).map((id) => {
              const spec = AVERY_LABEL_SPECS[id];
              const active = layoutId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLayoutId(id)}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/10 text-[var(--tn-text-primary)]'
                      : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                  }`}
                >
                  <p className="text-xs font-semibold">{spec.name}</p>
                  <p className="text-[11px] text-[var(--tn-text-muted)] mt-1">{spec.description}</p>
                </button>
              );
            })}
          </div>

          {/* Selection Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedIds(products.map((p) => p.id))}
                className="px-2.5 py-1 tn-panel-elevated rounded-lg text-[var(--tn-text-primary)] hover:border-cyan-400/50"
              >
                Select All ({products.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2.5 py-1 tn-panel-elevated rounded-lg text-[var(--tn-text-secondary)]"
              >
                Clear
              </button>
              <span className="font-mono text-[var(--tn-text-muted)]">
                {selectedProducts.length} selected · {activeSpec.cols}×{activeSpec.rows} grid
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={selectedProducts.length === 0}
                onClick={handlePrintSheet}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                Print Sheet
              </button>
              <button
                type="button"
                disabled={selectedProducts.length === 0}
                onClick={handleDownloadAveryPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                Download Avery {layoutId} PDF
              </button>
            </div>
          </div>

          {statusMessage && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Product Picker & Live Label Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 tn-panel-elevated rounded-xl p-3 max-h-72 overflow-y-auto space-y-1.5">
              {products.map((prod) => (
                <label
                  key={prod.id}
                  className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-500/10 cursor-pointer text-xs"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(prod.id)}
                    onChange={() => toggleProduct(prod.id)}
                    className="accent-cyan-500"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-[var(--tn-text-primary)] truncate">{prod.name}</p>
                    <p className="font-mono text-[10px] text-[var(--tn-text-muted)] truncate">
                      {prod.brand} · {prod.modelNumber || 'No Model'} · {prod.batchNumber || prod.lotNumber || 'No Batch'}
                    </p>
                  </div>
                </label>
              ))}
            </div>

            <div className="lg:col-span-7 tn-panel-elevated rounded-xl p-4 max-h-72 overflow-y-auto">
              <p className="text-[11px] font-mono text-[var(--tn-text-muted)] mb-2.5">
                Live Sticker Sheet Preview ({activeSpec.name})
              </p>
              {selectedProducts.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-muted)] py-8 text-center">
                  Select one or more Vault products to preview printable QR stickers.
                </p>
              ) : (
                <div
                  className={`grid gap-2 ${
                    layoutId === '5160' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {selectedProducts.slice(0, 12).map((prod) => (
                    <div
                      key={prod.id}
                      className="p-2.5 rounded-lg bg-white text-slate-900 border border-slate-300 flex items-center gap-2.5 shadow-sm"
                    >
                      {qrDataUrls[prod.id] ? (
                        <img
                          src={qrDataUrls[prod.id]}
                          alt={`QR passport for ${prod.name}`}
                          className="w-12 h-12 shrink-0 rounded"
                        />
                      ) : (
                        <div className="w-12 h-12 shrink-0 bg-slate-100 rounded animate-pulse" />
                      )}
                      <div className="min-w-0 flex-1 text-[10px] leading-tight">
                        <p className="font-bold truncate">
                          {prod.brand} · {prod.name}
                        </p>
                        <p className="font-mono text-slate-600 truncate">
                          MOD: {prod.modelNumber || '—'}
                        </p>
                        <p className="font-mono text-slate-600 truncate">
                          LOT: {prod.batchNumber || prod.lotNumber || '—'}
                        </p>
                        <p className="font-semibold text-cyan-800 mt-0.5 uppercase tracking-wide text-[9px]">
                          TRACENEST · {prod.highestMatchStatus}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
