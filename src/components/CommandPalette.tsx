import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bot,
  Box,
  Building2,
  CalendarClock,
  Compass,
  Cpu,
  FileCheck2,
  FileCode2,
  Gamepad2,
  GitBranch,
  Globe2,
  History,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Network,
  Orbit,
  Package,
  Radar,
  Scale,
  ScanSearch,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  buildCommandSearchIndex,
  filterAndRankCommandResults,
  sanitizeRecentSearches,
  type CommandSearchScope,
  type UnifiedCommandItem,
} from '../lib/apexReality';
import {
  fetchBomNodes,
  fetchEngineeringChanges,
  fetchEngineeringRequirements,
  fetchEvidenceRecords,
  fetchProducts,
  fetchPublishedAndAuthorizedNotices,
} from '../lib/dataService';
import { HORIZON_AGENT_LIST } from '../lib/horizon';
import { SPATIAL_ENVIRONMENTS } from '../lib/omegaVisuals';

const RECENT_PALETTE_KEY = 'tracenest_recent_palette_searches';

function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_PALETTE_KEY);
    return raw ? sanitizeRecentSearches(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const clean = query.trim();
  if (!clean) return <>{text}</>;
  const terms = clean
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (terms.length === 0) return <>{text}</>;

  const regex = new RegExp(`(${terms.join('|')})`, 'ig');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        terms.some((t) => new RegExp(`^${t}$`, 'i').test(part)) ? (
          <mark
            key={idx}
            className="bg-sky-500/20 dark:bg-cyan-400/25 text-inherit rounded-xs px-0.5 font-semibold"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        ),
      )}
    </>
  );
}

