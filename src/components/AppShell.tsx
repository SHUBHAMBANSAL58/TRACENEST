import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  Bot,
  Box,
  Building2,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Cpu,
  Eye,
  EyeOff,
  Gamepad2,
  GitBranch,
  Globe2,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Network,
  Orbit,
  Package,
  Palette,
  Pin,
  Plus,
  Radar,
  Scale,
  ScanSearch,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';
import { PAGE_ENTER_VARIANTS } from '../lib/motionPresets';
import {
  APEX_BACKGROUND_MODES,
  WORKSPACE_MODE_SPECS,
  type MotionModePreference,
  type UiDensityPreference,
} from '../lib/apexReality';
import {
  SPATIAL_ENVIRONMENTS,
  resolveSpatialEnvironment,
  type SurfaceStylePreference,
  type VisualQualityPreference,
} from '../lib/omegaVisuals';
import { useInvestigationTray } from '../lib/investigationTray';
import { AmbientUniverseBackground } from './AmbientUniverseBackground';
import { CommandPalette } from './CommandPalette';
import neonLogoEmblem from '../assets/images/tracenest_neon_emblem_1796889684198.jpg';

const SIDEBAR_PREF_KEY = 'tracenest_sidebar_collapsed';
const PINNED_ROUTES_KEY = 'tracenest_pinned_routes';
const RECENT_ROUTES_KEY = 'tracenest_recent_routes';
const DEFAULT_PINNED_ROUTES = ['/dashboard', '/vault', '/radar', '/intelligence'];

