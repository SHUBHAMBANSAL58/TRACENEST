import type {
  BomNode,
  BomTreeNode,
  CyberPassport,
  DigitalThreadGraph,
  DigitalThreadGraphEdge,
  DigitalThreadGraphNode,
  DigitalThreadImpactResult,
  EngineeringChangeOrder,
  Product,
  ProductLifecycleEvent,
  ProductMatch,
  ProductRequirement,
  RecallNotice,
  RegulatoryDocument,
} from '../types/tracenest';

export interface BomTreeSummary {
  roots: BomTreeNode[];
  totalNodes: number;
  maxDepth: number;
  singleSourceCount: number;
  eolRiskCount: number;
  cyberLinkedCount: number;
}

/**
 * Deterministic multi-level BOM hierarchy builder with cycle protection.
 */
export function buildBomTree(nodes: BomNode[], productId?: string): BomTreeSummary {
  const scoped = productId ? nodes.filter((n) => n.productId === productId) : [...nodes];
  const byId = new Map<string, BomNode>();
  for (const node of scoped) {
    byId.set(node.id, node);
  }

  const childrenMap = new Map<string, BomNode[]>();
  const rootsRaw: BomNode[] = [];

  for (const node of scoped) {
    if (node.parentId && node.parentId !== node.id && byId.has(node.parentId)) {
      const list = childrenMap.get(node.parentId) || [];
      list.push(node);
      childrenMap.set(node.parentId, list);
    } else {
      rootsRaw.push(node);
    }
  }

  let maxDepth = 0;
  const visitedGlobal = new Set<string>();

  function materialize(node: BomNode, depth: number, ancestry: Set<string>): BomTreeNode {
    if (depth > maxDepth) maxDepth = depth;
    visitedGlobal.add(node.id);
    const nextAncestry = new Set(ancestry);
    nextAncestry.add(node.id);

    const rawChildren = (childrenMap.get(node.id) || [])
      .filter((child) => !nextAncestry.has(child.id))
      .sort((a, b) => a.partNumber.localeCompare(b.partNumber));

    return {
      ...node,
      depth,
      children: rawChildren.map((child) => materialize(child, depth + 1, nextAncestry)),
    };
  }

  const roots = rootsRaw
    .sort((a, b) => a.partNumber.localeCompare(b.partNumber))
    .map((root) => materialize(root, 0, new Set<string>()));

  // Include any isolated cyclic nodes if all nodes in a cycle lacked an external root
  for (const node of scoped) {
    if (!visitedGlobal.has(node.id)) {
      roots.push(materialize(node, 0, new Set<string>()));
    }
  }

  return {
    roots,
    totalNodes: scoped.length,
    maxDepth,
    singleSourceCount: scoped.filter((n) => n.lifecycleState === 'single_source_risk').length,
    eolRiskCount: scoped.filter((n) => n.lifecycleState === 'eol' || n.lifecycleState === 'nrnd').length,
    cyberLinkedCount: scoped.filter((n) => Boolean(n.cyberComponentId)).length,
  };
}

/**
 * Deterministic Digital Thread Impact Traversal:
 * Walks parent/child BOM hierarchies, linked Requirements, Cyber Passports/SBOM components,
 * Regulatory Documents, Vault Products, and active Safety Matches.
 */
