import type {
  CyberDependencyLink,
  CyberSoftwareComponent,
  RegulatoryObligationStatus,
  SbomFormat,
} from '../types/tracenest';

export interface ParsedSbomResult {
  format: Extract<SbomFormat, 'cyclonedx_json' | 'spdx_json'>;
  title: string;
  components: CyberSoftwareComponent[];
  dependencies: CyberDependencyLink[];
}

export type CyberSupportState = 'supported' | 'ending_soon' | 'end_of_support' | 'unrecorded';

export interface CyberSupportEvaluation {
  status: CyberSupportState;
  label: string;
  daysRemaining: number | null;
}

export interface RegulationDiffLine {
  type: 'unchanged' | 'added' | 'removed';
  text: string;
}

export interface ObligationEvaluation {
  effectiveStatus: RegulatoryObligationStatus | 'overdue';
  isOverdue: boolean;
  daysRemaining: number | null;
  label: string;
}

const MAX_SBOM_BYTES = 512 * 1024;
const MAX_COMPONENTS = 200;

function sanitizeShortText(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function makeComponentId(prefix: string, idx: number, name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return `${prefix}_${idx + 1}_${slug || 'pkg'}`;
}

/**
 * Deterministic CycloneDX (>=1.4) and SPDX (>=2.2) JSON SBOM parser.
 * Rejects malformed, non-JSON, oversized, or empty SBOM payloads.
 */
export function parseSbomJson(rawJson: string): ParsedSbomResult {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    throw new Error('SBOM JSON payload is empty.');
  }
  if (rawJson.length > MAX_SBOM_BYTES) {
    throw new Error('SBOM JSON payload exceeds the 512 KB deterministic limit.');
  }

  let parsed: Record<string, unknown>;
  try {
    const candidate = JSON.parse(rawJson);
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      throw new Error('SBOM root must be a JSON object.');
    }
    parsed = candidate as Record<string, unknown>;
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new Error('Invalid JSON syntax in SBOM document.');
    }
    throw err;
  }

  // CycloneDX detection
  if (parsed.bomFormat === 'CycloneDX') {
    const metadata = (parsed.metadata && typeof parsed.metadata === 'object'
      ? parsed.metadata
      : {}) as Record<string, unknown>;
    const metaComp = (metadata.component && typeof metadata.component === 'object'
      ? metadata.component
      : {}) as Record<string, unknown>;

    const specVersion = sanitizeShortText(parsed.specVersion, 20) || '1.x';
    const rootName = sanitizeShortText(metaComp.name, 120);
    const rootVer = sanitizeShortText(metaComp.version, 60);
    const title = rootName
      ? `${rootName}${rootVer ? ` ${rootVer}` : ''} (CycloneDX ${specVersion})`
      : `CycloneDX ${specVersion} SBOM`;

    const rawComponents = Array.isArray(parsed.components) ? parsed.components : [];
    const components: CyberSoftwareComponent[] = rawComponents
      .slice(0, MAX_COMPONENTS)
      .map((item, idx): CyberSoftwareComponent | null => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const name = sanitizeShortText(obj.name, 120);
        if (!name) return null;
        const version = sanitizeShortText(obj.version, 64) || 'unspecified';
        const purl = sanitizeShortText(obj.purl, 200);
        const supplierObj =
          obj.supplier && typeof obj.supplier === 'object'
            ? (obj.supplier as Record<string, unknown>)
            : null;
        const supplier = supplierObj
          ? sanitizeShortText(supplierObj.name, 120)
          : sanitizeShortText(obj.publisher, 120);

        let license: string | undefined;
        if (Array.isArray(obj.licenses) && obj.licenses.length > 0) {
          const first = obj.licenses[0] as Record<string, unknown>;
          const licObj =
            first && typeof first.license === 'object'
              ? (first.license as Record<string, unknown>)
              : first;
          license =
            sanitizeShortText(licObj?.id, 64) ||
            sanitizeShortText(licObj?.name, 64) ||
            sanitizeShortText(first?.expression, 64);
        }

        const bomRef = sanitizeShortText(obj['bom-ref'], 120);
        return {
          id: bomRef || makeComponentId('cdx', idx, name),
          name,
          version,
          ...(purl ? { purl } : {}),
          ...(license ? { license } : {}),
          ...(supplier ? { supplier } : {}),
          sourceType: 'cyclonedx_json' as const,
        };
      })
      .filter((c): c is CyberSoftwareComponent => c !== null);

    if (components.length === 0) {
      throw new Error('CycloneDX document contains no valid components.');
    }

    const rawDeps = Array.isArray(parsed.dependencies) ? parsed.dependencies : [];
    const dependencies: CyberDependencyLink[] = rawDeps
      .slice(0, MAX_COMPONENTS)
      .map((dep) => {
        const obj = (dep && typeof dep === 'object' ? dep : {}) as Record<string, unknown>;
        const ref = sanitizeShortText(obj.ref, 120);
        if (!ref) return null;
        const dependsOn = Array.isArray(obj.dependsOn)
          ? obj.dependsOn
              .map((d) => sanitizeShortText(d, 120))
              .filter((d): d is string => Boolean(d))
              .slice(0, 40)
          : [];
        return { ref, dependsOn };
      })
      .filter((d): d is CyberDependencyLink => d !== null);

    return {
      format: 'cyclonedx_json',
      title,
      components,
      dependencies,
    };
  }

  // SPDX detection
  if (typeof parsed.spdxVersion === 'string' || Array.isArray(parsed.packages)) {
    const spdxVersion = sanitizeShortText(parsed.spdxVersion, 32) || 'SPDX-2.x';
    const docName = sanitizeShortText(parsed.name, 120);
    const title = docName ? `${docName} (${spdxVersion})` : `${spdxVersion} SBOM`;

    const rawPackages = Array.isArray(parsed.packages) ? parsed.packages : [];
    const components: CyberSoftwareComponent[] = rawPackages
      .slice(0, MAX_COMPONENTS)
      .map((item, idx): CyberSoftwareComponent | null => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const name = sanitizeShortText(obj.name, 120);
        if (!name) return null;
        const version = sanitizeShortText(obj.versionInfo, 64) || 'unspecified';
        const licenseRaw =
          sanitizeShortText(obj.licenseConcluded, 64) ||
          sanitizeShortText(obj.licenseDeclared, 64);
        const license =
          licenseRaw && licenseRaw !== 'NOASSERTION' && licenseRaw !== 'NONE'
            ? licenseRaw
            : undefined;
        const supplierRaw = sanitizeShortText(obj.supplier, 120);
        const supplier =
          supplierRaw && supplierRaw !== 'NOASSERTION'
            ? supplierRaw.replace(/^Organization:\s*/i, '').trim()
            : undefined;

        let purl: string | undefined;
        if (Array.isArray(obj.externalRefs)) {
          for (const refItem of obj.externalRefs) {
            if (
              refItem &&
              typeof refItem === 'object' &&
              (refItem as Record<string, unknown>).referenceType === 'purl'
            ) {
              purl = sanitizeShortText((refItem as Record<string, unknown>).referenceLocator, 200);
              if (purl) break;
            }
          }
        }

        const spdxId = sanitizeShortText(obj.SPDXID, 120);
        return {
          id: spdxId || makeComponentId('spdx', idx, name),
          name,
          version,
          ...(purl ? { purl } : {}),
          ...(license ? { license } : {}),
          ...(supplier ? { supplier } : {}),
          sourceType: 'spdx_json' as const,
        };
      })
      .filter((c): c is CyberSoftwareComponent => c !== null);

    if (components.length === 0) {
      throw new Error('SPDX document contains no valid packages.');
    }

    const rels = Array.isArray(parsed.relationships) ? parsed.relationships : [];
    const depMap = new Map<string, string[]>();
    for (const r of rels.slice(0, 400)) {
      if (!r || typeof r !== 'object') continue;
      const rec = r as Record<string, unknown>;
      const relType = sanitizeShortText(rec.relationshipType, 40);
      const a = sanitizeShortText(rec.spdxElementId, 120);
      const b = sanitizeShortText(rec.relatedSpdxElement, 120);
      if (a && b && (relType === 'DEPENDS_ON' || relType === 'CONTAINS')) {
        const list = depMap.get(a) || [];
        if (!list.includes(b)) list.push(b);
        depMap.set(a, list);
      }
    }

    const dependencies: CyberDependencyLink[] = Array.from(depMap.entries()).map(
      ([ref, dependsOn]) => ({ ref, dependsOn }),
    );

    return {
      format: 'spdx_json',
      title,
      components,
      dependencies,
    };
  }

  throw new Error(
    'Unrecognized SBOM format. Expected CycloneDX JSON (bomFormat: "CycloneDX") or SPDX JSON (spdxVersion / packages).',
  );
}

