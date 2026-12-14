import { useState } from 'react';
import { BookmarkPlus, CheckCircle2, Gauge, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { saveAiWorkspaceRecord } from '../../lib/firestoreSync';
import { GeometricLoader } from '../StatePrimitives';

const PRESET_SCENARIOS = [
  {
    id: 'recall_triage',
    label: 'Thermal Recall Risk Triage',
    text: 'Device: SmartLiFe Battery Pack 20000mAh. Incident report: Two field units exhibited 74C surface temperature spikes under fast USB-C PD charging when stored above 40C ambient. Firmware thermal throttling threshold was set to 85C.',
    questions: [
      {
        id: 'recall_escalation',
        type: 'noul' as const,
        instructions: 'Should engineering trigger an immediate safety containment & recall bulletin?',
        trueDescription: 'Thermal hazard poses consumer burn or fire risk requiring containment.',
        falseDescription: 'Operating parameters remain safe with normal firmware telemetry.',
      },
      {
        id: 'severity_grade',
        type: 'score' as const,
        instructions: 'Grade the field safety severity level.',
        scoreRubric: ['Low / Cosmetic', 'Moderate / Firmware Patch', 'High / User Advisory', 'Critical / Immediate Recall'],
      },
      {
        id: 'hazard_domain',
        type: 'choice' as const,
        instructions: 'Classify the primary incident root domain.',
        choiceCriteria: {
          thermal_battery: 'Battery cell or thermal management fault',
          firmware_control: 'Embedded firmware or power negotiation bug',
          mechanical: 'Enclosure or mechanical structural fault',
          other: 'Other failure category',
        },
      },
    ],
  },
  {
    id: 'warranty_claim',
    label: 'Warranty Claim Eligibility',
    text: 'Warranty claim #WC-8821: Product purchased 14 months ago under 24-month manufacturer warranty. Receipt verified. Customer reports OLED control panel flicker with zero physical impact damage or moisture indicator trip.',
    questions: [
      {
        id: 'approve_replacement',
        type: 'noul' as const,
        instructions: 'Is this warranty replacement claim eligible for approval?',
        trueDescription: 'Within coverage period with verified receipt and non-accidental defect.',
        falseDescription: 'Expired warranty, missing proof, or physical damage exclusion.',
      },
      {
        id: 'resolution_route',
        type: 'choice' as const,
        instructions: 'Select the optimal resolution workflow.',
        choiceCriteria: {
          instant_swap: 'Authorize advance RMA unit replacement',
          depot_repair: 'Route to regional repair bench',
          escalate_fraud: 'Hold for manual inspection audit',
          other: 'Other resolution',
        },
      },
    ],
  },
];

export function DecisionsStudioPanel() {
  const { user, apiFetch } = useAuth();
  const [scenarioId, setScenarioId] = useState(PRESET_SCENARIOS[0].id);
  const [textInput, setTextInput] = useState(PRESET_SCENARIOS[0].text);
  const [questions, setQuestions] = useState(PRESET_SCENARIOS[0].questions);
  const [image, setImage] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [answers, setAnswers] = useState<Record<string, any> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const selectScenario = (id: string) => {
    const found = PRESET_SCENARIOS.find((s) => s.id === id);
    if (!found) return;
    setScenarioId(id);
    setTextInput(found.text);
    setQuestions(found.questions);
    setAnswers(null);
    setSavedMsg(null);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setImage({
        base64: result.split(',')[1] || '',
        mimeType: file.type,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const evaluate = async () => {
    if (!user) return;
    setError(null);
    setSavedMsg(null);
    setRunning(true);
    try {
      const res = await apiFetch<{ answers: Record<string, any> }>('/api/ai/decisions', {
        method: 'POST',
        body: JSON.stringify({
          textInput,
          imageBase64: image?.base64,
          imageMimeType: image?.mimeType,
          questions,
        }),
      });
      setAnswers(res.answers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate decision.');
    } finally {
      setRunning(false);
    }
  };

  const saveDecision = async () => {
    if (!answers) return;
    await saveAiWorkspaceRecord(user, {
      recordType: 'decision',
      title: `Calibrated Decision: ${PRESET_SCENARIOS.find((s) => s.id === scenarioId)?.label || 'Custom'}`,
      summary: textInput.slice(0, 220),
      payload: { textInput, answers },
    });
    setSavedMsg('Saved decision audit to Cloud Vault.');
  };

  return (
    <div className="tn-panel p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Gauge className="w-5 h-5 text-[var(--tn-cyan)]" aria-hidden="true" />
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Calibrated Decisions Engine (`gemini-decision-1`)
            </h3>
            <p className="text-xs text-[var(--tn-text-muted)]">
              Calibrated binary probability (`noul`), rubric scoring (`score`), and classification (`choice`) over text &amp; inspection images.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESET_SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => selectScenario(s.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                scenarioId === s.id
                  ? 'bg-blue-600 text-white'
                  : 'tn-panel-elevated text-[var(--tn-text-secondary)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {!user ? (
        <p className="text-sm text-[var(--tn-text-secondary)] py-6 text-center">
          Sign in or activate Demo Workspace to run calibrated Gemini Decisions evaluations.
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
                Evidence &amp; Context Payload
              </label>
              <textarea
                rows={5}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                className="tn-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="decision-image-upload"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] rounded-lg cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {image ? `Image: ${image.name}` : 'Optional Inspection Photo'}
              </label>
              <input
                id="decision-image-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageUpload}
                className="sr-only"
              />
              <button
                type="button"
                disabled={running || !textInput.trim()}
                onClick={evaluate}
                className="px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
              >
                {running ? 'Calibrating...' : 'Run Calibrated Decision'}
              </button>
            </div>

            {running && <GeometricLoader variant="ai" label="Computing Calibrated Logprobs" />}
            {error && (
              <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
                {error}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 tn-panel-elevated rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                Calibrated Decision Readout
              </h4>
              {answers && (
                <button
                  type="button"
                  onClick={saveDecision}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Save Record
                </button>
              )}
            </div>

            {savedMsg && (
              <p className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                {savedMsg}
              </p>
            )}

            {!answers ? (
              <p className="text-xs text-[var(--tn-text-muted)]">
                Run an evaluation to inspect calibrated YES/NO probabilities, choice confidences, and rubric scores.
              </p>
            ) : (
              <div className="space-y-3">
                {Object.entries(answers).map(([qKey, ans]) => {
                  const pct = typeof ans?.probability === 'number' ? Math.round(ans.probability * 100) : null;
                  const valLabel =
                    ans?.answer !== undefined
                      ? String(ans.answer)
                      : ans?.selected_choice || ans?.score || JSON.stringify(ans);
                  return (
                    <div key={qKey} className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-cyan-300">{qKey}</span>
                        <span className="font-mono text-xs font-semibold text-white uppercase">
                          {valLabel}
                          {pct !== null ? ` (${pct}%)` : ''}
                        </span>
                      </div>
                      {pct !== null && (
                        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-cyan-400 to-blue-500"
                            style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
