import type {
  BomNode,
  EngineeringChangeOrder,
  EvidenceRecord,
  ProductRequirement,
  NotificationItem,
  Product,
  ProductLifecycleEvent,
  RecallNotice,
} from '../types/tracenest';
import type { KnowledgeGraphEdge, KnowledgeGraphNode } from './lifecycle';
import type { EnvironmentPreset } from './omegaVisuals';

export type ApexBackgroundPresetId = EnvironmentPreset;
export type MotionModePreference = 'system' | 'reduced' | 'full';
export type UiDensityPreference = 'comfortable' | 'compact';

export interface ApexBackgroundPresetMeta {
  id: ApexBackgroundPresetId;
  label: string;
  tagline: string;
}

export const APEX_BACKGROUND_MODES: ApexBackgroundPresetMeta[] = [
  {
    id: 'nebula_ascendant',
    label: 'Nebula Ascendant',
    tagline: 'Signature procedural nebula clouds, orbital particles & cobalt horizon',
  },
  {
    id: 'aurora',
    label: 'Aurora Dimension',
    tagline: 'Emerald-cyan atmospheric aurora flow & multi-layer volumetric ribbons',
  },
  {
    id: 'cosmos',
    label: 'Infinite Cosmos',
    tagline: 'Deep astral expanse with layered starfields & soft gravitational halos',
  },
  {
    id: 'quantum',
    label: 'Quantum Grid',
    tagline: 'Precision photonic lattice with optical calibration reticle',
  },
  {
    id: 'engineering',
    label: 'Cyber Atmosphere',
    tagline: 'Technical CAD perspective horizon grid with topographic contours',
  },
  {
    id: 'obsidian',
    label: 'Titanium Minimal',
    tagline: 'Restrained matte studio backdrop with low-glare ice accents',
  },
  {
    id: 'minimal',
    label: 'Professional Light',
    tagline: 'Calm architectural drafting canvas with minimal GPU motion',
  },
  {
    id: 'focus_silence',
    label: 'Focus Silence',
    tagline: 'Zero background motion and ultra-clean contrast for deep audits',
  },
];

export function normalizeEnvironmentPreset(raw: string | null | undefined): EnvironmentPreset {
  if (raw === 'nebula') return 'nebula_ascendant';
  if (
    raw === 'nebula_ascendant' ||
    raw === 'aurora' ||
    raw === 'cosmos' ||
    raw === 'quantum' ||
    raw === 'obsidian' ||
    raw === 'engineering' ||
    raw === 'minimal' ||
    raw === 'focus_silence'
  ) {
    return raw;
  }
  return 'nebula_ascendant';
}

export type WorkspaceMode =
  | 'command'
  | 'executive'
  | 'focus'
  | 'investigation'
  | 'spatial'
  | 'analytics';

