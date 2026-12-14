import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DASHBOARD_PREFS,
  DEFAULT_DASHBOARD_SECTION_ORDER,
  DEFAULT_ENVIRONMENT_CONFIG,
  ENVIRONMENT_PRESETS,
  SPATIAL_ENVIRONMENTS,
  buildKnowledgeGalaxyLayout,
  buildOrbitalPortfolioNodes,
  computePortfolioCompleteness,
  computeSafetyDistribution,
  computeWarrantyWindowStats,
  resolveDashboardSectionOrder,
  resolveReactorTelemetryState,
  resolveSpatialEnvironment,
  resolveVisualQuality,
  sanitizeDashboardPrefs,
  sanitizeEnvironmentConfig,
  sortVaultProducts,
} from './omegaVisuals';
import {
  createDemoBomNodes,
  createDemoCyberPassports,
  createDemoEvidenceRecords,
  createDemoMaterials,
  createDemoProducts,
  SEED_RECALL_NOTICES,
  SEED_REGULATORY_DOCUMENTS,
} from './seedData';
import { buildProductKnowledgeGraph } from './lifecycle';
import type { ProductLifecycleEvent } from '../types/tracenest';

test('computePortfolioCompleteness accurately measures recorded product identifiers', () => {
  const empty = computePortfolioCompleteness([]);
  assert.equal(empty.totalProducts, 0);
  assert.equal(empty.overallScorePct, 0);

  const demo = createDemoProducts('demo_test');
  const report = computePortfolioCompleteness(demo);
  assert.equal(report.totalProducts, demo.length);
  assert.ok(report.overallScorePct > 0 && report.overallScorePct <= 100);
  assert.equal(
    report.categoryBreakdown.reduce((sum, item) => sum + item.count, 0),
    demo.length,
  );
});

test('computeSafetyDistribution accurately buckets confirmed, potential, and clear items', () => {
  const demo = createDemoProducts('demo_test');
  const dist = computeSafetyDistribution(demo);
  assert.equal(dist.total, demo.length);
  assert.equal(dist.confirmedCount + dist.potentialCount + dist.clearCount, demo.length);
  assert.ok(dist.confirmedCount >= 1);
});

test('buildOrbitalPortfolioNodes maps real products onto bounded orbital geometry with status color', () => {
  const demo = createDemoProducts('demo_test');
  const orbital = buildOrbitalPortfolioNodes(demo);
  assert.equal(orbital.length, Math.min(12, demo.length));
  const confirmed = orbital.find((n) => n.matchStatus === 'confirmed_match');
  assert.ok(confirmed);
  assert.equal(confirmed.accentCss, '#F87171');
  assert.ok(orbital.every((n) => n.orbitRadius > 1 && n.orbitRadius < 3));
});

test('buildKnowledgeGalaxyLayout generates valid 3D coordinates across all 6 graph layout modes', () => {
  const demo = createDemoProducts('demo_test');
  const notices = SEED_RECALL_NOTICES.filter((n) => n.status === 'published');
  const graph = buildProductKnowledgeGraph(demo, notices);

  for (const mode of ['orbital', 'radial', 'hierarchical', 'cluster', 'force', 'layered'] as const) {
    const galaxy = buildKnowledgeGalaxyLayout(graph, 'all', '', mode);
    assert.equal(galaxy.nodes.length, graph.nodes.length);
    assert.equal(galaxy.edges.length, graph.edges.length);
    assert.ok(
      galaxy.nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z)),
      `Expected finite coordinates for mode ${mode}`,
    );
  }

  const hierGalaxy = buildKnowledgeGalaxyLayout(graph, 'all', '', 'hierarchical');
  const productNode = hierGalaxy.nodes.find((n) => n.type === 'product');
  const authorityNode = hierGalaxy.nodes.find((n) => n.type === 'authority');
  if (productNode && authorityNode) {
    assert.ok(productNode.x < authorityNode.x);
  }

  const layeredGalaxy = buildKnowledgeGalaxyLayout(graph, 'all', '', 'layered');
  const layeredProd = layeredGalaxy.nodes.find((n) => n.type === 'product');
  const layeredAuth = layeredGalaxy.nodes.find((n) => n.type === 'authority');
  if (layeredProd && layeredAuth) {
    assert.ok(layeredAuth.y > layeredProd.y);
  }

  const onlyProducts = buildKnowledgeGalaxyLayout(graph, 'product', '');
  assert.ok(onlyProducts.nodes.every((n) => n.type === 'product'));
  assert.equal(onlyProducts.edges.length, 0);

  const searchMatches = buildKnowledgeGalaxyLayout(graph, 'all', 'VoltaGrid');
  assert.ok(searchMatches.nodes.some((n) => n.label.includes('VoltaGrid')));
});

