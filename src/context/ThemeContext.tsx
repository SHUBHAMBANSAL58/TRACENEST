import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  DEFAULT_ENVIRONMENT_CONFIG,
  resolveVisualQuality,
  sanitizeEnvironmentConfig,
  type EnvironmentPreset,
  type EnvironmentTuningConfig,
  type VisualQualityBudget,
  type VisualQualityPreference,
} from '../lib/omegaVisuals';
import {
  normalizeEnvironmentPreset,
  normalizeWorkspaceMode,
  type MotionModePreference,
  type UiDensityPreference,
  type WorkspaceMode,
} from '../lib/apexReality';
import {
  isSoundscapeEnabled,
  playSoundCue,
  setSoundscapeEnabledPreference,
  type SoundCueType,
} from '../lib/soundscape';

export type TracenestTheme =
  | 'infinity_dark'
  | 'deep_space'
  | 'midnight_glass'
  | 'arctic_light'
  | 'professional_neutral';

export interface ThemeSpec {
  id: TracenestTheme;
  label: string;
  tagline: string;
  isDark: boolean;
  swatches: [string, string, string];
}

export const THEME_OPTIONS: ThemeSpec[] = [
  {
    id: 'infinity_dark',
    label: 'Infinity Dark',
    tagline: 'Obsidian spatial backdrop with luminous cyan and cobalt accents',
    isDark: true,
    swatches: ['#030610', '#0C1B31', '#35DFFF'],
  },
  {
    id: 'deep_space',
    label: 'Deep Space',
    tagline: 'Cosmos indigo glass with orbital violet and starlight cyan',
    isDark: true,
    swatches: ['#050816', '#101833', '#818CF8'],
  },
  {
    id: 'midnight_glass',
    label: 'Midnight Glass',
    tagline: 'Carbon stealth slate with precision teal and steel blue optics',
    isDark: true,
    swatches: ['#080C12', '#121A26', '#2DD4BF'],
  },
  {
    id: 'arctic_light',
    label: 'Arctic Light',
    tagline: 'Crisp porcelain lab surfaces engineered for high-clarity daylight',
    isDark: false,
    swatches: ['#F3F6FB', '#FFFFFF', '#0284C7'],
  },
  {
    id: 'professional_neutral',
    label: 'Professional Neutral',
    tagline: 'Architectural warm stone-slate with executive obsidian ink',
    isDark: false,
    swatches: ['#F4F4F6', '#FFFFFF', '#1D4ED8'],
  },
];

export interface WorkspaceProfile {
  id: string;
  name: string;
  tierLabel: string;
  scopeNote: string;
}

export const DEFAULT_WORKSPACES: WorkspaceProfile[] = [
  {
    id: 'ws_personal',
    name: 'Personal Vault',
    tierLabel: 'Consumer Passport',
    scopeNote: 'Private household & personal assets',
  },
  {
    id: 'ws_rnd_team',
    name: 'Industrial R&D Team',
    tierLabel: 'Engineering Collaboration',
    scopeNote: 'Shared BOM, ECO & Digital Twin reviews',
  },
  {
    id: 'ws_enterprise_compliance',
    name: 'Enterprise Compliance Org',
    tierLabel: 'Audit & Safety Governance',
    scopeNote: 'Global recall radar & regulatory dossiers',
  },
];

export function isDarkTheme(theme: TracenestTheme): boolean {
  return theme === 'infinity_dark' || theme === 'deep_space' || theme === 'midnight_glass';
}

export interface ThemeTransitionOrigin {
  clientX?: number;
  clientY?: number;
}

interface ThemeContextValue {
  theme: TracenestTheme;
  isDark: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  motionMode: MotionModePreference;
  density: UiDensityPreference;
  environment: EnvironmentPreset;
  envConfig: EnvironmentTuningConfig;
  qualityMode: VisualQualityPreference;
  qualityBudget: VisualQualityBudget;
  workspaceMode: WorkspaceMode;
  focusMode: boolean;
  soundEnabled: boolean;
  workspaces: WorkspaceProfile[];
  activeWorkspace: WorkspaceProfile;
  setTheme: (next: TracenestTheme, origin?: ThemeTransitionOrigin) => void;
  toggleTheme: (origin?: ThemeTransitionOrigin) => void;
  setEnvironment: (next: EnvironmentPreset) => void;
  setEnvConfig: (patch: Partial<EnvironmentTuningConfig>) => void;
  resetEnvConfig: () => void;
  setQualityMode: (next: VisualQualityPreference) => void;
  setMotionMode: (next: MotionModePreference) => void;
  setDensity: (next: UiDensityPreference) => void;
  setWorkspaceMode: (next: WorkspaceMode) => void;
  toggleFocusMode: () => void;
  toggleSound: () => void;
  playSound: (cue: SoundCueType) => void;
  setActiveWorkspaceId: (workspaceId: string) => void;
  createWorkspace: (name: string, tierLabel?: string) => WorkspaceProfile;
}

