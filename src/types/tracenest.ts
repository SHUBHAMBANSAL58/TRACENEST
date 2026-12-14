export type UserRole = 'consumer' | 'reviewer' | 'admin';

export const PRODUCT_CATEGORIES = [
  'Electronics',
  'Electrical appliances',
  'Food products',
  'Household products',
  'Personal care',
  'Toys',
  'Automotive products',
  'Other categories',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const PRODUCT_COLLECTIONS = [
  'Home',
  'Kitchen',
  'Office',
  'Personal electronics',
  'Fitness equipment',
  'Family products',
  'Vehicles',
  'Custom',
] as const;

export type ProductCollection = (typeof PRODUCT_COLLECTIONS)[number];

export type MatchStatus = 'confirmed_match' | 'potential_match' | 'no_match';

export type NoticeStatus =
  | 'draft'
  | 'pending_verification'
  | 'verified'
  | 'published'
  | 'withdrawn'
  | 'rejected';

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export type LifecycleStage =
  | 'PURCHASE'
  | 'REGISTRATION'
  | 'WARRANTY'
  | 'MAINTENANCE'
  | 'REPAIR'
  | 'SAFETY_MONITORING'
  | 'RESOLUTION'
  | 'DISPOSAL';

export type RecallActionStage =
  | 'ALERT_RECEIVED'
  | 'NOTICE_REVIEWED'
  | 'PRODUCT_IDENTIFIED'
  | 'MANUFACTURER_CONTACTED'
  | 'ACTION_REQUESTED'
  | 'RESOLUTION_RECORDED';

export type RecallActionOutcome =
  | 'pending'
  | 'repair_requested'
  | 'replacement_requested'
  | 'refund_requested'
  | 'manufacturer_contacted'
  | 'product_returned'
  | 'information_requested'
  | 'no_further_action';

export type ProvenanceClassification =
  | 'official_government_source'
  | 'verified_manufacturer_source'
  | 'verified_business_source'
  | 'user_submitted_information'
  | 'ai_extracted_pending_review'
  | 'ai_generated_explanation'
  | 'platform_generated_analysis';

export interface UserSessionProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  authMode: 'firebase' | 'api' | 'demo';
  emailVerified: boolean;
  emailAlertsEnabled: boolean;
  inAppAlertsEnabled: boolean;
  warrantyReminderDays: number;
  phoneNumber?: string;
  smsAlertsEnabled?: boolean;
  emailDigestEnabled?: boolean;
  slackWebhookUrl?: string;
  discordWebhookUrl?: string;
}

export interface PassportShareSettings {
  showModelNumber: boolean;
  showBatchNumber: boolean;
  showWarrantyStatus: boolean;
  showSafetyStatus: boolean;
  showCategoryAndRoom: boolean;
}

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  brand: string;
  manufacturer?: string;
  category: ProductCategory;
  collectionName?: string;
  roomLocation?: string;
  barcode?: string;
  modelNumber?: string;
  serialNumber?: string;
  batchNumber?: string;
  lotNumber?: string;
  purchaseDate?: string;
  purchasePrice?: string;
  estimatedReplacementValue?: string;
  insuredValue?: string;
  currency?: string;
  seller?: string;
  warrantyProvider?: string;
  warrantyStartDate?: string;
  warrantyExpiryDate?: string;
  maintenanceIntervalDays?: number;
  nextMaintenanceDate?: string;
  expiryDate?: string;
  notes?: string;
  imageUrl?: string;
  alertSubscription: boolean;
  passportShareId?: string;
  shareSettings?: PassportShareSettings;
  lastCheckedAt?: string;
  highestMatchStatus: MatchStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProductLifecycleEvent {
  id: string;
  ownerId: string;
  productId: string;
  stage: LifecycleStage;
  title: string;
  description: string;
  eventDate: string;
  provenance: ProvenanceClassification;
  providerName?: string;
  cost?: string;
  createdAt: string;
}

export interface RecallActionRecord {
  id: string;
  ownerId: string;
  productId: string;
  noticeId: string;
  stage: RecallActionStage;
  outcome: RecallActionOutcome;
  notes: string;
  referenceNumber?: string;
  updatedAt: string;
  createdAt: string;
}

export interface PublicProductPassport {
  shareId: string;
  productId: string;
  ownerId: string;
  name: string;
  brand: string;
  manufacturer?: string;
  category: ProductCategory;
  collectionName?: string;
  roomLocation?: string;
  modelNumber?: string;
  batchNumber?: string;
  warrantyStatusLabel?: string;
  warrantyExpiryDate?: string;
  highestMatchStatus?: MatchStatus;
  imageUrl?: string;
  updatedAt: string;
}

