import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Download,
  Edit3,
  FileText,
  GitBranch,
  QrCode,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ProductImageFrame } from '../components/ProductImageFrame';
import { QrStickerPrintModal } from '../components/QrStickerPrintModal';
import {
  isValidProductTab,
  ProductUniverseTabs,
  type ProductUniverseTabId,
} from '../components/product/ProductUniverseTabs';
import { GeometricLoader } from '../components/StatePrimitives';
import { MatchStatusSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  addLifecycleEventRecord,
  addProductCollaborationNote,
  createEvidenceRecord,
  deleteEvidenceRecord,
  fetchBomNodes,
  fetchCyberPassports,
  fetchEngineeringChanges,
  fetchEngineeringRequirements,
  fetchEvidenceRecords,
  fetchLifecycleEvents,
  fetchMatchesForProduct,
  fetchProductCollaborations,
  fetchProducts,
  fetchPublishedAndAuthorizedNotices,
  fetchRecallActions,
  fetchTitanWorkspace,
  recheckProductSafety,
  revokeProductPassport,
  shareProductPassport,
  updateEvidenceRecord,
  updateProductCollaborationNoteStatus,
  upsertRecallActionRecord,
} from '../lib/dataService';
import type { CreateEvidenceInput } from '../components/product/EvidenceTrustPanel';
import { evaluateCyberSupportStatus } from '../lib/apex';
import { DEFAULT_PASSPORT_SHARE_SETTINGS, evaluateWarrantyStatus } from '../lib/lifecycle';
import { generateWarrantyClaimDossierPdf } from '../lib/pdfGenerators';
import { generateSelfContainedHtmlDossier } from '../lib/titan';
import { buildDppInteroperabilityEnvelope } from '../lib/v10Analytics';
import { classifyWarrantyExpiryWindow } from '../lib/warrantyAlerts';
import type {
  DppInteroperabilityEnvelope,
  EvidenceRecord,
  EvidenceVerificationState,
  LifecycleStage,
  PassportShareSettings,
  ProductCollaborationStatus,
  RecallActionOutcome,
  RecallActionStage,
} from '../types/tracenest';

