import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  Cpu,
  Database,
  Flame,
  Orbit,
  Play,
  ShieldCheck,
  Workflow as WorkflowIcon,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/AppShell';
import { SpatialDigitalTwinCanvas } from '../components/SpatialDigitalTwinCanvas';
import { useAuth } from '../context/AuthContext';
import {
  activateHorizonWorkflow,
  createHorizonWorkflow,
  fetchBomNodes,
  fetchHorizonWorkflows,
  fetchNotifications,
  fetchProducts,
  fetchRegulatoryDocuments,
  runForensicsScan,
  runHorizonWorkflowReplay,
} from '../lib/dataService';
import {
  HORIZON_V30_CAPABILITY_MATRIX,
  ROBOTICS_GATEWAY_MATRIX,
  buildEntityResolutionReport,
  runProductForensicsAudit,
  simulateBatteryThermalAndDegradation,
  simulateEnclosureThermal,
  simulateLifecycleEnergyCircularity,
  validateGtinBarcode,
} from '../lib/horizon';
import type {
  AutonomousWorkflow,
  CapabilityStatusTier,
  ForensicAuditReport,
  WorkflowStep,
} from '../types/tracenest';

type HorizonTab = 'spatial' | 'physics' | 'forensics' | 'workflows' | 'data' | 'interop';

function tierBoxStyle(tier: CapabilityStatusTier): string {
  switch (tier) {
    case 'FULLY_IMPLEMENTED':
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'LOCALLY_IMPLEMENTED':
      return 'bg-blue-500/10 text-blue-700 dark:text-cyan-300 border-blue-500/30';
    case 'SIMULATED':
      return 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30';
    case 'INTEGRATION_READY':
      return 'bg-slate-500/10 text-[var(--tn-text-primary)] border-slate-500/30';
    case 'FUTURE_ROADMAP':
      return 'bg-slate-500/10 text-[var(--tn-text-muted)] border-slate-500/20';
    case 'BLOCKED':
      return 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30';
  }
}

interface WorkflowTemplateDef {
  id: string;
  title: string;
  triggerType: AutonomousWorkflow['triggerType'];
  description: string;
  steps: WorkflowStep[];
}

function build7StageSteps(
  triggerType: AutonomousWorkflow['triggerType'],
  aiLabel: string,
  apiLabel: string,
  notifyLabel: string,
  completionLabel: string,
): WorkflowStep[] {
  return [
    {
      id: 'stage_1',
      order: 1,
      nodeType: 'trigger',
      label: `Trigger: ${triggerType.replace(/_/g, ' ')}`,
      configSummary: 'Monitors incoming Vault, BOM, and notice telemetry events.',
      consequential: false,
      requiresApproval: false,
    },
    {
      id: 'stage_2',
      order: 2,
      nodeType: 'rule_check',
      label: 'Deterministic Rule Gate',
      configSummary: 'Verifies GTIN/model identifiers & official source provenance.',
      consequential: false,
      requiresApproval: false,
    },
    {
      id: 'stage_3',
      order: 3,
      nodeType: 'ai_task',
      label: aiLabel,
      configSummary: 'Runs bounded Council specialist with citation verification.',
      consequential: false,
      requiresApproval: false,
    },
    {
      id: 'stage_4',
      order: 4,
      nodeType: 'human_approval',
      label: 'Mandatory Operator Sign-Off',
      configSummary: 'Pauses pipeline until operator reviews & authorizes action.',
      consequential: false,
      requiresApproval: true,
    },
    {
      id: 'stage_5',
      order: 5,
      nodeType: 'api_call',
      label: apiLabel,
      configSummary: 'Updates dossier containment record or compliance webhook.',
      consequential: true,
      requiresApproval: true,
    },
    {
      id: 'stage_6',
      order: 6,
      nodeType: 'notification',
      label: notifyLabel,
      configSummary: 'Dispatches grounded email/SMS/Slack stakeholder alert.',
      consequential: true,
      requiresApproval: true,
    },
    {
      id: 'stage_7',
      order: 7,
      nodeType: 'completion',
      label: completionLabel,
      configSummary: 'Commits immutable audit trail entry & closes run.',
      consequential: false,
      requiresApproval: false,
    },
  ];
}

