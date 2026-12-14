import { useCallback, useEffect, useRef, useState } from 'react';
import { Languages, Mic, MicOff, Radio, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { auth } from '../../lib/firebase';
import { GeometricLoader } from '../StatePrimitives';

type LiveMode = 'voice' | 'translate' | 'transcribe';

const LIVE_VOICES = ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede'];
const TARGET_LANGUAGES = [
  { code: 'es', label: 'Spanish (es)' },
  { code: 'hi', label: 'Hindi (hi)' },
  { code: 'fr', label: 'French (fr)' },
  { code: 'de', label: 'German (de)' },
  { code: 'ja', label: 'Japanese (ja)' },
  { code: 'en', label: 'English (en)' },
];

function float32ToInt16Base64(float32: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples = float32;
  if (inputSampleRate !== targetRate && inputSampleRate > targetRate) {
    const ratio = inputSampleRate / targetRate;
    const newLen = Math.floor(float32.length / ratio);
    const downsampled = new Float32Array(newLen);
    for (let i = 0; i < newLen; i++) {
      downsampled[i] = float32[Math.floor(i * ratio)];
    }
    samples = downsampled;
  }
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function LiveVoiceAudioPanel() {
  const { user, token, apiFetch } = useAuth();
  const [liveMode, setLiveMode] = useState<LiveMode>('voice');
  const [voice, setVoice] = useState('Zephyr');
  const [targetLang, setTargetLang] = useState('es');
  const [liveActive, setLiveActive] = useState(false);
  const [liveStatus, setLiveStatus] = useState('Standby');
  const [inputTranscripts, setInputTranscripts] = useState<string[]>([]);
  const [outputTranscripts, setOutputTranscripts] = useState<string[]>([]);
  const [interimLine, setInterimLine] = useState('');
  const [liveError, setLiveError] = useState<string | null>(null);

  // File upload batch transcription (gemini-3.5-transcribe)
  const [audioFile, setAudioFile] = useState<{ name: string; mimeType: string; base64: string } | null>(null);
  const [transcribingFile, setTranscribingFile] = useState(false);
  const [fileTranscript, setFileTranscript] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const stopScheduledAudio = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore already stopped
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const stopLiveSession = useCallback(() => {
    stopScheduledAudio();
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setLiveActive(false);
    setLiveStatus('Disconnected');
  }, [stopScheduledAudio]);

  useEffect(() => {
    return () => stopLiveSession();
  }, [stopLiveSession]);

  const schedulePcmPlayback = (base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }
    const binary = atob(base64Pcm);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const pcm16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) float32[i] = pcm16[i] / 32768;

    const audioBuffer = outCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = outCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  };

  const startLiveSession = async () => {
    if (!user) {
      setLiveError('Sign in to start a live voice, translation, or captioning session.');
      return;
    }
    stopLiveSession();
    setLiveError(null);
    setInputTranscripts([]);
    setOutputTranscripts([]);
    setInterimLine('');
    setLiveStatus('Requesting Microphone...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const outCtx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = outCtx;
      nextStartTimeRef.current = 0;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        mode: liveMode,
        voice,
        targetLang,
      });
      if (user.authMode === 'firebase') {
        const wsToken = auth.currentUser ? await auth.currentUser.getIdToken() : token;
        if (wsToken) {
          qs.set('token', wsToken);
        }
      }
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live?${qs.toString()}`);
      wsRef.current = ws;
      setLiveStatus('Connecting Gemini Live...');

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.ready) {
            setLiveActive(true);
            setLiveStatus(`Live (${liveMode})`);
          }
          if (msg.error) {
            setLiveError(String(msg.error));
            stopLiveSession();
          }
          if (msg.interrupted) {
            stopScheduledAudio();
          }
          if (msg.audio) {
            schedulePcmPlayback(String(msg.audio));
          }
          if (msg.inputTranscript) {
            setInputTranscripts((prev) => [...prev.slice(-14), String(msg.inputTranscript)]);
          }
          if (msg.outputTranscript) {
            setOutputTranscripts((prev) => [...prev.slice(-14), String(msg.outputTranscript)]);
          }
          if (msg.interimTranscript) {
            setInterimLine(String(msg.interimTranscript));
          }
          if (msg.transcript) {
            setInterimLine('');
            setInputTranscripts((prev) => [...prev.slice(-14), String(msg.transcript)]);
          }
        } catch {
          // ignore frame parse error
        }
      };

      ws.onerror = () => {
        setLiveError('Live WebSocket connection error.');
        stopLiveSession();
      };

      const inCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inCtx;
      const source = inCtx.createMediaStreamSource(stream);
      const processor = inCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (ev) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const floatData = ev.inputBuffer.getChannelData(0);
        const b64 = float32ToInt16Base64(floatData, inCtx.sampleRate);
        ws.send(JSON.stringify({ audio: b64 }));
      };

      source.connect(processor);
      processor.connect(inCtx.destination);
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : 'Microphone access or Gemini Live session failed.',
      );
      stopLiveSession();
    }
  };

  const handleAudioFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      setAudioFile({
        name: file.name,
        mimeType: file.type || 'audio/mp3',
        base64: raw.split(',')[1] || '',
      });
      setFileError(null);
      setFileTranscript('');
    };
    reader.readAsDataURL(file);
  };

  const transcribeUploadedFile = async () => {
    if (!audioFile || !user) return;
    setFileError(null);
    setTranscribingFile(true);
    try {
      const res = await apiFetch<{ transcript: string }>('/api/ai/transcribe', {
        method: 'POST',
        body: JSON.stringify({
          audioBase64: audioFile.base64,
          mimeType: audioFile.mimeType,
        }),
      });
      setFileTranscript(res.transcript);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Unable to transcribe audio file.');
    } finally {
      setTranscribingFile(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Mic Studio */}
      <div className="tn-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Radio className={`w-5 h-5 shrink-0 mt-0.5 ${liveActive ? 'text-emerald-400 animate-pulse' : 'text-[var(--tn-cyan)]'}`} aria-hidden="true" />
            <div>
              <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Real-Time Voice, Translation &amp; Live Transcription (`16kHz` PCM ↔ `24kHz` Audio)
              </h3>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Status: {liveStatus} · Powered by `gemini-4-live`, `gemini-4-live-translate`, and `gemini-3.5-transcribe-live`.
              </p>
            </div>
          </div>

          {liveActive ? (
            <button
              type="button"
              onClick={stopLiveSession}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-lg"
            >
              <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
              Stop Mic Session
            </button>
          ) : (
            <button
              type="button"
              onClick={startLiveSession}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
            >
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
              Start Live Mic
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg tn-panel-elevated p-0.5 text-xs">
            {(
              [
                ['voice', 'Voice Chat (gemini-4-live)'],
                ['translate', 'Live Translation (gemini-4-live-translate)'],
                ['transcribe', 'Live Captions (gemini-3.5-transcribe-live)'],
              ] as Array<[LiveMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                disabled={liveActive}
                onClick={() => setLiveMode(id)}
                className={`px-3 py-1.5 rounded-md transition-colors disabled:opacity-60 ${
                  liveMode === id
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {liveMode !== 'transcribe' && (
            <select
              aria-label="Live prebuilt voice"
              value={voice}
              disabled={liveActive}
              onChange={(e) => setVoice(e.target.value)}
              className="tn-input px-3 py-1.5 text-xs"
            >
              {LIVE_VOICES.map((v) => (
                <option key={v} value={v}>
                  Voice: {v}
                </option>
              ))}
            </select>
          )}

          {liveMode === 'translate' && (
            <div className="inline-flex items-center gap-1.5">
              <Languages className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              <select
                aria-label="Target translation language"
                value={targetLang}
                disabled={liveActive}
                onChange={(e) => setTargetLang(e.target.value)}
                className="tn-input px-3 py-1.5 text-xs"
              >
                {TARGET_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    Target: {l.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {liveError && (
          <div role="alert" className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs text-amber-300">
            {liveError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="tn-panel-elevated rounded-xl p-4 space-y-2 min-h-[150px]">
            <p className="font-mono text-[11px] uppercase text-[var(--tn-text-muted)]">
              Operator Speech / Transcript
            </p>
            <div className="space-y-1 text-xs text-[var(--tn-text-primary)]">
              {inputTranscripts.map((line, i) => (
                <p key={i}>• {line}</p>
              ))}
              {interimLine && <p className="text-cyan-400 italic">{interimLine}...</p>}
              {inputTranscripts.length === 0 && !interimLine && (
                <p className="text-[var(--tn-text-muted)]">Start Live Mic and speak clearly...</p>
              )}
            </div>
          </div>

          <div className="tn-panel-elevated rounded-xl p-4 space-y-2 min-h-[150px]">
            <p className="font-mono text-[11px] uppercase text-[var(--tn-cyan)]">
              {liveMode === 'translate' ? `Translated Output (${targetLang})` : 'Gemini Voice / Caption Output'}
            </p>
            <div className="space-y-1 text-xs text-[var(--tn-text-primary)]">
              {outputTranscripts.map((line, i) => (
                <p key={i}>• {line}</p>
              ))}
              {outputTranscripts.length === 0 && (
                <p className="text-[var(--tn-text-muted)]">
                  {liveMode === 'transcribe'
                    ? 'Live transcription streams directly to the left pane.'
                    : 'Audio & synchronized output transcripts appear here.'}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* File Upload Batch Transcription */}
      <div className="tn-panel p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
          Pre-Recorded Audio Transcription (`gemini-3.5-transcribe`)
        </h3>
        {!user ? (
          <p className="text-xs text-[var(--tn-text-muted)]">Sign in to transcribe uploaded inspection or call recordings.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="batch-audio-upload"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] rounded-lg cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {audioFile ? audioFile.name : 'Upload Audio File (MP3, WAV, M4A, OGG)'}
              </label>
              <input
                id="batch-audio-upload"
                type="file"
                accept="audio/*"
                onChange={handleAudioFileUpload}
                className="sr-only"
              />
              <button
                type="button"
                disabled={!audioFile || transcribingFile}
                onClick={transcribeUploadedFile}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
              >
                {transcribingFile ? 'Transcribing...' : 'Transcribe Audio File'}
              </button>
            </div>
            {transcribingFile && <GeometricLoader variant="ai" label="Transcribing Audio Recording" />}
            {fileError && (
              <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400">
                {fileError}
              </div>
            )}
            {fileTranscript && (
              <div className="tn-panel-elevated rounded-xl p-4 text-sm text-[var(--tn-text-primary)] whitespace-pre-wrap">
                {fileTranscript}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