export interface WorkspaceModeSpec {
  id: WorkspaceMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const WORKSPACE_MODE_SPECS: WorkspaceModeSpec[] = [
  {
    id: 'command',
    label: 'Command Mode',
    shortLabel: 'Command',
    description: 'Full navigation sidebar, dual collapsible telemetry rails, and 3D overview',
  },
  {
    id: 'executive',
    label: 'Executive Mode',
    shortLabel: 'Executive',
    description: 'High-clarity executive KPI brief, AI insights snapshot, and risk analytics',
  },
  {
    id: 'focus',
    label: 'Focus Mode',
    shortLabel: 'Focus',
    description: 'Dims navigation chrome and slows ambient motion for calm deep work',
  },
  {
    id: 'investigation',
    label: 'Investigation Mode',
    shortLabel: 'Investigate',
    description: 'Prioritizes recall matching, provenance trails, and verification tables',
  },
  {
    id: 'spatial',
    label: 'Spatial / Visualization',
    shortLabel: 'Spatial',
    description: 'Full-bleed ambient atmosphere tuned for 3D digital twins and galaxy views',
  },
  {
    id: 'analytics',
    label: 'Data Analysis Workspace',
    shortLabel: 'Analysis',
    description: 'Prioritizes evidence completeness, category breakdowns & recall trend charts',
  },
];

export function normalizeWorkspaceMode(raw: string | null | undefined): WorkspaceMode {
  if (
    raw === 'command' ||
    raw === 'executive' ||
    raw === 'focus' ||
    raw === 'investigation' ||
    raw === 'spatial' ||
    raw === 'analytics'
  ) {
    return raw;
  }
  if (raw === 'visualization') return 'spatial';
  return 'command';
}

export type GalaxyFocusPresetId =
  | 'all'
  | 'product_focus'
  | 'component_focus'
  | 'supplier_focus'
  | 'evidence_focus'
  | 'lifecycle_focus'
  | 'safety_focus';

export interface GalaxyFocusPreset {
  id: GalaxyFocusPresetId;
  label: string;
  description: string;
  nodeTypes: KnowledgeGraphNode['type'][];
}

export const GALAXY_FOCUS_PRESETS: GalaxyFocusPreset[] = [
  {
    id: 'all',
    label: 'Full Constellation',
    description: 'All Vault products, suppliers, components, evidence, and recall links',
    nodeTypes: [],
  },
  {
    id: 'product_focus',
    label: 'Product',
    description: 'Products, brands, QR/Cyber passports, and engineering assemblies',
    nodeTypes: ['product', 'brand', 'manufacturer', 'passport'],
  },
  {
    id: 'component_focus',
    label: 'Component',
    description: 'Products, BOM parts, materials, and firmware software components',
    nodeTypes: ['product', 'component', 'material', 'passport'],
  },
  {
    id: 'supplier_focus',
    label: 'Supplier',
    description: 'Products, BOM parts, materials, manufacturers, and supply-tier vendors',
    nodeTypes: ['product', 'component', 'supplier', 'manufacturer', 'material'],
  },
  {
    id: 'evidence_focus',
    label: 'Evidence',
    description: 'Products linked with uploaded evidence, passports, and regulations',
    nodeTypes: ['product', 'evidence', 'passport', 'regulation'],
  },
  {
    id: 'lifecycle_focus',
    label: 'Lifecycle',
    description: 'Products, lifecycle milestones, maintenance logs, and regulatory compliance',
    nodeTypes: ['product', 'lifecycle', 'maintenance', 'passport', 'regulation'],
  },
  {
    id: 'safety_focus',
    label: 'Safety',
    description: 'Products, verified recall notices, authorities, and maintenance events',
    nodeTypes: ['product', 'notice', 'authority', 'maintenance'],
  },
];

export type GalaxyCameraBookmarkId = 'reset' | 'safety_cluster' | 'supply_tier' | 'evidence_hub';

export const GALAXY_CAMERA_BOOKMARKS: Array<{
  id: GalaxyCameraBookmarkId;
  label: string;
  targetTypes: KnowledgeGraphNode['type'][];
}> = [
  { id: 'reset', label: 'Overview', targetTypes: [] },
  { id: 'safety_cluster', label: 'Safety Cluster', targetTypes: ['notice', 'authority', 'maintenance'] },
  { id: 'supply_tier', label: 'Supply Tier', targetTypes: ['supplier', 'component', 'material', 'manufacturer'] },
  { id: 'evidence_hub', label: 'Evidence Hub', targetTypes: ['evidence', 'passport', 'regulation'] },
];

export function computeGalaxyCameraBookmarkTarget(
  nodes: Array<{ type: KnowledgeGraphNode['type']; x: number; y: number; z: number }>,
  bookmarkId: GalaxyCameraBookmarkId,
  layoutMode: string,
): { target: [number, number, number]; position: [number, number, number] } {
  if (bookmarkId === 'reset') {
    return {
      target: [0, 0, 0],
      position: [0, layoutMode === 'hierarchical' ? 3.2 : 4.8, layoutMode === 'hierarchical' ? 10.6 : 9.2],
    };
  }
  const spec = GALAXY_CAMERA_BOOKMARKS.find((b) => b.id === bookmarkId);
  const matching = spec
    ? nodes.filter((n) => spec.targetTypes.includes(n.type))
    : [];
  if (matching.length === 0) {
    return {
      target: [0, 0, 0],
      position: [0, layoutMode === 'hierarchical' ? 3.2 : 4.8, layoutMode === 'hierarchical' ? 10.6 : 9.2],
    };
  }
  const cx = matching.reduce((s, n) => s + n.x, 0) / matching.length;
  const cy = matching.reduce((s, n) => s + n.y, 0) / matching.length;
  const cz = matching.reduce((s, n) => s + n.z, 0) / matching.length;
  return {
    target: [cx, cy, cz],
    position: [cx + 3.4, cy + 2.4, cz + 4.4],
  };
}

export function traceGalaxyNeighborhoodPath(
  edges: KnowledgeGraphEdge[],
  rootNodeId: string | null,
  maxHops = 2,
): { nodeIds: string[]; edgeIds: string[] } {
  if (!rootNodeId) return { nodeIds: [], edgeIds: [] };
  const visitedNodes = new Set<string>([rootNodeId]);
  const visitedEdges = new Set<string>();
  let frontier = [rootNodeId];

  for (let hop = 0; hop < maxHops && frontier.length > 0; hop += 1) {
    const nextFrontier: string[] = [];
    for (const current of frontier) {
      for (const edge of edges) {
        if (edge.source === current) {
          visitedEdges.add(edge.id);
          if (!visitedNodes.has(edge.target)) {
            visitedNodes.add(edge.target);
            nextFrontier.push(edge.target);
          }
        } else if (edge.target === current) {
          visitedEdges.add(edge.id);
          if (!visitedNodes.has(edge.source)) {
            visitedNodes.add(edge.source);
            nextFrontier.push(edge.source);
          }
        }
      }
    }
    frontier = nextFrontier;
  }

  return {
    nodeIds: Array.from(visitedNodes),
    edgeIds: Array.from(visitedEdges),
  };
}

export function resolveTrayEntityFromGalaxyNode(node: KnowledgeGraphNode): {
  id: string;
  kind: 'product' | 'notice' | 'supplier' | 'evidence' | 'component' | 'passport' | 'regulation';
  label: string;
  sublabel?: string;
  to: string;
} {
  if (node.type === 'product') {
    const rawId = node.id.replace('prod:', '');
    return {
      id: rawId,
      kind: 'product',
      label: node.label,
      sublabel: node.sublabel,
      to: `/vault/${rawId}`,
    };
  }
  if (node.type === 'notice') {
    const rawId = node.id.replace('notice:', '');
    return {
      id: rawId,
      kind: 'notice',
      label: node.label,
      sublabel: node.sublabel,
      to: `/radar/${rawId}`,
    };
  }
  if (node.type === 'supplier' || node.type === 'brand' || node.type === 'manufacturer') {
    return {
      id: node.id,
      kind: 'supplier',
      label: node.label,
      sublabel: node.sublabel || node.type,
      to: '/supply-chain',
    };
  }
  if (node.type === 'evidence') {
    return {
      id: node.id,
      kind: 'evidence',
      label: node.label,
      sublabel: node.sublabel,
      to: '/supply-chain?tab=evidence',
    };
  }
  if (node.type === 'passport') {
    return {
      id: node.id,
      kind: 'passport',
      label: node.label,
      sublabel: node.sublabel,
      to: node.id.startsWith('pass:qr:') ? `/vault/${node.id.replace('pass:qr:', '')}` : '/cyber',
    };
  }
  if (node.type === 'regulation' || node.type === 'authority') {
    return {
      id: node.id,
      kind: 'regulation',
      label: node.label,
      sublabel: node.sublabel,
      to: '/regulatory',
    };
  }
  return {
    id: node.id,
    kind: 'component',
    label: node.label,
    sublabel: node.sublabel,
    to: '/engineering',
  };
}

export function describeGraphEdgeRelation(relation: string): { title: string; summary: string } {
  switch (relation) {
    case 'CONFIRMED_MATCH':
      return {
        title: 'Confirmed Recall Match',
        summary: 'Exact model, batch, lot, or serial identifier matched a published official notice.',
      };
    case 'POTENTIAL_MATCH':
      return {
        title: 'Potential Recall Match',
        summary: 'Brand, family, or partial model overlap detected; verify batch/serial against notice.',
      };
    case 'BRANDED_AS':
      return {
        title: 'Brand Attribution',
        summary: 'Consumer-facing brand recorded in the Vault product entry.',
      };
    case 'MANUFACTURED_BY':
      return {
        title: 'Manufacturer Attribution',
        summary: 'Legal manufacturing entity recorded on the product specification.',
      };
    case 'IDENTIFIED_BY':
      return {
        title: 'Digital Passport Binding',
        summary: 'Product linked to a public QR passport or Cyber Passport SBOM snapshot.',
      };
    case 'ISSUED_BY':
      return {
        title: 'Issuing Authority',
        summary: 'Verified recall bulletin published by an official regulatory body.',
      };
    case 'SUPPORTED_BY':
      return {
        title: 'Supporting Evidence',
        summary: 'SHA-256 hashed invoice, manual, or test document attached to this product.',
      };
    case 'REGULATED_BY':
      return {
        title: 'Regulatory Applicability',
        summary: 'Jurisdiction or compliance obligation covering this product category.',
      };
    case 'CONTAINS':
      return {
        title: 'BOM Subsystem',
        summary: 'Bill-of-Materials component or subassembly registered under this product.',
      };
    case 'SUPPLIED_BY':
      return {
        title: 'Supplier / Service Provider',
        summary: 'Component, raw material, or service vendor declared for this item.',
      };
    case 'MADE_FROM':
      return {
        title: 'Material Composition',
        summary: 'Material declaration attached to the assembly or parent product.',
      };
    case 'MAINTENANCE_FOR':
    case 'LOGGED_EVENT':
      return {
        title: 'Lifecycle Event Record',
        summary: 'Recorded ownership, warranty, maintenance, or inspection event.',
      };
    case 'REPAIRED_BY':
    case 'SERVICED_BY':
      return {
        title: 'Service Provider Event',
        summary: 'Maintenance or repair provider logged during product service history.',
      };
    default:
      return {
        title: relation.replace(/_/g, ' '),
        summary: 'Verified ontology relationship connecting two TRACENEST entities.',
      };
  }
}

export interface NexusOverviewMetrics {
  registeredProducts: number;
  confirmedMatches: number;
  potentialMatches: number;
  publishedNotices: number;
  warrantyReminders: number;
  evidenceRecords: number;
  attentionNeededCount: number;
  recentUpdatesCount: number;
}

export function computeNexusOverviewMetrics(params: {
  products: Product[];
  notices: RecallNotice[];
  evidenceRecords?: EvidenceRecord[];
  notifications?: NotificationItem[];
  lifecycleEvents?: ProductLifecycleEvent[];
  reminderDays?: number;
  nowMs?: number;
}): NexusOverviewMetrics {
  const {
    products,
    notices,
    evidenceRecords = [],
    notifications = [],
    lifecycleEvents = [],
    reminderDays = 30,
    nowMs = Date.now(),
  } = params;

  const publishedNotices = notices.filter((n) => n.status === 'published').length;
  const confirmedMatches = products.filter((p) => p.highestMatchStatus === 'confirmed_match').length;
  const potentialMatches = products.filter((p) => p.highestMatchStatus === 'potential_match').length;

  const dayMs = 24 * 60 * 60 * 1000;
  const leadMs = Math.max(1, reminderDays) * dayMs;
  const warrantyReminders = products.filter((p) => {
    if (!p.warrantyExpiryDate) return false;
    const exp = Date.parse(p.warrantyExpiryDate);
    if (Number.isNaN(exp)) return false;
    return exp >= nowMs - 7 * dayMs && exp <= nowMs + leadMs;
  }).length;

  const attentionIds = new Set<string>();
  for (const p of products) {
    if (p.highestMatchStatus === 'confirmed_match' || p.highestMatchStatus === 'potential_match') {
      attentionIds.add(p.id);
      continue;
    }
    if (p.warrantyExpiryDate) {
      const exp = Date.parse(p.warrantyExpiryDate);
      if (!Number.isNaN(exp) && exp <= nowMs + leadMs) {
        attentionIds.add(p.id);
      }
    }
  }

  const thirtyDaysAgo = nowMs - 30 * dayMs;
  let recentUpdatesCount = 0;
  for (const n of notifications) {
    const ts = Date.parse(n.updatedAt || n.createdAt);
    if (!Number.isNaN(ts) && ts >= thirtyDaysAgo) recentUpdatesCount += 1;
  }
  for (const e of lifecycleEvents) {
    const ts = Date.parse(e.eventDate || e.createdAt);
    if (!Number.isNaN(ts) && ts >= thirtyDaysAgo) recentUpdatesCount += 1;
  }
  for (const n of notices) {
    if (n.status !== 'published') continue;
    const ts = Date.parse(n.updatedAt || n.publicationDate);
    if (!Number.isNaN(ts) && ts >= thirtyDaysAgo) recentUpdatesCount += 1;
  }

  return {
    registeredProducts: products.length,
    confirmedMatches,
    potentialMatches,
    publishedNotices,
    warrantyReminders,
    evidenceRecords: evidenceRecords.length,
    attentionNeededCount: attentionIds.size,
    recentUpdatesCount,
  };
}

export interface UnifiedIntelligenceFeedItem {
  id: string;
  kind: 'alert' | 'notice' | 'lifecycle' | 'warranty' | 'evidence';
  severity: 'critical' | 'warning' | 'info' | 'nominal';
  title: string;
  subtitle: string;
  timestamp: string;
  to: string;
}

export function buildUnifiedIntelligenceFeed(params: {
  products: Product[];
  notices: RecallNotice[];
  notifications: NotificationItem[];
  lifecycleEvents?: ProductLifecycleEvent[];
  evidenceRecords?: EvidenceRecord[];
  reminderDays?: number;
  nowMs?: number;
  limit?: number;
}): UnifiedIntelligenceFeedItem[] {
  const {
    products,
    notices,
    notifications,
    lifecycleEvents = [],
    evidenceRecords = [],
    reminderDays = 30,
    nowMs = Date.now(),
    limit = 10,
  } = params;

  const productById = new Map(products.map((p) => [p.id, p]));
  const items: UnifiedIntelligenceFeedItem[] = [];

  for (const n of notifications) {
    items.push({
      id: `notif:${n.id}`,
      kind: 'alert',
      severity:
        n.matchStatus === 'confirmed_match'
          ? 'critical'
          : n.matchStatus === 'potential_match' || n.matchStatus === 'warranty_expiring'
            ? 'warning'
            : 'info',
      title: n.title,
      subtitle: n.message,
      timestamp: n.createdAt,
      to: `/vault/${n.productId}`,
    });
  }

  for (const notice of notices) {
    if (notice.status !== 'published') continue;
    items.push({
      id: `notice:${notice.id}`,
      kind: 'notice',
      severity: 'info',
      title: `${notice.noticeCode} · ${notice.title}`,
      subtitle: `${notice.brand} · ${notice.issuingAuthority}`,
      timestamp: notice.updatedAt || notice.publicationDate,
      to: `/radar/${notice.id}`,
    });
  }

  for (const evt of lifecycleEvents) {
    const prod = productById.get(evt.productId);
    items.push({
      id: `evt:${evt.id}`,
      kind: 'lifecycle',
      severity: 'nominal',
      title: `${evt.stage.replace('_', ' ')} · ${evt.title}`,
      subtitle: prod ? `${prod.name} (${prod.brand})` : evt.description,
      timestamp: evt.eventDate || evt.createdAt,
      to: `/vault/${evt.productId}`,
    });
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const leadMs = Math.max(1, reminderDays) * dayMs;
  for (const prod of products) {
    if (!prod.warrantyExpiryDate) continue;
    const exp = Date.parse(prod.warrantyExpiryDate);
    if (Number.isNaN(exp)) continue;
    if (exp >= nowMs - 7 * dayMs && exp <= nowMs + leadMs) {
      items.push({
        id: `warranty:${prod.id}`,
        kind: 'warranty',
        severity: exp < nowMs ? 'critical' : 'warning',
        title: `Warranty Window · ${prod.name}`,
        subtitle: `Expires ${prod.warrantyExpiryDate} · ${prod.brand}`,
        timestamp: prod.updatedAt || prod.createdAt,
        to: `/vault/${prod.id}`,
      });
    }
  }

  for (const ev of evidenceRecords) {
    const prod = productById.get(ev.productId);
    items.push({
      id: `evidence:${ev.id}`,
      kind: 'evidence',
      severity: ev.verificationState === 'human_verified' ? 'nominal' : 'warning',
      title: `Evidence · ${ev.title}`,
      subtitle: `${prod ? `${prod.name} · ` : ''}${ev.verificationState.replace('_', ' ')}`,
      timestamp: ev.updatedAt || ev.createdAt,
      to: '/supply-chain?tab=evidence',
    });
  }

  items.sort((a, b) => {
    const ta = Date.parse(a.timestamp) || 0;
    const tb = Date.parse(b.timestamp) || 0;
    if (tb !== ta) return tb - ta;
    return a.id.localeCompare(b.id);
  });

  return items.slice(0, Math.max(1, limit));
}

export type CommandSearchScope =
  | 'all'
  | 'notices'
  | 'products'
  | 'suppliers'
  | 'evidence'
  | 'engineering'
  | 'agents'
  | 'actions';

export interface UnifiedCommandItem {
  id: string;
  group:
    | 'Recall Intelligence'
    | 'Vault Products'
    | 'Suppliers & Brands'
    | 'Evidence & Passports'
    | 'AI Agents'
    | 'Quick Actions'
    | 'Workspaces'
    | 'Spatial Environments'
    | 'Requirements'
    | 'BOM Nodes'
    | 'Engineering Changes';
  label: string;
  subtitle: string;
  to: string;
  keywords: string;
  actionId?:
    | 'open_3d_galaxy'
    | 'toggle_theme'
    | 'register_product'
    | 'toggle_focus_mode'
    | 'mode_command'
    | 'mode_executive'
    | 'mode_investigation'
    | 'mode_spatial'
    | 'mode_analytics';
}

export function buildCommandSearchIndex(params: {
  products: Product[];
  notices: RecallNotice[];
  evidenceRecords?: EvidenceRecord[];
  requirements?: ProductRequirement[];
  bomNodes?: BomNode[];
  ecos?: EngineeringChangeOrder[];
  baseRoutes?: Array<{ id: string; group: UnifiedCommandItem['group']; label: string; subtitle: string; to: string; keywords: string }>;
  agents?: Array<{ id: string; codename: string; roleTitle: string; mission: string; allowedTools: string[] }>;
}): UnifiedCommandItem[] {
  const {
    products,
    notices,
    evidenceRecords = [],
    requirements = [],
    bomNodes = [],
    ecos = [],
    baseRoutes = [],
    agents = [],
  } = params;

  const productItems: UnifiedCommandItem[] = products.map((p) => ({
    id: `prod_${p.id}`,
    group: 'Vault Products',
    label: p.name,
    subtitle: `${p.brand}${p.modelNumber ? ` · ${p.modelNumber}` : ''}${p.batchNumber ? ` · ${p.batchNumber}` : ''}`,
    to: `/vault/${p.id}`,
    keywords: `${p.brand} ${p.manufacturer || ''} ${p.modelNumber || ''} ${p.batchNumber || ''} ${p.serialNumber || ''} ${p.category}`,
  }));

  const noticeItems: UnifiedCommandItem[] = notices.map((n) => ({
    id: `notice_${n.id}`,
    group: 'Recall Intelligence',
    label: `${n.noticeCode} · ${n.title}`,
    subtitle: `${n.brand} · ${n.issuingAuthority} · ${n.publicationDate}`,
    to: `/radar/${n.id}`,
    keywords: `recall notice intelligence ${n.noticeCode} ${n.brand} ${n.productName} ${n.category} ${n.issuingAuthority} ${n.affectedModels.join(' ')} ${n.affectedBatches.join(' ')} ${n.officialDescription}`,
  }));

  const supplierMap = new Map<string, { name: string; roles: Set<string>; refs: Set<string> }>();
  const registerSupplier = (name: string | undefined, role: string, refLabel: string) => {
    const clean = (name || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const cur = supplierMap.get(key) || { name: clean, roles: new Set(), refs: new Set() };
    cur.roles.add(role);
    cur.refs.add(refLabel);
    supplierMap.set(key, cur);
  };
  for (const p of products) {
    registerSupplier(p.brand, 'Brand', p.name);
    registerSupplier(p.manufacturer, 'Manufacturer', p.name);
  }
  for (const b of bomNodes) {
    registerSupplier(b.supplierName, 'BOM Supplier', b.partNumber);
  }
  const supplierItems: UnifiedCommandItem[] = Array.from(supplierMap.entries()).map(([key, info]) => ({
    id: `supplier_${key}`,
    group: 'Suppliers & Brands',
    label: info.name,
    subtitle: `${Array.from(info.roles).join(' · ')} · ${Array.from(info.refs).slice(0, 3).join(', ')}`,
    to: '/supply-chain',
    keywords: `supplier brand manufacturer vendor ${info.name} ${Array.from(info.refs).join(' ')}`,
  }));

  const evidenceItems: UnifiedCommandItem[] = evidenceRecords.map((ev) => ({
    id: `evidence_${ev.id}`,
    group: 'Evidence & Passports',
    label: ev.title,
    subtitle: `${ev.docType} · ${ev.verificationState}${ev.issuerName ? ` · ${ev.issuerName}` : ''}`,
    to: '/supply-chain?tab=evidence',
    keywords: `evidence certificate document hash ${ev.title} ${ev.docType} ${ev.issuerName || ''} ${ev.sha256Digest}`,
  }));

  const quickActions: UnifiedCommandItem[] = [
    {
      id: 'action_open_3d_galaxy',
      group: 'Quick Actions',
      label: 'Open 3D Product Galaxy Explorer',
      subtitle: 'Launch interactive 3D product, supplier, notice & evidence constellation',
      to: '/insights',
      keywords: '3d product galaxy explorer graph visualize constellation',
      actionId: 'open_3d_galaxy',
    },
    {
      id: 'action_register_product',
      group: 'Quick Actions',
      label: 'Register New Product in Vault',
      subtitle: 'Add barcode, model, batch, and warranty telemetry',
      to: '/vault/new',
      keywords: 'add new product register intake barcode scan',
      actionId: 'register_product',
    },
    {
      id: 'action_toggle_theme',
      group: 'Quick Actions',
      label: 'Switch Light / Dark Appearance',
      subtitle: 'Toggle daylight Arctic Light or spatial dark command theme',
      to: '/settings',
      keywords: 'theme dark light switch appearance colors',
      actionId: 'toggle_theme',
    },
    {
      id: 'action_toggle_focus_mode',
      group: 'Quick Actions',
      label: 'Toggle Focus Workspace Mode',
      subtitle: 'Dim navigation chrome and soften ambient universe motion',
      to: '/dashboard',
      keywords: 'focus mode calm distraction free workspace minimal',
      actionId: 'toggle_focus_mode',
    },
    {
      id: 'action_mode_executive',
      group: 'Quick Actions',
      label: 'Switch to Executive Mode',
      subtitle: 'Surface portfolio summary, AI intelligence brief & priority risk KPIs',
      to: '/dashboard',
      keywords: 'executive mode overview leadership kpi summary',
      actionId: 'mode_executive',
    },
    {
      id: 'action_mode_investigation',
      group: 'Quick Actions',
      label: 'Switch to Investigation Mode',
      subtitle: 'Highlight recall provenance and compliance inspection workflows',
      to: '/radar',
      keywords: 'investigation mode workspace recall audit forensics',
      actionId: 'mode_investigation',
    },
    {
      id: 'action_mode_spatial',
      group: 'Quick Actions',
      label: 'Switch to Spatial / Visualization Mode',
      subtitle: 'Full atmospheric rendering for 3D galaxy and digital twins',
      to: '/insights',
      keywords: 'spatial mode visualization 3d atmosphere digital twin galaxy',
      actionId: 'mode_spatial',
    },
    {
      id: 'action_mode_analytics',
      group: 'Quick Actions',
      label: 'Switch to Data Analysis Workspace',
      subtitle: 'Prioritize evidence completeness, category breakdowns & trend charts',
      to: '/dashboard',
      keywords: 'data analysis analytics charts evidence completeness metrics',
      actionId: 'mode_analytics',
    },
  ];

  const reqItems: UnifiedCommandItem[] = requirements.map((r) => ({
    id: `req_${r.id}`,
    group: 'Requirements',
    label: `${r.reqCode} · ${r.title}`,
    subtitle: `${r.reqType} · ${r.priority} · ${r.status}`,
    to: `/engineering?tab=requirements&productId=${encodeURIComponent(r.productId)}`,
    keywords: `${r.reqCode} ${r.title} ${r.reqType} ${r.description}`,
  }));

  const bomItems: UnifiedCommandItem[] = bomNodes.map((b) => ({
    id: `bom_${b.id}`,
    group: 'BOM Nodes',
    label: `${b.partNumber} (${b.revision}) · ${b.name}`,
    subtitle: `${b.nodeType} · ${b.lifecycleState}${b.supplierName ? ` · ${b.supplierName}` : ''}`,
    to: `/engineering?tab=bom&productId=${encodeURIComponent(b.productId)}`,
    keywords: `${b.partNumber} ${b.name} ${b.supplierName || ''} ${b.lifecycleState}`,
  }));

  const ecoItems: UnifiedCommandItem[] = ecos.map((e) => ({
    id: `eco_${e.id}`,
    group: 'Engineering Changes',
    label: `${e.ecoNumber} · ${e.title}`,
    subtitle: `${e.severity} · ${e.status}`,
    to: `/engineering?tab=ecos&productId=${encodeURIComponent(e.productId)}`,
    keywords: `${e.ecoNumber} ${e.title} ${e.reason} ${e.severity}`,
  }));

  const agentItems: UnifiedCommandItem[] = agents.map((ag) => ({
    id: `agent_${ag.id}`,
    group: 'AI Agents',
    label: `${ag.codename} · ${ag.roleTitle}`,
    subtitle: ag.mission,
    to: `/intelligence?tab=agents&agent=${encodeURIComponent(ag.id)}`,
    keywords: `ai agent council ${ag.id} ${ag.codename} ${ag.roleTitle} ${ag.mission} ${ag.allowedTools.join(' ')}`,
  }));

  return [
    ...quickActions,
    ...noticeItems,
    ...productItems,
    ...supplierItems,
    ...evidenceItems,
    ...agentItems,
    ...baseRoutes.map((r) => ({ ...r })),
    ...reqItems,
    ...bomItems,
    ...ecoItems,
  ];
}

export function filterAndRankCommandResults(
  items: UnifiedCommandItem[],
  queryText: string,
  scope: CommandSearchScope = 'all',
  limit = 22,
): UnifiedCommandItem[] {
  const scoped =
    scope === 'notices'
      ? items.filter((item) => item.group === 'Recall Intelligence')
      : scope === 'products'
        ? items.filter((item) => item.group === 'Vault Products')
        : scope === 'suppliers'
          ? items.filter((item) => item.group === 'Suppliers & Brands')
          : scope === 'evidence'
            ? items.filter((item) => item.group === 'Evidence & Passports')
            : scope === 'engineering'
              ? items.filter(
                  (item) =>
                    item.group === 'Requirements' ||
                    item.group === 'BOM Nodes' ||
                    item.group === 'Engineering Changes',
                )
              : scope === 'agents'
                ? items.filter((item) => item.group === 'AI Agents')
                : scope === 'actions'
                  ? items.filter((item) => item.group === 'Quick Actions')
                  : items;

  const q = queryText.trim().toLowerCase();
  if (!q) return scoped.slice(0, limit);

  const terms = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: UnifiedCommandItem; score: number }> = [];

  for (const item of scoped) {
    const labelLow = item.label.toLowerCase();
    const subLow = item.subtitle.toLowerCase();
    const haystack = `${labelLow} ${subLow} ${item.group.toLowerCase()} ${item.keywords.toLowerCase()}`;
    if (!terms.every((t) => haystack.includes(t))) continue;

    let score = 0;
    if (labelLow.startsWith(q)) score += 60;
    else if (labelLow.includes(q)) score += 35;
    if (subLow.includes(q)) score += 15;
    if (item.group === 'Quick Actions' || item.group === 'Vault Products' || item.group === 'Recall Intelligence') {
      score += 10;
    }
    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((entry) => entry.item);
}

export function sanitizeRecentSearches(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 64);
    if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
    seen.add(trimmed.toLowerCase());
    out.push(trimmed);
    if (out.length >= 6) break;
  }
  return out;
}

export function filterProductGalaxyGraph(
  graph: { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] },
  options: {
    products: Product[];
    categoryFilter?: string;
    supplierFilter?: string;
    riskOnly?: boolean;
  },
): { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] } {
  const { products, categoryFilter = 'all', supplierFilter = 'all', riskOnly = false } = options;

  let workingEdges = graph.edges;
  if (riskOnly) {
    workingEdges = workingEdges.filter(
      (e) =>
        e.relation === 'CONFIRMED_MATCH' ||
        e.relation === 'POTENTIAL_MATCH' ||
        e.relation === 'SINGLE_SOURCE',
    );
  }

  const allowedProductIds = new Set<string>();
  const catLow = categoryFilter.trim().toLowerCase();
  const supLow = supplierFilter.trim().toLowerCase();

  const hasProductConstraint = catLow !== 'all' || supLow !== 'all';
  if (hasProductConstraint) {
    for (const p of products) {
      const catOk = catLow === 'all' || p.category.toLowerCase() === catLow;
      const supOk =
        supLow === 'all' ||
        p.brand.toLowerCase() === supLow ||
        (p.manufacturer || '').toLowerCase() === supLow;
      if (catOk && supOk) {
        allowedProductIds.add(`prod:${p.id}`);
      }
    }
  }

  let workingNodeIds: Set<string>;
  if (hasProductConstraint) {
    workingNodeIds = new Set<string>(allowedProductIds);
    // Expand 1 hop from matching products + also include matching brand/supplier nodes
    for (const n of graph.nodes) {
      if (supLow !== 'all' && n.label.toLowerCase() === supLow) {
        workingNodeIds.add(n.id);
      }
    }
    for (const edge of workingEdges) {
      if (workingNodeIds.has(edge.source)) workingNodeIds.add(edge.target);
      if (workingNodeIds.has(edge.target)) workingNodeIds.add(edge.source);
    }
  } else if (riskOnly) {
    workingNodeIds = new Set<string>();
    for (const edge of workingEdges) {
      workingNodeIds.add(edge.source);
      workingNodeIds.add(edge.target);
    }
  } else {
    return graph;
  }

  const nodes = graph.nodes.filter((n) => workingNodeIds.has(n.id));
  const finalIds = new Set(nodes.map((n) => n.id));
  const edges = workingEdges.filter((e) => finalIds.has(e.source) && finalIds.has(e.target));
  return { nodes, edges };
}
