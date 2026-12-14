import type { MatchStatus, Product } from '../types/tracenest';
import type { KnowledgeGraphEdge, KnowledgeGraphNode } from './lifecycle';

export type EnvironmentPreset =
  | 'nebula_ascendant'
  | 'aurora'
  | 'cosmos'
  | 'quantum'
  | 'engineering'
  | 'obsidian'
  | 'minimal'
  | 'focus_silence';

export type SurfaceStylePreference =
  | 'obsidian_glass'
  | 'dark_titanium'
  | 'frosted_graphite'
  | 'soft_translucent'
  | 'minimal_elevated';

export interface EnvironmentTuningConfig {
  particleDensityPct: number;
  lightIntensityPct: number;
  animationSpeedPct: number;
  backgroundDepthPct: number;
  showGrid: boolean;
  surfaceStyle: SurfaceStylePreference;
}

export const DEFAULT_ENVIRONMENT_CONFIG: EnvironmentTuningConfig = {
  particleDensityPct: 68,
  lightIntensityPct: 70,
  animationSpeedPct: 65,
  backgroundDepthPct: 72,
  showGrid: true,
  surfaceStyle: 'obsidian_glass',
};

const VALID_SURFACE_STYLES = new Set<SurfaceStylePreference>([
  'obsidian_glass',
  'dark_titanium',
  'frosted_graphite',
  'soft_translucent',
  'minimal_elevated',
]);

function clampPct(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function sanitizeEnvironmentConfig(raw: unknown): EnvironmentTuningConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ENVIRONMENT_CONFIG };
  const rec = raw as Record<string, unknown>;
  const surface =
    typeof rec.surfaceStyle === 'string' && VALID_SURFACE_STYLES.has(rec.surfaceStyle as SurfaceStylePreference)
      ? (rec.surfaceStyle as SurfaceStylePreference)
      : DEFAULT_ENVIRONMENT_CONFIG.surfaceStyle;
  return {
    particleDensityPct: clampPct(rec.particleDensityPct, DEFAULT_ENVIRONMENT_CONFIG.particleDensityPct),
    lightIntensityPct: clampPct(rec.lightIntensityPct, DEFAULT_ENVIRONMENT_CONFIG.lightIntensityPct),
    animationSpeedPct: clampPct(rec.animationSpeedPct, DEFAULT_ENVIRONMENT_CONFIG.animationSpeedPct),
    backgroundDepthPct: clampPct(rec.backgroundDepthPct, DEFAULT_ENVIRONMENT_CONFIG.backgroundDepthPct),
    showGrid: typeof rec.showGrid === 'boolean' ? rec.showGrid : DEFAULT_ENVIRONMENT_CONFIG.showGrid,
    surfaceStyle: surface,
  };
}

export type VisualQualityPreference = 'auto' | 'full' | 'balanced' | 'low_power';
export type ResolvedVisualQuality = 'full' | 'balanced' | 'low_power';
export type GalaxyLayoutMode = 'orbital' | 'radial' | 'hierarchical' | 'cluster' | 'force' | 'layered';
export type VaultSortKey = 'newest' | 'name_asc' | 'warranty_asc' | 'severity';

export interface SpatialEnvironmentSpec {
  code: string;
  workspaceTag: string;
  id: string;
  name: string;
  subtitle: string;
  to: string;
  matchPrefixes: string[];
}

export interface EnvironmentPresetSpec {
  id: EnvironmentPreset;
  label: string;
  tagline: string;
  darkAccents: {
    primary: string;
    secondary: string;
    tertiary: string;
    primaryHex: number;
    secondaryHex: number;
    gridRgb: string;
  };
  lightAccents: {
    primary: string;
    secondary: string;
    tertiary: string;
    gridRgb: string;
  };
}

