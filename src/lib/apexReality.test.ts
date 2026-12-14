import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APEX_BACKGROUND_MODES,
  buildCommandSearchIndex,
  buildUnifiedIntelligenceFeed,
  computeGalaxyCameraBookmarkTarget,
  computeNexusOverviewMetrics,
  describeGraphEdgeRelation,
  filterAndRankCommandResults,
  filterProductGalaxyGraph,
  GALAXY_CAMERA_BOOKMARKS,
  GALAXY_FOCUS_PRESETS,
  normalizeEnvironmentPreset,
  normalizeWorkspaceMode,
  resolveTrayEntityFromGalaxyNode,
  sanitizeRecentSearches,
  traceGalaxyNeighborhoodPath,
  WORKSPACE_MODE_SPECS,
} from './apexReality';
import { buildProductKnowledgeGraph } from './lifecycle';
import {
  createDemoBomNodes,
  createDemoEvidenceRecords,
  createDemoProducts,
  SEED_RECALL_NOTICES,
} from './seedData';
import type { NotificationItem, ProductLifecycleEvent } from '../types/tracenest';

test('APEX_BACKGROUND_MODES defines 8 modes and normalizes environment presets cleanly', () => {
  assert.equal(APEX_BACKGROUND_MODES.length, 8);
  assert.equal(normalizeEnvironmentPreset('nebula_ascendant'), 'nebula_ascendant');
  assert.equal(normalizeEnvironmentPreset('nebula'), 'nebula_ascendant');
  assert.equal(normalizeEnvironmentPreset('aurora'), 'aurora');
  assert.equal(normalizeEnvironmentPreset('cosmos'), 'cosmos');
  assert.equal(normalizeEnvironmentPreset('quantum'), 'quantum');
  assert.equal(normalizeEnvironmentPreset('obsidian'), 'obsidian');
  assert.equal(normalizeEnvironmentPreset('engineering'), 'engineering');
  assert.equal(normalizeEnvironmentPreset('minimal'), 'minimal');
  assert.equal(normalizeEnvironmentPreset('focus_silence'), 'focus_silence');
  assert.equal(normalizeEnvironmentPreset('unknown'), 'nebula_ascendant');
});

test('computeNexusOverviewMetrics computes all 8 real-data overview KPIs accurately', () => {
  const baseNow = Date.parse('2026-06-15T12:00:00Z');
  const demo = createDemoProducts('demo_owner');
  demo[0] = { ...demo[0], warrantyExpiryDate: '2026-06-25' }; // within 30d window
  const notices = SEED_RECALL_NOTICES;
  const evidence = createDemoEvidenceRecords('demo_owner');
  const notifications: NotificationItem[] = [
    {
      id: 'notif_1',
      ownerId: 'demo_owner',
      productId: demo[0].id,
      noticeId: notices[0].id,
      dedupeKey: 'k1',
      matchStatus: 'confirmed_match',
      title: 'Confirmed Recall',
      message: 'Matched serial range',
      deliveryChannel: 'in_app',
      deliveryStatus: 'delivered',
      isRead: false,
      createdAt: '2026-06-10T10:00:00Z',
      updatedAt: '2026-06-10T10:00:00Z',
    },
  ];
  const lifecycleEvents: ProductLifecycleEvent[] = [
    {
      id: 'evt_1',
      ownerId: 'demo_owner',
      productId: demo[0].id,
      stage: 'MAINTENANCE',
      title: 'Filter Check',
      description: 'Checked intake',
      eventDate: '2026-06-12',
      provenance: 'user_submitted_information',
      createdAt: '2026-06-12T00:00:00Z',
    },
  ];

  const metrics = computeNexusOverviewMetrics({
    products: demo,
    notices,
    evidenceRecords: evidence,
    notifications,
    lifecycleEvents,
    reminderDays: 30,
    nowMs: baseNow,
  });

  assert.equal(metrics.registeredProducts, demo.length);
  assert.ok(metrics.confirmedMatches >= 1);
  assert.equal(metrics.publishedNotices, notices.filter((n) => n.status === 'published').length);
  assert.equal(metrics.evidenceRecords, evidence.length);
  assert.ok(metrics.warrantyReminders >= 1);
  assert.ok(metrics.attentionNeededCount >= metrics.confirmedMatches);
  assert.ok(metrics.recentUpdatesCount >= 2);
});

test('buildUnifiedIntelligenceFeed merges alerts, notices, lifecycle, warranty, and evidence chronologically', () => {
  const baseNow = Date.parse('2099-06-15T12:00:00Z');
  const demo = createDemoProducts('demo_owner');
  demo[1] = { ...demo[1], warrantyExpiryDate: '2099-06-22', updatedAt: '2099-06-14T10:00:00Z' };
  const notices = SEED_RECALL_NOTICES;
  const evidence = createDemoEvidenceRecords('demo_owner');
  const notifications: NotificationItem[] = [
    {
      id: 'notif_recent',
      ownerId: 'demo_owner',
      productId: demo[0].id,
      noticeId: notices[0].id,
      dedupeKey: 'k2',
      matchStatus: 'confirmed_match',
      title: 'Latest Safety Alert',
      message: 'Confirm label immediately',
      deliveryChannel: 'in_app',
      deliveryStatus: 'delivered',
      isRead: false,
      createdAt: '2099-06-15T09:00:00Z',
      updatedAt: '2099-06-15T09:00:00Z',
    },
  ];

  const feed = buildUnifiedIntelligenceFeed({
    products: demo,
    notices,
    notifications,
    evidenceRecords: evidence,
    nowMs: baseNow,
    limit: 8,
  });

  assert.equal(feed.length, 8);
  assert.equal(feed[0].id, 'notif:notif_recent');
  assert.equal(feed[0].severity, 'critical');
  assert.ok(feed.some((item) => item.kind === 'warranty'));
  assert.ok(feed.some((item) => item.kind === 'notice'));
});

