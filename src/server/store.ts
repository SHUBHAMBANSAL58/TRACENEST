import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseSbomJson } from '../lib/apex';
import { buildPublicPassportPayload } from '../lib/lifecycle';
import { evaluateProductAgainstAllNotices } from '../lib/matchingEngine';
import { buildNotificationDedupeKey, shouldCreateNotification } from '../lib/security';
import { computeDigitalThreadImpact } from '../lib/titan';
import {
  activateWorkflowWithGate,
  buildGraphRagContext,
  executeWorkflowReplay,
  runProductForensicsAudit,
  verifyProductReleaseGate,
} from '../lib/horizon';
import {
  buildIntegrationConnectorRegistry,
  detectClaimConflicts,
  runDeterministicAiEvalSuite,
} from '../lib/omniverse';
import {
  createDemoAdrs,
  createDemoAutonomousWorkflows,
  createDemoBomNodes,
  createDemoConfigurationBaselines,
  createDemoCyberPassports,
  createDemoEngineeringChanges,
  createDemoEvidenceRecords,
  createDemoHorizonAgentLogs,
  createDemoManufacturingBatches,
  createDemoMaterials,
  createDemoMbseInterfaces,
  createDemoNexusProposals,
  createDemoObligations,
  createDemoProducts,
  createDemoQualityCases,
  createDemoRequirements,
  createDemoSpareParts,
  createDemoTestLabReports,
  createDemoWorkInstructions,
  SEED_AUDIT_LOGS,
  SEED_OFFICIAL_SOURCES,
  SEED_RECALL_NOTICES,
  SEED_REGULATORY_DOCUMENTS,
  SEED_REGULATORY_SOURCES,
} from '../lib/seedData';
import { planNexusGraphQuery } from '../lib/titanSingularity';
import { buildWarrantyExpiryNotification } from '../lib/warrantyAlerts';
import type {
  AiEvalSuiteReport,
  AdrStatus,
  ArchitecturalDecisionRecord,
  AuditLogEntry,
  AutonomousWorkflow,
  BomLifecycleState,
  BomNode,
  BomNodeType,
  ClaimConflictCandidate,
  ClaimReconciliationRecord,
  ComplianceAuditEntry,
  ComplianceAuditEventType,
  ConfigurationBaseline,
  CyberAdvisoryRecord,
  CyberPassport,
  CyberReviewStatus,
  CyberSoftwareComponent,
  DigitalThreadImpactResult,
  EcoSeverity,
  EcoStatus,
  EngineeringChangeOrder,
  EvidenceDocumentType,
  EvidenceRecord,
  EvidenceVerificationState,
  FirmwareUpdateRecord,
  ForensicAuditReport,
  HorizonAgentExecutionLog,
  IntegrationConnectorSpec,
  ManufacturingBatchRecord,
  MaterialDeclaration,
  MaterialReviewStatus,
  MbseInterfaceLink,
  MbseInterfaceType,
  NexusDecisionProposal,
  NexusProposalDomain,
  NotificationItem,
  OfficialSource,
  PassportShareSettings,
  Product,
  ProductCategory,
  ProductCollaborationNote,
  ProductCollaborationStatus,
  ProductLifecycleEvent,
  ProductMatch,
  ProductRequirement,
  PublicProductPassport,
  QualityCaseRecord,
  QualityCaseSeverity,
  QualityCaseStatus,
  QualityInspectionType,
  RecallActionOutcome,
  RecallActionRecord,
  RecallActionStage,
  RecallNotice,
  RegulatoryDocument,
  RegulatoryDocumentStatus,
  RegulatoryObligation,
  RegulatoryObligationStatus,
  RegulatorySource,
  ReleaseGateReport,
  RequirementStatus,
  RequirementType,
  RestrictedSubstanceEntry,
  ServiceSparePartRecord,
  TestLabReport,
  UserRole,
  WorkInstructionRecord,
  WorkflowExecutionTrace,
  WorkflowStep,
} from '../types/tracenest';
import { hashPassword } from './auth';

export interface StoredUserRecord {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: UserRole;
  emailVerified: boolean;
  emailAlertsEnabled: boolean;
  inAppAlertsEnabled: boolean;
  warrantyReminderDays: number;
  phoneNumber?: string;
  smsAlertsEnabled?: boolean;
  emailDigestEnabled?: boolean;
  slackWebhookUrl?: string;
  discordWebhookUrl?: string;
  resetTokenHash?: string;
  resetTokenExpiresAt?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoreState {
  users: StoredUserRecord[];
  products: Product[];
  notices: RecallNotice[];
  sources: OfficialSource[];
  matches: ProductMatch[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  complianceAuditLogs: ComplianceAuditEntry[];
  lifecycleEvents: ProductLifecycleEvent[];
  recallActions: RecallActionRecord[];
  publicPassports: PublicProductPassport[];
  cyberPassports: CyberPassport[];
  regulatorySources: RegulatorySource[];
  regulatoryDocuments: RegulatoryDocument[];
  regulatoryObligations: RegulatoryObligation[];
  requirements: ProductRequirement[];
  bomNodes: BomNode[];
  engineeringChanges: EngineeringChangeOrder[];
  agentLogs: HorizonAgentExecutionLog[];
  mbseInterfaces: MbseInterfaceLink[];
  baselines: ConfigurationBaseline[];
  adrs: ArchitecturalDecisionRecord[];
  workflows: AutonomousWorkflow[];
  workflowTraces: WorkflowExecutionTrace[];
  qualityCases: QualityCaseRecord[];
  claimReconciliations: ClaimReconciliationRecord[];
  materials: MaterialDeclaration[];
  testLabReports: TestLabReport[];
  workInstructions: WorkInstructionRecord[];
  manufacturingBatches: ManufacturingBatchRecord[];
  spareParts: ServiceSparePartRecord[];
  nexusProposals: NexusDecisionProposal[];
  collaborationNotes: ProductCollaborationNote[];
  evidenceRecords: EvidenceRecord[];
}

function resolveDefaultPersistPath(): string {
  if (process.env.TRACENEST_STORE_PATH?.trim()) {
    return path.resolve(process.env.TRACENEST_STORE_PATH.trim());
  }
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), 'tracenest-store.json');
  }
  return path.resolve(process.cwd(), '.data', 'tracenest-store.json');
}

export class TracenestStore {
  private state: StoreState;
  private persistPath: string | null;

  constructor(persistPath: string | null = resolveDefaultPersistPath()) {
    this.persistPath = persistPath;
    this.state = this.createInitialState();
    if (this.persistPath) {
      this.loadFromDisk();
    }
    this.ensureSeedEvaluations();
  }

  private createInitialState(): StoreState {
    const demoUid = 'demo_consumer_01';
    const demoAdminUid = 'demo_admin_01';
    const now = '2026-12-04T09:00:00.000Z';
    const demoProducts = createDemoProducts(demoUid);

    const demoConsumerSecret =
      process.env.DEMO_CONSUMER_PASSWORD?.trim() || crypto.randomBytes(24).toString('hex');
    const demoAdminSecret =
      process.env.DEMO_ADMIN_PASSWORD?.trim() || crypto.randomBytes(24).toString('hex');

    return {
      users: [
        {
          uid: demoUid,
          email: 'demo.consumer@tracenest.local',
          displayName: 'Aarav Mehta (Demo Consumer)',
          passwordHash: hashPassword(demoConsumerSecret),
          role: 'consumer',
          emailVerified: true,
          emailAlertsEnabled: true,
          inAppAlertsEnabled: true,
          warrantyReminderDays: 30,
          createdAt: now,
          updatedAt: now,
        },
        {
          uid: demoAdminUid,
          email: 'bansalshubham182@gmail.com',
          displayName: 'Safety Administrator',
          passwordHash: hashPassword(demoAdminSecret),
          role: 'admin',
          emailVerified: true,
          emailAlertsEnabled: true,
          inAppAlertsEnabled: true,
          warrantyReminderDays: 30,
          createdAt: now,
          updatedAt: now,
        },
      ],
      products: demoProducts,
      notices: structuredClone(SEED_RECALL_NOTICES),
      sources: structuredClone(SEED_OFFICIAL_SOURCES),
      matches: [],
      notifications: [],
      auditLogs: structuredClone(SEED_AUDIT_LOGS),
      complianceAuditLogs: [
        {
          id: 'caud_seed_batch_1',
          ownerId: demoUid,
          actorUid: demoUid,
          actorLabel: 'Aarav Mehta (Demo Consumer)',
          eventType: 'batch_import',
          batchOrLot: 'BATCH-2025-K09',
          itemCount: 4,
          summary: 'Imported initial household & kitchen safety baseline batch (4 registered assets).',
          timestamp: now,
        },
        {
          id: 'caud_seed_recheck_1',
          ownerId: demoUid,
          actorUid: demoUid,
          actorLabel: 'TRACENEST Recall Engine',
          eventType: 'recall_check',
          productId: 'prod_demo_kettle',
          productName: 'Precision Pour Electric Kettle 1.0L',
          batchOrLot: 'BATCH-2025-K09',
          summary: 'Automated recall sweep matched SEED-BIS-2026-014 against batch BATCH-2025-K09.',
          timestamp: now,
        },
      ],
      lifecycleEvents: [],
      recallActions: [],
      publicPassports: [],
      cyberPassports: createDemoCyberPassports(demoUid),
      regulatorySources: structuredClone(SEED_REGULATORY_SOURCES),
      regulatoryDocuments: structuredClone(SEED_REGULATORY_DOCUMENTS),
      regulatoryObligations: createDemoObligations(demoUid),
      requirements: createDemoRequirements(demoUid),
      bomNodes: createDemoBomNodes(demoUid),
      engineeringChanges: createDemoEngineeringChanges(demoUid),
      agentLogs: createDemoHorizonAgentLogs(demoUid),
      mbseInterfaces: createDemoMbseInterfaces(demoUid),
      baselines: createDemoConfigurationBaselines(demoUid),
      adrs: createDemoAdrs(demoUid),
      workflows: createDemoAutonomousWorkflows(demoUid),
      workflowTraces: [],
      qualityCases: createDemoQualityCases(demoUid),
      claimReconciliations: [],
      materials: createDemoMaterials(demoUid),
      testLabReports: createDemoTestLabReports(demoUid),
      workInstructions: createDemoWorkInstructions(demoUid),
      manufacturingBatches: createDemoManufacturingBatches(demoUid),
      spareParts: createDemoSpareParts(demoUid),
      nexusProposals: createDemoNexusProposals(demoUid),
      collaborationNotes: [
        {
          id: 'collab_seed_kettle_01',
          productId: 'prod_demo_kettle',
          ownerId: demoUid,
          authorUid: demoUid,
          authorName: 'Aarav Mehta (Demo Consumer)',
          note: 'Confirm thermal cut-off batch code BATCH-2025-K09 against BIS advisory SEED-BIS-2026-014 before authorizing unit service.',
          assignee: 'Reliability Desk · Quality Lead',
          status: 'open',
          workspaceName: 'Global Reliability HQ',
          createdAt: now,
          updatedAt: now,
        },
      ],
      evidenceRecords: createDemoEvidenceRecords(demoUid),
    };
  }

