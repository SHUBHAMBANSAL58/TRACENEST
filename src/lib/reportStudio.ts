import type {
  BomNode,
  CyberPassport,
  EngineeringChangeOrder,
  EvidenceRecord,
  NotificationItem,
  Product,
  ProductLifecycleEvent,
  RecallNotice,
} from '../types/tracenest';
import type { InvestigationTrayItem } from './investigationTray';
import { computePortfolioCompleteness, computeWarrantyWindowStats } from './omegaVisuals';
import { auditPortfolioDataQuality } from './v10Analytics';

export interface GroundedInsightHighlight {
  id: string;
  severity: 'critical' | 'warning' | 'info' | 'nominal';
  category: 'Safety Alert' | 'Data Quality' | 'Warranty' | 'Evidence' | 'Portfolio';
  title: string;
  detail: string;
  sourceRef: string;
  to: string;
}

export interface GroundedDashboardIntelligenceSnapshot {
  headline: string;
  summary: string;
  verifiedRecordCount: number;
  attentionCount: number;
  highlights: GroundedInsightHighlight[];
  honestDisclosure: string;
}

export function buildGroundedDashboardIntelligenceSnapshot(params: {
  products: Product[];
  notices: RecallNotice[];
  evidenceRecords?: EvidenceRecord[];
  lifecycleEvents?: ProductLifecycleEvent[];
  notifications?: NotificationItem[];
  cyberPassports?: CyberPassport[];
  reminderDays?: number;
  nowMs?: number;
}): GroundedDashboardIntelligenceSnapshot {
  const {
    products,
    notices,
    evidenceRecords = [],
    lifecycleEvents = [],
    notifications = [],
    cyberPassports = [],
    reminderDays = 30,
    nowMs = Date.now(),
  } = params;

  const publishedNotices = notices.filter((n) => n.status === 'published');
  const confirmedProducts = products.filter((p) => p.highestMatchStatus === 'confirmed_match');
  const potentialProducts = products.filter((p) => p.highestMatchStatus === 'potential_match');
  const unreadAlerts = notifications.filter((n) => !n.isRead);
  const warrantyStats = computeWarrantyWindowStats(products, reminderDays, nowMs);
  const completeness = computePortfolioCompleteness(products);
  const quality = auditPortfolioDataQuality({
    products,
    lifecycleEvents,
    cyberPassports,
  });

  const highlights: GroundedInsightHighlight[] = [];

  for (const prod of confirmedProducts.slice(0, 2)) {
    highlights.push({
      id: `confirmed:${prod.id}`,
      severity: 'critical',
      category: 'Safety Alert',
      title: `Confirmed recall match on ${prod.name}`,
      detail: `${prod.brand} · Model ${prod.modelNumber || 'N/A'} requires immediate notice review and remedy action.`,
      sourceRef: `product:${prod.id}`,
      to: `/vault/${prod.id}?tab=safety`,
    });
  }

  for (const prod of potentialProducts.slice(0, 2)) {
    highlights.push({
      id: `potential:${prod.id}`,
      severity: 'warning',
      category: 'Safety Alert',
      title: `Potential recall overlap on ${prod.name}`,
      detail: `Verify batch (${prod.batchNumber || 'missing'}) and serial number against published bulletins.`,
      sourceRef: `product:${prod.id}`,
      to: `/vault/${prod.id}?tab=safety`,
    });
  }

  if (warrantyStats.expiredCount > 0 || warrantyStats.expiringSoonCount > 0) {
    highlights.push({
      id: 'warranty:window',
      severity: warrantyStats.expiredCount > 0 ? 'warning' : 'info',
      category: 'Warranty',
      title: `${warrantyStats.expiringSoonCount} warranty expiring soon · ${warrantyStats.expiredCount} expired`,
      detail: `Within your ${reminderDays}-day reminder window across ${products.length} Vault item(s).`,
      sourceRef: 'vault:warranty_window',
      to: '/warranty',
    });
  }

  const missingSerialOrBatch = products.filter(
    (p) => !p.serialNumber?.trim() || (!p.batchNumber?.trim() && !p.lotNumber?.trim()),
  );
  if (missingSerialOrBatch.length > 0) {
    highlights.push({
      id: 'quality:identifiers',
      severity: 'warning',
      category: 'Data Quality',
      title: `${missingSerialOrBatch.length} item(s) missing serial or batch/lot codes`,
      detail: `Identifier completeness is ${completeness.overallScorePct}%. Completing missing lot fields eliminates false-positive recall ambiguity.`,
      sourceRef: `quality:completeness:${completeness.overallScorePct}%`,
      to: '/vault',
    });
  }

  const unverifiedEvidence = evidenceRecords.filter((e) => e.verificationState !== 'human_verified');
  if (evidenceRecords.length > 0 && unverifiedEvidence.length > 0) {
    highlights.push({
      id: 'evidence:pending',
      severity: 'info',
      category: 'Evidence',
      title: `${unverifiedEvidence.length} of ${evidenceRecords.length} evidence document(s) await verification`,
      detail: `Asset evidence coverage sits at ${quality.evidenceCoveragePct}%. Review uploaded SHA-256 hashes in Evidence Vault.`,
      sourceRef: 'evidence:records',
      to: '/supply-chain?tab=evidence',
    });
  }

  if (highlights.length === 0) {
    highlights.push({
      id: 'portfolio:nominal',
      severity: 'nominal',
      category: 'Portfolio',
      title:
        products.length > 0
          ? `All ${products.length} Vault item(s) currently clear of recall matches`
          : 'Vault ready for product registration',
      detail:
        products.length > 0
          ? `Monitored against ${publishedNotices.length} published regulatory notices.`
          : 'Register items or import CSV records to activate automated safety and warranty tracking.',
      sourceRef: 'vault:summary',
      to: products.length > 0 ? '/intelligence?tab=reports' : '/vault/new',
    });
  }

  const attentionCount =
    confirmedProducts.length +
    potentialProducts.length +
    warrantyStats.expiringSoonCount +
    unreadAlerts.length;

  const headline =
    confirmedProducts.length > 0
      ? `${confirmedProducts.length} confirmed recall alert(s) require immediate inspection`
      : potentialProducts.length > 0
        ? `${potentialProducts.length} potential safety overlap(s) awaiting label verification`
        : products.length > 0
          ? `Portfolio nominal across ${products.length} item(s) and ${publishedNotices.length} notices`
          : 'Awaiting registered products to synthesize portfolio intelligence';

  const summary = `Grounded in ${products.length} Vault record(s), ${publishedNotices.length} published safety notice(s), ${evidenceRecords.length} evidence record(s), and ${lifecycleEvents.length} lifecycle log(s).`;

  return {
    headline,
    summary,
    verifiedRecordCount: products.length + publishedNotices.length + evidenceRecords.length,
    attentionCount,
    highlights: highlights.slice(0, 4),
    honestDisclosure:
      'Derived strictly from recorded Vault, Notice, Warranty, and Evidence records; unverified records are explicitly labeled.',
  };
}