test('buildCommandSearchIndex and filterAndRankCommandResults index suppliers, evidence, and actions', () => {
  const demo = createDemoProducts('demo_owner');
  const notices = SEED_RECALL_NOTICES.filter((n) => n.status === 'published');
  const evidence = createDemoEvidenceRecords('demo_owner');
  const bomNodes = createDemoBomNodes('demo_owner');

  const index = buildCommandSearchIndex({
    products: demo,
    notices,
    evidenceRecords: evidence,
    bomNodes,
  });

  const suppliers = filterAndRankCommandResults(index, '', 'suppliers');
  assert.ok(suppliers.length > 0);
  const actions = filterAndRankCommandResults(index, 'galaxy', 'actions');
  assert.equal(actions[0]?.actionId, 'open_3d_galaxy');

  const evidenceMatches = filterAndRankCommandResults(index, evidence[0].title.split(' ')[0], 'evidence');
  assert.ok(evidenceMatches.length >= 1);

  const sanitized = sanitizeRecentSearches(['  VoltaGrid  ', 'voltagrid', '', 'BIS-2025']);
  assert.deepEqual(sanitized, ['VoltaGrid', 'BIS-2025']);
});

test('filterProductGalaxyGraph narrows graph by category, supplier, and risk-only relations', () => {
  const demo = createDemoProducts('demo_owner');
  const notices = SEED_RECALL_NOTICES.filter((n) => n.status === 'published');
  const graph = buildProductKnowledgeGraph(demo, notices);

  const riskOnly = filterProductGalaxyGraph(graph, {
    products: demo,
    riskOnly: true,
  });
  assert.ok(
    riskOnly.edges.every(
      (e) =>
        e.relation === 'CONFIRMED_MATCH' ||
        e.relation === 'POTENTIAL_MATCH' ||
        e.relation === 'SINGLE_SOURCE',
    ),
  );
  assert.ok(riskOnly.nodes.length <= graph.nodes.length);

  const firstCategory = demo[0].category;
  const byCategory = filterProductGalaxyGraph(graph, {
    products: demo,
    categoryFilter: firstCategory,
  });
  assert.ok(byCategory.nodes.some((n) => n.id === `prod:${demo[0].id}`));
  assert.ok(byCategory.nodes.length <= graph.nodes.length);
});

test('workspace modes, galaxy focus presets, and edge relation provenance labels resolve reliably', () => {
  assert.equal(WORKSPACE_MODE_SPECS.length, 6);
  assert.equal(normalizeWorkspaceMode('executive'), 'executive');
  assert.equal(normalizeWorkspaceMode('focus'), 'focus');
  assert.equal(normalizeWorkspaceMode('investigation'), 'investigation');
  assert.equal(normalizeWorkspaceMode('spatial'), 'spatial');
  assert.equal(normalizeWorkspaceMode('analytics'), 'analytics');
  assert.equal(normalizeWorkspaceMode('visualization'), 'spatial');
  assert.equal(normalizeWorkspaceMode('invalid'), 'command');

  assert.equal(GALAXY_FOCUS_PRESETS.length, 7);
  assert.ok(GALAXY_FOCUS_PRESETS.some((p) => p.id === 'component_focus' && p.nodeTypes.includes('component')));
  assert.ok(GALAXY_FOCUS_PRESETS.some((p) => p.id === 'lifecycle_focus' && p.nodeTypes.includes('lifecycle')));
  assert.ok(GALAXY_FOCUS_PRESETS.some((p) => p.id === 'safety_focus' && p.nodeTypes.includes('notice')));

  assert.equal(GALAXY_CAMERA_BOOKMARKS.length, 4);
  const camTarget = computeGalaxyCameraBookmarkTarget(
    [
      { type: 'notice', x: 2, y: 1, z: -2 },
      { type: 'notice', x: 4, y: 3, z: -4 },
    ],
    'safety_cluster',
    'orbital',
  );
  assert.deepEqual(camTarget.target, [3, 2, -3]);

  const traced = traceGalaxyNeighborhoodPath(
    [
      { id: 'e1', source: 'prod:a', target: 'sup:b', relation: 'SUPPLIED_BY' },
      { id: 'e2', source: 'sup:b', target: 'notice:c', relation: 'POTENTIAL_MATCH' },
    ],
    'prod:a',
    2,
  );
  assert.deepEqual(traced.nodeIds, ['prod:a', 'sup:b', 'notice:c']);
  assert.deepEqual(traced.edgeIds, ['e1', 'e2']);

  const trayEntity = resolveTrayEntityFromGalaxyNode({
    id: 'prod:demo_1',
    type: 'product',
    label: 'Kettle Pro',
    sublabel: 'Acme',
  });
  assert.equal(trayEntity.id, 'demo_1');
  assert.equal(trayEntity.kind, 'product');
  assert.equal(trayEntity.to, '/vault/demo_1');

  const confirmedDesc = describeGraphEdgeRelation('CONFIRMED_MATCH');
  assert.match(confirmedDesc.title, /Confirmed Recall Match/);
  const customDesc = describeGraphEdgeRelation('CUSTOM_LINK');
  assert.equal(customDesc.title, 'CUSTOM LINK');
});