const WORKFLOW_7_STAGE_TEMPLATES: WorkflowTemplateDef[] = [
  {
    id: 'tpl_recall_containment',
    title: 'Recall Containment',
    triggerType: 'recall_match',
    description: '7-stage containment & quarantine flow when a published recall matches an owned Vault asset.',
    steps: build7StageSteps(
      'recall_match',
      'AI Recall Blast-Radius Triage',
      'Flag Asset & Prepare Claim Dossier',
      'Dispatch Urgent Recall Alert',
      'Log Containment Audit Closure',
    ),
  },
  {
    id: 'tpl_bom_risk',
    title: 'Single-Source BOM Risk',
    triggerType: 'eol_component',
    description: '7-stage alternate supplier & ECO impact orchestration for EOL or single-source BOM parts.',
    steps: build7StageSteps(
      'eol_component',
      'AI Alternate Supplier Evaluation',
      'Draft Engineering Change Notice',
      'Notify Supply Chain Lead',
      'Archive BOM Resilience Snapshot',
    ),
  },
  {
    id: 'tpl_warranty_advisory',
    title: 'Warranty Expiration Advisory',
    triggerType: 'manual_schedule',
    description: '7-stage preventive claim readiness workflow for assets entering the 30-day expiry window.',
    steps: build7StageSteps(
      'manual_schedule',
      'AI Warranty Claim Readiness Audit',
      'Generate Claim Evidence Dossier',
      'Send Owner Expiry Advisory',
      'Record Service Window Status',
    ),
  },
  {
    id: 'tpl_eco_gate',
    title: 'Safety-Critical ECO Gate',
    triggerType: 'eco_safety_critical',
    description: '7-stage digital thread impact verification before releasing safety-critical hardware changes.',
    steps: build7StageSteps(
      'eco_safety_critical',
      'AI Requirement & Firmware Drift Check',
      'Lock Configuration Release Baseline',
      'Broadcast QA & Engineering Sign-Off',
      'Seal Digital Thread Baseline',
    ),
  },
];