export const ENVIRONMENT_PRESETS: Record<EnvironmentPreset, EnvironmentPresetSpec> = {
  nebula_ascendant: {
    id: 'nebula_ascendant',
    label: 'Nebula Ascendant',
    tagline: 'Signature FBM volumetric nebula clouds, cobalt horizon & orbital starlight',
    darkAccents: {
      primary: '#38BDF8',
      secondary: '#3B82F6',
      tertiary: '#A78BFA',
      primaryHex: 0x38bdf8,
      secondaryHex: 0x3b82f6,
      gridRgb: '56, 189, 248',
    },
    lightAccents: {
      primary: '#0284C7',
      secondary: '#1D4ED8',
      tertiary: '#6D28D9',
      gridRgb: '30, 64, 175',
    },
  },
  aurora: {
    id: 'aurora',
    label: 'Aurora Dimension',
    tagline: 'Flowing emerald-cyan atmospheric ribbons with soft violet depth',
    darkAccents: {
      primary: '#39D6A3',
      secondary: '#35DFFF',
      tertiary: '#9575FF',
      primaryHex: 0x39d6a3,
      secondaryHex: 0x35dfff,
      gridRgb: '57, 214, 163',
    },
    lightAccents: {
      primary: '#047857',
      secondary: '#0891B2',
      tertiary: '#4F46E5',
      gridRgb: '4, 120, 87',
    },
  },
  cosmos: {
    id: 'cosmos',
    label: 'Infinite Cosmos',
    tagline: 'Deep astral expanse with layered constellations & subtle gravitational halos',
    darkAccents: {
      primary: '#67E8F9',
      secondary: '#6366F1',
      tertiary: '#C084FC',
      primaryHex: 0x67e8f9,
      secondaryHex: 0x6366f1,
      gridRgb: '129, 140, 248',
    },
    lightAccents: {
      primary: '#4338CA',
      secondary: '#1D4ED8',
      tertiary: '#7E22CE',
      gridRgb: '67, 56, 202',
    },
  },
  quantum: {
    id: 'quantum',
    label: 'Quantum Grid',
    tagline: 'Photonic perspective calibration lattice with precision optical reticle',
    darkAccents: {
      primary: '#22D3EE',
      secondary: '#38BDF8',
      tertiary: '#E879DC',
      primaryHex: 0x22d3ee,
      secondaryHex: 0x38bdf8,
      gridRgb: '34, 211, 238',
    },
    lightAccents: {
      primary: '#0369A1',
      secondary: '#0EA5E9',
      tertiary: '#9333EA',
      gridRgb: '3, 105, 161',
    },
  },
  engineering: {
    id: 'engineering',
    label: 'Cyber Atmosphere',
    tagline: 'Precision perspective CAD horizon with cobalt calibration lines',
    darkAccents: {
      primary: '#60A5FA',
      secondary: '#3B82F6',
      tertiary: '#39D6A3',
      primaryHex: 0x60a5fa,
      secondaryHex: 0x3b82f6,
      gridRgb: '96, 165, 250',
    },
    lightAccents: {
      primary: '#1E40AF',
      secondary: '#2563EB',
      tertiary: '#047857',
      gridRgb: '30, 58, 138',
    },
  },
  obsidian: {
    id: 'obsidian',
    label: 'Titanium Minimal',
    tagline: 'Low-glare matte titanium workspace with restrained ice-blue accents',
    darkAccents: {
      primary: '#9AEAFF',
      secondary: '#64748B',
      tertiary: '#94A3B8',
      primaryHex: 0x9aeaff,
      secondaryHex: 0x64748b,
      gridRgb: '148, 163, 184',
    },
    lightAccents: {
      primary: '#0F172A',
      secondary: '#334155',
      tertiary: '#0284C7',
      gridRgb: '51, 65, 85',
    },
  },
  minimal: {
    id: 'minimal',
    label: 'Professional Light',
    tagline: 'Ultra-clean architectural drafting canvas with minimal GPU draw',
    darkAccents: {
      primary: '#7DD3FC',
      secondary: '#3B82F6',
      tertiary: '#818CF8',
      primaryHex: 0x7dd3fc,
      secondaryHex: 0x3b82f6,
      gridRgb: '148, 163, 184',
    },
    lightAccents: {
      primary: '#0369A1',
      secondary: '#1D4ED8',
      tertiary: '#475569',
      gridRgb: '15, 23, 42',
    },
  },
  focus_silence: {
    id: 'focus_silence',
    label: 'Focus Silence',
    tagline: 'Zero motion distractions & serene slate contrast for deep regulatory audits',
    darkAccents: {
      primary: '#94A3B8',
      secondary: '#60A5FA',
      tertiary: '#818CF8',
      primaryHex: 0x94a3b8,
      secondaryHex: 0x60a5fa,
      gridRgb: '148, 163, 184',
    },
    lightAccents: {
      primary: '#334155',
      secondary: '#1E40AF',
      tertiary: '#475569',
      gridRgb: '51, 65, 85',
    },
  },
};

export interface VisualQualityBudget {
  resolvedQuality: ResolvedVisualQuality;
  particleCount: number;
  maxDpr: number;
  enableNebulaClouds: boolean;
  enableAuroraWaves: boolean;
  enableTopographicField: boolean;
  enablePerspectiveGrid: boolean;
  enableScanSweep: boolean;
  enablePointerSpotlight: boolean;
  targetFps: number;
}

export function resolveVisualQuality(params: {
  preference?: VisualQualityPreference;
  hardwareConcurrency?: number;
  viewportWidth?: number;
  reducedMotion?: boolean;
  isSoftwareGl?: boolean;
  particleDensityPct?: number;
  showGrid?: boolean;
}): VisualQualityBudget {
  const {
    preference = 'balanced',
    hardwareConcurrency = 8,
    viewportWidth = 1440,
    reducedMotion = false,
    isSoftwareGl = false,
    particleDensityPct = 68,
    showGrid = true,
  } = params;
  const densityScale = Math.max(0, Math.min(1, particleDensityPct / 68));

  let resolved: ResolvedVisualQuality;
  if (reducedMotion) {
    resolved = 'low_power';
  } else if (preference !== 'auto') {
    resolved = preference;
  } else if (isSoftwareGl || hardwareConcurrency <= 2 || viewportWidth < 640) {
    resolved = 'low_power';
  } else if (hardwareConcurrency <= 8 || viewportWidth < 1100) {
    resolved = 'balanced';
  } else {
    resolved = 'full';
  }

  if (resolved === 'low_power') {
    return {
      resolvedQuality: 'low_power',
      particleCount: Math.round((viewportWidth < 768 ? 10 : 16) * densityScale),
      maxDpr: 1,
      enableNebulaClouds: false,
      enableAuroraWaves: false,
      enableTopographicField: false,
      enablePerspectiveGrid: showGrid,
      enableScanSweep: false,
      enablePointerSpotlight: false,
      targetFps: reducedMotion ? 0 : 20,
    };
  }

  if (resolved === 'balanced') {
    return {
      resolvedQuality: 'balanced',
      particleCount: Math.round((viewportWidth < 768 ? 16 : 26) * densityScale),
      maxDpr: 1.5,
      enableNebulaClouds: true,
      enableAuroraWaves: true,
      enableTopographicField: true,
      enablePerspectiveGrid: showGrid,
      enableScanSweep: true,
      enablePointerSpotlight: true,
      targetFps: 30,
    };
  }

  return {
    resolvedQuality: 'full',
    particleCount: Math.round((viewportWidth < 768 ? 20 : 38) * densityScale),
    maxDpr: 1.75,
    enableNebulaClouds: true,
    enableAuroraWaves: true,
    enableTopographicField: true,
    enablePerspectiveGrid: showGrid,
    enableScanSweep: true,
    enablePointerSpotlight: true,
    targetFps: 45,
  };
}

export interface WarrantyWindowStats {
  totalProducts: number;
  totalWithExpiry: number;
  activeCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  missingCount: number;
  coveredSharePct: number;
}