test('resolveVisualQuality defaults to balanced and adapts smoothly under CPU, software GL, or reduced motion constraints', () => {
  const defaultBudget = resolveVisualQuality({});
  assert.equal(defaultBudget.resolvedQuality, 'balanced');
  assert.equal(defaultBudget.targetFps, 30);

  const i5Balanced = resolveVisualQuality({
    preference: 'auto',
    hardwareConcurrency: 8,
    viewportWidth: 1440,
    reducedMotion: false,
    isSoftwareGl: false,
  });
  assert.equal(i5Balanced.resolvedQuality, 'balanced');

  const fullBudget = resolveVisualQuality({
    preference: 'auto',
    hardwareConcurrency: 12,
    viewportWidth: 1440,
    reducedMotion: false,
    isSoftwareGl: false,
  });
  assert.equal(fullBudget.resolvedQuality, 'full');
  assert.ok(fullBudget.enableAuroraWaves);
  assert.ok(fullBudget.enableTopographicField);
  assert.ok(fullBudget.enableNebulaClouds);

  const lowPowerSoftware = resolveVisualQuality({
    preference: 'auto',
    hardwareConcurrency: 8,
    viewportWidth: 1440,
    reducedMotion: false,
    isSoftwareGl: true,
  });
  assert.equal(lowPowerSoftware.resolvedQuality, 'low_power');
  assert.equal(lowPowerSoftware.enableAuroraWaves, false);
  assert.equal(lowPowerSoftware.enableTopographicField, false);
  assert.equal(lowPowerSoftware.enableNebulaClouds, false);

  const reducedBudget = resolveVisualQuality({
    preference: 'full',
    reducedMotion: true,
  });
  assert.equal(reducedBudget.resolvedQuality, 'low_power');
  assert.equal(reducedBudget.targetFps, 0);

  assert.equal(Object.keys(ENVIRONMENT_PRESETS).length, 8);
  assert.ok(ENVIRONMENT_PRESETS.nebula_ascendant);
  assert.ok(ENVIRONMENT_PRESETS.cosmos);
  assert.ok(ENVIRONMENT_PRESETS.focus_silence);
  assert.ok(ENVIRONMENT_PRESETS.minimal);

  const scaledBudget = resolveVisualQuality({
    preference: 'full',
    particleDensityPct: 0,
    showGrid: false,
  });
  assert.equal(scaledBudget.particleCount, 0);
  assert.equal(scaledBudget.enablePerspectiveGrid, false);

  const sanitizedEnv = sanitizeEnvironmentConfig({
    particleDensityPct: 140,
    lightIntensityPct: -10,
    surfaceStyle: 'frosted_graphite',
    showGrid: false,
  });
  assert.equal(sanitizedEnv.particleDensityPct, 100);
  assert.equal(sanitizedEnv.lightIntensityPct, 0);
  assert.equal(sanitizedEnv.surfaceStyle, 'frosted_graphite');
  assert.equal(sanitizedEnv.showGrid, false);
  assert.equal(sanitizedEnv.animationSpeedPct, DEFAULT_ENVIRONMENT_CONFIG.animationSpeedPct);
});

test('computeWarrantyWindowStats classifies active, expiring soon, expired, and missing dates', () => {
  const baseNow = Date.parse('2026-06-01T00:00:00Z');
  const demo = createDemoProducts('demo_test');
  const sample = demo.slice(0, 4);
  sample[0] = { ...sample[0], warrantyExpiryDate: '2026-05-01' }; // expired
  sample[1] = { ...sample[1], warrantyExpiryDate: '2026-06-15' }; // expiring within 30d
  sample[2] = { ...sample[2], warrantyExpiryDate: '2027-08-01' }; // active
  sample[3] = { ...sample[3], warrantyExpiryDate: '' }; // missing

  const stats = computeWarrantyWindowStats(sample, 30, baseNow);
  assert.equal(stats.totalProducts, 4);
  assert.equal(stats.expiredCount, 1);
  assert.equal(stats.expiringSoonCount, 1);
  assert.equal(stats.activeCount, 1);
  assert.equal(stats.missingCount, 1);
  assert.equal(stats.coveredSharePct, 50);
});

test('SPATIAL_ENVIRONMENTS covers 10 workspaces and resolves active route reliably', () => {
  assert.equal(SPATIAL_ENVIRONMENTS.length, 10);
  const codes = new Set(SPATIAL_ENVIRONMENTS.map((e) => e.code));
  assert.equal(codes.size, 10);
  assert.equal(resolveSpatialEnvironment('/supply-chain').id, 'supply_chain_galaxy');
  assert.equal(resolveSpatialEnvironment('/insights').id, 'quantum_graph');
  assert.equal(resolveSpatialEnvironment('/vault/prod_demo_kettle').id, 'product_atlas');
});