/**
 * Deterministic firmware/software End-of-Support (EoS) date evaluator.
 */
export function evaluateCyberSupportStatus(
  supportEndDate: string | undefined,
  referenceDateIso = new Date().toISOString().slice(0, 10),
): CyberSupportEvaluation {
  if (!supportEndDate || !/^\d{4}-\d{2}-\d{2}/.test(supportEndDate)) {
    return {
      status: 'unrecorded',
      label: 'Support end date not recorded',
      daysRemaining: null,
    };
  }

  const endMs = Date.parse(`${supportEndDate.slice(0, 10)}T00:00:00.000Z`);
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(endMs) || Number.isNaN(refMs)) {
    return {
      status: 'unrecorded',
      label: 'Invalid support end date',
      daysRemaining: null,
    };
  }

  const daysRemaining = Math.ceil((endMs - refMs) / (1000 * 60 * 60 * 24));
  if (daysRemaining < 0) {
    return {
      status: 'end_of_support',
      label: `End of support reached ${Math.abs(daysRemaining)} day(s) ago`,
      daysRemaining,
    };
  }
  if (daysRemaining <= 90) {
    return {
      status: 'ending_soon',
      label:
        daysRemaining === 0
          ? 'Support ends today'
          : `Support ending in ${daysRemaining} day(s)`,
      daysRemaining,
    };
  }
  return {
    status: 'supported',
    label: `Security updates documented (${daysRemaining} day(s) remaining)`,
    daysRemaining,
  };
}

