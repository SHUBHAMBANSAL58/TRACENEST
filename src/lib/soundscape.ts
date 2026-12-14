// TRACENEST V∞ Subtle Web Audio Soundscape Engine
// Strictly muted by default; requires explicit opt-in and honors prefers-reduced-motion.

export type SoundCueType = 'click' | 'navigate' | 'theme' | 'alert' | 'success' | 'open';

export const AUDIO_STORAGE_KEY = 'tracenest_audio_enabled';

let audioCtx: AudioContext | null = null;

export function isSoundscapeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return window.localStorage.getItem(AUDIO_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSoundscapeEnabledPreference(enabled: boolean): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(AUDIO_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage failures
  }
  return isSoundscapeEnabled();
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function computeCueNotes(cue: SoundCueType): Array<{ freq: number; duration: number; delay: number; gain: number; type: OscillatorType }> {
  switch (cue) {
    case 'click':
      return [{ freq: 720, duration: 0.045, delay: 0, gain: 0.018, type: 'sine' }];
    case 'navigate':
      return [
        { freq: 528, duration: 0.07, delay: 0, gain: 0.018, type: 'sine' },
        { freq: 792, duration: 0.09, delay: 0.035, gain: 0.014, type: 'triangle' },
      ];
    case 'theme':
      return [
        { freq: 440, duration: 0.1, delay: 0, gain: 0.02, type: 'sine' },
        { freq: 659.25, duration: 0.14, delay: 0.045, gain: 0.016, type: 'sine' },
      ];
    case 'open':
      return [
        { freq: 480, duration: 0.06, delay: 0, gain: 0.016, type: 'sine' },
        { freq: 640, duration: 0.09, delay: 0.04, gain: 0.015, type: 'sine' },
      ];
    case 'success':
      return [
        { freq: 523.25, duration: 0.08, delay: 0, gain: 0.018, type: 'sine' },
        { freq: 659.25, duration: 0.09, delay: 0.05, gain: 0.016, type: 'sine' },
        { freq: 783.99, duration: 0.14, delay: 0.1, gain: 0.015, type: 'sine' },
      ];
    case 'alert':
      return [
        { freq: 587.33, duration: 0.09, delay: 0, gain: 0.022, type: 'triangle' },
        { freq: 440, duration: 0.13, delay: 0.09, gain: 0.018, type: 'triangle' },
      ];
  }
}

export function playSoundCue(cue: SoundCueType, forcePreview = false): void {
  if (typeof window === 'undefined') return;
  if (!forcePreview && !isSoundscapeEnabled()) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = computeCueNotes(cue);
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = note.type;
    osc.frequency.setValueAtTime(note.freq, now + note.delay);

    gainNode.gain.setValueAtTime(0.0001, now + note.delay);
    gainNode.gain.exponentialRampToValueAtTime(note.gain, now + note.delay + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(now + note.delay);
    osc.stop(now + note.delay + note.duration + 0.015);
  }
}