function readStoredRoutes(key: string, fallback: string[]): string[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

export function AppShell({
  title,
  breadcrumb,
  primaryAction,
  unreadCount = 0,
  children,
}: {
  title: string;
  breadcrumb?: string;
  primaryAction?: React.ReactNode;
  unreadCount?: number;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const {
    theme,
    isDark,
    setTheme,
    toggleTheme,
    environment,
    setEnvironment,
    envConfig,
    setEnvConfig,
    qualityMode,
    setQualityMode,
    qualityBudget,
    motionMode,
    setMotionMode,
    density,
    setDensity,
    workspaceMode,
    focusMode,
    setWorkspaceMode,
    toggleFocusMode,
    soundEnabled,
    toggleSound,
    playSound,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
  } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const { items: trayItems, unpinItem, clearTray } = useInvestigationTray();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [atmosphereOpen, setAtmosphereOpen] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [pinnedRoutes, setPinnedRoutes] = useState<string[]>(() =>
    readStoredRoutes(PINNED_ROUTES_KEY, DEFAULT_PINNED_ROUTES),
  );
  const [recentRoutes, setRecentRoutes] = useState<string[]>(() =>
    readStoredRoutes(RECENT_ROUTES_KEY, []),
  );
  const atmosphereRef = useRef<HTMLDivElement | null>(null);
  const atlasRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const activeSpatialEnv = useMemo(
    () => resolveSpatialEnvironment(location.pathname),
    [location.pathname],
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_PREF_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!atmosphereOpen && !atlasOpen && !workspaceOpen && !trayOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (atmosphereOpen && atmosphereRef.current && !atmosphereRef.current.contains(e.target as Node)) {
        setAtmosphereOpen(false);
      }
      if (atlasOpen && atlasRef.current && !atlasRef.current.contains(e.target as Node)) {
        setAtlasOpen(false);
      }
      if (workspaceOpen && workspaceRef.current && !workspaceRef.current.contains(e.target as Node)) {
        setWorkspaceOpen(false);
      }
      if (trayOpen && trayRef.current && !trayRef.current.contains(e.target as Node)) {
        setTrayOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [atmosphereOpen, atlasOpen, workspaceOpen, trayOpen]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      const isEditing =
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        Boolean(target?.isContentEditable);

      if (event.key === 'Escape') {
        if (trayOpen) {
          setTrayOpen(false);
          return;
        }
        if (workspaceOpen) {
          setWorkspaceOpen(false);
          return;
        }
        if (atlasOpen) {
          setAtlasOpen(false);
          return;
        }
        if (atmosphereOpen) {
          setAtmosphereOpen(false);
          return;
        }
        if (paletteOpen) {
          event.preventDefault();
          setPaletteOpen(false);
          return;
        }
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setAtlasOpen(false);
        setAtmosphereOpen(false);
        setWorkspaceOpen(false);
        setPaletteOpen((prev) => {
          const next = !prev;
          if (next) playSound('open');
          return next;
        });
        return;
      }

      if (isEditing) return;
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paletteOpen, atmosphereOpen, atlasOpen, workspaceOpen, playSound]);

  const isAdminOrReviewer = user?.role === 'admin' || user?.role === 'reviewer';

  const navGroups = useMemo(
    () => [
      {
        heading: 'Command',
        items: [
          { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { to: '/vault', label: 'My Vault', icon: Package },
          { to: '/insights', label: 'Safety Insights', icon: BarChart3 },
        ],
      },
      {
        heading: 'Lifecycle & Twin',
        items: [
          { to: '/engineering', label: 'Engineering', icon: GitBranch },
          { to: '/supply-chain', label: 'Supply Chain', icon: Network },
          { to: '/maps', label: 'Geo Supply Maps', icon: Globe2 },
          { to: '/omniverse', label: 'Omniverse OS', icon: Layers },
          { to: '/titan', label: 'Titan V4.0', icon: Sparkles },
          { to: '/horizon', label: 'Horizon V30', icon: Box },
          { to: '/worlds', label: 'Genie 4 Worlds', icon: Orbit },
          { to: '/game', label: 'Sentinel Drift Sim', icon: Gamepad2 },
        ],
      },
      {
        heading: 'Safety & Trust',
        items: [
          { to: '/cyber', label: 'Cyber Passport', icon: Cpu },
          { to: '/regulatory', label: 'Regulatory', icon: Scale },
          { to: '/trustscan', label: 'TrustScan', icon: ScanSearch },
          { to: '/warranty', label: 'Warranty OS', icon: CalendarClock },
          { to: '/radar', label: 'Recall Radar', icon: Radar },
        ],
      },
      {
        heading: 'Intelligence',
        items: [
          { to: '/intelligence', label: 'AI Intelligence', icon: Bot },
          {
            to: '/notifications',
            label: unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications',
            icon: Bell,
          },
          { to: '/chat', label: 'Google Chat', icon: MessageSquare },
          { to: '/settings', label: 'Settings', icon: Settings },
        ],
      },
    ],
    [unreadCount],
  );

  const allNavItems = useMemo(() => {
    const base = navGroups.flatMap((g) => g.items);
    if (isAdminOrReviewer) {
      base.push({ to: '/admin', label: 'Admin Command', icon: ShieldAlert });
    }
    return base;
  }, [navGroups, isAdminOrReviewer]);

  const navItemByPath = useMemo(
    () => new Map(allNavItems.map((item) => [item.to, item])),
    [allNavItems],
  );

  // Track recently visited modules in localStorage
  useEffect(() => {
    const matched = allNavItems.find(
      (item) => location.pathname === item.to || (item.to !== '/dashboard' && location.pathname.startsWith(item.to)),
    );
    if (!matched) return;
    setRecentRoutes((prev) => {
      const next = [matched.to, ...prev.filter((r) => r !== matched.to)].slice(0, 4);
      try {
        window.localStorage.setItem(RECENT_ROUTES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
  }, [location.pathname, allNavItems]);

  const togglePinRoute = (route: string) => {
    setPinnedRoutes((prev) => {
      const next = prev.includes(route) ? prev.filter((r) => r !== route) : [route, ...prev].slice(0, 6);
      try {
        window.localStorage.setItem(PINNED_ROUTES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
  };

  const pinnedItems = useMemo(
    () => pinnedRoutes.map((route) => navItemByPath.get(route)).filter(Boolean) as Array<{ to: string; label: string; icon: typeof LayoutDashboard }>,
    [pinnedRoutes, navItemByPath],
  );

  const recentItems = useMemo(
    () =>
      recentRoutes
        .filter((route) => !pinnedRoutes.includes(route))
        .map((route) => navItemByPath.get(route))
        .filter(Boolean)
        .slice(0, 3) as Array<{ to: string; label: string; icon: typeof LayoutDashboard }>,
    [recentRoutes, pinnedRoutes, navItemByPath],
  );

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const renderNavLink = (
    item: { to: string; label: string; icon: typeof LayoutDashboard },
    compact: boolean,
    onClick?: () => void,
    allowPinControl = false,
  ) => {
    const Icon = item.icon;
    const active =
      location.pathname === item.to ||
      (item.to !== '/dashboard' && location.pathname.startsWith(item.to));
    const isPinned = pinnedRoutes.includes(item.to);

    return (
      <div key={item.to} className="relative group/nav flex items-center">
        <Link
          to={item.to}
          title={compact ? item.label : undefined}
          onClick={() => {
            playSound('navigate');
            onClick?.();
          }}
          className={`relative flex-1 min-w-0 flex items-center ${compact ? 'justify-center px-2' : 'gap-3 px-3 pr-7'} py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
            active
              ? 'text-cyan-200'
              : 'text-slate-300/85 hover:text-white hover:bg-slate-800/70'
          }`}
        >
          {active && (
            <motion.span
              layoutId={compact ? 'sidebar-active-compact' : 'sidebar-active-full'}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 rounded-lg bg-gradient-to-r from-blue-600/30 via-cyan-500/15 to-transparent border border-cyan-400/35 pointer-events-none"
            />
          )}
          <Icon
            className={`relative z-10 w-4 h-4 shrink-0 ${
              active ? 'text-cyan-300' : 'text-slate-400 group-hover:text-cyan-300'
            }`}
            aria-hidden="true"
          />
          {!compact && <span className="relative z-10 truncate">{item.label}</span>}
        </Link>
        {!compact && allowPinControl && (
          <button
            type="button"
            onClick={() => togglePinRoute(item.to)}
            aria-label={isPinned ? `Unpin ${item.label}` : `Pin ${item.label}`}
            title={isPinned ? 'Unpin module' : 'Pin to favorites'}
            className={`absolute right-1.5 z-20 p-1 rounded transition-opacity ${
              isPinned
                ? 'text-cyan-300 opacity-85 hover:opacity-100'
                : 'text-slate-500 opacity-0 group-hover/nav:opacity-100 focus:opacity-100 hover:text-cyan-300'
            }`}
          >
            <Pin className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--tn-bg)] text-[var(--tn-text-primary)] flex relative">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-blue-600 focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Animated Aurora, Perspective Horizon Grid & Particle Universe */}
      <AmbientUniverseBackground spatialEnvId={activeSpatialEnv.id} />

      {/* Desktop Obsidian Command Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 bg-[#080E1D] text-slate-100 border-r border-slate-800/90 relative z-20 transition-[width,opacity] duration-200 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-64'
        } ${focusMode ? 'opacity-75 hover:opacity-100' : 'opacity-100'}`}
      >
        <div
          className={`h-16 flex items-center border-b border-slate-800/90 ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          <Link
            to="/dashboard"
            className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
            title="TRACENEST Command Center"
          >
            <img
              src={neonLogoEmblem}
              alt="TRACENEST neon cyber emblem"
              className="w-7 h-7 rounded-lg object-cover border border-cyan-400/50 shadow-sm shadow-cyan-500/25 shrink-0"
            />
            {!sidebarCollapsed && <span>TRACENEST</span>}
          </Link>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapse}
              aria-label="Collapse sidebar navigation"
              title="Compact sidebar"
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="px-2 pt-3 flex justify-center">
            <button
              type="button"
              onClick={toggleSidebarCollapse}
              aria-label="Expand sidebar navigation"
              title="Expand sidebar"
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <nav aria-label="Workspace navigation" className="flex-1 px-2.5 py-4 space-y-5 overflow-y-auto">
          {!sidebarCollapsed && pinnedItems.length > 0 && (
            <div className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-medium text-cyan-300/80 flex items-center gap-1.5">
                <Pin className="w-3 h-3" aria-hidden="true" />
                Pinned Favorites
              </p>
              {pinnedItems.map((item) => renderNavLink(item, sidebarCollapsed, undefined, true))}
            </div>
          )}

          {!sidebarCollapsed && recentItems.length > 0 && (
            <div className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-medium text-slate-400/80 flex items-center gap-1.5">
                <Clock className="w-3 h-3" aria-hidden="true" />
                Recent Modules
              </p>
              {recentItems.map((item) => renderNavLink(item, sidebarCollapsed))}
            </div>
          )}

          {navGroups.map((group) => (
            <div key={group.heading} className="space-y-1">
              {!sidebarCollapsed && (
                <p className="px-3 pb-1 text-[11px] font-medium text-slate-400/80">
                  {group.heading}
                </p>
              )}
              {group.items.map((item) => renderNavLink(item, sidebarCollapsed, undefined, true))}
            </div>
          ))}

          {isAdminOrReviewer && (
            <div className="pt-4 border-t border-slate-800/90 space-y-1">
              {!sidebarCollapsed && (
                <p className="px-3 pb-1 text-[11px] font-medium text-slate-400/80">
                  Administration
                </p>
              )}
              {renderNavLink(
                { to: '/admin', label: 'Admin Command', icon: ShieldAlert },
                sidebarCollapsed,
                undefined,
                true,
              )}
            </div>
          )}
        </nav>

        <div className="p-3.5 border-t border-slate-800/90 space-y-2.5">
          {/* Spatial Atlas Quick Switcher in Sidebar */}
          {!sidebarCollapsed && (
            <div ref={atlasRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setAtlasOpen((prev) => !prev);
                  setWorkspaceOpen(false);
                }}
                aria-expanded={atlasOpen}
                aria-label="Open Spatial Atlas environment switcher"
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-300 bg-slate-900/75 hover:bg-slate-800 border border-slate-800 transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Compass className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                  <span className="truncate font-medium">
                    {activeSpatialEnv.code} · {activeSpatialEnv.name}
                  </span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
              </button>

              {atlasOpen && (
                <div className="absolute left-full bottom-0 ml-2 w-[360px] tn-popover rounded-xl p-3.5 z-50 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)]">
                      Spatial Environments (01–10)
                    </p>
                    <span className="text-[11px] font-mono text-[var(--tn-cyan)]">
                      {activeSpatialEnv.code}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1 max-h-[300px] overflow-y-auto pr-0.5">
                    {SPATIAL_ENVIRONMENTS.map((env) => {
                      const isCurrent = env.id === activeSpatialEnv.id;
                      return (
                        <button
                          key={env.id}
                          type="button"
                          onClick={() => {
                            setAtlasOpen(false);
                            playSound('navigate');
                            navigate(env.to);
                          }}
                          className={`p-2 rounded-lg text-left transition-colors border ${
                            isCurrent
                              ? 'bg-sky-500/15 border-cyan-400/50 text-[var(--tn-text-primary)]'
                              : 'tn-panel-elevated border-transparent hover:border-[var(--tn-border-strong)] text-[var(--tn-text-secondary)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--tn-text-primary)] truncate">
                              {env.name}
                            </span>
                            <span className="font-mono text-[10px] text-[var(--tn-cyan)] shrink-0">
                              {env.code}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Workspace Switcher & Account Context */}
          {!sidebarCollapsed && (
            <div ref={workspaceRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setWorkspaceOpen((prev) => !prev);
                  setAtlasOpen(false);
                }}
                aria-expanded={workspaceOpen}
                className="w-full px-2.5 py-2 rounded-lg bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 text-left transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white truncate">{user?.displayName || 'Guest'}</p>
                  <Building2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {activeWorkspace.name} · {user?.role ? `${user.role.charAt(0).toUpperCase()}${user.role.slice(1)}` : 'Viewer'}
                </p>
              </button>

              {workspaceOpen && (
                <div className="absolute left-full bottom-0 ml-2 w-72 tn-popover rounded-xl p-3.5 z-50 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--tn-text-muted)]">
                    <span>WORKSPACE CONTEXT</span>
                    <Link
                      to="/settings"
                      onClick={() => setWorkspaceOpen(false)}
                      className="text-[var(--tn-cyan)] hover:underline"
                    >
                      Manage
                    </Link>
                  </div>
                  <div className="space-y-1">
                    {workspaces.map((ws) => {
                      const active = ws.id === activeWorkspace.id;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => {
                            setActiveWorkspaceId(ws.id);
                            setWorkspaceOpen(false);
                            playSound('click');
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-start justify-between gap-2 ${
                            active
                              ? 'bg-sky-500/15 text-[var(--tn-text-primary)] font-semibold'
                              : 'text-[var(--tn-text-secondary)] hover:bg-[var(--tn-surface-elevated)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate">{ws.name}</p>
                            <p className="text-[10px] text-[var(--tn-text-muted)] truncate">{ws.scopeNote}</p>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0 mt-0.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              title={sidebarCollapsed ? 'Sign Out' : undefined}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-slate-700/80 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span>Sign Out</span>}
            </button>
          ) : (
            <Link
              to="/login"
              className="w-full flex items-center justify-center px-3 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-600 rounded-lg transition-colors whitespace-nowrap"
            >
              {sidebarCollapsed ? 'In' : 'Sign In'}
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Nav Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-full bg-[#080E1D] text-slate-100 border-r border-slate-800 flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
              <span className="font-display text-base font-bold text-white flex items-center gap-2.5">
                <img
                  src={neonLogoEmblem}
                  alt="TRACENEST neon cyber emblem"
                  className="w-7 h-7 rounded-lg object-cover border border-cyan-400/50 shrink-0"
                />
                TRACENEST
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-300 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
              <div className="px-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setPaletteOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-700/80 rounded-lg"
                >
                  <span className="inline-flex items-center gap-2">
                    <Search className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                    Quick Jump &amp; Atlas
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">⌘K</span>
                </button>
              </div>
              {navGroups.map((group) => (
                <div key={group.heading} className="space-y-1">
                  <p className="px-3 pb-1 text-[11px] font-medium text-slate-400">
                    {group.heading}
                  </p>
                  {group.items.map((item) =>
                    renderNavLink(item, false, () => setMobileNavOpen(false)),
                  )}
                </div>
              ))}
              {isAdminOrReviewer && (
                <div className="pt-3 border-t border-slate-800 space-y-1">
                  <p className="px-3 pb-1 text-[11px] font-medium text-slate-400">Administration</p>
                  {renderNavLink(
                    { to: '/admin', label: 'Admin Command', icon: ShieldAlert },
                    false,
                    () => setMobileNavOpen(false),
                  )}
                </div>
              )}
            </nav>
            <div className="p-4 border-t border-slate-800">
              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full py-2 text-sm font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg"
                >
                  Sign Out
                </button>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileNavOpen(false)}
                  className="block text-center w-full py-2 text-sm font-medium text-white bg-blue-700 rounded-lg"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        <header
          className="h-16 sticky top-0 z-20 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 border-b border-[var(--tn-border)] backdrop-blur-md"
          style={{ backgroundColor: 'var(--tn-surface-glass)' }}
        >
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1 text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              {breadcrumb && (
                <p className="text-[11px] text-[var(--tn-text-muted)] truncate">
                  {breadcrumb}
                </p>
              )}
              <h1 className="font-display text-sm sm:text-xl font-semibold text-[var(--tn-text-primary)] truncate">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Mobile Search Icon Trigger */}
            <button
              type="button"
              onClick={() => {
                playSound('open');
                setPaletteOpen(true);
              }}
              aria-label="Open command search"
              className="sm:hidden p-2 text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] tn-panel-elevated rounded-lg transition-colors shrink-0"
            >
              <Search className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
            </button>

            {/* Global Command Search Bar */}
            <button
              type="button"
              onClick={() => {
                playSound('open');
                setPaletteOpen(true);
              }}
              aria-label="Search everything and open command palette"
              className="hidden sm:inline-flex items-center justify-between gap-3 px-3 py-2 w-56 md:w-64 lg:w-72 text-xs text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)] tn-panel-elevated rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Search className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
                <span className="truncate">Search products, notices…</span>
              </span>
              <kbd className="font-mono text-[10px] text-[var(--tn-text-muted)] px-1.5 py-0.5 rounded border border-[var(--tn-border)] shrink-0">
                ⌘K
              </kbd>
            </button>

            {/* Active Workspace Mode Selector Chip */}
            <div
              role="group"
              aria-label="Workspace mode quick switch"
              className="hidden 2xl:inline-flex items-center p-0.5 rounded-lg tn-panel-elevated border border-[var(--tn-border)] shrink-0"
            >
              {WORKSPACE_MODE_SPECS.map((wsMode) => {
                const active = workspaceMode === wsMode.id;
                return (
                  <button
                    key={wsMode.id}
                    type="button"
                    onClick={() => {
                      setWorkspaceMode(wsMode.id);
                      playSound('click');
                    }}
                    title={wsMode.description}
                    aria-pressed={active}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white font-semibold'
                        : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                    }`}
                  >
                    {wsMode.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Focus Mode Quick Toggle */}
            <button
              type="button"
              onClick={toggleFocusMode}
              aria-pressed={focusMode}
              aria-label={focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}
              title={focusMode ? 'Exit Focus Mode' : 'Focus Mode: dim navigation chrome & soften background motion'}
              className={`2xl:hidden inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 border ${
                focusMode
                  ? 'bg-sky-500/15 text-[var(--tn-cyan)] border-[var(--tn-cyan)]/50'
                  : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] border-transparent'
              }`}
            >
              {focusMode ? (
                <EyeOff className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
              )}
              <span className="hidden md:inline">{focusMode ? 'Exit Focus' : 'Focus'}</span>
            </button>

            {/* Investigation Workspace Tray Indicator */}
            {trayItems.length > 0 && (
              <div ref={trayRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setTrayOpen((prev) => !prev);
                    setAtmosphereOpen(false);
                    setAtlasOpen(false);
                    setWorkspaceOpen(false);
                  }}
                  aria-expanded={trayOpen}
                  aria-label={`Investigation Tray (${trayItems.length} pinned)`}
                  title="Open Investigation Workspace Tray"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium tn-panel-elevated border border-cyan-500/40 text-[var(--tn-cyan)] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Pin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden md:inline">Tray</span>
                  <span className="font-mono text-[11px] tabular-nums">{trayItems.length}</span>
                </button>

                {trayOpen && (
                  <div className="absolute right-0 mt-2 w-80 tn-popover rounded-xl p-3.5 z-40 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--tn-border)]">
                      <span className="text-xs font-semibold text-[var(--tn-text-primary)]">
                        Investigation Tray ({trayItems.length})
                      </span>
                      <button
                        type="button"
                        onClick={clearTray}
                        className="text-[11px] text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="max-h-60 overflow-y-auto space-y-1.5">
                      {trayItems.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg tn-panel-elevated"
                        >
                          <Link
                            to={entry.to}
                            onClick={() => setTrayOpen(false)}
                            className="min-w-0 flex-1"
                          >
                            <p className="text-xs font-medium text-[var(--tn-text-primary)] truncate">
                              {entry.label}
                            </p>
                            <p className="text-[10px] font-mono text-[var(--tn-text-muted)] truncate">
                              {entry.kind.toUpperCase()}
                              {entry.sublabel ? ` · ${entry.sublabel}` : ''}
                            </p>
                          </Link>
                          <button
                            type="button"
                            onClick={() => unpinItem(entry.id)}
                            aria-label={`Remove ${entry.label} from tray`}
                            className="p-1 text-[var(--tn-text-muted)] hover:text-red-500 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <Link
                      to="/intelligence?tab=reports"
                      onClick={() => setTrayOpen(false)}
                      className="block text-center w-full py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
                    >
                      Generate Dossier in Report Studio
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Unified Appearance, Atmosphere, Motion & Density Popover */}
            <div ref={atmosphereRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setAtmosphereOpen((prev) => !prev);
                  setAtlasOpen(false);
                  setWorkspaceOpen(false);
                  setTrayOpen(false);
                }}
                aria-expanded={atmosphereOpen}
                aria-label="Appearance, background atmosphere, motion and density settings"
                title="Appearance & Atmosphere"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] tn-panel-elevated rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Palette className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">
                  {THEME_OPTIONS.find((t) => t.id === theme)?.label || 'Infinity Dark'}
                </span>
              </button>

              {atmosphereOpen && (
                <div className="absolute right-0 mt-2 w-80 tn-popover rounded-xl p-4 z-40 space-y-3.5 max-h-[82vh] overflow-y-auto">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--tn-border)]">
                    <span className="text-xs font-semibold text-[var(--tn-text-primary)]">
                      Appearance &amp; Atmosphere
                    </span>
                    <button
                      type="button"
                      onClick={(event) =>
                        toggleTheme({ clientX: event.clientX, clientY: event.clientY })
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium tn-panel-elevated rounded-md hover:border-[var(--tn-border-strong)]"
                    >
                      {isDark ? (
                        <>
                          <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                          Light
                        </>
                      ) : (
                        <>
                          <Moon className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                          Dark
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)]">
                      Interface Themes
                    </p>
                    <div className="space-y-1">
                      {THEME_OPTIONS.map((opt) => {
                        const active = theme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={(ev) => setTheme(opt.id, { clientX: ev.clientX, clientY: ev.clientY })}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors ${
                              active
                                ? 'bg-sky-500/15 text-[var(--tn-text-primary)] font-semibold'
                                : 'text-[var(--tn-text-secondary)] hover:bg-[var(--tn-surface-elevated)]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                                style={{ backgroundColor: opt.swatches[2] }}
                              />
                              <span className="truncate">{opt.label}</span>
                            </span>
                            {active && <Check className="w-3.5 h-3.5 text-[var(--tn-cyan)] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--tn-border)] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[var(--tn-text-muted)]">
                      <span>ENVIRONMENT PRESETS (8)</span>
                      <Link
                        to="/settings"
                        onClick={() => setAtmosphereOpen(false)}
                        className="text-[var(--tn-cyan)] hover:underline"
                      >
                        Studio →
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {APEX_BACKGROUND_MODES.map((mode) => {
                        const active = environment === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => {
                              setEnvironment(mode.id);
                              if (mode.id === 'minimal' && isDark) {
                                setTheme('arctic_light');
                              }
                            }}
                            title={mode.tagline}
                            className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-left transition-colors ${
                              active
                                ? 'bg-sky-500/15 text-[var(--tn-text-primary)] font-semibold border border-[var(--tn-cyan)]/40'
                                : 'text-[var(--tn-text-secondary)] hover:bg-[var(--tn-surface-elevated)] border border-transparent'
                            }`}
                          >
                            <span className="truncate">{mode.label}</span>
                            {active && <Check className="w-3 h-3 text-[var(--tn-cyan)] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--tn-border)] space-y-1.5">
                    <p className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)]">
                      Surface Material
                    </p>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          ['obsidian_glass', 'Obsidian Glass'],
                          ['dark_titanium', 'Dark Titanium'],
                          ['frosted_graphite', 'Frosted Graphite'],
                          ['soft_translucent', 'Soft Translucent'],
                        ] as Array<[SurfaceStylePreference, string]>
                      ).map(([styleId, label]) => (
                        <button
                          key={styleId}
                          type="button"
                          onClick={() => setEnvConfig({ surfaceStyle: styleId })}
                          className={`px-2 py-1 text-[11px] rounded-md text-left transition-colors ${
                            envConfig.surfaceStyle === styleId
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--tn-border)] space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[var(--tn-text-muted)]">
                      <span>RENDER QUALITY</span>
                      <span>{qualityBudget.resolvedQuality}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ['low_power', 'Performance'],
                          ['balanced', 'Balanced'],
                          ['full', 'Cinematic'],
                        ] as Array<[VisualQualityPreference, string]>
                      ).map(([modeId, modeLabel]) => (
                        <button
                          key={modeId}
                          type="button"
                          onClick={() => setQualityMode(modeId)}
                          className={`py-1 px-1.5 text-[11px] font-mono rounded-md transition-colors ${
                            qualityMode === modeId
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                          }`}
                        >
                          {modeLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--tn-border)] grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <p className="text-[10px] font-mono uppercase text-[var(--tn-text-muted)]">Motion</p>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['system', 'Sys'],
                            ['reduced', 'Min'],
                            ['full', 'Full'],
                          ] as Array<[MotionModePreference, string]>
                        ).map(([mId, mLabel]) => (
                          <button
                            key={mId}
                            type="button"
                            onClick={() => setMotionMode(mId)}
                            className={`py-1 text-[10px] font-mono rounded ${
                              motionMode === mId
                                ? 'bg-blue-600 text-white font-semibold'
                                : 'tn-panel-elevated text-[var(--tn-text-secondary)]'
                            }`}
                          >
                            {mLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <p className="text-[10px] font-mono uppercase text-[var(--tn-text-muted)]">Density</p>
                      <div className="grid grid-cols-2 gap-1">
                        {(
                          [
                            ['comfortable', 'Comf'],
                            ['compact', 'Comp'],
                          ] as Array<[UiDensityPreference, string]>
                        ).map(([dId, dLabel]) => (
                          <button
                            key={dId}
                            type="button"
                            onClick={() => setDensity(dId)}
                            className={`py-1 text-[10px] font-mono rounded ${
                              density === dId
                                ? 'bg-blue-600 text-white font-semibold'
                                : 'tn-panel-elevated text-[var(--tn-text-secondary)]'
                            }`}
                          >
                            {dLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--tn-border)] space-y-1.5">
                    <p className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)]">
                      Workspace Mode
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {WORKSPACE_MODE_SPECS.map((wsMode) => {
                        const active = workspaceMode === wsMode.id;
                        return (
                          <button
                            key={wsMode.id}
                            type="button"
                            onClick={() => {
                              setWorkspaceMode(wsMode.id);
                              playSound('click');
                            }}
                            title={wsMode.description}
                            className={`px-2 py-1.5 text-[11px] font-medium rounded-md text-left transition-colors border ${
                              active
                                ? 'bg-blue-600 text-white border-blue-500 font-semibold'
                                : 'tn-panel-elevated text-[var(--tn-text-secondary)] border-[var(--tn-border)] hover:text-[var(--tn-text-primary)]'
                            }`}
                          >
                            {wsMode.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--tn-border)] flex items-center justify-between">
                    <span className="text-xs text-[var(--tn-text-secondary)]">Audio Soundscape</span>
                    <button
                      type="button"
                      onClick={toggleSound}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs tn-panel-elevated rounded-md"
                    >
                      {soundEnabled ? (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                          On
                        </>
                      ) : (
                        <>
                          <VolumeX className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                          Muted
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/notifications"
              aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
              className="relative p-2 text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] tn-panel-elevated rounded-lg transition-colors shrink-0"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </Link>

            {primaryAction ?? (
              user && (
                <Link
                  to="/vault/new"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Register Product</span>
                  <span className="sm:hidden">Add</span>
                </Link>
              )
            )}
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className={`flex-1 w-full mx-auto focus:outline-none ${
            focusMode ? 'max-w-[1520px]' : 'max-w-[1440px]'
          } ${
            density === 'compact' ? 'px-4 sm:px-6 py-4 sm:py-5' : 'px-4 sm:px-8 py-6 sm:py-8'
          }`}
        >
          <motion.div
            key={location.pathname}
            variants={PAGE_ENTER_VARIANTS}
            initial="hidden"
            animate="visible"
          >
            {children}
          </motion.div>
        </main>

        <footer
          className="border-t border-[var(--tn-border)] px-4 sm:px-8 py-4 text-xs text-[var(--tn-text-muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--tn-surface-glass)' }}
        >
          <span>
            TRACENEST is an independent safety record platform, not a government certification authority.
          </span>
          <div className="flex items-center gap-4">
            <Link to="/radar" className="hover:text-[var(--tn-text-primary)]">
              Official Sources
            </Link>
            <Link to="/" className="hover:text-[var(--tn-text-primary)]">
              Data Transparency
            </Link>
          </div>
        </footer>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