export function computeWarrantyWindowStats(
  products: Product[],
  reminderLeadDays = 30,
  nowMs = Date.now(),
): WarrantyWindowStats {
  const totalProducts = products.length;
  if (totalProducts === 0) {
    return {
      totalProducts: 0,
      totalWithExpiry: 0,
      activeCount: 0,
      expiringSoonCount: 0,
      expiredCount: 0,
      missingCount: 0,
      coveredSharePct: 0,
    };
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const leadMs = Math.max(1, reminderLeadDays) * dayMs;
  let activeCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;
  let missingCount = 0;

  for (const p of products) {
    if (!p.warrantyExpiryDate?.trim()) {
      missingCount += 1;
      continue;
    }
    const exp = Date.parse(p.warrantyExpiryDate);
    if (Number.isNaN(exp)) {
      missingCount += 1;
      continue;
    }
    if (exp < nowMs) {
      expiredCount += 1;
    } else if (exp <= nowMs + leadMs) {
      expiringSoonCount += 1;
    } else {
      activeCount += 1;
    }
  }

  const totalWithExpiry = totalProducts - missingCount;
  const coveredSharePct = Math.round(((activeCount + expiringSoonCount) / totalProducts) * 100);

  return {
    totalProducts,
    totalWithExpiry,
    activeCount,
    expiringSoonCount,
    expiredCount,
    missingCount,
    coveredSharePct,
  };
}

export interface PortfolioCompletenessReport {
  totalProducts: number;
  withModelCount: number;
  withBatchOrLotCount: number;
  withSerialCount: number;
  withWarrantyCount: number;
  overallScorePct: number;
  categoryBreakdown: Array<{ category: string; count: number; sharePct: number }>;
}

export interface SafetyDistributionSummary {
  total: number;
  confirmedCount: number;
  potentialCount: number;
  clearCount: number;
}

export interface OrbitalPortfolioNode {
  productId: string;
  name: string;
  brand: string;
  modelNumber: string;
  matchStatus: MatchStatus;
  orbitRadius: number;
  angleRad: number;
  yOffset: number;
  colorHex: number;
  accentCss: string;
}

export type ReactorTelemetryState =
  | 'idle'
  | 'processing'
  | 'ai_analysis'
  | 'syncing'
  | 'warning'
  | 'success'
  | 'critical_alert';

export interface ReactorTelemetryMeta {
  state: ReactorTelemetryState;
  label: string;
  colorHex: number;
  secondaryHex: number;
  plasmaHex: number;
  accentCss: string;
  angularSpeed: number;
  pulseHz: number;
  summary: string;
}

const REACTOR_STATE_SPEC: Record<ReactorTelemetryState, Omit<ReactorTelemetryMeta, 'summary'>> = {
  idle: {
    state: 'idle',
    label: 'IDLE · STANDBY',
    colorHex: 0x35dfff,
    secondaryHex: 0x397eff,
    plasmaHex: 0x9575ff,
    accentCss: '#35DFFF',
    angularSpeed: 0.14,
    pulseHz: 1.2,
  },
  processing: {
    state: 'processing',
    label: 'PROCESSING · TELEMETRY',
    colorHex: 0x3b82f6,
    secondaryHex: 0x22d3ee,
    plasmaHex: 0x60a5fa,
    accentCss: '#3B82F6',
    angularSpeed: 0.28,
    pulseHz: 2.2,
  },
  ai_analysis: {
    state: 'ai_analysis',
    label: 'AI ANALYSIS · COUNCIL',
    colorHex: 0xa855f7,
    secondaryHex: 0x38bdf8,
    plasmaHex: 0xe879dc,
    accentCss: '#A855F7',
    angularSpeed: 0.25,
    pulseHz: 2.4,
  },
  syncing: {
    state: 'syncing',
    label: 'SYNCING · LIVE FEED',
    colorHex: 0x38bdf8,
    secondaryHex: 0x0ea5e9,
    plasmaHex: 0x67e8f9,
    accentCss: '#38BDF8',
    angularSpeed: 0.32,
    pulseHz: 2.8,
  },
  warning: {
    state: 'warning',
    label: 'WARNING · REVIEW',
    colorHex: 0xf59e0b,
    secondaryHex: 0xfbbf24,
    plasmaHex: 0xf97316,
    accentCss: '#F59E0B',
    angularSpeed: 0.22,
    pulseHz: 2.5,
  },
  success: {
    state: 'success',
    label: 'NOMINAL · MONITORED',
    colorHex: 0x10b981,
    secondaryHex: 0x35dfff,
    plasmaHex: 0x34d399,
    accentCss: '#10B981',
    angularSpeed: 0.17,
    pulseHz: 1.5,
  },
  critical_alert: {
    state: 'critical_alert',
    label: 'CRITICAL · RECALL MATCH',
    colorHex: 0xef4444,
    secondaryHex: 0xf97316,
    plasmaHex: 0xfca5a5,
    accentCss: '#EF4444',
    angularSpeed: 0.38,
    pulseHz: 3.4,
  },
};

export function resolveReactorTelemetryState(params: {
  products: Product[];
  isSyncing?: boolean;
  overdueMaintenanceCount?: number;
  preferredOverride?: ReactorTelemetryState;
}): ReactorTelemetryMeta {
  const {
    products,
    isSyncing = false,
    overdueMaintenanceCount = 0,
    preferredOverride,
  } = params;

  const confirmedCount = products.filter((p) => p.highestMatchStatus === 'confirmed_match').length;
  const potentialCount = products.filter((p) => p.highestMatchStatus === 'potential_match').length;

  let resolved: ReactorTelemetryState;
  let summary: string;

  if (preferredOverride && REACTOR_STATE_SPEC[preferredOverride]) {
    resolved = preferredOverride;
    summary = `Manual telemetry state lock: ${REACTOR_STATE_SPEC[preferredOverride].label}`;
  } else if (confirmedCount > 0) {
    resolved = 'critical_alert';
    summary = `${confirmedCount} confirmed recall match(es) detected in Vault telemetry.`;
  } else if (isSyncing) {
    resolved = 'syncing';
    summary = 'Synchronizing Vault records, notices, and digital thread states.';
  } else if (potentialCount > 0 || overdueMaintenanceCount > 0) {
    resolved = 'warning';
    summary = `${potentialCount} potential match(es) and ${overdueMaintenanceCount} overdue maintenance alert(s).`;
  } else if (products.length > 0) {
    resolved = 'success';
    summary = `${products.length} Vault item(s) active with zero confirmed recall hits.`;
  } else {
    resolved = 'idle';
    summary = 'Awaiting product registration to establish orbital telemetry.';
  }

  return {
    ...REACTOR_STATE_SPEC[resolved],
    summary,
  };
}

export interface GalaxyPositionedNode extends KnowledgeGraphNode {
  x: number;
  y: number;
  z: number;
  radius: number;
  colorHex: number;
  accentCss: string;
}

export interface GalaxySceneLayout {
  nodes: GalaxyPositionedNode[];
  edges: KnowledgeGraphEdge[];
}

export function computePortfolioCompleteness(products: Product[]): PortfolioCompletenessReport {
  const total = products.length;
  if (total === 0) {
    return {
      totalProducts: 0,
      withModelCount: 0,
      withBatchOrLotCount: 0,
      withSerialCount: 0,
      withWarrantyCount: 0,
      overallScorePct: 0,
      categoryBreakdown: [],
    };
  }

  let withModelCount = 0;
  let withBatchOrLotCount = 0;
  let withSerialCount = 0;
  let withWarrantyCount = 0;
  const catCounts = new Map<string, number>();

  for (const p of products) {
    if (p.modelNumber?.trim()) withModelCount += 1;
    if (p.batchNumber?.trim() || p.lotNumber?.trim()) withBatchOrLotCount += 1;
    if (p.serialNumber?.trim()) withSerialCount += 1;
    if (p.warrantyExpiryDate?.trim()) withWarrantyCount += 1;
    const cat = p.category || 'Other categories';
    catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
  }

  const maxSlots = total * 4;
  const filledSlots = withModelCount + withBatchOrLotCount + withSerialCount + withWarrantyCount;
  const overallScorePct = Math.round((filledSlots / maxSlots) * 100);

  const categoryBreakdown = Array.from(catCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => ({
      category,
      count,
      sharePct: Math.round((count / total) * 100),
    }));

  return {
    totalProducts: total,
    withModelCount,
    withBatchOrLotCount,
    withSerialCount,
    withWarrantyCount,
    overallScorePct,
    categoryBreakdown,
  };
}

export function computeSafetyDistribution(products: Product[]): SafetyDistributionSummary {
  let confirmedCount = 0;
  let potentialCount = 0;
  let clearCount = 0;

  for (const p of products) {
    if (p.highestMatchStatus === 'confirmed_match') confirmedCount += 1;
    else if (p.highestMatchStatus === 'potential_match') potentialCount += 1;
    else clearCount += 1;
  }

  return {
    total: products.length,
    confirmedCount,
    potentialCount,
    clearCount,
  };
}

export function buildOrbitalPortfolioNodes(products: Product[]): OrbitalPortfolioNode[] {
  const capped = products.slice(0, 12);
  const count = capped.length;
  if (count === 0) return [];

  return capped.map((product, idx) => {
    const ringTier = idx % 2;
    const orbitRadius = ringTier === 0 ? 1.85 : 2.38;
    const angleRad = (idx / count) * Math.PI * 2;
    const yOffset = Math.sin(idx * 1.45) * 0.42;

    const colorHex =
      product.highestMatchStatus === 'confirmed_match'
        ? 0xf87171
        : product.highestMatchStatus === 'potential_match'
          ? 0xfbbf24
          : 0x43d9ff;

    const accentCss =
      product.highestMatchStatus === 'confirmed_match'
        ? '#F87171'
        : product.highestMatchStatus === 'potential_match'
          ? '#FBBF24'
          : '#43D9FF';

    return {
      productId: product.id,
      name: product.name,
      brand: product.brand,
      modelNumber: product.modelNumber || 'N/A',
      matchStatus: product.highestMatchStatus,
      orbitRadius,
      angleRad,
      yOffset,
      colorHex,
      accentCss,
    };
  });
}

function getGalaxyNodeStyle(node: KnowledgeGraphNode): {
  colorHex: number;
  accentCss: string;
  sphereRadius: number;
} {
  if (node.type === 'product') {
    const colorHex =
      node.matchStatus === 'confirmed_match'
        ? 0xf87171
        : node.matchStatus === 'potential_match'
          ? 0xfbbf24
          : 0x43d9ff;
    const accentCss =
      node.matchStatus === 'confirmed_match'
        ? '#F87171'
        : node.matchStatus === 'potential_match'
          ? '#FBBF24'
          : '#43D9FF';
    return { colorHex, accentCss, sphereRadius: 0.3 };
  }
  if (node.type === 'brand') {
    return { colorHex: 0x3478ff, accentCss: '#3478FF', sphereRadius: 0.23 };
  }
  if (node.type === 'manufacturer') {
    return { colorHex: 0x9270ff, accentCss: '#9270FF', sphereRadius: 0.22 };
  }
  if (node.type === 'component') {
    const colorHex =
      node.matchStatus === 'confirmed_match'
        ? 0xf87171
        : node.matchStatus === 'potential_match'
          ? 0xfbbf24
          : 0x38bdf8;
    const accentCss =
      node.matchStatus === 'confirmed_match'
        ? '#F87171'
        : node.matchStatus === 'potential_match'
          ? '#FBBF24'
          : '#38BDF8';
    return { colorHex, accentCss, sphereRadius: 0.21 };
  }
  if (node.type === 'supplier') {
    return { colorHex: 0xe879f9, accentCss: '#E879F9', sphereRadius: 0.21 };
  }
  if (node.type === 'material') {
    return { colorHex: 0x2dd4bf, accentCss: '#2DD4BF', sphereRadius: 0.2 };
  }
  if (node.type === 'passport') {
    return { colorHex: 0x06b6d4, accentCss: '#06B6D4', sphereRadius: 0.22 };
  }
  if (node.type === 'evidence') {
    const colorHex =
      node.matchStatus === 'confirmed_match'
        ? 0xef4444
        : node.matchStatus === 'no_match'
          ? 0x10b981
          : 0xf59e0b;
    const accentCss =
      node.matchStatus === 'confirmed_match'
        ? '#EF4444'
        : node.matchStatus === 'no_match'
          ? '#10B981'
          : '#F59E0B';
    return { colorHex, accentCss, sphereRadius: 0.21 };
  }
  if (node.type === 'regulation') {
    return { colorHex: 0x818cf8, accentCss: '#818CF8', sphereRadius: 0.22 };
  }
  if (node.type === 'lifecycle') {
    return { colorHex: 0x60a5fa, accentCss: '#60A5FA', sphereRadius: 0.19 };
  }
  if (node.type === 'maintenance') {
    return { colorHex: 0xfb923c, accentCss: '#FB923C', sphereRadius: 0.2 };
  }
  if (node.type === 'notice') {
    return {
      colorHex: node.matchStatus === 'confirmed_match' ? 0xef4444 : 0xf59e0b,
      accentCss: node.matchStatus === 'confirmed_match' ? '#EF4444' : '#F59E0B',
      sphereRadius: 0.27,
    };
  }
  return { colorHex: 0x32d6a0, accentCss: '#32D6A0', sphereRadius: 0.25 };
}

export function buildKnowledgeGalaxyLayout(
  graph: { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] },
  typeFilter: KnowledgeGraphNode['type'] | 'all' = 'all',
  searchTerm = '',
  layoutMode: GalaxyLayoutMode = 'orbital',
): GalaxySceneLayout {
  const q = searchTerm.trim().toLowerCase();

  const matchingBase = graph.nodes.filter((n) => {
    if (typeFilter !== 'all' && n.type !== typeFilter) return false;
    if (!q) return true;
    return `${n.label} ${n.sublabel || ''} ${n.type}`.toLowerCase().includes(q);
  });

  const matchingIds = new Set(matchingBase.map((n) => n.id));
  const filteredEdges = graph.edges.filter(
    (e) => matchingIds.has(e.source) && matchingIds.has(e.target),
  );

  const shellGroups: Record<KnowledgeGraphNode['type'], KnowledgeGraphNode[]> = {
    product: [],
    brand: [],
    manufacturer: [],
    component: [],
    supplier: [],
    material: [],
    passport: [],
    evidence: [],
    regulation: [],
    lifecycle: [],
    maintenance: [],
    notice: [],
    authority: [],
  };

  for (const node of matchingBase) {
    shellGroups[node.type].push(node);
  }

  const placed: GalaxyPositionedNode[] = [];

  if (layoutMode === 'hierarchical') {
    const layers: Array<{ items: KnowledgeGraphNode[]; xCol: number; yElev: number }> = [
      { items: shellGroups.product, xCol: -4.8, yElev: -0.35 },
      { items: [...shellGroups.brand, ...shellGroups.component, ...shellGroups.passport], xCol: -2.4, yElev: 0.35 },
      {
        items: [
          ...shellGroups.manufacturer,
          ...shellGroups.supplier,
          ...shellGroups.material,
          ...shellGroups.lifecycle,
          ...shellGroups.maintenance,
        ],
        xCol: 0.1,
        yElev: 0.55,
      },
      { items: [...shellGroups.notice, ...shellGroups.evidence], xCol: 2.5, yElev: -0.15 },
      { items: [...shellGroups.authority, ...shellGroups.regulation], xCol: 4.7, yElev: 0.5 },
    ];

    for (const layer of layers) {
      const n = layer.items.length;
      layer.items.forEach((node, idx) => {
        const z = Number((((idx - (n - 1) / 2) * 1.25)).toFixed(3));
        const y = Number((layer.yElev + (idx % 2 === 0 ? 0.28 : -0.22)).toFixed(3));
        const style = getGalaxyNodeStyle(node);
        placed.push({
          ...node,
          x: layer.xCol,
          y,
          z,
          radius: style.sphereRadius,
          colorHex: style.colorHex,
          accentCss: style.accentCss,
        });
      });
    }

    return { nodes: placed, edges: filteredEdges };
  }

  if (layoutMode === 'radial') {
    const radialTiers: Array<{ items: KnowledgeGraphNode[]; radius: number; phase: number }> = [
      { items: shellGroups.product, radius: 1.45, phase: 0.1 },
      { items: [...shellGroups.component, ...shellGroups.passport], radius: 2.05, phase: 0.65 },
      { items: [...shellGroups.brand, ...shellGroups.evidence], radius: 2.65, phase: 1.05 },
      { items: [...shellGroups.material, ...shellGroups.lifecycle, ...shellGroups.maintenance], radius: 3.15, phase: 1.45 },
      { items: [...shellGroups.manufacturer, ...shellGroups.supplier], radius: 3.65, phase: 2.0 },
      { items: [...shellGroups.notice, ...shellGroups.regulation], radius: 4.35, phase: 0.6 },
      { items: shellGroups.authority, radius: 5.05, phase: 1.7 },
    ];
    for (const tier of radialTiers) {
      const n = tier.items.length;
      tier.items.forEach((node, idx) => {
        const phi = Math.acos(1 - (2 * (idx + 0.5)) / Math.max(1, n));
        const theta = Math.PI * (1 + Math.sqrt(5)) * idx + tier.phase;
        const x = Number((tier.radius * Math.sin(phi) * Math.cos(theta)).toFixed(3));
        const y = Number((tier.radius * Math.cos(phi) * 0.65).toFixed(3));
        const z = Number((tier.radius * Math.sin(phi) * Math.sin(theta)).toFixed(3));
        const style = getGalaxyNodeStyle(node);
        placed.push({
          ...node,
          x,
          y,
          z,
          radius: style.sphereRadius,
          colorHex: style.colorHex,
          accentCss: style.accentCss,
        });
      });
    }
    return { nodes: placed, edges: filteredEdges };
  }

  if (layoutMode === 'cluster') {
    const anchors: Array<{
      items: KnowledgeGraphNode[];
      cx: number;
      cy: number;
      cz: number;
    }> = [
      { items: [...shellGroups.product, ...shellGroups.passport], cx: -2.8, cy: 0.4, cz: 1.6 },
      { items: [...shellGroups.brand, ...shellGroups.material, ...shellGroups.evidence], cx: 0.0, cy: 1.1, cz: -1.8 },
      { items: [...shellGroups.manufacturer, ...shellGroups.supplier], cx: 2.6, cy: 0.5, cz: -1.2 },
      { items: [...shellGroups.component, ...shellGroups.lifecycle, ...shellGroups.maintenance], cx: 0.0, cy: -1.1, cz: 1.9 },
      { items: shellGroups.notice, cx: -1.8, cy: -0.7, cz: -2.1 },
      { items: [...shellGroups.authority, ...shellGroups.regulation], cx: 2.7, cy: -0.5, cz: 1.8 },
    ];
    for (const cluster of anchors) {
      const n = cluster.items.length;
      cluster.items.forEach((node, idx) => {
        const localAngle = (idx / Math.max(1, n)) * Math.PI * 2;
        const localR = n === 1 ? 0 : 0.72 + (idx % 2) * 0.35;
        const x = Number((cluster.cx + Math.cos(localAngle) * localR).toFixed(3));
        const y = Number((cluster.cy + Math.sin(idx * 1.9) * 0.42).toFixed(3));
        const z = Number((cluster.cz + Math.sin(localAngle) * localR).toFixed(3));
        const style = getGalaxyNodeStyle(node);
        placed.push({
          ...node,
          x,
          y,
          z,
          radius: style.sphereRadius,
          colorHex: style.colorHex,
          accentCss: style.accentCss,
        });
      });
    }
    return { nodes: placed, edges: filteredEdges };
  }

  if (layoutMode === 'layered') {
    const strata: Array<{ items: KnowledgeGraphNode[]; yPlane: number }> = [
      { items: [...shellGroups.authority, ...shellGroups.regulation], yPlane: 2.4 },
      { items: [...shellGroups.notice, ...shellGroups.evidence], yPlane: 1.2 },
      { items: [...shellGroups.product, ...shellGroups.passport], yPlane: 0.0 },
      { items: [...shellGroups.brand, ...shellGroups.component, ...shellGroups.lifecycle, ...shellGroups.maintenance], yPlane: -1.1 },
      { items: [...shellGroups.manufacturer, ...shellGroups.supplier, ...shellGroups.material], yPlane: -2.1 },
    ];
    for (const tier of strata) {
      const n = tier.items.length;
      tier.items.forEach((node, idx) => {
        const angle = (idx / Math.max(1, n)) * Math.PI * 2 + 0.35;
        const r = n <= 1 ? 0 : 1.55 + (idx % 2) * 0.75;
        const x = Number((Math.cos(angle) * r).toFixed(3));
        const z = Number((Math.sin(angle) * r).toFixed(3));
        const style = getGalaxyNodeStyle(node);
        placed.push({
          ...node,
          x,
          y: tier.yPlane,
          z,
          radius: style.sphereRadius,
          colorHex: style.colorHex,
          accentCss: style.accentCss,
        });
      });
    }
    return { nodes: placed, edges: filteredEdges };
  }

  if (layoutMode === 'force') {
    const count = matchingBase.length;
    if (count === 0) return { nodes: [], edges: [] };

    const simNodes = matchingBase.map((node, idx) => {
      const phi = Math.acos(1 - (2 * (idx + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * idx;
      const r = 2.6 + (idx % 3) * 0.65;
      return {
        node,
        x: r * Math.sin(phi) * Math.cos(theta),
        y: r * Math.cos(phi) * 0.65,
        z: r * Math.sin(phi) * Math.sin(theta),
        vx: 0,
        vy: 0,
        vz: 0,
      };
    });

    const idxMap = new Map(simNodes.map((entry, idx) => [entry.node.id, idx]));
    const iterations = Math.min(36, 18 + count);

    for (let iter = 0; iter < iterations; iter += 1) {
      for (let i = 0; i < count; i += 1) {
        const a = simNodes[i];
        a.vx += -a.x * 0.035;
        a.vy += -a.y * 0.045;
        a.vz += -a.z * 0.035;

        for (let j = i + 1; j < count; j += 1) {
          const b = simNodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dz = a.z - b.z;
          const distSq = dx * dx + dy * dy + dz * dz + 0.18;
          const dist = Math.sqrt(distSq);
          const repulse = Math.min(0.45, 0.72 / distSq);
          const fx = (dx / dist) * repulse;
          const fy = (dy / dist) * repulse;
          const fz = (dz / dist) * repulse;
          a.vx += fx;
          a.vy += fy;
          a.vz += fz;
          b.vx -= fx;
          b.vy -= fy;
          b.vz -= fz;
        }
      }

      for (const edge of filteredEdges) {
        const i = idxMap.get(edge.source);
        const j = idxMap.get(edge.target);
        if (i === undefined || j === undefined) continue;
        const a = simNodes[i];
        const b = simNodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.001;
        const rest = 1.85;
        const pull = (dist - rest) * 0.085;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        const fz = (dz / dist) * pull;
        a.vx += fx;
        a.vy += fy;
        a.vz += fz;
        b.vx -= fx;
        b.vy -= fy;
        b.vz -= fz;
      }

      for (const s of simNodes) {
        s.vx *= 0.72;
        s.vy *= 0.72;
        s.vz *= 0.72;
        s.x = Math.max(-5.8, Math.min(5.8, s.x + s.vx));
        s.y = Math.max(-3.6, Math.min(3.6, s.y + s.vy));
        s.z = Math.max(-5.8, Math.min(5.8, s.z + s.vz));
      }
    }

    for (const s of simNodes) {
      const style = getGalaxyNodeStyle(s.node);
      placed.push({
        ...s.node,
        x: Number(s.x.toFixed(3)),
        y: Number(s.y.toFixed(3)),
        z: Number(s.z.toFixed(3)),
        radius: style.sphereRadius,
        colorHex: style.colorHex,
        accentCss: style.accentCss,
      });
    }

    return { nodes: placed, edges: filteredEdges };
  }

  // Default: Orbital concentric rings
  const placeRing = (
    items: KnowledgeGraphNode[],
    radius: number,
    yBase: number,
    yWave: number,
    phaseOffset: number,
  ) => {
    const n = items.length;
    items.forEach((node, idx) => {
      const angle = phaseOffset + (idx / Math.max(1, n)) * Math.PI * 2;
      const r = n === 1 && radius < 1.2 ? 0 : radius;
      const x = Number((Math.cos(angle) * r).toFixed(3));
      const z = Number((Math.sin(angle) * r).toFixed(3));
      const y = Number((yBase + Math.sin(angle * 2 + idx) * yWave).toFixed(3));
      const style = getGalaxyNodeStyle(node);

      placed.push({
        ...node,
        x,
        y,
        z,
        radius: style.sphereRadius,
        colorHex: style.colorHex,
        accentCss: style.accentCss,
      });
    });
  };

  placeRing(shellGroups.product, 1.3, 0.25, 0.35, 0.2);
  placeRing([...shellGroups.component, ...shellGroups.passport], 1.95, -0.15, 0.3, 0.5);
  placeRing([...shellGroups.brand, ...shellGroups.evidence], 2.65, -0.35, 0.45, 0.65);
  placeRing([...shellGroups.material, ...shellGroups.lifecycle, ...shellGroups.maintenance], 3.1, 0.45, 0.35, 0.9);
  placeRing([...shellGroups.manufacturer, ...shellGroups.supplier], 3.65, 0.65, 0.4, 1.15);
  placeRing([...shellGroups.notice, ...shellGroups.regulation], 4.35, 0.15, 0.55, 0.45);
  placeRing(shellGroups.authority, 5.15, -0.25, 0.35, 0.9);

  return {
    nodes: placed,
    edges: filteredEdges,
  };
}

export const SPATIAL_ENVIRONMENTS: SpatialEnvironmentSpec[] = [
  {
    code: '01',
    workspaceTag: 'Command',
    id: 'nexus_command',
    name: 'Command Universe',
    subtitle: 'Executive safety intelligence, Infinity Reactor & portfolio telemetry',
    to: '/dashboard',
    matchPrefixes: ['/dashboard'],
  },
  {
    code: '02',
    workspaceTag: 'Inspection',
    id: 'product_atlas',
    name: 'Product Atlas',
    subtitle: 'Registered portfolio grid, table, comparison & 3D inspection',
    to: '/vault',
    matchPrefixes: ['/vault'],
  },
  {
    code: '03',
    workspaceTag: 'Spatial Graph',
    id: 'quantum_graph',
    name: 'Product Galaxy',
    subtitle: '6-mode 3D knowledge constellation linking items, notices & authorities',
    to: '/insights',
    matchPrefixes: ['/insights'],
  },
  {
    code: '04',
    workspaceTag: 'Passports',
    id: 'passport_theater',
    name: 'Passport Studio',
    subtitle: 'Digital Product Passport, CycloneDX/SPDX SBOM & regulatory verification',
    to: '/cyber',
    matchPrefixes: ['/cyber', '/regulatory'],
  },
  {
    code: '05',
    workspaceTag: 'Digital Twin',
    id: 'digital_twin_lab',
    name: 'Digital Twin Theater',
    subtitle: 'Interactive 3D assembly studio, Genie 4 playable worlds & Horizon V30 workbench',
    to: '/horizon',
    matchPrefixes: ['/horizon', '/worlds'],
  },
  {
    code: '06',
    workspaceTag: 'Supply Chain',
    id: 'supply_chain_galaxy',
    name: 'Global Control Tower',
    subtitle: 'Multi-tier supplier network, Geo Supply Maps & disruption explorer',
    to: '/supply-chain',
    matchPrefixes: ['/supply-chain', '/maps'],
  },
  {
    code: '07',
    workspaceTag: 'Evidence',
    id: 'evidence_vault',
    name: 'Trust & Evidence Lab',
    subtitle: 'TrustScan pre-purchase screening, verified provenance & recall radar',
    to: '/radar',
    matchPrefixes: ['/radar', '/trustscan'],
  },
  {
    code: '08',
    workspaceTag: 'Lifecycle',
    id: 'lifecycle_chamber',
    name: 'Engineering Nexus',
    subtitle: 'Requirements, multi-level BOM, ECO impact & warranty lifecycle',
    to: '/engineering',
    matchPrefixes: ['/engineering', '/warranty'],
  },
  {
    code: '09',
    workspaceTag: 'AI Lab',
    id: 'ai_command',
    name: 'AI Command Lab',
    subtitle: 'Grounded assistant, Decisions, Deep Research, Live Voice & creative studios',
    to: '/intelligence',
    matchPrefixes: ['/intelligence', '/chat'],
  },
  {
    code: '10',
    workspaceTag: 'Simulation',
    id: 'simulation_lab',
    name: 'Omniverse & Automation',
    subtitle: '7-layer models, Carbon LCA, Sentinel Drift simulation & Titan TCO',
    to: '/omniverse',
    matchPrefixes: ['/omniverse', '/titan', '/game'],
  },
];

export function resolveSpatialEnvironment(pathname: string): SpatialEnvironmentSpec {
  const matched = SPATIAL_ENVIRONMENTS.find((env) =>
    env.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)),
  );
  return matched || SPATIAL_ENVIRONMENTS[0];
}

export type DashboardZoneKey =
  | 'quick_actions'
  | 'grounded_ai'
  | 'executive_reports'
  | 'analytics'
  | 'quality_warranty'
  | 'activity_feeds';

export const DEFAULT_DASHBOARD_SECTION_ORDER: DashboardZoneKey[] = [
  'quick_actions',
  'grounded_ai',
  'executive_reports',
  'analytics',
  'quality_warranty',
  'activity_feeds',
];

export interface DashboardLayoutPrefs {
  showHeroReactor: boolean;
  showSafetyAlerts: boolean;
  showQuickActionDeck: boolean;
  showGroundedAi: boolean;
  showExecutiveReports: boolean;
  showProductActivity: boolean;
  showNoticeFeed: boolean;
  showCategorySplit: boolean;
  showCompleteness: boolean;
  showWarrantyReminders: boolean;
  leftPanelCollapsed: boolean;
  rightPanelCollapsed: boolean;
  density: 'standard' | 'compact';
  sectionOrder: DashboardZoneKey[];
}

export const DEFAULT_DASHBOARD_PREFS: DashboardLayoutPrefs = {
  showHeroReactor: true,
  showSafetyAlerts: true,
  showQuickActionDeck: true,
  showGroundedAi: true,
  showExecutiveReports: true,
  showProductActivity: true,
  showNoticeFeed: true,
  showCategorySplit: true,
  showCompleteness: true,
  showWarrantyReminders: true,
  leftPanelCollapsed: false,
  rightPanelCollapsed: false,
  density: 'standard',
  sectionOrder: [...DEFAULT_DASHBOARD_SECTION_ORDER],
};

function sanitizeSectionOrder(raw: unknown): DashboardZoneKey[] {
  const valid = new Set<DashboardZoneKey>(DEFAULT_DASHBOARD_SECTION_ORDER);
  if (!Array.isArray(raw)) return [...DEFAULT_DASHBOARD_SECTION_ORDER];
  const seen = new Set<DashboardZoneKey>();
  const ordered: DashboardZoneKey[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && valid.has(item as DashboardZoneKey) && !seen.has(item as DashboardZoneKey)) {
      seen.add(item as DashboardZoneKey);
      ordered.push(item as DashboardZoneKey);
    }
  }
  for (const fallback of DEFAULT_DASHBOARD_SECTION_ORDER) {
    if (!seen.has(fallback)) ordered.push(fallback);
  }
  return ordered;
}