export type IntelligenceReportType =
  | 'portfolio_intelligence'
  | 'recall_investigation'
  | 'data_quality_audit'
  | 'product_provenance'
  | 'product_comparison';

export function normalizeReportType(raw: string | null | undefined): IntelligenceReportType {
  const clean = (raw || '').trim().toLowerCase();
  if (
    clean === 'portfolio_intelligence' ||
    clean === 'recall_investigation' ||
    clean === 'data_quality_audit' ||
    clean === 'product_provenance' ||
    clean === 'product_comparison'
  ) {
    return clean;
  }
  if (clean === 'supply_chain_risk' || clean === 'warranty_audit') {
    return 'portfolio_intelligence';
  }
  if (clean === 'product_safety_summary' || clean === 'provenance') {
    return 'product_provenance';
  }
  if (clean === 'recall' || clean === 'safety_investigation') {
    return 'recall_investigation';
  }
  if (clean === 'quality' || clean === 'evidence_audit') {
    return 'data_quality_audit';
  }
  return 'portfolio_intelligence';
}

export interface StructuredIntelligenceReport {
  reportId: string;
  reportType: IntelligenceReportType;
  title: string;
  generatedAt: string;
  executiveSummary: string;
  verifiedFacts: Array<{ label: string; value: string; sourceRef: string }>;
  missingDataGaps: string[];
  recommendedNextSteps: string[];
  honestGuarantee: string;
}

