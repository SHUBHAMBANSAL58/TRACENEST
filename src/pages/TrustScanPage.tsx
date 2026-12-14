import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertCircle, ExternalLink, Scale, ScanSearch, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GeometricLoader } from '../components/StatePrimitives';
import { MatchStatusSignal, NoticeVerificationSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import { fetchNotifications, fetchProducts, runTrustScanCheck } from '../lib/dataService';
import { evaluateWarrantyStatus } from '../lib/lifecycle';
import { safeExternalHref } from '../lib/security';
import { evaluateTrustScanVaultContext } from '../lib/singularityV11';
import type { TrustScanReport } from '../types/tracenest';

export function TrustScanPage() {
  const { user, apiFetch } = useAuth();

  const [productName, setProductName] = useState('');
  const [brand, setBrand] = useState('');
  const [modelNumber, setModelNumber] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [barcode, setBarcode] = useState('');
  const [batchNumber, setBatchNumber] = useState('');

  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<TrustScanReport | null>(null);

  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const products = productsQuery.data || [];
  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;

  const runCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim() || !brand.trim()) {
      setError('Enter both product name and brand to run TrustScan.');
      return;
    }
    setError(null);
    setChecking(true);
    try {
      const res = await runTrustScanCheck(
        {
          productName: productName.trim(),
          brand: brand.trim(),
          modelNumber: modelNumber.trim() || undefined,
          manufacturer: manufacturer.trim() || undefined,
          barcode: barcode.trim() || undefined,
          batchNumber: batchNumber.trim() || undefined,
        },
        apiFetch,
      );
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'TrustScan evaluation failed.');
    } finally {
      setChecking(false);
    }
  };

  const toggleCompareProduct = (productId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), productId];
      }
      return [...prev, productId];
    });
  };

  const comparedProducts = products.filter((p) => selectedCompareIds.includes(p.id));
  const vaultContext = report
    ? evaluateTrustScanVaultContext({ query: report.query, ownedProducts: products })
    : null;

  return (
    <AppShell
      title="TrustScan & Smart Buy Intelligence"
      breadcrumb="TRACENEST / TrustScan"
      unreadCount={unreadCount}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-8">
        {/* Left: Pre-Purchase Smart Buy Form */}
        <section className="lg:col-span-5 tn-panel rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <ScanSearch className="w-4 h-4 text-sky-600 dark:text-cyan-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Pre-Purchase Safety &amp; Registry Check
            </h2>
          </div>
          <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">
            Evaluate a product before buying against verified recall notices in TRACENEST. Missing identifiers are explicitly disclosed and official BIS / FSSAI portals are linked for license verification.
          </p>

          <form onSubmit={runCheck} className="space-y-3.5 text-xs">
            <div>
              <label htmlFor="ts-name" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                Product Name *
              </label>
              <input
                id="ts-name"
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g., UltraSlim 10000mAh Power Bank"
                className="w-full px-3 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="ts-brand" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                Brand *
              </label>
              <input
                id="ts-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g., VoltaGrid"
                className="w-full px-3 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ts-model" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                  Model Number
                </label>
                <input
                  id="ts-model"
                  type="text"
                  value={modelNumber}
                  onChange={(e) => setModelNumber(e.target.value)}
                  placeholder="e.g., VG-10K-SLIM"
                  className="w-full px-3 py-2 text-sm font-mono tn-input rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ts-batch" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                  Batch / Lot Code
                </label>
                <input
                  id="ts-batch"
                  type="text"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  placeholder="Optional pre-purchase"
                  className="w-full px-3 py-2 text-sm font-mono tn-input rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ts-mfg" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                  Manufacturer
                </label>
                <input
                  id="ts-mfg"
                  type="text"
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  placeholder="Optional entity name"
                  className="w-full px-3 py-2 text-sm tn-input rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="ts-barcode" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                  Barcode / GTIN
                </label>
                <input
                  id="ts-barcode"
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="e.g., 8901425009123"
                  className="w-full px-3 py-2 text-sm font-mono tn-input rounded-lg"
                />
              </div>
            </div>

            {error && (
              <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setProductName('UltraSlim 10000mAh Power Bank');
                  setBrand('VoltaGrid');
                  setModelNumber('VG-10K-SLIM');
                  setManufacturer('VoltaGrid Electronics');
                }}
                className="text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline"
              >
                Load Sample Notice Probe
              </button>
              <button
                type="submit"
                disabled={checking}
                className="px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap disabled:opacity-60"
              >
                {checking ? 'Evaluating...' : 'Run TrustScan Check'}
              </button>
            </div>
          </form>
        </section>

        {/* Right: TrustScan Evidence Report */}
        <section className="lg:col-span-7 tn-panel rounded-xl p-6 space-y-5">
          {checking ? (
            <GeometricLoader variant="product" label="Scanning verified safety bulletins & identifier rules..." />
          ) : !report ? (
            <div className="py-12 text-center space-y-3">
              <ShieldCheck className="w-8 h-8 text-sky-600/70 dark:text-cyan-400/70 mx-auto" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Evidence-Based Pre-Purchase Report
              </h2>
              <p className="text-xs text-[var(--tn-text-secondary)] max-w-md mx-auto leading-relaxed">
                Submit a product name, brand, and any available identifiers on the left to inspect matching verified recall notices, identifier gaps, and official BIS or FSSAI verification links.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--tn-border)]">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                    {report.query.brand} — {report.query.productName}
                  </h2>
                  <p className="text-xs font-mono text-[var(--tn-text-muted)] tabular-nums">
                    Checked {report.checkedAt.slice(0, 19).replace('T', ' ')}
                    {report.query.modelNumber ? ` · Model ${report.query.modelNumber}` : ''}
                  </p>
                </div>
                <MatchStatusSignal
                  status={
                    report.matchedNotices.some((m) => m.match.matchStatus === 'confirmed_match')
                      ? 'confirmed_match'
                      : report.matchedNotices.length > 0
                        ? 'potential_match'
                        : 'no_match'
                  }
                />
              </div>

              {/* Matching Notices */}
              {report.matchedNotices.length === 0 ? (
                <div className="p-4 rounded-lg tn-panel-elevated text-xs text-[var(--tn-text-secondary)] leading-relaxed">
                  No verified recall notice in the currently monitored TRACENEST dataset matched the supplied fields. Absence of a matching notice never certifies a product as free from risk.
                </div>
              ) : (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-[var(--tn-text-primary)]">
                    Matched Verified Notices ({report.matchedNotices.length})
                  </h3>
                  {report.matchedNotices.map(({ notice, match }) => (
                    <div key={notice.id} className="p-4 rounded-lg tn-panel-elevated space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <MatchStatusSignal status={match.matchStatus} />
                        <NoticeVerificationSignal
                          status={notice.status}
                          verificationStatus={notice.verificationStatus}
                          isSeedData={notice.isSeedData}
                        />
                      </div>
                      <Link
                        to={`/radar/${notice.id}`}
                        className="block font-display text-sm font-semibold text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-400"
                      >
                        {notice.noticeCode} — {notice.title}
                      </Link>
                      <p className="text-xs text-[var(--tn-text-secondary)]">{match.evidence}</p>
                      {safeExternalHref(notice.sourceUrl) && (
                        <a
                          href={safeExternalHref(notice.sourceUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline"
                        >
                          Verify on {notice.issuingAuthority}
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Vault Portfolio & GTIN Integrity Cross-Check */}
              {vaultContext && (
                <div className="p-4 rounded-lg tn-panel-elevated space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-[var(--tn-text-primary)]">
                      Vault Portfolio &amp; GTIN Integrity Cross-Check
                    </h3>
                    <span className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                      {vaultContext.gtinValidation
                        ? vaultContext.gtinValidation.validCheckDigit
                          ? `Valid ${vaultContext.gtinValidation.format} check digit`
                          : 'GTIN format / check-digit mismatch'
                        : 'No GTIN / barcode supplied'}
                    </span>
                  </div>
                  {vaultContext.matchingOwnedProducts.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-[var(--tn-text-secondary)]">
                        Matching item(s) already tracked in your Vault:
                      </p>
                      {vaultContext.matchingOwnedProducts.map((m) => (
                        <div
                          key={m.product.id}
                          className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--tn-border)]"
                        >
                          <Link
                            to={`/vault/${m.product.id}`}
                            className="font-medium text-sky-600 dark:text-cyan-400 hover:underline"
                          >
                            {m.product.brand} {m.product.name} · {m.matchReason}
                          </Link>
                          <MatchStatusSignal status={m.highestMatchStatus} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[var(--tn-text-muted)]">
                      No matching registered item detected in your personal Vault inventory.
                    </p>
                  )}
                  {vaultContext.warnings.map((w, idx) => (
                    <p key={idx} className="text-amber-700 dark:text-amber-300 font-medium">
                      • {w}
                    </p>
                  ))}
                </div>
              )}

              {/* Missing Information Disclosure */}
              {report.missingInformation.length > 0 && (
                <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Missing Pre-Purchase Identifiers
                  </div>
                  <ul className="list-disc pl-5 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                    {report.missingInformation.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Official External Verification Links */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--tn-text-primary)]">
                  Official Regulatory Verification Portals
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {report.verificationLinks.slice(0, 6).map((link, idx) => {
                    const href = safeExternalHref(link.url);
                    if (!href) return null;
                    return (
                      <a
                        key={idx}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-3 rounded-lg tn-panel-elevated hover:border-cyan-400/40 flex items-start justify-between gap-2 text-xs transition-colors"
                      >
                        <div>
                          <p className="font-semibold text-[var(--tn-text-primary)]">{link.authority}</p>
                          <p className="text-[var(--tn-text-muted)] mt-0.5">{link.purpose}</p>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-[var(--tn-text-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs text-[var(--tn-text-muted)] pt-2 border-t border-[var(--tn-border)] leading-relaxed">
                {report.coverageDisclosure}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Product Comparison Studio */}
      <section className="tn-panel rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[var(--tn-text-secondary)]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Vault Product Comparison Studio
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Compare up to 3 registered Vault products side by side using strictly recorded fields and safety match history.
              </p>
            </div>
          </div>
          {!user && (
            <Link to="/login" className="text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline">
              Sign in to compare your Vault items
            </Link>
          )}
        </div>

        {user && products.length > 0 && (
          <>
            <div className="flex flex-wrap gap-2">
              {products.map((p) => {
                const selected = selectedCompareIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleCompareProduct(p.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      selected
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:border-cyan-400/40'
                    }`}
                  >
                    {selected ? '✓ ' : '+ '}
                    {p.brand} {p.name}
                  </button>
                );
              })}
            </div>

            {comparedProducts.length < 2 ? (
              <p className="text-xs text-[var(--tn-text-muted)]">
                Select at least 2 products above to view a side-by-side comparison table.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--tn-border)] text-[var(--tn-text-muted)]">
                      <th className="py-2.5 pr-4 font-medium">Attribute</th>
                      {comparedProducts.map((p) => (
                        <th key={p.id} className="py-2.5 px-3 font-semibold text-[var(--tn-text-primary)]">
                          <Link to={`/vault/${p.id}`} className="hover:text-sky-600 dark:hover:text-cyan-400">
                            {p.name}
                          </Link>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--tn-border)]">
                    <tr>
                      <td className="py-2.5 pr-4 text-[var(--tn-text-muted)]">Brand / Manufacturer</td>
                      {comparedProducts.map((p) => (
                        <td key={p.id} className="py-2.5 px-3 text-[var(--tn-text-secondary)]">
                          {p.brand}
                          {p.manufacturer ? ` · ${p.manufacturer}` : ''}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[var(--tn-text-muted)]">Category / Collection</td>
                      {comparedProducts.map((p) => (
                        <td key={p.id} className="py-2.5 px-3 text-[var(--tn-text-secondary)]">
                          {p.category}
                          {p.collectionName ? ` · ${p.collectionName}` : ''}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[var(--tn-text-muted)]">Model / Batch</td>
                      {comparedProducts.map((p) => (
                        <td key={p.id} className="py-2.5 px-3 font-mono text-[var(--tn-text-primary)] tabular-nums">
                          {p.modelNumber || 'Not recorded'} / {p.batchNumber || p.lotNumber || 'Not recorded'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[var(--tn-text-muted)]">Seller &amp; Value</td>
                      {comparedProducts.map((p) => (
                        <td key={p.id} className="py-2.5 px-3 text-[var(--tn-text-secondary)] tabular-nums">
                          {p.seller || 'Not recorded'}
                          {p.purchasePrice ? ` · ${p.currency || 'INR'} ${p.purchasePrice}` : ''}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[var(--tn-text-muted)]">Warranty Status</td>
                      {comparedProducts.map((p) => {
                        const w = evaluateWarrantyStatus(p.warrantyExpiryDate, user?.warrantyReminderDays ?? 30);
                        return (
                          <td key={p.id} className="py-2.5 px-3 text-[var(--tn-text-secondary)]">
                            {w.label}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[var(--tn-text-muted)]">Safety Match Status</td>
                      {comparedProducts.map((p) => (
                        <td key={p.id} className="py-2.5 px-3">
                          <MatchStatusSignal status={p.highestMatchStatus} />
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </AppShell>
  );
}