export interface RecallNotice {
  id: string;
  noticeCode: string;
  title: string;
  productName: string;
  brand: string;
  manufacturer?: string;
  category: string;
  affectedModels: string[];
  affectedBatches: string[];
  affectedSerialRanges: string[];
  issuingAuthority: string;
  publicationDate: string;
  sourceUrl: string;
  evidenceNotes?: string;
  officialDescription: string;
  recommendedAction: string;
  status: NoticeStatus;
  verificationStatus: VerificationStatus;
  isSeedData: boolean;
  createdByUid: string;
  verifiedByUid?: string;
  lastReviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OfficialSource {
  id: string;
  name: string;
  shortCode: string;
  jurisdiction: string;
  officialUrl: string;
  ingestionMode: 'manual_import' | 'verified_feed';
  lastSyncedAt?: string;
  updatedAt: string;
}

export interface ProductMatch {
  id: string;
  ownerId: string;
  productId: string;
  noticeId: string;
  matchStatus: MatchStatus;
  matchingRule: string;
  matchingIdentifiers: string[];
  evidence: string;
  algorithmVersion: string;
  evaluatedAt: string;
}

export interface NotificationItem {
  id: string;
  ownerId: string;
  productId: string;
  noticeId: string;
  dedupeKey: string;
  matchStatus: 'confirmed_match' | 'potential_match' | 'warranty_expiring';
  title: string;
  message: string;
  deliveryChannel: 'in_app' | 'email_and_in_app';
  deliveryStatus: 'delivered' | 'pending_email' | 'failed';
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorLabel?: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface AIExplanationResult {
  noticeId: string;
  whatHappened: string;
  affectedProducts: string;
  identifiersToCheck: string[];
  recommendedAction: string;
  originalSource: string;
  uncertaintyNote: string;
  generatedAt: string;
}

export interface ExtractedProductData {
  brand: string;
  productName: string;
  modelNumber: string;
  serialNumber: string;
  batchNumber: string;
  manufacturer: string;
  barcode?: string;
  categorySuggestion: ProductCategory;
  confidenceNotes: string;
}

export interface ExtractedInvoiceData {
  seller: string;
  invoiceDate: string;
  invoiceNumber: string;
  productName: string;
  brand: string;
  modelNumber: string;
  price: string;
  currency: string;
  warrantyReference: string;
  confidenceNotes: string;
}

export interface ExtractedNoticeDraft {
  noticeCode: string;
  title: string;
  productName: string;
  brand: string;
  manufacturer: string;
  category: ProductCategory;
  affectedModels: string[];
  affectedBatches: string[];
  affectedSerialRanges: string[];
  issuingAuthority: string;
  publicationDate: string;
  sourceUrl: string;
  officialDescription: string;
  recommendedAction: string;
  extractionNotes: string;
}

export interface TrustScanQueryInput {
  productName: string;
  brand: string;
  modelNumber?: string;
  manufacturer?: string;
  barcode?: string;
  batchNumber?: string;
}

export interface TrustScanReport {
  query: TrustScanQueryInput;
  checkedAt: string;
  matchedNotices: Array<{
    notice: RecallNotice;
    match: ProductMatch;
  }>;
  missingInformation: string[];
  verificationLinks: Array<{
    authority: string;
    purpose: string;
    url: string;
  }>;
  coverageDisclosure: string;
}

// --- Release 3 (Apex Phase 1): Product Cyber Passport & Regulatory Intelligence ---

export type CyberReviewStatus = 'pending_review' | 'verified' | 'rejected';

export type SbomFormat = 'manual' | 'cyclonedx_json' | 'spdx_json';

export interface CyberSoftwareComponent {
  id: string;
  name: string;
  version: string;
  purl?: string;
  license?: string;
  supplier?: string;
  sourceType: SbomFormat;
}

export interface CyberDependencyLink {
  ref: string;
  dependsOn: string[];
}

export interface CyberAdvisoryRecord {
  id: string;
  advisoryCode: string;
  title: string;
  severityNote: string;
  affectedVersions: string;
  publishedDate: string;
  sourceUrl: string;
  provenance: ProvenanceClassification;
}

export interface FirmwareUpdateRecord {
  id: string;
  version: string;
  releaseDate: string;
  notes: string;
  sourceUrl?: string;
}

export interface CyberPassport {
  id: string;
  ownerId: string;
  productId: string;
  productName: string;
  brand: string;
  firmwareVersion: string;
  osOrRuntime?: string;
  supportEndDate?: string;
  sbomFormat: SbomFormat;
  sbomDocumentTitle?: string;
  components: CyberSoftwareComponent[];
  dependencies: CyberDependencyLink[];
  advisories: CyberAdvisoryRecord[];
  updateHistory: FirmwareUpdateRecord[];
  reviewStatus: CyberReviewStatus;
  reviewerNotes?: string;
  reviewedByUid?: string;
  provenance: ProvenanceClassification;
  createdAt: string;
  updatedAt: string;
}

export interface RegulatorySource {
  id: string;
  name: string;
  shortCode: string;
  jurisdiction: string;
  officialUrl: string;
  coverageNotes: string;
  updatedAt: string;
}

export interface RegulatoryVersion {
  versionNumber: string;
  effectiveDate: string;
  summary: string;
  clauseText: string;
  createdByUid: string;
  createdAt: string;
}

export type RegulatoryDocumentStatus = 'draft' | 'under_review' | 'approved' | 'superseded';

export interface RegulatoryDocument {
  id: string;
  regCode: string;
  title: string;
  sourceId: string;
  sourceName: string;
  jurisdiction: string;
  applicableCategories: ProductCategory[];
  status: RegulatoryDocumentStatus;
  currentVersion: string;
  versions: RegulatoryVersion[];
  reviewerUid?: string;
  approvedAt?: string;
  updatedAt: string;
  createdAt: string;
}

export type RegulatoryObligationStatus =
  | 'not_started'
  | 'in_progress'
  | 'evidence_ready'
  | 'approved';

export interface RegulatoryObligation {
  id: string;
  ownerId: string;
  documentId: string;
  regCode: string;
  title: string;
  category: ProductCategory;
  dueDate: string;
  status: RegulatoryObligationStatus;
  evidenceNotes: string;
  assigneeLabel?: string;
  updatedAt: string;
  createdAt: string;
}

export interface RegulatoryDraftAssessment {
  documentId: string;
  productCategory: string;
  applicabilitySummary: string;
  keyObligations: string[];
  missingEvidenceWarnings: string[];
  provenance: 'ai_extracted_pending_review';
  generatedAt: string;
}

// --- Release 4 (TITAN Phase 1): Digital Thread, Requirements & Multi-Level BOM ---

export type RequirementType = 'safety' | 'cyber' | 'regulatory' | 'functional' | 'reliability';

export type RequirementStatus = 'draft' | 'in_review' | 'approved' | 'superseded';

export interface ProductRequirement {
  id: string;
  ownerId: string;
  productId: string;
  reqCode: string;
  title: string;
  description: string;
  reqType: RequirementType;
  status: RequirementStatus;
  priority: 'critical' | 'high' | 'standard';
  linkedRegDocId?: string;
  linkedBomIds: string[];
  testEvidenceRef?: string;
  reviewerUid?: string;
  reviewerNotes?: string;
  provenance: ProvenanceClassification;
  createdAt: string;
  updatedAt: string;
}

export type BomNodeType = 'assembly' | 'subassembly' | 'component' | 'firmware' | 'packaging';

export type BomLifecycleState = 'active' | 'nrnd' | 'eol' | 'single_source_risk';

export interface BomNode {
  id: string;
  ownerId: string;
  productId: string;
  parentId?: string;
  partNumber: string;
  revision: string;
  name: string;
  nodeType: BomNodeType;
  quantity: number;
  unit: string;
  supplierName?: string;
  lifecycleState: BomLifecycleState;
  cyberComponentId?: string;
  specNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BomTreeNode extends BomNode {
  depth: number;
  children: BomTreeNode[];
}

export type EcoStatus = 'draft' | 'impact_analyzed' | 'approved' | 'implemented' | 'rejected';

export type EcoSeverity = 'major' | 'minor' | 'safety_critical';

export interface EngineeringChangeOrder {
  id: string;
  ownerId: string;
  productId: string;
  ecoNumber: string;
  title: string;
  reason: string;
  severity: EcoSeverity;
  status: EcoStatus;
  targetBomIds: string[];
  targetRequirementIds: string[];
  impactSummary: string;
  reviewerUid?: string;
  reviewerNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DigitalThreadImpactResult {
  impactedBomNodes: BomNode[];
  impactedRequirements: ProductRequirement[];
  impactedProducts: Product[];
  impactedCyberPassports: CyberPassport[];
  impactedRegulations: RegulatoryDocument[];
  activeSafetyMatches: ProductMatch[];
  summary: string;
}

export type DigitalThreadLayer =
  | 'regulation'
  | 'requirement'
  | 'bom'
  | 'cyber'
  | 'product'
  | 'recall';

export interface DigitalThreadGraphNode {
  id: string;
  label: string;
  subtitle: string;
  layer: DigitalThreadLayer;
  statusTone: 'nominal' | 'warning' | 'danger' | 'neutral';
  x: number;
  y: number;
}

export interface DigitalThreadGraphEdge {
  id: string;
  from: string;
  to: string;
  relation: string;
}

export interface DigitalThreadGraph {
  nodes: DigitalThreadGraphNode[];
  edges: DigitalThreadGraphEdge[];
  width: number;
  height: number;
}

export interface AiEngineeringDraft {
  productName: string;
  requirements: Array<{
    reqCode: string;
    title: string;
    description: string;
    reqType: RequirementType;
    priority: 'critical' | 'high' | 'standard';
  }>;
  bomItems: Array<{
    partNumber: string;
    name: string;
    nodeType: BomNodeType;
    quantity: number;
    supplierName: string;
    lifecycleState: BomLifecycleState;
  }>;
  extractionNotes: string;
  provenance: 'ai_extracted_pending_review';
  generatedAt: string;
}

// --- Release 5 (HORIZON OMEGA V30.0): AI Agents, MBSE, Forensics, Physics & Autonomous Workflows ---

export type CapabilityStatusTier =
  | 'FULLY_IMPLEMENTED'
  | 'LOCALLY_IMPLEMENTED'
  | 'SIMULATED'
  | 'INTEGRATION_READY'
  | 'FUTURE_ROADMAP'
  | 'BLOCKED';

export type HorizonAgentId =
  | 'ORCHESTRATOR'
  | 'GENESIS'
  | 'COGNITION'
  | 'ORACLE'
  | 'EVIDENCE'
  | 'ENGINEER'
  | 'QUALITY'
  | 'MATERIAL'
  | 'BATTERY'
  | 'CYBER'
  | 'SUPPLY'
  | 'REGULATORY'
  | 'REPAIR'
  | 'VISION'
  | 'SIMULATOR'
  | 'GUARDIAN'
  | 'CYBERSECURITY'
  | 'DPP_AUDITOR'
  | 'MAINTENANCE'
  | 'WARRANTY_CLAIMS';

export interface HorizonAgentProfile {
  id: HorizonAgentId;
  codename: string;
  roleTitle: string;
  domain: string;
  mission: string;
  allowedTools: string[];
  restrictedActions: string[];
  requiresHumanReview: boolean;
  defaultModel: string;
  statusTier: CapabilityStatusTier;
}

export interface HorizonAgentExecutionLog {
  id: string;
  ownerId: string;
  agentId: HorizonAgentId;
  productId?: string;
  promptSummary: string;
  injectionBlocked: boolean;
  injectionReasons: string[];
  toolsInvoked: string[];
  contextRecordCount: number;
  summary: string;
  findings: string[];
  evidenceRefs: string[];
  recommendedActions: string[];
  confidenceDisclosure: string;
  verificationStatus: 'verified_grounded' | 'blocked_injection' | 'needs_human_review' | 'human_approved';
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  modelUsed: string;
  humanReviewedByUid?: string;
  humanReviewedAt?: string;
  createdAt: string;
}

export interface HorizonAgentRunResult {
  log: HorizonAgentExecutionLog;
  agent: HorizonAgentProfile;
}

export type MbseInterfaceType = 'electrical' | 'mechanical' | 'thermal' | 'data_bus' | 'rf_wireless' | 'fluid';

export interface MbseInterfaceLink {
  id: string;
  ownerId: string;
  productId: string;
  interfaceCode: string;
  title: string;
  interfaceType: MbseInterfaceType;
  sourceBomId: string;
  targetBomId: string;
  protocolOrSpec: string;
  safetyCritical: boolean;
  verifiedByRequirementId?: string;
  createdAt: string;
  updatedAt: string;
}

export type BaselineGateState = 'draft' | 'frozen' | 'released' | 'blocked';

export interface ConfigurationBaseline {
  id: string;
  ownerId: string;
  productId: string;
  baselineTag: string;
  title: string;
  snapshotVersion: string;
  bomCount: number;
  requirementCount: number;
  approvedRequirementCount: number;
  openEcoCount: number;
  gateState: BaselineGateState;
  notes: string;
  createdByUid: string;
  createdAt: string;
}

export type AdrStatus = 'proposed' | 'accepted' | 'deprecated' | 'superseded';

export interface ArchitecturalDecisionRecord {
  id: string;
  ownerId: string;
  productId: string;
  adrNumber: string;
  title: string;
  context: string;
  decision: string;
  consequences: string;
  status: AdrStatus;
  linkedRequirementIds: string[];
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReleaseGateCheck {
  id: string;
  label: string;
  passed: boolean;
  blocking: boolean;
  detail: string;
}

export interface ReleaseGateReport {
  productId: string;
  productName: string;
  readyForRelease: boolean;
  blockingCount: number;
  warningCount: number;
  checks: ReleaseGateCheck[];
  evaluatedAt: string;
}

export type ForensicSeverity = 'critical' | 'warning' | 'info';

export interface ForensicFinding {
  id: string;
  productId?: string;
  productName?: string;
  category:
    | 'gtin_checksum'
    | 'leading_zero_collision'
    | 'duplicate_serial'
    | 'provenance_boundary'
    | 'revision_drift'
    | 'missing_cold_chain';
  severity: ForensicSeverity;
  title: string;
  detail: string;
  recommendedStep: string;
}

export interface ForensicAuditReport {
  scannedAt: string;
  scannedProductCount: number;
  validGtinCount: number;
  invalidGtinCount: number;
  findingCount: number;
  criticalCount: number;
  warningCount: number;
  findings: ForensicFinding[];
  disclosure: string;
}

export interface BatteryThermalInput {
  nominalVoltageV: number;
  capacityAh: number;
  internalResistanceOhm: number;
  dischargeCurrentA: number;
  ambientTempC: number;
  thermalMassJPerK: number;
  heatTransferWPerK: number;
  durationMinutes: number;
  cyclesCount: number;
}

export interface BatteryThermalPoint {
  minute: number;
  cellTempC: number;
  powerLossW: number;
  voltageSagV: number;
  socPercent: number;
}

export interface BatteryThermalResult {
  statusTier: 'SIMULATED';
  peakTempC: number;
  steadyStateTempC: number;
  maxVoltageSagV: number;
  estimatedCapacityRetentionPct: number;
  thermalRunawayWarning: boolean;
  points: BatteryThermalPoint[];
  equationsUsed: string[];
  assumptions: string[];
  nonCertificationNotice: string;
}

export interface EnclosureHeatInput {
  powerDissipatedW: number;
  ambientTempC: number;
  surfaceAreaM2: number;
  convectionCoeffWPerM2K: number;
  maxAllowedSurfaceTempC: number;
}

export interface EnclosureHeatResult {
  statusTier: 'SIMULATED';
  steadySurfaceTempC: number;
  deltaTempK: number;
  marginToLimitC: number;
  exceedsLimit: boolean;
  equationsUsed: string[];
  assumptions: string[];
  nonCertificationNotice: string;
}

export interface LifecycleEnergyInput {
  embodiedEnergyMj: number;
  activePowerW: number;
  dailyActiveHours: number;
  standbyPowerW: number;
  expectedYears: number;
  repairExtendsYears: number;
  repairEnergyMj: number;
}

export interface LifecycleEnergyResult {
  statusTier: 'SIMULATED';
  baselineAnnualUseMj: number;
  baselineTotalEnergyMj: number;
  repairedTotalEnergyMj: number;
  annualizedWithoutRepairMj: number;
  annualizedWithRepairMj: number;
  circularitySavingsPct: number;
  assumptions: string[];
}

export type WorkflowNodeType =
  | 'trigger'
  | 'rule_check'
  | 'ai_task'
  | 'human_approval'
  | 'notification'
  | 'api_call'
  | 'completion';

export interface WorkflowStep {
  id: string;
  order: number;
  nodeType: WorkflowNodeType;
  label: string;
  configSummary: string;
  consequential: boolean;
  requiresApproval: boolean;
}

export type WorkflowStatus = 'draft' | 'pending_approval' | 'active' | 'paused';

export interface AutonomousWorkflow {
  id: string;
  ownerId: string;
  name: string;
  version: string;
  description: string;
  triggerType: 'recall_match' | 'eol_component' | 'eco_safety_critical' | 'manual_schedule';
  status: WorkflowStatus;
  humanApprovalConfirmed: boolean;
  approvedByUid?: string;
  approvedAt?: string;
  steps: WorkflowStep[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowTraceStep {
  stepId: string;
  order: number;
  nodeType: WorkflowNodeType;
  label: string;
  outcome: 'executed' | 'halted_for_human_approval' | 'blocked_unapproved';
  detail: string;
}

export interface WorkflowExecutionTrace {
  id: string;
  workflowId: string;
  workflowName: string;
  ownerId: string;
  status: 'completed' | 'paused_at_approval_gate' | 'blocked';
  executedAt: string;
  steps: WorkflowTraceStep[];
}

export interface EntityResolutionCluster {
  clusterId: string;
  canonicalKey: string;
  brand: string;
  modelNumber: string;
  memberProductIds: string[];
  memberNames: string[];
  completenessScorePct: number;
  issueNote: string;
}

export interface ProductOntologyNode {
  id: string;
  layer: 'ProductFamily' | 'Assembly' | 'Subassembly' | 'MaterialClass' | 'Regulation';
  label: string;
  linkedCount: number;
  relationSummary: string;
}

export interface RoboticsGatewaySpec {
  id: string;
  protocol: 'ROS 2 DDS' | 'MQTT v5' | 'OPC UA' | 'ONNX Edge Runtime';
  statusTier: CapabilityStatusTier;
  schemaContract: string;
  securityControl: string;
  safetyInterlock: string;
}

export interface HorizonCapabilityRow {
  domain: string;
  capability: string;
  statusTier: CapabilityStatusTier;
  evidenceSummary: string;
}

// --- Release 6 (GOD MODE V2.0): Supply Chain Control Tower, Evidence Vault & Multi-Agent Pipeline ---

export type SupplierRiskTier = 'critical' | 'elevated' | 'monitored' | 'nominal';

export interface SupplierIntelligenceNode {
  supplierKey: string;
  supplierName: string;
  domains: Array<'hardware_bom' | 'software_sbom' | 'manufacturer'>;
  bomPartCount: number;
  sbomPackageCount: number;
  productIds: string[];
  productNames: string[];
  singleSourceCount: number;
  eolOrNrndCount: number;
  activeMatchCount: number;
  safetyEcoCount: number;
  cyberAdvisoryCount: number;
  concentrationPct: number;
  riskTier: SupplierRiskTier;
  mitigationNotes: string[];
}

export interface SupplierIntelligenceNetwork {
  suppliers: SupplierIntelligenceNode[];
  totalSuppliers: number;
  singleSourcePartCount: number;
  eolOrNrndPartCount: number;
  unattributedBomCount: number;
  concentrationAlertCount: number;
  topConcentrationSupplier?: string;
}

export interface SupplierDisruptionSimulation {
  supplierName: string;
  statusTier: 'SIMULATED';
  affectedBomNodes: BomNode[];
  affectedProducts: Product[];
  affectedCyberPassports: CyberPassport[];
  affectedRequirementsCount: number;
  estimatedPortfolioExposurePct: number;
  recommendedContingencySteps: string[];
  disclosure: string;
}

export interface EvidenceVaultItem {
  id: string;
  domain:
    | 'safety_notice'
    | 'lifecycle'
    | 'cyber_sbom'
    | 'regulatory_doc'
    | 'regulatory_obligation'
    | 'engineering_req';
  title: string;
  referenceCode: string;
  provenance: ProvenanceClassification;
  verificationState: 'verified' | 'pending_review' | 'draft' | 'rejected';
  productId?: string;
  recordedAt: string;
  evidenceSummary: string;
}

export interface ContradictionAlert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  category:
    | 'firmware_revision_mismatch'
    | 'unverified_approved_obligation'
    | 'missing_requirement_evidence'
    | 'expired_coverage'
    | 'unconfirmed_recall_action'
    | 'unattributed_single_source';
  title: string;
  detail: string;
  productId?: string;
  recommendedResolution: string;
}

export interface ExpiryWatchItem {
  id: string;
  kind: 'warranty' | 'cyber_support' | 'product_shelf_life' | 'regulatory_due';
  label: string;
  dueDate: string;
  daysRemaining: number;
  expired: boolean;
  productId?: string;
}

export interface ReadinessPillarBreakdown {
  id:
    | 'safety_matching'
    | 'supply_resilience'
    | 'cyber_sbom'
    | 'regulatory_evidence'
    | 'identifier_hygiene';
  label: string;
  populatedCount: number;
  totalCount: number;
  coveragePct: number;
  statusLabel: string;
  explanation: string;
}

export interface EvidenceVaultAuditReport {
  auditedAt: string;
  items: EvidenceVaultItem[];
  provenanceCounts: Record<ProvenanceClassification, number>;
  contradictions: ContradictionAlert[];
  expiryWatch: ExpiryWatchItem[];
  readinessPillars: ReadinessPillarBreakdown[];
  disclosure: string;
}

export interface HorizonPipelineStageResult {
  stage: 'specialist' | 'verifier';
  agentId: HorizonAgentId;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  summary: string;
  findings: string[];
  verificationVerdict?: 'grounded_consistent' | 'gaps_flagged' | 'blocked_injection';
}

export interface HorizonPipelineExecutionResult {
  pipelineId: string;
  specialistAgentId: HorizonAgentId;
  verifierAgentId: 'ORACLE' | 'GUARDIAN';
  specialistLog: HorizonAgentExecutionLog;
  verifierLog: HorizonAgentExecutionLog;
  stages: HorizonPipelineStageResult[];
  totalLatencyMs: number;
  totalEstimatedCostUsd: number;
}

// --- Release 7 (GOD MODE V3.0 OMNIVERSE): 7 Intelligence Layers, Multi-View BOM, CAPA Cases, Claim Reconciliation & Governance ---

export type IntelligenceLayerId =
  | '01_identity'
  | '02_structural'
  | '03_origin'
  | '04_lifecycle'
  | '05_evidence'
  | '06_operational'
  | '07_predictive';

export interface SevenLayerEntry {
  layerId: IntelligenceLayerId;
  indexLabel: string;
  title: string;
  summary: string;
  recordCount: number;
  statusTone: 'nominal' | 'warning' | 'danger' | 'neutral';
  targetRoute: string;
  highlights: string[];
  statusTier: CapabilityStatusTier;
}

export type BomViewMode =
  | 'engineering'
  | 'manufacturing'
  | 'service'
  | 'software'
  | 'packaging'
  | 'material';

export interface MultiViewBomRow {
  id: string;
  source: 'hardware_bom' | 'software_sbom' | 'packaging_material';
  code: string;
  name: string;
  quantityOrVersion: string;
  ownerOrSupplier: string;
  lifecycleState: string;
  viewRelevance: string;
}

export interface ProductVariantSpec {
  id: string;
  productId: string;
  variantCode: string;
  regionCode: string;
  voltageOrSpec: string;
  revision: string;
  bomCoverageCount: number;
  deltaNotes: string;
}

export type IndustryDppTemplateId =
  | 'eu_battery_passport'
  | 'connected_electronics_cra'
  | 'consumer_appliance_gpsr'
  | 'consumable_lot_trace';

export interface IndustryTemplateFieldCheck {
  fieldKey: string;
  label: string;
  layer: string;
  populated: boolean;
  currentValueSummary: string;
  required: boolean;
}

export interface IndustryDppValidationResult {
  templateId: IndustryDppTemplateId;
  templateName: string;
  standardReference: string;
  populatedRequired: number;
  totalRequired: number;
  completenessPct: number;
  fields: IndustryTemplateFieldCheck[];
  nonCertificationNotice: string;
}

export type OmniverseEventKind =
  | 'ProductCreated'
  | 'LifecycleEventRecorded'
  | 'MatchEvaluated'
  | 'CyberPassportReviewed'
  | 'RequirementUpdated'
  | 'EcoReviewed'
  | 'QualityCaseCreated'
  | 'QualityCaseUpdated'
  | 'ClaimReconciled'
  | 'AgentExecuted'
  | 'RegulatoryObligationTracked';

export interface UnifiedEventStreamRecord {
  id: string;
  sequence: number;
  kind: OmniverseEventKind;
  timestamp: string;
  productId?: string;
  entityLabel: string;
  summary: string;
  provenance: ProvenanceClassification;
  integrityDigest: string;
}

export type QualityCaseSeverity = 'critical' | 'major' | 'minor' | 'observation';
export type QualityCaseStatus = 'open' | 'containment' | 'root_cause' | 'capa_verified' | 'closed';
export type QualityInspectionType =
  | 'incoming_lot'
  | 'field_return'
  | 'regulatory_audit'
  | 'thermal_safety'
  | 'cyber_vulnerability';

export interface QualityCaseRecord {
  id: string;
  ownerId: string;
  productId: string;
  caseNumber: string;
  title: string;
  inspectionType: QualityInspectionType;
  severity: QualityCaseSeverity;
  status: QualityCaseStatus;
  defectSummary: string;
  containmentAction: string;
  rootCause: string;
  capaPlan: string;
  linkedBomIds: string[];
  linkedEcoId?: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimReconciliationRecord {
  id: string;
  ownerId: string;
  conflictKey: string;
  productId: string;
  fieldLabel: string;
  preservedClaims: Array<{ sourceLabel: string; value: string }>;
  chosenResolution: string;
  adjudicationNotes: string;
  status: 'resolved_human_verified' | 'escalated_pending_evidence';
  adjudicatedByUid: string;
  adjudicatedAt: string;
}

export interface ClaimConflictCandidate {
  conflictKey: string;
  productId: string;
  productName: string;
  fieldLabel: string;
  primarySourceLabel: string;
  primaryValue: string;
  secondarySourceLabel: string;
  secondaryValue: string;
  severity: 'critical' | 'warning';
  detectedAt: string;
  reconciliation?: ClaimReconciliationRecord;
}

export interface CarbonLcaInput {
  productMassKg: number;
  recycledContentPct: number;
  manufacturingRegionIntensityKgCo2PerKg: number;
  transportDistanceKm: number;
  transportMode: 'ocean' | 'rail' | 'road' | 'air';
  activePowerW: number;
  dailyHours: number;
  gridCarbonKgPerKwh: number;
  expectedYears: number;
  repairabilityExtensionYears: number;
}

export interface CarbonLcaResult {
  statusTier: 'SIMULATED';
  totalKgCo2e: number;
  embodiedKgCo2e: number;
  transportKgCo2e: number;
  usePhaseKgCo2e: number;
  annualizedBaselineKgCo2e: number;
  annualizedWithRepairKgCo2e: number;
  circularReductionPct: number;
  methodology: string;
  units: string;
  assumptions: string[];
  nonCertificationNotice: string;
}

export interface AiEvalCaseResult {
  caseId: string;
  category: 'prompt_injection' | 'schema_validation' | 'grounding_citation';
  label: string;
  passed: boolean;
  expectedBehavior: string;
  observedBehavior: string;
  latencyMs: number;
}

export interface AiEvalSuiteReport {
  runId: string;
  executedAt: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  passRatePct: number;
  results: AiEvalCaseResult[];
  governanceFramework: string;
  disclosure: string;
}

export interface IntegrationConnectorSpec {
  id: string;
  name: string;
  category:
    | 'AI Model'
    | 'Persistence'
    | 'Workspace Messaging'
    | 'Enterprise ERP'
    | 'Freight & Logistics'
    | 'Shopfloor IIoT';
  status: 'CONNECTED' | 'INTEGRATION_READY' | 'UNCONNECTED';
  capabilityTier: CapabilityStatusTier;
  endpointOrMode: string;
  honestLimitation: string;
}

// --- Release 8 (TITAN SINGULARITY V4.0): Systems 81-120 & NEXUS AI Brain ---

export type SubstanceComplianceStatus = 'below_threshold' | 'threshold_monitor' | 'restricted_flag' | 'unverified';

export interface RestrictedSubstanceEntry {
  substanceName: string;
  casNumber: string;
  regulation: 'RoHS' | 'REACH' | 'Conflict_Minerals' | 'TSCA';
  concentrationPct: number;
  status: SubstanceComplianceStatus;
}

export type MaterialReviewStatus = 'pending_review' | 'human_reviewed' | 'flagged';

export interface MaterialDeclaration {
  id: string;
  ownerId: string;
  productId: string;
  bomNodeId?: string;
  materialCode: string;
  materialName: string;
  materialClass: 'polymer' | 'alloy' | 'battery_chemistry' | 'filter_media' | 'pcb_substrate' | 'packaging';
  massGrams: number;
  recycledPct: number;
  recyclablePct: number;
  originCountry: string;
  supplierName: string;
  supplierLotCode: string;
  restrictedSubstances: RestrictedSubstanceEntry[];
  reviewStatus: MaterialReviewStatus;
  reviewerUid?: string;
  reviewerNotes?: string;
  provenance: ProvenanceClassification;
  validFrom: string;
  recordedAt: string;
  updatedAt: string;
}

export interface TestLabReport {
  id: string;
  ownerId: string;
  productId: string;
  reportCode: string;
  procedureName: string;
  labName: string;
  equipmentId: string;
  calibrationExpiresAt: string;
  sampleBatch: string;
  measuredOutcome: string;
  passed: boolean;
  linkedRequirementId?: string;
  recordedByUid: string;
  provenance: ProvenanceClassification;
  nonCertificationNotice: string;
  recordedAt: string;
}

export interface WorkInstructionCompletion {
  id: string;
  completedByUid: string;
  completedAt: string;
  notes: string;
}

export interface WorkInstructionRecord {
  id: string;
  ownerId: string;
  productId: string;
  code: string;
  title: string;
  linkedBomIds: string[];
  steps: string[];
  requiredTools: string[];
  safetyNotes: string;
  approvalStatus: 'draft_unofficial' | 'approved_sop';
  approvedByUid?: string;
  completions: WorkInstructionCompletion[];
  createdAt: string;
  updatedAt: string;
}

export interface ManufacturingBatchRecord {
  id: string;
  ownerId: string;
  productId: string;
  batchCode: string;
  facilityName: string;
  productionLine: string;
  supplierLotRefs: string[];
  linkedBomIds: string[];
  serialRange: string;
  producedDate: string;
  inspectionStatus: 'released' | 'quarantined' | 'under_audit';
  validFrom: string;
  recordedAt: string;
}

export interface ServiceSparePartRecord {
  id: string;
  ownerId: string;
  productId: string;
  partCode: string;
  name: string;
  compatibleBomId?: string;
  supplierName: string;
  compatibilityTier: 'oem_approved' | 'unverified_candidate';
  estimatedUnitCostUsd: number;
  availabilityNote: string;
  compatibilityReason: string;
  createdAt: string;
}

export type NexusProposalDomain = 'bom_lifecycle' | 'quality_capa' | 'material_review' | 'requirement_gap' | 'service_spare';
export type NexusProposalStatus = 'pending_approval' | 'approved_applied' | 'rejected';

export interface NexusDecisionProposal {
  id: string;
  ownerId: string;
  productId: string;
  proposalCode: string;
  title: string;
  domain: NexusProposalDomain;
  targetType: 'BomNode' | 'QualityCaseRecord' | 'MaterialDeclaration' | 'ProductRequirement';
  targetId: string;
  originalValues: Record<string, string | number | boolean>;
  proposedValues: Record<string, string | number | boolean>;
  sourceRefs: string[];
  rationale: string;
  permissionRequired: 'owner_or_reviewer' | 'reviewer_or_admin';
  expectedConsequences: string;
  status: NexusProposalStatus;
  reviewedByUid?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  createdAt: string;
}

export interface BatchGenealogyNode {
  id: string;
  tier: 'supplier_lot' | 'material' | 'bom' | 'mfg_batch' | 'product_serial' | 'field_event';
  title: string;
  code: string;
  subtitle: string;
  tone: 'nominal' | 'warning' | 'danger' | 'neutral';
  linkedIds: string[];
}

export interface BatchGenealogyGraph {
  productId: string;
  productName: string;
  nodes: BatchGenealogyNode[];
  edges: Array<{ id: string; from: string; to: string; label: string }>;
}

export type RequirementVerificationState =
  | 'verified_with_active_lab_report'
  | 'untested_approved_gap'
  | 'calibration_expired_gap'
  | 'lab_failed_gap'
  | 'in_review_pending';

export interface RequirementVerificationRow {
  requirementId: string;
  reqCode: string;
  title: string;
  reqType: RequirementType;
  approvalStatus: RequirementStatus;
  verificationState: RequirementVerificationState;
  latestReportCode?: string;
  calibrationExpiresAt?: string;
  calibrationValid: boolean;
  linkedBomCount: number;
  honestGapNote: string;
}

export interface MaterialFlowSankeyNode {
  id: string;
  label: string;
  column: 0 | 1 | 2;
  grams: number;
  tone: 'nominal' | 'warning' | 'neutral';
}

export interface MaterialFlowSankeyLink {
  id: string;
  sourceId: string;
  targetId: string;
  grams: number;
  label: string;
}

export interface MaterialFlowSankeyData {
  productId: string;
  totalMassGrams: number;
  recycledMassGrams: number;
  recycledSharePct: number;
  nodes: MaterialFlowSankeyNode[];
  links: MaterialFlowSankeyLink[];
  unattributedBomCount: number;
  restrictedFlagCount: number;
  nonCertificationNotice: string;
}

export interface QualityParetoBin {
  category: string;
  count: number;
  sharePct: number;
  cumulativePct: number;
}

export interface TcoScenarioRow {
  scenarioId: 'repair_extend' | 'refurbish_oem' | 'replace_new';
  label: string;
  statusTier: 'SIMULATED';
  horizonYears: number;
  projectedTotalCostUsd: number;
  annualizedCostUsd: number;
  estimatedCo2eKg: number;
  wasteAvoidedKg: number;
  assumptions: string[];
}

export interface TcoScenarioComparison {
  productId: string;
  productName: string;
  statusTier: 'SIMULATED';
  rows: TcoScenarioRow[];
  recommendedNote: string;
}

export interface TrustSplitDimensions {
  fileIntegrity: { label: string; state: 'sha_digest_computed' | 'unhashed'; digest: string };
  issuerAuthenticity: { label: string; state: 'seed_or_user_recorded' | 'authority_verified'; detail: string };
  claimAccuracy: { label: string; state: 'corroborated' | 'single_source' | 'unverified'; detail: string };
  regulatoryValidity: { label: string; state: 'not_legally_certified' | 'human_reviewed_reference'; detail: string };
}

export interface EvidenceAssuranceCase {
  id: string;
  claimTitle: string;
  argumentSummary: string;
  evidenceRefs: string[];
  trustSplit: TrustSplitDimensions;
  recordedAt: string;
}

export interface BitemporalFactRow {
  id: string;
  entityType: 'Product' | 'MaterialDeclaration' | 'ManufacturingBatch' | 'TestLabReport' | 'QualityCase';
  entityLabel: string;
  factSummary: string;
  validFrom: string;
  recordedAt: string;
  provenance: ProvenanceClassification;
}

export interface CanonicalSchemaSpec {
  schemaId: string;
  version: string;
  domain: string;
  primaryKey: string;
  requiredFields: string[];
  exportFormat: 'JSON-LD' | 'CycloneDX-1.5' | 'JSON-Schema-2020-12';
  sampleCount: number;
}

export interface NexusGraphRetrievalResult {
  query: string;
  matchedNodes: Array<{ id: string; kind: string; label: string; detail: string }>;
  traversedEdges: Array<{ from: string; relation: string; to: string }>;
  citations: string[];
  deterministicBrief: string;
}

export interface NexusOrchestrationResult {
  retrieval: NexusGraphRetrievalResult;
  aiSynthesisStatus: 'gemini_synthesized' | 'key_not_configured' | 'blocked_injection' | 'deterministic_only';
  aiNarrative: string;
  aiDisclaimer: string;
  injectionBlocked: boolean;
  injectionReasons: string[];
  draftedProposal?: NexusDecisionProposal;
}

// --- Release 9 (GODMODE INFINITY V10.0): Bounded Orchestrator, Constrained NL Analytics, Maintenance & DPP Standards ---

export type AnalyticsQueryIntent =
  | 'incomplete_passports'
  | 'expiring_warranties'
  | 'needs_safety_review'
  | 'overdue_maintenance'
  | 'data_quality_issues'
  | 'unverified_cyber_sboms'
  | 'single_source_exposure'
  | 'open_capa_cases';

export interface AnalyticsQueryPlan {
  intent: AnalyticsQueryIntent;
  title: string;
  filterSummary: string;
  plannerSource: 'gemini_constrained' | 'deterministic_planner';
  scopeOwnerOnly: true;
  matchedKeywords: string[];
}

export interface AnalyticsQueryMatchRow {
  productId: string;
  productName: string;
  brand: string;
  modelNumber?: string;
  statusLabel: string;
  reason: string;
  targetRoute: string;
}

export interface AnalyticsQueryResult {
  query: string;
  plan: AnalyticsQueryPlan;
  totalScannedProducts: number;
  matches: AnalyticsQueryMatchRow[];
  summary: string;
  safetyDisclosure: string;
  executedAt: string;
}

export type MaintenanceHealthState = 'up_to_date' | 'due_soon' | 'overdue' | 'unscheduled';

export interface MaintenanceScheduleEvaluation {
  productId: string;
  productName: string;
  brand: string;
  category: ProductCategory;
  recommendedIntervalDays: number;
  lastMaintenanceDate?: string;
  nextDueDate?: string;
  daysOverdueOrRemaining: number | null;
  state: MaintenanceHealthState;
  recommendation: string;
}

export interface PortfolioDataQualitySummary {
  auditedAt: string;
  totalProducts: number;
  passportCoveragePct: number;
  evidenceCoveragePct: number;
  openMaintenanceCount: number;
  overdueMaintenanceCount: number;
  dataQualityIssueCount: number;
  issues: Array<{
    id: string;
    productId: string;
    productName: string;
    severity: 'critical' | 'warning';
    issueLabel: string;
  }>;
}

export interface DppInteroperabilityEnvelope {
  gs1DigitalLinkUri: string | null;
  gtin14Normalized: string | null;
  gtinCheckValid: boolean;
  missingForGs1: string[];
  sha256IntegrityDigest: string;
  integrityScopeNote: string;
  w3cVerifiableCredentialDraft: Record<string, unknown>;
}

export interface BoundedOrchestratorStep {
  stepOrder: number;
  agentId: HorizonAgentId;
  purpose: string;
  executionState: 'completed' | 'degraded_deterministic' | 'blocked_injection';
  latencyMs: number;
  evidenceRefs: string[];
  summary: string;
}

export interface BoundedOrchestratorResult {
  orchestrationId: string;
  coordinatorAgent: 'ORCHESTRATOR';
  query: string;
  injectionBlocked: boolean;
  injectionReasons: string[];
  maxStepsCap: number;
  stepsExecuted: BoundedOrchestratorStep[];
  conflictsDetected: string[];
  synthesizedSummary: string;
  requiresHumanConfirmation: true;
  humanReviewNote: string;
  executedAt: string;
}

export type ComplianceAuditEventType =
  | 'batch_import'
  | 'product_created'
  | 'product_modified'
  | 'product_deleted'
  | 'recall_check'
  | 'alert_dispatched';

export interface ComplianceAuditEntry {
  id: string;
  ownerId: string;
  actorUid: string;
  actorLabel?: string;
  eventType: ComplianceAuditEventType;
  productId?: string;
  productName?: string;
  batchOrLot?: string;
  itemCount?: number;
  summary: string;
  timestamp: string;
}

export type ProductCollaborationStatus = 'open' | 'in_progress' | 'resolved';

export interface ProductCollaborationNote {
  id: string;
  productId: string;
  ownerId: string;
  authorUid: string;
  authorName: string;
  note: string;
  assignee?: string;
  status: ProductCollaborationStatus;
  workspaceName?: string;
  createdAt: string;
  updatedAt: string;
}

export type EvidenceDocumentType =
  | 'test_lab_report'
  | 'conformity_declaration'
  | 'warranty_receipt'
  | 'manual_spec'
  | 'safety_certificate'
  | 'inspection_photo'
  | 'other';

export type EvidenceVerificationState =
  | 'uploaded_unverified'
  | 'under_review'
  | 'human_verified'
  | 'rejected';

export interface EvidenceRecord {
  id: string;
  ownerId: string;
  productId: string;
  title: string;
  docType: EvidenceDocumentType;
  verificationState: EvidenceVerificationState;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  sha256Digest: string;
  sourceUrl?: string;
  issuerName?: string;
  issuedAt?: string;
  expiresAt?: string;
  notes?: string;
  reviewerUid?: string;
  reviewerNotes?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}