function extractTrayProductIds(trayItems: InvestigationTrayItem[]): string[] {
  const ids: string[] = [];
  for (const item of trayItems) {
    if (item.kind !== 'product') continue;
    if (item.id.startsWith('product:')) {
      ids.push(item.id.slice('product:'.length));
    } else if (item.to.startsWith('/vault/')) {
      const slug = item.to.slice('/vault/'.length).split(/[?#]/)[0];
      if (slug && slug !== 'new') ids.push(slug);
    } else {
      ids.push(item.id);
    }
  }
  return Array.from(new Set(ids));
}

export function generateStructuredIntelligenceReport(params: {
  reportType: IntelligenceReportType;
  products: Product[];
  notices: RecallNotice[];
  evidenceRecords?: EvidenceRecord[];
  lifecycleEvents?: ProductLifecycleEvent[];
  bomNodes?: BomNode[];
  ecos?: EngineeringChangeOrder[];
  selectedProductId?: string;
  comparisonProductIds?: string[];
  pinnedTrayItems?: InvestigationTrayItem[];
  nowIso?: string;
}): StructuredIntelligenceReport {
  const {
    reportType,
    products: allProducts,
    notices,
    evidenceRecords = [],
    lifecycleEvents = [],
    bomNodes = [],
    ecos = [],
    selectedProductId,
    comparisonProductIds = [],
    pinnedTrayItems = [],
    nowIso = new Date().toISOString(),
  } = params;

  const trayProductIds = extractTrayProductIds(pinnedTrayItems);
  const trayMatchedProducts =
    trayProductIds.length > 0
      ? allProducts.filter((p) => trayProductIds.includes(p.id))
      : [];
  const products = trayMatchedProducts.length > 0 ? trayMatchedProducts : allProducts;
  const isTrayScoped = pinnedTrayItems.length > 0;
  const traySuffix = isTrayScoped
    ? ` [Scoped to ${pinnedTrayItems.length} pinned Investigation Tray entity(s)]`
    : '';

  const appendTrayFacts = (base: StructuredIntelligenceReport): StructuredIntelligenceReport => {
    if (!isTrayScoped) return base;
    const trayFacts = pinnedTrayItems.slice(0, 6).map((item) => ({
      label: `Pinned ${item.kind.toUpperCase()}`,
      value: item.sublabel ? `${item.label} (${item.sublabel})` : item.label,
      sourceRef: `tray:${item.id}`,
    }));
    return {
      ...base,
      executiveSummary: `${base.executiveSummary}${traySuffix}`,
      verifiedFacts: [...base.verifiedFacts, ...trayFacts],
    };
  };

  const publishedNotices = notices.filter((n) => n.status === 'published');
  const completeness = computePortfolioCompleteness(products);
  const warrantyStats = computeWarrantyWindowStats(products, 30, Date.parse(nowIso) || Date.now());
  const reportId = `rpt_${reportType}_${nowIso.slice(0, 10)}`;

  if (reportType === 'product_provenance') {
    const prod =
      products.find((p) => p.id === selectedProductId) ||
      allProducts.find((p) => p.id === selectedProductId) ||
      products[0];
    if (!prod) {
      return appendTrayFacts({
        reportId,
        reportType,
        title: 'Single-Product Provenance & Lifecycle Report',
        generatedAt: nowIso,
        executiveSummary: 'No products found in Vault to assemble a provenance report.',
        verifiedFacts: [],
        missingDataGaps: ['Vault contains zero registered products.'],
        recommendedNextSteps: ['Register a product in My Vault before exporting provenance reports.'],
        honestGuarantee: 'Report reflects only recorded Vault records; no external fields inferred.',
      });
    }

    const prodEvents = lifecycleEvents.filter((e) => e.productId === prod.id);
    const prodEvidence = evidenceRecords.filter((e) => e.productId === prod.id);
    const prodBom = bomNodes.filter((b) => b.productId === prod.id);
    const prodEcos = ecos.filter((e) => e.productId === prod.id);

    const gaps: string[] = [];
    if (!prod.modelNumber?.trim()) gaps.push('Missing Model Number.');
    if (!prod.batchNumber?.trim() && !prod.lotNumber?.trim()) gaps.push('Missing Batch / Lot code.');
    if (!prod.serialNumber?.trim()) gaps.push('Missing Serial Number.');
    if (!prod.warrantyExpiryDate?.trim()) gaps.push('Missing Warranty Expiry Date.');
    if (prodEvidence.length === 0) gaps.push('No SHA-256 evidence records attached.');

    const verifiedCount = prodEvidence.filter((e) => e.verificationState === 'human_verified').length;

    return appendTrayFacts({
      reportId,
      reportType,
      title: `Product Provenance Report · ${prod.name}`,
      generatedAt: nowIso,
      executiveSummary: `${prod.brand} ${prod.name} (${prod.category}) carries match status "${prod.highestMatchStatus.replace('_', ' ')}", ${prodBom.length} BOM node(s), ${prodEvents.length} lifecycle event(s), and ${verifiedCount}/${prodEvidence.length} verified evidence document(s).`,
      verifiedFacts: [
        { label: 'Product Name', value: prod.name, sourceRef: `product:${prod.id}` },
        { label: 'Brand & Manufacturer', value: `${prod.brand} / ${prod.manufacturer || 'Not recorded'}`, sourceRef: `product:${prod.id}` },
        { label: 'Model / Batch / Serial', value: `${prod.modelNumber || 'N/A'} · ${prod.batchNumber || prod.lotNumber || 'N/A'} · ${prod.serialNumber || 'N/A'}`, sourceRef: `product:${prod.id}` },
        { label: 'Recall Match Status', value: prod.highestMatchStatus, sourceRef: `product:${prod.id}` },
        { label: 'BOM Subassemblies', value: `${prodBom.length} registered part(s)`, sourceRef: prodBom.map((b) => `bom:${b.id}`).join(', ') || 'none' },
        { label: 'Open / Logged ECOs', value: `${prodEcos.length} change order(s)`, sourceRef: prodEcos.map((e) => `eco:${e.id}`).join(', ') || 'none' },
        { label: 'Evidence Provenance', value: `${verifiedCount} human verified of ${prodEvidence.length} uploaded`, sourceRef: prodEvidence.map((e) => `evidence:${e.id}`).join(', ') || 'none' },
      ],
      missingDataGaps: gaps.length > 0 ? gaps : ['All core identifiers and evidence hooks recorded.'],
      recommendedNextSteps: [
        ...(prod.highestMatchStatus === 'confirmed_match'
          ? ['Review linked official recall notice remedy steps and log owner action immediately.']
          : []),
        ...(gaps.length > 0 ? [`Complete missing fields: ${gaps.join(' ')}`] : []),
        'Run Recall Radar re-evaluation after updating serial or batch metadata.',
      ],
      honestGuarantee:
        'Verified facts cite exact Vault, BOM, ECO, and Evidence IDs. Missing fields are explicitly disclosed and never estimated.',
    });
  }

  if (reportType === 'product_comparison') {
    const explicitMatched =
      comparisonProductIds.length >= 2
        ? products.filter((p) => comparisonProductIds.includes(p.id))
        : [];
    const chosen =
      explicitMatched.length >= 2
        ? explicitMatched
        : products.slice(0, Math.min(4, products.length));

    if (chosen.length < 2) {
      return appendTrayFacts({
        reportId,
        reportType,
        title: 'Product Portfolio Comparison Summary',
        generatedAt: nowIso,
        executiveSummary: 'Select at least 2 Vault items to generate a comparative matrix.',
        verifiedFacts: chosen.map((p) => ({
          label: p.name,
          value: `${p.brand} · ${p.highestMatchStatus}`,
          sourceRef: `product:${p.id}`,
        })),
        missingDataGaps: ['Fewer than 2 products selected for comparison.'],
        recommendedNextSteps: ['Register or select at least two products to compare exposure and readiness.'],
        honestGuarantee: 'Direct record-by-record comparison without synthetic composite scoring.',
      });
    }

    const facts = chosen.map((p) => {
      const evCount = evidenceRecords.filter((e) => e.productId === p.id).length;
      const bomCount = bomNodes.filter((b) => b.productId === p.id).length;
      return {
        label: `${p.name} (${p.brand})`,
        value: `Status: ${p.highestMatchStatus} · Model: ${p.modelNumber || 'N/A'} · Warranty: ${p.warrantyExpiryDate || 'Missing'} · Evidence: ${evCount} · BOM: ${bomCount}`,
        sourceRef: `product:${p.id}`,
      };
    });

    const missingDataGaps: string[] = [];
    for (const p of chosen) {
      if (!p.serialNumber?.trim()) missingDataGaps.push(`${p.name}: missing serial number.`);
      if (!p.warrantyExpiryDate?.trim()) missingDataGaps.push(`${p.name}: missing warranty expiry.`);
    }

    return appendTrayFacts({
      reportId,
      reportType,
      title: `Product Comparison Report (${chosen.length} Items)`,
      generatedAt: nowIso,
      executiveSummary: `Side-by-side safety, identifier, warranty, and BOM readiness comparison across ${chosen.map((c) => c.name).join(', ')}.`,
      verifiedFacts: facts,
      missingDataGaps: missingDataGaps.length > 0 ? missingDataGaps : ['No identifier gaps across compared items.'],
      recommendedNextSteps: [
        'Prioritize items with confirmed_match or missing serial identifiers for immediate inspection.',
        'Harmonize warranty dates and supporting receipts inside each product dossier.',
      ],
      honestGuarantee: 'Side-by-side comparison reflects recorded attributes only; no synthetic winner ranking is fabricated.',
    });
  }

  if (reportType === 'recall_investigation') {
    const confirmed = products.filter((p) => p.highestMatchStatus === 'confirmed_match');
    const potential = products.filter((p) => p.highestMatchStatus === 'potential_match');
    const facts = [
      { label: 'Confirmed Recall Matches', value: `${confirmed.length} product(s)`, sourceRef: confirmed.map((c) => `product:${c.id}`).join(', ') || 'none' },
      { label: 'Potential Overlaps', value: `${potential.length} product(s)`, sourceRef: potential.map((c) => `product:${c.id}`).join(', ') || 'none' },
      { label: 'Monitored Published Notices', value: `${publishedNotices.length} notice(s)`, sourceRef: publishedNotices.slice(0, 6).map((n) => `notice:${n.noticeCode}`).join(', ') || 'none' },
      ...confirmed.slice(0, 5).map((p) => ({
        label: `Confirmed Item · ${p.name}`,
        value: `${p.brand} · Model ${p.modelNumber || 'N/A'} · Batch ${p.batchNumber || p.lotNumber || 'N/A'}`,
        sourceRef: `product:${p.id}`,
      })),
    ];

    const missingLots = products.filter((p) => !p.batchNumber?.trim() && !p.lotNumber?.trim());

    return appendTrayFacts({
      reportId,
      reportType,
      title: 'Recall Exposure & Investigation Dossier',
      generatedAt: nowIso,
      executiveSummary: `Evaluated ${products.length} Vault item(s) against ${publishedNotices.length} published recall notice(s): ${confirmed.length} confirmed match(es) and ${potential.length} potential overlap(s) identified.`,
      verifiedFacts: facts,
      missingDataGaps:
        missingLots.length > 0
          ? [`${missingLots.length} product(s) lack batch/lot codes, preventing exact lot elimination.`]
          : ['All registered products specify batch or lot identifiers.'],
      recommendedNextSteps: [
        ...(confirmed.length > 0 ? ['Isolate confirmed-match items and log Recall Action status in My Vault.'] : []),
        ...(potential.length > 0 ? ['Inspect physical rating labels to resolve potential_match items.'] : []),
        'Export Warranty & Recall Claim PDFs for affected units.',
      ],
      honestGuarantee: 'Matches are computed strictly from published verified notices and registered identifiers.',
    });
  }

  if (reportType === 'data_quality_audit') {
    const missingSerial = products.filter((p) => !p.serialNumber?.trim()).length;
    const missingModel = products.filter((p) => !p.modelNumber?.trim()).length;
    const unverifiedEv = evidenceRecords.filter((e) => e.verificationState !== 'human_verified').length;

    return appendTrayFacts({
      reportId,
      reportType,
      title: 'Portfolio Data Quality & Evidence Readiness Audit',
      generatedAt: nowIso,
      executiveSummary: `Overall identifier completeness is ${completeness.overallScorePct}% across ${products.length} Vault product(s), with ${completeness.withWarrantyCount}/${products.length} warranty dates recorded.`,
      verifiedFacts: [
        { label: 'Identifier Completeness Score', value: `${completeness.overallScorePct}%`, sourceRef: 'vault:completeness' },
        { label: 'Model Numbers Recorded', value: `${completeness.withModelCount} / ${products.length}`, sourceRef: 'vault:models' },
        { label: 'Batch / Lot Codes Recorded', value: `${completeness.withBatchOrLotCount} / ${products.length}`, sourceRef: 'vault:batches' },
        { label: 'Serial Numbers Recorded', value: `${completeness.withSerialCount} / ${products.length}`, sourceRef: 'vault:serials' },
        { label: 'Evidence Verification Backlog', value: `${unverifiedEv} unverified of ${evidenceRecords.length}`, sourceRef: 'evidence:records' },
      ],
      missingDataGaps: [
        ...(missingModel > 0 ? [`${missingModel} item(s) missing model number.`] : []),
        ...(missingSerial > 0 ? [`${missingSerial} item(s) missing serial number.`] : []),
        ...(warrantyStats.missingCount > 0 ? [`${warrantyStats.missingCount} item(s) missing warranty expiry.`] : []),
      ],
      recommendedNextSteps: [
        'Use Camera Barcode/QR Scanner or Label Extractor to backfill missing serial and batch numbers.',
        'Verify uploaded lab or invoice records in Supply Chain -> Evidence Vault.',
      ],
      honestGuarantee: 'Completeness metrics represent field population ratios only, not regulatory approval.',
    });
  }

  // Default: 'portfolio_intelligence'
  const singleSourceBom = bomNodes.filter(
    (b) => b.lifecycleState === 'single_source_risk' || b.lifecycleState === 'eol',
  );
  return appendTrayFacts({
    reportId,
    reportType: 'portfolio_intelligence',
    title: 'Executive Portfolio Safety & Supply Intelligence Report',
    generatedAt: nowIso,
    executiveSummary: `Portfolio covers ${products.length} item(s), ${publishedNotices.length} monitored regulatory notice(s), ${bomNodes.length} BOM node(s), and ${warrantyStats.activeCount + warrantyStats.expiringSoonCount} covered warranties.`,
    verifiedFacts: [
      { label: 'Registered Portfolio Items', value: `${products.length}`, sourceRef: 'vault:products' },
      { label: 'Confirmed Recall Matches', value: `${products.filter((p) => p.highestMatchStatus === 'confirmed_match').length}`, sourceRef: 'vault:safety' },
      { label: 'Identifier Readiness', value: `${completeness.overallScorePct}%`, sourceRef: 'vault:completeness' },
      { label: 'Single-Source / EOL BOM Risks', value: `${singleSourceBom.length} part(s)`, sourceRef: singleSourceBom.map((b) => `bom:${b.id}`).join(', ') || 'none' },
      { label: 'Warranties Expiring (30d)', value: `${warrantyStats.expiringSoonCount}`, sourceRef: 'vault:warranties' },
      { label: 'Evidence Documents', value: `${evidenceRecords.length} record(s)`, sourceRef: 'evidence:records' },
    ],
    missingDataGaps: [
      ...(warrantyStats.missingCount > 0 ? [`${warrantyStats.missingCount} product(s) missing warranty expiry date.`] : []),
      ...(products.length - completeness.withSerialCount > 0
        ? [`${products.length - completeness.withSerialCount} product(s) missing serial number.`]
        : []),
    ],
    recommendedNextSteps: [
      'Resolve any confirmed or potential recall matches inside Safety Insights / My Vault.',
      'Diversify single-source or EOL BOM components identified in Engineering Workbench.',
      'Attach purchase invoices or test certificates to improve evidence coverage.',
    ],
    honestGuarantee:
      'Every metric in this report maps to live TRACENEST records. Recommendations are advisory and require human verification.',
  });
}

export function formatReportAsMarkdown(report: StructuredIntelligenceReport): string {
  const lines: string[] = [
    `# ${report.title}`,
    `- **Report ID**: \`${report.reportId}\``,
    `- **Generated At**: ${report.generatedAt}`,
    '',
    '## Executive Summary',
    report.executiveSummary,
    '',
    '## Verified Facts (Source-Cited)',
    ...(report.verifiedFacts.length > 0
      ? report.verifiedFacts.map((f) => `- **${f.label}**: ${f.value} _(${f.sourceRef})_`)
      : ['- No verified records recorded in scope.']),
    '',
    '## Disclosed Data Gaps & Missing Records',
    ...(report.missingDataGaps.length > 0
      ? report.missingDataGaps.map((g) => `- ${g}`)
      : ['- No gaps detected.']),
    '',
    '## Advisory Next Steps (Human Decision Required)',
    ...report.recommendedNextSteps.map((s) => `- ${s}`),
    '',
    `> **Honesty & Provenance Notice**: ${report.honestGuarantee}`,
  ];
  return lines.join('\n');
}

function escapeCsvCell(value: string): string {
  const trimmed = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function formatReportAsCsv(report: StructuredIntelligenceReport): string {
  const rows: Array<[string, string, string, string]> = [
    ['Section', 'Label', 'Value', 'SourceReference'],
    ['Metadata', 'Report ID', report.reportId, 'report:id'],
    ['Metadata', 'Report Type', report.reportType, 'report:type'],
    ['Metadata', 'Title', report.title, 'report:title'],
    ['Metadata', 'Generated At', report.generatedAt, 'report:timestamp'],
    ['Summary', 'Executive Summary', report.executiveSummary, 'report:summary'],
    ...report.verifiedFacts.map(
      (f): [string, string, string, string] => ['Verified Fact', f.label, f.value, f.sourceRef],
    ),
    ...report.missingDataGaps.map(
      (gap, idx): [string, string, string, string] => [
        'Disclosed Data Gap',
        `Gap ${idx + 1}`,
        gap,
        'audit:gap',
      ],
    ),
    ...report.recommendedNextSteps.map(
      (step, idx): [string, string, string, string] => [
        'Advisory Next Step',
        `Action ${idx + 1}`,
        step,
        'advisory:human_review',
      ],
    ),
    ['Guarantee', 'Provenance & Honesty Notice', report.honestGuarantee, 'report:guarantee'],
  ];

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export interface HypotheticalScenarioInput {
  targetSupplierName?: string;
  simulateRecallBatchExpansionPct: number;
  simulateIdentifierBackfillPct: number;
}

export interface HypotheticalScenarioResult {
  isHypothetical: true;
  disclaimer: string;
  baselineAffectedBomCount: number;
  projectedDisruptedBomCount: number;
  baselineAmbiguousProducts: number;
  projectedAmbiguousProductsAfterBackfill: number;
  baselineRecallExposedCount: number;
  projectedRecallExposedCount: number;
  impactNotes: string[];
}

export function evaluateHypotheticalScenario(params: {
  products: Product[];
  bomNodes: BomNode[];
  input: HypotheticalScenarioInput;
}): HypotheticalScenarioResult {
  const { products, bomNodes, input } = params;
  const cleanSupplier = (input.targetSupplierName || '').trim().toLowerCase();
  const backfillRatio = Math.max(0, Math.min(100, input.simulateIdentifierBackfillPct)) / 100;
  const expansionRatio = Math.max(0, Math.min(100, input.simulateRecallBatchExpansionPct)) / 100;

  const baselineAffectedBomCount = bomNodes.filter(
    (b) => b.lifecycleState === 'single_source_risk' || b.lifecycleState === 'eol',
  ).length;

  const supplierMatchedCount = cleanSupplier
    ? bomNodes.filter((b) => (b.supplierName || '').toLowerCase().includes(cleanSupplier)).length
    : 0;

  const projectedDisruptedBomCount = Math.min(
    bomNodes.length,
    baselineAffectedBomCount + (cleanSupplier ? supplierMatchedCount : Math.ceil(bomNodes.length * 0.15)),
  );

  const baselineAmbiguousProducts = products.filter(
    (p) => !p.serialNumber?.trim() || (!p.batchNumber?.trim() && !p.lotNumber?.trim()),
  ).length;
  const projectedAmbiguousProductsAfterBackfill = Math.max(
    0,
    Math.round(baselineAmbiguousProducts * (1 - backfillRatio)),
  );

  const baselineRecallExposedCount = products.filter(
    (p) => p.highestMatchStatus === 'confirmed_match' || p.highestMatchStatus === 'potential_match',
  ).length;
  const extraPotential = Math.round(
    (products.length - baselineRecallExposedCount) * expansionRatio,
  );
  const projectedRecallExposedCount = Math.min(
    products.length,
    baselineRecallExposedCount + extraPotential,
  );

  const impactNotes: string[] = [];
  if (cleanSupplier) {
    impactNotes.push(
      `Hypothetical disruption to "${input.targetSupplierName}" affects ${supplierMatchedCount} registered BOM part(s).`,
    );
  } else {
    impactNotes.push(
      'No specific supplier entered; modeled a generic 15% tier-1 BOM disruption stress test.',
    );
  }
  impactNotes.push(
    `Backfilling ${Math.round(backfillRatio * 100)}% of missing serial/batch fields reduces identifier ambiguity from ${baselineAmbiguousProducts} to ${projectedAmbiguousProductsAfterBackfill} item(s).`,
  );
  impactNotes.push(
    `Hypothetical ${Math.round(expansionRatio * 100)}% recall batch expansion widens candidate review scope from ${baselineRecallExposedCount} to ${projectedRecallExposedCount} product(s).`,
  );

  return {
    isHypothetical: true,
    disclaimer:
      'Hypothetical what-if simulation derived from current Vault and BOM baselines. Not a real recall determination, forecast, or supplier failure notice.',
    baselineAffectedBomCount,
    projectedDisruptedBomCount,
    baselineAmbiguousProducts,
    projectedAmbiguousProductsAfterBackfill,
    baselineRecallExposedCount,
    projectedRecallExposedCount,
    impactNotes,
  };
}
