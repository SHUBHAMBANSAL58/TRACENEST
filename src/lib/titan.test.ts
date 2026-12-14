import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBomTree,
  buildDigitalThreadGraph,
  computeDigitalThreadImpact,
  generateSelfContainedHtmlDossier,
} from './titan';
import type {
  BomNode,
  CyberPassport,
  Product,
  ProductMatch,
  ProductRequirement,
  RecallNotice,
  RegulatoryDocument,
} from '../types/tracenest';

const demoProduct: Product = {
  id: 'prod_1',
  ownerId: 'user_1',
  name: 'Aera Pure Purifier <script>alert(1)</script>',
  brand: 'AeraHome',
  manufacturer: 'AeraHome Appliances',
  category: 'Electrical appliances',
  modelNumber: 'AH-H13-300',
  batchNumber: 'AH-2026-B4',
  alertSubscription: true,
  highestMatchStatus: 'potential_match',
  createdAt: '2026-01-20T00:00:00.000Z',
  updatedAt: '2026-01-20T00:00:00.000Z',
};

const sampleBom: BomNode[] = [
  {
    id: 'bom_root',
    ownerId: 'user_1',
    productId: 'prod_1',
    partNumber: 'ASM-100',
    revision: 'R2',
    name: 'Top Assembly',
    nodeType: 'assembly',
    quantity: 1,
    unit: 'ea',
    lifecycleState: 'active',
    createdAt: '2026-01-20T00:00:00.000Z',
    updatedAt: '2026-01-20T00:00:00.000Z',
  },
  {
    id: 'bom_pcb',
    ownerId: 'user_1',
    productId: 'prod_1',
    parentId: 'bom_root',
    partNumber: 'SUB-200',
    revision: 'R1',
    name: 'Wi-Fi Control Board',
    nodeType: 'subassembly',
    quantity: 1,
    unit: 'ea',
    lifecycleState: 'active',
    createdAt: '2026-01-20T00:00:00.000Z',
    updatedAt: '2026-01-20T00:00:00.000Z',
  },
  {
    id: 'bom_mcu',
    ownerId: 'user_1',
    productId: 'prod_1',
    parentId: 'bom_pcb',
    partNumber: 'CMP-301',
    revision: 'B',
    name: 'ESP32-S3 MCU',
    nodeType: 'component',
    quantity: 1,
    unit: 'ea',
    supplierName: 'Espressif',
    lifecycleState: 'single_source_risk',
    cyberComponentId: 'cdx_1_freertos',
    createdAt: '2026-01-20T00:00:00.000Z',
    updatedAt: '2026-01-20T00:00:00.000Z',
  },
];

const sampleReqs: ProductRequirement[] = [
  {
    id: 'req_1',
    ownerId: 'user_1',
    productId: 'prod_1',
    reqCode: 'REQ-CYB-01',
    title: 'Signed OTA firmware & SBOM disclosure',
    description: 'Maintain signed boot and CycloneDX SBOM.',
    reqType: 'cyber',
    status: 'approved',
    priority: 'critical',
    linkedRegDocId: 'reg_1',
    linkedBomIds: ['bom_mcu'],
    provenance: 'user_submitted_information',
    createdAt: '2026-01-20T00:00:00.000Z',
    updatedAt: '2026-01-20T00:00:00.000Z',
  },
];

const sampleCyber: CyberPassport[] = [
  {
    id: 'cyber_1',
    ownerId: 'user_1',
    productId: 'prod_1',
    productName: demoProduct.name,
    brand: 'AeraHome',
    firmwareVersion: '2.4.1',
    sbomFormat: 'cyclonedx_json',
    components: [{ id: 'cdx_1_freertos', name: 'FreeRTOS-Kernel', version: '10.5.1', sourceType: 'cyclonedx_json' }],
    dependencies: [],
    advisories: [],
    updateHistory: [],
    reviewStatus: 'verified',
    provenance: 'user_submitted_information',
    createdAt: '2026-01-20T00:00:00.000Z',
    updatedAt: '2026-01-20T00:00:00.000Z',
  },
];

const sampleRegs: RegulatoryDocument[] = [
  {
    id: 'reg_1',
    regCode: 'REG-EU-CRA-2024',
    title: 'EU CRA',
    sourceId: 'src_1',
    sourceName: 'EU',
    jurisdiction: 'EU',
    applicableCategories: ['Electrical appliances'],
    status: 'approved',
    currentVersion: 'v2.0',
    versions: [],
    updatedAt: '2026-01-20T00:00:00.000Z',
    createdAt: '2026-01-20T00:00:00.000Z',
  },
];