  private loadFromDisk(): void {
    if (!this.persistPath) return;
    try {
      if (fs.existsSync(this.persistPath)) {
        const raw = fs.readFileSync(this.persistPath, 'utf8');
        const parsed = JSON.parse(raw) as StoreState;
        if (parsed && Array.isArray(parsed.notices) && Array.isArray(parsed.products)) {
          this.state = {
            ...parsed,
            complianceAuditLogs: Array.isArray((parsed as Partial<StoreState>).complianceAuditLogs)
              ? ((parsed as Partial<StoreState>).complianceAuditLogs as ComplianceAuditEntry[])
              : [],
            lifecycleEvents: Array.isArray(parsed.lifecycleEvents) ? parsed.lifecycleEvents : [],
            recallActions: Array.isArray(parsed.recallActions) ? parsed.recallActions : [],
            publicPassports: Array.isArray(parsed.publicPassports) ? parsed.publicPassports : [],
            cyberPassports:
              Array.isArray(parsed.cyberPassports) && parsed.cyberPassports.length > 0
                ? parsed.cyberPassports
                : createDemoCyberPassports('demo_consumer_01'),
            regulatorySources:
              Array.isArray(parsed.regulatorySources) && parsed.regulatorySources.length > 0
                ? parsed.regulatorySources
                : structuredClone(SEED_REGULATORY_SOURCES),
            regulatoryDocuments:
              Array.isArray(parsed.regulatoryDocuments) && parsed.regulatoryDocuments.length > 0
                ? parsed.regulatoryDocuments
                : structuredClone(SEED_REGULATORY_DOCUMENTS),
            regulatoryObligations:
              Array.isArray(parsed.regulatoryObligations) && parsed.regulatoryObligations.length > 0
                ? parsed.regulatoryObligations
                : createDemoObligations('demo_consumer_01'),
            requirements:
              Array.isArray(parsed.requirements) && parsed.requirements.length > 0
                ? parsed.requirements
                : createDemoRequirements('demo_consumer_01'),
            bomNodes:
              Array.isArray(parsed.bomNodes) && parsed.bomNodes.length > 0
                ? parsed.bomNodes
                : createDemoBomNodes('demo_consumer_01'),
            engineeringChanges:
              Array.isArray(parsed.engineeringChanges) && parsed.engineeringChanges.length > 0
                ? parsed.engineeringChanges
                : createDemoEngineeringChanges('demo_consumer_01'),
            agentLogs:
              Array.isArray(parsed.agentLogs) && parsed.agentLogs.length > 0
                ? parsed.agentLogs
                : createDemoHorizonAgentLogs('demo_consumer_01'),
            mbseInterfaces:
              Array.isArray(parsed.mbseInterfaces) && parsed.mbseInterfaces.length > 0
                ? parsed.mbseInterfaces
                : createDemoMbseInterfaces('demo_consumer_01'),
            baselines:
              Array.isArray(parsed.baselines) && parsed.baselines.length > 0
                ? parsed.baselines
                : createDemoConfigurationBaselines('demo_consumer_01'),
            adrs:
              Array.isArray(parsed.adrs) && parsed.adrs.length > 0
                ? parsed.adrs
                : createDemoAdrs('demo_consumer_01'),
            workflows:
              Array.isArray(parsed.workflows) && parsed.workflows.length > 0
                ? parsed.workflows
                : createDemoAutonomousWorkflows('demo_consumer_01'),
            workflowTraces: Array.isArray(parsed.workflowTraces) ? parsed.workflowTraces : [],
            qualityCases:
              Array.isArray(parsed.qualityCases) && parsed.qualityCases.length > 0
                ? parsed.qualityCases
                : createDemoQualityCases('demo_consumer_01'),
            claimReconciliations: Array.isArray(parsed.claimReconciliations)
              ? parsed.claimReconciliations
              : [],
            materials:
              Array.isArray(parsed.materials) && parsed.materials.length > 0
                ? parsed.materials
                : createDemoMaterials('demo_consumer_01'),
            testLabReports:
              Array.isArray(parsed.testLabReports) && parsed.testLabReports.length > 0
                ? parsed.testLabReports
                : createDemoTestLabReports('demo_consumer_01'),
            workInstructions:
              Array.isArray(parsed.workInstructions) && parsed.workInstructions.length > 0
                ? parsed.workInstructions
                : createDemoWorkInstructions('demo_consumer_01'),
            manufacturingBatches:
              Array.isArray(parsed.manufacturingBatches) && parsed.manufacturingBatches.length > 0
                ? parsed.manufacturingBatches
                : createDemoManufacturingBatches('demo_consumer_01'),
            spareParts:
              Array.isArray(parsed.spareParts) && parsed.spareParts.length > 0
                ? parsed.spareParts
                : createDemoSpareParts('demo_consumer_01'),
            nexusProposals:
              Array.isArray(parsed.nexusProposals) && parsed.nexusProposals.length > 0
                ? parsed.nexusProposals
                : createDemoNexusProposals('demo_consumer_01'),
            collaborationNotes: Array.isArray((parsed as Partial<StoreState>).collaborationNotes)
              ? ((parsed as Partial<StoreState>).collaborationNotes as ProductCollaborationNote[])
              : [],
            evidenceRecords:
              Array.isArray((parsed as Partial<StoreState>).evidenceRecords) &&
              ((parsed as Partial<StoreState>).evidenceRecords as EvidenceRecord[]).length > 0
                ? ((parsed as Partial<StoreState>).evidenceRecords as EvidenceRecord[])
                : createDemoEvidenceRecords('demo_consumer_01'),
          };
        }
      } else {
        this.saveToDisk();
      }
    } catch (err) {
      console.error('Failed to load store from disk, using initial seed state:', err);
    }
  }

