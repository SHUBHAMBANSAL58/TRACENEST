import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProductKnowledgeGraph,
  buildPublicPassportPayload,
  evaluateTrustScan,
  evaluateWarrantyStatus,
  findShortestKnowledgePath,
} from './lifecycle';
import {
  SEED_OFFICIAL_SOURCES,
  SEED_RECALL_NOTICES,
  SEED_REGULATORY_DOCUMENTS,
  createDemoBomNodes,
  createDemoCyberPassports,
  createDemoEvidenceRecords,
  createDemoMaterials,
} from './seedData';
import type { Product } from '../types/tracenest';

const sampleProduct: Product = {
  id: 'prod_test_1',
  ownerId: 'usr_owner_1',
  name: 'Precision Pour Electric Kettle 1.0L',
  brand: 'AromaCraft',
  manufacturer: 'AromaCraft Home Appliances Pvt. Ltd.',
  category: 'Electrical appliances',
  collectionName: 'Kitchen',
  roomLocation: 'Kitchen Countertop',
  barcode: '8901234560012',
  modelNumber: 'AC-EK100',
  serialNumber: 'SECRET-SERIAL-9988',
  batchNumber: 'BATCH-2025-K09',
  lotNumber: 'BATCH-2025-K09',
  purchaseDate: '2025-10-12',
  purchasePrice: '3499',
  currency: 'INR',
  seller: 'Private Seller Pvt Ltd',
  warrantyProvider: 'AromaCraft Care',
  warrantyExpiryDate: '2026-12-20',
  notes: 'Private receipt notes',
  alertSubscription: true,
  highestMatchStatus: 'confirmed_match',
  createdAt: '2025-10-12T00:00:00.000Z',
  updatedAt: '2026-12-05T00:00:00.000Z',
};

test('evaluateWarrantyStatus distinguishes active, expiring_soon, expired, and unrecorded', () => {
  assert.equal(evaluateWarrantyStatus(undefined, 30, '2026-12-05').status, 'unrecorded');
  assert.equal(evaluateWarrantyStatus('2026-12-01', 30, '2026-12-05').status, 'expired');
  assert.equal(evaluateWarrantyStatus('2026-12-20', 30, '2026-12-05').status, 'expiring_soon');
  assert.equal(evaluateWarrantyStatus('2027-06-01', 30, '2026-12-05').status, 'active');
});

test('buildPublicPassportPayload strictly withholds private serial numbers, seller, purchasePrice, and notes', () => {
  const publicView = buildPublicPassportPayload(sampleProduct, 'share_abc123', {
    showModelNumber: true,
    showBatchNumber: false,
    showWarrantyStatus: true,
    showSafetyStatus: true,
    showCategoryAndRoom: true,
  });

  const serialized = JSON.stringify(publicView);
  assert.equal(serialized.includes('SECRET-SERIAL-9988'), false);
  assert.equal(serialized.includes('Private Seller Pvt Ltd'), false);
  assert.equal(serialized.includes('3499'), false);
  assert.equal(serialized.includes('Private receipt notes'), false);
  assert.equal(publicView.modelNumber, 'AC-EK100');
  assert.equal(publicView.batchNumber, undefined);
  assert.equal(publicView.collectionName, 'Kitchen');
  assert.equal(publicView.highestMatchStatus, 'confirmed_match');
});

test('evaluateTrustScan identifies verified matches and explicitly discloses missing pre-purchase identifiers', () => {
  const report = evaluateTrustScan(
    {
      productName: 'Volta Slim 10000mAh Power Bank',
      brand: 'VoltaGrid',
      modelNumber: 'VG-10K-SLIM',
    },
    SEED_RECALL_NOTICES,
    SEED_OFFICIAL_SOURCES,
  );

  assert.equal(report.matchedNotices.length, 1);
  assert.equal(report.matchedNotices[0].match.matchStatus, 'potential_match');
  assert.ok(report.missingInformation.some((item) => item.includes('Batch or lot code')));
  assert.ok(report.coverageDisclosure.includes('never certifies a product as free from risk'));
});