export function HorizonObservatoryPage() {
  const { user, apiFetch } = useAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<HorizonTab>('spatial');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Physics simulation parameters (SIMULATED)
  const [batCurrent, setBatCurrent] = useState(12);
  const [batResistance, setBatResistance] = useState(0.08);
  const [batAmbient, setBatAmbient] = useState(25);
  const [batCycles, setBatCycles] = useState(250);
  const [encPower, setEncPower] = useState(18);
  const [encArea, setEncArea] = useState(0.045);
  const [lcaYears, setLcaYears] = useState(4);
  const [lcaRepairExt, setLcaRepairExt] = useState(3);

  // Forensics state
  const [gtinInput, setGtinInput] = useState('4006381333931');
  const [forensicReport, setForensicReport] = useState<ForensicAuditReport | null>(null);

  // Workflows state
  const [wfName, setWfName] = useState(WORKFLOW_7_STAGE_TEMPLATES[0].title);
  const [wfDesc, setWfDesc] = useState(WORKFLOW_7_STAGE_TEMPLATES[0].description);
  const [wfTrigger, setWfTrigger] = useState<AutonomousWorkflow['triggerType']>(
    WORKFLOW_7_STAGE_TEMPLATES[0].triggerType,
  );
  const [wfDraftSteps, setWfDraftSteps] = useState<WorkflowStep[]>(
    WORKFLOW_7_STAGE_TEMPLATES[0].steps,
  );
  const [wfConfirmMap, setWfConfirmMap] = useState<Record<string, boolean>>({});

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const bomQuery = useQuery({
    queryKey: ['engineering-bom', user?.uid],
    queryFn: () => fetchBomNodes(user!, apiFetch),
    enabled: Boolean(user),
  });

  const regDocsQuery = useQuery({
    queryKey: ['regulatory-docs', user?.uid, user?.role],
    queryFn: () => fetchRegulatoryDocuments(user, apiFetch),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const workflowsQuery = useQuery({
    queryKey: ['horizon-workflows', user?.uid],
    queryFn: () => fetchHorizonWorkflows(apiFetch),
    enabled: Boolean(user),
  });

  const products = productsQuery.data || [];
  const bomNodes = bomQuery.data || [];
  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;
  const activeProduct = products.find((p) => p.id === selectedProductId) || products[0];

  const batteryResult = useMemo(
    () =>
      simulateBatteryThermalAndDegradation({
        nominalVoltageV: 21.6,
        capacityAh: 5.0,
        internalResistanceOhm: batResistance,
        dischargeCurrentA: batCurrent,
        ambientTempC: batAmbient,
        thermalMassJPerK: 380,
        heatTransferWPerK: 1.5,
        durationMinutes: 30,
        cyclesCount: batCycles,
      }),
    [batCurrent, batResistance, batAmbient, batCycles],
  );

  const enclosureResult = useMemo(
    () =>
      simulateEnclosureThermal({
        powerDissipatedW: encPower,
        ambientTempC: batAmbient,
        surfaceAreaM2: encArea,
        convectionCoeffWPerM2K: 9,
        maxAllowedSurfaceTempC: 48,
      }),
    [encPower, batAmbient, encArea],
  );

  const lcaResult = useMemo(
    () =>
      simulateLifecycleEnergyCircularity({
        embodiedEnergyMj: 420,
        activePowerW: 45,
        dailyActiveHours: 3,
        standbyPowerW: 1.2,
        expectedYears: lcaYears,
        repairExtendsYears: lcaRepairExt,
        repairEnergyMj: 42,
      }),
    [lcaYears, lcaRepairExt],
  );

  const gtinCheck = useMemo(() => validateGtinBarcode(gtinInput), [gtinInput]);

  const entityReport = useMemo(
    () => buildEntityResolutionReport(products, bomNodes, (regDocsQuery.data || []).length),
    [products, bomNodes, regDocsQuery.data],
  );

  const forensicsScanMutation = useMutation({
    mutationFn: async () => {
      if (user?.authMode === 'firebase') {
        return runProductForensicsAudit({
          products,
          cyberPassports: [],
          bomNodes,
          notices: [],
          lifecycleEvents: [],
        });
      }
      return runForensicsScan(apiFetch);
    },
    onSuccess: (report) => {
      setForensicReport(report);
      setErrorMsg(null);
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Forensics scan failed.'),
  });

  const createWfMutation = useMutation({
    mutationFn: () => {
      const steps: WorkflowStep[] =
        wfDraftSteps.length === 7
          ? wfDraftSteps.map((s, idx) =>
              idx === 0
                ? { ...s, label: `Trigger: ${wfTrigger.replace(/_/g, ' ')}` }
                : s,
            )
          : build7StageSteps(
              wfTrigger,
              'AI Specialist Analysis',
              'Update Dossier Telemetry',
              'Dispatch Stakeholder Advisory',
              'Seal Audit Completion',
            );
      return createHorizonWorkflow(
        {
          name: wfName.trim(),
          version: '1.0.0',
          description: wfDesc.trim() || 'Operator-defined 7-stage containment and audit flow.',
          triggerType: wfTrigger,
          steps,
        },
        apiFetch,
      );
    },
    onSuccess: (created) => {
      setWfName('');
      setWfDesc('');
      setErrorMsg(null);
      setFeedback(`7-Stage Workflow "${created.name}" created in pending_approval state.`);
      void queryClient.invalidateQueries({ queryKey: ['horizon-workflows', user?.uid] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to create workflow.'),
  });

  const activateWfMutation = useMutation({
    mutationFn: ({ id, confirmed }: { id: string; confirmed: boolean }) =>
      activateHorizonWorkflow(id, confirmed, apiFetch),
    onSuccess: (wf) => {
      setErrorMsg(null);
      setFeedback(`Workflow "${wf.name}" activated with explicit operator approval.`);
      void queryClient.invalidateQueries({ queryKey: ['horizon-workflows', user?.uid] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Activation blocked by safety gate.'),
  });

  const replayWfMutation = useMutation({
    mutationFn: (id: string) => runHorizonWorkflowReplay(id, apiFetch),
    onSuccess: (trace) => {
      setErrorMsg(null);
      setFeedback(`Replay finished with status "${trace.status}" (${trace.steps.length} step(s)).`);
      void queryClient.invalidateQueries({ queryKey: ['horizon-workflows', user?.uid] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Replay failed.'),
  });

  const tabs: Array<{ id: HorizonTab; label: string; icon: typeof Box }> = [
    { id: 'spatial', label: '3D Spatial Twin', icon: Box },
    { id: 'physics', label: 'Physics & Thermal', icon: Flame },
    { id: 'forensics', label: 'Product Forensics', icon: ShieldCheck },
    { id: 'workflows', label: 'Autonomous Workflows', icon: WorkflowIcon },
    { id: 'data', label: 'Entity & Ontology', icon: Database },
    { id: 'interop', label: 'Robotics & V30 Matrix', icon: Cpu },
  ];

  return (
    <AppShell
      title="Horizon Ω V30 Observatory"
      breadcrumb="TRACENEST / Horizon Observatory"
      unreadCount={unreadCount}
    >
      <div className="space-y-6">
        {/* Control Bar */}
        <section className="tn-panel rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Horizon Observatory Tabs">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="horizon-product-select" className="text-xs font-medium text-[var(--tn-text-secondary)] whitespace-nowrap">
              Active Twin:
            </label>
            <select
              id="horizon-product-select"
              value={activeProduct?.id || ''}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="tn-input px-3 py-1.5 text-xs rounded-lg max-w-[240px]"
            >
              {products.length === 0 ? (
                <option value="">No registered products</option>
              ) : (
                products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.brand} · {p.name}
                  </option>
                ))
              )}
            </select>
            <Link
              to="/worlds"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 whitespace-nowrap shrink-0"
            >
              <Orbit className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Genie 4 World
            </Link>
          </div>
        </section>

        {feedback && (
          <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="underline font-medium shrink-0">
              Dismiss
            </button>
          </div>
        )}
        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {/* TAB 1: 3D SPATIAL DIGITAL TWIN */}
        {activeTab === 'spatial' && (
          <SpatialDigitalTwinCanvas product={activeProduct} bomNodes={bomNodes} />
        )}

        {/* TAB 2: PHYSICS & THERMAL THEATRE */}
        {activeTab === 'physics' && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-mono font-semibold uppercase">
                  Status: SIMULATED · Engineering Trade-Off Models Only
                </p>
                <p className="mt-0.5 leading-relaxed">
                  {batteryResult.nonCertificationNotice}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Sliders + Readouts */}
              <div className="lg:col-span-5 tn-panel rounded-xl p-5 space-y-4">
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Battery Electro-Thermal &amp; Enclosure Parameters
                </h2>
                <div className="space-y-3 text-xs text-[var(--tn-text-secondary)]">
                  <div>
                    <div className="flex justify-between font-mono mb-1">
                      <label htmlFor="sim-current">Discharge Current</label>
                      <span className="tabular-nums font-semibold text-[var(--tn-text-primary)]">{batCurrent} A</span>
                    </div>
                    <input
                      id="sim-current"
                      type="range"
                      min={2}
                      max={25}
                      step={1}
                      value={batCurrent}
                      onChange={(e) => setBatCurrent(Number(e.target.value))}
                      className="w-full accent-blue-600 dark:accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between font-mono mb-1">
                      <label htmlFor="sim-res">Internal Resistance (R_int)</label>
                      <span className="tabular-nums font-semibold text-[var(--tn-text-primary)]">{batResistance.toFixed(3)} Ω</span>
                    </div>
                    <input
                      id="sim-res"
                      type="range"
                      min={0.02}
                      max={0.2}
                      step={0.01}
                      value={batResistance}
                      onChange={(e) => setBatResistance(Number(e.target.value))}
                      className="w-full accent-blue-600 dark:accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between font-mono mb-1">
                      <label htmlFor="sim-amb">Ambient Temperature</label>
                      <span className="tabular-nums font-semibold text-[var(--tn-text-primary)]">{batAmbient} °C</span>
                    </div>
                    <input
                      id="sim-amb"
                      type="range"
                      min={10}
                      max={45}
                      step={1}
                      value={batAmbient}
                      onChange={(e) => setBatAmbient(Number(e.target.value))}
                      className="w-full accent-blue-600 dark:accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between font-mono mb-1">
                      <label htmlFor="sim-cyc">Accumulated Cycles</label>
                      <span className="tabular-nums font-semibold text-[var(--tn-text-primary)]">{batCycles} cycles</span>
                    </div>
                    <input
                      id="sim-cyc"
                      type="range"
                      min={0}
                      max={1500}
                      step={50}
                      value={batCycles}
                      onChange={(e) => setBatCycles(Number(e.target.value))}
                      className="w-full accent-blue-600 dark:accent-cyan-400"
                    />
                  </div>
                  <div className="pt-2 border-t border-[var(--tn-border)]">
                    <div className="flex justify-between font-mono mb-1">
                      <label htmlFor="sim-enc-pwr">Enclosure Power Dissipation</label>
                      <span className="tabular-nums font-semibold text-[var(--tn-text-primary)]">{encPower} W</span>
                    </div>
                    <input
                      id="sim-enc-pwr"
                      type="range"
                      min={4}
                      max={40}
                      step={1}
                      value={encPower}
                      onChange={(e) => setEncPower(Number(e.target.value))}
                      className="w-full accent-blue-600 dark:accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between font-mono mb-1">
                      <label htmlFor="sim-enc-area">Enclosure Surface Area</label>
                      <span className="tabular-nums font-semibold text-[var(--tn-text-primary)]">{encArea.toFixed(3)} m²</span>
                    </div>
                    <input
                      id="sim-enc-area"
                      type="range"
                      min={0.02}
                      max={0.12}
                      step={0.005}
                      value={encArea}
                      onChange={(e) => setEncArea(Number(e.target.value))}
                      className="w-full accent-blue-600 dark:accent-cyan-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--tn-border)] text-xs">
                  <div className="tn-panel-elevated p-3 rounded-lg">
                    <p className="text-[var(--tn-text-muted)]">Peak Cell Temp</p>
                    <p
                      className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${
                        batteryResult.thermalRunawayWarning ? 'text-red-600 dark:text-red-400' : 'text-[var(--tn-text-primary)]'
                      }`}
                    >
                      {batteryResult.peakTempC} °C
                    </p>
                  </div>
                  <div className="tn-panel-elevated p-3 rounded-lg">
                    <p className="text-[var(--tn-text-muted)]">Voltage Sag</p>
                    <p className="font-mono text-lg font-bold tabular-nums text-[var(--tn-text-primary)] mt-0.5">
                      {batteryResult.maxVoltageSagV} V
                    </p>
                  </div>
                  <div className="tn-panel-elevated p-3 rounded-lg">
                    <p className="text-[var(--tn-text-muted)]">Retention Estimate</p>
                    <p className="font-mono text-lg font-bold tabular-nums text-[var(--tn-text-primary)] mt-0.5">
                      {batteryResult.estimatedCapacityRetentionPct}%
                    </p>
                  </div>
                  <div className="tn-panel-elevated p-3 rounded-lg">
                    <p className="text-[var(--tn-text-muted)]">Enclosure Surface</p>
                    <p
                      className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${
                        enclosureResult.exceedsLimit ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {enclosureResult.steadySurfaceTempC} °C
                    </p>
                  </div>
                </div>
              </div>

              {/* Curve Plot & Circularity Break-even */}
              <div className="lg:col-span-7 space-y-5">
                <div className="tn-panel rounded-xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                        30-Minute Lumped RC Cell Temperature &amp; SOC Curve
                      </h3>
                      <p className="text-xs text-[var(--tn-text-muted)] font-mono">
                        Steady-state asymptote: {batteryResult.steadyStateTempC} °C
                        {batteryResult.thermalRunawayWarning ? ' · OVER-TEMP WARNING (>=60°C)' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={batteryResult.points}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                        <XAxis dataKey="minute" tick={{ fontSize: 11, fill: '#94a3b8' }} unit="m" />
                        <YAxis yAxisId="temp" tick={{ fontSize: 11, fill: '#94a3b8' }} unit="°C" />
                        <YAxis yAxisId="soc" orientation="right" tick={{ fontSize: 11, fill: '#94a3b8' }} unit="%" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--tn-surface-elevated)',
                            borderColor: 'var(--tn-border)',
                            color: 'var(--tn-text-primary)',
                            borderRadius: '0.5rem',
                          }}
                        />
                        <Line
                          yAxisId="temp"
                          type="monotone"
                          dataKey="cellTempC"
                          name="Cell Temp (°C)"
                          stroke="#ef4444"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          yAxisId="soc"
                          type="monotone"
                          dataKey="socPercent"
                          name="State of Charge (%)"
                          stroke="#38bdf8"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--tn-border)] text-[11px] text-[var(--tn-text-secondary)] space-y-1 font-mono">
                    {batteryResult.equationsUsed.map((eq) => (
                      <p key={eq}>{eq}</p>
                    ))}
                  </div>
                </div>

                {/* Circularity & Repair Energy Model */}
                <div className="tn-panel rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                      Lifecycle Embodied Energy &amp; Repair Circularity Trade-Off (SIMULATED)
                    </h3>
                    <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      -{lcaResult.circularitySavingsPct}% Annualized Energy Intensity
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label htmlFor="sim-lca-years" className="block font-mono text-[var(--tn-text-secondary)] mb-1">
                        Base Service Life: {lcaYears} yr(s)
                      </label>
                      <input
                        id="sim-lca-years"
                        type="range"
                        min={1}
                        max={8}
                        value={lcaYears}
                        onChange={(e) => setLcaYears(Number(e.target.value))}
                        className="w-full accent-emerald-600 dark:accent-emerald-400"
                      />
                    </div>
                    <div>
                      <label htmlFor="sim-lca-ext" className="block font-mono text-[var(--tn-text-secondary)] mb-1">
                        Repair Life Extension: +{lcaRepairExt} yr(s)
                      </label>
                      <input
                        id="sim-lca-ext"
                        type="range"
                        min={1}
                        max={6}
                        value={lcaRepairExt}
                        onChange={(e) => setLcaRepairExt(Number(e.target.value))}
                        className="w-full accent-emerald-600 dark:accent-emerald-400"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-[var(--tn-text-secondary)] font-mono tabular-nums">
                    Without repair: {lcaResult.annualizedWithoutRepairMj} MJ/yr · With repair: {lcaResult.annualizedWithRepairMj} MJ/yr
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PRODUCT FORENSICS & AUTHENTICITY */}
        {activeTab === 'forensics' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 tn-panel rounded-xl p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                GS1 GTIN / UPC Check-Digit Verifier
              </h2>
              <p className="text-xs text-[var(--tn-text-secondary)]">
                Validates 8, 12, 13, and 14-digit GS1 barcodes as strict fixed-width strings to prevent integer leading-zero corruption.
              </p>
              <div>
                <label htmlFor="gtin-check-input" className="block text-xs text-[var(--tn-text-secondary)] mb-1">
                  Enter GTIN / EAN / UPC Barcode
                </label>
                <input
                  id="gtin-check-input"
                  type="text"
                  value={gtinInput}
                  onChange={(e) => setGtinInput(e.target.value)}
                  className="tn-input w-full px-3 py-2 text-sm font-mono rounded-lg"
                />
              </div>
              <div className="tn-panel-elevated p-3.5 rounded-lg text-xs space-y-1 font-mono text-[var(--tn-text-secondary)]">
                <p>Format: {gtinCheck.format}</p>
                <p>
                  Check Digit:{' '}
                  <span className={gtinCheck.validCheckDigit ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-red-600 dark:text-red-400 font-bold'}>
                    {gtinCheck.validCheckDigit ? 'VALID' : 'INVALID'}
                  </span>
                  {gtinCheck.validFormat ? ` (actual ${gtinCheck.actualCheckDigit}, expected ${gtinCheck.expectedCheckDigit})` : ''}
                </p>
              </div>

              <button
                type="button"
                disabled={forensicsScanMutation.isPending}
                onClick={() => forensicsScanMutation.mutate()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                {forensicsScanMutation.isPending ? 'Scanning Portfolio...' : 'Run Full Portfolio Forensics Audit'}
              </button>
            </div>

            <div className="lg:col-span-7 tn-panel rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Portfolio Forensics Audit Results
                </h2>
                {forensicReport && (
                  <span className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums">
                    Scanned {forensicReport.scannedProductCount} · {forensicReport.criticalCount} critical · {forensicReport.warningCount} warning
                  </span>
                )}
              </div>

              {!forensicReport ? (
                <div className="p-8 text-center border border-dashed border-[var(--tn-border-strong)] rounded-lg text-xs text-[var(--tn-text-muted)]">
                  Click &ldquo;Run Full Portfolio Forensics Audit&rdquo; to inspect GTIN check digits, leading-zero collisions, duplicate serials, firmware-to-BOM drift, and cold-chain custody gaps.
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="tn-panel-elevated text-xs text-[var(--tn-text-secondary)] rounded-lg p-3">
                    {forensicReport.disclosure}
                  </p>
                  {forensicReport.findings.length === 0 ? (
                    <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>0 forensic anomalies flagged across scanned records.</span>
                    </div>
                  ) : (
                    forensicReport.findings.map((finding) => (
                      <div
                        key={finding.id}
                        className={`p-3.5 rounded-lg border text-xs space-y-1 ${
                          finding.severity === 'critical'
                            ? 'bg-red-500/10 border-red-500/30 text-red-800 dark:text-red-200'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                        }`}
                      >
                        <p className="font-mono font-semibold uppercase">
                          {finding.severity} · {finding.category}
                        </p>
                        <p className="font-semibold text-sm text-[var(--tn-text-primary)]">{finding.title}</p>
                        <p className="opacity-90">{finding.detail}</p>
                        <p className="font-mono text-[11px] pt-1">Next: {finding.recommendedStep}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: AUTONOMOUS WORKFLOWS & MANDATORY HUMAN GATE */}
        {activeTab === 'workflows' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 tn-panel rounded-xl p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                7-Stage Autonomous Workflow Templates
              </h2>
              <p className="text-xs text-[var(--tn-text-secondary)]">
                Apply a 7-stage visual pipeline (<span className="font-mono">trigger → rule_check → ai_task → human_approval → api_call → notification → completion</span>) enforcing mandatory <span className="font-mono font-semibold text-[var(--tn-text-primary)]">human_approval</span> before consequential execution.
              </p>

              {/* 4 One-Click 7-Stage Templates */}
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Workflow Templates">
                {WORKFLOW_7_STAGE_TEMPLATES.map((tpl) => {
                  const selected = wfName === tpl.title;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setWfName(tpl.title);
                        setWfDesc(tpl.description);
                        setWfTrigger(tpl.triggerType);
                        setWfDraftSteps(tpl.steps);
                      }}
                      className={`text-left p-2.5 rounded-lg border text-xs transition-colors ${
                        selected
                          ? 'bg-sky-500/15 border-sky-500/50 text-[var(--tn-text-primary)]'
                          : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:border-cyan-400/40'
                      }`}
                    >
                      <span className="font-semibold block text-[var(--tn-text-primary)]">{tpl.title}</span>
                      <span className="font-mono text-[10px] text-[var(--tn-cyan)]">7-Stage Template</span>
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (wfName.trim().length < 3) {
                    setErrorMsg('Workflow name must be at least 3 characters.');
                    return;
                  }
                  createWfMutation.mutate();
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label htmlFor="wf-name" className="block text-[var(--tn-text-secondary)] mb-1">
                    Workflow Name *
                  </label>
                  <input
                    id="wf-name"
                    type="text"
                    value={wfName}
                    onChange={(e) => setWfName(e.target.value)}
                    placeholder="Recall Containment & Stakeholder Alert"
                    className="tn-input w-full px-3 py-2 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="wf-trigger" className="block text-[var(--tn-text-secondary)] mb-1">
                    Trigger Condition
                  </label>
                  <select
                    id="wf-trigger"
                    value={wfTrigger}
                    onChange={(e) => setWfTrigger(e.target.value as AutonomousWorkflow['triggerType'])}
                    className="tn-input w-full px-3 py-2 rounded-lg"
                  >
                    <option value="recall_match">Recall Match Detected</option>
                    <option value="eol_component">BOM Component EOL / Single-Source</option>
                    <option value="eco_safety_critical">Safety-Critical ECO Opened</option>
                    <option value="manual_schedule">Operator Scheduled Audit</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="wf-desc" className="block text-[var(--tn-text-secondary)] mb-1">
                    Description
                  </label>
                  <textarea
                    id="wf-desc"
                    rows={2}
                    value={wfDesc}
                    onChange={(e) => setWfDesc(e.target.value)}
                    placeholder="Steps to triage safety matches with mandatory human review..."
                    className="tn-input w-full px-3 py-2 rounded-lg"
                  />
                </div>
                <div className="p-2.5 rounded-lg tn-panel-elevated space-y-1.5">
                  <p className="font-mono text-[10px] uppercase text-[var(--tn-text-muted)]">
                    Configured 7-Stage Visual Pipeline Preview
                  </p>
                  <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                    {wfDraftSteps.map((s, idx) => (
                      <span key={s.id} className="inline-flex items-center gap-1">
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            s.nodeType === 'human_approval'
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300 font-semibold'
                              : 'bg-slate-500/10 border-[var(--tn-border)] text-[var(--tn-text-primary)]'
                          }`}
                        >
                          {s.order}. {s.nodeType}
                        </span>
                        {idx < wfDraftSteps.length - 1 && (
                          <span className="text-[var(--tn-text-muted)]">→</span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={createWfMutation.isPending}
                  className="w-full px-4 py-2 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors"
                >
                  {createWfMutation.isPending ? 'Creating...' : 'Create 7-Stage Workflow Draft'}
                </button>
              </form>

              {(workflowsQuery.data?.traces || []).length > 0 && (
                <div className="pt-4 border-t border-[var(--tn-border)] space-y-2">
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    Recent Execution Replay Traces
                  </h3>
                  {(workflowsQuery.data?.traces || []).slice(0, 4).map((tr) => (
                    <div key={tr.id} className="tn-panel-elevated p-3 rounded-lg text-xs space-y-1">
                      <p className="font-semibold text-[var(--tn-text-primary)]">
                        {tr.workflowName} · <span className="font-mono">{tr.status}</span>
                      </p>
                      <div className="space-y-0.5 font-mono text-[11px] text-[var(--tn-text-secondary)]">
                        {tr.steps.map((s) => (
                          <p key={s.stepId}>
                            {s.order}. [{s.nodeType}] {s.outcome}: {s.detail}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-4">
              {(workflowsQuery.data?.workflows || []).map((wf) => {
                const confirmed = Boolean(wfConfirmMap[wf.id]);
                return (
                  <div key={wf.id} className="tn-panel rounded-xl p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs text-[var(--tn-text-muted)]">
                          v{wf.version} · {wf.triggerType} · status={wf.status}
                        </p>
                        <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)] mt-0.5">
                          {wf.name}
                        </h3>
                        <p className="text-xs text-[var(--tn-text-secondary)] mt-0.5">{wf.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => replayWfMutation.mutate(wf.id)}
                        className="tn-panel-elevated inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        Run Replay
                      </button>
                    </div>

                    {/* Visual Connected DAG Chain */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                      {wf.steps.map((step) => (
                        <div
                          key={step.id}
                          className={`p-3 rounded-lg border text-xs min-w-0 ${
                            step.nodeType === 'human_approval'
                              ? 'bg-amber-500/12 border-amber-500/40'
                              : step.nodeType === 'completion'
                                ? 'bg-emerald-500/10 border-emerald-500/35'
                                : step.consequential
                                  ? 'bg-blue-500/10 border-blue-500/35'
                                  : 'tn-panel-elevated'
                          }`}
                        >
                          <p className="font-mono text-[10px] uppercase text-[var(--tn-text-muted)] truncate">
                            {step.order}. {step.nodeType}
                          </p>
                          <p className="font-semibold text-[var(--tn-text-primary)] mt-1 leading-snug">{step.label}</p>
                          <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 leading-relaxed break-words">{step.configSummary}</p>
                        </div>
                      ))}
                    </div>

                    {wf.status !== 'active' && (
                      <div className="pt-3 border-t border-[var(--tn-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
                        <label className="inline-flex items-center gap-2 text-[var(--tn-text-secondary)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={confirmed}
                            onChange={(e) =>
                              setWfConfirmMap((prev) => ({ ...prev, [wf.id]: e.target.checked }))
                            }
                            className="rounded border-slate-400 dark:border-slate-600 accent-blue-600"
                          />
                          <span>I confirm human review &amp; oversight for consequential workflow steps</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => activateWfMutation.mutate({ id: wf.id, confirmed })}
                          className="px-3 py-1.5 font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                        >
                          Activate Workflow
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: DATA INTELLIGENCE & ENTITY RESOLUTION */}
        {activeTab === 'data' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 tn-panel rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  Product Ontology Architecture
                </h2>
                <span className="font-mono text-xs font-semibold text-sky-600 dark:text-cyan-400 tabular-nums">
                  Identifier Completeness: {entityReport.overallCompletenessPct}%
                </span>
              </div>
              <div className="space-y-2.5">
                {entityReport.ontology.map((node) => (
                  <div key={node.id} className="tn-panel-elevated p-3 rounded-lg text-xs">
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-semibold text-[var(--tn-text-primary)]">{node.layer}</span>
                      <span className="tabular-nums text-sky-600 dark:text-cyan-400 font-bold">{node.linkedCount} nodes</span>
                    </div>
                    <p className="font-medium text-[var(--tn-text-primary)] mt-1">{node.label}</p>
                    <p className="text-[var(--tn-text-secondary)] mt-0.5">{node.relationSummary}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 tn-panel rounded-xl p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Canonical Entity Resolution Clusters
              </h2>
              <div className="space-y-2.5">
                {entityReport.clusters.map((cluster) => (
                  <div key={cluster.clusterId} className="tn-panel-elevated p-3.5 rounded-lg text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                      <span className="font-semibold text-[var(--tn-text-primary)]">
                        {cluster.brand} · {cluster.modelNumber}
                      </span>
                      <span className="tabular-nums text-[var(--tn-text-secondary)]">
                        Completeness {cluster.completenessScorePct}% · {cluster.memberProductIds.length} record(s)
                      </span>
                    </div>
                    <p className="text-[var(--tn-text-primary)] font-medium">{cluster.memberNames.join(' / ')}</p>
                    <p className="text-[var(--tn-text-secondary)]">{cluster.issueNote}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: ROBOTICS / EDGE GATEWAYS & HORIZON 6-TIER STATUS MATRIX */}
        {activeTab === 'interop' && (
          <div className="space-y-6">
            <section className="tn-panel rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                    Robotics, IoT &amp; Edge Runtime Integration Contracts
                  </h2>
                  <p className="text-xs text-[var(--tn-text-secondary)]">
                    Validated protocol schemas and physical safety interlocks. External brokers and hardware robots are not connected in this preview environment.
                  </p>
                </div>
                <Activity className="w-4 h-4 text-[var(--tn-text-muted)]" aria-hidden="true" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ROBOTICS_GATEWAY_MATRIX.map((gw) => (
                  <div key={gw.id} className="tn-panel-elevated p-4 rounded-lg text-xs space-y-2 text-[var(--tn-text-secondary)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-[var(--tn-text-primary)]">{gw.protocol}</span>
                      <span className={`font-mono text-[10px] px-2 py-0.5 border rounded ${tierBoxStyle(gw.statusTier)}`}>
                        {gw.statusTier}
                      </span>
                    </div>
                    <p><strong className="text-[var(--tn-text-primary)]">Schema Contract:</strong> <span className="font-mono">{gw.schemaContract}</span></p>
                    <p><strong className="text-[var(--tn-text-primary)]">Security Control:</strong> {gw.securityControl}</p>
                    <p><strong className="text-[var(--tn-text-primary)]">Safety Interlock:</strong> {gw.safetyInterlock}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="tn-panel rounded-xl p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                  TRACENEST Horizon Ω V30.0 — 6-Tier Capability Status Ledger
                </h2>
                <p className="text-xs text-[var(--tn-text-secondary)]">
                  Strict truthfulness classification across every Horizon V30 subsystem.
                </p>
              </div>
              <div className="overflow-x-auto border border-[var(--tn-border)] rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 dark:bg-slate-900/70 border-b border-[var(--tn-border)] font-mono text-[var(--tn-text-secondary)]">
                    <tr>
                      <th className="py-2.5 px-3">Domain</th>
                      <th className="py-2.5 px-3">Capability</th>
                      <th className="py-2.5 px-3">Status Tier</th>
                      <th className="py-2.5 px-3">Verification / Evidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--tn-border)]">
                    {HORIZON_V30_CAPABILITY_MATRIX.map((row) => (
                      <tr key={row.capability}>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[var(--tn-text-primary)] whitespace-nowrap">{row.domain}</td>
                        <td className="py-2.5 px-3 text-[var(--tn-text-primary)] font-medium">{row.capability}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`font-mono text-[10px] px-2 py-0.5 border rounded ${tierBoxStyle(row.statusTier)}`}>
                            {row.statusTier}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--tn-text-secondary)]">{row.evidenceSummary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