  private saveToDisk(): void {
    if (!this.persistPath) return;
    try {
      const dir = path.dirname(this.persistPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      }
      const tempPath = `${this.persistPath}.${process.pid}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(this.state, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tempPath, this.persistPath);
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }

  private ensureSeedEvaluations(): void {
    if (this.state.matches.length === 0) {
      for (const product of this.state.products) {
        this.recheckProduct(product.id);
      }
    }
    if (this.state.lifecycleEvents.length === 0) {
      const demoUid = 'demo_consumer_01';
      for (const product of this.state.products.filter((p) => p.ownerId === demoUid)) {
        if (product.purchaseDate) {
          this.state.lifecycleEvents.push({
            id: `evt_seed_buy_${product.id}`,
            ownerId: demoUid,
            productId: product.id,
            stage: 'PURCHASE',
            title: `Purchased from ${product.seller || 'Retailer'}`,
            description: product.purchasePrice
              ? `Recorded purchase for ${product.currency || 'INR'} ${product.purchasePrice}.`
              : 'Recorded initial product purchase.',
            eventDate: product.purchaseDate,
            provenance: 'user_submitted_information',
            providerName: product.seller,
            cost: product.purchasePrice,
            createdAt: product.createdAt,
          });
        }
        this.state.lifecycleEvents.push({
          id: `evt_seed_reg_${product.id}`,
          ownerId: demoUid,
          productId: product.id,
          stage: 'REGISTRATION',
          title: 'Registered in TRACENEST Vault',
          description: `Digital Product Passport created with model ${product.modelNumber || 'not specified'}.`,
          eventDate: product.createdAt.slice(0, 10),
          provenance: 'platform_generated_analysis',
          createdAt: product.createdAt,
        });
      }
      this.state.lifecycleEvents.push({
        id: 'evt_seed_maint_purifier',
        ownerId: demoUid,
        productId: 'prod_demo_purifier',
        stage: 'MAINTENANCE',
        title: 'Replaced H13 HEPA Filter Cartridge',
        description: 'Routine 8-month filter replacement and intake vent vacuuming completed.',
        eventDate: '2026-09-14',
        provenance: 'user_submitted_information',
        providerName: 'Self-serviced',
        cost: '1850',
        createdAt: '2026-09-14T11:00:00.000Z',
      });
      this.state.recallActions.push({
        id: 'act_seed_kettle',
        ownerId: demoUid,
        productId: 'prod_demo_kettle',
        noticeId: 'notice_seed_kettle_01',
        stage: 'NOTICE_REVIEWED',
        outcome: 'information_requested',
        notes: 'Reviewed SEED-BIS-2026-014 and confirmed batch BATCH-2025-K09 on base label. Preparing service desk contact.',
        updatedAt: '2026-12-04T10:30:00.000Z',
        createdAt: '2026-12-04T10:00:00.000Z',
      });
      this.saveToDisk();
    }
  }

  getUserByEmail(email: string): StoredUserRecord | undefined {
    const lower = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === lower);
  }

  getUserByUid(uid: string): StoredUserRecord | undefined {
    return this.state.users.find((u) => u.uid === uid);
  }

  getRoleByUid = (uid: string): UserRole | undefined => {
    return this.getUserByUid(uid)?.role;
  };

  listUsersSanitized(): Array<Omit<StoredUserRecord, 'passwordHash' | 'resetTokenHash' | 'resetTokenExpiresAt'>> {
    return this.state.users.map(({ passwordHash: _p, resetTokenHash: _r, resetTokenExpiresAt: _e, ...safe }) => safe);
  }

  registerUser(input: { email: string; displayName: string; password: string }): StoredUserRecord {
    const existing = this.getUserByEmail(input.email);
    if (existing) {
      throw new Error('EMAIL_EXISTS');
    }
    const now = new Date().toISOString();
    const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const record: StoredUserRecord = {
      uid,
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName.trim(),
      passwordHash: hashPassword(input.password),
      role: 'consumer',
      emailVerified: false,
      emailAlertsEnabled: true,
      inAppAlertsEnabled: true,
      warrantyReminderDays: 30,
      createdAt: now,
      updatedAt: now,
    };
    this.state.users.push(record);
    this.saveToDisk();
    return record;
  }

  updateUserRole(targetUid: string, newRole: UserRole, actorUid: string): StoredUserRecord | null {
    const user = this.getUserByUid(targetUid);
    if (!user) return null;
    user.role = newRole;
    user.updatedAt = new Date().toISOString();
    this.appendAuditLog({
      actorUid,
      action: 'USER_ROLE_UPDATED',
      targetType: 'User',
      targetId: targetUid,
      summary: `Updated role for ${user.displayName} to ${newRole}.`,
    });
    this.saveToDisk();
    return user;
  }

  updateUserPreferences(
    uid: string,
    prefs: Partial<
      Pick<
        StoredUserRecord,
        | 'displayName'
        | 'emailAlertsEnabled'
        | 'inAppAlertsEnabled'
        | 'warrantyReminderDays'
        | 'phoneNumber'
        | 'smsAlertsEnabled'
        | 'emailDigestEnabled'
        | 'slackWebhookUrl'
        | 'discordWebhookUrl'
      >
    >,
  ): StoredUserRecord | null {
    const user = this.getUserByUid(uid);
    if (!user) return null;
    if (prefs.displayName !== undefined) user.displayName = prefs.displayName;
    if (prefs.emailAlertsEnabled !== undefined) user.emailAlertsEnabled = prefs.emailAlertsEnabled;
    if (prefs.inAppAlertsEnabled !== undefined) user.inAppAlertsEnabled = prefs.inAppAlertsEnabled;
    if (prefs.warrantyReminderDays !== undefined) user.warrantyReminderDays = prefs.warrantyReminderDays;
    if (prefs.phoneNumber !== undefined) user.phoneNumber = prefs.phoneNumber;
    if (prefs.smsAlertsEnabled !== undefined) user.smsAlertsEnabled = prefs.smsAlertsEnabled;
    if (prefs.emailDigestEnabled !== undefined) user.emailDigestEnabled = prefs.emailDigestEnabled;
    if (prefs.slackWebhookUrl !== undefined) user.slackWebhookUrl = prefs.slackWebhookUrl;
    if (prefs.discordWebhookUrl !== undefined) user.discordWebhookUrl = prefs.discordWebhookUrl;
    user.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return user;
  }

  createPasswordResetToken(email: string): string | null {
    const user = this.getUserByEmail(email);
    if (!user) return null;
    const rawToken = crypto.randomBytes(20).toString('hex');
    user.resetTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetTokenExpiresAt = Date.now() + 15 * 60 * 1000;
    this.saveToDisk();
    return rawToken;
  }

  resetPasswordWithToken(email: string, rawToken: string, newPassword: string): boolean {
    const user = this.getUserByEmail(email);
    if (!user || !user.resetTokenHash || !user.resetTokenExpiresAt) return false;
    if (Date.now() > user.resetTokenExpiresAt) return false;
    const incomingHash = crypto.createHash('sha256').update(rawToken).digest();
    const expectedHash = Buffer.from(user.resetTokenHash, 'hex');
    if (incomingHash.length !== expectedHash.length || !crypto.timingSafeEqual(incomingHash, expectedHash)) {
      return false;
    }
    user.passwordHash = hashPassword(newPassword);
    user.resetTokenHash = undefined;
    user.resetTokenExpiresAt = undefined;
    user.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return true;
  }

  // --- Products ---
  listProductsForOwner(ownerId: string): Product[] {
    return this.state.products.filter((p) => p.ownerId === ownerId);
  }

  getProductById(productId: string): Product | undefined {
    return this.state.products.find((p) => p.id === productId);
  }

  createProduct(ownerId: string, data: Omit<Product, 'id' | 'ownerId' | 'highestMatchStatus' | 'lastCheckedAt' | 'createdAt' | 'updatedAt'>): Product {
    const now = new Date().toISOString();
    const product: Product = {
      ...data,
      id: `prod_${crypto.randomBytes(6).toString('hex')}`,
      ownerId,
      highestMatchStatus: 'no_match',
      lastCheckedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    this.state.products.unshift(product);
    if (product.purchaseDate) {
      this.state.lifecycleEvents.unshift({
        id: `evt_${crypto.randomBytes(6).toString('hex')}`,
        ownerId,
        productId: product.id,
        stage: 'PURCHASE',
        title: product.seller ? `Purchased from ${product.seller}` : 'Product Purchased',
        description: product.purchasePrice
          ? `Recorded purchase for ${product.currency || 'INR'} ${product.purchasePrice}.`
          : 'Initial purchase date recorded.',
        eventDate: product.purchaseDate,
        provenance: 'user_submitted_information',
        providerName: product.seller,
        cost: product.purchasePrice,
        createdAt: now,
      });
    }
    this.state.lifecycleEvents.unshift({
      id: `evt_${crypto.randomBytes(6).toString('hex')}`,
      ownerId,
      productId: product.id,
      stage: 'REGISTRATION',
      title: 'Registered in TRACENEST Vault',
      description: `Product passport initialized for ${product.brand} ${product.name}.`,
      eventDate: now.slice(0, 10),
      provenance: 'platform_generated_analysis',
      createdAt: now,
    });
    this.appendComplianceAuditLog({
      ownerId,
      actorUid: ownerId,
      eventType: 'product_created',
      productId: product.id,
      productName: product.name,
      batchOrLot: product.batchNumber || product.lotNumber || undefined,
      summary: `Registered ${product.brand} ${product.name}${product.modelNumber ? ` (${product.modelNumber})` : ''} in Vault.`,
    });
    this.recheckProduct(product.id);
    this.ensureWarrantyAlertsForOwner(ownerId);
    this.saveToDisk();
    return product;
  }

  createProductsBatch(
    ownerId: string,
    items: Array<Omit<Product, 'id' | 'ownerId' | 'highestMatchStatus' | 'lastCheckedAt' | 'createdAt' | 'updatedAt'>>,
    sourceLabel = 'batch_scanner',
  ): { products: Product[]; matchCount: number } {
    const created: Product[] = [];
    let matchCount = 0;
    for (const item of items) {
      const product = this.createProduct(ownerId, item);
      created.push(product);
      if (product.highestMatchStatus !== 'no_match') {
        matchCount += 1;
      }
    }
    this.appendComplianceAuditLog({
      ownerId,
      actorUid: ownerId,
      eventType: 'batch_import',
      itemCount: created.length,
      batchOrLot: created
        .map((c) => c.batchNumber || c.lotNumber)
        .filter(Boolean)
        .slice(0, 3)
        .join(', ') || undefined,
      summary: `Batch imported ${created.length} item(s) via ${sourceLabel} (${matchCount} flagged for safety review).`,
    });
    this.saveToDisk();
    return { products: created, matchCount };
  }

  updateProduct(productId: string, updates: Partial<Omit<Product, 'id' | 'ownerId' | 'createdAt'>>): Product | null {
    const product = this.getProductById(productId);
    if (!product) return null;
    const changedKeys = Object.keys(updates).filter((k) => (updates as Record<string, unknown>)[k] !== undefined);
    Object.assign(product, updates, { updatedAt: new Date().toISOString() });
    this.appendComplianceAuditLog({
      ownerId: product.ownerId,
      actorUid: product.ownerId,
      eventType: 'product_modified',
      productId: product.id,
      productName: product.name,
      batchOrLot: product.batchNumber || product.lotNumber || undefined,
      summary: `Modified ${product.name} fields: ${changedKeys.slice(0, 6).join(', ') || 'metadata'}.`,
    });
    this.recheckProduct(product.id);
    this.ensureWarrantyAlertsForOwner(product.ownerId);
    if (product.passportShareId) {
      const sanitized = buildPublicPassportPayload(product, product.passportShareId, product.shareSettings);
      const existingIdx = this.state.publicPassports.findIndex((p) => p.shareId === product.passportShareId);
      if (existingIdx !== -1) {
        this.state.publicPassports[existingIdx] = sanitized;
      }
    }
    this.saveToDisk();
    return product;
  }

  deleteProduct(productId: string): boolean {
    const idx = this.state.products.findIndex((p) => p.id === productId);
    if (idx === -1) return false;
    const removed = this.state.products[idx];
    this.state.products.splice(idx, 1);
    this.state.matches = this.state.matches.filter((m) => m.productId !== productId);
    this.state.notifications = this.state.notifications.filter((n) => n.productId !== productId);
    this.state.lifecycleEvents = this.state.lifecycleEvents.filter((e) => e.productId !== productId);
    this.state.recallActions = this.state.recallActions.filter((a) => a.productId !== productId);
    this.state.publicPassports = this.state.publicPassports.filter((p) => p.productId !== productId);
    this.state.cyberPassports = this.state.cyberPassports.filter((c) => c.productId !== productId);
    this.state.requirements = this.state.requirements.filter((r) => r.productId !== productId);
    this.state.bomNodes = this.state.bomNodes.filter((b) => b.productId !== productId);
    this.state.engineeringChanges = this.state.engineeringChanges.filter((e) => e.productId !== productId);
    this.state.collaborationNotes = this.state.collaborationNotes.filter((c) => c.productId !== productId);
    this.appendComplianceAuditLog({
      ownerId: removed.ownerId,
      actorUid: removed.ownerId,
      eventType: 'product_deleted',
      productId: removed.id,
      productName: removed.name,
      summary: `Removed ${removed.brand} ${removed.name} from Vault inventory.`,
    });
    this.saveToDisk();
    return true;
  }

  // --- Notices ---
  listNotices(includeUnpublished: boolean): RecallNotice[] {
    if (includeUnpublished) return [...this.state.notices];
    return this.state.notices.filter((n) => n.status === 'published');
  }

  getNoticeById(noticeId: string): RecallNotice | undefined {
    return this.state.notices.find((n) => n.id === noticeId);
  }

  createNotice(
    actorUid: string,
    data: Omit<RecallNotice, 'id' | 'createdByUid' | 'createdAt' | 'updatedAt' | 'status' | 'verificationStatus'>,
  ): RecallNotice {
    const duplicate = this.state.notices.find(
      (n) => n.noticeCode.trim().toLowerCase() === data.noticeCode.trim().toLowerCase(),
    );
    if (duplicate) {
      throw new Error('DUPLICATE_NOTICE_CODE');
    }

    const now = new Date().toISOString();
    const notice: RecallNotice = {
      ...data,
      id: `notice_${crypto.randomBytes(6).toString('hex')}`,
      status: 'pending_verification',
      verificationStatus: 'pending',
      createdByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    };
    this.state.notices.unshift(notice);
    this.appendAuditLog({
      actorUid,
      action: 'NOTICE_DRAFT_CREATED',
      targetType: 'RecallNotice',
      targetId: notice.id,
      summary: `Created notice ${notice.noticeCode} (${notice.title}) in pending verification queue.`,
    });
    this.saveToDisk();
    return notice;
  }

  updateNotice(
    noticeId: string,
    actorUid: string,
    updates: Partial<Omit<RecallNotice, 'id' | 'createdByUid' | 'createdAt'>>,
  ): RecallNotice | null {
    const notice = this.getNoticeById(noticeId);
    if (!notice) return null;
    Object.assign(notice, updates, { updatedAt: new Date().toISOString() });
    this.appendAuditLog({
      actorUid,
      action: 'NOTICE_UPDATED',
      targetType: 'RecallNotice',
      targetId: notice.id,
      summary: `Updated details for notice ${notice.noticeCode}.`,
    });
    if (notice.status === 'published') {
      this.recheckAllProducts();
    }
    this.saveToDisk();
    return notice;
  }

  verifyNotice(noticeId: string, actorUid: string, decision: 'verified' | 'rejected', notes?: string): RecallNotice | null {
    const notice = this.getNoticeById(noticeId);
    if (!notice) return null;
    const now = new Date().toISOString();
    notice.verificationStatus = decision;
    notice.status = decision === 'verified' ? 'verified' : 'rejected';
    notice.verifiedByUid = actorUid;
    notice.lastReviewedAt = now;
    notice.updatedAt = now;
    if (notes) {
      notice.evidenceNotes = notes;
    }
    this.appendAuditLog({
      actorUid,
      action: decision === 'verified' ? 'NOTICE_VERIFIED' : 'NOTICE_REJECTED',
      targetType: 'RecallNotice',
      targetId: notice.id,
      summary: `${decision === 'verified' ? 'Verified' : 'Rejected'} notice ${notice.noticeCode}.`,
    });
    this.saveToDisk();
    return notice;
  }

  publishNotice(noticeId: string, actorUid: string): { notice: RecallNotice | null; newNotifications: number } {
    const notice = this.getNoticeById(noticeId);
    if (!notice) return { notice: null, newNotifications: 0 };
    const now = new Date().toISOString();
    notice.status = 'published';
    notice.verificationStatus = 'verified';
    notice.verifiedByUid = notice.verifiedByUid || actorUid;
    notice.lastReviewedAt = now;
    notice.updatedAt = now;
    this.appendAuditLog({
      actorUid,
      action: 'NOTICE_PUBLISHED',
      targetType: 'RecallNotice',
      targetId: notice.id,
      summary: `Published verified notice ${notice.noticeCode} to Recall Radar and triggered product matching.`,
    });
    const newNotifications = this.recheckAllProducts();
    this.saveToDisk();
    return { notice, newNotifications };
  }

  withdrawNotice(noticeId: string, actorUid: string, reason?: string): RecallNotice | null {
    const notice = this.getNoticeById(noticeId);
    if (!notice) return null;
    const now = new Date().toISOString();
    notice.status = 'withdrawn';
    notice.updatedAt = now;
    if (reason) {
      notice.evidenceNotes = `${notice.evidenceNotes ? `${notice.evidenceNotes}\n` : ''}Withdrawn: ${reason}`;
    }
    this.appendAuditLog({
      actorUid,
      action: 'NOTICE_WITHDRAWN',
      targetType: 'RecallNotice',
      targetId: notice.id,
      summary: `Withdrew notice ${notice.noticeCode}.`,
    });
    this.recheckAllProducts();
    this.saveToDisk();
    return notice;
  }

  // --- Matching & Notifications ---
  getMatchesForProduct(productId: string): ProductMatch[] {
    return this.state.matches.filter((m) => m.productId === productId);
  }

  recheckProduct(productId: string): { matches: ProductMatch[]; newNotifications: number } {
    const product = this.getProductById(productId);
    if (!product) return { matches: [], newNotifications: 0 };

    const now = new Date().toISOString();
    const { matches, highestMatchStatus } = evaluateProductAgainstAllNotices(
      product,
      this.state.notices,
      { evaluatedAt: now },
    );

    this.state.matches = this.state.matches.filter((m) => m.productId !== productId);
    this.state.matches.push(...matches);

    product.highestMatchStatus = highestMatchStatus;
    product.lastCheckedAt = now;

    let newNotifications = 0;
    for (const match of matches) {
      const notice = this.getNoticeById(match.noticeId);
      if (!notice) continue;
      if (shouldCreateNotification(match, product, notice, this.state.notifications)) {
        const owner = this.getUserByUid(product.ownerId);
        const matchStatus = match.matchStatus as 'confirmed_match' | 'potential_match';
        const dedupeKey = buildNotificationDedupeKey(product.ownerId, product.id, notice.id, matchStatus);
        const isConfirmed = matchStatus === 'confirmed_match';
        const notification: NotificationItem = {
          id: `notif_${crypto.randomBytes(6).toString('hex')}`,
          ownerId: product.ownerId,
          productId: product.id,
          noticeId: notice.id,
          dedupeKey,
          matchStatus,
          title: isConfirmed
            ? `Confirmed Identifier Match: ${product.name}`
            : `Potential Match Requires Review: ${product.name}`,
          message: `${match.evidence} Recommended action: ${notice.recommendedAction}`,
          deliveryChannel: owner?.emailAlertsEnabled ? 'email_and_in_app' : 'in_app',
          deliveryStatus: 'delivered',
          isRead: false,
          createdAt: now,
          updatedAt: now,
        };
        this.state.notifications.unshift(notification);
        newNotifications += 1;
      }
    }

    this.appendComplianceAuditLog({
      ownerId: product.ownerId,
      actorUid: product.ownerId,
      eventType: 'recall_check',
      productId: product.id,
      productName: product.name,
      batchOrLot: product.batchNumber || product.lotNumber || undefined,
      summary: `Executed safety & recall scan on ${product.name}: ${highestMatchStatus.replace('_', ' ')} (${matches.length} notice signal(s)).`,
    });

    this.saveToDisk();
    return { matches, newNotifications };
  }

  ensureWarrantyAlertsForOwner(ownerId: string): number {
    const owner = this.getUserByUid(ownerId);
    const windowDays = Math.min(30, owner?.warrantyReminderDays ?? 30);
    const products = this.listProductsForOwner(ownerId);
    let created = 0;
    for (const product of products) {
      const notif = buildWarrantyExpiryNotification(product, ownerId, this.state.notifications, {
        windowDays,
        deliveryChannel: owner?.emailAlertsEnabled ? 'email_and_in_app' : 'in_app',
        idFactory: () => `notif_${crypto.randomBytes(6).toString('hex')}`,
      });
      if (notif) {
        this.state.notifications.unshift(notif);
        created += 1;
      }
    }
    if (created > 0) {
      this.saveToDisk();
    }
    return created;
  }

  recheckAllProducts(): number {
    let totalNewNotifications = 0;
    for (const product of this.state.products) {
      const res = this.recheckProduct(product.id);
      totalNewNotifications += res.newNotifications;
    }
    return totalNewNotifications;
  }

  listNotificationsForOwner(ownerId: string): NotificationItem[] {
    this.ensureWarrantyAlertsForOwner(ownerId);
    return this.state.notifications.filter((n) => n.ownerId === ownerId);
  }

  markNotificationRead(notificationId: string, ownerId: string): NotificationItem | null {
    const notif = this.state.notifications.find(
      (n) => n.id === notificationId && n.ownerId === ownerId,
    );
    if (!notif) return null;
    notif.isRead = true;
    notif.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return notif;
  }

  listSources(): OfficialSource[] {
    return [...this.state.sources];
  }

  listAuditLogs(): AuditLogEntry[] {
    return [...this.state.auditLogs];
  }

  appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): AuditLogEntry {
    const actor = this.getUserByUid(entry.actorUid);
    const full: AuditLogEntry = {
      id: `audit_${crypto.randomBytes(6).toString('hex')}`,
      ...entry,
      actorLabel: actor?.displayName || entry.actorUid,
      createdAt: new Date().toISOString(),
    };
    this.state.auditLogs.unshift(full);
    this.saveToDisk();
    return full;
  }

  listComplianceAuditLogsForOwner(ownerId: string): ComplianceAuditEntry[] {
    return this.state.complianceAuditLogs
      .filter((entry) => entry.ownerId === ownerId)
      .slice(0, 200);
  }

  appendComplianceAuditLog(input: {
    ownerId: string;
    actorUid: string;
    eventType: ComplianceAuditEventType;
    productId?: string;
    productName?: string;
    batchOrLot?: string;
    itemCount?: number;
    summary: string;
  }): ComplianceAuditEntry {
    const actor = this.getUserByUid(input.actorUid);
    const entry: ComplianceAuditEntry = {
      id: `caud_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: input.ownerId,
      actorUid: input.actorUid,
      actorLabel: actor?.displayName || input.actorUid,
      eventType: input.eventType,
      productId: input.productId,
      productName: input.productName,
      batchOrLot: input.batchOrLot,
      itemCount: input.itemCount,
      summary: input.summary,
      timestamp: new Date().toISOString(),
    };
    this.state.complianceAuditLogs.unshift(entry);
    if (this.state.complianceAuditLogs.length > 500) {
      this.state.complianceAuditLogs.length = 500;
    }
    this.saveToDisk();
    return entry;
  }