export function computeDigitalThreadImpact(input: {
  targetBomIds: string[];
  targetRequirementIds: string[];
  bomNodes: BomNode[];
  requirements: ProductRequirement[];
  products: Product[];
  cyberPassports: CyberPassport[];
  regulatoryDocuments: RegulatoryDocument[];
  matches: ProductMatch[];
}): DigitalThreadImpactResult {
  const bomById = new Map(input.bomNodes.map((b) => [b.id, b]));
  const reqById = new Map(input.requirements.map((r) => [r.id, r]));

  const impactedBomSet = new Set<string>();
  const childrenByParent = new Map<string, string[]>();
  for (const node of input.bomNodes) {
    if (node.parentId && bomById.has(node.parentId)) {
      const list = childrenByParent.get(node.parentId) || [];
      list.push(node.id);
      childrenByParent.set(node.parentId, list);
    }
  }

  // Queue starts from target BOM nodes and BOM nodes referenced by target requirements
  const bomQueue: string[] = [];
  for (const bomId of input.targetBomIds) {
    if (bomById.has(bomId)) bomQueue.push(bomId);
  }
  for (const reqId of input.targetRequirementIds) {
    const req = reqById.get(reqId);
    if (req) {
      for (const bId of req.linkedBomIds) {
        if (bomById.has(bId)) bomQueue.push(bId);
      }
    }
  }

  // Traverse downstream children and upstream parent assemblies
  const visitedUp = new Set<string>();
  while (bomQueue.length > 0) {
    const currentId = bomQueue.shift()!;
    if (impactedBomSet.has(currentId)) continue;
    impactedBomSet.add(currentId);

    for (const childId of childrenByParent.get(currentId) || []) {
      if (!impactedBomSet.has(childId)) bomQueue.push(childId);
    }

    const node = bomById.get(currentId);
    if (node?.parentId && bomById.has(node.parentId) && !visitedUp.has(node.parentId)) {
      visitedUp.add(node.parentId);
      bomQueue.push(node.parentId);
    }
  }

  const impactedBomNodes = Array.from(impactedBomSet)
    .map((id) => bomById.get(id)!)
    .filter(Boolean);

  // Impacted requirements: explicitly targeted OR linked to any impacted BOM node
  const impactedReqSet = new Set<string>(
    input.targetRequirementIds.filter((id) => reqById.has(id)),
  );
  for (const req of input.requirements) {
    if (req.linkedBomIds.some((bId) => impactedBomSet.has(bId))) {
      impactedReqSet.add(req.id);
    }
  }
  const impactedRequirements = Array.from(impactedReqSet)
    .map((id) => reqById.get(id)!)
    .filter(Boolean);

  // Impacted products
  const impactedProductIds = new Set<string>();
  for (const b of impactedBomNodes) impactedProductIds.add(b.productId);
  for (const r of impactedRequirements) impactedProductIds.add(r.productId);
  const impactedProducts = input.products.filter((p) => impactedProductIds.has(p.id));

  // Impacted cyber passports (linked to impacted products or explicitly referenced cyberComponentIds)
  const referencedCyberComponents = new Set(
    impactedBomNodes.map((b) => b.cyberComponentId).filter((id): id is string => Boolean(id)),
  );
  const impactedCyberPassports = input.cyberPassports.filter(
    (cp) =>
      impactedProductIds.has(cp.productId) ||
      cp.components.some((c) => referencedCyberComponents.has(c.id)),
  );

  // Impacted regulations
  const impactedRegIds = new Set<string>();
  for (const r of impactedRequirements) {
    if (r.linkedRegDocId) impactedRegIds.add(r.linkedRegDocId);
  }
  const impactedRegulations = input.regulatoryDocuments.filter((d) => impactedRegIds.has(d.id));

  // Active safety matches on impacted products
  const activeSafetyMatches = input.matches.filter(
    (m) =>
      impactedProductIds.has(m.productId) &&
      (m.matchStatus === 'confirmed_match' || m.matchStatus === 'potential_match'),
  );

  const summary =
    impactedBomNodes.length === 0 && impactedRequirements.length === 0
      ? 'No linked BOM nodes or requirements selected for impact traversal.'
      : `Traversal identified ${impactedBomNodes.length} BOM node(s), ${impactedRequirements.length} requirement(s), ${impactedProducts.length} Vault product(s), ${impactedCyberPassports.length} Cyber Passport(s), and ${impactedRegulations.length} regulation(s).`;

  return {
    impactedBomNodes,
    impactedRequirements,
    impactedProducts,
    impactedCyberPassports,
    impactedRegulations,
    activeSafetyMatches,
    summary,
  };
}

/**
 * Deterministic layered SVG Digital Thread Graph builder:
 * Regulations -> Requirements -> BOM Nodes -> Cyber SBOM -> Vault Products -> Recall Matches
 */
