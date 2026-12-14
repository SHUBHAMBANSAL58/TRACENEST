import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Building2,
  Cpu,
  Layers,
  Mail,
  MessageSquare,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Send,
  Sliders,
  Sun,
  Volume2,
  VolumeX,
  Webhook,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';
import {
  broadcastWebhooks,
  dispatchEmailDigest,
  dispatchSmsAlert,
  fetchNotificationIntegrationsStatus,
  testWebhookChannel,
} from '../lib/dataService';
import { DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS } from '../lib/integrations';
import {
  APEX_BACKGROUND_MODES,
  type MotionModePreference,
  type UiDensityPreference,
} from '../lib/apexReality';
import {
  ENVIRONMENT_PRESETS,
  type SurfaceStylePreference,
  type VisualQualityPreference,
} from '../lib/omegaVisuals';

export function SettingsPage() {
  const { user, workspaceAccessToken, updatePreferences, apiFetch } = useAuth();
  const {
    theme,
    isDark,
    setTheme,
    environment,
    setEnvironment,
    envConfig,
    setEnvConfig,
    resetEnvConfig,
    qualityMode,
    setQualityMode,
    qualityBudget,
    motionMode,
    setMotionMode,
    density,
    setDensity,
    soundEnabled,
    toggleSound,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    createWorkspace,
  } = useTheme();
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(user?.emailAlertsEnabled ?? true);
  const [inAppAlertsEnabled, setInAppAlertsEnabled] = useState(user?.inAppAlertsEnabled ?? true);
  const [emailDigestEnabled, setEmailDigestEnabled] = useState(user?.emailDigestEnabled ?? true);
  const [smsAlertsEnabled, setSmsAlertsEnabled] = useState(user?.smsAlertsEnabled ?? false);
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || '');
  const [slackWebhookUrl, setSlackWebhookUrl] = useState(user?.slackWebhookUrl || '');
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState(user?.discordWebhookUrl || '');
  const [warrantyReminderDays, setWarrantyReminderDays] = useState(user?.warrantyReminderDays ?? 30);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Outgoing channel test & dispatch feedback
  const [channelBusy, setChannelBusy] = useState<string | null>(null);
  const [channelResult, setChannelResult] = useState<string | null>(null);
  const [channelError, setChannelError] = useState<string | null>(null);

  const integrationsStatusQuery = useQuery({
    queryKey: ['notification-integrations-status'],
    queryFn: fetchNotificationIntegrationsStatus,
    staleTime: 60_000,
  });
  const integrationsStatus =
    integrationsStatusQuery.data || DEFAULT_UNCONFIGURED_NOTIFICATION_INTEGRATIONS;
  const twilioConfigured = integrationsStatus.twilio.configured;
  const resendConfigured = integrationsStatus.resend.configured;
  const smtpConfigured = integrationsStatus.smtp.configured;
  const emailDeliveryReady = integrationsStatus.emailDeliveryReady;

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || '');
    setEmailAlertsEnabled(user.emailAlertsEnabled ?? true);
    setInAppAlertsEnabled(user.inAppAlertsEnabled ?? true);
    setEmailDigestEnabled(user.emailDigestEnabled ?? true);
    setSmsAlertsEnabled(user.smsAlertsEnabled ?? false);
    setPhoneNumber(user.phoneNumber || '');
    setSlackWebhookUrl(user.slackWebhookUrl || '');
    setDiscordWebhookUrl(user.discordWebhookUrl || '');
    setWarrantyReminderDays(user.warrantyReminderDays ?? 30);
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      await updatePreferences({
        displayName,
        emailAlertsEnabled,
        inAppAlertsEnabled,
        emailDigestEnabled,
        smsAlertsEnabled,
        phoneNumber: phoneNumber.trim(),
        slackWebhookUrl: slackWebhookUrl.trim(),
        discordWebhookUrl: discordWebhookUrl.trim(),
        warrantyReminderDays: Number(warrantyReminderDays),
      });
      setStatusMessage('Account, webhook, and notification preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveChannels = async () => {
    setChannelError(null);
    setChannelResult(null);
    setChannelBusy('save');
    try {
      await updatePreferences({
        emailDigestEnabled,
        smsAlertsEnabled,
        phoneNumber: phoneNumber.trim(),
        slackWebhookUrl: slackWebhookUrl.trim(),
        discordWebhookUrl: discordWebhookUrl.trim(),
      });
      setChannelResult('Saved webhook endpoints, email digest preference, and SMS alert settings.');
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'Unable to save alert channels.');
    } finally {
      setChannelBusy(null);
    }
  };

  const handleTestWebhook = async (provider: 'slack' | 'discord') => {
    const url = (provider === 'slack' ? slackWebhookUrl : discordWebhookUrl).trim();
    if (!url) {
      setChannelError(`Enter a ${provider === 'slack' ? 'Slack' : 'Discord'} webhook URL first.`);
      return;
    }
    setChannelError(null);
    setChannelResult(null);
    setChannelBusy(provider);
    try {
      const res = await testWebhookChannel({ provider, webhookUrl: url }, apiFetch);
      if (res.delivered) {
        setChannelResult(`${provider.toUpperCase()} test payload delivered (HTTP ${res.status || 200}).`);
      } else {
        setChannelError(res.error || `${provider.toUpperCase()} webhook returned non-success response.`);
      }
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'Webhook test failed.');
    } finally {
      setChannelBusy(null);
    }
  };

  const handleBroadcastWebhooks = async () => {
    setChannelError(null);
    setChannelResult(null);
    setChannelBusy('broadcast');
    try {
      await updatePreferences({
        slackWebhookUrl: slackWebhookUrl.trim(),
        discordWebhookUrl: discordWebhookUrl.trim(),
      });
      const res = await broadcastWebhooks(apiFetch);
      setChannelResult(res.summaryLine);
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'Broadcast failed.');
    } finally {
      setChannelBusy(null);
    }
  };

  const handleDispatchDigest = async () => {
    setChannelError(null);
    setChannelResult(null);
    setChannelBusy('email');
    try {
      const res = await dispatchEmailDigest(apiFetch);
      setChannelResult(
        `${res.subject} — ${res.detail} (${res.highRiskCount} high-risk match(es), transport: ${res.transport}).`,
      );
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'Email digest dispatch failed.');
    } finally {
      setChannelBusy(null);
    }
  };

  const handleDispatchSms = async () => {
    setChannelError(null);
    setChannelResult(null);
    setChannelBusy('sms');
    try {
      const res = await dispatchSmsAlert(
        { toPhoneNumber: phoneNumber.trim() || undefined },
        apiFetch,
      );
      if (res.delivered) {
        setChannelResult(`Twilio SMS sent to ${res.toPhoneNumber} (SID: ${res.messageSid || 'queued'}).`);
      } else {
        setChannelResult(
          res.detail ||
            res.error ||
            `Twilio credentials not provisioned in runtime; preview generated: "${res.previewMessage}"`,
        );
      }
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'SMS alert dispatch failed.');
    } finally {
      setChannelBusy(null);
    }
  };

  return (
    <AppShell title="User Settings" breadcrumb="TRACENEST / Settings">
      {/* Visual Appearance, Atmosphere & Graphics Quality */}
      <div className="max-w-5xl tn-panel rounded-xl p-6 mb-6 space-y-6">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
            Command Center 5-Theme System &amp; Atmosphere
          </h2>
          <p className="text-xs text-[var(--tn-text-muted)] mt-1">
            Switch between 5 calibrated dark and daylight interfaces, customize atmospheric color fields, control soundscape audio cues (muted by default), and tune 3D/canvas performance.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {THEME_OPTIONS.map((opt) => {
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={(e) => setTheme(opt.id, { clientX: e.clientX, clientY: e.clientY })}
                className={`p-3.5 rounded-xl border text-left transition-all space-y-2 ${
                  active
                    ? 'border-[var(--tn-cyan)] bg-sky-500/12 text-[var(--tn-text-primary)] shadow-sm'
                    : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg tn-panel flex items-center justify-center shrink-0">
                      {opt.isDark ? (
                        <Moon className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                      ) : (
                        <Sun className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                      )}
                    </span>
                    <span className="text-xs font-semibold truncate">{opt.label}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                    {opt.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-2.5 h-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                </div>
                <p className="text-[11px] opacity-80 leading-snug">{opt.tagline}</p>
              </button>
            );
          })}
        </div>

        {/* Workspace / Organization Context & Soundscape Engine */}
        <div className="pt-4 border-t border-[var(--tn-border)] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--tn-text-primary)]">
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[var(--tn-text-muted)]" aria-hidden="true" />
                )}
                Ambient Soundscape Cues
              </div>
              <button
                type="button"
                onClick={toggleSound}
                className={`px-2.5 py-1 text-[11px] font-mono rounded-lg border transition-colors ${
                  soundEnabled
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'tn-panel border-[var(--tn-border)] text-[var(--tn-text-muted)]'
                }`}
              >
                {soundEnabled ? 'Active' : 'Muted'}
              </button>
            </div>
            <p className="text-[11px] text-[var(--tn-text-muted)] leading-snug">
              Web Audio micro-chimes on palette, theme, and alert interactions. Muted by default and respects reduced motion.
            </p>
          </div>

          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--tn-text-primary)]">
              <Building2 className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              Active Organization Workspace
            </div>
            <select
              aria-label="Select active workspace"
              value={activeWorkspace.id}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              className="tn-input w-full px-2.5 py-1.5 text-xs rounded-lg"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name} ({ws.tierLabel})
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newWorkspaceName}
                onChange={(e) => setNewWorkspaceName(e.target.value)}
                placeholder="New org or team name..."
                aria-label="New workspace name"
                className="tn-input flex-1 px-2.5 py-1 text-[11px] rounded-lg"
              />
              <button
                type="button"
                disabled={newWorkspaceName.trim().length < 2}
                onClick={() => {
                  createWorkspace(newWorkspaceName);
                  setNewWorkspaceName('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-45"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                Add
              </button>
            </div>
            <p className="text-[10px] text-[var(--tn-text-muted)] leading-snug">
              Stored locally to tag collaboration notes; all Vault products remain governed by your signed-in account UID.
            </p>
          </div>
        </div>

        {/* 8 V20 Environment Presets */}
        <div className="pt-4 border-t border-[var(--tn-border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--tn-text-primary)]">
              <Palette className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              Nebula Environment Control Studio (8 Presets)
            </div>
            <button
              type="button"
              onClick={resetEnvConfig}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono tn-panel-elevated rounded-lg text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reset Studio Defaults
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {APEX_BACKGROUND_MODES.map((mode) => {
              const spec = ENVIRONMENT_PRESETS[mode.id];
              const active = environment === mode.id;
              const swatchPrimary = isDark ? spec.darkAccents.primary : spec.lightAccents.primary;
              const swatchSecondary = isDark ? spec.darkAccents.secondary : spec.lightAccents.secondary;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setEnvironment(mode.id)}
                  className={`p-3 rounded-xl border text-left transition-all space-y-1.5 ${
                    active
                      ? 'border-cyan-500/60 bg-sky-500/10 text-[var(--tn-text-primary)]'
                      : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{mode.label}</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: swatchPrimary }} />
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: swatchSecondary }} />
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--tn-text-muted)] leading-snug">{mode.tagline}</p>
                </button>
              );
            })}
          </div>

          {/* Environment Atmospheric Tuning & Surface Material */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
            <div className="p-3.5 rounded-xl tn-panel-elevated space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--tn-text-primary)]">
                  <Sliders className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                  Atmospheric Shader &amp; Motion Tuning
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--tn-text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={envConfig.showGrid}
                    onChange={(e) => setEnvConfig({ showGrid: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-slate-400 text-blue-600"
                  />
                  Perspective Grid
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    ['particleDensityPct', 'Particle Density', envConfig.particleDensityPct],
                    ['lightIntensityPct', 'Light Intensity', envConfig.lightIntensityPct],
                    ['animationSpeedPct', 'Animation Speed', envConfig.animationSpeedPct],
                    ['backgroundDepthPct', 'Parallax Depth', envConfig.backgroundDepthPct],
                  ] as Array<[keyof typeof envConfig, string, number]>
                ).map(([key, label, value]) => (
                  <label key={key} className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--tn-text-secondary)]">{label}</span>
                      <span className="font-mono tabular-nums text-[var(--tn-text-muted)]">{value}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={value}
                      onChange={(e) => setEnvConfig({ [key]: Number(e.target.value) })}
                      className="w-full accent-blue-600"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl tn-panel-elevated space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--tn-text-primary)]">
                <Layers className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                Glass &amp; Material Surface Style
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    ['obsidian_glass', 'Obsidian Glass', 'Crisp dark smoked glass'],
                    ['dark_titanium', 'Dark Titanium', 'Anodized low-glare slate'],
                    ['frosted_graphite', 'Frosted Graphite', 'Neutral diffused graphite'],
                    ['soft_translucent', 'Soft Translucent', 'Airy depth layer'],
                    ['minimal_elevated', 'Minimal Elevated', 'Zero blur matte panels'],
                  ] as Array<[SurfaceStylePreference, string, string]>
                ).map(([styleId, label, desc]) => (
                  <button
                    key={styleId}
                    type="button"
                    onClick={() => setEnvConfig({ surfaceStyle: styleId })}
                    className={`p-2 rounded-lg border text-left transition-colors ${
                      envConfig.surfaceStyle === styleId
                        ? 'border-blue-500 bg-blue-500/12 text-[var(--tn-text-primary)]'
                        : 'tn-panel text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                    }`}
                  >
                    <p className="text-[11px] font-semibold">{label}</p>
                    <p className="text-[10px] text-[var(--tn-text-muted)]">{desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* UI Density & Motion Controls */}
        <div className="pt-4 border-t border-[var(--tn-border)] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-2.5">
            <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
              Interface Density
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['comfortable', 'Comfortable', 'Balanced spacing & readable rhythm'],
                  ['compact', 'Compact', 'Higher information density per screen'],
                ] as Array<[UiDensityPreference, string, string]>
              ).map(([dId, dLabel, dDesc]) => (
                <button
                  key={dId}
                  type="button"
                  onClick={() => setDensity(dId)}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    density === dId
                      ? 'border-blue-500 bg-blue-500/12 text-[var(--tn-text-primary)]'
                      : 'tn-panel text-[var(--tn-text-secondary)]'
                  }`}
                >
                  <p className="text-xs font-semibold">{dLabel}</p>
                  <p className="text-[10px] text-[var(--tn-text-muted)] mt-0.5">{dDesc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-2.5">
            <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
              Motion &amp; Reduced Motion Mode
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['system', 'System', 'Follow OS'],
                  ['reduced', 'Reduced', 'Minimal transitions'],
                  ['full', 'Full', 'Full spatial motion'],
                ] as Array<[MotionModePreference, string, string]>
              ).map(([mId, mLabel, mDesc]) => (
                <button
                  key={mId}
                  type="button"
                  onClick={() => setMotionMode(mId)}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    motionMode === mId
                      ? 'border-blue-500 bg-blue-500/12 text-[var(--tn-text-primary)]'
                      : 'tn-panel text-[var(--tn-text-secondary)]'
                  }`}
                >
                  <p className="text-xs font-semibold">{mLabel}</p>
                  <p className="text-[10px] text-[var(--tn-text-muted)] mt-0.5">{mDesc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Hardware & Motion Quality Profile */}
        <div className="pt-4 border-t border-[var(--tn-border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--tn-text-primary)]">
              <Cpu className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              Graphics Render Quality Mode
            </div>
            <span className="font-mono text-[11px] text-[var(--tn-text-muted)]">
              Active Budget: {qualityBudget.resolvedQuality} · {qualityBudget.particleCount} particles
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                ['low_power', 'Performance', 'Intel i5 / battery saver · 1x DPR & low draw'],
                ['balanced', 'Balanced', 'Smooth 30fps ambient motion for integrated GPUs'],
                ['full', 'Cinematic', 'Full FBM nebula clouds, aurora waves & crisp DPR'],
              ] as Array<[VisualQualityPreference, string, string]>
            ).map(([modeId, modeLabel, desc]) => (
              <button
                key={modeId}
                type="button"
                onClick={() => setQualityMode(modeId)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  qualityMode === modeId
                    ? 'border-blue-500 bg-blue-500/12 text-[var(--tn-text-primary)]'
                    : 'tn-panel-elevated text-[var(--tn-text-secondary)]'
                }`}
              >
                <p className="text-xs font-semibold">{modeLabel}</p>
                <p className="text-[10px] text-[var(--tn-text-muted)] mt-1 leading-snug">{desc}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-5xl tn-panel rounded-xl p-6 space-y-6">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
            Account &amp; Alert Preferences
          </h2>
          <p className="text-xs text-[var(--tn-text-muted)] mt-1">
            Signed in as {user?.email} · Role: {user?.role} · Storage mode:{' '}
            {user?.authMode === 'firebase' ? 'Cloud Firestore' : user?.authMode === 'demo' ? 'Demo Workspace' : 'API Session'}
          </p>
        </div>

        {statusMessage && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
            {statusMessage}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          <div>
            <label
              htmlFor="settings-name"
              className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5"
            >
              Display Name
            </label>
            <input
              id="settings-name"
              type="text"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="tn-input w-full px-3.5 py-2 text-sm rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="settings-warranty-days"
              className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5"
            >
              Warranty Reminder Lead Window (Days)
            </label>
            <input
              id="settings-warranty-days"
              type="number"
              min={1}
              max={365}
              value={warrantyReminderDays}
              onChange={(e) => setWarrantyReminderDays(Number(e.target.value))}
              className="tn-input w-40 px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg"
            />
          </div>

          <div className="space-y-3 pt-2">
            <label className="flex items-center gap-2.5 text-sm text-[var(--tn-text-primary)]">
              <input
                type="checkbox"
                checked={inAppAlertsEnabled}
                onChange={(e) => setInAppAlertsEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-400 text-blue-600"
              />
              Enable in-app recall match notifications
            </label>

            <label
              className={`flex items-center gap-2.5 text-sm ${
                emailDeliveryReady
                  ? 'text-[var(--tn-text-primary)]'
                  : 'text-[var(--tn-text-muted)]'
              }`}
            >
              <input
                type="checkbox"
                checked={emailDeliveryReady ? emailAlertsEnabled : false}
                disabled={!emailDeliveryReady}
                onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-400 text-blue-600 disabled:opacity-50"
              />
              <span>
                Enable email recall alert delivery channel
                {!emailDeliveryReady && (
                  <span className="ml-2 font-mono text-[11px] text-[var(--tn-text-muted)]">
                    · Not Configured
                  </span>
                )}
              </span>
            </label>
          </div>

          <div className="pt-4 border-t border-[var(--tn-border)] flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>

      {/* Outgoing Webhooks (Slack & Discord), High-Risk Email Digest & Twilio SMS Alerts */}
      <div className="max-w-5xl tn-panel rounded-xl p-6 mt-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Webhook className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[var(--tn-text-primary)]">
                Outgoing Recall Broadcasts, Email Digest &amp; Twilio SMS
              </h2>
            </div>
            <p className="text-xs text-[var(--tn-text-muted)] mt-1">
              Broadcast real-time safety notices to external Slack or Discord channels, dispatch high-risk email digests, and trigger urgent Twilio SMS alerts.
            </p>
          </div>
          <button
            type="button"
            disabled={channelBusy !== null}
            onClick={handleSaveChannels}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
          >
            {channelBusy === 'save' ? 'Saving...' : 'Save Channels'}
          </button>
        </div>

        {channelResult && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-300"
          >
            {channelResult}
          </div>
        )}
        {channelError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-700 dark:text-red-300"
          >
            {channelError}
          </div>
        )}

        {/* Slack & Discord Webhooks */}
        <div className="space-y-4 pt-2 border-t border-[var(--tn-border)]">
          <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
            External Slack &amp; Discord Incoming Webhooks
          </p>

          <div className="space-y-2">
            <label htmlFor="settings-slack-webhook" className="block text-xs font-medium text-[var(--tn-text-secondary)]">
              Slack Incoming Webhook URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="settings-slack-webhook"
                type="url"
                value={slackWebhookUrl}
                onChange={(e) => setSlackWebhookUrl(e.target.value)}
                placeholder="https://hooks.slack.com/services/T000/B000/XXXX"
                className="tn-input flex-1 px-3 py-2 text-xs font-mono rounded-lg"
              />
              <button
                type="button"
                disabled={channelBusy !== null}
                onClick={() => handleTestWebhook('slack')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                {channelBusy === 'slack' ? 'Testing...' : 'Test Slack'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="settings-discord-webhook" className="block text-xs font-medium text-[var(--tn-text-secondary)]">
              Discord Incoming Webhook URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="settings-discord-webhook"
                type="url"
                value={discordWebhookUrl}
                onChange={(e) => setDiscordWebhookUrl(e.target.value)}
                placeholder="https://discord.com/api/webhooks/000000/XXXX"
                className="tn-input flex-1 px-3 py-2 text-xs font-mono rounded-lg"
              />
              <button
                type="button"
                disabled={channelBusy !== null}
                onClick={() => handleTestWebhook('discord')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5 text-[var(--tn-violet)]" aria-hidden="true" />
                {channelBusy === 'discord' ? 'Testing...' : 'Test Discord'}
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={channelBusy !== null || (!slackWebhookUrl.trim() && !discordWebhookUrl.trim())}
              onClick={handleBroadcastWebhooks}
              className="px-3.5 py-2 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg disabled:opacity-50"
            >
              {channelBusy === 'broadcast' ? 'Broadcasting...' : 'Broadcast Active Safety Alert to Channels'}
            </button>
          </div>
        </div>

        {/* High-Risk Email Digest (Resend & SMTP) */}
        <div className="space-y-3 pt-4 border-t border-[var(--tn-border)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <Mail className="w-4 h-4 text-[var(--tn-cyan)] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
                    Automatic High-Risk Recall Email Digest
                  </p>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      resendConfigured
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-[var(--tn-text-muted)]'
                    }`}
                  >
                    Resend: {integrationsStatus.resend.status}
                  </span>
                  <span aria-hidden="true" className="text-[var(--tn-text-muted)]">·</span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      smtpConfigured
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-[var(--tn-text-muted)]'
                    }`}
                  >
                    SMTP: {integrationsStatus.smtp.status}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--tn-text-muted)] mt-0.5">
                  {emailDeliveryReady
                    ? 'Dispatches automated email summaries whenever a verified notice matches Vault assets.'
                    : 'Optional integration disabled: Resend and SMTP credentials are Not Configured on the server.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={channelBusy !== null || !emailDeliveryReady}
              onClick={handleDispatchDigest}
              className="px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {channelBusy === 'email'
                ? 'Dispatching...'
                : emailDeliveryReady
                  ? 'Dispatch Email Digest Now'
                  : 'Email Disabled (Not Configured)'}
            </button>
          </div>
          <label
            className={`flex items-center gap-2.5 text-xs ${
              emailDeliveryReady
                ? 'text-[var(--tn-text-primary)]'
                : 'text-[var(--tn-text-muted)]'
            }`}
          >
            <input
              type="checkbox"
              checked={emailDeliveryReady ? emailDigestEnabled : false}
              disabled={!emailDeliveryReady}
              onChange={(e) => setEmailDigestEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-400 text-blue-600 disabled:opacity-50"
            />
            Automatically dispatch digest alerts for confirmed &amp; high-risk recall matches
          </label>
        </div>

        {/* Twilio SMS Urgent Alerts */}
        <div className="space-y-3 pt-4 border-t border-[var(--tn-border)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <MessageSquare className="w-4 h-4 text-[var(--tn-cyan)] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-[var(--tn-text-primary)]">
                    Urgent Twilio SMS Recall Warnings
                  </p>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      twilioConfigured
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-[var(--tn-text-muted)]'
                    }`}
                  >
                    Twilio SMS: {integrationsStatus.twilio.status}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--tn-text-muted)] mt-0.5">
                  {twilioConfigured
                    ? 'Send immediate SMS dispatches to registered mobile numbers for urgent confirmed recalls.'
                    : 'Optional integration disabled: Twilio credentials are Not Configured on the server.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={channelBusy !== null || !twilioConfigured || !phoneNumber.trim()}
              onClick={handleDispatchSms}
              className="px-3 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {channelBusy === 'sms'
                ? 'Sending...'
                : twilioConfigured
                  ? 'Send Urgent Test SMS'
                  : 'SMS Disabled (Not Configured)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label htmlFor="settings-phone" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                Registered Mobile Number (E.164)
              </label>
              <input
                id="settings-phone"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+14155550199"
                className="tn-input w-full px-3 py-2 text-xs font-mono rounded-lg"
              />
            </div>
            <label
              className={`flex items-center gap-2.5 text-xs pt-4 sm:pt-5 ${
                twilioConfigured
                  ? 'text-[var(--tn-text-primary)]'
                  : 'text-[var(--tn-text-muted)]'
              }`}
            >
              <input
                type="checkbox"
                checked={twilioConfigured ? smsAlertsEnabled : false}
                disabled={!twilioConfigured}
                onChange={(e) => setSmsAlertsEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-400 text-blue-600 disabled:opacity-50"
              />
              Enable urgent Twilio SMS recall warnings
            </label>
          </div>
        </div>
      </div>

      <div className="max-w-5xl tn-panel rounded-xl p-6 mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
            TRACENEST Standalone Offline Edition (V20.0)
          </h3>
          <p className="text-xs text-[var(--tn-text-secondary)] mt-1">
            Zero-dependency single-file HTML5 workspace stored locally in your browser&apos;s localStorage with V20.0 Passports, Chain of Custody, Knowledge Graph, TCO Scenario Lab, and 12 built-in diagnostics.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href="/tracenest.html"
            className="px-3.5 py-2 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg transition-colors whitespace-nowrap"
          >
            Open Offline App
          </a>
          <a
            href="/tracenest.html"
            download="tracenest.html"
            className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            Download tracenest.html
          </a>
        </div>
      </div>

      <div className="max-w-5xl tn-panel rounded-xl p-6 mt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Platform Infrastructure &amp; Integration Status
            </h3>
            <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
              Truthful capability boundaries for persistence and external Workspace connectors.
            </p>
          </div>
          <Link
            to="/chat"
            className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap"
          >
            Open Google Chat Bridge
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--tn-text-primary)]">Cloud Firestore + Auth</span>
              <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                FULLY IMPLEMENTED
              </span>
            </div>
            <p className="text-[var(--tn-text-secondary)]">
              Active cloud database (<code className="font-mono">{firebaseConfig.projectId}</code> ·{' '}
              <code className="font-mono">{firebaseConfig.firestoreDatabaseId}</code>).
            </p>
          </div>

          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--tn-text-primary)]">Google Workspace Chat</span>
              <span
                className={`font-mono text-[10px] font-semibold ${
                  workspaceAccessToken
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-blue-700 dark:text-cyan-300'
                }`}
              >
                {workspaceAccessToken ? 'CONNECTED' : 'INTEGRATION READY'}
              </span>
            </div>
            <p className="text-[var(--tn-text-secondary)]">
              Requires Business/Enterprise Google Workspace &amp; Cloud Console Chat App setup. Token held in memory only.
            </p>
          </div>

          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--tn-text-primary)]">Twilio SMS Notifications</span>
              <span
                className={`font-mono text-[10px] font-semibold ${
                  twilioConfigured
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[var(--tn-text-muted)]'
                }`}
              >
                {integrationsStatus.twilio.status}
              </span>
            </div>
            <p className="text-[var(--tn-text-secondary)]">
              {integrationsStatus.twilio.reason}
            </p>
          </div>

          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--tn-text-primary)]">Resend Email Notifications</span>
              <span
                className={`font-mono text-[10px] font-semibold ${
                  resendConfigured
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[var(--tn-text-muted)]'
                }`}
              >
                {integrationsStatus.resend.status}
              </span>
            </div>
            <p className="text-[var(--tn-text-secondary)]">
              {integrationsStatus.resend.reason}
            </p>
          </div>

          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--tn-text-primary)]">SMTP Email Delivery</span>
              <span
                className={`font-mono text-[10px] font-semibold ${
                  smtpConfigured
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[var(--tn-text-muted)]'
                }`}
              >
                {integrationsStatus.smtp.status}
              </span>
            </div>
            <p className="text-[var(--tn-text-secondary)]">
              {integrationsStatus.smtp.reason}
            </p>
          </div>

          <div className="p-3.5 rounded-xl tn-panel-elevated space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--tn-text-primary)]">Cloud SQL (PostgreSQL)</span>
              <span className="font-mono text-[10px] font-semibold text-[var(--tn-text-muted)]">
                UNAVAILABLE
              </span>
            </div>
            <p className="text-[var(--tn-text-secondary)]">
              GCP project <code className="font-mono">{firebaseConfig.projectId}</code> has reached its Developer Edition instance quota (max 2 per project). Data persistence uses Firebase Firestore + local browser storage instead.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