  previewMatchesForNotice(noticeId: string): Array<{ product: Product; match: ProductMatch }> {
    const notice = this.getNoticeById(noticeId);
    if (!notice) return [];
    const results: Array<{ product: Product; match: ProductMatch }> = [];
    for (const product of this.state.products) {
      const { matches } = evaluateProductAgainstAllNotices(product, [notice], {
        includeUnpublishedForAdminPreview: true,
      });
      if (matches.length > 0) {
        results.push({ product, match: matches[0] });
      }
    }
    return results;
  }

  // --- Lifecycle Events ---
  listLifecycleEventsForOwner(ownerId: string): ProductLifecycleEvent[] {
    return this.state.lifecycleEvents
      .filter((e) => e.ownerId === ownerId)
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  }

  listLifecycleEventsForProduct(productId: string): ProductLifecycleEvent[] {
    return this.state.lifecycleEvents
      .filter((e) => e.productId === productId)
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  }

  addLifecycleEvent(
    input: Omit<ProductLifecycleEvent, 'id' | 'createdAt'>,
  ): ProductLifecycleEvent {
    const evt: ProductLifecycleEvent = {
      ...input,
      id: `evt_${crypto.randomBytes(6).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.state.lifecycleEvents.unshift(evt);
    this.saveToDisk();
    return evt;
  }

  // --- Recall Action Tracker ---
  listRecallActionsForOwner(ownerId: string, productId?: string): RecallActionRecord[] {
    return this.state.recallActions.filter(
      (a) => a.ownerId === ownerId && (!productId || a.productId === productId),
    );
  }

  upsertRecallAction(input: {
    ownerId: string;
    productId: string;
    noticeId: string;
    stage: RecallActionStage;
    outcome: RecallActionOutcome;
    notes: string;
    referenceNumber?: string;
  }): RecallActionRecord {
    const now = new Date().toISOString();
    const existing = this.state.recallActions.find(
      (a) =>
        a.ownerId === input.ownerId &&
        a.productId === input.productId &&
        a.noticeId === input.noticeId,
    );
    if (existing) {
      existing.stage = input.stage;
      existing.outcome = input.outcome;
      existing.notes = input.notes;
      existing.referenceNumber = input.referenceNumber;
      existing.updatedAt = now;
      this.saveToDisk();
      return existing;
    }

    const created: RecallActionRecord = {
      id: `act_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: input.ownerId,
      productId: input.productId,
      noticeId: input.noticeId,
      stage: input.stage,
      outcome: input.outcome,
      notes: input.notes,
      referenceNumber: input.referenceNumber,
      createdAt: now,
      updatedAt: now,
    };
    this.state.recallActions.unshift(created);
    this.saveToDisk();
    return created;
  }

  // --- Public Privacy-Sanitized QR Passports ---
  sharePublicPassport(
    productId: string,
    settings?: PassportShareSettings,
  ): { product: Product; passport: PublicProductPassport } | null {
    const product = this.getProductById(productId);
    if (!product) return null;
    const shareId = product.passportShareId || `tnp_${crypto.randomBytes(8).toString('hex')}`;
    const mergedSettings = settings ?? product.shareSettings;
    product.passportShareId = shareId;
    if (mergedSettings) {
      product.shareSettings = mergedSettings;
    }
    product.updatedAt = new Date().toISOString();

    const passport = buildPublicPassportPayload(product, shareId, product.shareSettings);
    const idx = this.state.publicPassports.findIndex((p) => p.shareId === shareId);
    if (idx !== -1) {
      this.state.publicPassports[idx] = passport;
    } else {
      this.state.publicPassports.push(passport);
    }
    this.saveToDisk();
    return { product, passport };
  }

  revokePublicPassport(productId: string): Product | null {
    const product = this.getProductById(productId);
    if (!product) return null;
    if (product.passportShareId) {
      this.state.publicPassports = this.state.publicPassports.filter(
        (p) => p.shareId !== product.passportShareId,
      );
      product.passportShareId = undefined;
      product.updatedAt = new Date().toISOString();
      this.saveToDisk();
    }
    return product;
  }

  getPublicPassportByShareId(shareId: string): PublicProductPassport | undefined {
    return this.state.publicPassports.find((p) => p.shareId === shareId);
  }

  // --- Release 3 (Apex Phase 1): Cyber Passports ---
  listCyberPassportsForOwner(ownerId: string): CyberPassport[] {
    return this.state.cyberPassports.filter((c) => c.ownerId === ownerId);
  }

  listAllCyberPassports(): CyberPassport[] {
    return [...this.state.cyberPassports];
  }

  getCyberPassportById(cyberId: string): CyberPassport | undefined {
    return this.state.cyberPassports.find((c) => c.id === cyberId);
  }

  createOrUpdateCyberPassport(
    ownerId: string,
    input: {
      productId: string;
      firmwareVersion: string;
      osOrRuntime?: string;
      supportEndDate?: string;
      sbomJson?: string;
    },
  ): CyberPassport {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const now = new Date().toISOString();
    let sbomFormat: CyberPassport['sbomFormat'] = 'manual';
    let sbomDocumentTitle: string | undefined;
    let parsedComponents: CyberSoftwareComponent[] | undefined;
    let parsedDependencies: CyberPassport['dependencies'] | undefined;

    if (input.sbomJson && input.sbomJson.trim()) {
      const parsed = parseSbomJson(input.sbomJson);
      sbomFormat = parsed.format;
      sbomDocumentTitle = parsed.title;
      parsedComponents = parsed.components;
      parsedDependencies = parsed.dependencies;
    }

    const existing = this.state.cyberPassports.find(
      (c) => c.productId === product.id && c.ownerId === ownerId,
    );
    if (existing) {
      existing.productName = product.name;
      existing.brand = product.brand;
      existing.firmwareVersion = input.firmwareVersion;
      existing.osOrRuntime = input.osOrRuntime;
      existing.supportEndDate = input.supportEndDate;
      if (parsedComponents) {
        existing.sbomFormat = sbomFormat;
        existing.sbomDocumentTitle = sbomDocumentTitle;
        existing.components = parsedComponents;
        existing.dependencies = parsedDependencies || [];
      }
      existing.reviewStatus = 'pending_review';
      existing.updatedAt = now;
      this.saveToDisk();
      return existing;
    }

    const created: CyberPassport = {
      id: `cyber_${crypto.randomBytes(6).toString('hex')}`,
      ownerId,
      productId: product.id,
      productName: product.name,
      brand: product.brand,
      firmwareVersion: input.firmwareVersion,
      osOrRuntime: input.osOrRuntime,
      supportEndDate: input.supportEndDate,
      sbomFormat,
      sbomDocumentTitle,
      components: parsedComponents ?? [],
      dependencies: parsedDependencies ?? [],
      advisories: [],
      updateHistory: [
        {
          id: `fw_${crypto.randomBytes(4).toString('hex')}`,
          version: input.firmwareVersion,
          releaseDate: now.slice(0, 10),
          notes: 'Initial firmware version recorded in Cyber Passport.',
        },
      ],
      reviewStatus: 'pending_review',
      provenance: 'user_submitted_information',
      createdAt: now,
      updatedAt: now,
    };
    this.state.cyberPassports.unshift(created);
    this.saveToDisk();
    return created;
  }

  addCyberComponent(
    cyberId: string,
    component: Omit<CyberSoftwareComponent, 'id'>,
  ): CyberPassport | null {
    const passport = this.getCyberPassportById(cyberId);
    if (!passport) return null;
    passport.components.push({
      ...component,
      id: `cmp_${crypto.randomBytes(4).toString('hex')}`,
    });
    passport.reviewStatus = 'pending_review';
    passport.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return passport;
  }

  importCyberSbom(cyberId: string, sbomJson: string): CyberPassport | null {
    const passport = this.getCyberPassportById(cyberId);
    if (!passport) return null;
    const parsed = parseSbomJson(sbomJson);
    passport.sbomFormat = parsed.format;
    passport.sbomDocumentTitle = parsed.title;
    passport.components = parsed.components;
    passport.dependencies = parsed.dependencies;
    passport.reviewStatus = 'pending_review';
    passport.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return passport;
  }

  addCyberAdvisory(
    cyberId: string,
    advisory: Omit<CyberAdvisoryRecord, 'id'>,
  ): CyberPassport | null {
    const passport = this.getCyberPassportById(cyberId);
    if (!passport) return null;
    passport.advisories.unshift({
      ...advisory,
      id: `adv_${crypto.randomBytes(4).toString('hex')}`,
    });
    passport.reviewStatus = 'pending_review';
    passport.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return passport;
  }

  addFirmwareUpdate(
    cyberId: string,
    update: Omit<FirmwareUpdateRecord, 'id'>,
  ): CyberPassport | null {
    const passport = this.getCyberPassportById(cyberId);
    if (!passport) return null;
    passport.updateHistory.unshift({
      ...update,
      id: `fw_${crypto.randomBytes(4).toString('hex')}`,
    });
    passport.firmwareVersion = update.version;
    passport.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return passport;
  }

  reviewCyberPassport(
    cyberId: string,
    actorUid: string,
    decision: Extract<CyberReviewStatus, 'verified' | 'rejected'>,
    notes?: string,
  ): CyberPassport | null {
    const passport = this.getCyberPassportById(cyberId);
    if (!passport) return null;
    passport.reviewStatus = decision;
    passport.reviewedByUid = actorUid;
    if (notes !== undefined) {
      passport.reviewerNotes = notes;
    }
    passport.updatedAt = new Date().toISOString();
    this.appendAuditLog({
      actorUid,
      action: decision === 'verified' ? 'CYBER_PASSPORT_VERIFIED' : 'CYBER_PASSPORT_REJECTED',
      targetType: 'CyberPassport',
      targetId: passport.id,
      summary: `${decision === 'verified' ? 'Verified' : 'Rejected'} cyber passport documentation for ${passport.productName}.`,
    });
    this.saveToDisk();
    return passport;
  }

  // --- Release 3 (Apex Phase 1): Regulatory Intelligence ---
  listRegulatorySources(): RegulatorySource[] {
    return [...this.state.regulatorySources];
  }

  listRegulatoryDocuments(includeUnapproved: boolean): RegulatoryDocument[] {
    if (includeUnapproved) return [...this.state.regulatoryDocuments];
    return this.state.regulatoryDocuments.filter((d) => d.status === 'approved');
  }

  getRegulatoryDocumentById(docId: string): RegulatoryDocument | undefined {
    return this.state.regulatoryDocuments.find((d) => d.id === docId);
  }

