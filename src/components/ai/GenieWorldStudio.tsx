import { useCallback, useEffect, useRef, useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { Compass, Gamepad2, Play, Sparkles, Square } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const PRESET_WORLDS = [
  {
    id: 'cleanroom',
    label: 'Automated Cleanroom Robotics Bay',
    prompt:
      'High-tech automated semiconductor and battery cleanroom inspection corridor with autonomous inspection rovers, gleaming floor reflections, diagnostic cyan light strips, and clean modular assembly pods.',
  },
  {
    id: 'port',
    label: 'Maritime Logistics Megaport',
    prompt:
      'Autonomous maritime container port terminal at twilight with automated gantry cranes, illuminated shipping containers, wide inspection roadways, and docked cargo vessels.',
  },
  {
    id: 'lab',
    label: 'Thermal & Stress Verification Chamber',
    prompt:
      'Futuristic industrial environmental testing chamber inside a mountain research bunker with brushed titanium catwalks, holographic telemetry pillars, and calm atmospheric lighting.',
  },
];

const MOVEMENT_KEYS: Record<string, string> = {
  KeyW: 'key_w',
  KeyA: 'key_a',
  KeyS: 'key_s',
  KeyD: 'key_d',
  ArrowUp: 'arrow_up',
  ArrowDown: 'arrow_down',
  ArrowLeft: 'arrow_left',
  ArrowRight: 'arrow_right',
};

const STEER_PROMPTS: Array<{ keyLabel: string; code: string; label: string; prompt: string }> = [
  {
    keyLabel: '1',
    code: 'Digit1',
    label: 'Thermal Anomaly Mode',
    prompt: 'Shift lighting to warm amber safety alert beacons and reveal subtle thermal mist',
  },
  {
    keyLabel: '2',
    code: 'Digit2',
    label: 'Autonomous Drones',
    prompt: 'Deploy autonomous inspection quadrotors gliding overhead along the corridor',
  },
  {
    keyLabel: '3',
    code: 'Digit3',
    label: 'Clear Daylight',
    prompt: 'Brighten overhead cleanroom floodlights into crisp clinical daylight',
  },
];

export function GenieWorldStudio() {
  const { user, apiFetch } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<any>(null);
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const steerCooldownRef = useRef<number>(0);

  const [prompt, setPrompt] = useState(PRESET_WORLDS[0].prompt);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'ended' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(120);
  const [lastSteerNote, setLastSteerNote] = useState('');

  const stopSession = useCallback(async () => {
    const active = sessionRef.current;
    sessionRef.current = null;
    pressedKeysRef.current.clear();
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (active) {
      try {
        await active.complete();
      } catch {
        // ignore close error on already-closed session
      }
    }
    setStatus((prev) => (prev === 'live' || prev === 'connecting' ? 'ended' : prev));
  }, []);

  // Mandatory cleanup on unmount
  useEffect(() => {
    return () => {
      void stopSession();
    };
  }, [stopSession]);

  // 120s session countdown guard
  useEffect(() => {
    if (status !== 'live') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void stopSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, stopSession]);

  // WASD / Arrows movement & steer impulse keyboard listeners
  useEffect(() => {
    if (status !== 'live') return;

    const sendMoveKey = (genieKey: string, state: 'key_down' | 'key_up') => {
      const active = sessionRef.current;
      if (!active) return;
      try {
        active.sendRealtimeInput({
          client_content: {
            interaction: {
              type: state,
              key_press: { key: genieKey },
            },
          },
        });
      } catch {
        // ignore transient frame error
      }
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((ev.target as HTMLElement)?.tagName || '')) return;
      const mapped = MOVEMENT_KEYS[ev.code];
      if (mapped) {
        ev.preventDefault();
        if (!pressedKeysRef.current.has(mapped)) {
          pressedKeysRef.current.add(mapped);
          sendMoveKey(mapped, 'key_down');
        }
        return;
      }

      const steerItem = STEER_PROMPTS.find((s) => s.code === ev.code);
      if (steerItem) {
        const now = Date.now();
        if (now - steerCooldownRef.current < 2000) return;
        steerCooldownRef.current = now;
        try {
          sessionRef.current?.steerWorld?.(steerItem.prompt);
          setLastSteerNote(`Steered: ${steerItem.label}`);
        } catch {
          // ignore
        }
      }
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      const mapped = MOVEMENT_KEYS[ev.code];
      if (mapped && pressedKeysRef.current.has(mapped)) {
        pressedKeysRef.current.delete(mapped);
        sendMoveKey(mapped, 'key_up');
      }
    };

    const onWindowBlur = () => {
      for (const k of Array.from(pressedKeysRef.current)) {
        sendMoveKey(k, 'key_up');
      }
      pressedKeysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      onWindowBlur();
    };
  }, [status]);

  const startWorld = async () => {
    if (!user) {
      setError('Sign in or activate Demo Workspace first to mint a Genie 4 WebRTC session token.');
      return;
    }
    await stopSession();
    setError(null);
    setLastSteerNote('');
    setSecondsLeft(120);
    setStatus('connecting');

    try {
      const { interactionId, authToken } = await apiFetch<{
        interactionId: string;
        authToken: string;
      }>('/api/ai/worlds/session', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      const browserAi = new GoogleGenAI({
        apiKey: authToken,
        apiVersion: 'v1beta',
      });

      const session = await (browserAi.interactions as any).connect({
        interactionId,
        callbacks: {
          onopen: async () => {
            try {
              const stream = session.getRemoteStream();
              if (videoRef.current && stream) {
                videoRef.current.srcObject = stream;
                await videoRef.current.play().catch(() => {});
              }
              await session.sendRealtimeInput({
                client_content: {
                  world_setup: {
                    world_prompt: {
                      text: prompt.trim(),
                    },
                  },
                },
              });
              setStatus('live');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to initialize Genie 4 world setup.');
              setStatus('error');
            }
          },
          onerror: (err: unknown) => {
            setError(err instanceof Error ? err.message : 'Genie 4 WebRTC connection failed.');
            setStatus('error');
          },
          onclose: () => {
            setStatus((prev) => (prev === 'error' ? prev : 'ended'));
          },
        },
      });

      sessionRef.current = session;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Genie 4 playable world.');
      setStatus('error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="tn-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-[var(--tn-cyan)]" aria-hidden="true" />
            <div>
              <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Genie 4 Playable Digital Twin World (WebRTC)
              </h3>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Real-time interactive world synthesis using ephemeral server tokens (`models/genie-4`).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {status === 'live' && (
              <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 tabular-nums">
                LIVE · {secondsLeft}s remaining
              </span>
            )}
            {status === 'live' || status === 'connecting' ? (
              <button
                type="button"
                onClick={() => void stopSession()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-lg"
              >
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                End Session
              </button>
            ) : (
              <button
                type="button"
                onClick={startWorld}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Launch Interactive World
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {PRESET_WORLDS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setPrompt(preset.prompt)}
              className="px-3 py-1.5 text-xs rounded-lg tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] border border-[var(--tn-border)]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="genie-world-prompt" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1">
            World Environment Prompt
          </label>
          <textarea
            id="genie-world-prompt"
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={status === 'live' || status === 'connecting'}
            className="tn-input w-full px-3.5 py-2 text-sm"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-200"
          >
            {error}
          </div>
        )}
      </div>

      {/* World Viewport */}
      <div className="relative rounded-xl overflow-hidden border border-[var(--tn-border)] bg-[#040814] min-h-[440px] flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-[460px] object-cover ${status === 'live' ? 'block' : 'hidden'}`}
        />

        {status !== 'live' && (
          <div className="text-center p-8 max-w-md space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-400">
              <Gamepad2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="font-display text-base font-semibold text-white">
              {status === 'connecting'
                ? 'Negotiating Genie 4 WebRTC Stream...'
                : status === 'ended'
                  ? 'Genie 4 Session Completed'
                  : 'Ready to Stream Interactive World'}
            </p>
            <p className="text-xs text-slate-400">
              Click Launch Interactive World to stream a navigable 3D cleanroom, logistics port, or verification lab using <kbd className="font-mono text-cyan-300">W A S D</kbd> or Arrow keys.
            </p>
          </div>
        )}

        {status === 'live' && (
          <div className="absolute bottom-3 left-3 right-3 bg-[#081022]/90 border border-slate-700 rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
            <span className="font-mono">Move: WASD / Arrows · Steer Scene: Keys 1, 2, 3</span>
            <div className="flex flex-wrap gap-1.5">
              {STEER_PROMPTS.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    const now = Date.now();
                    if (now - steerCooldownRef.current < 2000) return;
                    steerCooldownRef.current = now;
                    sessionRef.current?.steerWorld?.(item.prompt);
                    setLastSteerNote(`Steered: ${item.label}`);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-mono"
                >
                  <Sparkles className="w-3 h-3 text-cyan-300" aria-hidden="true" />
                  [{item.keyLabel}] {item.label}
                </button>
              ))}
            </div>
            {lastSteerNote && <span className="font-mono text-[11px] text-cyan-300">{lastSteerNote}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
