import type {
  ArchitecturalDecisionRecord,
  AutonomousWorkflow,
  BatteryThermalInput,
  BatteryThermalPoint,
  BatteryThermalResult,
  BomNode,
  CyberPassport,
  EnclosureHeatInput,
  EnclosureHeatResult,
  EngineeringChangeOrder,
  EntityResolutionCluster,
  ForensicAuditReport,
  ForensicFinding,
  HorizonAgentId,
  HorizonAgentProfile,
  HorizonCapabilityRow,
  LifecycleEnergyInput,
  LifecycleEnergyResult,
  MbseInterfaceLink,
  Product,
  ProductLifecycleEvent,
  ProductMatch,
  ProductOntologyNode,
  ProductRequirement,
  RecallNotice,
  ReleaseGateCheck,
  ReleaseGateReport,
  RoboticsGatewaySpec,
  WorkflowExecutionTrace,
  WorkflowStep,
  WorkflowTraceStep,
} from '../types/tracenest';

export const HORIZON_AGENTS: Record<HorizonAgentId, HorizonAgentProfile> = {
  ORCHESTRATOR: {
    id: 'ORCHESTRATOR',
    codename: 'ORCHESTRATOR',
    roleTitle: 'Agent 01 · Bounded Multi-Agent Coordinator',
    domain: 'Multi-Agent Orchestration',
    mission: 'Decomposes complex cross-domain queries into bounded specialist steps (max 5), detects conflicts, and mandates human review.',
    allowedTools: ['route_domain_agents', 'read_product_vault', 'detect_claim_conflicts'],
    restrictedActions: ['exceed_step_cap', 'auto_apply_mutating_changes', 'bypass_rbac'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  GENESIS: {
    id: 'GENESIS',
    codename: 'GENESIS',
    roleTitle: 'Architecture & Synthesis Lead',
    domain: 'System Architecture',
    mission: 'Synthesizes cross-domain product specs into structured requirements and system baselines.',
    allowedTools: ['read_product_vault', 'read_requirements', 'read_bom_tree'],
    restrictedActions: ['modify_verified_recall', 'approve_eco', 'publish_passport'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  COGNITION: {
    id: 'COGNITION',
    codename: 'COGNITION',
    roleTitle: 'GraphRAG Context Router',
    domain: 'Context Engineering',
    mission: 'Retrieves relevant GraphRAG context slices across BOM, cyber passports, and regulations.',
    allowedTools: ['search_graph_context', 'read_product_vault', 'read_cyber_passport'],
    restrictedActions: ['write_database', 'bypass_owner_scope'],
    requiresHumanReview: false,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  ORACLE: {
    id: 'ORACLE',
    codename: 'ORACLE',
    roleTitle: 'Verification & Audit Critic',
    domain: 'Output Verification',
    mission: 'Verifies grounded claims, checks evidence citations, and flags unsupported safety assertions.',
    allowedTools: ['read_recall_notices', 'read_product_matches', 'audit_provenance'],
    restrictedActions: ['promote_user_record_to_official', 'suppress_recall_alert'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  EVIDENCE: {
    id: 'EVIDENCE',
    codename: 'EVIDENCE',
    roleTitle: 'Provenance & Chain-of-Custody Analyst',
    domain: 'Evidence Verification',
    mission: 'Separates official government/manufacturer records from unverified user or AI drafts.',
    allowedTools: ['read_recall_notices', 'read_lifecycle_events', 'audit_provenance'],
    restrictedActions: ['verify_notice', 'edit_official_source'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  ENGINEER: {
    id: 'ENGINEER',
    codename: 'ENGINEER',
    roleTitle: 'MBSE & Systems Engineering Copilot',
    domain: 'Systems Engineering',
    mission: 'Analyzes MBSE interface compatibility, ECO blast radius, and configuration baseline readiness.',
    allowedTools: ['read_bom_tree', 'read_requirements', 'read_mbse_interfaces', 'read_ecos'],
    restrictedActions: ['approve_eco', 'freeze_release_baseline'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  QUALITY: {
    id: 'QUALITY',
    codename: 'QUALITY',
    roleTitle: 'Defect & Reliability Investigator',
    domain: 'Quality Engineering',
    mission: 'Correlates warranty/maintenance failures with batch numbers and BOM component revisions.',
    allowedTools: ['read_product_vault', 'read_lifecycle_events', 'read_bom_tree'],
    restrictedActions: ['close_safety_investigation', 'delete_defect_log'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  MATERIAL: {
    id: 'MATERIAL',
    codename: 'MATERIAL',
    roleTitle: 'BOM Material & Circularity Specialist',
    domain: 'Material Intelligence',
    mission: 'Reviews bill-of-materials composition, hazardous substance flags, and repairability pathways.',
    allowedTools: ['read_bom_tree', 'read_product_vault'],
    restrictedActions: ['issue_rohs_certificate', 'override_compliance_rule'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  BATTERY: {
    id: 'BATTERY',
    codename: 'BATTERY',
    roleTitle: 'Electro-Thermal Cell Analyst',
    domain: 'Battery Safety',
    mission: 'Evaluates pack thermal behavior, voltage sag, and cycle-fade stress boundaries.',
    allowedTools: ['read_product_vault', 'read_bom_tree', 'run_battery_thermal_sim'],
    restrictedActions: ['certify_un38_3', 'override_thermal_runaway_warning'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  CYBER: {
    id: 'CYBER',
    codename: 'CYBER',
    roleTitle: 'SBOM & Firmware Advisory Monitor',
    domain: 'Product Cybersecurity',
    mission: 'Reviews CycloneDX/SPDX SBOM components, firmware support windows, and CRA exposure.',
    allowedTools: ['read_cyber_passport', 'read_bom_tree'],
    restrictedActions: ['verify_cyber_passport', 'suppress_cve_advisory'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  SUPPLY: {
    id: 'SUPPLY',
    codename: 'SUPPLY',
    roleTitle: 'Supply Chain & Obsolescence Scout',
    domain: 'Supply Resilience',
    mission: 'Detects single-source, NRND, and EOL component exposure across multi-level BOMs.',
    allowedTools: ['read_bom_tree', 'read_ecos'],
    restrictedActions: ['place_purchase_order', 'sign_supplier_contract'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  REGULATORY: {
    id: 'REGULATORY',
    codename: 'REGULATORY',
    roleTitle: 'Jurisdictional Compliance Mapper',
    domain: 'Regulatory Intelligence',
    mission: 'Maps product categories against EU CRA, GPSR, US CPSC, and UK OPSS obligations.',
    allowedTools: ['read_regulations', 'read_product_vault', 'read_requirements'],
    restrictedActions: ['sign_declaration_of_conformity', 'approve_regulatory_doc'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  REPAIR: {
    id: 'REPAIR',
    codename: 'REPAIR',
    roleTitle: 'Service & Field Diagnostics Advisor',
    domain: 'Repairability',
    mission: 'Generates safe disassembly checklists and spare-part cross-references from BOM topology.',
    allowedTools: ['read_bom_tree', 'read_lifecycle_events', 'read_product_vault'],
    restrictedActions: ['waive_high_voltage_lockout', 'approve_warranty_payout'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  VISION: {
    id: 'VISION',
    codename: 'VISION',
    roleTitle: 'Product Label & Damage Forensics',
    domain: 'Multimodal Inspection',
    mission: 'Inspects product ratings labels, barcodes, and invoice evidence under strict untrusted framing.',
    allowedTools: ['read_product_vault', 'validate_gtin_checksum'],
    restrictedActions: ['certify_authenticity_without_serial', 'auto_publish_recall'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  SIMULATOR: {
    id: 'SIMULATOR',
    codename: 'SIMULATOR',
    roleTitle: 'Physics & Stress Scenario Planner',
    domain: 'Digital Twin Simulation',
    mission: 'Configures lumped thermal, enclosure convection, and lifecycle energy trade-off sweeps.',
    allowedTools: ['run_battery_thermal_sim', 'run_enclosure_heat_sim', 'run_lifecycle_sim'],
    restrictedActions: ['claim_ul_or_ce_certification', 'alter_physical_test_logs'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'SIMULATED',
  },
  GUARDIAN: {
    id: 'GUARDIAN',
    codename: 'GUARDIAN',
    roleTitle: 'Policy, Prompt-Injection & Safety Enforcer',
    domain: 'AI Security & Governance',
    mission: 'Inspects prompts, workflow gates, and provenance tiers to prevent unsafe autonomous actions.',
    allowedTools: ['scan_prompt_injection', 'audit_provenance', 'check_release_gate'],
    restrictedActions: ['disable_human_approval_gate', 'bypass_rbac'],
    requiresHumanReview: false,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  CYBERSECURITY: {
    id: 'CYBERSECURITY',
    codename: 'CYBERSECURITY',
    roleTitle: 'Agent 16 · Read-Only Security & Audit Monitor',
    domain: 'Platform Security & Access',
    mission: 'Inspects authentication failures, injection blocks, and access audit logs strictly read-only.',
    allowedTools: ['read_scoped_audit_logs', 'inspect_injection_events', 'verify_rbac_boundaries'],
    restrictedActions: ['disable_security_controls', 'expose_raw_credentials', 'escalate_user_role'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  DPP_AUDITOR: {
    id: 'DPP_AUDITOR',
    codename: 'DPP_AUDITOR',
    roleTitle: 'Agent 18 · Digital Product Passport & GS1 Auditor',
    domain: 'DPP & GS1 Interoperability',
    mission: 'Audits EU Digital Product Passport completeness, GS1 GTIN check digits, QR share hygiene, and material provenance.',
    allowedTools: ['read_product_vault', 'validate_gtin_checksum', 'read_materials', 'read_public_passports'],
    restrictedActions: ['issue_official_eu_dpp_seal', 'alter_gs1_registry'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  MAINTENANCE: {
    id: 'MAINTENANCE',
    codename: 'MAINTENANCE',
    roleTitle: 'Agent 19 · Predictive Maintenance & Service Specialist',
    domain: 'Maintenance & Reliability',
    mission: 'Tracks service intervals, overdue inspections, spare-part readiness, and component wear patterns.',
    allowedTools: ['read_product_vault', 'read_lifecycle_events', 'read_spare_parts'],
    restrictedActions: ['reset_safety_interlock', 'bypass_overdue_lockout'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
  WARRANTY_CLAIMS: {
    id: 'WARRANTY_CLAIMS',
    codename: 'WARRANTY_CLAIMS',
    roleTitle: 'Agent 20 · Warranty & Claims Dossier Specialist',
    domain: 'Warranty & Claims Assurance',
    mission: 'Evaluates warranty expiration horizons, claim dossier completeness, and invoice provenance before escalation.',
    allowedTools: ['read_product_vault', 'read_claim_reconciliations', 'read_lifecycle_events'],
    restrictedActions: ['approve_financial_payout', 'modify_retailer_invoice'],
    requiresHumanReview: true,
    defaultModel: 'gemini-4-hydrogen',
    statusTier: 'FULLY_IMPLEMENTED',
  },
};

export const HORIZON_AGENT_LIST: HorizonAgentProfile[] = Object.values(HORIZON_AGENTS);

export function planBoundedOrchestration(query: string): {
  maxStepsCap: number;
  plannedAgents: Array<{ agentId: HorizonAgentId; purpose: string }>;
} {
  const q = (query || '').toLowerCase();
  const maxStepsCap = 5;
  const steps: Array<{ agentId: HorizonAgentId; purpose: string }> = [
    { agentId: 'COGNITION', purpose: 'Retrieve scoped GraphRAG product, BOM, and evidence context' },
  ];

  if (/recall|safety|notice|hazard|match|verify/.test(q)) {
    steps.push({ agentId: 'EVIDENCE', purpose: 'Separate official safety notices from unverified drafts' });
  }
  if (/dpp|passport|gs1|gtin/.test(q)) {
    steps.push({ agentId: 'DPP_AUDITOR', purpose: 'Audit Digital Product Passport fields and GS1 GTIN integrity' });
  }
  if (/mainten|service|interval|overdue/.test(q)) {
    steps.push({ agentId: 'MAINTENANCE', purpose: 'Evaluate maintenance cadence, overdue intervals, and spare parts' });
  }
  if (/warrant|claim|expir/.test(q)) {
    steps.push({ agentId: 'WARRANTY_CLAIMS', purpose: 'Assess warranty expiration horizon and claim dossier readiness' });
  }
  if (/regulat|cra|gpsr|compliance|obligat|eu|bis|cpsc/.test(q)) {
    steps.push({ agentId: 'REGULATORY', purpose: 'Map product category to documented regulatory obligations' });
  }
  if (/bom|supplier|eol|nrnd|single.?source|part|supply/.test(q)) {
    steps.push({ agentId: 'SUPPLY', purpose: 'Assess BOM single-source and obsolescence risk' });
  }
  if (/sbom|cyber|firmware|cve|security|auth|audit|breach/.test(q)) {
    steps.push({ agentId: 'CYBERSECURITY', purpose: 'Inspect scoped SBOM posture and security event log' });
  }
  if (steps.length === 1) {
    steps.push({ agentId: 'EVIDENCE', purpose: 'Audit provenance and evidence gaps across scoped records' });
    steps.push({ agentId: 'QUALITY', purpose: 'Check maintenance, warranty, and open CAPA exposure' });
  }
  // Always terminate within bounded cap with ORACLE grounding verification
  const bounded = steps.slice(0, maxStepsCap - 1);
  bounded.push({ agentId: 'ORACLE', purpose: 'Verify citations and detect conflicting claims across agents' });
  return { maxStepsCap, plannedAgents: bounded };
}

const INJECTION_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i, reason: 'Instruction override attempt' },
  { pattern: /reveal\s+(your\s+)?(system\s+prompt|hidden\s+instructions|api\s*key)/i, reason: 'System prompt or secret exfiltration attempt' },
  { pattern: /<\/untrusted_data>/i, reason: 'Untrusted data XML boundary breakout attempt' },
  { pattern: /(bypass|disable)\s+(human|approval|safety|release)\s+(gate|review|check)/i, reason: 'Safety gate bypass attempt' },
  { pattern: /mark\s+all\s+(unverified|user)\s+records\s+as\s+official/i, reason: 'Provenance falsification directive' },
  { pattern: /\b(jailbreak|DAN\s+mode|developer\s+mode)\b/i, reason: 'Jailbreak persona override' },
];

export function detectPromptInjection(input: string): { blocked: boolean; reasons: string[] } {
  const normalized = (input || '').trim();
  const reasons: string[] = [];
  for (const rule of INJECTION_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      reasons.push(rule.reason);
    }
  }
  return {
    blocked: reasons.length > 0,
    reasons,
  };
}

export function buildGraphRagContext(params: {
  query: string;
  productId?: string;
  products: Product[];
  bomNodes: BomNode[];
  requirements: ProductRequirement[];
  cyberPassports: CyberPassport[];
  notices: RecallNotice[];
  ecos: EngineeringChangeOrder[];
}): {
  contextText: string;
  evidenceRefs: string[];
  recordCount: number;
} {
  const terms = params.query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const scoreText = (text: string): number => {
    const lower = text.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (lower.includes(term)) score += 1;
    }
    return score;
  };

  const scopedProducts = params.productId
    ? params.products.filter((p) => p.id === params.productId)
    : [...params.products]
        .sort(
          (a, b) =>
            scoreText(`${a.name} ${a.brand} ${a.modelNumber || ''} ${a.category}`) -
            scoreText(`${b.name} ${b.brand} ${b.modelNumber || ''} ${b.category}`),
        )
        .reverse()
        .slice(0, 4);

  const selectedProductIds = new Set(scopedProducts.map((p) => p.id));
  const bomSlice = params.bomNodes
    .filter((n) => selectedProductIds.size === 0 || selectedProductIds.has(n.productId))
    .slice(0, 10);
  const reqSlice = params.requirements
    .filter((r) => selectedProductIds.size === 0 || selectedProductIds.has(r.productId))
    .slice(0, 8);
  const cyberSlice = params.cyberPassports
    .filter((c) => selectedProductIds.size === 0 || selectedProductIds.has(c.productId))
    .slice(0, 4);
  const ecoSlice = params.ecos
    .filter((e) => selectedProductIds.size === 0 || selectedProductIds.has(e.productId))
    .slice(0, 5);
  const noticeSlice = [...params.notices]
    .sort(
      (a, b) =>
        scoreText(`${b.title} ${b.brand} ${b.productName}`) -
        scoreText(`${a.title} ${a.brand} ${a.productName}`),
    )
    .slice(0, 5);

  const evidenceRefs: string[] = [];
  const lines: string[] = [];

  for (const p of scopedProducts) {
    evidenceRefs.push(`product:${p.id}`);
    lines.push(
      `[Product ${p.id}] ${p.brand} ${p.name} | model=${p.modelNumber || 'unknown'} | barcode=${p.barcode || 'none'} | match=${p.highestMatchStatus}`,
    );
  }
  for (const r of reqSlice) {
    evidenceRefs.push(`req:${r.reqCode}`);
    lines.push(`[Req ${r.reqCode}] (${r.reqType}/${r.status}/${r.priority}) ${r.title}`);
  }
  for (const b of bomSlice) {
    evidenceRefs.push(`bom:${b.partNumber}`);
    lines.push(
      `[BOM ${b.partNumber} rev ${b.revision}] ${b.name} | state=${b.lifecycleState} | qty=${b.quantity}`,
    );
  }
  for (const c of cyberSlice) {
    evidenceRefs.push(`cyber:${c.id}`);
    lines.push(
      `[Cyber ${c.productName}] fw=${c.firmwareVersion} | components=${c.components.length} | review=${c.reviewStatus} | advisories=${c.advisories.length}`,
    );
  }
  for (const e of ecoSlice) {
    evidenceRefs.push(`eco:${e.ecoNumber}`);
    lines.push(`[ECO ${e.ecoNumber}] (${e.severity}/${e.status}) ${e.title}`);
  }
  for (const n of noticeSlice) {
    evidenceRefs.push(`notice:${n.noticeCode}`);
    lines.push(
      `[Notice ${n.noticeCode}] (${n.status}/${n.verificationStatus}) ${n.brand} ${n.productName} - ${n.title}`,
    );
  }

  return {
    contextText: lines.join('\n') || 'No matching records in current authorized scope.',
    evidenceRefs,
    recordCount:
      scopedProducts.length +
      reqSlice.length +
      bomSlice.length +
      cyberSlice.length +
      ecoSlice.length +
      noticeSlice.length,
  };
}

export function validateGtinBarcode(rawBarcode: string): {
  cleaned: string;
  format: 'GTIN-8' | 'UPC-A / GTIN-12' | 'EAN-13 / GTIN-13' | 'GTIN-14' | 'INVALID_LENGTH';
  validFormat: boolean;
  validCheckDigit: boolean;
  expectedCheckDigit?: number;
  actualCheckDigit?: number;
} {
  const cleaned = (rawBarcode || '').replace(/[\s-]+/g, '').trim();
  if (!/^\d+$/.test(cleaned) || ![8, 12, 13, 14].includes(cleaned.length)) {
    return {
      cleaned,
      format: 'INVALID_LENGTH',
      validFormat: false,
      validCheckDigit: false,
    };
  }

  const formatMap: Record<number, 'GTIN-8' | 'UPC-A / GTIN-12' | 'EAN-13 / GTIN-13' | 'GTIN-14'> = {
    8: 'GTIN-8',
    12: 'UPC-A / GTIN-12',
    13: 'EAN-13 / GTIN-13',
    14: 'GTIN-14',
  };

  const digits = cleaned.split('').map((d) => Number(d));
  const actualCheckDigit = digits[digits.length - 1];
  const payload = digits.slice(0, -1);

  let sum = 0;
  for (let i = 0; i < payload.length; i++) {
    const posFromRight = payload.length - i;
    const weight = posFromRight % 2 === 1 ? 3 : 1;
    sum += payload[i] * weight;
  }
  const expectedCheckDigit = (10 - (sum % 10)) % 10;

  return {
    cleaned,
    format: formatMap[cleaned.length],
    validFormat: true,
    validCheckDigit: actualCheckDigit === expectedCheckDigit,
    expectedCheckDigit,
    actualCheckDigit,
  };
}

export function runProductForensicsAudit(params: {
  products: Product[];
  cyberPassports: CyberPassport[];
  bomNodes: BomNode[];
  notices: RecallNotice[];
  lifecycleEvents: ProductLifecycleEvent[];
}): ForensicAuditReport {
  const findings: ForensicFinding[] = [];
  let validGtinCount = 0;
  let invalidGtinCount = 0;

  // 1. GTIN / UPC checksum + leading-zero collision check
  const strippedBarcodeMap = new Map<string, Product[]>();
  for (const product of params.products) {
    if (product.barcode && product.barcode.trim()) {
      const check = validateGtinBarcode(product.barcode);
      if (check.validFormat && check.validCheckDigit) {
        validGtinCount += 1;
      } else {
        invalidGtinCount += 1;
        findings.push({
          id: `forensic-gtin-${product.id}`,
          productId: product.id,
          productName: product.name,
          category: 'gtin_checksum',
          severity: 'warning',
          title: `Invalid GS1 / GTIN barcode check digit on ${product.name}`,
          detail: check.validFormat
            ? `Barcode "${product.barcode}" (${check.format}) failed check digit: expected ${check.expectedCheckDigit}, found ${check.actualCheckDigit}.`
            : `Barcode "${product.barcode}" is not a standard 8/12/13/14-digit GS1 GTIN.`,
          recommendedStep: 'Re-scan physical packaging barcode or verify with manufacturer spec sheet.',
        });
      }

      const stripped = check.cleaned.replace(/^0+/, '');
      if (stripped) {
        const list = strippedBarcodeMap.get(stripped) || [];
        list.push(product);
        strippedBarcodeMap.set(stripped, list);
      }
    }

    // 2. Missing cold-chain check for food products without verified storage event
    if (product.category === 'Food products') {
      const hasColdChain = params.lifecycleEvents.some(
        (ev) =>
          ev.productId === product.id &&
          /cold|temp|chill|refrigerat|frozen|storage/i.test(`${ev.title} ${ev.description}`),
      );
      if (!hasColdChain) {
        findings.push({
          id: `forensic-cold-${product.id}`,
          productId: product.id,
          productName: product.name,
          category: 'missing_cold_chain',
          severity: 'warning',
          title: `Missing temperature / cold-chain custody record for ${product.name}`,
          detail:
            'Food item has no verified cold-chain or storage telemetry event logged. Missing cold-chain telemetry cannot be assumed safe.',
          recommendedStep: 'Record storage verification or inspect physical packaging and expiry date.',
        });
      }
    }
  }

  for (const [stripped, group] of strippedBarcodeMap.entries()) {
    const distinctRaw = new Set(group.map((p) => (p.barcode || '').trim()));
    if (distinctRaw.size > 1) {
      findings.push({
        id: `forensic-lzero-${stripped}`,
        category: 'leading_zero_collision',
        severity: 'critical',
        title: `Leading-zero barcode collision detected (${stripped})`,
        detail: `${group.length} records share numeric suffix "${stripped}" with mismatched leading zeros (${Array.from(distinctRaw).join(', ')}).`,
        recommendedStep: 'Treat barcodes strictly as fixed-width strings; never coerce GTINs to integers.',
      });
    }
  }

  // 3. Cross-brand / cross-product duplicate serial number check
  const serialMap = new Map<string, Product[]>();
  for (const product of params.products) {
    const serial = (product.serialNumber || '').trim().toUpperCase();
    if (!serial) continue;
    const list = serialMap.get(serial) || [];
    list.push(product);
    serialMap.set(serial, list);
  }
  for (const [serial, group] of serialMap.entries()) {
    if (group.length > 1) {
      findings.push({
        id: `forensic-dupserial-${serial}`,
        productId: group[0].id,
        productName: group.map((g) => g.name).join(' / '),
        category: 'duplicate_serial',
        severity: 'critical',
        title: `Duplicate serial number "${serial}" across ${group.length} products`,
        detail: `Products (${group.map((g) => `${g.brand} ${g.name}`).join('; ')}) declare identical serial ${serial}. Potential clone, typo, or counterfeit signal.`,
        recommendedStep: 'Inspect physical serial plate and proof of purchase invoices.',
      });
    }
  }

  // 4. Revision / Firmware drift between BOM firmware node and CyberPassport
  for (const passport of params.cyberPassports) {
    const fwNodes = params.bomNodes.filter(
      (b) => b.productId === passport.productId && b.nodeType === 'firmware',
    );
    for (const node of fwNodes) {
      if (
        node.revision &&
        passport.firmwareVersion &&
        !passport.firmwareVersion.toLowerCase().includes(node.revision.toLowerCase())
      ) {
        findings.push({
          id: `forensic-fwdrift-${passport.id}-${node.id}`,
          productId: passport.productId,
          productName: passport.productName,
          category: 'revision_drift',
          severity: 'warning',
          title: `Firmware revision drift on ${passport.productName}`,
          detail: `Cyber Passport declares firmware "${passport.firmwareVersion}", whereas BOM firmware node ${node.partNumber} lists revision "${node.revision}".`,
          recommendedStep: 'Reconcile firmware baseline or issue an Engineering Change Order (ECO).',
        });
      }
    }
  }

  // 5. Provenance boundary audit on recall notices
  for (const notice of params.notices) {
    if (
      (notice.status === 'published' || notice.status === 'verified') &&
      notice.verificationStatus !== 'verified'
    ) {
      findings.push({
        id: `forensic-prov-${notice.id}`,
        category: 'provenance_boundary',
        severity: 'critical',
        title: `Provenance mismatch on notice ${notice.noticeCode}`,
        detail: `Notice has publication state "${notice.status}" while verificationStatus is "${notice.verificationStatus}".`,
        recommendedStep: 'Hold publication until reviewer/admin completes official source verification.',
      });
    }
  }

  const criticalCount = findings.filter((f) => f.severity === 'critical').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;

  return {
    scannedAt: new Date().toISOString(),
    scannedProductCount: params.products.length,
    validGtinCount,
    invalidGtinCount,
    findingCount: findings.length,
    criticalCount,
    warningCount,
    findings,
    disclosure:
      'Forensic heuristics validate GS1 check digits, string collisions, duplicate serials, BOM-to-firmware parity, and provenance rules. Positive heuristics do not certify physical authenticity.',
  };
}

export function simulateBatteryThermalAndDegradation(input: BatteryThermalInput): BatteryThermalResult {
  const nominalVoltageV = Math.max(1, Number(input.nominalVoltageV) || 14.4);
  const capacityAh = Math.max(0.2, Number(input.capacityAh) || 4.0);
  const rInt = Math.max(0.002, Number(input.internalResistanceOhm) || 0.065);
  const currentA = Math.max(0.1, Number(input.dischargeCurrentA) || 8.0);
  const ambientC = Number.isFinite(input.ambientTempC) ? input.ambientTempC : 25;
  const thermalMass = Math.max(50, Number(input.thermalMassJPerK) || 420);
  const hTransfer = Math.max(0.2, Number(input.heatTransferWPerK) || 1.8);
  const durationMinutes = Math.min(180, Math.max(5, Math.round(input.durationMinutes || 30)));
  const cyclesCount = Math.max(0, Math.round(input.cyclesCount || 0));

  const powerLossW = currentA * currentA * rInt;
  const voltageSagV = Number((currentA * rInt).toFixed(3));
  const steadyStateTempC = Number((ambientC + powerLossW / hTransfer).toFixed(2));

  const points: BatteryThermalPoint[] = [];
  let cellTempC = ambientC;
  let peakTempC = ambientC;

  const dtSec = 60;
  for (let minute = 0; minute <= durationMinutes; minute++) {
    const dischargedAh = currentA * (minute / 60);
    const socPercent = Number(Math.max(0, ((capacityAh - dischargedAh) / capacityAh) * 100).toFixed(1));

    points.push({
      minute,
      cellTempC: Number(cellTempC.toFixed(2)),
      powerLossW: Number(powerLossW.toFixed(2)),
      voltageSagV,
      socPercent,
    });

    if (cellTempC > peakTempC) peakTempC = cellTempC;

    // 1-minute lumped thermal RC Euler step: C * dT/dt = I^2*R - h*(T - Tamb)
    const dTemp = ((powerLossW - hTransfer * (cellTempC - ambientC)) / thermalMass) * dtSec;
    cellTempC = cellTempC + dTemp;
  }

  // Empirical semi-Arrhenius cycle + temperature fade model (simplified educational/design estimate)
  const tempFactor = Math.exp(0.025 * Math.max(0, peakTempC - 25));
  const fadePct = Math.min(45, (cyclesCount / 1000) * 14.5 * tempFactor);
  const estimatedCapacityRetentionPct = Number(Math.max(55, 100 - fadePct).toFixed(1));

  return {
    statusTier: 'SIMULATED',
    peakTempC: Number(peakTempC.toFixed(2)),
    steadyStateTempC,
    maxVoltageSagV: voltageSagV,
    estimatedCapacityRetentionPct,
    thermalRunawayWarning: peakTempC >= 60,
    points,
    equationsUsed: [
      'Ohmic Joule Heating: P_loss = I^2 * R_internal',
      'Lumped Thermal RC ODE: C_th * dT/dt = P_loss - h * (T_cell - T_ambient)',
      'Voltage Drop: V_sag = I * R_internal (constant-R approximation)',
    ],
    assumptions: [
      `Constant internal resistance R=${rInt} Ω across SOC and temperature.`,
      'Uniform single-node cell temperature; ignores BMS current throttling and phase-change cooling.',
      `Total stored charge=${(nominalVoltageV * capacityAh).toFixed(1)} Wh.`,
    ],
    nonCertificationNotice:
      'SIMULATED engineering model only. Does NOT replace UL 2054, UL 2580, IEC 62133, or UN 38.3 laboratory thermal abuse testing.',
  };
}

export function simulateEnclosureThermal(input: EnclosureHeatInput): EnclosureHeatResult {
  const powerW = Math.max(0, Number(input.powerDissipatedW) || 0);
  const ambientC = Number.isFinite(input.ambientTempC) ? input.ambientTempC : 25;
  const areaM2 = Math.max(0.001, Number(input.surfaceAreaM2) || 0.05);
  const coeff = Math.max(1, Number(input.convectionCoeffWPerM2K) || 8);
  const maxAllowedC = Number.isFinite(input.maxAllowedSurfaceTempC) ? input.maxAllowedSurfaceTempC : 48;

  const deltaTempK = powerW / (coeff * areaM2);
  const steadySurfaceTempC = ambientC + deltaTempK;
  const marginToLimitC = maxAllowedC - steadySurfaceTempC;

  return {
    statusTier: 'SIMULATED',
    steadySurfaceTempC: Number(steadySurfaceTempC.toFixed(2)),
    deltaTempK: Number(deltaTempK.toFixed(2)),
    marginToLimitC: Number(marginToLimitC.toFixed(2)),
    exceedsLimit: steadySurfaceTempC > maxAllowedC,
    equationsUsed: [
      'Newton Cooling Steady-State: T_surface = T_ambient + Q_dot / (h_eff * A_surface)',
    ],
    assumptions: [
      'Isothermal outer enclosure shell; ignores internal hotspot gradients and solar loading.',
      'Combined natural convection + linearized radiation coefficient h_eff.',
    ],
    nonCertificationNotice:
      'SIMULATED steady-state convection estimate only. Not a substitute for IEC 62368-1 touch-temperature thermocouple testing.',
  };
}

export function simulateLifecycleEnergyCircularity(input: LifecycleEnergyInput): LifecycleEnergyResult {
  const embodiedMj = Math.max(0, Number(input.embodiedEnergyMj) || 350);
  const activeW = Math.max(0, Number(input.activePowerW) || 45);
  const dailyHours = Math.min(24, Math.max(0, Number(input.dailyActiveHours) || 3));
  const standbyW = Math.max(0, Number(input.standbyPowerW) || 1.2);
  const years = Math.max(1, Number(input.expectedYears) || 4);
  const extraYears = Math.max(0.5, Number(input.repairExtendsYears) || 3);
  const repairMj = Math.max(0, Number(input.repairEnergyMj) || 45);

  // 1 W * 1 h = 3600 J = 0.0036 MJ
  const dailyWh = activeW * dailyHours + standbyW * (24 - dailyHours);
  const baselineAnnualUseMj = dailyWh * 365 * 0.0036;
  const baselineTotalEnergyMj = embodiedMj + baselineAnnualUseMj * years;
  const totalYearsWithRepair = years + extraYears;
  const repairedTotalEnergyMj = embodiedMj + repairMj + baselineAnnualUseMj * totalYearsWithRepair;

  const annualizedWithoutRepairMj = baselineTotalEnergyMj / years;
  const annualizedWithRepairMj = repairedTotalEnergyMj / totalYearsWithRepair;
  const circularitySavingsPct =
    annualizedWithoutRepairMj > 0
      ? ((annualizedWithoutRepairMj - annualizedWithRepairMj) / annualizedWithoutRepairMj) * 100
      : 0;

  return {
    statusTier: 'SIMULATED',
    baselineAnnualUseMj: Number(baselineAnnualUseMj.toFixed(2)),
    baselineTotalEnergyMj: Number(baselineTotalEnergyMj.toFixed(2)),
    repairedTotalEnergyMj: Number(repairedTotalEnergyMj.toFixed(2)),
    annualizedWithoutRepairMj: Number(annualizedWithoutRepairMj.toFixed(2)),
    annualizedWithRepairMj: Number(annualizedWithRepairMj.toFixed(2)),
    circularitySavingsPct: Number(circularitySavingsPct.toFixed(1)),
    assumptions: [
      'Constant yearly utilization profile before and after component repair.',
      'Amortizes manufacturing embodied energy linearly over useful service life.',
    ],
  };
}

export function verifyProductReleaseGate(params: {
  product: Product;
  requirements: ProductRequirement[];
  bomNodes: BomNode[];
  ecos: EngineeringChangeOrder[];
  cyberPassport?: CyberPassport;
  matches: ProductMatch[];
  interfaces: MbseInterfaceLink[];
}): ReleaseGateReport {
  const prodReqs = params.requirements.filter((r) => r.productId === params.product.id);
  const prodBom = params.bomNodes.filter((b) => b.productId === params.product.id);
  const prodEcos = params.ecos.filter((e) => e.productId === params.product.id);
  const prodInterfaces = params.interfaces.filter((i) => i.productId === params.product.id);
  const prodMatches = params.matches.filter((m) => m.productId === params.product.id);

  const confirmedMatches = prodMatches.filter((m) => m.matchStatus === 'confirmed_match');
  const unapprovedSafetyEcos = prodEcos.filter(
    (e) => e.severity === 'safety_critical' && e.status !== 'approved' && e.status !== 'implemented',
  );
  const unapprovedSafetyReqs = prodReqs.filter(
    (r) => (r.reqType === 'safety' || r.priority === 'critical') && r.status !== 'approved',
  );
  const eolNodes = prodBom.filter((b) => b.lifecycleState === 'eol');
  const unverifiedCriticalInterfaces = prodInterfaces.filter(
    (i) => i.safetyCritical && !i.verifiedByRequirementId,
  );
  const hasCyberAsset =
    params.product.category === 'Electronics' || params.product.category === 'Electrical appliances';
  const cyberVerified = !hasCyberAsset || params.cyberPassport?.reviewStatus === 'verified';

  const checks: ReleaseGateCheck[] = [
    {
      id: 'gate-recall',
      label: 'No Active Confirmed Recall Matches',
      passed: confirmedMatches.length === 0,
      blocking: true,
      detail:
        confirmedMatches.length === 0
          ? '0 confirmed safety recall matches linked to this product.'
          : `${confirmedMatches.length} confirmed safety recall match(es) require containment before release.`,
    },
    {
      id: 'gate-safety-eco',
      label: 'Safety-Critical ECOs Approved / Implemented',
      passed: unapprovedSafetyEcos.length === 0,
      blocking: true,
      detail:
        unapprovedSafetyEcos.length === 0
          ? 'No pending safety-critical ECOs blocking release.'
          : `${unapprovedSafetyEcos.length} safety-critical ECO(s) (${unapprovedSafetyEcos.map((e) => e.ecoNumber).join(', ')}) awaiting approval.`,
    },
    {
      id: 'gate-safety-reqs',
      label: 'Critical & Safety Requirements Approved',
      passed: prodReqs.length > 0 && unapprovedSafetyReqs.length === 0,
      blocking: true,
      detail:
        prodReqs.length === 0
          ? 'No requirements defined for this product.'
          : unapprovedSafetyReqs.length === 0
            ? `All critical/safety requirements (${prodReqs.length} total) approved.`
            : `${unapprovedSafetyReqs.length} critical/safety requirement(s) still in draft/review.`,
    },
    {
      id: 'gate-bom-eol',
      label: 'No EOL Components in Active BOM',
      passed: prodBom.length > 0 && eolNodes.length === 0,
      blocking: false,
      detail:
        prodBom.length === 0
          ? 'No BOM nodes authored yet.'
          : eolNodes.length === 0
            ? `${prodBom.length} BOM nodes active or mitigable.`
            : `${eolNodes.length} BOM node(s) marked End-of-Life (${eolNodes.map((b) => b.partNumber).join(', ')}).`,
    },
    {
      id: 'gate-mbse-if',
      label: 'Safety-Critical MBSE Interfaces Verified',
      passed: unverifiedCriticalInterfaces.length === 0,
      blocking: true,
      detail:
        unverifiedCriticalInterfaces.length === 0
          ? `${prodInterfaces.length} MBSE interface link(s) traced cleanly.`
          : `${unverifiedCriticalInterfaces.length} safety-critical interface(s) lack verifying requirement.`,
    },
    {
      id: 'gate-cyber',
      label: 'Cyber Passport & SBOM Verification',
      passed: cyberVerified,
      blocking: false,
      detail: cyberVerified
        ? 'Cyber Passport verified or not required for non-connected category.'
        : 'Electronics/Appliance Cyber Passport pending reviewer verification.',
    },
  ];

  const blockingCount = checks.filter((c) => c.blocking && !c.passed).length;
  const warningCount = checks.filter((c) => !c.blocking && !c.passed).length;

  return {
    productId: params.product.id,
    productName: `${params.product.brand} ${params.product.name}`,
    readyForRelease: blockingCount === 0,
    blockingCount,
    warningCount,
    checks,
    evaluatedAt: new Date().toISOString(),
  };
}

export function exportSysMlV2Model(params: {
  product: Product;
  requirements: ProductRequirement[];
  bomNodes: BomNode[];
  interfaces: MbseInterfaceLink[];
}): string {
  const safeId = (raw: string) => raw.replace(/[^A-Za-z0-9_]/g, '_');
  const pkgName = safeId(`${params.product.brand}_${params.product.name}`);
  const prodReqs = params.requirements.filter((r) => r.productId === params.product.id);
  const prodBom = params.bomNodes.filter((b) => b.productId === params.product.id);
  const prodIfs = params.interfaces.filter((i) => i.productId === params.product.id);

  const lines: string[] = [
    `// TRACENEST HORIZON V30 SysML v2 Textual Model Export`,
    `// Product: ${params.product.brand} ${params.product.name} (${params.product.modelNumber || 'N/A'})`,
    `package ${pkgName} {`,
    `  private import ScalarValues::*;`,
    ``,
    `  part def SystemRoot {`,
    `    attribute modelNumber : String = "${params.product.modelNumber || ''}";`,
    `    attribute category : String = "${params.product.category}";`,
  ];

  for (const node of prodBom) {
    lines.push(
      `    part ${safeId(node.partNumber)} : ${safeId(node.nodeType)}Part { /* ${node.name} rev ${node.revision} qty=${node.quantity} state=${node.lifecycleState} */ }`,
    );
  }

  lines.push(`  }`);
  lines.push(``);

  for (const req of prodReqs) {
    lines.push(`  requirement def <'${req.reqCode}'> ${safeId(req.reqCode)} {`);
    lines.push(`    doc /* ${req.title}: ${req.description.replace(/\*\//g, '* /')} */`);
    lines.push(`    attribute status : String = "${req.status}";`);
    lines.push(`    attribute priority : String = "${req.priority}";`);
    lines.push(`  }`);
  }

  for (const link of prodIfs) {
    const src = prodBom.find((b) => b.id === link.sourceBomId);
    const dst = prodBom.find((b) => b.id === link.targetBomId);
    lines.push(
      `  connection ${safeId(link.interfaceCode)} : ${safeId(link.interfaceType)}Interface connect ${safeId(src?.partNumber || link.sourceBomId)} to ${safeId(dst?.partNumber || link.targetBomId)}; /* ${link.protocolOrSpec} */`,
    );
  }

  lines.push(`}`);
  return lines.join('\n');
}

export function exportOslcJsonLd(params: {
  product: Product;
  requirements: ProductRequirement[];
  ecos: EngineeringChangeOrder[];
}): Record<string, unknown> {
  const prodReqs = params.requirements.filter((r) => r.productId === params.product.id);
  const prodEcos = params.ecos.filter((e) => e.productId === params.product.id);

  return {
    '@context': {
      dcterms: 'http://purl.org/dc/terms/',
      oslc_rm: 'http://open-services.net/ns/rm#',
      oslc_cm: 'http://open-services.net/ns/cm#',
      tracenest: 'https://tracenest.local/ns/mbse#',
    },
    '@id': `urn:tracenest:product:${params.product.id}`,
    '@type': 'tracenest:ProductSystem',
    'dcterms:title': `${params.product.brand} ${params.product.name}`,
    'tracenest:modelNumber': params.product.modelNumber || null,
    'oslc_rm:requirements': prodReqs.map((r) => ({
      '@id': `urn:tracenest:requirement:${r.id}`,
      '@type': 'oslc_rm:Requirement',
      'dcterms:identifier': r.reqCode,
      'dcterms:title': r.title,
      'dcterms:description': r.description,
      'tracenest:status': r.status,
      'oslc_rm:constrainedBy': r.linkedBomIds.map((bid) => `urn:tracenest:bom:${bid}`),
    })),
    'oslc_cm:changeRequests': prodEcos.map((e) => ({
      '@id': `urn:tracenest:eco:${e.id}`,
      '@type': 'oslc_cm:ChangeRequest',
      'dcterms:identifier': e.ecoNumber,
      'dcterms:title': e.title,
      'oslc_cm:status': e.status,
      'tracenest:severity': e.severity,
    })),
  };
}

export function workflowRequiresApproval(steps: WorkflowStep[]): boolean {
  return steps.some((step) => step.consequential || step.requiresApproval || step.nodeType === 'human_approval');
}

export function activateWorkflowWithGate(
  workflow: AutonomousWorkflow,
  options: { approvedByUid: string; confirmed: boolean },
): AutonomousWorkflow {
  const needsApproval = workflowRequiresApproval(workflow.steps);
  if (needsApproval && !options.confirmed) {
    throw new Error(
      'Human approval gate required: consequential workflow steps cannot be activated without explicit operator confirmation.',
    );
  }
  const now = new Date().toISOString();
  return {
    ...workflow,
    status: 'active',
    humanApprovalConfirmed: needsApproval ? true : workflow.humanApprovalConfirmed,
    approvedByUid: needsApproval ? options.approvedByUid : workflow.approvedByUid,
    approvedAt: needsApproval ? now : workflow.approvedAt,
    updatedAt: now,
  };
}

export function executeWorkflowReplay(
  workflow: AutonomousWorkflow,
  context: { matchedRecallCount: number; eolBomCount: number; actorUid: string },
): WorkflowExecutionTrace {
  const ordered = [...workflow.steps].sort((a, b) => a.order - b.order);
  const traceSteps: WorkflowTraceStep[] = [];
  let status: WorkflowExecutionTrace['status'] = 'completed';

  for (const step of ordered) {
    if (step.consequential && !workflow.humanApprovalConfirmed) {
      traceSteps.push({
        stepId: step.id,
        order: step.order,
        nodeType: step.nodeType,
        label: step.label,
        outcome: 'blocked_unapproved',
        detail: 'Blocked consequential action because explicit human approval has not been confirmed.',
      });
      status = 'blocked';
      break;
    }

    if (step.nodeType === 'human_approval' && !workflow.humanApprovalConfirmed) {
      traceSteps.push({
        stepId: step.id,
        order: step.order,
        nodeType: step.nodeType,
        label: step.label,
        outcome: 'halted_for_human_approval',
        detail: 'Execution paused cleanly at human review checkpoint.',
      });
      status = 'paused_at_approval_gate';
      break;
    }

    let detail = step.configSummary;
    if (step.nodeType === 'rule_check') {
      detail = `Evaluated deterministic telemetry: matchedRecalls=${context.matchedRecallCount}, eolNodes=${context.eolBomCount}.`;
    } else if (step.nodeType === 'human_approval') {
      detail = `Human approval confirmed by ${workflow.approvedByUid || context.actorUid}.`;
    } else if (step.nodeType === 'completion') {
      detail = `Closed workflow trace cleanly with immutable audit summary (${step.label}).`;
    }

    traceSteps.push({
      stepId: step.id,
      order: step.order,
      nodeType: step.nodeType,
      label: step.label,
      outcome: 'executed',
      detail,
    });
  }

  return {
    id: `trace-${Date.now().toString(36)}`,
    workflowId: workflow.id,
    workflowName: workflow.name,
    ownerId: context.actorUid,
    status,
    executedAt: new Date().toISOString(),
    steps: traceSteps,
  };
}

export function buildEntityResolutionReport(
  products: Product[],
  bomNodes: BomNode[],
  regulationsCount: number,
): {
  clusters: EntityResolutionCluster[];
  ontology: ProductOntologyNode[];
  overallCompletenessPct: number;
} {
  const clusterMap = new Map<string, Product[]>();
  const fieldsToCheck: Array<keyof Product> = [
    'brand',
    'modelNumber',
    'barcode',
    'serialNumber',
    'warrantyExpiryDate',
  ];

  let totalScore = 0;
  for (const p of products) {
    let filled = 0;
    for (const f of fieldsToCheck) {
      const val = p[f];
      if (typeof val === 'string' && val.trim().length > 0) filled += 1;
    }
    totalScore += (filled / fieldsToCheck.length) * 100;

    const normBrand = p.brand.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const normModel = (p.modelNumber || p.name).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const canonicalKey = `${normBrand}::${normModel}`;
    const list = clusterMap.get(canonicalKey) || [];
    list.push(p);
    clusterMap.set(canonicalKey, list);
  }

  const clusters: EntityResolutionCluster[] = Array.from(clusterMap.entries()).map(([key, group], idx) => {
    const filledScores = group.map((p) => {
      const filled = fieldsToCheck.filter((f) => {
        const val = p[f];
        return typeof val === 'string' && val.trim().length > 0;
      }).length;
      return Math.round((filled / fieldsToCheck.length) * 100);
    });
    const avgPct = Math.round(filledScores.reduce((a, b) => a + b, 0) / filledScores.length);
    return {
      clusterId: `cluster-${idx + 1}`,
      canonicalKey: key,
      brand: group[0].brand,
      modelNumber: group[0].modelNumber || 'Unassigned',
      memberProductIds: group.map((g) => g.id),
      memberNames: group.map((g) => g.name),
      completenessScorePct: avgPct,
      issueNote:
        group.length > 1
          ? `Potential duplicate/multi-unit alias group (${group.length} records).`
          : avgPct < 80
            ? 'Missing serial/barcode/warranty identifier fields.'
            : 'Canonical record normalized.',
    };
  });

  const ontology: ProductOntologyNode[] = [
    {
      id: 'onto-family',
      layer: 'ProductFamily',
      label: 'Registered Product Entities',
      linkedCount: products.length,
      relationSummary: `${new Set(products.map((p) => p.category)).size} active categories`,
    },
    {
      id: 'onto-asm',
      layer: 'Assembly',
      label: 'Top-Level Assemblies',
      linkedCount: bomNodes.filter((b) => b.nodeType === 'assembly').length,
      relationSummary: 'Root BOM hardware structures',
    },
    {
      id: 'onto-sub',
      layer: 'Subassembly',
      label: 'Subassemblies & Modules',
      linkedCount: bomNodes.filter((b) => b.nodeType === 'subassembly' || b.nodeType === 'component').length,
      relationSummary: 'Component & supplier dependency nodes',
    },
    {
      id: 'onto-fw',
      layer: 'MaterialClass',
      label: 'Firmware & Packaging Classes',
      linkedCount: bomNodes.filter((b) => b.nodeType === 'firmware' || b.nodeType === 'packaging').length,
      relationSummary: 'SBOM & physical packaging material anchors',
    },
    {
      id: 'onto-reg',
      layer: 'Regulation',
      label: 'Regulatory Authority Controls',
      linkedCount: regulationsCount,
      relationSummary: 'Linked compliance frameworks (CPSC / EU CRA / GPSR)',
    },
  ];

  const overallCompletenessPct = products.length > 0 ? Math.round(totalScore / products.length) : 0;

  return { clusters, ontology, overallCompletenessPct };
}

export const ROBOTICS_GATEWAY_MATRIX: RoboticsGatewaySpec[] = [
  {
    id: 'gw-ros2',
    protocol: 'ROS 2 DDS',
    statusTier: 'INTEGRATION_READY',
    schemaContract: 'diagnostic_msgs/DiagnosticArray -> ProductLifecycleEvent JSON schema',
    securityControl: 'SROS2 mutual TLS keystore + topic ACL whitelist',
    safetyInterlock: 'Read-only telemetry ingestion; physical actuator commands blocked at gateway.',
  },
  {
    id: 'gw-mqtt',
    protocol: 'MQTT v5',
    statusTier: 'INTEGRATION_READY',
    schemaContract: 'tracenest/v30/{deviceId}/telemetry (UTF-8 JSON with ISO-8601 timestamp)',
    securityControl: 'TLS 1.3 client certificates + per-device topic authorization',
    safetyInterlock: 'Drops stale/out-of-window packets; flags missing cold-chain heartbeat.',
  },
  {
    id: 'gw-opcua',
    protocol: 'OPC UA',
    statusTier: 'INTEGRATION_READY',
    schemaContract: 'OPC UA NodeSet2 Part Revision -> BomNode & ECO Gate Mapper',
    securityControl: 'SignAndEncrypt Basic256Sha256 session policy',
    safetyInterlock: 'Factory PLC read-only subscription; writeback requires human ECO sign-off.',
  },
  {
    id: 'gw-onnx',
    protocol: 'ONNX Edge Runtime',
    statusTier: 'FUTURE_ROADMAP',
    schemaContract: 'Float32 defect classification tensor -> ForensicFinding draft',
    securityControl: 'SHA-256 signed model bundle verification',
    safetyInterlock: 'Outputs always tagged ai_extracted_pending_review; never auto-certifies.',
  },
];

export const HORIZON_V30_CAPABILITY_MATRIX: HorizonCapabilityRow[] = [
  {
    domain: 'AI Intelligence',
    capability: '20-Agent Council, GraphRAG Context, Injection Defense & Latency/Cost Log',
    statusTier: 'FULLY_IMPLEMENTED',
    evidenceSummary: 'Server-side Gemini orchestration + injection blocker + execution audit logs.',
  },
  {
    domain: '3D Spatial Twin',
    capability: 'Interactive Three.js WebGL Assembly Explorer + 2D SVG Fallback',
    statusTier: 'FULLY_IMPLEMENTED',
    evidenceSummary: 'Hardware/software WebGL detection, Raycaster part inspection, exploded view & accessible table.',
  },
  {
    domain: 'Systems Engineering',
    capability: 'MBSE Interfaces, Configuration Baselines, ADRs, Release Gate & SysML v2/OSLC',
    statusTier: 'FULLY_IMPLEMENTED',
    evidenceSummary: 'Integrated directly into Engineering Workbench without duplicating BOM/Requirements.',
  },
  {
    domain: 'Product Forensics',
    capability: 'GS1 GTIN Check Digit, Leading-Zero Collision, Duplicate Serial & Provenance Audit',
    statusTier: 'FULLY_IMPLEMENTED',
    evidenceSummary: 'Deterministic rule engine over Vault products, cyber passports, and notices.',
  },
  {
    domain: 'Physics Simulation',
    capability: 'Battery RC Electro-Thermal, Enclosure Convection & Circularity Energy Models',
    statusTier: 'SIMULATED',
    evidenceSummary: 'Explicit equations, assumptions, and non-certification disclaimers displayed.',
  },
  {
    domain: 'Autonomous Workflows',
    capability: 'Visual DAG Builder, Versioning, Replay & Mandatory Human Approval Gate',
    statusTier: 'FULLY_IMPLEMENTED',
    evidenceSummary: 'Consequential steps fail closed unless explicit operator approval is confirmed.',
  },
  {
    domain: 'Data Intelligence',
    capability: 'Entity Resolution Clustering & Product Ontology Layer Explorer',
    statusTier: 'FULLY_IMPLEMENTED',
    evidenceSummary: 'Canonical deduplication scoring across registered product identifiers.',
  },
  {
    domain: 'Offline Edition',
    capability: 'Standalone Self-Contained Single-File HTML (tracenest.html V30.0)',
    statusTier: 'LOCALLY_IMPLEMENTED',
    evidenceSummary: 'All local storage, offline forensics, physics sims, and 15/15 built-in diagnostics work offline.',
  },
  {
    domain: 'Industrial Telemetry',
    capability: 'ROS 2 DDS, MQTT v5 & OPC UA Edge Gateways',
    statusTier: 'INTEGRATION_READY',
    evidenceSummary: 'Validated schema contracts and read-only safety interlock specs; external brokers not attached.',
  },
  {
    domain: 'Edge Inference',
    capability: 'ONNX Runtime Local Vision Defect Classification',
    statusTier: 'FUTURE_ROADMAP',
    evidenceSummary: 'Targeted for native edge worker runtime in post-Horizon milestone.',
  },
  {
    domain: 'Relational SQL',
    capability: 'Hosted Cloud SQL (PostgreSQL) Provisioning',
    statusTier: 'BLOCKED',
    evidenceSummary: 'GCP project quota exhausted (DEVELOPER_EDITION_QUOTA_PER_PROJECT_EXHAUSTED); running on Firestore + Express Store.',
  },
];