export function buildDigitalThreadGraph(input: {
  productId?: string;
  products: Product[];
  requirements: ProductRequirement[];
  bomNodes: BomNode[];
  cyberPassports: CyberPassport[];
  regulatoryDocuments: RegulatoryDocument[];
  matches: ProductMatch[];
  notices: RecallNotice[];
}): DigitalThreadGraph {
  const scopedProducts = input.productId
    ? input.products.filter((p) => p.id === input.productId)
    : input.products;
  const scopedProductIds = new Set(scopedProducts.map((p) => p.id));

  const scopedReqs = input.requirements
    .filter((r) => scopedProductIds.has(r.productId))
    .slice(0, 8);
  const scopedBom = input.bomNodes
    .filter((b) => scopedProductIds.has(b.productId))
    .slice(0, 10);
  const scopedCyber = input.cyberPassports
    .filter((c) => scopedProductIds.has(c.productId))
    .slice(0, 6);

  const regIds = new Set(
    scopedReqs.map((r) => r.linkedRegDocId).filter((id): id is string => Boolean(id)),
  );
  const scopedRegs = input.regulatoryDocuments.filter((d) => regIds.has(d.id)).slice(0, 6);

  const scopedMatches = input.matches.filter(
    (m) => scopedProductIds.has(m.productId) && m.matchStatus !== 'no_match',
  );
  const noticeIds = new Set(scopedMatches.map((m) => m.noticeId));
  const scopedNotices = input.notices.filter((n) => noticeIds.has(n.id)).slice(0, 6);

  const columns: Array<{
    layer: DigitalThreadGraphNode['layer'];
    x: number;
    items: Array<{
      id: string;
      label: string;
      subtitle: string;
      statusTone: DigitalThreadGraphNode['statusTone'];
    }>;
  }> = [
    {
      layer: 'regulation',
      x: 40,
      items: scopedRegs.map((d) => ({
        id: `reg_${d.id}`,
        label: d.regCode,
        subtitle: d.jurisdiction,
        statusTone: d.status === 'approved' ? 'nominal' : 'warning',
      })),
    },
    {
      layer: 'requirement',
      x: 245,
      items: scopedReqs.map((r) => ({
        id: `req_${r.id}`,
        label: r.reqCode,
        subtitle: r.title.slice(0, 26),
        statusTone: r.status === 'approved' ? 'nominal' : r.priority === 'critical' ? 'warning' : 'neutral',
      })),
    },
    {
      layer: 'bom',
      x: 455,
      items: scopedBom.map((b) => ({
        id: `bom_${b.id}`,
        label: `${b.partNumber} (${b.revision})`,
        subtitle: b.name.slice(0, 26),
        statusTone:
          b.lifecycleState === 'eol'
            ? 'danger'
            : b.lifecycleState === 'single_source_risk' || b.lifecycleState === 'nrnd'
              ? 'warning'
              : 'nominal',
      })),
    },
    {
      layer: 'cyber',
      x: 665,
      items: scopedCyber.map((c) => ({
        id: `cyber_${c.id}`,
        label: `FW ${c.firmwareVersion}`,
        subtitle: `${c.components.length} SBOM pkg(s)`,
        statusTone: c.reviewStatus === 'verified' ? 'nominal' : 'warning',
      })),
    },
    {
      layer: 'product',
      x: 875,
      items: scopedProducts.slice(0, 6).map((p) => ({
        id: `prod_${p.id}`,
        label: p.brand,
        subtitle: p.name.slice(0, 24),
        statusTone:
          p.highestMatchStatus === 'confirmed_match'
            ? 'danger'
            : p.highestMatchStatus === 'potential_match'
              ? 'warning'
              : 'nominal',
      })),
    },
    {
      layer: 'recall',
      x: 1085,
      items: scopedNotices.map((n) => ({
        id: `rec_${n.id}`,
        label: n.noticeCode,
        subtitle: n.issuingAuthority.slice(0, 24),
        statusTone: 'danger',
      })),
    },
  ];

  const nonEmptyCols = columns.filter((c) => c.items.length > 0);
  const maxRows = Math.max(1, ...nonEmptyCols.map((c) => c.items.length));
  const rowGap = 76;
  const height = Math.max(360, maxRows * rowGap + 90);
  const width = 1280;

  const nodes: DigitalThreadGraphNode[] = [];
  for (const col of columns) {
    const colHeight = col.items.length * rowGap;
    const startY = Math.max(56, (height - colHeight) / 2 + 12);
    col.items.forEach((item, idx) => {
      nodes.push({
        id: item.id,
        label: item.label,
        subtitle: item.subtitle,
        layer: col.layer,
        statusTone: item.statusTone,
        x: col.x,
        y: startY + idx * rowGap,
      });
    });
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges: DigitalThreadGraphEdge[] = [];
  const addEdge = (from: string, to: string, relation: string) => {
    if (nodeIds.has(from) && nodeIds.has(to)) {
      edges.push({ id: `${from}->${to}`, from, to, relation });
    }
  };

  for (const r of scopedReqs) {
    if (r.linkedRegDocId) {
      addEdge(`reg_${r.linkedRegDocId}`, `req_${r.id}`, 'mandates');
    }
    for (const bId of r.linkedBomIds) {
      addEdge(`req_${r.id}`, `bom_${bId}`, 'verifies');
    }
    if (r.linkedBomIds.length === 0) {
      addEdge(`req_${r.id}`, `prod_${r.productId}`, 'governs');
    }
  }

  for (const b of scopedBom) {
    if (b.parentId && nodeIds.has(`bom_${b.parentId}`)) {
      addEdge(`bom_${b.parentId}`, `bom_${b.id}`, 'contains');
    }
    const cyberForProd = scopedCyber.find((c) => c.productId === b.productId);
    if (b.cyberComponentId && cyberForProd) {
      addEdge(`bom_${b.id}`, `cyber_${cyberForProd.id}`, 'sbom');
    } else if (!b.parentId) {
      addEdge(`bom_${b.id}`, `prod_${b.productId}`, 'builds');
    }
  }

  for (const c of scopedCyber) {
    addEdge(`cyber_${c.id}`, `prod_${c.productId}`, 'secures');
  }

  for (const m of scopedMatches) {
    addEdge(`prod_${m.productId}`, `rec_${m.noticeId}`, m.matchStatus === 'confirmed_match' ? 'confirmed' : 'potential');
  }

  return { nodes, edges, width, height };
}

function escapeHtml(value: unknown): string {
  const str = value === undefined || value === null ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a 100% self-contained, offline single-file HTML5 Product & Engineering Dossier
 * with strict HTML escaping and zero external dependencies or network calls.
 */
export function generateSelfContainedHtmlDossier(input: {
  product: Product;
  cyberPassport?: CyberPassport;
  requirements: ProductRequirement[];
  bomNodes: BomNode[];
  ecos: EngineeringChangeOrder[];
  events: ProductLifecycleEvent[];
  matches: ProductMatch[];
  notices: RecallNotice[];
  exportedAt?: string;
}): string {
  const { product, cyberPassport } = input;
  const exportedAt = input.exportedAt || new Date().toISOString();
  const scopedReqs = input.requirements.filter((r) => r.productId === product.id);
  const scopedBom = input.bomNodes.filter((b) => b.productId === product.id);
  const scopedEcos = input.ecos.filter((e) => e.productId === product.id);
  const scopedEvents = input.events.filter((e) => e.productId === product.id);
  const scopedMatches = input.matches.filter((m) => m.productId === product.id);

  const matchRows =
    scopedMatches.length === 0
      ? '<p class="muted">No matching safety notices found in monitored verified records. Absence of a match does not guarantee a product is free from risk.</p>'
      : scopedMatches
          .map((m) => {
            const notice = input.notices.find((n) => n.id === m.noticeId);
            return `<div class="card">
              <div class="row-between">
                <strong>${escapeHtml(notice?.title || m.noticeId)}</strong>
                <span class="tag">${escapeHtml(m.matchStatus.replace('_', ' '))}</span>
              </div>
              <p class="meta">Rule: ${escapeHtml(m.matchingRule)} · Algorithm v${escapeHtml(m.algorithmVersion)} · Evaluated ${escapeHtml(m.evaluatedAt.slice(0, 10))}</p>
              <p>${escapeHtml(m.evidence)}</p>
              ${notice ? `<p class="meta">Authority: ${escapeHtml(notice.issuingAuthority)} · Action: ${escapeHtml(notice.recommendedAction)}</p>` : ''}
            </div>`;
          })
          .join('\n');

  const reqRows =
    scopedReqs.length === 0
      ? '<tr><td colspan="5" class="muted">No linked engineering requirements recorded.</td></tr>'
      : scopedReqs
          .map(
            (r) => `<tr>
              <td class="mono">${escapeHtml(r.reqCode)}</td>
              <td>${escapeHtml(r.title)}</td>
              <td>${escapeHtml(r.reqType)}</td>
              <td>${escapeHtml(r.priority)}</td>
              <td>${escapeHtml(r.status)}</td>
            </tr>`,
          )
          .join('\n');

  const bomRows =
    scopedBom.length === 0
      ? '<tr><td colspan="6" class="muted">No Bill of Materials records attached.</td></tr>'
      : scopedBom
          .map(
            (b) => `<tr>
              <td class="mono">${escapeHtml(b.partNumber)}</td>
              <td>${escapeHtml(b.name)}</td>
              <td>${escapeHtml(b.nodeType)}</td>
              <td class="mono">${escapeHtml(b.revision)}</td>
              <td class="mono">${escapeHtml(b.quantity)} ${escapeHtml(b.unit)}</td>
              <td>${escapeHtml(b.lifecycleState)}</td>
            </tr>`,
          )
          .join('\n');

  const sbomRows =
    !cyberPassport || cyberPassport.components.length === 0
      ? '<tr><td colspan="4" class="muted">No SBOM software components attached.</td></tr>'
      : cyberPassport.components
          .map(
            (c) => `<tr>
              <td>${escapeHtml(c.name)}</td>
              <td class="mono">${escapeHtml(c.version)}</td>
              <td>${escapeHtml(c.license || 'Not specified')}</td>
              <td>${escapeHtml(c.supplier || 'Not specified')}</td>
            </tr>`,
          )
          .join('\n');

  const ecoRows =
    scopedEcos.length === 0
      ? '<p class="muted">No Engineering Change Orders recorded.</p>'
      : scopedEcos
          .map(
            (e) => `<div class="card">
              <div class="row-between">
                <strong>${escapeHtml(e.ecoNumber)} · ${escapeHtml(e.title)}</strong>
                <span class="tag">${escapeHtml(e.status)} (${escapeHtml(e.severity)})</span>
              </div>
              <p>${escapeHtml(e.reason)}</p>
              <p class="meta">${escapeHtml(e.impactSummary)}</p>
            </div>`,
          )
          .join('\n');

  const eventRows =
    scopedEvents.length === 0
      ? '<p class="muted">No lifecycle history events logged.</p>'
      : scopedEvents
          .map(
            (ev) => `<div class="card">
              <div class="row-between">
                <strong>${escapeHtml(ev.stage.replace('_', ' '))} · ${escapeHtml(ev.title)}</strong>
                <span class="mono meta">${escapeHtml(ev.eventDate)}</span>
              </div>
              <p>${escapeHtml(ev.description)}</p>
            </div>`,
          )
          .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TRACENEST Portable Dossier — ${escapeHtml(product.name)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px 20px;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f8fafc;
      color: #0f172a;
      line-height: 1.5;
    }
    .container { max-width: 960px; margin: 0 auto; }
    header {
      background: #0f172a;
      color: #f8fafc;
      padding: 24px 28px;
      border-radius: 12px;
      margin-bottom: 24px;
    }
    header h1 { margin: 4px 0 6px; font-size: 24px; }
    .kicker { font-size: 12px; color: #94a3b8; letter-spacing: 0.04em; text-transform: uppercase; }
    section {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 20px 24px;
      margin-bottom: 18px;
    }
    h2 { margin: 0 0 12px; font-size: 16px; border-bottom: 1px solid #f1f5f9; padding-bottom: 8px; }
    dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px 20px; margin: 0; }
    dt { font-size: 12px; color: #64748b; }
    dd { margin: 2px 0 0; font-size: 14px; font-weight: 500; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    th { font-size: 12px; color: #475569; background: #f8fafc; }
    .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; background: #f8fafc; }
    .row-between { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .tag { font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 6px; border: 1px solid #cbd5e1; background: #ffffff; }
    .meta { font-size: 12px; color: #475569; margin: 4px 0; }
    .muted { font-size: 13px; color: #64748b; }
    footer { font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="kicker">TRACENEST Self-Contained Offline Digital Product Dossier</div>
      <h1>${escapeHtml(product.name)}</h1>
      <div class="meta" style="color:#cbd5e1;">
        ${escapeHtml(product.brand)} · ${escapeHtml(product.category)} · Exported ${escapeHtml(exportedAt.slice(0, 19).replace('T', ' '))} UTC
      </div>
    </header>

    <section>
      <h2>01. Product Identification &amp; Warranty Summary</h2>
      <dl>
        <div><dt>Brand</dt><dd>${escapeHtml(product.brand)}</dd></div>
        <div><dt>Manufacturer</dt><dd>${escapeHtml(product.manufacturer || 'Not recorded')}</dd></div>
        <div><dt>Model Number</dt><dd class="mono">${escapeHtml(product.modelNumber || 'Not recorded')}</dd></div>
        <div><dt>Batch / Lot Number</dt><dd class="mono">${escapeHtml(product.batchNumber || product.lotNumber || 'Not recorded')}</dd></div>
        <div><dt>Barcode / GTIN</dt><dd class="mono">${escapeHtml(product.barcode || 'Not recorded')}</dd></div>
        <div><dt>Warranty Expiry</dt><dd class="mono">${escapeHtml(product.warrantyExpiryDate || 'Not recorded')}</dd></div>
        <div><dt>Safety Match Status</dt><dd>${escapeHtml(product.highestMatchStatus.replace('_', ' '))}</dd></div>
        <div><dt>Room / Collection</dt><dd>${escapeHtml([product.collectionName, product.roomLocation].filter(Boolean).join(' · ') || 'Not assigned')}</dd></div>
      </dl>
    </section>

    <section>
      <h2>02. Safety &amp; Recall Match Evidence</h2>
      ${matchRows}
    </section>

    <section>
      <h2>03. Engineering Requirements (${scopedReqs.length})</h2>
      <table>
        <thead><tr><th>Code</th><th>Title</th><th>Type</th><th>Priority</th><th>Status</th></tr></thead>
        <tbody>${reqRows}</tbody>
      </table>
    </section>

    <section>
      <h2>04. Bill of Materials (${scopedBom.length} node(s))</h2>
      <table>
        <thead><tr><th>Part #</th><th>Name</th><th>Type</th><th>Rev</th><th>Qty</th><th>Lifecycle</th></tr></thead>
        <tbody>${bomRows}</tbody>
      </table>
    </section>

    <section>
      <h2>05. Cyber &amp; Firmware Passport</h2>
      ${
        cyberPassport
          ? `<p class="meta">Firmware: <span class="mono">${escapeHtml(cyberPassport.firmwareVersion)}</span> · OS/Runtime: ${escapeHtml(cyberPassport.osOrRuntime || 'Not recorded')} · End-of-Support: <span class="mono">${escapeHtml(cyberPassport.supportEndDate || 'Not recorded')}</span> · Review: ${escapeHtml(cyberPassport.reviewStatus)}</p>
             <p class="meta">Disclaimer: Manufacturer/user-declared SBOM manifest. TRACENEST has not independently penetration-tested this product.</p>`
          : '<p class="muted">No Cyber Passport attached to this product.</p>'
      }
      <table>
        <thead><tr><th>Software Component</th><th>Version</th><th>License</th><th>Supplier</th></tr></thead>
        <tbody>${sbomRows}</tbody>
      </table>
    </section>

    <section>
      <h2>06. Engineering Change Orders (${scopedEcos.length})</h2>
      ${ecoRows}
    </section>

    <section>
      <h2>07. Product Lifecycle Timeline (${scopedEvents.length})</h2>
      ${eventRows}
    </section>

    <footer>
      Offline static snapshot generated by TRACENEST. Contains no tracking scripts or external dependencies. Verify official recalls against primary government authorities.
    </footer>
  </div>
</body>
</html>`;
}
