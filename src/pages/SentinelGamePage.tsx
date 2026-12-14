import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  MAX_WAVE,
  createInitialGameState,
  screenToWorld,
  startNewRun,
  stepSentinelGame,
  type GameModeState,
  type RunSnapshot,
  type SentinelGameState,
  type SoundEventType,
} from '../lib/sentinelGamePhysics';

const BEST_SCORE_KEY = 'tracenest_sentinel_drift_best_score';

interface HudSnapshot {
  mode: GameModeState;
  score: number;
  bestScore: number;
  hp: number;
  maxHp: number;
  wave: number;
  combo: number;
  waveBanner: boolean;
  endSnapshot: RunSnapshot | null;
}

class SynthAudioEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  play(event: SoundEventType) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    const pitchJitter = 0.94 + Math.random() * 0.12;

    if (event === 'shoot') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.08);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (event === 'dash') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (event === 'hit') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(280 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.06);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (event === 'explosion') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (event === 'pickup') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (event === 'telegraph') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.22);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (event === 'hurt') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (event === 'wave_clear' || event === 'victory') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554, now + 0.08);
      osc.frequency.setValueAtTime(659, now + 0.16);
      osc.frequency.setValueAtTime(880, now + 0.24);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.43);
    } else if (event === 'game_over') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.45);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.start(now);
      osc.stop(now + 0.47);
    }
  }
}

function mapBodyDatasetState(mode: GameModeState): string {
  switch (mode) {
    case 'TITLE_MENU':
      return 'title';
    case 'PLAYING':
      return 'playing';
    case 'PAUSED':
      return 'paused';
    case 'VICTORY':
    case 'GAME_OVER':
      return 'gameover';
  }
}