const STORAGE_KEY = 'tracenest_theme';
const ENV_STORAGE_KEY = 'tracenest_environment_preset';
const ENV_CONFIG_STORAGE_KEY = 'tracenest_environment_config';
const QUALITY_STORAGE_KEY = 'tracenest_visual_quality';
const MOTION_STORAGE_KEY = 'tracenest_motion_mode';
const DENSITY_STORAGE_KEY = 'tracenest_ui_density';
const WORKSPACE_MODE_KEY = 'tracenest_workspace_mode';
const WORKSPACE_ACTIVE_KEY = 'tracenest_active_workspace';
const WORKSPACE_CUSTOM_KEY = 'tracenest_custom_workspaces';

const VALID_THEMES = new Set<TracenestTheme>([
  'infinity_dark',
  'deep_space',
  'midnight_glass',
  'arctic_light',
  'professional_neutral',
]);
const VALID_QUALITIES: VisualQualityPreference[] = ['auto', 'full', 'balanced', 'low_power'];
const VALID_MOTIONS: MotionModePreference[] = ['system', 'reduced', 'full'];

const ThemeContext = createContext<ThemeContextValue | null>(null);

function normalizeSavedTheme(saved: string | null): TracenestTheme {
  if (saved === 'dark') return 'infinity_dark';
  if (saved === 'light') return 'arctic_light';
  if (saved && VALID_THEMES.has(saved as TracenestTheme)) {
    return saved as TracenestTheme;
  }
  return 'infinity_dark';
}

function readInitialTheme(): TracenestTheme {
  if (typeof window === 'undefined') return 'infinity_dark';
  try {
    return normalizeSavedTheme(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'infinity_dark';
  }
}

function readInitialEnvironment(): EnvironmentPreset {
  if (typeof window === 'undefined') return 'nebula_ascendant';
  try {
    const saved = window.localStorage.getItem(ENV_STORAGE_KEY);
    if (saved) return normalizeEnvironmentPreset(saved);
  } catch {
    // Ignore storage read errors
  }
  return 'nebula_ascendant';
}

function readInitialEnvConfig(): EnvironmentTuningConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_ENVIRONMENT_CONFIG };
  try {
    const raw = window.localStorage.getItem(ENV_CONFIG_STORAGE_KEY);
    if (raw) return sanitizeEnvironmentConfig(JSON.parse(raw));
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_ENVIRONMENT_CONFIG };
}

function readInitialQuality(): VisualQualityPreference {
  if (typeof window === 'undefined') return 'balanced';
  try {
    const saved = window.localStorage.getItem(QUALITY_STORAGE_KEY) as VisualQualityPreference | null;
    if (saved && VALID_QUALITIES.includes(saved)) return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'balanced';
}

function readInitialMotionMode(): MotionModePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = window.localStorage.getItem(MOTION_STORAGE_KEY) as MotionModePreference | null;
    if (saved && VALID_MOTIONS.includes(saved)) return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'system';
}

function readInitialDensity(): UiDensityPreference {
  if (typeof window === 'undefined') return 'comfortable';
  try {
    const saved = window.localStorage.getItem(DENSITY_STORAGE_KEY);
    if (saved === 'compact' || saved === 'comfortable') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'comfortable';
}

function readInitialWorkspaceMode(): WorkspaceMode {
  if (typeof window === 'undefined') return 'command';
  try {
    return normalizeWorkspaceMode(window.localStorage.getItem(WORKSPACE_MODE_KEY));
  } catch {
    return 'command';
  }
}

function readCustomWorkspaces(): WorkspaceProfile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WORKSPACE_CUSTOM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (w): w is WorkspaceProfile =>
          Boolean(w && typeof w.id === 'string' && typeof w.name === 'string'),
      );
    }
  } catch {
    // Ignore malformed JSON
  }
  return [];
}