test('buildProductKnowledgeGraph connects products to brands, manufacturers, verified notices, and authorities', () => {
  const graph = buildProductKnowledgeGraph([sampleProduct], SEED_RECALL_NOTICES);
  const nodeTypes = new Set(graph.nodes.map((n) => n.type));
  assert.ok(nodeTypes.has('product'));
  assert.ok(nodeTypes.has('brand'));
  assert.ok(nodeTypes.has('manufacturer'));
  assert.ok(nodeTypes.has('notice'));
  assert.ok(nodeTypes.has('authority'));
  assert.ok(graph.edges.some((e) => e.relation === 'CONFIRMED_MATCH'));
  assert.ok(graph.edges.some((e) => e.relation === 'ISSUED_BY'));
});

test('buildProductKnowledgeGraph integrates BOM components, materials, suppliers, and supports shortest-path trace', () => {
  const kettle: Product = { ...sampleProduct, id: 'prod_demo_kettle' };
  const purifier: Product = {
    ...sampleProduct,
    id: 'prod_demo_purifier',
    name: 'Aera Pure H13 HEPA Air Purifier',
    brand: 'AeraHome',
    modelNumber: 'AH-H13-300',
  };
  const bomNodes = createDemoBomNodes('usr_owner_1');
  const materials = createDemoMaterials('usr_owner_1');

  const evidenceRecords = createDemoEvidenceRecords('usr_owner_1');
  const cyberPassports = createDemoCyberPassports('usr_owner_1');

  const graph = buildProductKnowledgeGraph(
    [{ ...kettle, passportShareId: 'share_kettle_1' }, purifier],
    SEED_RECALL_NOTICES,
    {
      bomNodes,
      materials,
      evidenceRecords,
      cyberPassports,
      regulatoryDocuments: SEED_REGULATORY_DOCUMENTS,
      lifecycleEvents: [
        {
          id: 'evt-rep-1',
          ownerId: 'usr_owner_1',
          productId: 'prod_demo_kettle',
          stage: 'REPAIR',
          title: 'Thermal Cutoff Service',
          description: 'Inspected thermal cutoff assembly',
          eventDate: '2026-10-01',
          provenance: 'user_submitted_information',
          providerName: 'Authorized Kettle Service Hub',
          createdAt: '2026-10-01T00:00:00Z',
        },
        {
          id: 'evt-pur-1',
          ownerId: 'usr_owner_1',
          productId: 'prod_demo_purifier',
          stage: 'PURCHASE',
          title: 'Initial Acquisition',
          description: 'Registered in Vault',
          eventDate: '2026-03-01',
          provenance: 'user_submitted_information',
          createdAt: '2026-03-01T00:00:00Z',
        },
      ],
    },
  );

  const nodeTypes = new Set(graph.nodes.map((n) => n.type));
  assert.ok(nodeTypes.has('component'));
  assert.ok(nodeTypes.has('supplier'));
  assert.ok(nodeTypes.has('material'));
  assert.ok(nodeTypes.has('evidence'));
  assert.ok(nodeTypes.has('passport'));
  assert.ok(nodeTypes.has('regulation'));
  assert.ok(nodeTypes.has('maintenance'));
  assert.ok(nodeTypes.has('lifecycle'));
  assert.ok(graph.edges.some((e) => e.relation === 'CONTAINS'));
  assert.ok(graph.edges.some((e) => e.relation === 'SUPPLIED_BY'));
  assert.ok(graph.edges.some((e) => e.relation === 'MADE_FROM'));
  assert.ok(graph.edges.some((e) => e.relation === 'REPAIRED_BY'));
  assert.ok(graph.edges.some((e) => e.relation === 'SUPPORTED_BY'));
  assert.ok(graph.edges.some((e) => e.relation === 'IDENTIFIED_BY'));
  assert.ok(graph.edges.some((e) => e.relation === 'REGULATED_BY'));
  assert.ok(graph.edges.some((e) => e.relation === 'MAINTENANCE_FOR'));
  assert.ok(graph.edges.some((e) => e.relation === 'LOGGED_EVENT'));

  const authorityNode = graph.nodes.find((n) => n.type === 'authority');
  assert.ok(authorityNode);
  const path = findShortestKnowledgePath(graph, 'prod:prod_demo_kettle', authorityNode.id);
  assert.ok(path);
  assert.equal(path.distance, 2);
  assert.equal(path.nodeIds[0], 'prod:prod_demo_kettle');
  assert.equal(path.nodeIds[path.nodeIds.length - 1], authorityNode.id);
  assert.equal(findShortestKnowledgePath(graph, 'prod:prod_demo_kettle', 'missing:node'), null);
});
