import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Unplug,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { GeometricLoader } from '../components/StatePrimitives';
import { useAuth } from '../context/AuthContext';
import { fetchProducts, fetchPublishedAndAuthorizedNotices } from '../lib/dataService';
import {
  createChatSpace,
  formatRecallDispatchMessage,
  GOOGLE_CHAT_CONSOLE_CONFIG_URL,
  GOOGLE_CHAT_PROJECT_ID,
  GoogleChatApiError,
  listChatSpaces,
  listSpaceMessages,
  sendChatMessage,
  type GoogleChatErrorInfo,
  type GoogleChatMessage,
  type GoogleChatSpace,
} from '../lib/googleChat';

type PendingConfirmAction =
  | {
      kind: 'send_message';
      spaceName: string;
      spaceLabel: string;
      text: string;
    }
  | {
      kind: 'create_space';
      displayName: string;
    };

export function GoogleChatPage() {
  const {
    user,
    apiFetch,
    workspaceAccessToken,
    connectGoogleChat,
    disconnectGoogleChat,
  } = useAuth();
  const [searchParams] = useSearchParams();
  const initialNoticeId = searchParams.get('noticeId') || '';
  const initialProductId = searchParams.get('productId') || '';

  const [connecting, setConnecting] = useState(false);
  const [loadingSpaces, setLoadingSpaces] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [executingMutation, setExecutingMutation] = useState(false);

  const [spaces, setSpaces] = useState<GoogleChatSpace[]>([]);
  const [selectedSpaceName, setSelectedSpaceName] = useState<string>('');
  const [messages, setMessages] = useState<GoogleChatMessage[]>([]);
  const [errorInfo, setErrorInfo] = useState<GoogleChatErrorInfo | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const [selectedProductId, setSelectedProductId] = useState<string>(initialProductId);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string>(initialNoticeId);
  const [messageText, setMessageText] = useState<string>('');
  const [newSpaceName, setNewSpaceName] = useState<string>('');
  const [pendingAction, setPendingAction] = useState<PendingConfirmAction | null>(null);

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: Boolean(user),
  });

  const products = productsQuery.data || [];
  const notices = noticesQuery.data || [];

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId],
  );
  const selectedNotice = useMemo(
    () => notices.find((n) => n.id === selectedNoticeId) || null,
    [notices, selectedNoticeId],
  );
  const selectedSpace = useMemo(
    () => spaces.find((s) => s.name === selectedSpaceName) || null,
    [spaces, selectedSpaceName],
  );

  useEffect(() => {
    if ((initialNoticeId || initialProductId) && !messageText) {
      if (selectedNotice || selectedProduct) {
        setMessageText(
          formatRecallDispatchMessage({
            productName: selectedProduct?.name || selectedNotice?.productName,
            brand: selectedProduct?.brand || selectedNotice?.brand,
            modelNumber: selectedProduct?.modelNumber,
            batchNumber: selectedProduct?.batchNumber,
            noticeCode: selectedNotice?.noticeCode,
            noticeTitle: selectedNotice?.title,
            severity: selectedNotice ? `${selectedNotice.verificationStatus} / ${selectedNotice.status}` : undefined,
            issuingAuthority: selectedNotice?.issuingAuthority,
            actionRequired: selectedNotice?.recommendedAction,
          }),
        );
      }
    }
  }, [initialNoticeId, initialProductId, selectedNotice, selectedProduct, messageText]);

  const handleApiError = (err: unknown) => {
    if (err instanceof GoogleChatApiError) {
      setErrorInfo(err.info);
      setLocalError(null);
      if (err.info.requiresReauth) {
        disconnectGoogleChat();
      }
    } else {
      setLocalError(err instanceof Error ? err.message : 'Google Chat operation failed.');
      setErrorInfo(null);
    }
  };

  const loadSpaces = async (tokenOverride?: string) => {
    const activeToken = tokenOverride || workspaceAccessToken;
    if (!activeToken) return;
    setLoadingSpaces(true);
    setErrorInfo(null);
    setLocalError(null);
    try {
      const list = await listChatSpaces(activeToken);
      setSpaces(list);
      if (list.length > 0 && !selectedSpaceName) {
        setSelectedSpaceName(list[0].name);
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingSpaces(false);
    }
  };

  const loadMessages = async (spaceName: string) => {
    if (!workspaceAccessToken || !spaceName) return;
    setLoadingMessages(true);
    setErrorInfo(null);
    setLocalError(null);
    try {
      const msgs = await listSpaceMessages(workspaceAccessToken, spaceName);
      setMessages(msgs);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingMessages(false);
    }
  };

  useEffect(() => {
    if (workspaceAccessToken) {
      void loadSpaces(workspaceAccessToken);
    } else {
      setSpaces([]);
      setMessages([]);
      setSelectedSpaceName('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceAccessToken]);

  useEffect(() => {
    if (workspaceAccessToken && selectedSpaceName) {
      void loadMessages(selectedSpaceName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceAccessToken, selectedSpaceName]);

  const handleConnect = async () => {
    setConnecting(true);
    setErrorInfo(null);
    setLocalError(null);
    setSuccessBanner(null);
    try {
      const { accessToken } = await connectGoogleChat();
      setSuccessBanner(
        'Connected to Google Workspace Chat. OAuth access token is held strictly in browser memory for this session.',
      );
      await loadSpaces(accessToken);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Google Chat authorization was cancelled or failed.',
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleGenerateTemplate = () => {
    setMessageText(
      formatRecallDispatchMessage({
        productName: selectedProduct?.name || selectedNotice?.productName,
        brand: selectedProduct?.brand || selectedNotice?.brand,
        modelNumber: selectedProduct?.modelNumber,
        batchNumber: selectedProduct?.batchNumber,
        noticeCode: selectedNotice?.noticeCode,
        noticeTitle: selectedNotice?.title,
        severity: selectedNotice ? `${selectedNotice.verificationStatus} / ${selectedNotice.status}` : undefined,
        issuingAuthority: selectedNotice?.issuingAuthority,
        actionRequired: selectedNotice?.recommendedAction,
      }),
    );
  };

  const handleConfirmMutation = async () => {
    if (!pendingAction || !workspaceAccessToken) return;
    setExecutingMutation(true);
    setErrorInfo(null);
    setLocalError(null);
    setSuccessBanner(null);
    try {
      if (pendingAction.kind === 'send_message') {
        await sendChatMessage(
          workspaceAccessToken,
          pendingAction.spaceName,
          pendingAction.text,
        );
        setSuccessBanner(`Dispatched safety update to ${pendingAction.spaceLabel}.`);
        setMessageText('');
        await loadMessages(pendingAction.spaceName);
      } else if (pendingAction.kind === 'create_space') {
        const created = await createChatSpace(workspaceAccessToken, pendingAction.displayName);
        setSuccessBanner(
          `Created Google Chat space "${created.displayName || pendingAction.displayName}".`,
        );
        setNewSpaceName('');
        await loadSpaces(workspaceAccessToken);
        if (created.name) {
          setSelectedSpaceName(created.name);
        }
      }
      setPendingAction(null);
    } catch (err) {
      setPendingAction(null);
      handleApiError(err);
    } finally {
      setExecutingMutation(false);
    }
  };

  const isConnected = Boolean(workspaceAccessToken);

  return (
    <AppShell
      title="Google Chat Safety Bridge"
      breadcrumb="TRACENEST / Integrations / Google Chat"
    >
      <div className="space-y-6">
        {/* Status & Prerequisites Banner */}
        <section className="tn-panel rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                  Google Workspace Chat Integration
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide border ${
                    isConnected
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-blue-500/10 text-blue-700 dark:text-cyan-300 border-blue-500/30'
                  }`}
                >
                  {isConnected ? 'FULLY IMPLEMENTED · CONNECTED' : 'INTEGRATION READY'}
                </span>
              </div>
              <p className="text-sm text-[var(--tn-text-secondary)]">
                Browse Google Chat Spaces and dispatch verified recall advisories or product passport summaries with explicit pre-send confirmation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <GoogleSignInButton
                onClick={handleConnect}
                disabled={connecting}
                label={isConnected ? 'Refresh Google Chat Auth' : 'Sign in with Google'}
              />
              {isConnected && (
                <button
                  type="button"
                  onClick={() => {
                    disconnectGoogleChat();
                    setSuccessBanner('Cleared in-memory Google Chat OAuth token.');
                  }}
                  className="tn-panel-elevated inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg transition-colors"
                >
                  <Unplug className="w-3.5 h-3.5" aria-hidden="true" />
                  Disconnect
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5 text-amber-900 dark:text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                Workspace Account &amp; Cloud Console Prerequisites
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  Requires a <strong>Business or Enterprise Google Workspace account</strong> with Google Chat enabled (consumer <code className="font-mono">@gmail.com</code> accounts are unsupported by <code className="font-mono">chat.googleapis.com</code>).
                </li>
                <li>
                  Requires one-time <strong>Google Chat API &gt; Configuration</strong> (App name, Avatar URL, Description) in Cloud Console project <code className="font-mono">{GOOGLE_CHAT_PROJECT_ID}</code> before Spaces or Messages API calls return 200.
                </li>
              </ul>
              <a
                href={GOOGLE_CHAT_CONSOLE_CONFIG_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium underline hover:opacity-80 pt-1"
              >
                Open Google Chat API Configuration in Cloud Console
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="tn-panel-elevated p-4 rounded-lg text-xs text-[var(--tn-text-secondary)] space-y-1.5">
              <p className="font-semibold text-[var(--tn-text-primary)] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                Security &amp; Consent Safeguards
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <strong>In-Memory Token Only:</strong> Your Workspace OAuth access token lives strictly in browser React state—never written to <code className="font-mono">localStorage</code> or <code className="font-mono">sessionStorage</code>—and clears on sign-out.
                </li>
                <li>
                  <strong>Explicit Confirmation Required:</strong> Creating spaces or posting messages always opens a review modal showing the exact target space and message body before sending.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Feedback Banners */}
        {successBanner && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-300 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{successBanner}</span>
          </div>
        )}

        {localError && (
          <div role="alert" className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-700 dark:text-red-300">
            {localError}
          </div>
        )}

        {errorInfo && (
          <div role="alert" className="p-5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-700 dark:text-red-200 space-y-2">
            <p className="font-semibold">{errorInfo.title} (HTTP {errorInfo.status})</p>
            <p>{errorInfo.message}</p>
            {errorInfo.consoleUrl && (
              <a
                href={errorInfo.consoleUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
              >
                Configure Chat App in Google Cloud Console
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        {/* Main Chat Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Spaces Column */}
          <section className="lg:col-span-5 tn-panel rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Google Chat Spaces
              </h3>
              <button
                type="button"
                disabled={!isConnected || loadingSpaces}
                onClick={() => loadSpaces()}
                className="tn-panel-elevated inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingSpaces ? 'animate-spin' : ''}`} aria-hidden="true" />
                Refresh
              </button>
            </div>

            {!isConnected ? (
              <div className="tn-panel-elevated p-5 rounded-lg text-xs text-[var(--tn-text-secondary)]">
                Sign in with a Business or Enterprise Google Workspace account above to load your Chat spaces.
              </div>
            ) : spaces.length === 0 ? (
              <div className="tn-panel-elevated p-5 rounded-lg text-xs text-[var(--tn-text-secondary)]">
                {loadingSpaces ? (
                  <GeometricLoader variant="default" label="Loading Google Chat spaces..." />
                ) : (
                  'No Spaces returned yet. You can create a dedicated safety room below once the Chat App is configured in Cloud Console.'
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {spaces.map((space) => {
                  const active = space.name === selectedSpaceName;
                  return (
                    <button
                      key={space.name}
                      type="button"
                      onClick={() => setSelectedSpaceName(space.name)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        active
                          ? 'bg-blue-600/15 border-blue-500/50 text-[var(--tn-text-primary)]'
                          : 'tn-panel-elevated text-[var(--tn-text-primary)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium truncate">
                          {space.displayName || space.name}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--tn-text-muted)] uppercase">
                          {space.spaceType || space.type || 'SPACE'}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-[var(--tn-text-muted)] truncate mt-0.5">
                        {space.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="pt-4 border-t border-[var(--tn-border)] space-y-2.5">
              <label htmlFor="new-chat-space-name" className="block text-xs font-medium text-[var(--tn-text-secondary)]">
                Create Dedicated Safety Space
              </label>
              <div className="flex gap-2">
                <input
                  id="new-chat-space-name"
                  type="text"
                  value={newSpaceName}
                  onChange={(e) => setNewSpaceName(e.target.value)}
                  placeholder="e.g. TRACENEST Recall Watch"
                  className="tn-input flex-1 px-3 py-2 text-sm rounded-lg"
                />
                <button
                  type="button"
                  disabled={!isConnected || !newSpaceName.trim()}
                  onClick={() =>
                    setPendingAction({
                      kind: 'create_space',
                      displayName: newSpaceName.trim(),
                    })
                  }
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Create
                </button>
              </div>
            </div>
          </section>

          {/* Composer & Message Stream Column */}
          <section className="lg:col-span-7 space-y-6">
            <div className="tn-panel rounded-xl p-5 space-y-4">
              <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Dispatch Safety Notice or Product Summary
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="chat-product-select" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                    Vault Product (Optional)
                  </label>
                  <select
                    id="chat-product-select"
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                  >
                    <option value="">None selected</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.brand} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="chat-notice-select" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                    Recall / Safety Notice (Optional)
                  </label>
                  <select
                    id="chat-notice-select"
                    value={selectedNoticeId}
                    onChange={(e) => setSelectedNoticeId(e.target.value)}
                    className="tn-input w-full px-3 py-2 text-sm rounded-lg"
                  >
                    <option value="">None selected</option>
                    {notices.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.noticeCode} · {n.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleGenerateTemplate}
                  className="px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-cyan-300 bg-blue-500/10 border border-blue-500/30 hover:bg-blue-500/20 rounded-lg transition-colors"
                >
                  Build Structured Alert Text
                </button>
                <span className="text-xs text-[var(--tn-text-muted)]">
                  Target: {selectedSpace ? selectedSpace.displayName || selectedSpace.name : 'Select a Space on the left'}
                </span>
              </div>

              <div>
                <label htmlFor="chat-message-body" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                  Message Content
                </label>
                <textarea
                  id="chat-message-body"
                  rows={5}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Write a recall alert or product safety summary to post to your Google Chat space..."
                  className="tn-input w-full px-3.5 py-2.5 text-sm rounded-lg"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!isConnected || !selectedSpaceName || !messageText.trim()}
                  onClick={() =>
                    setPendingAction({
                      kind: 'send_message',
                      spaceName: selectedSpaceName,
                      spaceLabel: selectedSpace?.displayName || selectedSpaceName,
                      text: messageText.trim(),
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 transition-colors"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  Review &amp; Post to Google Chat
                </button>
              </div>
            </div>

            <div className="tn-panel rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[var(--tn-text-muted)]" aria-hidden="true" />
                  Recent Messages
                </h3>
                {selectedSpaceName && isConnected && (
                  <button
                    type="button"
                    disabled={loadingMessages}
                    onClick={() => loadMessages(selectedSpaceName)}
                    className="text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline disabled:opacity-50"
                  >
                    {loadingMessages ? 'Loading...' : 'Reload Messages'}
                  </button>
                )}
              </div>

              {!isConnected || !selectedSpaceName ? (
                <p className="text-xs text-[var(--tn-text-muted)]">
                  Connect Google Chat and choose a Space to inspect recent messages.
                </p>
              ) : messages.length === 0 ? (
                <p className="text-xs text-[var(--tn-text-muted)]">
                  No messages retrieved for {selectedSpace?.displayName || selectedSpaceName}.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {messages.map((msg) => (
                    <div key={msg.name} className="tn-panel-elevated p-3 rounded-lg">
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--tn-text-muted)] mb-1">
                        <span className="font-medium text-[var(--tn-text-primary)]">
                          {msg.sender?.displayName || msg.sender?.name || 'Workspace Member'}
                        </span>
                        <span className="font-mono">{msg.createTime ? msg.createTime.slice(0, 19).replace('T', ' ') : ''}</span>
                      </div>
                      <p className="text-sm text-[var(--tn-text-secondary)] whitespace-pre-wrap">
                        {msg.text || msg.formattedText || '(Attachment or card message)'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Mandatory Confirmation Modal before any Google Chat write/create operation */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chat-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
        >
          <div className="tn-panel w-full max-w-lg rounded-xl shadow-xl p-6 space-y-4">
            <h3 id="chat-confirm-title" className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
              {pendingAction.kind === 'send_message'
                ? 'Confirm Sending Google Chat Message'
                : 'Confirm Creating Google Chat Space'}
            </h3>

            {pendingAction.kind === 'send_message' ? (
              <div className="space-y-3 text-sm text-[var(--tn-text-secondary)]">
                <p>
                  You are about to post a live message on behalf of your Google Workspace account to:
                </p>
                <div className="tn-panel-elevated p-3 rounded-lg font-mono text-xs text-[var(--tn-text-primary)]">
                  {pendingAction.spaceLabel} ({pendingAction.spaceName})
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--tn-text-muted)] mb-1">Message Preview:</p>
                  <pre className="tn-panel-elevated p-3 rounded-lg text-xs text-[var(--tn-text-primary)] whitespace-pre-wrap font-sans max-h-48 overflow-y-auto">
                    {pendingAction.text}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="space-y-2 text-sm text-[var(--tn-text-secondary)]">
                <p>
                  You are about to create a new Google Chat Space in your Workspace organization:
                </p>
                <div className="tn-panel-elevated p-3 rounded-lg font-medium text-[var(--tn-text-primary)]">
                  {pendingAction.displayName}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[var(--tn-border)]">
              <button
                type="button"
                disabled={executingMutation}
                onClick={() => setPendingAction(null)}
                className="tn-panel-elevated px-4 py-2 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executingMutation}
                onClick={handleConfirmMutation}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 transition-colors"
              >
                {executingMutation
                  ? 'Executing...'
                  : pendingAction.kind === 'send_message'
                    ? 'Confirm & Send'
                    : 'Confirm & Create Space'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