function readInitialWorkspaceId(): string {
  if (typeof window === 'undefined') return DEFAULT_WORKSPACES[0].id;
  try {
    return window.localStorage.getItem(WORKSPACE_ACTIVE_KEY) || DEFAULT_WORKSPACES[0].id;
  } catch {
    return DEFAULT_WORKSPACES[0].id;
  }
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

function detectSoftwareGlOnce(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl || !('getExtension' in gl)) return false;
    const webgl = gl as WebGLRenderingContext;
    const dbg = webgl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(webgl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    webgl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<TracenestTheme>(readInitialTheme);
  const [isSoftwareGl] = useState<boolean>(detectSoftwareGlOnce);
  const [environment, setEnvironmentState] = useState<EnvironmentPreset>(readInitialEnvironment);
  const [envConfig, setEnvConfigState] = useState<EnvironmentTuningConfig>(readInitialEnvConfig);
  const [qualityMode, setQualityModeState] = useState<VisualQualityPreference>(readInitialQuality);
  const [motionMode, setMotionModeState] = useState<MotionModePreference>(readInitialMotionMode);
  const [density, setDensityState] = useState<UiDensityPreference>(readInitialDensity);
  const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>(readInitialWorkspaceMode);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(isSoundscapeEnabled);
  const [customWorkspaces, setCustomWorkspaces] = useState<WorkspaceProfile[]>(readCustomWorkspaces);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string>(readInitialWorkspaceId);

  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );

  const reducedMotion =
    motionMode === 'reduced' || (motionMode === 'system' && osReducedMotion);

  const dark = isDarkTheme(theme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.dataset.theme = theme;
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme, dark]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.env = environment;
    try {
      window.localStorage.setItem(ENV_STORAGE_KEY, environment);
    } catch {
      // Ignore storage write errors
    }
  }, [environment]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.surfaceStyle = envConfig.surfaceStyle;
    root.style.setProperty('--tn-light-intensity', (envConfig.lightIntensityPct / 100).toFixed(2));
    root.style.setProperty('--tn-motion-speed', (envConfig.animationSpeedPct / 100).toFixed(2));
    root.style.setProperty('--tn-bg-depth', (envConfig.backgroundDepthPct / 100).toFixed(2));
    try {
      window.localStorage.setItem(ENV_CONFIG_STORAGE_KEY, JSON.stringify(envConfig));
    } catch {
      // Ignore storage write errors
    }
  }, [envConfig]);

  useEffect(() => {
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, qualityMode);
    } catch {
      // Ignore storage write errors
    }
  }, [qualityMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, motionMode);
    } catch {
      // Ignore storage write errors
    }
  }, [motionMode]);

  useEffect(() => {
    document.documentElement.dataset.density = density;
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
    } catch {
      // Ignore storage write errors
    }
  }, [density]);

  useEffect(() => {
    document.documentElement.dataset.workspaceMode = workspaceMode;
    try {
      window.localStorage.setItem(WORKSPACE_MODE_KEY, workspaceMode);
    } catch {
      // Ignore storage write errors
    }
  }, [workspaceMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WORKSPACE_ACTIVE_KEY, activeWorkspaceId);
    } catch {
      // Ignore storage write errors
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setOsReducedMotion(e.matches);
    setOsReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);

    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const hardwareConcurrency =
    typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;

  const qualityBudget = useMemo(
    () =>
      resolveVisualQuality({
        preference: qualityMode,
        hardwareConcurrency,
        viewportWidth,
        reducedMotion: reducedMotion || environment === 'focus_silence',
        isSoftwareGl,
        particleDensityPct: environment === 'focus_silence' ? 0 : envConfig.particleDensityPct,
        showGrid: environment === 'focus_silence' ? false : envConfig.showGrid,
      }),
    [
      qualityMode,
      hardwareConcurrency,
      viewportWidth,
      reducedMotion,
      environment,
      isSoftwareGl,
      envConfig.particleDensityPct,
      envConfig.showGrid,
    ],
  );

  useEffect(() => {
    document.documentElement.dataset.quality = qualityBudget.resolvedQuality;
  }, [qualityBudget.resolvedQuality]);

  const applyThemeWithTransition = useCallback(
    (next: TracenestTheme, origin?: ThemeTransitionOrigin) => {
      if (next === theme) return;
      const nextDark = isDarkTheme(next);
      const doc = typeof document !== 'undefined' ? (document as ViewTransitionDocument) : null;
      playSoundCue('theme');

      if (!doc || typeof doc.startViewTransition !== 'function' || reducedMotion) {
        setThemeState(next);
        return;
      }

      const x =
        typeof origin?.clientX === 'number' && origin.clientX > 0
          ? origin.clientX
          : window.innerWidth - 72;
      const y =
        typeof origin?.clientY === 'number' && origin.clientY > 0
          ? origin.clientY
          : 32;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          document.documentElement.classList.toggle('dark', nextDark);
          document.documentElement.dataset.theme = next;
          setThemeState(next);
        });
      });

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 460,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          );
        })
        .catch(() => {
          // Ignore animation interruption on rapid clicks
        });
    },
    [theme, reducedMotion],
  );

  const toggleTheme = useCallback(
    (origin?: ThemeTransitionOrigin) => {
      const next: TracenestTheme = dark ? 'arctic_light' : 'infinity_dark';
      applyThemeWithTransition(next, origin);
    },
    [dark, applyThemeWithTransition],
  );

  const toggleSound = useCallback(() => {
    const next = !soundEnabled;
    setSoundscapeEnabledPreference(next);
    setSoundEnabled(next);
    if (next) {
      playSoundCue('success', true);
    }
  }, [soundEnabled]);

  const playSound = useCallback(
    (cue: SoundCueType) => {
      if (soundEnabled && !reducedMotion) {
        playSoundCue(cue);
      }
    },
    [soundEnabled, reducedMotion],
  );

  const workspaces = useMemo(
    () => [...DEFAULT_WORKSPACES, ...customWorkspaces],
    [customWorkspaces],
  );

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) || DEFAULT_WORKSPACES[0],
    [workspaces, activeWorkspaceId],
  );

  const createWorkspace = useCallback((name: string, tierLabel = 'Team Workspace'): WorkspaceProfile => {
    const clean = name.trim().slice(0, 48) || 'Custom Team Workspace';
    const created: WorkspaceProfile = {
      id: `ws_${Date.now().toString(36)}`,
      name: clean,
      tierLabel,
      scopeNote: 'Scoped team ledger & passport annotations',
    };
    setCustomWorkspaces((prev) => {
      const updated = [...prev, created];
      try {
        window.localStorage.setItem(WORKSPACE_CUSTOM_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
    setActiveWorkspaceIdState(created.id);
    return created;
  }, []);

  const toggleFocusMode = useCallback(() => {
    setWorkspaceModeState((prev) => {
      const next: WorkspaceMode = prev === 'focus' ? 'command' : 'focus';
      playSoundCue('click');
      return next;
    });
  }, []);

  const setEnvConfig = useCallback((patch: Partial<EnvironmentTuningConfig>) => {
    setEnvConfigState((prev) => sanitizeEnvironmentConfig({ ...prev, ...patch }));
  }, []);

  const resetEnvConfig = useCallback(() => {
    setEnvConfigState({ ...DEFAULT_ENVIRONMENT_CONFIG });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: dark,
      isSoftwareGl,
      reducedMotion,
      motionMode,
      density,
      environment,
      envConfig,
      qualityMode,
      qualityBudget,
      workspaceMode,
      focusMode: workspaceMode === 'focus',
      soundEnabled,
      workspaces,
      activeWorkspace,
      setTheme: applyThemeWithTransition,
      toggleTheme,
      setEnvironment: (next) => setEnvironmentState(normalizeEnvironmentPreset(next)),
      setEnvConfig,
      resetEnvConfig,
      setQualityMode: (next) => setQualityModeState(next),
      setMotionMode: (next) => setMotionModeState(next),
      setDensity: (next) => setDensityState(next),
      setWorkspaceMode: (next) => setWorkspaceModeState(normalizeWorkspaceMode(next)),
      toggleFocusMode,
      toggleSound,
      playSound,
      setActiveWorkspaceId: (id) => setActiveWorkspaceIdState(id),
      createWorkspace,
    }),
    [
      theme,
      dark,
      isSoftwareGl,
      reducedMotion,
      motionMode,
      density,
      environment,
      envConfig,
      qualityMode,
      qualityBudget,
      workspaceMode,
      soundEnabled,
      workspaces,
      activeWorkspace,
      applyThemeWithTransition,
      toggleTheme,
      setEnvConfig,
      resetEnvConfig,
      toggleFocusMode,
      toggleSound,
      playSound,
      createWorkspace,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
