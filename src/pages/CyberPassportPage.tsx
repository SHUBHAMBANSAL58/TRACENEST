import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  History,
  Info,
  Plus,
  ShieldCheck,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AnimatedCounter, EmptyCommandState, GeometricLoader } from '../components/StatePrimitives';
import { useAuth } from '../context/AuthContext';
import { useInvestigationTray } from '../lib/investigationTray';
import { safeExternalHref } from '../lib/security';
import { evaluateCyberSupportStatus } from '../lib/apex';
import { evaluateCyberPassportReadiness } from '../lib/singularityV11';
import {
  buildCyberPassportCycloneDxExport,
  buildCyberPassportSnapshot,
  buildCyberRemediationPlan,
} from '../lib/v14Dominion';
import {
  addCyberAdvisoryRecord,
  addCyberComponentRecord,
  addFirmwareUpdateRecord,
  fetchCyberPassports,
  fetchProducts,
  importCyberPassportSbom,
  parseSbomPreview,
  reviewCyberPassportRecord,
  saveCyberPassportRecord,
} from '../lib/dataService';
import type { CyberPassport, CyberReviewStatus, CyberSoftwareComponent } from '../types/tracenest';

const SAMPLE_CYCLONEDX_SBOM = JSON.stringify(
  {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    metadata: {
      component: {
        name: 'VoltaGrid-PD-Firmware',
        version: '1.2.4',
      },
    },
    components: [
      {
        'bom-ref': 'pkg-usbpd',
        name: 'usb-pd-controller-stack',
        version: '1.2.4',
        purl: 'pkg:generic/usb-pd-controller-stack@1.2.4',
        licenses: [{ license: { id: 'Apache-2.0' } }],
        supplier: { name: 'VoltaGrid Electronics' },
      },
      {
        'bom-ref': 'pkg-tinycrypt',
        name: 'tinycrypt',
        version: '0.2.8',
        purl: 'pkg:generic/tinycrypt@0.2.8',
        licenses: [{ license: { id: 'BSD-3-Clause' } }],
        supplier: { name: 'Intel TinyCrypt' },
      },
    ],
    dependencies: [{ ref: 'pkg-usbpd', dependsOn: ['pkg-tinycrypt'] }],
  },
  null,
  2,
);

function ReviewSignal({ status }: { status: CyberReviewStatus }) {
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Verified Documentation
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-300">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Rejected / Needs Correction
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Pending Reviewer Verification
    </span>
  );
}