test('sanitizeDashboardPrefs and sortVaultProducts behave deterministically', () => {
  const clean = sanitizeDashboardPrefs({
    density: 'compact',
    showNoticeFeed: false,
    leftPanelCollapsed: true,
    rightPanelCollapsed: 'invalid',
    sectionOrder: ['analytics', 'invalid_zone', 'grounded_ai'],
    badField: 123,
  });
  assert.equal(clean.density, 'compact');
  assert.equal(clean.showNoticeFeed, false);
  assert.equal(clean.leftPanelCollapsed, true);
  assert.equal(clean.rightPanelCollapsed, false);
  assert.equal(clean.showHeroReactor, DEFAULT_DASHBOARD_PREFS.showHeroReactor);
  assert.equal(clean.sectionOrder.length, DEFAULT_DASHBOARD_SECTION_ORDER.length);
  assert.equal(clean.sectionOrder[0], 'analytics');
  assert.equal(clean.sectionOrder[1], 'grounded_ai');

  assert.equal(resolveDashboardSectionOrder('analytics')[0], 'analytics');
  assert.equal(resolveDashboardSectionOrder('executive')[0], 'grounded_ai');
  assert.equal(resolveDashboardSectionOrder('investigation')[0], 'activity_feeds');
  assert.deepEqual(
    resolveDashboardSectionOrder('command', ['executive_reports', 'quick_actions']),
    ['executive_reports', 'quick_actions', 'grounded_ai', 'analytics', 'quality_warranty', 'activity_feeds'],
  );

  const demo = createDemoProducts('demo_test');
  const bySeverity = sortVaultProducts(demo, 'severity');
  assert.equal(bySeverity[0].highestMatchStatus, 'confirmed_match');
  const byName = sortVaultProducts(demo, 'name_asc');
  assert.ok(byName[0].name.localeCompare(byName[1].name) <= 0);
});

test('buildKnowledgeGalaxyLayout supports all 13 V12 ontology node types across all 6 modes', () => {
  const demo = createDemoProducts('demo_test');
  const notices = SEED_RECALL_NOTICES.filter((n) => n.status === 'published');
  const bomNodes = createDemoBomNodes('demo_test');
  const materials = createDemoMaterials('demo_test');
  const evidenceRecords = createDemoEvidenceRecords('demo_test');
  const cyberPassports = createDemoCyberPassports('demo_test');
  const lifecycleEvents: ProductLifecycleEvent[] = [
    {
      id: 'evt_demo_1',
      ownerId: 'demo_test',
      productId: demo[0].id,
      stage: 'PURCHASE',
      title: 'Vault Registration',
      description: 'Initial registration',
      eventDate: '2026-01-10',
      provenance: 'user_submitted_information',
      createdAt: '2026-01-10T00:00:00Z',
    },
    {
      id: 'evt_demo_2',
      ownerId: 'demo_test',
      productId: demo[0].id,
      stage: 'REPAIR',
      title: 'Thermal Inspection',
      description: 'Checked assembly',
      eventDate: '2026-06-15',
      provenance: 'user_submitted_information',
      providerName: 'Authorized Hub',
      createdAt: '2026-06-15T00:00:00Z',
    },
  ];
  const graph = buildProductKnowledgeGraph(demo, notices, {
    bomNodes,
    materials,
    evidenceRecords,
    cyberPassports,
    lifecycleEvents,
    regulatoryDocuments: SEED_REGULATORY_DOCUMENTS,
  });

  assert.ok(graph.nodes.some((n) => n.type === 'component'));
  assert.ok(graph.nodes.some((n) => n.type === 'supplier'));
  assert.ok(graph.nodes.some((n) => n.type === 'material'));
  assert.ok(graph.nodes.some((n) => n.type === 'evidence'));
  assert.ok(graph.nodes.some((n) => n.type === 'passport'));
  assert.ok(graph.nodes.some((n) => n.type === 'regulation'));
  assert.ok(graph.nodes.some((n) => n.type === 'maintenance' || n.type === 'lifecycle'));

  for (const mode of ['orbital', 'radial', 'hierarchical', 'cluster', 'force', 'layered'] as const) {
    const galaxy = buildKnowledgeGalaxyLayout(graph, 'all', '', mode);
    assert.equal(galaxy.nodes.length, graph.nodes.length);
    assert.ok(
      galaxy.nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z)),
      `Expected finite coordinates with extended ontology in mode ${mode}`,
    );
  }
});

test('resolveReactorTelemetryState maps recalls, sync, warnings, and manual overrides cleanly', () => {
  const demo = createDemoProducts('demo_test');
  const withConfirmed = resolveReactorTelemetryState({ products: demo });
  assert.equal(withConfirmed.state, 'critical_alert');

  const safeProducts = demo.map((p) => ({ ...p, highestMatchStatus: 'no_match' as const }));
  assert.equal(resolveReactorTelemetryState({ products: safeProducts, isSyncing: true }).state, 'syncing');
  assert.equal(
    resolveReactorTelemetryState({ products: safeProducts, overdueMaintenanceCount: 2 }).state,
    'warning',
  );
  assert.equal(resolveReactorTelemetryState({ products: safeProducts }).state, 'success');
  assert.equal(resolveReactorTelemetryState({ products: [] }).state, 'idle');
  assert.equal(
    resolveReactorTelemetryState({ products: demo, preferredOverride: 'ai_analysis' }).state,
    'ai_analysis',
  );
});