const sampleNotices: RecallNotice[] = [
  {
    id: 'notice_1',
    noticeCode: 'RCN-1',
    title: 'Cord Strain Relief Check',
    productName: 'Purifier',
    brand: 'AeraHome',
    category: 'Electrical appliances',
    affectedModels: ['AH-H13-300'],
    affectedBatches: [],
    affectedSerialRanges: [],
    issuingAuthority: 'BIS',
    publicationDate: '2026-10-01',
    sourceUrl: 'https://www.bis.gov.in/',
    officialDescription: 'Inspection advisory.',
    recommendedAction: 'Inspect cord.',
    status: 'published',
    verificationStatus: 'verified',
    isSeedData: true,
    createdByUid: 'admin',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  },
];

const sampleMatches: ProductMatch[] = [
  {
    id: 'm_1',
    ownerId: 'user_1',
    productId: 'prod_1',
    noticeId: 'notice_1',
    matchStatus: 'potential_match',
    matchingRule: 'Model Match',
    matchingIdentifiers: ['AH-H13-300'],
    evidence: 'Model matched.',
    algorithmVersion: '1.0',
    evaluatedAt: '2026-10-02T00:00:00.000Z',
  },
];

test('buildBomTree builds multi-level hierarchy and prevents cyclic infinite recursion', () => {
  const tree = buildBomTree(sampleBom, 'prod_1');
  assert.equal(tree.totalNodes, 3);
  assert.equal(tree.maxDepth, 2);
  assert.equal(tree.singleSourceCount, 1);
  assert.equal(tree.cyberLinkedCount, 1);
  assert.equal(tree.roots[0].children[0].children[0].partNumber, 'CMP-301');

  // Cycle test: A -> B -> A
  const cyclic: BomNode[] = [
    { ...sampleBom[0], id: 'a', parentId: 'b' },
    { ...sampleBom[1], id: 'b', parentId: 'a' },
  ];
  const cyclicTree = buildBomTree(cyclic, 'prod_1');
  assert.equal(cyclicTree.totalNodes, 2);
  assert.ok(cyclicTree.roots.length >= 1);
});

test('computeDigitalThreadImpact traverses parent/child BOMs, requirements, cyber SBOM, and regulations', () => {
  const impact = computeDigitalThreadImpact({
    targetBomIds: ['bom_pcb'],
    targetRequirementIds: [],
    bomNodes: sampleBom,
    requirements: sampleReqs,
    products: [demoProduct],
    cyberPassports: sampleCyber,
    regulatoryDocuments: sampleRegs,
    matches: sampleMatches,
  });

  // Should include bom_pcb, child bom_mcu, and upstream parent bom_root
  assert.equal(impact.impactedBomNodes.length, 3);
  assert.equal(impact.impactedRequirements.length, 1);
  assert.equal(impact.impactedProducts.length, 1);
  assert.equal(impact.impactedCyberPassports.length, 1);
  assert.equal(impact.impactedRegulations.length, 1);
  assert.equal(impact.activeSafetyMatches.length, 1);
});

test('buildDigitalThreadGraph emits layered coordinates and lineage edges', () => {
  const graph = buildDigitalThreadGraph({
    productId: 'prod_1',
    products: [demoProduct],
    requirements: sampleReqs,
    bomNodes: sampleBom,
    cyberPassports: sampleCyber,
    regulatoryDocuments: sampleRegs,
    matches: sampleMatches,
    notices: sampleNotices,
  });

  assert.ok(graph.nodes.some((n) => n.layer === 'regulation'));
  assert.ok(graph.nodes.some((n) => n.layer === 'requirement'));
  assert.ok(graph.nodes.some((n) => n.layer === 'bom'));
  assert.ok(graph.nodes.some((n) => n.layer === 'cyber'));
  assert.ok(graph.nodes.some((n) => n.layer === 'product'));
  assert.ok(graph.nodes.some((n) => n.layer === 'recall'));
  assert.ok(graph.edges.some((e) => e.relation === 'mandates'));
  assert.ok(graph.edges.some((e) => e.relation === 'verifies'));
});

test('generateSelfContainedHtmlDossier escapes XSS payloads and omits external dependencies', () => {
  const html = generateSelfContainedHtmlDossier({
    product: demoProduct,
    cyberPassport: sampleCyber[0],
    requirements: sampleReqs,
    bomNodes: sampleBom,
    ecos: [],
    events: [],
    matches: sampleMatches,
    notices: sampleNotices,
  });

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('cdn.jsdelivr.net'));
  assert.ok(html.includes('FreeRTOS-Kernel'));
  assert.ok(html.includes('REQ-CYB-01'));
});