  createRegulatoryDocument(
    actorUid: string,
    input: {
      regCode: string;
      title: string;
      sourceId: string;
      applicableCategories: ProductCategory[];
      versionNumber: string;
      effectiveDate: string;
      summary: string;
      clauseText: string;
    },
  ): RegulatoryDocument {
    const duplicate = this.state.regulatoryDocuments.find(
      (d) => d.regCode.trim().toLowerCase() === input.regCode.trim().toLowerCase(),
    );
    if (duplicate) throw new Error('DUPLICATE_REG_CODE');

    const source = this.state.regulatorySources.find((s) => s.id === input.sourceId);
    if (!source) throw new Error('SOURCE_NOT_FOUND');

    const now = new Date().toISOString();
    const doc: RegulatoryDocument = {
      id: `regdoc_${crypto.randomBytes(6).toString('hex')}`,
      regCode: input.regCode,
      title: input.title,
      sourceId: source.id,
      sourceName: source.name,
      jurisdiction: source.jurisdiction,
      applicableCategories: input.applicableCategories,
      status: 'under_review',
      currentVersion: input.versionNumber,
      versions: [
        {
          versionNumber: input.versionNumber,
          effectiveDate: input.effectiveDate,
          summary: input.summary,
          clauseText: input.clauseText,
          createdByUid: actorUid,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    this.state.regulatoryDocuments.unshift(doc);
    this.appendAuditLog({
      actorUid,
      action: 'REGULATORY_DOC_CREATED',
      targetType: 'RegulatoryDocument',
      targetId: doc.id,
      summary: `Created regulatory record ${doc.regCode} (${doc.currentVersion}) for review.`,
    });
    this.saveToDisk();
    return doc;
  }

  addRegulatoryVersion(
    docId: string,
    actorUid: string,
    input: {
      versionNumber: string;
      effectiveDate: string;
      summary: string;
      clauseText: string;
    },
  ): RegulatoryDocument | null {
    const doc = this.getRegulatoryDocumentById(docId);
    if (!doc) return null;
    const now = new Date().toISOString();
    doc.versions.push({
      versionNumber: input.versionNumber,
      effectiveDate: input.effectiveDate,
      summary: input.summary,
      clauseText: input.clauseText,
      createdByUid: actorUid,
      createdAt: now,
    });
    doc.currentVersion = input.versionNumber;
    doc.status = 'under_review';
    doc.updatedAt = now;
    this.appendAuditLog({
      actorUid,
      action: 'REGULATORY_VERSION_ADDED',
      targetType: 'RegulatoryDocument',
      targetId: doc.id,
      summary: `Added version ${input.versionNumber} to ${doc.regCode}; queued for human approval.`,
    });
    this.saveToDisk();
    return doc;
  }

  reviewRegulatoryDocument(
    docId: string,
    actorUid: string,
    status: Extract<RegulatoryDocumentStatus, 'approved' | 'superseded' | 'under_review'>,
  ): RegulatoryDocument | null {
    const doc = this.getRegulatoryDocumentById(docId);
    if (!doc) return null;
    const now = new Date().toISOString();
    doc.status = status;
    doc.reviewerUid = actorUid;
    if (status === 'approved') {
      doc.approvedAt = now;
    }
    doc.updatedAt = now;
    this.appendAuditLog({
      actorUid,
      action: `REGULATORY_DOC_${status.toUpperCase()}`,
      targetType: 'RegulatoryDocument',
      targetId: doc.id,
      summary: `Marked ${doc.regCode} (${doc.currentVersion}) as ${status}.`,
    });
    this.saveToDisk();
    return doc;
  }

  listObligationsForOwner(ownerId: string): RegulatoryObligation[] {
    return this.state.regulatoryObligations
      .filter((o) => o.ownerId === ownerId)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  createObligation(
    ownerId: string,
    input: {
      documentId: string;
      title: string;
      category: ProductCategory;
      dueDate: string;
      evidenceNotes?: string;
      assigneeLabel?: string;
    },
  ): RegulatoryObligation {
    const regDoc = this.getRegulatoryDocumentById(input.documentId);
    if (!regDoc) throw new Error('REG_DOC_NOT_FOUND');

    const now = new Date().toISOString();
    const ob: RegulatoryObligation = {
      id: `ob_${crypto.randomBytes(6).toString('hex')}`,
      ownerId,
      documentId: regDoc.id,
      regCode: regDoc.regCode,
      title: input.title,
      category: input.category,
      dueDate: input.dueDate,
      status: 'not_started',
      evidenceNotes: input.evidenceNotes || '',
      assigneeLabel: input.assigneeLabel,
      createdAt: now,
      updatedAt: now,
    };
    this.state.regulatoryObligations.push(ob);
    this.saveToDisk();
    return ob;
  }

  updateObligation(
    obId: string,
    ownerId: string,
    updates: {
      status?: RegulatoryObligationStatus;
      evidenceNotes?: string;
      dueDate?: string;
      assigneeLabel?: string;
    },
  ): RegulatoryObligation | null {
    const ob = this.state.regulatoryObligations.find(
      (item) => item.id === obId && item.ownerId === ownerId,
    );
    if (!ob) return null;
    if (updates.status !== undefined) ob.status = updates.status;
    if (updates.evidenceNotes !== undefined) ob.evidenceNotes = updates.evidenceNotes;
    if (updates.dueDate !== undefined) ob.dueDate = updates.dueDate;
    if (updates.assigneeLabel !== undefined) ob.assigneeLabel = updates.assigneeLabel;
    ob.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return ob;
  }

  // --- Release 4 (TITAN Phase 1): Requirements, Multi-Level BOM & ECO Digital Thread ---
  listRequirementsForOwner(ownerId: string, productId?: string): ProductRequirement[] {
    return this.state.requirements.filter(
      (r) => r.ownerId === ownerId && (!productId || r.productId === productId),
    );
  }

  listAllRequirements(): ProductRequirement[] {
    return [...this.state.requirements];
  }

  getRequirementById(reqId: string): ProductRequirement | undefined {
    return this.state.requirements.find((r) => r.id === reqId);
  }

  createRequirement(
    ownerId: string,
    input: {
      productId: string;
      reqCode: string;
      title: string;
      description: string;
      reqType: RequirementType;
      priority: 'critical' | 'high' | 'standard';
      linkedRegDocId?: string;
      linkedBomIds?: string[];
      testEvidenceRef?: string;
      provenance?: ProductRequirement['provenance'];
    },
  ): ProductRequirement {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const now = new Date().toISOString();
    const created: ProductRequirement = {
      id: `req_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: product.ownerId,
      productId: product.id,
      reqCode: input.reqCode.trim(),
      title: input.title.trim(),
      description: input.description.trim(),
      reqType: input.reqType,
      status: 'draft',
      priority: input.priority,
      linkedRegDocId: input.linkedRegDocId || undefined,
      linkedBomIds: Array.isArray(input.linkedBomIds) ? input.linkedBomIds : [],
      testEvidenceRef: input.testEvidenceRef || undefined,
      provenance: input.provenance || 'user_submitted_information',
      createdAt: now,
      updatedAt: now,
    };
    this.state.requirements.unshift(created);
    this.saveToDisk();
    return created;
  }

  updateRequirement(
    reqId: string,
    updates: Partial<
      Pick<
        ProductRequirement,
        | 'title'
        | 'description'
        | 'reqType'
        | 'priority'
        | 'status'
        | 'linkedRegDocId'
        | 'linkedBomIds'
        | 'testEvidenceRef'
      >
    >,
  ): ProductRequirement | null {
    const reqItem = this.getRequirementById(reqId);
    if (!reqItem) return null;
    if (updates.title !== undefined) reqItem.title = updates.title;
    if (updates.description !== undefined) reqItem.description = updates.description;
    if (updates.reqType !== undefined) reqItem.reqType = updates.reqType;
    if (updates.priority !== undefined) reqItem.priority = updates.priority;
    if (updates.status !== undefined) reqItem.status = updates.status;
    if (updates.linkedRegDocId !== undefined) reqItem.linkedRegDocId = updates.linkedRegDocId || undefined;
    if (updates.linkedBomIds !== undefined) reqItem.linkedBomIds = updates.linkedBomIds;
    if (updates.testEvidenceRef !== undefined) reqItem.testEvidenceRef = updates.testEvidenceRef || undefined;
    reqItem.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return reqItem;
  }

  reviewRequirement(
    reqId: string,
    actorUid: string,
    decision: Extract<RequirementStatus, 'approved' | 'superseded' | 'in_review'>,
    notes?: string,
  ): ProductRequirement | null {
    const reqItem = this.getRequirementById(reqId);
    if (!reqItem) return null;
    reqItem.status = decision;
    reqItem.reviewerUid = actorUid;
    if (notes !== undefined) reqItem.reviewerNotes = notes;
    reqItem.updatedAt = new Date().toISOString();
    this.appendAuditLog({
      actorUid,
      action: `REQUIREMENT_${decision.toUpperCase()}`,
      targetType: 'ProductRequirement',
      targetId: reqItem.id,
      summary: `Marked requirement ${reqItem.reqCode} as ${decision}.`,
    });
    this.saveToDisk();
    return reqItem;
  }

  deleteRequirement(reqId: string): boolean {
    const idx = this.state.requirements.findIndex((r) => r.id === reqId);
    if (idx === -1) return false;
    this.state.requirements.splice(idx, 1);
    for (const eco of this.state.engineeringChanges) {
      eco.targetRequirementIds = eco.targetRequirementIds.filter((id) => id !== reqId);
    }
    this.saveToDisk();
    return true;
  }

  listBomNodesForOwner(ownerId: string, productId?: string): BomNode[] {
    return this.state.bomNodes.filter(
      (b) => b.ownerId === ownerId && (!productId || b.productId === productId),
    );
  }

  getBomNodeById(bomId: string): BomNode | undefined {
    return this.state.bomNodes.find((b) => b.id === bomId);
  }

  createBomNode(
    _ownerId: string,
    input: {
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
    },
  ): BomNode {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const now = new Date().toISOString();
    const created: BomNode = {
      id: `bom_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: product.ownerId,
      productId: product.id,
      parentId: input.parentId || undefined,
      partNumber: input.partNumber.trim(),
      revision: input.revision.trim(),
      name: input.name.trim(),
      nodeType: input.nodeType,
      quantity: input.quantity,
      unit: input.unit.trim() || 'pcs',
      supplierName: input.supplierName?.trim() || undefined,
      lifecycleState: input.lifecycleState,
      cyberComponentId: input.cyberComponentId?.trim() || undefined,
      specNotes: input.specNotes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    this.state.bomNodes.push(created);
    this.saveToDisk();
    return created;
  }

  deleteBomNode(bomId: string): boolean {
    const idx = this.state.bomNodes.findIndex((b) => b.id === bomId);
    if (idx === -1) return false;
    const deleted = this.state.bomNodes[idx];
    this.state.bomNodes.splice(idx, 1);
    for (const child of this.state.bomNodes) {
      if (child.parentId === bomId) {
        child.parentId = deleted.parentId;
      }
    }
    for (const reqItem of this.state.requirements) {
      reqItem.linkedBomIds = reqItem.linkedBomIds.filter((id) => id !== bomId);
    }
    for (const eco of this.state.engineeringChanges) {
      eco.targetBomIds = eco.targetBomIds.filter((id) => id !== bomId);
    }
    this.saveToDisk();
    return true;
  }

  listEcosForOwner(ownerId: string, productId?: string): EngineeringChangeOrder[] {
    return this.state.engineeringChanges.filter(
      (e) => e.ownerId === ownerId && (!productId || e.productId === productId),
    );
  }

  listAllEcos(): EngineeringChangeOrder[] {
    return [...this.state.engineeringChanges];
  }

  getEcoById(ecoId: string): EngineeringChangeOrder | undefined {
    return this.state.engineeringChanges.find((e) => e.id === ecoId);
  }

  analyzeEngineeringImpact(
    ownerId: string,
    targetBomIds: string[],
    targetRequirementIds: string[],
  ): DigitalThreadImpactResult {
    return computeDigitalThreadImpact({
      targetBomIds,
      targetRequirementIds,
      bomNodes: this.listBomNodesForOwner(ownerId),
      requirements: this.listRequirementsForOwner(ownerId),
      products: this.listProductsForOwner(ownerId),
      cyberPassports: this.listCyberPassportsForOwner(ownerId),
      regulatoryDocuments: this.listRegulatoryDocuments(true),
      matches: this.state.matches,
    });
  }

  createEco(
    actorUid: string,
    input: {
      productId: string;
      ecoNumber: string;
      title: string;
      reason: string;
      severity: EcoSeverity;
      targetBomIds: string[];
      targetRequirementIds: string[];
    },
  ): { eco: EngineeringChangeOrder; impact: DigitalThreadImpactResult } {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const impact = this.analyzeEngineeringImpact(
      product.ownerId,
      input.targetBomIds,
      input.targetRequirementIds,
    );
    const now = new Date().toISOString();
    const created: EngineeringChangeOrder = {
      id: `eco_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: product.ownerId,
      productId: product.id,
      ecoNumber: input.ecoNumber.trim(),
      title: input.title.trim(),
      reason: input.reason.trim(),
      severity: input.severity,
      status: 'impact_analyzed',
      targetBomIds: input.targetBomIds,
      targetRequirementIds: input.targetRequirementIds,
      impactSummary: impact.summary,
      createdAt: now,
      updatedAt: now,
    };
    this.state.engineeringChanges.unshift(created);
    this.appendAuditLog({
      actorUid,
      action: 'ECO_CREATED_AND_ANALYZED',
      targetType: 'EngineeringChangeOrder',
      targetId: created.id,
      summary: `Created ${created.ecoNumber} (${created.severity}): ${impact.summary}`,
    });
    this.saveToDisk();
    return { eco: created, impact };
  }

  reviewEco(
    ecoId: string,
    actorUid: string,
    decision: Extract<EcoStatus, 'approved' | 'rejected' | 'implemented'>,
    notes?: string,
  ): EngineeringChangeOrder | null {
    const eco = this.getEcoById(ecoId);
    if (!eco) return null;
    eco.status = decision;
    eco.reviewerUid = actorUid;
    if (notes !== undefined) eco.reviewerNotes = notes;
    eco.updatedAt = new Date().toISOString();
    this.appendAuditLog({
      actorUid,
      action: `ECO_${decision.toUpperCase()}`,
      targetType: 'EngineeringChangeOrder',
      targetId: eco.id,
      summary: `Marked ${eco.ecoNumber} as ${decision}.`,
    });
    this.saveToDisk();
    return eco;
  }

  // --- Horizon Omega V30: AI Council, Forensics, MBSE & Autonomous Workflows ---

  getGraphRagForOwner(ownerId: string, query: string, productId?: string) {
    return buildGraphRagContext({
      query,
      productId,
      products: this.listProductsForOwner(ownerId),
      bomNodes: this.listBomNodesForOwner(ownerId),
      requirements: this.listRequirementsForOwner(ownerId),
      cyberPassports: this.listCyberPassportsForOwner(ownerId),
      notices: this.state.notices.filter((n) => n.status === 'published'),
      ecos: this.listEcosForOwner(ownerId),
    });
  }

  listAgentLogsForOwner(ownerId: string, isReviewer = false): HorizonAgentExecutionLog[] {
    if (isReviewer) {
      return [...this.state.agentLogs].slice(0, 60);
    }
    return this.state.agentLogs.filter((l) => l.ownerId === ownerId).slice(0, 60);
  }

  recordAgentExecutionLog(log: HorizonAgentExecutionLog): HorizonAgentExecutionLog {
    this.state.agentLogs.unshift(log);
    if (this.state.agentLogs.length > 150) {
      this.state.agentLogs = this.state.agentLogs.slice(0, 150);
    }
    this.appendAuditLog({
      actorUid: log.ownerId,
      action: log.injectionBlocked ? 'HORIZON_AGENT_INJECTION_BLOCKED' : 'HORIZON_AGENT_EXECUTED',
      targetType: 'HorizonAgentExecutionLog',
      targetId: log.id,
      summary: `${log.agentId} (${log.verificationStatus}, ${log.latencyMs}ms): ${log.promptSummary}`,
    });
    this.saveToDisk();
    return log;
  }

  reviewAgentLog(logId: string, reviewerUid: string): HorizonAgentExecutionLog | null {
    const found = this.state.agentLogs.find((l) => l.id === logId);
    if (!found) return null;
    found.verificationStatus = 'human_approved';
    found.humanReviewedByUid = reviewerUid;
    found.humanReviewedAt = new Date().toISOString();
    this.saveToDisk();
    return found;
  }

  runForensicsForOwner(ownerId: string): ForensicAuditReport {
    const products = this.listProductsForOwner(ownerId);
    const productIds = new Set(products.map((p) => p.id));
    return runProductForensicsAudit({
      products,
      cyberPassports: this.listCyberPassportsForOwner(ownerId),
      bomNodes: this.listBomNodesForOwner(ownerId),
      notices: this.state.notices,
      lifecycleEvents: this.state.lifecycleEvents.filter((e) => productIds.has(e.productId)),
    });
  }

  listMbseInterfacesForOwner(ownerId: string, productId?: string): MbseInterfaceLink[] {
    return this.state.mbseInterfaces.filter(
      (i) => i.ownerId === ownerId && (!productId || i.productId === productId),
    );
  }

  createMbseInterface(
    ownerId: string,
    input: {
      productId: string;
      interfaceCode: string;
      title: string;
      interfaceType: MbseInterfaceType;
      sourceBomId: string;
      targetBomId: string;
      protocolOrSpec: string;
      safetyCritical: boolean;
      verifiedByRequirementId?: string;
    },
  ): MbseInterfaceLink {
    const now = new Date().toISOString();
    const created: MbseInterfaceLink = {
      id: `if_${crypto.randomBytes(6).toString('hex')}`,
      ownerId,
      productId: input.productId,
      interfaceCode: input.interfaceCode.trim(),
      title: input.title.trim(),
      interfaceType: input.interfaceType,
      sourceBomId: input.sourceBomId,
      targetBomId: input.targetBomId,
      protocolOrSpec: input.protocolOrSpec.trim(),
      safetyCritical: input.safetyCritical,
      verifiedByRequirementId: input.verifiedByRequirementId?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    this.state.mbseInterfaces.unshift(created);
    this.saveToDisk();
    return created;
  }

  listBaselinesForOwner(ownerId: string, productId?: string): ConfigurationBaseline[] {
    return this.state.baselines.filter(
      (b) => b.ownerId === ownerId && (!productId || b.productId === productId),
    );
  }

  createBaselineSnapshot(
    actorUid: string,
    input: {
      productId: string;
      baselineTag: string;
      title: string;
      snapshotVersion: string;
      notes: string;
    },
  ): ConfigurationBaseline {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const reqs = this.listRequirementsForOwner(product.ownerId, product.id);
    const bom = this.listBomNodesForOwner(product.ownerId, product.id);
    const ecos = this.listEcosForOwner(product.ownerId, product.id);
    const gate = this.evaluateReleaseGate(product.id);

    const created: ConfigurationBaseline = {
      id: `base_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: product.ownerId,
      productId: product.id,
      baselineTag: input.baselineTag.trim(),
      title: input.title.trim(),
      snapshotVersion: input.snapshotVersion.trim(),
      bomCount: bom.length,
      requirementCount: reqs.length,
      approvedRequirementCount: reqs.filter((r) => r.status === 'approved').length,
      openEcoCount: ecos.filter((e) => e.status !== 'approved' && e.status !== 'implemented').length,
      gateState: gate?.readyForRelease ? 'frozen' : 'blocked',
      notes: input.notes.trim(),
      createdByUid: actorUid,
      createdAt: new Date().toISOString(),
    };
    this.state.baselines.unshift(created);
    this.appendAuditLog({
      actorUid,
      action: 'MBSE_BASELINE_CREATED',
      targetType: 'ConfigurationBaseline',
      targetId: created.id,
      summary: `Captured baseline ${created.baselineTag} (${created.gateState}) for ${product.name}.`,
    });
    this.saveToDisk();
    return created;
  }

  listAdrsForOwner(ownerId: string, productId?: string): ArchitecturalDecisionRecord[] {
    return this.state.adrs.filter(
      (a) => a.ownerId === ownerId && (!productId || a.productId === productId),
    );
  }

  createAdr(
    actorUid: string,
    input: {
      productId: string;
      adrNumber: string;
      title: string;
      context: string;
      decision: string;
      consequences: string;
      status: AdrStatus;
      linkedRequirementIds: string[];
    },
  ): ArchitecturalDecisionRecord {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');
    const now = new Date().toISOString();
    const created: ArchitecturalDecisionRecord = {
      id: `adr_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: product.ownerId,
      productId: product.id,
      adrNumber: input.adrNumber.trim(),
      title: input.title.trim(),
      context: input.context.trim(),
      decision: input.decision.trim(),
      consequences: input.consequences.trim(),
      status: input.status,
      linkedRequirementIds: input.linkedRequirementIds,
      createdByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    };
    this.state.adrs.unshift(created);
    this.saveToDisk();
    return created;
  }

  evaluateReleaseGate(productId: string): ReleaseGateReport | null {
    const product = this.getProductById(productId);
    if (!product) return null;
    const cyber = this.state.cyberPassports.find((c) => c.productId === productId);
    return verifyProductReleaseGate({
      product,
      requirements: this.listRequirementsForOwner(product.ownerId, productId),
      bomNodes: this.listBomNodesForOwner(product.ownerId, productId),
      ecos: this.listEcosForOwner(product.ownerId, productId),
      cyberPassport: cyber,
      matches: this.state.matches.filter((m) => m.productId === productId),
      interfaces: this.listMbseInterfacesForOwner(product.ownerId, productId),
    });
  }

  listWorkflowsForOwner(ownerId: string): AutonomousWorkflow[] {
    return this.state.workflows.filter((w) => w.ownerId === ownerId);
  }

  listWorkflowTracesForOwner(ownerId: string): WorkflowExecutionTrace[] {
    return this.state.workflowTraces.filter((t) => t.ownerId === ownerId).slice(0, 30);
  }

  createWorkflow(
    ownerId: string,
    input: {
      name: string;
      version: string;
      description: string;
      triggerType: AutonomousWorkflow['triggerType'];
      steps: WorkflowStep[];
    },
  ): AutonomousWorkflow {
    const now = new Date().toISOString();
    const created: AutonomousWorkflow = {
      id: `wf_${crypto.randomBytes(6).toString('hex')}`,
      ownerId,
      name: input.name.trim(),
      version: input.version.trim() || '1.0.0',
      description: input.description.trim(),
      triggerType: input.triggerType,
      status: 'pending_approval',
      humanApprovalConfirmed: false,
      steps: input.steps,
      createdAt: now,
      updatedAt: now,
    };
    this.state.workflows.unshift(created);
    this.saveToDisk();
    return created;
  }

  activateWorkflow(workflowId: string, actorUid: string, confirmed: boolean): AutonomousWorkflow | null {
    const idx = this.state.workflows.findIndex((w) => w.id === workflowId);
    if (idx === -1) return null;
    const updated = activateWorkflowWithGate(this.state.workflows[idx], {
      approvedByUid: actorUid,
      confirmed,
    });
    this.state.workflows[idx] = updated;
    this.appendAuditLog({
      actorUid,
      action: 'WORKFLOW_ACTIVATED_WITH_HUMAN_GATE',
      targetType: 'AutonomousWorkflow',
      targetId: updated.id,
      summary: `Operator confirmed and activated workflow "${updated.name}" (${updated.version}).`,
    });
    this.saveToDisk();
    return updated;
  }

  runWorkflowReplay(workflowId: string, actorUid: string): WorkflowExecutionTrace | null {
    const wf = this.state.workflows.find((w) => w.id === workflowId);
    if (!wf) return null;
    const ownerProducts = this.listProductsForOwner(wf.ownerId);
    const matchedRecallCount = ownerProducts.filter(
      (p) => p.highestMatchStatus === 'confirmed_match' || p.highestMatchStatus === 'potential_match',
    ).length;
    const eolBomCount = this.listBomNodesForOwner(wf.ownerId).filter(
      (b) => b.lifecycleState === 'eol' || b.lifecycleState === 'single_source_risk',
    ).length;
    const trace = executeWorkflowReplay(wf, {
      matchedRecallCount,
      eolBomCount,
      actorUid,
    });
    this.state.workflowTraces.unshift(trace);
    if (this.state.workflowTraces.length > 50) {
      this.state.workflowTraces = this.state.workflowTraces.slice(0, 50);
    }
    this.saveToDisk();
    return trace;
  }

  // --- Release 7 (GOD MODE V3.0 OMNIVERSE): Quality CAPA Cases, Claim Reconciliations & Eval ---

  listQualityCasesForOwner(ownerId: string, productId?: string): QualityCaseRecord[] {
    return this.state.qualityCases.filter(
      (c) => c.ownerId === ownerId && (!productId || c.productId === productId),
    );
  }

  getQualityCaseById(caseId: string): QualityCaseRecord | null {
    return this.state.qualityCases.find((c) => c.id === caseId) ?? null;
  }

  createQualityCase(
    actorUid: string,
    input: {
      productId: string;
      caseNumber: string;
      title: string;
      inspectionType: QualityInspectionType;
      severity: QualityCaseSeverity;
      defectSummary: string;
      containmentAction: string;
      rootCause: string;
      capaPlan: string;
      linkedBomIds?: string[];
      linkedEcoId?: string;
    },
  ): QualityCaseRecord {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const now = new Date().toISOString();
    const created: QualityCaseRecord = {
      id: `qcase_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: product.ownerId,
      productId: product.id,
      caseNumber: input.caseNumber.trim(),
      title: input.title.trim(),
      inspectionType: input.inspectionType,
      severity: input.severity,
      status: 'open',
      defectSummary: input.defectSummary.trim(),
      containmentAction: input.containmentAction.trim(),
      rootCause: input.rootCause.trim(),
      capaPlan: input.capaPlan.trim(),
      linkedBomIds: input.linkedBomIds ?? [],
      linkedEcoId: input.linkedEcoId?.trim() || undefined,
      createdByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    };
    this.state.qualityCases.unshift(created);
    this.appendAuditLog({
      actorUid,
      action: 'OMNIVERSE_QUALITY_CASE_CREATED',
      targetType: 'QualityCaseRecord',
      targetId: created.id,
      summary: `Opened ${created.caseNumber} (${created.severity}) for ${product.name}: ${created.title}.`,
    });
    this.saveToDisk();
    return created;
  }

  updateQualityCase(
    caseId: string,
    actorUid: string,
    patch: {
      status?: QualityCaseStatus;
      containmentAction?: string;
      rootCause?: string;
      capaPlan?: string;
    },
  ): QualityCaseRecord | null {
    const idx = this.state.qualityCases.findIndex((c) => c.id === caseId);
    if (idx === -1) return null;
    const prev = this.state.qualityCases[idx];
    const next: QualityCaseRecord = {
      ...prev,
      status: patch.status ?? prev.status,
      containmentAction: patch.containmentAction !== undefined ? patch.containmentAction.trim() : prev.containmentAction,
      rootCause: patch.rootCause !== undefined ? patch.rootCause.trim() : prev.rootCause,
      capaPlan: patch.capaPlan !== undefined ? patch.capaPlan.trim() : prev.capaPlan,
      updatedAt: new Date().toISOString(),
    };
    this.state.qualityCases[idx] = next;
    this.appendAuditLog({
      actorUid,
      action: 'OMNIVERSE_QUALITY_CASE_UPDATED',
      targetType: 'QualityCaseRecord',
      targetId: next.id,
      summary: `Updated CAPA ${next.caseNumber} status to ${next.status}.`,
    });
    this.saveToDisk();
    return next;
  }

  listClaimReconciliationsForOwner(ownerId: string): ClaimReconciliationRecord[] {
    return this.state.claimReconciliations.filter((r) => r.ownerId === ownerId);
  }

  listClaimConflictsForOwner(ownerId: string): ClaimConflictCandidate[] {
    const products = this.listProductsForOwner(ownerId);
    const cyberPassports = this.listCyberPassportsForOwner(ownerId);
    const productIds = new Set(products.map((p) => p.id));
    const matches = this.state.matches.filter((m) => productIds.has(m.productId));
    const reconciliations = this.listClaimReconciliationsForOwner(ownerId);

    return detectClaimConflicts({
      products,
      cyberPassports,
      notices: this.state.notices,
      matches,
      reconciliations,
    });
  }

  reconcileClaimConflict(
    actorUid: string,
    input: {
      conflictKey: string;
      productId: string;
      fieldLabel: string;
      preservedClaims: Array<{ sourceLabel: string; value: string }>;
      chosenResolution: string;
      adjudicationNotes: string;
      status: 'resolved_human_verified' | 'escalated_pending_evidence';
    },
  ): ClaimReconciliationRecord {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');

    const now = new Date().toISOString();
    const record: ClaimReconciliationRecord = {
      id: `rec_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: product.ownerId,
      conflictKey: input.conflictKey.trim(),
      productId: product.id,
      fieldLabel: input.fieldLabel.trim(),
      preservedClaims: input.preservedClaims.map((c) => ({
        sourceLabel: c.sourceLabel.trim(),
        value: c.value.trim(),
      })),
      chosenResolution: input.chosenResolution.trim(),
      adjudicationNotes: input.adjudicationNotes.trim(),
      status: input.status,
      adjudicatedByUid: actorUid,
      adjudicatedAt: now,
    };

    const existingIdx = this.state.claimReconciliations.findIndex(
      (r) => r.ownerId === product.ownerId && r.conflictKey === record.conflictKey,
    );
    if (existingIdx >= 0) {
      this.state.claimReconciliations[existingIdx] = record;
    } else {
      this.state.claimReconciliations.unshift(record);
    }

    this.appendAuditLog({
      actorUid,
      action: 'OMNIVERSE_CLAIM_RECONCILED',
      targetType: 'ClaimReconciliationRecord',
      targetId: record.id,
      summary: `Adjudicated conflict "${record.fieldLabel}" (${record.status}) while preserving ${record.preservedClaims.length} claims.`,
    });
    this.saveToDisk();
    return record;
  }

  runAiEvalForOwner(ownerId: string, isReviewer: boolean): AiEvalSuiteReport {
    return runDeterministicAiEvalSuite({
      agentLogs: this.listAgentLogsForOwner(ownerId, isReviewer),
      products: this.listProductsForOwner(ownerId),
    });
  }

  getIntegrationConnectorsStatus(params: {
    geminiConfigured: boolean;
    googleChatClientConfigured: boolean;
    firebaseClientConfigured: boolean;
  }): IntegrationConnectorSpec[] {
    return buildIntegrationConnectorRegistry(params);
  }

  // --- Release 8 (TITAN SINGULARITY V4.0): Systems 81-120 & NEXUS AI Brain ---

  getTitanWorkspaceForOwner(ownerId: string, productId?: string) {
    const products = this.listProductsForOwner(ownerId);
    const productIds = new Set(products.map((p) => p.id));
    const filterByProd = <T extends { productId: string; ownerId: string }>(items: T[]) =>
      items.filter((i) => i.ownerId === ownerId && (!productId || i.productId === productId));

    return {
      products,
      bomNodes: this.listBomNodesForOwner(ownerId, productId),
      requirements: this.listRequirementsForOwner(ownerId, productId),
      ecos: this.listEcosForOwner(ownerId, productId),
      qualityCases: this.listQualityCasesForOwner(ownerId, productId),
      cyberPassports: this.listCyberPassportsForOwner(ownerId),
      matches: this.state.matches.filter((m) => productIds.has(m.productId) && (!productId || m.productId === productId)),
      notices: this.state.notices.filter((n) => n.status === 'published'),
      lifecycleEvents: this.state.lifecycleEvents.filter((e) => e.ownerId === ownerId && (!productId || e.productId === productId)),
      materials: filterByProd(this.state.materials),
      testLabReports: filterByProd(this.state.testLabReports),
      workInstructions: filterByProd(this.state.workInstructions),
      manufacturingBatches: filterByProd(this.state.manufacturingBatches),
      spareParts: filterByProd(this.state.spareParts),
      nexusProposals: filterByProd(this.state.nexusProposals),
    };
  }

  getMaterialById(materialId: string): MaterialDeclaration | undefined {
    return this.state.materials.find((m) => m.id === materialId);
  }

  createMaterialDeclaration(
    actorUid: string,
    input: {
      productId: string;
      bomNodeId?: string;
      materialCode: string;
      materialName: string;
      materialClass: MaterialDeclaration['materialClass'];
      massGrams: number;
      recycledPct: number;
      recyclablePct: number;
      originCountry: string;
      supplierName: string;
      supplierLotCode: string;
      restrictedSubstances?: RestrictedSubstanceEntry[];
      validFrom?: string;
    },
  ): MaterialDeclaration {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');
    const now = new Date().toISOString();
    const subs = input.restrictedSubstances ?? [];
    const hasFlag = subs.some((s) => s.status === 'restricted_flag');

    const created: MaterialDeclaration = {
      id: `mat_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: product.ownerId,
      productId: product.id,
      bomNodeId: input.bomNodeId?.trim() || undefined,
      materialCode: input.materialCode.trim(),
      materialName: input.materialName.trim(),
      materialClass: input.materialClass,
      massGrams: input.massGrams,
      recycledPct: input.recycledPct,
      recyclablePct: input.recyclablePct,
      originCountry: input.originCountry.trim().toUpperCase(),
      supplierName: input.supplierName.trim(),
      supplierLotCode: input.supplierLotCode.trim(),
      restrictedSubstances: subs,
      reviewStatus: hasFlag ? 'flagged' : 'pending_review',
      provenance: 'user_submitted_information',
      validFrom: input.validFrom?.trim() || now.slice(0, 10),
      recordedAt: now,
      updatedAt: now,
    };
    this.state.materials.unshift(created);
    this.appendAuditLog({
      actorUid,
      action: 'TITAN_MATERIAL_DECLARED',
      targetType: 'MaterialDeclaration',
      targetId: created.id,
      summary: `Declared material ${created.materialCode} (${created.massGrams}g) for ${product.name}.`,
    });
    this.saveToDisk();
    return created;
  }

  reviewMaterialDeclaration(
    materialId: string,
    reviewerUid: string,
    reviewStatus: MaterialReviewStatus,
    notes?: string,
  ): MaterialDeclaration | null {
    const mat = this.getMaterialById(materialId);
    if (!mat) return null;
    mat.reviewStatus = reviewStatus;
    mat.reviewerUid = reviewerUid;
    if (notes !== undefined) {
      mat.reviewerNotes = notes.trim();
    }
    mat.updatedAt = new Date().toISOString();
    this.appendAuditLog({
      actorUid: reviewerUid,
      action: 'TITAN_MATERIAL_REVIEWED',
      targetType: 'MaterialDeclaration',
      targetId: mat.id,
      summary: `Reviewer marked material ${mat.materialCode} as ${reviewStatus}.`,
    });
    this.saveToDisk();
    return mat;
  }

  createTestLabReport(
    actorUid: string,
    input: {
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
    },
  ): TestLabReport {
    const product = this.getProductById(input.productId);
    if (!product) throw new Error('PRODUCT_NOT_FOUND');
    const now = new Date().toISOString();
    const created: TestLabReport = {
      id: `lab_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: product.ownerId,
      productId: product.id,
      reportCode: input.reportCode.trim(),
      procedureName: input.procedureName.trim(),
      labName: input.labName.trim(),
      equipmentId: input.equipmentId.trim(),
      calibrationExpiresAt: input.calibrationExpiresAt.trim(),
      sampleBatch: input.sampleBatch.trim(),
      measuredOutcome: input.measuredOutcome.trim(),
      passed: input.passed,
      linkedRequirementId: input.linkedRequirementId?.trim() || undefined,
      recordedByUid: actorUid,
      provenance: 'user_submitted_information',
      nonCertificationNotice:
        'User-entered test report; verify accredited laboratory certificate before external regulatory submission.',
      recordedAt: now,
    };
    this.state.testLabReports.unshift(created);
    this.appendAuditLog({
      actorUid,
      action: 'TITAN_LAB_REPORT_RECORDED',
      targetType: 'TestLabReport',
      targetId: created.id,
      summary: `Recorded lab report ${created.reportCode} (${created.passed ? 'PASS' : 'FAIL'}) for ${product.name}.`,
    });
    this.saveToDisk();
    return created;
  }

  getWorkInstructionById(wiId: string): WorkInstructionRecord | undefined {
    return this.state.workInstructions.find((w) => w.id === wiId);
  }

  completeWorkInstructionStep(
    wiId: string,
    actorUid: string,
    notes: string,
  ): WorkInstructionRecord | null {
    const wi = this.getWorkInstructionById(wiId);
    if (!wi) return null;
    const now = new Date().toISOString();
    wi.completions.unshift({
      id: `wic_${crypto.randomBytes(4).toString('hex')}`,
      completedByUid: actorUid,
      completedAt: now,
      notes: notes.trim(),
    });
    wi.updatedAt = now;
    this.appendAuditLog({
      actorUid,
      action: 'TITAN_WORK_INSTRUCTION_EXECUTED',
      targetType: 'WorkInstructionRecord',
      targetId: wi.id,
      summary: `Logged completion for ${wi.code} (${wi.approvalStatus}).`,
    });
    this.saveToDisk();
    return wi;
  }

  retrieveNexusGraph(ownerId: string, query: string, productId?: string) {
    const ws = this.getTitanWorkspaceForOwner(ownerId, productId);
    return planNexusGraphQuery({
      query,
      productId,
      products: ws.products,
      bomNodes: ws.bomNodes,
      requirements: ws.requirements,
      ecos: ws.ecos,
      qualityCases: ws.qualityCases,
      materials: ws.materials,
      labReports: ws.testLabReports,
      batches: ws.manufacturingBatches,
      notices: ws.notices,
      matches: ws.matches,
    });
  }

  createNexusProposalFromOrchestration(
    ownerId: string,
    productId: string,
    domain: NexusProposalDomain,
    query: string,
  ): NexusDecisionProposal | undefined {
    const ws = this.getTitanWorkspaceForOwner(ownerId, productId);
    const now = new Date().toISOString();
    const proposalCode = `NX-${now.slice(0, 4)}-${Math.floor(100 + Math.random() * 899)}`;

    if (domain === 'quality_capa' && ws.qualityCases.length > 0) {
      const target = ws.qualityCases.find((q) => q.status !== 'capa_verified' && q.status !== 'closed') ?? ws.qualityCases[0];
      const nextStatus: QualityCaseStatus = target.status === 'open' ? 'containment' : 'capa_verified';
      const prop: NexusDecisionProposal = {
        id: `nxprop_${crypto.randomBytes(6).toString('hex')}`,
        ownerId,
        productId,
        proposalCode,
        title: `Advance ${target.caseNumber} Status from ${target.status} to ${nextStatus}`,
        domain: 'quality_capa',
        targetType: 'QualityCaseRecord',
        targetId: target.id,
        originalValues: { status: target.status },
        proposedValues: { status: nextStatus },
        sourceRefs: [`quality:${target.caseNumber}`, `product:${productId}`],
        rationale: `Drafted from NEXUS query: "${query.slice(0, 120)}". Pending explicit human confirmation.`,
        permissionRequired: 'owner_or_reviewer',
        expectedConsequences: `Updates QualityCase ${target.caseNumber} status to ${nextStatus} and writes an audit trail entry.`,
        status: 'pending_approval',
        createdAt: now,
      };
      this.state.nexusProposals.unshift(prop);
      this.saveToDisk();
      return prop;
    }

    if (domain === 'bom_lifecycle' && ws.bomNodes.length > 0) {
      const target =
        ws.bomNodes.find((b) => b.lifecycleState === 'single_source_risk' || b.lifecycleState === 'nrnd') ??
        ws.bomNodes[0];
      const prop: NexusDecisionProposal = {
        id: `nxprop_${crypto.randomBytes(6).toString('hex')}`,
        ownerId,
        productId,
        proposalCode,
        title: `Mark BOM Part ${target.partNumber} Spec Notes with Dual-Source Review Flag`,
        domain: 'bom_lifecycle',
        targetType: 'BomNode',
        targetId: target.id,
        originalValues: { lifecycleState: target.lifecycleState },
        proposedValues: { lifecycleState: 'active' },
        sourceRefs: [`bom:${target.partNumber}`, `product:${productId}`],
        rationale: `Drafted from NEXUS query: "${query.slice(0, 120)}". Only approve after confirming qualified alternate vendor.`,
        permissionRequired: 'owner_or_reviewer',
        expectedConsequences: `Transitions ${target.partNumber} lifecycleState from ${target.lifecycleState} to active.`,
        status: 'pending_approval',
        createdAt: now,
      };
      this.state.nexusProposals.unshift(prop);
      this.saveToDisk();
      return prop;
    }

    if (domain === 'material_review' && ws.materials.length > 0) {
      const target = ws.materials.find((m) => m.reviewStatus !== 'human_reviewed') ?? ws.materials[0];
      const prop: NexusDecisionProposal = {
        id: `nxprop_${crypto.randomBytes(6).toString('hex')}`,
        ownerId,
        productId,
        proposalCode,
        title: `Promote Material Declaration ${target.materialCode} to Human Reviewed`,
        domain: 'material_review',
        targetType: 'MaterialDeclaration',
        targetId: target.id,
        originalValues: { reviewStatus: target.reviewStatus },
        proposedValues: { reviewStatus: 'human_reviewed' },
        sourceRefs: [`mat:${target.materialCode}`, `lot:${target.supplierLotCode}`],
        rationale: `Drafted from NEXUS query: "${query.slice(0, 120)}". Requires qualified reviewer approval.`,
        permissionRequired: 'reviewer_or_admin',
        expectedConsequences: `Updates MaterialDeclaration ${target.materialCode} reviewStatus to human_reviewed.`,
        status: 'pending_approval',
        createdAt: now,
      };
      this.state.nexusProposals.unshift(prop);
      this.saveToDisk();
      return prop;
    }

    return undefined;
  }

  getNexusProposalById(proposalId: string): NexusDecisionProposal | undefined {
    return this.state.nexusProposals.find((p) => p.id === proposalId);
  }

  decideNexusProposal(
    proposalId: string,
    actorUid: string,
    decision: 'approved' | 'rejected',
    notes?: string,
  ): NexusDecisionProposal | null {
    const prop = this.getNexusProposalById(proposalId);
    if (!prop) return null;
    if (prop.status !== 'pending_approval') {
      throw new Error('PROPOSAL_ALREADY_DECIDED');
    }
    const now = new Date().toISOString();

    if (decision === 'rejected') {
      prop.status = 'rejected';
      prop.reviewedByUid = actorUid;
      prop.reviewedAt = now;
      prop.reviewNotes = notes?.trim() || 'Rejected by human operator.';
      this.appendAuditLog({
        actorUid,
        action: 'NEXUS_PROPOSAL_REJECTED',
        targetType: 'NexusDecisionProposal',
        targetId: prop.id,
        summary: `Rejected NEXUS proposal ${prop.proposalCode}: ${prop.title}.`,
      });
      this.saveToDisk();
      return prop;
    }

    // Apply proposed atomic update to target entity
    if (prop.targetType === 'QualityCaseRecord') {
      const nextStatus = prop.proposedValues.status as QualityCaseStatus | undefined;
      if (nextStatus) {
        this.updateQualityCase(prop.targetId, actorUid, { status: nextStatus });
      }
    } else if (prop.targetType === 'BomNode') {
      const bom = this.state.bomNodes.find((b) => b.id === prop.targetId);
      if (bom && typeof prop.proposedValues.lifecycleState === 'string') {
        bom.lifecycleState = prop.proposedValues.lifecycleState as BomLifecycleState;
        bom.updatedAt = now;
      }
    } else if (prop.targetType === 'MaterialDeclaration') {
      const mat = this.state.materials.find((m) => m.id === prop.targetId);
      if (mat && typeof prop.proposedValues.reviewStatus === 'string') {
        mat.reviewStatus = prop.proposedValues.reviewStatus as MaterialReviewStatus;
        mat.reviewerUid = actorUid;
        mat.updatedAt = now;
      }
    } else if (prop.targetType === 'ProductRequirement') {
      const req = this.state.requirements.find((r) => r.id === prop.targetId);
      if (req && typeof prop.proposedValues.status === 'string') {
        req.status = prop.proposedValues.status as RequirementStatus;
        req.reviewerUid = actorUid;
        req.updatedAt = now;
      }
    }

    prop.status = 'approved_applied';
    prop.reviewedByUid = actorUid;
    prop.reviewedAt = now;
    prop.reviewNotes = notes?.trim() || 'Approved and applied via NEXUS Decision Center.';
    this.appendAuditLog({
      actorUid,
      action: 'NEXUS_PROPOSAL_APPROVED_AND_APPLIED',
      targetType: 'NexusDecisionProposal',
      targetId: prop.id,
      summary: `Approved & applied NEXUS proposal ${prop.proposalCode} -> ${prop.targetType}:${prop.targetId}.`,
    });
    this.saveToDisk();
    return prop;
  }

  // --- Release 9 (GODMODE INFINITY V10.0): Analytics Scope & Read-Only Security Posture ---

  getAnalyticsScopeForOwner(ownerId: string): {
    products: Product[];
    lifecycleEvents: ProductLifecycleEvent[];
    cyberPassports: CyberPassport[];
    bomNodes: BomNode[];
    qualityCases: QualityCaseRecord[];
    matches: ProductMatch[];
    reminderWindowDays: number;
  } {
    const products = this.listProductsForOwner(ownerId);
    const productIds = new Set(products.map((p) => p.id));
    const user = this.state.users.find((u) => u.uid === ownerId);
    return {
      products,
      lifecycleEvents: this.state.lifecycleEvents.filter((ev) => ev.ownerId === ownerId),
      cyberPassports: this.listCyberPassportsForOwner(ownerId),
      bomNodes: this.listBomNodesForOwner(ownerId),
      qualityCases: this.listQualityCasesForOwner(ownerId),
      matches: this.state.matches.filter((m) => productIds.has(m.productId)),
      reminderWindowDays: user?.warrantyReminderDays ?? 30,
    };
  }

  getSecurityPostureForOwner(
    ownerId: string,
    isPrivileged: boolean,
  ): {
    blockedInjectionCount: number;
    totalAgentRuns: number;
    recentScopedAuditActions: string[];
    summaryText: string;
  } {
    const logs = this.listAgentLogsForOwner(ownerId, isPrivileged);
    const blockedInjectionCount = logs.filter((l) => l.injectionBlocked).length;
    const scopedAudits = this.state.auditLogs
      .filter((a) => isPrivileged || a.actorUid === ownerId)
      .slice(0, 8);
    const recentScopedAuditActions = scopedAudits.map(
      (a) => `${a.createdAt.slice(0, 10)} · ${a.action} (${a.targetType})`,
    );

    const summaryText = [
      `Read-Only Security Posture Scope (privileged=${isPrivileged}):`,
      `Agent runs in scope: ${logs.length}; Prompt-injection attempts blocked: ${blockedInjectionCount}.`,
      recentScopedAuditActions.length > 0
        ? `Recent scoped audit actions: ${recentScopedAuditActions.join(' | ')}`
        : 'No recent scoped audit actions recorded.',
    ].join('\n');

    return {
      blockedInjectionCount,
      totalAgentRuns: logs.length,
      recentScopedAuditActions,
      summaryText,
    };
  }

  // --- Collaborative Product Team Notes & Tasks ---

  listCollaborationNotesForProduct(productId: string): ProductCollaborationNote[] {
    return this.state.collaborationNotes
      .filter((n) => n.productId === productId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addCollaborationNote(input: {
    productId: string;
    ownerId: string;
    authorUid: string;
    authorName: string;
    note: string;
    assignee?: string;
    workspaceName?: string;
  }): ProductCollaborationNote {
    const now = new Date().toISOString();
    const created: ProductCollaborationNote = {
      id: `collab_${crypto.randomBytes(6).toString('hex')}`,
      productId: input.productId,
      ownerId: input.ownerId,
      authorUid: input.authorUid,
      authorName: input.authorName,
      note: input.note.trim(),
      assignee: input.assignee?.trim() || undefined,
      status: 'open',
      workspaceName: input.workspaceName?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    this.state.collaborationNotes.unshift(created);
    this.saveToDisk();
    return created;
  }

  updateCollaborationNoteStatus(
    productId: string,
    noteId: string,
    status: ProductCollaborationStatus,
  ): ProductCollaborationNote | null {
    const target = this.state.collaborationNotes.find(
      (n) => n.id === noteId && n.productId === productId,
    );
    if (!target) return null;
    target.status = status;
    target.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return target;
  }

  // --- Release 03 & 04 (GODVERSE V12): Evidence Trust Engine Registry ---

  listEvidenceRecordsForOwner(ownerId: string, productId?: string): EvidenceRecord[] {
    return this.state.evidenceRecords
      .filter((r) => r.ownerId === ownerId && (!productId || r.productId === productId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  listAllEvidenceRecords(productId?: string): EvidenceRecord[] {
    return this.state.evidenceRecords
      .filter((r) => !productId || r.productId === productId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getEvidenceRecordById(evidenceId: string): EvidenceRecord | undefined {
    return this.state.evidenceRecords.find((r) => r.id === evidenceId);
  }

  createEvidenceRecord(input: {
    ownerId: string;
    productId: string;
    title: string;
    docType: EvidenceDocumentType;
    fileName?: string;
    mimeType?: string;
    fileSizeBytes?: number;
    sha256Digest: string;
    sourceUrl?: string;
    issuerName?: string;
    issuedAt?: string;
    expiresAt?: string;
    notes?: string;
  }): EvidenceRecord {
    const now = new Date().toISOString();
    const record: EvidenceRecord = {
      id: `ev_${crypto.randomBytes(6).toString('hex')}`,
      ownerId: input.ownerId,
      productId: input.productId,
      title: input.title.trim(),
      docType: input.docType,
      verificationState: 'uploaded_unverified',
      ...(input.fileName?.trim() ? { fileName: input.fileName.trim() } : {}),
      ...(input.mimeType?.trim() ? { mimeType: input.mimeType.trim() } : {}),
      ...(typeof input.fileSizeBytes === 'number' ? { fileSizeBytes: input.fileSizeBytes } : {}),
      sha256Digest: input.sha256Digest.toLowerCase(),
      ...(input.sourceUrl?.trim() ? { sourceUrl: input.sourceUrl.trim() } : {}),
      ...(input.issuerName?.trim() ? { issuerName: input.issuerName.trim() } : {}),
      ...(input.issuedAt?.trim() ? { issuedAt: input.issuedAt.trim() } : {}),
      ...(input.expiresAt?.trim() ? { expiresAt: input.expiresAt.trim() } : {}),
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      createdAt: now,
      updatedAt: now,
    };
    this.state.evidenceRecords.unshift(record);
    this.appendComplianceAuditLog({
      ownerId: input.ownerId,
      actorUid: input.ownerId,
      eventType: 'product_modified',
      productId: input.productId,
      summary: `Attached evidence record "${record.title}" (${record.docType}, state: uploaded_unverified).`,
    });
    this.saveToDisk();
    return record;
  }

  updateEvidenceRecord(
    evidenceId: string,
    patch: {
      title?: string;
      docType?: EvidenceDocumentType;
      sourceUrl?: string;
      issuerName?: string;
      issuedAt?: string;
      expiresAt?: string;
      notes?: string;
      verificationState?: EvidenceVerificationState;
      reviewerUid?: string;
      reviewerNotes?: string;
      verifiedAt?: string;
    },
  ): EvidenceRecord | null {
    const target = this.state.evidenceRecords.find((r) => r.id === evidenceId);
    if (!target) return null;
    if (patch.title !== undefined) target.title = patch.title.trim();
    if (patch.docType !== undefined) target.docType = patch.docType;
    if (patch.sourceUrl !== undefined) target.sourceUrl = patch.sourceUrl.trim() || undefined;
    if (patch.issuerName !== undefined) target.issuerName = patch.issuerName.trim() || undefined;
    if (patch.issuedAt !== undefined) target.issuedAt = patch.issuedAt.trim() || undefined;
    if (patch.expiresAt !== undefined) target.expiresAt = patch.expiresAt.trim() || undefined;
    if (patch.notes !== undefined) target.notes = patch.notes.trim() || undefined;
    if (patch.verificationState !== undefined) target.verificationState = patch.verificationState;
    if (patch.reviewerUid !== undefined) target.reviewerUid = patch.reviewerUid;
    if (patch.reviewerNotes !== undefined) target.reviewerNotes = patch.reviewerNotes.trim() || undefined;
    if (patch.verifiedAt !== undefined) target.verifiedAt = patch.verifiedAt;
    target.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return target;
  }

  deleteEvidenceRecord(evidenceId: string): boolean {
    const before = this.state.evidenceRecords.length;
    this.state.evidenceRecords = this.state.evidenceRecords.filter((r) => r.id !== evidenceId);
    if (this.state.evidenceRecords.length !== before) {
      this.saveToDisk();
      return true;
    }
    return false;
  }
}