export function ProductDetailsPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, apiFetch } = useAuth();
  const { activeWorkspace } = useTheme();
  const queryClient = useQueryClient();
  const [recheckFeedback, setRecheckFeedback] = useState<string | null>(null);
  const [showTwinStudio, setShowTwinStudio] = useState(true);
  const [qrPrintModalOpen, setQrPrintModalOpen] = useState(false);

  const rawTab = searchParams.get('tab');
  const activeTab: ProductUniverseTabId = isValidProductTab(rawTab) ? rawTab : 'overview';
  const handleSelectTab = (nextTab: ProductUniverseTabId) => {
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'overview') next.delete('tab');
    else next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  // QR Passport sharing controls
  const [shareSettings, setShareSettings] = useState<PassportShareSettings>(DEFAULT_PASSPORT_SHARE_SETTINGS);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Lifecycle event form
  const [evtStage, setEvtStage] = useState<LifecycleStage>('MAINTENANCE');
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDate, setEvtDate] = useState(new Date().toISOString().slice(0, 10));
  const [evtProvider, setEvtProvider] = useState('');
  const [evtCost, setEvtCost] = useState('');
  const [evtDescription, setEvtDescription] = useState('');
  const [evtError, setEvtError] = useState<string | null>(null);

  // Recall action inline state per noticeId
  const [actionDrafts, setActionDrafts] = useState<
    Record<
      string,
      { stage: RecallActionStage; outcome: RecallActionOutcome; referenceNumber: string; notes: string }
    >
  >({});
  const [savedNoticeActionId, setSavedNoticeActionId] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const product = productsQuery.data?.find((p) => p.id === id);

  const matchesQuery = useQuery({
    queryKey: ['product-matches', user?.uid, id],
    queryFn: () => fetchMatchesForProduct(user!, id!, apiFetch),
    enabled: Boolean(user && id),
  });

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: Boolean(user),
  });

  const eventsQuery = useQuery({
    queryKey: ['lifecycle-events', user?.uid, id],
    queryFn: () => fetchLifecycleEvents(user!, apiFetch, id),
    enabled: Boolean(user && id),
  });

  const actionsQuery = useQuery({
    queryKey: ['recall-actions', user?.uid, id],
    queryFn: () => fetchRecallActions(user!, apiFetch, id),
    enabled: Boolean(user && id),
  });

  const cyberPassportsQuery = useQuery({
    queryKey: ['cyber-passports', user?.uid, 'mine'],
    queryFn: () => fetchCyberPassports(user!, apiFetch, 'mine'),
    enabled: Boolean(user),
  });

  const requirementsQuery = useQuery({
    queryKey: ['engineering-requirements', user?.uid, id],
    queryFn: () => fetchEngineeringRequirements(user!, apiFetch, id),
    enabled: Boolean(user && id),
  });

  const bomQuery = useQuery({
    queryKey: ['engineering-bom', user?.uid, id],
    queryFn: () => fetchBomNodes(user!, apiFetch, id),
    enabled: Boolean(user && id),
  });

  const ecosQuery = useQuery({
    queryKey: ['engineering-ecos', user?.uid, id],
    queryFn: () => fetchEngineeringChanges(user!, apiFetch, id),
    enabled: Boolean(user && id),
  });

  const titanQuery = useQuery({
    queryKey: ['titan-workspace', user?.uid, id],
    queryFn: () => (user?.authMode !== 'firebase' ? fetchTitanWorkspace(id, apiFetch) : Promise.resolve(null)),
    enabled: Boolean(user && id),
  });

  const collaborationsQuery = useQuery({
    queryKey: ['product-collaborations', user?.uid, id],
    queryFn: () => fetchProductCollaborations(user!, id!, apiFetch),
    enabled: Boolean(user && id),
  });

  const evidenceQuery = useQuery({
    queryKey: ['evidence-records', user?.uid, id],
    queryFn: () => fetchEvidenceRecords(user!, apiFetch, id),
    enabled: Boolean(user && id),
  });

  const cyberPassport = cyberPassportsQuery.data?.find((cp) => cp.productId === product?.id);
  const cyberSupportEval = evaluateCyberSupportStatus(cyberPassport?.supportEndDate);

  useEffect(() => {
    if (product?.shareSettings) {
      setShareSettings(product.shareSettings);
    }
  }, [product?.id, product?.shareSettings]);

  const publicUrl =
    product?.passportShareId && typeof window !== 'undefined'
      ? `${window.location.origin}/passport/${product.passportShareId}`
      : '';

  const [dppEnvelope, setDppEnvelope] = useState<DppInteroperabilityEnvelope | null>(null);

  useEffect(() => {
    let active = true;
    if (!publicUrl) {
      setQrDataUrl(null);
    } else {
      QRCode.toDataURL(publicUrl, { width: 196, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } })
        .then((url) => {
          if (active) setQrDataUrl(url);
        })
        .catch(() => {
          if (active) setQrDataUrl(null);
        });
    }
    if (product) {
      buildDppInteroperabilityEnvelope({ product, publicShareUrl: publicUrl || undefined })
        .then((env) => {
          if (active) setDppEnvelope(env);
        })
        .catch(() => {
          if (active) setDppEnvelope(null);
        });
    } else {
      setDppEnvelope(null);
    }
    return () => {
      active = false;
    };
  }, [publicUrl, product]);

  const recheckMutation = useMutation({
    mutationFn: () => recheckProductSafety(user!, product!, apiFetch),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['products', user?.uid] });
      queryClient.invalidateQueries({ queryKey: ['product-matches', user?.uid, id] });
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.uid] });
      setRecheckFeedback(
        `Evaluation complete. ${res.matches.length} relevant match(es) identified across monitored verified notices${res.newNotifications > 0 ? `; ${res.newNotifications} new notification(s) generated.` : '.'}`,
      );
    },
  });

  const shareMutation = useMutation({
    mutationFn: () => shareProductPassport(user!, product!, shareSettings, apiFetch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products', user?.uid] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: () => revokeProductPassport(user!, product!, apiFetch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products', user?.uid] });
    },
  });

  const addEventMutation = useMutation({
    mutationFn: () =>
      addLifecycleEventRecord(
        user!,
        product!.id,
        {
          stage: evtStage,
          title: evtTitle.trim(),
          description: evtDescription.trim(),
          eventDate: evtDate,
          providerName: evtProvider.trim() || undefined,
          cost: evtCost.trim() || undefined,
        },
        apiFetch,
      ),
    onSuccess: () => {
      setEvtTitle('');
      setEvtDescription('');
      setEvtProvider('');
      setEvtCost('');
      setEvtError(null);
      queryClient.invalidateQueries({ queryKey: ['lifecycle-events', user?.uid, id] });
      queryClient.invalidateQueries({ queryKey: ['lifecycle-events', user?.uid] });
    },
    onError: (err) => {
      setEvtError(err instanceof Error ? err.message : 'Unable to log lifecycle event.');
    },
  });

  const saveActionMutation = useMutation({
    mutationFn: (payload: {
      noticeId: string;
      stage: RecallActionStage;
      outcome: RecallActionOutcome;
      notes: string;
      referenceNumber?: string;
      existingActionId?: string;
    }) =>
      upsertRecallActionRecord(
        user!,
        {
          productId: product!.id,
          ...payload,
        },
        apiFetch,
      ),
    onSuccess: (_data, vars) => {
      setSavedNoticeActionId(vars.noticeId);
      queryClient.invalidateQueries({ queryKey: ['recall-actions', user?.uid, id] });
      queryClient.invalidateQueries({ queryKey: ['recall-actions', user?.uid] });
    },
  });

  const addCollabMutation = useMutation({
    mutationFn: (input: { note: string; assignee?: string; workspaceName?: string }) =>
      addProductCollaborationNote(user!, product!.id, input, apiFetch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['product-collaborations', user?.uid, id] });
    },
  });

  const updateCollabStatusMutation = useMutation({
    mutationFn: ({ noteId, status }: { noteId: string; status: ProductCollaborationStatus }) =>
      updateProductCollaborationNoteStatus(user!, product!.id, noteId, status, apiFetch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['product-collaborations', user?.uid, id] });
    },
  });

  const [updatingEvidenceId, setUpdatingEvidenceId] = useState<string | null>(null);

  const createEvidenceMutation = useMutation({
    mutationFn: (input: CreateEvidenceInput) =>
      createEvidenceRecord(user!, { ...input, productId: product!.id }, apiFetch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evidence-records', user?.uid, id] });
      queryClient.invalidateQueries({ queryKey: ['evidence-records', user?.uid] });
    },
  });

  const transitionEvidenceMutation = useMutation({
    mutationFn: ({
      record,
      nextState,
      reviewerNotes,
    }: {
      record: EvidenceRecord;
      nextState: EvidenceVerificationState;
      reviewerNotes?: string;
    }) => {
      setUpdatingEvidenceId(record.id);
      return updateEvidenceRecord(
        user!,
        record,
        { verificationState: nextState, ...(reviewerNotes ? { reviewerNotes } : {}) },
        apiFetch,
      );
    },
    onSettled: () => setUpdatingEvidenceId(null),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evidence-records', user?.uid, id] });
      queryClient.invalidateQueries({ queryKey: ['evidence-records', user?.uid] });
    },
  });

  const deleteEvidenceMutation = useMutation({
    mutationFn: (record: EvidenceRecord) => {
      setUpdatingEvidenceId(record.id);
      return deleteEvidenceRecord(user!, record, apiFetch);
    },
    onSettled: () => setUpdatingEvidenceId(null),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evidence-records', user?.uid, id] });
      queryClient.invalidateQueries({ queryKey: ['evidence-records', user?.uid] });
    },
  });

  const matches = matchesQuery.data || [];
  const notices = noticesQuery.data || [];
  const events = eventsQuery.data || [];
  const actions = actionsQuery.data || [];

  const warrantyEval = evaluateWarrantyStatus(
    product?.warrantyExpiryDate,
    user?.warrantyReminderDays ?? 30,
  );

  const handleCopyShareLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleExportHtmlDossier = () => {
    if (!product) return;
    const html = generateSelfContainedHtmlDossier({
      product,
      cyberPassport,
      requirements: requirementsQuery.data || [],
      bomNodes: bomQuery.data || [],
      ecos: ecosQuery.data || [],
      events,
      matches,
      notices,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = (product.modelNumber || product.id).replace(/[^a-zA-Z0-9_-]+/g, '-');
    link.href = url;
    link.download = `tracenest-dossier-${safeSlug}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setRecheckFeedback('Exported self-contained offline HTML dossier (zero external scripts).');
  };

  const warrantyWindow = classifyWarrantyExpiryWindow(
    product?.warrantyExpiryDate,
    user?.warrantyReminderDays ?? 30,
  );

  const handleDownloadWarrantyClaimPdf = () => {
    if (!product) return;
    const filename = generateWarrantyClaimDossierPdf({
      product,
      warrantyEval,
      matches,
      notices,
      events,
    });
    setRecheckFeedback(`Downloaded 1-click PDF warranty & recall claim dossier (${filename}).`);
  };

  return (
    <AppShell
      title={product ? product.name : 'Product Dossier'}
      breadcrumb={`TRACENEST / My Vault / ${product?.brand || 'Product'}`}
      primaryAction={
        product && (
          <Link
            to={`/vault/${product.id}/edit`}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap shrink-0"
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Edit Product</span>
            <span className="sm:hidden">Edit</span>
          </Link>
        )
      }
    >
      <Link
        to="/vault"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] mb-6"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        Back to My Vault
      </Link>

      {productsQuery.isLoading ? (
        <div className="tn-panel rounded-xl p-8">
          <GeometricLoader label="Loading digital product dossier..." />
        </div>
      ) : !product ? (
        <div className="tn-panel rounded-xl p-8 text-center">
          <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)] mb-2">Product not found</h2>
          <p className="text-sm text-[var(--tn-text-secondary)]">This record may have been removed or belongs to another account.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Compact Product Identity Hero Strip */}
          <section className="tn-panel rounded-xl p-5 flex flex-col md:flex-row md:items-center gap-5">
            <ProductImageFrame
              src={product.imageUrl}
              alt={product.name}
              category={product.category}
              className="w-full md:w-44 h-36 shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--tn-text-muted)]">
                <span className="font-semibold text-[var(--tn-text-primary)]">{product.brand}</span>
                <span>·</span>
                <span>{product.category}</span>
                {product.collectionName && (
                  <>
                    <span>·</span>
                    <span>{product.collectionName}</span>
                  </>
                )}
                {product.roomLocation && (
                  <>
                    <span>·</span>
                    <span>{product.roomLocation}</span>
                  </>
                )}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--tn-text-primary)]">
                {product.name}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <MatchStatusSignal status={product.highestMatchStatus} />
                {warrantyWindow.isExpiringSoon && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-mono font-semibold rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                    Warranty Expiring in {warrantyWindow.daysRemaining}d
                  </span>
                )}
                <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
                  Model: {product.modelNumber || 'N/A'} · GTIN: {product.barcode || 'N/A'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadWarrantyClaimPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-500/12 border border-amber-500/35 hover:bg-amber-500/20 rounded-lg whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  Warranty Claim PDF
                </button>
                <button
                  type="button"
                  onClick={() => setQrPrintModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                  QR Label PDF
                </button>
                <button
                  type="button"
                  onClick={handleExportHtmlDossier}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Export Offline HTML
                </button>
                <Link
                  to={`/engineering?productId=${encodeURIComponent(product.id)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg whitespace-nowrap"
                >
                  <GitBranch className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" aria-hidden="true" />
                  Engineering Thread
                </Link>
              </div>
            </div>
          </section>

          {/* 17-Tab Product Universe */}
          <ProductUniverseTabs
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            product={product}
            matches={matches}
            notices={notices}
            events={events}
            actions={actions}
            bomNodes={bomQuery.data || []}
            requirements={requirementsQuery.data || []}
            ecos={ecosQuery.data || []}
            materials={titanQuery.data?.materials || []}
            testLabReports={titanQuery.data?.testLabReports || []}
            evidenceRecords={evidenceQuery.data?.records || []}
            userRole={user?.role}
            spareParts={titanQuery.data?.spareParts || []}
            cyberPassport={cyberPassport}
            cyberSupportEval={cyberSupportEval}
            warrantyEval={warrantyEval}
            warrantyWindow={warrantyWindow}
            collaborationNotes={collaborationsQuery.data || []}
            activeWorkspaceName={activeWorkspace.name}
            showTwinStudio={showTwinStudio}
            onToggleTwinStudio={() => setShowTwinStudio((v) => !v)}
            onOpenQrPrintModal={() => setQrPrintModalOpen(true)}
            onExportHtmlDossier={handleExportHtmlDossier}
            onDownloadWarrantyClaimPdf={handleDownloadWarrantyClaimPdf}
            recheckPending={recheckMutation.isPending}
            recheckFeedback={recheckFeedback}
            onRunRecheck={() => recheckMutation.mutate()}
            actionDrafts={actionDrafts}
            setActionDrafts={setActionDrafts}
            saveActionPending={saveActionMutation.isPending}
            savedNoticeActionId={savedNoticeActionId}
            onSaveRecallAction={(payload) => saveActionMutation.mutate(payload)}
            shareSettings={shareSettings}
            setShareSettings={setShareSettings}
            sharePending={shareMutation.isPending}
            revokePending={revokeMutation.isPending}
            onSharePassport={() => shareMutation.mutate()}
            onRevokePassport={() => revokeMutation.mutate()}
            qrDataUrl={qrDataUrl}
            publicUrl={publicUrl}
            copiedLink={copiedLink}
            onCopyShareLink={handleCopyShareLink}
            dppEnvelope={dppEnvelope}
            evtStage={evtStage}
            setEvtStage={setEvtStage}
            evtTitle={evtTitle}
            setEvtTitle={setEvtTitle}
            evtDate={evtDate}
            setEvtDate={setEvtDate}
            evtProvider={evtProvider}
            setEvtProvider={setEvtProvider}
            evtCost={evtCost}
            setEvtCost={setEvtCost}
            evtDescription={evtDescription}
            setEvtDescription={setEvtDescription}
            evtError={evtError}
            setEvtError={setEvtError}
            addEventPending={addEventMutation.isPending}
            onAddLifecycleEvent={() => addEventMutation.mutate()}
            onAddCollaborationNote={async (input) => {
              await addCollabMutation.mutateAsync(input);
            }}
            onUpdateCollaborationStatus={async (noteId, status) => {
              await updateCollabStatusMutation.mutateAsync({ noteId, status });
            }}
            addingCollabNote={addCollabMutation.isPending}
            onCreateEvidence={async (input) => {
              await createEvidenceMutation.mutateAsync(input);
            }}
            onTransitionEvidence={async (record, nextState, reviewerNotes) => {
              await transitionEvidenceMutation.mutateAsync({ record, nextState, reviewerNotes });
            }}
            onDeleteEvidence={async (record) => {
              await deleteEvidenceMutation.mutateAsync(record);
            }}
            creatingEvidence={createEvidenceMutation.isPending}
            updatingEvidenceId={updatingEvidenceId}
          />
        </div>
      )}

      {product && (
        <QrStickerPrintModal
          open={qrPrintModalOpen}
          onClose={() => setQrPrintModalOpen(false)}
          products={[product]}
          initialSelectedIds={[product.id]}
        />
      )}
    </AppShell>
  );
}