export function SentinelGamePage() {
  const [searchParams] = useSearchParams();
  const autostart = searchParams.get('autostart') === '1';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boostBarRef = useRef<HTMLDivElement | null>(null);
  const ghostHpRef = useRef<HTMLDivElement | null>(null);
  const liveHpRef = useRef<HTMLDivElement | null>(null);

  const synthRef = useRef<SynthAudioEngine | null>(null);
  if (!synthRef.current) synthRef.current = new SynthAudioEngine();

  const initialBest = (() => {
    try {
      return Number(window.localStorage.getItem(BEST_SCORE_KEY) || 0) || 0;
    } catch {
      return 0;
    }
  })();

  const gameRef = useRef<SentinelGameState>(
    createInitialGameState(initialBest, autostart ? 'PLAYING' : 'TITLE_MENU'),
  );

  const inputRef = useRef({
    keys: new Set<string>(),
    fireJustPressed: false,
    dashJustPressed: false,
    mouseDown: false,
    aimX: null as number | null,
    aimY: null as number | null,
  });

  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    mode: gameRef.current.mode,
    score: 0,
    bestScore: initialBest,
    hp: gameRef.current.player.hp,
    maxHp: gameRef.current.player.maxHp,
    wave: 1,
    combo: 1,
    waveBanner: autostart,
    endSnapshot: null,
  }));

  const syncHudFromRef = useCallback(() => {
    const g = gameRef.current;
    document.body.dataset.state = mapBodyDatasetState(g.mode);
    const roundedScore = Math.round(g.score);
    const roundedBest = Math.round(Math.max(g.bestScore, g.score));
    if (roundedBest > initialBest) {
      try {
        window.localStorage.setItem(BEST_SCORE_KEY, String(roundedBest));
      } catch {
        // ignore storage errors
      }
    }
    setHud((prev) => {
      const nextBanner = g.waveBannerTimer > 0 && g.mode === 'PLAYING';
      if (
        prev.mode === g.mode &&
        prev.score === roundedScore &&
        prev.bestScore === roundedBest &&
        prev.hp === g.player.hp &&
        prev.wave === g.wave &&
        prev.combo === g.combo &&
        prev.waveBanner === nextBanner &&
        prev.endSnapshot === g.endSnapshot
      ) {
        return prev;
      }
      return {
        mode: g.mode,
        score: roundedScore,
        bestScore: roundedBest,
        hp: g.player.hp,
        maxHp: g.player.maxHp,
        wave: g.wave,
        combo: g.combo,
        waveBanner: nextBanner,
        endSnapshot: g.endSnapshot,
      };
    });
  }, [initialBest]);

  const handleStartOrRestart = useCallback(() => {
    synthRef.current?.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    inputRef.current.keys.clear();
    inputRef.current.mouseDown = false;
    inputRef.current.fireJustPressed = false;
    inputRef.current.dashJustPressed = false;

    gameRef.current = startNewRun(gameRef.current);
    document.body.dataset.state = 'playing';
    syncHudFromRef();
    canvasRef.current?.focus();
  }, [syncHudFromRef]);

  const handleTogglePause = useCallback(() => {
    const g = gameRef.current;
    if (g.mode === 'PLAYING') {
      g.mode = 'PAUSED';
      inputRef.current.keys.clear();
      inputRef.current.mouseDown = false;
      document.exitPointerLock?.();
      syncHudFromRef();
    } else if (g.mode === 'PAUSED') {
      synthRef.current?.unlock();
      g.mode = 'PLAYING';
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      syncHudFromRef();
      canvasRef.current?.focus();
    }
  }, [syncHudFromRef]);

  const handleReturnTitle = useCallback(() => {
    const best = Math.max(gameRef.current.bestScore, gameRef.current.score);
    gameRef.current = createInitialGameState(best, 'TITLE_MENU');
    inputRef.current.keys.clear();
    inputRef.current.mouseDown = false;
    document.exitPointerLock?.();
    syncHudFromRef();
  }, [syncHudFromRef]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (synthRef.current) synthRef.current.muted = next;
      return next;
    });
  }, []);

  // Lifecycle & keyboard / pointer handlers
  useEffect(() => {
    document.body.dataset.state = mapBodyDatasetState(gameRef.current.mode);

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const g = gameRef.current;

      if (g.mode === 'TITLE_MENU' && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        handleStartOrRestart();
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (g.mode === 'PLAYING' || g.mode === 'PAUSED') {
          e.preventDefault();
          handleTogglePause();
          return;
        }
      }

      if (code === 'KeyR' && (g.mode === 'PAUSED' || g.mode === 'GAME_OVER' || g.mode === 'VICTORY')) {
        e.preventDefault();
        handleStartOrRestart();
        return;
      }

      if (code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(code)
      ) {
        if (g.mode === 'PLAYING') {
          e.preventDefault();
        }
        if (!e.repeat) {
          if (code === 'Space') inputRef.current.fireJustPressed = true;
          if (code === 'ShiftLeft' || code === 'ShiftRight') inputRef.current.dashJustPressed = true;
        }
        inputRef.current.keys.add(code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      inputRef.current.keys.delete(e.code);
    };

    const clearHeldInputs = () => {
      inputRef.current.keys.clear();
      inputRef.current.mouseDown = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeldInputs);
    document.addEventListener('visibilitychange', clearHeldInputs);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldInputs);
      document.removeEventListener('visibilitychange', clearHeldInputs);
      delete document.body.dataset.state;
    };
  }, [handleStartOrRestart, handleToggleMute, handleTogglePause]);

  // Isolated 60 FPS Canvas2D Renderer & Simulation Loop (mounted once)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let canvasRect = canvas.getBoundingClientRect();
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resizeCanvas = () => {
      canvasRect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(canvasRect.width * dpr));
      const h = Math.max(1, Math.floor(canvasRect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resizeCanvas();

    const ro = new ResizeObserver(() => resizeCanvas());
    ro.observe(container);

    const stars = Array.from({ length: 90 }, (_, i) => ({
      x: ((i * 193.7) % ARENA_WIDTH),
      y: ((i * 137.3) % ARENA_HEIGHT),
      speed: 8 + (i % 4) * 9,
      size: (i % 3) * 0.7 + 0.9,
      alpha: 0.2 + (i % 5) * 0.12,
    }));

    const onPointerMove = (e: PointerEvent) => {
      const worldPt = screenToWorld(e.clientX, e.clientY, canvasRect);
      inputRef.current.aimX = worldPt.x;
      inputRef.current.aimY = worldPt.y;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (gameRef.current.mode !== 'PLAYING') return;
      synthRef.current?.unlock();
      const worldPt = screenToWorld(e.clientX, e.clientY, canvasRect);
      inputRef.current.aimX = worldPt.x;
      inputRef.current.aimY = worldPt.y;
      inputRef.current.mouseDown = true;
      inputRef.current.fireJustPressed = true;
    };

    const onPointerUp = () => {
      inputRef.current.mouseDown = false;
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    let animId = 0;
    let lastTime = performance.now();
    let titleTime = 0;

    const frame = (now: number) => {
      const rawDt = Math.max(0, (now - lastTime) / 1000);
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      titleTime += dt;

      const g = gameRef.current;
      const inp = inputRef.current;

      if (g.mode === 'PLAYING') {
        const up = inp.keys.has('KeyW') || inp.keys.has('ArrowUp');
        const down = inp.keys.has('KeyS') || inp.keys.has('ArrowDown');
        const left = inp.keys.has('KeyA') || inp.keys.has('ArrowLeft');
        const right = inp.keys.has('KeyD') || inp.keys.has('ArrowRight');
        const fireHeld = inp.mouseDown || inp.keys.has('Space');

        stepSentinelGame(g, dt, {
          up,
          down,
          left,
          right,
          fireHeld,
          fireJustPressed: inp.fireJustPressed,
          dashJustPressed: inp.dashJustPressed,
          aimX: inp.aimX,
          aimY: inp.aimY,
        });
        inp.fireJustPressed = false;
        inp.dashJustPressed = false;

        for (const ev of g.soundQueue) {
          synthRef.current?.play(ev);
        }

        // Update continuous progress bars directly via DOM refs (zero 60Hz React state!)
        if (boostBarRef.current) {
          const boostReadyPct = Math.max(
            0,
            Math.min(1, 1 - g.player.dashCooldown / Math.max(0.1, g.player.dashMaxCooldown)),
          );
          boostBarRef.current.style.transform = `scaleX(${boostReadyPct.toFixed(3)})`;
        }
        if (ghostHpRef.current) {
          ghostHpRef.current.style.transform = `scaleX(${Math.max(0, g.player.ghostHp / g.player.maxHp).toFixed(3)})`;
        }
        if (liveHpRef.current) {
          liveHpRef.current.style.transform = `scaleX(${Math.max(0, g.player.hp / g.player.maxHp).toFixed(3)})`;
        }

        syncHudFromRef();
      }

      // Draw frame
      const viewW = canvas.width / dpr;
      const viewH = canvas.height / dpr;
      const scale = Math.min(viewW / ARENA_WIDTH, viewH / ARENA_HEIGHT);
      const drawW = ARENA_WIDTH * scale;
      const drawH = ARENA_HEIGHT * scale;
      const offsetX = (viewW - drawW) * 0.5;
      const offsetY = (viewH - drawH) * 0.5;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep orbital backdrop
      ctx.fillStyle = '#040814';
      ctx.fillRect(0, 0, viewW, viewH);

      // Camera trauma shake
      const shakeMag = g.trauma * g.trauma * 12;
      const shakeX = shakeMag > 0.1 ? (Math.sin(now * 0.13) * shakeMag) : 0;
      const shakeY = shakeMag > 0.1 ? (Math.cos(now * 0.17) * shakeMag) : 0;

      ctx.translate(offsetX + shakeX, offsetY + shakeY);
      ctx.scale(scale, scale);

      // Subtle telemetry grid inside arena
      ctx.fillStyle = '#070E21';
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= ARENA_WIDTH; gx += 80) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, ARENA_HEIGHT);
        ctx.stroke();
      }
      for (let gy = 0; gy <= ARENA_HEIGHT; gy += 80) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(ARENA_WIDTH, gy);
        ctx.stroke();
      }

      // Parallax drifting telemetry starfield
      for (const s of stars) {
        const sy = (s.y + titleTime * s.speed) % ARENA_HEIGHT;
        ctx.fillStyle = `rgba(148, 210, 255, ${s.alpha})`;
        ctx.fillRect(s.x, sy, s.size, s.size);
      }

      // Radar boundary ring
      ctx.strokeStyle = 'rgba(53, 223, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 8, ARENA_WIDTH - 16, ARENA_HEIGHT - 16);

      if (g.mode === 'TITLE_MENU') {
        // Live World Parallax Pan ambient orbital scene while waiting to start
        const cx = ARENA_WIDTH * 0.65;
        const cy = ARENA_HEIGHT * 0.5;
        ctx.strokeStyle = 'rgba(53, 223, 255, 0.15)';
        ctx.lineWidth = 1.5;
        for (const r of [110, 190, 275]) {
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (let k = 0; k < 4; k += 1) {
          const ang = titleTime * (0.45 + k * 0.12) + k * 1.6;
          const ox = cx + Math.cos(ang) * (110 + k * 45);
          const oy = cy + Math.sin(ang) * (110 + k * 45);
          ctx.fillStyle = k % 2 === 0 ? '#35dfff' : '#fbbf24';
          ctx.beginPath();
          ctx.arc(ox, oy, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        // Centerpiece Sentinel Interceptor craft
        ctx.save();
        ctx.translate(cx, cy + Math.sin(titleTime * 2) * 8);
        ctx.rotate(-Math.PI * 0.22 + Math.sin(titleTime) * 0.08);
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(30, 0);
        ctx.lineTo(-22, -18);
        ctx.lineTo(-10, 0);
        ctx.lineTo(-22, 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        // Pickups
        for (const orb of g.pickups) {
          const pulse = 1 + Math.sin(titleTime * 8) * 0.16;
          ctx.save();
          ctx.translate(orb.x, orb.y);
          ctx.scale(pulse, pulse);
          ctx.fillStyle = orb.kind === 'shield' ? '#34d399' : '#38bdf8';
          ctx.strokeStyle = '#ecfdf5';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // KO Ghosts dissolve transition
        for (const ghost of g.koGhosts) {
          const alpha = Math.max(0, ghost.timer / ghost.maxTimer);
          ctx.save();
          ctx.translate(ghost.x, ghost.y);
          ctx.rotate(ghost.spin);
          ctx.scale(1 + (1 - alpha) * 0.6, 1 + (1 - alpha) * 0.6);
          ctx.strokeStyle = `rgba(248, 113, 113, ${alpha.toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.strokeRect(-ghost.radius * 0.8, -ghost.radius * 0.8, ghost.radius * 1.6, ghost.radius * 1.6);
          ctx.restore();
        }

        // Enemies + Telegraphs
        for (const e of g.enemies) {
          // Draw windup attack telegraphs clearly before active hitboxes!
          if (e.attackPhase === 'windup') {
            if (e.archetype === 'sniper') {
              ctx.save();
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
              ctx.setLineDash([8, 6]);
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(e.x, e.y);
              ctx.lineTo(e.aimX, e.aimY);
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(e.aimX, e.aimY, 16, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            } else if (e.archetype === 'rammer') {
              ctx.save();
              ctx.strokeStyle = 'rgba(244, 63, 94, 0.82)';
              ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(e.x, e.y);
              ctx.lineTo(e.x + e.aimX * 220, e.y + e.aimY * 220);
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(e.x, e.y, e.radius + 10, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            } else if (e.archetype === 'boss') {
              ctx.save();
              ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(e.x, e.y, e.radius + 16 + Math.sin(titleTime * 20) * 4, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }

          ctx.save();
          ctx.translate(e.x, e.y);
          const flash = e.hitFlashTimer > 0;

          if (e.archetype === 'swarmer') {
            ctx.rotate(Math.atan2(e.vy, e.vx));
            ctx.fillStyle = flash ? '#ffffff' : '#ef4444';
            ctx.strokeStyle = '#fecaca';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(e.radius, 0);
            ctx.lineTo(0, -e.radius * 0.78);
            ctx.lineTo(-e.radius, 0);
            ctx.lineTo(0, e.radius * 0.78);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (e.archetype === 'sniper') {
            ctx.rotate(e.phase * 0.25);
            ctx.fillStyle = flash ? '#ffffff' : '#d97706';
            ctx.strokeStyle = '#fde68a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let k = 0; k < 6; k += 1) {
              const ang = (k / 6) * Math.PI * 2;
              const px = Math.cos(ang) * e.radius;
              const py = Math.sin(ang) * e.radius;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (e.archetype === 'rammer') {
            ctx.rotate(Math.atan2(g.player.y - e.y, g.player.x - e.x));
            ctx.fillStyle = flash ? '#ffffff' : '#9333ea';
            ctx.strokeStyle = '#e9d5ff';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(e.radius + 4, 0);
            ctx.lineTo(-e.radius, -e.radius * 0.9);
            ctx.lineTo(-e.radius * 0.55, 0);
            ctx.lineTo(-e.radius, e.radius * 0.9);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else {
            // Boss: Omega Dreadnought
            ctx.fillStyle = flash ? '#ffffff' : '#be123c';
            ctx.strokeStyle = '#fda4af';
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let k = 0; k < 8; k += 1) {
              const ang = (k / 8) * Math.PI * 2 + titleTime * 0.4;
              const rad = k % 2 === 0 ? e.radius : e.radius * 0.78;
              const px = Math.cos(ang) * rad;
              const py = Math.sin(ang) * rad;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Boss HP bar overhead
            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.fillRect(-34, -e.radius - 14, 68, 6);
            ctx.fillStyle = '#fb7185';
            ctx.fillRect(-34, -e.radius - 14, 68 * Math.max(0, e.hp / e.maxHp), 6);
          }

          ctx.restore();
        }

        // Projectiles
        for (const proj of g.projectiles) {
          ctx.fillStyle = proj.color;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Pooled Particle Ring Buffer
        for (const pt of g.particles) {
          if (!pt.active) continue;
          const alpha = Math.max(0, pt.life / pt.maxLife);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Player Interceptor Craft
        const p = g.player;
        if (p.hp > 0) {
          const blinkOff = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0;
          if (!blinkOff) {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.aimAngle);
            ctx.scale(p.recoilScaleX, p.recoilScaleY);

            // Boost aura if dashing
            if (p.dashActiveTimer > 0) {
              ctx.strokeStyle = '#35dfff';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(0, 0, p.radius + 9, 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.fillStyle = '#0284c7';
            ctx.strokeStyle = '#bae6fd';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(22, 0);
            ctx.lineTo(-15, -13);
            ctx.lineTo(-8, 0);
            ctx.lineTo(-15, 13);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Cockpit core
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      ctx.restore();
      animId = requestAnimationFrame(frame);
    };

    animId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [syncHudFromRef]);

  const criticalHp = hud.mode === 'PLAYING' && hud.hp <= 1;

  return (
    <div
      ref={containerRef}
      className="h-screen w-screen overflow-hidden relative bg-[#040814] text-slate-100 select-none"
    >
      <canvas
        ref={canvasRef}
        tabIndex={0}
        data-testid="sentinel-game-canvas"
        aria-label="Sentinel Drift tactical telemetry arena"
        className="w-full h-full block focus:outline-none cursor-crosshair"
      />

      {/* Critical Low-HP Peripheral Screen Vignette (Zero backdrop-blur) */}
      {criticalHp && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(239, 68, 68, 0.45)',
          }}
        />
      )}

      {/* PLAYING HUD — Compact 2-Corner Clusters leaving >= 85% clear viewport */}
      {hud.mode === 'PLAYING' && (
        <div className="fixed inset-0 pointer-events-none z-10 p-3 sm:p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 sm:gap-4">
            {/* Top-Left Cluster: Vitality Sockets, Trailing Ghost Bar, Wave & Boost */}
            <div
              className="px-2.5 py-2 sm:px-4 sm:py-3 rounded-lg shrink-0"
              style={{
                backgroundColor: 'rgba(6, 13, 28, 0.8)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
              }}
            >
              <div className="flex items-center gap-1.5 sm:gap-3">
                <span className="font-mono text-[9px] sm:text-[10px] tracking-widest uppercase text-cyan-300">
                  HULL
                </span>
                <div className="flex items-center gap-0.5 sm:gap-1" aria-label={`Hull ${hud.hp} of ${hud.maxHp}`}>
                  {Array.from({ length: hud.maxHp }).map((_, idx) => {
                    const filled = idx < hud.hp;
                    const damaged = idx === hud.hp && hud.hp < hud.maxHp;
                    return (
                      <svg key={idx} viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-5 sm:h-5" aria-hidden="true">
                        <polygon
                          points="12,2 21,7 21,17 12,22 3,17 3,7"
                          fill={filled ? '#0ea5e9' : damaged ? '#7f1d1d' : '#0f172a'}
                          stroke={filled ? '#7dd3fc' : damaged ? '#f87171' : '#334155'}
                          strokeWidth="2"
                        />
                        {filled && (
                          <polygon points="12,6 17,9 17,15 12,18 7,15 7,9" fill="#38bdf8" />
                        )}
                      </svg>
                    );
                  })}
                </div>
                <span className="font-mono text-[10px] sm:text-xs font-bold text-slate-200 tabular-nums ml-0.5 sm:ml-1">
                  W{hud.wave}/{MAX_WAVE}
                </span>
              </div>

              {/* Delayed Damage Ghost Bar */}
              <div className="mt-1.5 sm:mt-2 h-1.5 w-32 sm:w-48 bg-slate-900 rounded-full overflow-hidden relative border border-slate-700">
                <div
                  ref={ghostHpRef}
                  className="absolute inset-y-0 left-0 w-full bg-red-400/75 origin-left"
                  style={{ transform: `scaleX(${hud.hp / hud.maxHp})` }}
                />
                <div
                  ref={liveHpRef}
                  className="absolute inset-y-0 left-0 w-full bg-cyan-400 origin-left"
                  style={{ transform: `scaleX(${hud.hp / hud.maxHp})` }}
                />
              </div>

              {/* Boost Cooldown Bar */}
              <div className="mt-1 sm:mt-1.5 flex items-center gap-1.5 sm:gap-2">
                <span className="font-mono text-[8px] sm:text-[9px] uppercase text-slate-400">BOOST</span>
                <div className="h-1 flex-1 bg-slate-900 rounded-full overflow-hidden">
                  <div
                    ref={boostBarRef}
                    className="h-full w-full bg-emerald-400 origin-left"
                    style={{ transform: 'scaleX(1)' }}
                  />
                </div>
              </div>
            </div>

            {/* Top-Right Cluster: Score Hero Numerals + Combo + Compact Utility Buttons */}
            <div className="flex items-start gap-1.5 sm:gap-2.5 shrink-0">
              <div
                className="px-2.5 py-1.5 sm:px-4 sm:py-2.5 rounded-lg text-right"
                style={{
                  backgroundColor: 'rgba(6, 13, 28, 0.8)',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
                }}
              >
                <p className="font-mono text-[9px] sm:text-[10px] tracking-widest uppercase text-cyan-300">
                  SCORE {hud.combo > 1 ? `· ${hud.combo}X` : ''}
                </p>
                <p
                  data-testid="hud-score"
                  className="font-display text-lg sm:text-2xl font-bold text-white tabular-nums leading-tight"
                  style={{ textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}
                >
                  {hud.score}
                </p>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={muted ? 'Unmute audio [M]' : 'Mute audio [M]'}
                  title="Mute [M]"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleToggleMute();
                  }}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center text-slate-200 hover:text-white"
                  style={{
                    backgroundColor: 'rgba(6, 13, 28, 0.85)',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                  }}
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    {muted ? (
                      <path d="M23 9l-6 6M17 9l6 6" stroke="#f87171" />
                    ) : (
                      <path d="M15.5 8.5a5 5 0 010 7M19 5a9 9 0 010 14" stroke="#38bdf8" />
                    )}
                  </svg>
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Pause sortie [P]"
                  title="Pause [P]"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleTogglePause();
                  }}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center text-slate-200 hover:text-white"
                  style={{
                    backgroundColor: 'rgba(6, 13, 28, 0.85)',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                  }}
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor">
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {hud.waveBanner && (
            <div className="mx-auto mb-6 px-5 py-2 rounded-lg text-center" style={{ backgroundColor: 'rgba(6, 13, 28, 0.82)', border: '1px solid rgba(53, 223, 255, 0.4)' }}>
              <span className="font-mono text-xs uppercase tracking-widest text-cyan-300">
                Wave {hud.wave} {hud.wave === MAX_WAVE ? '· Omega Dreadnought Detected' : '· Sector Sweep'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {hud.mode === 'TITLE_MENU' && (
        <div className="fixed inset-0 z-20 p-6 sm:p-12 flex flex-col justify-between pointer-events-none">
          <div className="flex justify-end pointer-events-auto">
            <Link
              to="/dashboard"
              className="px-3.5 py-2 text-xs font-mono text-slate-300 hover:text-white rounded-lg"
              style={{ backgroundColor: 'rgba(10, 18, 36, 0.85)', border: '1px solid rgba(148, 163, 184, 0.3)' }}
            >
              Exit to TRACENEST
            </Link>
          </div>

          {/* Asymmetric Left Negative-Space Lockup complementing Live Centerpiece on Right */}
          <div className="max-w-lg space-y-6 pointer-events-auto">
            <svg viewBox="0 0 420 110" className="w-full max-w-md h-auto" role="img" aria-label="SENTINEL DRIFT">
              <polygon points="28,12 52,26 52,54 28,68 4,54 4,26" fill="#0ea5e9" stroke="#7dd3fc" strokeWidth="2.5" />
              <polygon points="28,24 40,31 40,49 28,56 16,49 16,31" fill="#040814" stroke="#35dfff" strokeWidth="1.5" />
              <text
                x="72"
                y="48"
                fill="#f8fafc"
                fontFamily="system-ui, -apple-system, sans-serif"
                fontSize="36"
                fontWeight="800"
                letterSpacing="3"
              >
                SENTINEL DRIFT
              </text>
              <text
                x="74"
                y="76"
                fill="#38bdf8"
                fontFamily="monospace"
                fontSize="13"
                letterSpacing="4"
              >
                ORBITAL TELEMETRY INTERCEPTOR
              </text>
            </svg>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={handleStartOrRestart}
                className="px-7 py-3.5 text-sm font-bold tracking-wider uppercase text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg shadow-lg transition-colors"
              >
                Launch Sortie
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                className="px-4 py-3.5 text-xs font-mono uppercase text-slate-200 hover:text-white rounded-lg"
                style={{ backgroundColor: 'rgba(10, 18, 36, 0.85)', border: '1px solid rgba(56, 189, 248, 0.35)' }}
              >
                Audio: {muted ? 'Muted' : 'On'}
              </button>
            </div>
          </div>

          <p className="font-mono text-xs text-slate-400 tracking-wide text-center">
            WASD / Arrows Move · Shift Boost · Space / Click Pulse · P / Esc Pause · M Mute
          </p>
        </div>
      )}

      {/* PAUSED MODAL CARD */}
      {hud.mode === 'PAUSED' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Game Paused"
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(4, 8, 20, 0.72)' }}
        >
          <div
            className="w-full max-w-md rounded-xl p-6 space-y-5 text-center"
            style={{
              backgroundColor: '#091224',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
            }}
          >
            <h2 className="font-display text-2xl font-bold tracking-wide text-white">SORTIE PAUSED</h2>
            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <p className="text-slate-400">SCORE</p>
                <p className="text-lg font-bold text-cyan-300 tabular-nums mt-0.5">{hud.score}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <p className="text-slate-400">WAVE</p>
                <p className="text-lg font-bold text-white tabular-nums mt-0.5">{hud.wave}/{MAX_WAVE}</p>
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full py-3 text-sm font-bold uppercase text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg"
              >
                Resume [Esc]
              </button>
              <button
                type="button"
                onClick={handleStartOrRestart}
                className="w-full py-2.5 text-xs font-semibold uppercase text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg"
              >
                Restart Sortie [R]
              </button>
              <button
                type="button"
                onClick={handleReturnTitle}
                className="w-full py-2.5 text-xs font-mono text-slate-400 hover:text-white"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / GAME OVER MODAL CARD */}
      {(hud.mode === 'VICTORY' || hud.mode === 'GAME_OVER') && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={hud.mode === 'VICTORY' ? 'Sector Cleared' : 'Hull Breached'}
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(4, 8, 20, 0.78)' }}
        >
          <div
            className="w-full max-w-md rounded-xl p-6 space-y-5 text-center"
            style={{
              backgroundColor: '#091224',
              border: `1px solid ${hud.mode === 'VICTORY' ? 'rgba(52, 211, 153, 0.45)' : 'rgba(248, 113, 113, 0.45)'}`,
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
            }}
          >
            <h2
              className={`font-display text-2xl font-bold tracking-wide ${
                hud.mode === 'VICTORY' ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {hud.mode === 'VICTORY' ? 'SECTOR CLEARED' : 'HULL BREACHED'}
            </h2>

            <div className="grid grid-cols-3 gap-2.5 text-xs font-mono">
              <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <p className="text-slate-400">SCORE</p>
                <p className="text-base font-bold text-cyan-300 tabular-nums mt-0.5">
                  {hud.endSnapshot?.score ?? hud.score}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <p className="text-slate-400">BEST</p>
                <p className="text-base font-bold text-white tabular-nums mt-0.5">
                  {hud.endSnapshot?.bestScore ?? hud.bestScore}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <p className="text-slate-400">{hud.mode === 'VICTORY' ? 'CLEAR TIME' : 'WAVE'}</p>
                <p className="text-base font-bold text-white tabular-nums mt-0.5">
                  {hud.mode === 'VICTORY'
                    ? `${hud.endSnapshot?.elapsedSec ?? 0}s`
                    : `${hud.endSnapshot?.wave ?? hud.wave}/${MAX_WAVE}`}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStartOrRestart}
                className="w-full py-3 text-sm font-bold uppercase text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg"
              >
                {hud.mode === 'VICTORY' ? 'Play Again [R]' : 'Try Again [R]'}
              </button>
              <Link
                to="/dashboard"
                className="w-full py-2.5 text-xs font-semibold uppercase text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg block"
              >
                Return to TRACENEST
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