/**
 * Deterministic LCS line/clause diff between two regulatory document versions.
 */
export function diffRegulationVersions(
  olderText: string,
  newerText: string,
): RegulationDiffLine[] {
  const a = (olderText || '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l, idx, arr) => !(l === '' && idx === arr.length - 1));
  const b = (newerText || '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l, idx, arr) => !(l === '' && idx === arr.length - 1));

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: RegulationDiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'unchanged', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: a[i] });
      i += 1;
    } else {
      result.push({ type: 'added', text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    result.push({ type: 'removed', text: a[i] });
    i += 1;
  }
  while (j < n) {
    result.push({ type: 'added', text: b[j] });
    j += 1;
  }

  return result;
}

/**
 * Evaluates whether a compliance obligation is overdue relative to referenceDateIso.
 */
export function evaluateObligationStatus(
  dueDate: string,
  status: RegulatoryObligationStatus,
  referenceDateIso = new Date().toISOString().slice(0, 10),
): ObligationEvaluation {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}/.test(dueDate)) {
    return {
      effectiveStatus: status,
      isOverdue: false,
      daysRemaining: null,
      label: 'Due date not set',
    };
  }

  const dueMs = Date.parse(`${dueDate.slice(0, 10)}T00:00:00.000Z`);
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(refMs)) {
    return {
      effectiveStatus: status,
      isOverdue: false,
      daysRemaining: null,
      label: 'Invalid due date',
    };
  }

  const daysRemaining = Math.ceil((dueMs - refMs) / (1000 * 60 * 60 * 24));
  if (status === 'approved') {
    return {
      effectiveStatus: 'approved',
      isOverdue: false,
      daysRemaining,
      label: 'Approved',
    };
  }

  if (daysRemaining < 0) {
    return {
      effectiveStatus: 'overdue',
      isOverdue: true,
      daysRemaining,
      label: `Overdue by ${Math.abs(daysRemaining)} day(s)`,
    };
  }

  return {
    effectiveStatus: status,
    isOverdue: false,
    daysRemaining,
    label: daysRemaining === 0 ? 'Due today' : `Due in ${daysRemaining} day(s)`,
  };
}
