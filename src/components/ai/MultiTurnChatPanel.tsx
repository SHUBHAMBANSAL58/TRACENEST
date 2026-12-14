import { useState } from 'react';
import { ExternalLink, Globe, MapPin, Send, Volume2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { safeExternalHref } from '../../lib/security';
import { GeometricLoader } from '../StatePrimitives';

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
  modelUsed?: string;
  sources?: Array<{ type: 'web' | 'maps'; title: string; uri: string; snippet?: string }>;
}

const ROLE_PRESETS = [
  { id: 'safety_analyst', label: 'Safety Analyst' },
  { id: 'compliance_officer', label: 'Compliance Officer' },
  { id: 'supply_chain', label: 'Supply Strategist' },
  { id: 'hardware_engineer', label: 'Hardware Engineer' },
] as const;

const CHAT_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Default)' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (Fast)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Reasoning)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Heavy)' },
] as const;

export function MultiTurnChatPanel() {
  const { user, apiFetch } = useAuth();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [model, setModel] = useState<(typeof CHAT_MODELS)[number]['id']>('gemini-4-hydrogen');
  const [rolePreset, setRolePreset] = useState<(typeof ROLE_PRESETS)[number]['id']>('safety_analyst');
  const [grounding, setGrounding] = useState<'none' | 'search' | 'maps'>('search');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !user) return;
    const text = input.trim();
    setInput('');
    setError(null);
    const nextHistory = turns.map((t) => ({ role: t.role, text: t.text }));
    setTurns((prev) => [...prev, { role: 'user', text }]);
    setSending(true);
    try {
      const res = await apiFetch<{
        text: string;
        modelUsed: string;
        sources: ChatTurn['sources'];
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          history: nextHistory,
          message: text,
          model,
          rolePreset,
          grounding,
          ...(grounding === 'maps' ? { latLng: { latitude: 12.9716, longitude: 77.5946 } } : {}),
        }),
      });
      setTurns((prev) => [
        ...prev,
        {
          role: 'model',
          text: res.text,
          modelUsed: res.modelUsed,
          sources: res.sources,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete chat request.');
    } finally {
      setSending(false);
    }
  };

  const speakTurn = async (idx: number, text: string) => {
    setSpeakingIdx(idx);
    setAudioUrl(null);
    try {
      const res = await apiFetch<{ audioDataUrl: string }>('/api/ai/tts', {
        method: 'POST',
        body: JSON.stringify({ text: text.slice(0, 1800), voiceName: 'Kore', style: 'calm professional brief' }),
      });
      setAudioUrl(res.audioDataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to synthesize speech audio.');
    } finally {
      setSpeakingIdx(null);
    }
  };

  return (
    <div className="tn-panel p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--tn-border)]">
        <div className="flex flex-wrap gap-2">
          {ROLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setRolePreset(preset.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                rolePreset === preset.id
                  ? 'bg-blue-600 text-white'
                  : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select Gemini chat model"
            value={model}
            onChange={(e) => setModel(e.target.value as any)}
            className="tn-input px-3 py-1.5 text-xs"
          >
            {CHAT_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg tn-panel-elevated p-0.5 text-xs">
            {(
              [
                ['none', 'Standard', null],
                ['search', 'Google Search', Globe],
                ['maps', 'Google Maps', MapPin],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setGrounding(id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                  grounding === id
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                {Icon && <Icon className="w-3 h-3" aria-hidden="true" />}
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!user ? (
        <p className="text-sm text-[var(--tn-text-secondary)] py-6 text-center">
          Sign in or launch Demo Workspace to converse with grounded Search &amp; Maps chat models.
        </p>
      ) : (
        <>
          <div className="space-y-4 min-h-[240px] max-h-[420px] overflow-y-auto pr-1">
            {turns.length === 0 ? (
              <div className="p-5 rounded-xl tn-panel-elevated text-xs text-[var(--tn-text-secondary)] space-y-2">
                <p className="font-semibold text-[var(--tn-text-primary)]">
                  Multi-Turn Conversational Intelligence ({grounding === 'search' ? 'Live Google Search Grounding' : grounding === 'maps' ? 'Google Maps Place Grounding' : 'Direct Model'})
                </p>
                <p>· Ask: &ldquo;Check recent CPSC or EU Safety Gate lithium-ion recall trends in 2025.&rdquo; (Google Search)</p>
                <p>· Ask: &ldquo;Where are authorized consumer electronics calibration labs near Chennai?&rdquo; (Google Maps)</p>
              </div>
            ) : (
              turns.map((turn, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-xl text-sm ${
                    turn.role === 'user'
                      ? 'bg-blue-600 text-white ml-auto max-w-xl'
                      : 'tn-panel-elevated text-[var(--tn-text-primary)] max-w-3xl space-y-3'
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>
                  {turn.role === 'model' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--tn-border)]">
                      <span className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                        {turn.modelUsed}
                      </span>
                      <button
                        type="button"
                        disabled={speakingIdx === idx}
                        onClick={() => speakTurn(idx, turn.text)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md bg-slate-800/70 hover:bg-slate-700 text-cyan-300"
                      >
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {speakingIdx === idx ? 'Synthesizing...' : 'Listen (TTS)'}
                      </button>
                    </div>
                  )}
                  {turn.sources && turn.sources.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <p className="font-mono text-[10px] uppercase text-[var(--tn-text-muted)]">
                        Grounded Sources
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {turn.sources.map((src, sIdx) => {
                          const href = safeExternalHref(src.uri);
                          if (!href) return null;
                          return (
                            <a
                              key={sIdx}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs bg-sky-500/10 border border-cyan-500/30 text-cyan-400 hover:bg-sky-500/20"
                            >
                              {src.type === 'maps' ? (
                                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                              ) : (
                                <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                              )}
                              <span className="truncate max-w-[220px]">{src.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
            {sending && <GeometricLoader variant="ai" label="Running Multi-Turn Grounded Inference" />}
          </div>

          {audioUrl && (
            <div className="p-3 rounded-lg tn-panel-elevated flex items-center gap-3">
              <span className="text-xs font-mono text-[var(--tn-cyan)]">Gemini TTS Audio</span>
              <audio src={audioUrl} controls autoPlay className="h-8 flex-1" />
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
              {error}
            </div>
          )}

          <form onSubmit={sendMessage} className="flex gap-2.5 pt-2 border-t border-[var(--tn-border)]">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Message ${rolePreset.replace('_', ' ')}...`}
              className="tn-input flex-1 px-4 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-xl disabled:opacity-50"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Send
            </button>
          </form>
        </>
      )}
    </div>
  );
}