function getIconForGroup(item: UnifiedCommandItem): typeof Search {
  if (item.actionId) return Zap;
  switch (item.group) {
    case 'Recall Intelligence':
      return Radar;
    case 'Vault Products':
      return Package;
    case 'Suppliers & Brands':
      return Building2;
    case 'Evidence & Passports':
      return FileCheck2;
    case 'AI Agents':
      return Bot;
    case 'Requirements':
      return FileCode2;
    case 'BOM Nodes':
      return Layers;
    case 'Engineering Changes':
      return Wrench;
    case 'Spatial Environments':
      return Compass;
    default:
      if (item.to === '/dashboard') return LayoutDashboard;
      if (item.to === '/engineering') return GitBranch;
      if (item.to === '/supply-chain') return Network;
      if (item.to === '/maps') return Globe2;
      if (item.to === '/worlds') return Orbit;
      if (item.to === '/game') return Gamepad2;
      if (item.to === '/omniverse') return Layers;
      if (item.to === '/titan') return Sparkles;
      if (item.to === '/horizon') return Box;
      if (item.to === '/cyber') return Cpu;
      if (item.to === '/regulatory') return Scale;
      if (item.to === '/trustscan') return ScanSearch;
      if (item.to === '/warranty') return CalendarClock;
      if (item.to === '/insights') return BarChart3;
      if (item.to === '/notifications') return Bell;
      if (item.to === '/chat') return MessageSquare;
      if (item.to === '/settings') return Settings;
      if (item.to === '/admin') return ShieldAlert;
      return LayoutDashboard;
  }
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user, apiFetch } = useAuth();
  const { workspaces, playSound, toggleTheme, setWorkspaceMode, toggleFocusMode } = useTheme();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [queryText, setQueryText] = useState('');
  const [scope, setScope] = useState<CommandSearchScope>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(readRecentSearches);

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: open && Boolean(user),
  });

  const noticesQuery = useQuery({
    queryKey: ['notices', user?.uid, user?.role],
    queryFn: () => fetchPublishedAndAuthorizedNotices(user, apiFetch),
    enabled: open,
  });

  const evidenceQuery = useQuery({
    queryKey: ['evidence-records', user?.uid],
    queryFn: () => fetchEvidenceRecords(user!, apiFetch),
    enabled: open && Boolean(user),
  });

  const reqsQuery = useQuery({
    queryKey: ['engineering-requirements', user?.uid, 'all'],
    queryFn: () => fetchEngineeringRequirements(user!, apiFetch),
    enabled: open && Boolean(user),
  });

  const bomQuery = useQuery({
    queryKey: ['engineering-bom', user?.uid, 'all'],
    queryFn: () => fetchBomNodes(user!, apiFetch),
    enabled: open && Boolean(user),
  });

  const ecosQuery = useQuery({
    queryKey: ['engineering-ecos', user?.uid, 'all'],
    queryFn: () => fetchEngineeringChanges(user!, apiFetch),
    enabled: open && Boolean(user),
  });

  useEffect(() => {
    if (open) {
      setQueryText('');
      setScope('all');
      setActiveIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const items = useMemo<UnifiedCommandItem[]>(() => {
    const baseRoutes: Array<{
      id: string;
      group: UnifiedCommandItem['group'];
      label: string;
      subtitle: string;
      to: string;
      keywords: string;
    }> = [
      {
        id: 'route_dashboard',
        group: 'Workspaces',
        label: 'Nexus Command Centre',
        subtitle: 'Safety, warranty, 3D Product Galaxy & live operational overview',
        to: '/dashboard',
        keywords: 'home overview summary telemetry nexus',
      },
      {
        id: 'route_vault',
        group: 'Workspaces',
        label: 'My Vault',
        subtitle: 'Registered consumer & hardware products',
        to: '/vault',
        keywords: 'inventory products assets',
      },
      {
        id: 'route_engineering',
        group: 'Workspaces',
        label: 'Engineering Workbench',
        subtitle: 'Requirements, Multi-Level BOM, ECO Impact, MBSE & Digital Thread',
        to: '/engineering',
        keywords: 'bom requirements eco mbse sysml oslc engineering change digital thread',
      },
      {
        id: 'route_horizon',
        group: 'Workspaces',
        label: 'Horizon V30 Observatory',
        subtitle: '3D Spatial Twin, Physics Sim, Forensics & Autonomous Workflows',
        to: '/horizon',
        keywords: '3d threejs spatial physics thermal forensics gtin workflows',
      },
      {
        id: 'route_supply_chain',
        group: 'Workspaces',
        label: 'Supply Chain & Evidence Control Tower',
        subtitle: 'Supplier risk network, contradiction vault & readiness exports',
        to: '/supply-chain',
        keywords: 'supply chain supplier single source evidence contradictions csv html export',
      },
      {
        id: 'route_geo_maps',
        group: 'Workspaces',
        label: 'Geo Supply Chain & Compliance Hub',
        subtitle: 'Interactive facility atlas, hub search & route corridors',
        to: '/maps',
        keywords: 'google maps geospatial hub factory testing lab route corridor places',
      },
      {
        id: 'route_worlds',
        group: 'Workspaces',
        label: 'Genie 4 Playable World Twin Studio',
        subtitle: 'Interactive 3D navigable inspection environments',
        to: '/worlds',
        keywords: 'genie 4 playable world 3d inspection webrtc simulation',
      },
      {
        id: 'route_game',
        group: 'Workspaces',
        label: 'Sentinel Drift — Telemetry Defense Sim',
        subtitle: '2D tactical interceptor simulation',
        to: '/game',
        keywords: 'game arcade sentinel drift simulation training',
      },
      {
        id: 'route_omniverse',
        group: 'Workspaces',
        label: 'Omniverse Product Intelligence OS',
        subtitle: '7-layer digital thread, CAPA cases, Carbon LCA & connectors',
        to: '/omniverse',
        keywords: 'omniverse 7 layers capa quality claim lca carbon connectors dpp',
      },
      {
        id: 'route_titan',
        group: 'Workspaces',
        label: 'Titan Singularity V4.0 & NEXUS Brain',
        subtitle: 'Batch genealogy, Lab verification, Material Sankey & TCO twin',
        to: '/titan',
        keywords: 'titan singularity v4 nexus brain sankey genealogy lab spares tco',
      },
      {
        id: 'route_cyber',
        group: 'Workspaces',
        label: 'Cyber Passport Studio',
        subtitle: 'CycloneDX/SPDX SBOM, firmware history & EoS',
        to: '/cyber',
        keywords: 'sbom firmware software cyclonedx spdx',
      },
      {
        id: 'route_regulatory',
        group: 'Workspaces',
        label: 'Regulatory Command',
        subtitle: 'EU-CRA, BIS-CRS, EU-GPSR clause diffs & obligations',
        to: '/regulatory',
        keywords: 'regulations compliance obligations bis cra gpsr',
      },
      {
        id: 'route_trustscan',
        group: 'Workspaces',
        label: 'TrustScan',
        subtitle: 'Pre-purchase safety and identifier risk check',
        to: '/trustscan',
        keywords: 'pre-purchase scan verify',
      },
      {
        id: 'route_warranty',
        group: 'Workspaces',
        label: 'Warranty OS',
        subtitle: 'Warranty expiry countdowns and coverage ledger',
        to: '/warranty',
        keywords: 'warranty expiry invoice claim',
      },
      {
        id: 'route_radar',
        group: 'Workspaces',
        label: 'Recall Radar',
        subtitle: 'Verified recall & safety notice registry',
        to: '/radar',
        keywords: 'recalls bulletins notices bis fssai ccpa',
      },
      {
        id: 'route_intelligence',
        group: 'Workspaces',
        label: 'AI Intelligence',
        subtitle: 'Grounded Q&A over registered products and notices',
        to: '/intelligence',
        keywords: 'ai assistant gemini safety questions',
      },
      {
        id: 'route_insights',
        group: 'Workspaces',
        label: 'Safety Insights & 3D Galaxy',
        subtitle: 'Portfolio risk distribution, resolution analytics & 3D network',
        to: '/insights',
        keywords: 'charts analytics insights galaxy 3d',
      },
      {
        id: 'route_notifications',
        group: 'Workspaces',
        label: 'Notifications',
        subtitle: 'Safety alert inbox and match updates',
        to: '/notifications',
        keywords: 'alerts inbox unread',
      },
      {
        id: 'route_chat',
        group: 'Workspaces',
        label: 'Google Chat Safety Bridge',
        subtitle: 'Browse Google Chat spaces & dispatch confirmed safety notices',
        to: '/chat',
        keywords: 'google chat workspace spaces dispatch alerts oauth',
      },
      {
        id: 'route_settings',
        group: 'Workspaces',
        label: 'Settings',
        subtitle: 'Appearance, alert channels, webhooks & reminder preferences',
        to: '/settings',
        keywords: 'preferences account webhooks twilio sms email density motion',
      },
    ];

    if (user?.role === 'admin' || user?.role === 'reviewer') {
      baseRoutes.push({
        id: 'route_admin',
        group: 'Workspaces',
        label: 'Admin Command',
        subtitle: 'Notice verification, user roles & audit log console',
        to: '/admin',
        keywords: 'admin reviewer queue verification audit',
      });
    }

    for (const env of SPATIAL_ENVIRONMENTS) {
      baseRoutes.push({
        id: `spatial_${env.id}`,
        group: 'Spatial Environments',
        label: `${env.code} · ${env.name}`,
        subtitle: `${env.workspaceTag} · ${env.subtitle}`,
        to: env.to,
        keywords: `spatial atlas environment ${env.code} ${env.workspaceTag} ${env.name}`,
      });
    }

    for (const ws of workspaces) {
      baseRoutes.push({
        id: `ws_${ws.id}`,
        group: 'Workspaces',
        label: ws.name,
        subtitle: `${ws.tierLabel} · ${ws.scopeNote}`,
        to: '/settings',
        keywords: `workspace org team ${ws.name} ${ws.tierLabel}`,
      });
    }

    return buildCommandSearchIndex({
      products: productsQuery.data || [],
      notices: noticesQuery.data || [],
      evidenceRecords: evidenceQuery.data?.records || [],
      requirements: reqsQuery.data || [],
      bomNodes: bomQuery.data || [],
      ecos: ecosQuery.data || [],
      baseRoutes,
      agents: HORIZON_AGENT_LIST,
    });
  }, [
    user?.role,
    productsQuery.data,
    noticesQuery.data,
    evidenceQuery.data,
    reqsQuery.data,
    bomQuery.data,
    ecosQuery.data,
    workspaces,
  ]);

  const filtered = useMemo(
    () => filterAndRankCommandResults(items, queryText, scope, 24),
    [items, queryText, scope],
  );

  useEffect(() => {
    if (activeIndex >= filtered.length) {
      setActiveIndex(0);
    }
  }, [filtered.length, activeIndex]);

  if (!open) return null;

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = sanitizeRecentSearches([clean, ...recentSearches]);
    setRecentSearches(next);
    try {
      window.localStorage.setItem(RECENT_PALETTE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem(RECENT_PALETTE_KEY);
    } catch {
      // ignore
    }
  };

  const handleSelect = (item: UnifiedCommandItem) => {
    if (queryText.trim()) {
      saveRecentSearch(queryText);
    }
    if (item.actionId === 'toggle_theme') {
      toggleTheme();
      onClose();
      return;
    }
    if (item.actionId === 'toggle_focus_mode') {
      toggleFocusMode();
      onClose();
      return;
    }
    if (item.actionId === 'mode_command') {
      setWorkspaceMode('command');
      playSound('click');
      onClose();
      return;
    }
    if (item.actionId === 'mode_executive') {
      setWorkspaceMode('executive');
      playSound('navigate');
      onClose();
      navigate(item.to);
      return;
    }
    if (item.actionId === 'mode_investigation') {
      setWorkspaceMode('investigation');
      playSound('navigate');
      onClose();
      navigate(item.to);
      return;
    }
    if (item.actionId === 'mode_spatial') {
      setWorkspaceMode('spatial');
      playSound('navigate');
      onClose();
      navigate(item.to);
      return;
    }
    if (item.actionId === 'mode_analytics') {
      setWorkspaceMode('analytics');
      playSound('navigate');
      onClose();
      navigate(item.to);
      return;
    }
    if (item.actionId === 'open_3d_galaxy') {
      playSound('open');
      onClose();
      navigate('/dashboard?galaxy=1');
      return;
    }
    playSound('navigate');
    onClose();
    navigate(item.to);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-14 sm:pt-20 px-4 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl tn-panel rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--tn-border)]">
          <Search className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={queryText}
            onChange={(e) => {
              setQueryText(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0,
                );
              } else if (e.key === 'Enter' && filtered[activeIndex]) {
                e.preventDefault();
                handleSelect(filtered[activeIndex]);
              }
            }}
            placeholder="Search recall notices, Vault products, suppliers, evidence, agents, or actions..."
            aria-label="Search recall notices, products, suppliers, evidence, and actions"
            className="flex-1 text-sm text-[var(--tn-text-primary)] placeholder:text-[var(--tn-text-muted)] focus:outline-none bg-transparent"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              className="text-[11px] font-mono text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] px-1.5 py-0.5 rounded border border-[var(--tn-border)]"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2 border-b border-[var(--tn-border)] bg-[var(--tn-surface-elevated)] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Command palette search scope">
            {(
              [
                ['all', 'All'],
                ['notices', `Notices (${(noticesQuery.data || []).length})`],
                ['products', `Products (${(productsQuery.data || []).length})`],
                ['suppliers', 'Suppliers'],
                ['evidence', `Evidence (${(evidenceQuery.data?.records || []).length})`],
                [
                  'engineering',
                  `Eng (${(reqsQuery.data || []).length + (bomQuery.data || []).length + (ecosQuery.data || []).length})`,
                ],
                ['agents', 'Agents'],
                ['actions', 'Actions'],
              ] as Array<[CommandSearchScope, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={scope === key}
                onClick={() => {
                  setScope(key);
                  setActiveIndex(0);
                }}
                className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors ${
                  scope === key
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-[var(--tn-text-secondary)] hover:bg-[var(--tn-surface)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {!queryText.trim() && recentSearches.length > 0 && (
          <div className="px-4 py-2 border-b border-[var(--tn-border)] flex items-center justify-between gap-2 flex-wrap bg-[var(--tn-surface)]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--tn-text-muted)] font-mono mr-1">
                <History className="w-3 h-3" aria-hidden="true" />
                Recent:
              </span>
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setQueryText(term);
                    setActiveIndex(0);
                  }}
                  className="px-2 py-0.5 text-[11px] font-mono rounded border border-[var(--tn-border)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] hover:border-[var(--tn-border-strong)]"
                >
                  {term}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={clearRecentSearches}
              className="text-[11px] text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]"
            >
              Clear history
            </button>
          </div>
        )}

        <div className="max-h-[380px] overflow-y-auto divide-y divide-[var(--tn-border)]">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--tn-text-muted)]">
              No recall notices, products, suppliers, or evidence match &ldquo;{queryText}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = getIconForGroup(item);
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item)}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-sky-500/12 dark:bg-cyan-500/15 text-[var(--tn-text-primary)]'
                      : 'hover:bg-[var(--tn-surface-elevated)] text-[var(--tn-text-secondary)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-sky-600 dark:text-cyan-300' : 'text-[var(--tn-text-muted)]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate text-[var(--tn-text-primary)]">
                        <HighlightMatch text={item.label} query={queryText} />
                      </p>
                      <p className="text-xs text-[var(--tn-text-muted)] truncate">
                        <HighlightMatch text={item.subtitle} query={queryText} />
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--tn-text-muted)] shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-[var(--tn-surface-elevated)] border-t border-[var(--tn-border)] flex items-center justify-between text-[11px] text-[var(--tn-text-muted)]">
          <span>Use ↑ ↓ to navigate · Enter to execute · Esc to close</span>
          <span className="font-mono">Ctrl / ⌘ + K</span>
        </div>
      </div>
    </div>
  );
}