export function CyberPassportPage() {
  const { user, apiFetch } = useAuth();
  const { isPinned, pinItem, unpinItem } = useInvestigationTray();
  const queryClient = useQueryClient();
  const isReviewerOrAdmin = user?.role === 'reviewer' || user?.role === 'admin';

  const [scope, setScope] = useState<'mine' | 'review_queue'>('mine');
  const [selectedPassportId, setSelectedPassportId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create/link cyber passport form state
  const [formProductId, setFormProductId] = useState('');
  const [formFirmware, setFormFirmware] = useState('');
  const [formRuntime, setFormRuntime] = useState('');
  const [formSupportEnd, setFormSupportEnd] = useState('');
  const [formSbomText, setFormSbomText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // SBOM importer state
  const [sbomDraft, setSbomDraft] = useState('');
  const [sbomPreview, setSbomPreview] = useState<{
    format: 'cyclonedx_json' | 'spdx_json';
    title: string;
    components: CyberSoftwareComponent[];
  } | null>(null);
  const [sbomError, setSbomError] = useState<string | null>(null);

  // Manual component form state
  const [cmpName, setCmpName] = useState('');
  const [cmpVersion, setCmpVersion] = useState('');
  const [cmpLicense, setCmpLicense] = useState('');
  const [cmpPurl, setCmpPurl] = useState('');
  const [cmpSupplier, setCmpSupplier] = useState('');
  const [cmpError, setCmpError] = useState<string | null>(null);

  // Firmware update form state
  const [fwVersion, setFwVersion] = useState('');
  const [fwDate, setFwDate] = useState(new Date().toISOString().slice(0, 10));
  const [fwNotes, setFwNotes] = useState('');
  const [fwSourceUrl, setFwSourceUrl] = useState('');
  const [fwError, setFwError] = useState<string | null>(null);

  // Advisory form state
  const [advCode, setAdvCode] = useState('');
  const [advTitle, setAdvTitle] = useState('');
  const [advSeverity, setAdvSeverity] = useState('');
  const [advAffected, setAdvAffected] = useState('');
  const [advDate, setAdvDate] = useState(new Date().toISOString().slice(0, 10));
  const [advUrl, setAdvUrl] = useState('');
  const [advError, setAdvError] = useState<string | null>(null);

  // Reviewer note state
  const [reviewNotes, setReviewNotes] = useState('');
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const passportsQuery = useQuery({
    queryKey: ['cyber-passports', user?.uid, scope],
    queryFn: () => fetchCyberPassports(user!, apiFetch, scope),
    enabled: Boolean(user),
  });

  const products = productsQuery.data || [];
  const passports = passportsQuery.data || [];

  useEffect(() => {
    if (products.length > 0 && !formProductId) {
      setFormProductId(products[0].id);
    }
  }, [products, formProductId]);

  useEffect(() => {
    if (passports.length === 0) {
      setSelectedPassportId(null);
      return;
    }
    if (!selectedPassportId || !passports.some((p) => p.id === selectedPassportId)) {
      setSelectedPassportId(passports[0].id);
    }
  }, [passports, selectedPassportId]);

  const activePassport: CyberPassport | undefined = useMemo(
    () => passports.find((p) => p.id === selectedPassportId),
    [passports, selectedPassportId],
  );

  const summaryStats = useMemo(() => {
    const verifiedCount = passports.filter((p) => p.reviewStatus === 'verified').length;
    const eosWarningCount = passports.filter((p) => {
      const ev = evaluateCyberSupportStatus(p.supportEndDate);
      return ev.status === 'ending_soon' || ev.status === 'end_of_support';
    }).length;
    const componentCount = passports.reduce((sum, p) => sum + p.components.length, 0);
    return {
      total: passports.length,
      verifiedCount,
      eosWarningCount,
      componentCount,
    };
  }, [passports]);

  const invalidatePassports = () => {
    queryClient.invalidateQueries({ queryKey: ['cyber-passports'] });
  };

  const createPassportMutation = useMutation({
    mutationFn: () => {
      const targetProd = products.find((p) => p.id === formProductId);
      if (!targetProd) throw new Error('Select a Vault product first.');
      if (!formFirmware.trim()) throw new Error('Enter the current firmware or software version.');
      const existing = passports.find((p) => p.productId === targetProd.id);
      return saveCyberPassportRecord(
        user!,
        {
          productId: targetProd.id,
          productName: targetProd.name,
          brand: targetProd.brand,
          firmwareVersion: formFirmware.trim(),
          osOrRuntime: formRuntime.trim() || undefined,
          supportEndDate: formSupportEnd.trim() || undefined,
          sbomJson: formSbomText.trim() || undefined,
          existingPassport: existing,
        },
        apiFetch,
      );
    },
    onSuccess: (saved) => {
      setFormError(null);
      setShowCreateForm(false);
      setFormFirmware('');
      setFormRuntime('');
      setFormSupportEnd('');
      setFormSbomText('');
      setSelectedPassportId(saved.id);
      invalidatePassports();
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to save Cyber Passport.');
    },
  });

  const previewSbomMutation = useMutation({
    mutationFn: () => parseSbomPreview(sbomDraft, apiFetch),
    onSuccess: (parsed) => {
      setSbomError(null);
      setSbomPreview(parsed);
    },
    onError: (err) => {
      setSbomPreview(null);
      setSbomError(err instanceof Error ? err.message : 'Invalid SBOM JSON.');
    },
  });

  const importSbomMutation = useMutation({
    mutationFn: () => importCyberPassportSbom(user!, activePassport!, sbomDraft, apiFetch),
    onSuccess: () => {
      setSbomError(null);
      setSbomPreview(null);
      setSbomDraft('');
      invalidatePassports();
    },
    onError: (err) => {
      setSbomError(err instanceof Error ? err.message : 'Failed to import SBOM.');
    },
  });

  const addComponentMutation = useMutation({
    mutationFn: () => {
      if (!cmpName.trim() || !cmpVersion.trim()) {
        throw new Error('Component name and version are required.');
      }
      return addCyberComponentRecord(
        user!,
        activePassport!,
        {
          name: cmpName.trim(),
          version: cmpVersion.trim(),
          license: cmpLicense.trim() || undefined,
          purl: cmpPurl.trim() || undefined,
          supplier: cmpSupplier.trim() || undefined,
        },
        apiFetch,
      );
    },
    onSuccess: () => {
      setCmpError(null);
      setCmpName('');
      setCmpVersion('');
      setCmpLicense('');
      setCmpPurl('');
      setCmpSupplier('');
      invalidatePassports();
    },
    onError: (err) => {
      setCmpError(err instanceof Error ? err.message : 'Failed to add software component.');
    },
  });

  const addFirmwareMutation = useMutation({
    mutationFn: () => {
      if (!fwVersion.trim() || !fwNotes.trim()) {
        throw new Error('Firmware version and release notes are required.');
      }
      return addFirmwareUpdateRecord(
        user!,
        activePassport!,
        {
          version: fwVersion.trim(),
          releaseDate: fwDate,
          notes: fwNotes.trim(),
          sourceUrl: fwSourceUrl.trim() || undefined,
        },
        apiFetch,
      );
    },
    onSuccess: () => {
      setFwError(null);
      setFwVersion('');
      setFwNotes('');
      setFwSourceUrl('');
      invalidatePassports();
    },
    onError: (err) => {
      setFwError(err instanceof Error ? err.message : 'Failed to record firmware update.');
    },
  });

  const addAdvisoryMutation = useMutation({
    mutationFn: () => {
      if (!advCode.trim() || !advTitle.trim() || !advUrl.trim()) {
        throw new Error('Advisory code, title, and source URL are required.');
      }
      return addCyberAdvisoryRecord(
        user!,
        activePassport!,
        {
          advisoryCode: advCode.trim(),
          title: advTitle.trim(),
          severityNote: advSeverity.trim() || 'Manufacturer advisory notice',
          affectedVersions: advAffected.trim() || 'See source',
          publishedDate: advDate,
          sourceUrl: advUrl.trim(),
        },
        apiFetch,
      );
    },
    onSuccess: () => {
      setAdvError(null);
      setAdvCode('');
      setAdvTitle('');
      setAdvSeverity('');
      setAdvAffected('');
      setAdvUrl('');
      invalidatePassports();
    },
    onError: (err) => {
      setAdvError(err instanceof Error ? err.message : 'Failed to add manufacturer advisory.');
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (decision: 'verified' | 'rejected') =>
      reviewCyberPassportRecord(user!, activePassport!, decision, reviewNotes.trim() || undefined, apiFetch),
    onSuccess: () => {
      setReviewNotes('');
      invalidatePassports();
    },
  });

  const handleSbomFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setSbomDraft(text);
      setSbomError(null);
      setSbomPreview(null);
    } catch {
      setSbomError('Unable to read the selected JSON file.');
    }
  };

  const activeSupportEval = activePassport
    ? evaluateCyberSupportStatus(activePassport.supportEndDate)
    : null;
  const activeReadiness = activePassport
    ? evaluateCyberPassportReadiness(activePassport)
    : null;
  const activeRemediation =
    activePassport && activeReadiness
      ? buildCyberRemediationPlan(activePassport, activeReadiness)
      : [];

  const downloadCyberFile = (filename: string, contents: string) => {
    const blob = new Blob([contents], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportMessage(`Exported ${filename}.`);
  };

  const openUpdateForActivePassport = () => {
    if (!activePassport) return;
    setFormProductId(activePassport.productId);
    setFormFirmware(activePassport.firmwareVersion);
    setFormRuntime(activePassport.osOrRuntime || '');
    setFormSupportEnd(activePassport.supportEndDate || '');
    setShowCreateForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AppShell
      title="Cyber Passport Studio"
      breadcrumb="TRACENEST / Product Cyber Intelligence"
      primaryAction={
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          {showCreateForm ? 'Close Form' : 'Link Cyber Passport'}
        </button>
      }
    >
      {/* Non-Testing Disclosure */}
      <div className="mb-6 p-4 rounded-xl tn-panel flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">
          <strong className="font-semibold text-[var(--tn-text-primary)]">Cybersecurity Verification Scope:</strong>{' '}
          Cyber Passports store user-submitted and manufacturer-published firmware versions, CycloneDX/SPDX SBOM manifests, and end-of-support disclosures. TRACENEST has <strong>not</strong> independently penetration-tested or certified any product&apos;s cybersecurity.
        </p>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="tn-panel rounded-xl p-4">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Cyber Passports</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            <AnimatedCounter value={summaryStats.total} />
          </p>
        </div>
        <div className="tn-panel rounded-xl p-4">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Verified Records</p>
          <p className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            <AnimatedCounter value={summaryStats.verifiedCount} />
          </p>
        </div>
        <div className="tn-panel rounded-xl p-4">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">EoS Alerts (&le;90d)</p>
          <p className="font-display text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            <AnimatedCounter value={summaryStats.eosWarningCount} />
          </p>
        </div>
        <div className="tn-panel rounded-xl p-4">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Tracked Components</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            <AnimatedCounter value={summaryStats.componentCount} />
          </p>
        </div>
      </div>

      {/* Reviewer Scope Toggle */}
      {isReviewerOrAdmin && user?.authMode !== 'firebase' && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScope('mine')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
              scope === 'mine'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            My Cyber Passports
          </button>
          <button
            type="button"
            onClick={() => setScope('review_queue')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
              scope === 'review_queue'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            Reviewer Verification Queue
          </button>
        </div>
      )}

      {/* Initialize / Update Cyber Passport Drawer */}
      {showCreateForm && (
        <section className="mb-8 tn-panel rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
            Initialize or Update Cyber Passport
          </h2>
          {formError && (
            <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <label htmlFor="cp-product" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                Vault Product *
              </label>
              <select
                id="cp-product"
                value={formProductId}
                onChange={(e) => setFormProductId(e.target.value)}
                className="tn-input w-full px-3 py-2 rounded-lg"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.brand} · {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cp-fw" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                Firmware Version *
              </label>
              <input
                id="cp-fw"
                type="text"
                value={formFirmware}
                onChange={(e) => setFormFirmware(e.target.value)}
                placeholder="e.g., 2.5.0"
                className="tn-input w-full px-3 py-2 font-mono rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="cp-runtime" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                OS / Runtime / MCU
              </label>
              <input
                id="cp-runtime"
                type="text"
                value={formRuntime}
                onChange={(e) => setFormRuntime(e.target.value)}
                placeholder="e.g., FreeRTOS 10.5 / ESP32"
                className="tn-input w-full px-3 py-2 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="cp-eos" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
                Support End Date (EoS)
              </label>
              <input
                id="cp-eos"
                type="date"
                value={formSupportEnd}
                onChange={(e) => setFormSupportEnd(e.target.value)}
                className="tn-input w-full px-3 py-2 rounded-lg"
              />
            </div>
          </div>

          <div className="text-xs">
            <label htmlFor="cp-sbom" className="block text-[var(--tn-text-secondary)] font-medium mb-1">
              Optional CycloneDX / SPDX JSON SBOM
            </label>
            <textarea
              id="cp-sbom"
              rows={4}
              value={formSbomText}
              onChange={(e) => setFormSbomText(e.target.value)}
              placeholder='Paste CycloneDX ("bomFormat": "CycloneDX") or SPDX JSON here...'
              className="tn-input w-full px-3 py-2 font-mono text-xs rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={createPassportMutation.isPending || products.length === 0}
              onClick={() => createPassportMutation.mutate()}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap disabled:opacity-60 transition-colors"
            >
              {createPassportMutation.isPending ? 'Saving...' : 'Save Cyber Passport'}
            </button>
            <button
              type="button"
              onClick={() => setFormSbomText(SAMPLE_CYCLONEDX_SBOM)}
              className="tn-panel-elevated px-3 py-2 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap transition-colors"
            >
              Load Sample CycloneDX
            </button>
          </div>
        </section>
      )}

      {passportsQuery.isLoading ? (
        <div className="tn-panel rounded-xl p-10">
          <GeometricLoader variant="product" label="Loading Cyber Passports..." />
        </div>
      ) : passports.length === 0 ? (
        <EmptyCommandState
          icon={Cpu}
          title="No Cyber Passports Linked Yet"
          description="Link any product from your Vault to track firmware versions, CycloneDX/SPDX software components, manufacturer security advisories, and end-of-support timelines."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Device Passport List */}
          <aside className="lg:col-span-4 min-w-0 space-y-3">
            <h2 className="text-xs font-semibold text-[var(--tn-text-muted)] uppercase tracking-wider px-1">
              Registered Devices
            </h2>
            {passports.map((item) => {
              const active = item.id === activePassport?.id;
              const eos = evaluateCyberSupportStatus(item.supportEndDate);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedPassportId(item.id);
                    setSbomPreview(null);
                    setSbomError(null);
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    active
                      ? 'bg-blue-600/15 border-blue-500/50 text-[var(--tn-text-primary)] shadow-sm'
                      : 'tn-panel-interactive text-[var(--tn-text-primary)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-xs text-[var(--tn-text-muted)]">
                      {item.brand}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-sky-600 dark:text-cyan-400">
                      v{item.firmwareVersion}
                    </span>
                  </div>
                  <p className="font-display text-sm font-semibold mb-2">{item.productName}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--tn-text-secondary)]">
                      {item.components.length} component(s)
                    </span>
                    <span
                      className={
                        eos.status === 'end_of_support'
                          ? 'text-red-600 dark:text-red-400 font-medium'
                          : eos.status === 'ending_soon'
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : 'text-[var(--tn-text-secondary)]'
                      }
                    >
                      {item.supportEndDate ? `EoS ${item.supportEndDate}` : 'EoS unrecorded'}
                    </span>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Right: Active Cyber Passport Details */}
          {activePassport && activeSupportEval && (
            <div className="lg:col-span-8 min-w-0 space-y-6">
              {/* Overview Card */}
              <section className="tn-panel rounded-xl p-6 space-y-4">
                <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-[var(--tn-text-muted)] mb-1 break-words">
                      {activePassport.brand} · Linked Vault ID{' '}
                      <Link
                        to={`/vault/${activePassport.productId}`}
                        className="font-mono text-sky-600 dark:text-cyan-400 hover:underline"
                      >
                        {activePassport.productId}
                      </Link>
                    </p>
                    <h2 className="font-display text-xl font-bold text-[var(--tn-text-primary)] break-words">
                      {activePassport.productName}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <ReviewSignal status={activePassport.reviewStatus} />
                    <button
                      type="button"
                      onClick={() => {
                        if (isPinned(activePassport.id)) {
                          unpinItem(activePassport.id);
                        } else {
                          pinItem({
                            id: activePassport.id,
                            kind: 'passport',
                            label: activePassport.productName,
                            sublabel: `${activePassport.brand} · v${activePassport.firmwareVersion}`,
                            to: '/cyber',
                          });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
                        isPinned(activePassport.id)
                          ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                          : 'tn-panel-elevated border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                      }`}
                    >
                      {isPinned(activePassport.id) ? (
                        <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {isPinned(activePassport.id) ? 'Pinned' : 'Pin Passport'}
                    </button>
                    <Link
                      to={`/intelligence?tab=assistant&productId=${encodeURIComponent(
                        activePassport.productId,
                      )}&q=${encodeURIComponent(
                        `Explain cyber readiness, SBOM coverage, and support timeline for ${activePassport.productName} (firmware v${activePassport.firmwareVersion}).`,
                      )}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-cyan-300 hover:bg-sky-500/20 whitespace-nowrap transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      Explain with AI
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        if (!activeReadiness) return;
                        const json = buildCyberPassportSnapshot(activePassport, activeReadiness);
                        const slug = activePassport.productName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                        downloadCyberFile(`tracenest-cyber-snapshot-${slug}.json`, json);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated hover:border-cyan-400/50 text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                      Snapshot JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cdx = buildCyberPassportCycloneDxExport(activePassport);
                        const slug = activePassport.productName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                        downloadCyberFile(`tracenest-cyclonedx-${slug}.json`, cdx);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated hover:border-cyan-400/50 text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap transition-colors"
                    >
                      <FileCode2 className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                      CycloneDX 1.5
                    </button>
                  </div>
                </div>
                {exportMessage && (
                  <p role="status" className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    {exportMessage}
                  </p>
                )}

                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[var(--tn-border)] text-xs">
                  <div>
                    <dt className="text-[var(--tn-text-muted)] mb-0.5">Active Firmware</dt>
                    <dd className="font-mono text-sm font-semibold text-[var(--tn-text-primary)] tabular-nums">
                      v{activePassport.firmwareVersion}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--tn-text-muted)] mb-0.5">OS / Runtime</dt>
                    <dd className="text-sm text-[var(--tn-text-primary)]">
                      {activePassport.osOrRuntime || 'Not recorded'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--tn-text-muted)] mb-0.5">End-of-Support Status</dt>
                    <dd
                      className={`text-sm font-medium ${
                        activeSupportEval.status === 'end_of_support'
                          ? 'text-red-600 dark:text-red-400'
                          : activeSupportEval.status === 'ending_soon'
                            ? 'text-amber-600 dark:text-amber-400'
                            : activeSupportEval.status === 'supported'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-[var(--tn-text-secondary)]'
                      }`}
                    >
                      {activeSupportEval.label}
                    </dd>
                  </div>
                </dl>

                {activeReadiness && (
                  <div className="pt-4 border-t border-[var(--tn-border)] space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--tn-text-primary)]">
                        Cyber Documentation &amp; SBOM Readiness Breakdown
                      </span>
                      <span className="font-mono text-[var(--tn-text-secondary)] tabular-nums">
                        {activeReadiness.completedChecks}/{activeReadiness.totalChecks} checks ({activeReadiness.readinessPct}%)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {activeReadiness.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className="tn-panel-elevated rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <span className="text-[var(--tn-text-secondary)] truncate">{chk.label}</span>
                          <span
                            className={`font-mono text-[11px] truncate max-w-[120px] ${
                              chk.populated
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {chk.detail}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[var(--tn-text-muted)]">
                      {activeReadiness.nonCertificationDisclosure}
                    </p>
                    {activeRemediation.length > 0 && (
                      <div className="pt-2 space-y-2">
                        <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
                          Missing-Field Remediation Actions ({activeRemediation.length})
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {activeRemediation.map((item) => (
                            <div
                              key={item.checkId}
                              className="tn-panel-elevated rounded-lg p-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-[var(--tn-text-primary)]">{item.label}</p>
                                <p className="text-[11px] text-[var(--tn-text-muted)] truncate">{item.description}</p>
                              </div>
                              {item.actionType === 'edit_passport' ? (
                                <button
                                  type="button"
                                  onClick={openUpdateForActivePassport}
                                  className="px-2.5 py-1 text-[11px] font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md whitespace-nowrap shrink-0"
                                >
                                  {item.actionLabel}
                                </button>
                              ) : item.actionType === 'import_sbom' ? (
                                <button
                                  type="button"
                                  onClick={() => document.getElementById('sbom-import-section')?.scrollIntoView({ behavior: 'smooth' })}
                                  className="px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-cyan-300 bg-sky-500/10 border border-sky-500/30 hover:bg-sky-500/20 rounded-md whitespace-nowrap shrink-0"
                                >
                                  {item.actionLabel}
                                </button>
                              ) : item.actionType === 'log_firmware' ? (
                                <button
                                  type="button"
                                  onClick={() => document.getElementById('firmware-history-section')?.scrollIntoView({ behavior: 'smooth' })}
                                  className="px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-cyan-300 bg-sky-500/10 border border-sky-500/30 hover:bg-sky-500/20 rounded-md whitespace-nowrap shrink-0"
                                >
                                  {item.actionLabel}
                                </button>
                              ) : (
                                <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
                                  {item.actionLabel}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activePassport.reviewerNotes && (
                  <div className="tn-panel-elevated p-3 rounded-lg text-xs text-[var(--tn-text-secondary)]">
                    <span className="font-semibold text-[var(--tn-text-primary)]">Reviewer Note: </span>
                    {activePassport.reviewerNotes}
                  </div>
                )}

                {isReviewerOrAdmin && (
                  <div className="pt-4 border-t border-[var(--tn-border)] space-y-3">
                    <p className="text-xs font-semibold text-[var(--tn-text-primary)] flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
                      Reviewer Documentation Sign-Off
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        placeholder="Verification evidence or rejection notes..."
                        aria-label="Reviewer verification notes"
                        className="tn-input flex-1 px-3 py-1.5 text-xs rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={reviewMutation.isPending}
                        onClick={() => reviewMutation.mutate('verified')}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap disabled:opacity-60 transition-colors"
                      >
                        Verify Documentation
                      </button>
                      <button
                        type="button"
                        disabled={reviewMutation.isPending}
                        onClick={() => reviewMutation.mutate('rejected')}
                        className="px-3.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 rounded-lg whitespace-nowrap disabled:opacity-60 transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* SBOM & Software Component Registry */}
              <section className="tn-panel rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                        Software Components &amp; SBOM
                      </h3>
                      <p className="text-xs text-[var(--tn-text-muted)]">
                        Format: {activePassport.sbomFormat.replace('_', ' ').toUpperCase()}
                        {activePassport.sbomDocumentTitle ? ` · ${activePassport.sbomDocumentTitle}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                {activePassport.components.length === 0 ? (
                  <p className="text-xs text-[var(--tn-text-muted)]">
                    No software components recorded yet. Import a CycloneDX/SPDX JSON manifest or add components manually below.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-[var(--tn-border)] rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100/70 dark:bg-slate-900/70 border-b border-[var(--tn-border)] text-[var(--tn-text-secondary)]">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Component</th>
                          <th className="py-2.5 px-3 font-semibold">Version</th>
                          <th className="py-2.5 px-3 font-semibold">License</th>
                          <th className="py-2.5 px-3 font-semibold">Supplier</th>
                          <th className="py-2.5 px-3 font-semibold">Package URL (PURL)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--tn-border)]">
                        {activePassport.components.map((cmp) => (
                          <tr key={cmp.id} className="hover:bg-slate-500/5">
                            <td className="py-2.5 px-3 font-medium text-[var(--tn-text-primary)]">{cmp.name}</td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--tn-text-secondary)]">
                              {cmp.version}
                            </td>
                            <td className="py-2.5 px-3 text-[var(--tn-text-secondary)]">{cmp.license || '—'}</td>
                            <td className="py-2.5 px-3 text-[var(--tn-text-secondary)]">{cmp.supplier || '—'}</td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--tn-text-muted)] truncate max-w-[200px]">
                              {cmp.purl || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* CycloneDX / SPDX JSON Importer */}
                <div id="sbom-import-section" className="pt-4 border-t border-[var(--tn-border)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--tn-text-primary)]">
                      Import CycloneDX / SPDX JSON SBOM
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="tn-panel-elevated inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg cursor-pointer whitespace-nowrap transition-colors">
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        Upload .json
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={handleSbomFileUpload}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setSbomDraft(SAMPLE_CYCLONEDX_SBOM);
                          setSbomError(null);
                          setSbomPreview(null);
                        }}
                        className="tn-panel-elevated px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap transition-colors"
                      >
                        Load Sample CycloneDX
                      </button>
                    </div>
                  </div>

                  {sbomError && (
                    <div role="alert" className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                      {sbomError}
                    </div>
                  )}

                  <textarea
                    rows={4}
                    value={sbomDraft}
                    onChange={(e) => setSbomDraft(e.target.value)}
                    aria-label="SBOM JSON input"
                    placeholder='Paste CycloneDX or SPDX JSON here to parse and preview...'
                    className="tn-input w-full px-3 py-2 font-mono text-xs rounded-lg"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!sbomDraft.trim() || previewSbomMutation.isPending}
                      onClick={() => previewSbomMutation.mutate()}
                      className="tn-panel-elevated px-3.5 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap disabled:opacity-50 transition-colors"
                    >
                      {previewSbomMutation.isPending ? 'Parsing...' : 'Preview Parsed SBOM'}
                    </button>
                    <button
                      type="button"
                      disabled={!sbomDraft.trim() || importSbomMutation.isPending}
                      onClick={() => importSbomMutation.mutate()}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap disabled:opacity-50 transition-colors"
                    >
                      {importSbomMutation.isPending ? 'Importing...' : 'Save SBOM to Passport'}
                    </button>
                  </div>

                  {sbomPreview && (
                    <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 space-y-1">
                      <p className="font-semibold">
                        Parsed {sbomPreview.title} ({sbomPreview.format.replace('_', ' ')})
                      </p>
                      <p>
                        Detected {sbomPreview.components.length} component(s):{' '}
                        {sbomPreview.components.map((c) => `${c.name}@${c.version}`).join(', ')}
                      </p>
                    </div>
                  )}
                </div>

                {/* Add Manual Software Component */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addComponentMutation.mutate();
                  }}
                  className="pt-4 border-t border-[var(--tn-border)] space-y-3"
                >
                  <p className="text-xs font-semibold text-[var(--tn-text-primary)]">Add Component Manually</p>
                  {cmpError && (
                    <div role="alert" className="p-2 rounded bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                      {cmpError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
                    <input
                      type="text"
                      value={cmpName}
                      onChange={(e) => setCmpName(e.target.value)}
                      placeholder="Package name *"
                      aria-label="Component name"
                      className="tn-input min-w-0 w-full px-2.5 py-1.5 rounded-md"
                    />
                    <input
                      type="text"
                      value={cmpVersion}
                      onChange={(e) => setCmpVersion(e.target.value)}
                      placeholder="Version *"
                      aria-label="Component version"
                      className="tn-input min-w-0 w-full px-2.5 py-1.5 font-mono rounded-md"
                    />
                    <input
                      type="text"
                      value={cmpLicense}
                      onChange={(e) => setCmpLicense(e.target.value)}
                      placeholder="License (e.g. MIT)"
                      aria-label="Component license"
                      className="tn-input min-w-0 w-full px-2.5 py-1.5 rounded-md"
                    />
                    <input
                      type="text"
                      value={cmpSupplier}
                      onChange={(e) => setCmpSupplier(e.target.value)}
                      placeholder="Supplier"
                      aria-label="Component supplier"
                      className="tn-input min-w-0 w-full px-2.5 py-1.5 rounded-md"
                    />
                    <button
                      type="submit"
                      disabled={addComponentMutation.isPending}
                      className="px-3 py-1.5 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap transition-colors"
                    >
                      {addComponentMutation.isPending ? 'Adding...' : 'Add Component'}
                    </button>
                  </div>
                </form>
              </section>

              {/* Firmware Update History + Manufacturer Advisories */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section id="firmware-history-section" className="tn-panel rounded-xl p-6 min-w-0 space-y-4">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-[var(--tn-text-secondary)]" aria-hidden="true" />
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Firmware Update History
                    </h3>
                  </div>

                  {activePassport.updateHistory.length === 0 ? (
                    <p className="text-xs text-[var(--tn-text-muted)]">No firmware releases recorded yet.</p>
                  ) : (
                    <ol className="space-y-3 border-l border-[var(--tn-border)] pl-4 ml-1">
                      {activePassport.updateHistory.map((upd) => (
                        <li key={upd.id} className="text-xs">
                          <div className="flex items-center justify-between gap-2 font-semibold text-[var(--tn-text-primary)]">
                            <span className="font-mono">v{upd.version}</span>
                            <span className="font-mono text-[var(--tn-text-muted)] tabular-nums">{upd.releaseDate}</span>
                          </div>
                          <p className="text-[var(--tn-text-secondary)] mt-0.5 leading-relaxed">{upd.notes}</p>
                        </li>
                      ))}
                    </ol>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addFirmwareMutation.mutate();
                    }}
                    className="pt-4 border-t border-[var(--tn-border)] space-y-2 text-xs"
                  >
                    <p className="font-semibold text-[var(--tn-text-primary)]">Log Firmware Release</p>
                    {fwError && (
                      <p role="alert" className="text-red-600 dark:text-red-400">
                        {fwError}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={fwVersion}
                        onChange={(e) => setFwVersion(e.target.value)}
                        placeholder="Version (e.g. 2.5.0)"
                        aria-label="New firmware version"
                        className="tn-input min-w-0 w-full px-2.5 py-1.5 font-mono rounded-md"
                      />
                      <input
                        type="date"
                        value={fwDate}
                        onChange={(e) => setFwDate(e.target.value)}
                        aria-label="Release date"
                        className="tn-input min-w-0 w-full px-2.5 py-1.5 rounded-md"
                      />
                    </div>
                    <input
                      type="text"
                      value={fwNotes}
                      onChange={(e) => setFwNotes(e.target.value)}
                      placeholder="Release summary or security patch notes..."
                      aria-label="Firmware release notes"
                      className="tn-input w-full px-2.5 py-1.5 rounded-md"
                    />
                    <input
                      type="url"
                      value={fwSourceUrl}
                      onChange={(e) => setFwSourceUrl(e.target.value)}
                      placeholder="Release notes URL (optional https://...)"
                      aria-label="Firmware release URL"
                      className="tn-input w-full px-2.5 py-1.5 rounded-md"
                    />
                    <button
                      type="submit"
                      disabled={addFirmwareMutation.isPending}
                      className="w-full py-2 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap transition-colors"
                    >
                      {addFirmwareMutation.isPending ? 'Recording...' : 'Record Firmware Update'}
                    </button>
                  </form>
                </section>

                <section className="tn-panel rounded-xl p-6 min-w-0 space-y-4">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                      Manufacturer Advisories
                    </h3>
                  </div>

                  {activePassport.advisories.length === 0 ? (
                    <p className="text-xs text-[var(--tn-text-muted)]">
                      No manufacturer advisories recorded for this device. Absence of a recorded advisory is not a cybersecurity guarantee.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activePassport.advisories.map((adv) => (
                        <div key={adv.id} className="tn-panel-elevated p-3 rounded-lg text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[var(--tn-text-primary)]">{adv.advisoryCode}</span>
                            <span className="font-mono text-[var(--tn-text-muted)] tabular-nums">{adv.publishedDate}</span>
                          </div>
                          <p className="font-medium text-[var(--tn-text-primary)]">{adv.title}</p>
                          <p className="text-[var(--tn-text-secondary)]">{adv.severityNote}</p>
                          <p className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                            Affected versions: {adv.affectedVersions}
                          </p>
                          {safeExternalHref(adv.sourceUrl) && (
                            <a
                              href={safeExternalHref(adv.sourceUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sky-600 dark:text-cyan-400 hover:underline"
                            >
                              Source Bulletin
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addAdvisoryMutation.mutate();
                    }}
                    className="pt-4 border-t border-[var(--tn-border)] space-y-2 text-xs"
                  >
                    <p className="font-semibold text-[var(--tn-text-primary)]">Record Manufacturer Advisory</p>
                    {advError && (
                      <p role="alert" className="text-red-600 dark:text-red-400">
                        {advError}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={advCode}
                        onChange={(e) => setAdvCode(e.target.value)}
                        placeholder="Code (e.g. SA-2026-04)"
                        aria-label="Advisory code"
                        className="tn-input min-w-0 w-full px-2.5 py-1.5 font-mono rounded-md"
                      />
                      <input
                        type="date"
                        value={advDate}
                        onChange={(e) => setAdvDate(e.target.value)}
                        aria-label="Advisory publication date"
                        className="tn-input min-w-0 w-full px-2.5 py-1.5 rounded-md"
                      />
                    </div>
                    <input
                      type="text"
                      value={advTitle}
                      onChange={(e) => setAdvTitle(e.target.value)}
                      placeholder="Advisory title *"
                      aria-label="Advisory title"
                      className="tn-input w-full px-2.5 py-1.5 rounded-md"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={advAffected}
                        onChange={(e) => setAdvAffected(e.target.value)}
                        placeholder="Affected versions (e.g. < 2.4.0)"
                        aria-label="Affected versions"
                        className="tn-input min-w-0 w-full px-2.5 py-1.5 font-mono rounded-md"
                      />
                      <input
                        type="text"
                        value={advSeverity}
                        onChange={(e) => setAdvSeverity(e.target.value)}
                        placeholder="Severity / scope note"
                        aria-label="Severity note"
                        className="tn-input min-w-0 w-full px-2.5 py-1.5 rounded-md"
                      />
                    </div>
                    <input
                      type="url"
                      value={advUrl}
                      onChange={(e) => setAdvUrl(e.target.value)}
                      placeholder="Official advisory URL (https://...) *"
                      aria-label="Advisory URL"
                      className="tn-input w-full px-2.5 py-1.5 rounded-md"
                    />
                    <button
                      type="submit"
                      disabled={addAdvisoryMutation.isPending}
                      className="w-full py-2 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap transition-colors"
                    >
                      {addAdvisoryMutation.isPending ? 'Saving...' : 'Add Advisory Evidence'}
                    </button>
                  </form>
                </section>
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