export function resolveDashboardSectionOrder(
  workspaceMode: string,
  customOrder: DashboardZoneKey[] = DEFAULT_DASHBOARD_SECTION_ORDER,
): DashboardZoneKey[] {
  const normalized = sanitizeSectionOrder(customOrder);
  const promote = (priority: DashboardZoneKey[]): DashboardZoneKey[] => {
    const rest = normalized.filter((k) => !priority.includes(k));
    return [...priority, ...rest];
  };
  switch (workspaceMode) {
    case 'analytics':
      return promote(['analytics', 'quality_warranty', 'executive_reports', 'grounded_ai']);
    case 'executive':
      return promote(['grounded_ai', 'executive_reports', 'analytics', 'quality_warranty']);
    case 'investigation':
      return promote(['activity_feeds', 'quality_warranty', 'grounded_ai', 'analytics']);
    case 'spatial':
      return promote(['quick_actions', 'grounded_ai', 'analytics']);
    case 'focus':
      return promote(['grounded_ai', 'quality_warranty', 'activity_feeds']);
    case 'command':
    default:
      return normalized;
  }
}

export function sanitizeDashboardPrefs(raw: unknown): DashboardLayoutPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_DASHBOARD_PREFS, sectionOrder: [...DEFAULT_DASHBOARD_SECTION_ORDER] };
  const rec = raw as Record<string, unknown>;
  return {
    showHeroReactor: typeof rec.showHeroReactor === 'boolean' ? rec.showHeroReactor : true,
    showSafetyAlerts: typeof rec.showSafetyAlerts === 'boolean' ? rec.showSafetyAlerts : true,
    showQuickActionDeck:
      typeof rec.showQuickActionDeck === 'boolean' ? rec.showQuickActionDeck : true,
    showGroundedAi: typeof rec.showGroundedAi === 'boolean' ? rec.showGroundedAi : true,
    showExecutiveReports:
      typeof rec.showExecutiveReports === 'boolean' ? rec.showExecutiveReports : true,
    showProductActivity: typeof rec.showProductActivity === 'boolean' ? rec.showProductActivity : true,
    showNoticeFeed: typeof rec.showNoticeFeed === 'boolean' ? rec.showNoticeFeed : true,
    showCategorySplit: typeof rec.showCategorySplit === 'boolean' ? rec.showCategorySplit : true,
    showCompleteness: typeof rec.showCompleteness === 'boolean' ? rec.showCompleteness : true,
    showWarrantyReminders:
      typeof rec.showWarrantyReminders === 'boolean' ? rec.showWarrantyReminders : true,
    leftPanelCollapsed: typeof rec.leftPanelCollapsed === 'boolean' ? rec.leftPanelCollapsed : false,
    rightPanelCollapsed: typeof rec.rightPanelCollapsed === 'boolean' ? rec.rightPanelCollapsed : false,
    density: rec.density === 'compact' ? 'compact' : 'standard',
    sectionOrder: sanitizeSectionOrder(rec.sectionOrder),
  };
}

export function sortVaultProducts(products: Product[], sortKey: VaultSortKey): Product[] {
  const copy = [...products];
  const severityRank: Record<MatchStatus, number> = {
    confirmed_match: 0,
    potential_match: 1,
    no_match: 2,
  };

  copy.sort((a, b) => {
    if (sortKey === 'name_asc') {
      return a.name.localeCompare(b.name);
    }
    if (sortKey === 'severity') {
      const diff = severityRank[a.highestMatchStatus] - severityRank[b.highestMatchStatus];
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    }
    if (sortKey === 'warranty_asc') {
      const aDate = a.warrantyExpiryDate || '9999-12-31';
      const bDate = b.warrantyExpiryDate || '9999-12-31';
      return aDate.localeCompare(bDate);
    }
    // newest first
    return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
  });

  return copy;
}

