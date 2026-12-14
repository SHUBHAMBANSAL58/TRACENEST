import { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { ENVIRONMENT_PRESETS } from '../lib/omegaVisuals';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  depth: number;
  hue: 'primary' | 'secondary' | 'tertiary';
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmNoise2D(x: number, y: number): number {
  let value = 0;
  let amp = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < 4; i += 1) {
    value += amp * valueNoise2D(px, py);
    px = px * 2.02 + 1.9;
    py = py * 2.02 + 7.4;
    amp *= 0.5;
  }
  return value;
}

function buildProceduralNebulaCanvas(
  primary: [number, number, number],
  secondary: [number, number, number],
  tertiary: [number, number, number],
  isDark: boolean,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const offscreen = document.createElement('canvas');
  const w = 128;
  const h = 72;
  offscreen.width = w;
  offscreen.height = h;
  const octx = offscreen.getContext('2d');
  if (!octx) return null;

  const img = octx.createImageData(w, h);
  const data = img.data;
  const alphaScale = isDark ? 0.24 : 0.11;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const nx = x / w;
      const ny = y / h;
      const n1 = fbmNoise2D(nx * 3.2 + 1.1, ny * 2.4 + 0.7);
      const n2 = fbmNoise2D(nx * 4.4 + 6.3, ny * 3.1 + 2.8);
      const cloud = Math.max(0, (n1 - 0.36) * 1.55);
      const blend = Math.min(1, Math.max(0, n2));

      const r = primary[0] * (1 - blend) * 0.55 + secondary[0] * blend * 0.6 + tertiary[0] * 0.25;
      const g = primary[1] * (1 - blend) * 0.55 + secondary[1] * blend * 0.6 + tertiary[1] * 0.25;
      const b = primary[2] * (1 - blend) * 0.55 + secondary[2] * blend * 0.6 + tertiary[2] * 0.25;

      const idx = (y * w + x) * 4;
      data[idx] = Math.min(255, Math.round(r));
      data[idx + 1] = Math.min(255, Math.round(g));
      data[idx + 2] = Math.min(255, Math.round(b));
      data[idx + 3] = Math.min(255, Math.round(cloud * 255 * alphaScale));
    }
  }
  octx.putImageData(img, 0, 0);
  return offscreen;
}

const SPATIAL_ACCENT_DARK: Record<string, string> = {
  radar: '245, 158, 11',
  supply: '16, 185, 129',
  cyber: '167, 139, 250',
  regulatory: '56, 189, 248',
  engineering: '59, 130, 246',
  worlds: '232, 121, 220',
};

const SPATIAL_ACCENT_LIGHT: Record<string, string> = {
  radar: '180, 83, 9',
  supply: '4, 120, 87',
  cyber: '109, 40, 217',
  regulatory: '2, 132, 199',
  engineering: '29, 78, 216',
  worlds: '147, 51, 234',
};

export function AmbientUniverseBackground({ spatialEnvId = 'command' }: { spatialEnvId?: string }) {
  const {
    isDark,
    isSoftwareGl,
    reducedMotion,
    environment,
    envConfig,
    qualityBudget,
    workspaceMode,
    focusMode,
  } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);

  const isSilenceEnv = environment === 'focus_silence';
  const isMinimalEnv = environment === 'minimal';
  const isTitaniumEnv = environment === 'obsidian';
  const isAuroraEnv = environment === 'aurora';
  const isCosmosEnv = environment === 'cosmos';
  const isNebulaEnv = environment === 'nebula_ascendant';
  const isQuantumEnv = environment === 'quantum' || environment === 'engineering';
  const presetSpec = ENVIRONMENT_PRESETS[environment] || ENVIRONMENT_PRESETS.nebula_ascendant;
  const palette = isDark ? presetSpec.darkAccents : presetSpec.lightAccents;
  const pTuple = hexToRgbTuple(palette.primary);
  const sTuple = hexToRgbTuple(palette.secondary);
  const tTuple = hexToRgbTuple(palette.tertiary);
  const primaryRgb = pTuple.join(', ');
  const moduleSecondaryOverride = isDark
    ? SPATIAL_ACCENT_DARK[spatialEnvId]
    : SPATIAL_ACCENT_LIGHT[spatialEnvId];
  const secondaryRgb = moduleSecondaryOverride || sTuple.join(', ');
  const tertiaryRgb = tTuple.join(', ');
  const lightIntensity = Math.max(0.15, envConfig.lightIntensityPct / 70);
  const speedFactor = Math.max(0.1, envConfig.animationSpeedPct / 65);
  const depthFactor = Math.max(0.25, envConfig.backgroundDepthPct / 72);

  // Lightweight pointer-reactive ambient spotlight (CSS vars only, zero React re-renders)
  useEffect(() => {
    if (
      reducedMotion ||
      isMinimalEnv ||
      !qualityBudget.enablePointerSpotlight ||
      typeof window === 'undefined'
    ) {
      return;
    }
    const glowEl = glowRef.current;
    if (!glowEl) return;

    let rafPending = false;
    let latestX = 50;
    let latestY = 25;

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      latestX = Math.round((e.clientX / Math.max(1, window.innerWidth)) * 100);
      latestY = Math.round((e.clientY / Math.max(1, window.innerHeight)) * 100);
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        glowEl.style.setProperty('--ptr-x', `${latestX}%`);
        glowEl.style.setProperty('--ptr-y', `${latestY}%`);
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [reducedMotion, isMinimalEnv, qualityBudget.enablePointerSpotlight]);

  // Multi-Layer Canvas Engine: Nebula FBM + Perspective Engineering Grid + Topographic Flow + Aurora Ribbons + Quantum Particle Constellation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, qualityBudget.maxDpr);
    let pointerX = 0.5;
    let pointerY = 0.5;
    let pointerActive = false;
    let phase = 0;

    const nebulaCanvas =
      qualityBudget.enableNebulaClouds && !isMinimalEnv && !isSilenceEnv
        ? buildProceduralNebulaCanvas(pTuple, sTuple, tTuple, isDark)
        : null;

    const hueKeys: Array<Particle['hue']> = ['primary', 'secondary', 'tertiary'];
    const particleTarget = isMinimalEnv || isSilenceEnv ? 0 : qualityBudget.particleCount;
    const particles: Particle[] = Array.from({ length: particleTarget }, (_, idx) => ({
      x: ((idx * 193) % 1000) / 1000,
      y: ((idx * 389) % 1000) / 1000,
      vx: (((idx % 7) - 3) * 0.000042) || 0.000028,
      vy: ((((idx * 3) % 7) - 3) * 0.000038) || -0.000024,
      radius: 1.05 + (idx % 3) * 0.55,
      alpha: Math.min(0.85, (0.26 + (idx % 4) * 0.12) * lightIntensity),
      depth: (0.4 + (idx % 3) * 0.28) * depthFactor,
      hue: hueKeys[idx % hueKeys.length],
    }));

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, qualityBudget.maxDpr);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointerActive = true;
      pointerX = e.clientX / Math.max(1, width);
      pointerY = e.clientY / Math.max(1, height);
    };

    const drawNebulaBackdrop = (tPhase: number) => {
      if (!nebulaCanvas) return;
      const driftX = Math.sin(tPhase * 0.18) * width * 0.03 * depthFactor;
      const driftY = Math.cos(tPhase * 0.14) * height * 0.025 * depthFactor;
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.85 * lightIntensity);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        nebulaCanvas,
        -width * 0.06 + driftX,
        -height * 0.05 + driftY,
        width * 1.12,
        height * 1.1,
      );
      ctx.restore();
    };

    const drawPerspectiveHorizonGrid = () => {
      if (!qualityBudget.enablePerspectiveGrid) return;
      const horizonY = height * 0.56;
      const vanishX = width * 0.5 + (pointerX - 0.5) * 34;
      const bottomY = height + 20;
      const gridAlpha = isMinimalEnv
        ? isDark
          ? 0.05
          : 0.04
        : isTitaniumEnv
          ? isDark
            ? 0.065
            : 0.045
          : isDark
            ? 0.095
            : 0.065;

      ctx.save();
      ctx.strokeStyle = `rgba(${palette.gridRgb}, ${gridAlpha})`;
      ctx.lineWidth = 0.85;

      const rays = width < 768 ? 10 : 16;
      for (let i = -rays; i <= rays; i += 1) {
        const spreadX = vanishX + i * (width / 7.5);
        ctx.beginPath();
        ctx.moveTo(vanishX + i * 16, horizonY);
        ctx.lineTo(spreadX, bottomY);
        ctx.stroke();
      }

      const rows = 9;
      for (let r = 0; r <= rows; r += 1) {
        const t = r / rows;
        const y = horizonY + Math.pow(t, 2.05) * (bottomY - horizonY);
        ctx.strokeStyle = `rgba(${palette.gridRgb}, ${(gridAlpha * (0.25 + t * 0.85)).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Subtle optical coordinate reticle at pointer location in technical/grid modes
      if (isQuantumEnv && pointerActive && !reducedMotion && !isSoftwareGl) {
        const rx = pointerX * width;
        const ry = Math.max(horizonY + 12, pointerY * height);
        ctx.strokeStyle = `rgba(${primaryRgb}, ${isDark ? 0.28 : 0.16})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(rx, ry, 14, 0, Math.PI * 2);
        ctx.moveTo(rx - 22, ry);
        ctx.lineTo(rx - 8, ry);
        ctx.moveTo(rx + 8, ry);
        ctx.lineTo(rx + 22, ry);
        ctx.moveTo(rx, ry - 22);
        ctx.lineTo(rx, ry - 8);
        ctx.moveTo(rx, ry + 8);
        ctx.lineTo(rx, ry + 22);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawAuroraWaves = (tPhase: number) => {
      if (!qualityBudget.enableAuroraWaves || isMinimalEnv) return;
      const waveConfigs = [
        { rgb: primaryRgb, yRatio: 0.22, amp: 36, freq: 1.4, speed: 1, alpha: isDark ? 0.11 : 0.055 },
        { rgb: secondaryRgb, yRatio: 0.33, amp: 32, freq: 1.85, speed: -0.75, alpha: isDark ? 0.085 : 0.045 },
        { rgb: tertiaryRgb, yRatio: 0.71, amp: 28, freq: 1.25, speed: 0.55, alpha: isDark ? 0.08 : 0.04 },
      ];

      ctx.save();
      for (const w of waveConfigs) {
        const baseY = height * w.yRatio;
        ctx.strokeStyle = `rgba(${w.rgb}, ${w.alpha})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        const steps = 18;
        for (let i = 0; i <= steps; i += 1) {
          const u = i / steps;
          const x = u * width;
          const y =
            baseY +
            Math.sin(u * Math.PI * w.freq + tPhase * w.speed) * w.amp +
            Math.cos(u * Math.PI * 2.2 - tPhase * 0.5) * (w.amp * 0.35);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Soft volumetric ribbon curtain under main aurora stroke
        ctx.lineTo(width, baseY + 75);
        ctx.lineTo(0, baseY + 75);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, baseY - w.amp, 0, baseY + 75);
        grad.addColorStop(0, `rgba(${w.rgb}, ${(w.alpha * 0.42).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${w.rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
    };

    const drawTopographicField = (tPhase: number) => {
      if (!qualityBudget.enableTopographicField || isMinimalEnv) return;
      const contours = 5;
      const baseAlpha = isDark ? 0.085 : 0.05;
      ctx.save();
      ctx.lineWidth = 1.05;

      for (let c = 0; c < contours; c += 1) {
        const yBase = height * (0.44 + c * 0.09);
        const rgb = c % 2 === 0 ? primaryRgb : secondaryRgb;
        ctx.strokeStyle = `rgba(${rgb}, ${(baseAlpha * (1 - c * 0.12)).toFixed(3)})`;
        ctx.beginPath();
        const segs = width < 768 ? 14 : 24;
        for (let i = 0; i <= segs; i += 1) {
          const u = i / segs;
          const x = u * width;
          const ridge =
            Math.sin(u * Math.PI * 3.1 + tPhase * 0.45 + c * 0.7) * 16 +
            Math.cos(u * Math.PI * 5.4 - tPhase * 0.32 + c * 1.1) * 7 +
            (pointerY - 0.5) * 12 * (1 - c * 0.15);
          const y = yBase + ridge;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawFrame = (advance: boolean) => {
      ctx.clearRect(0, 0, width, height);
      if (isSilenceEnv) {
        return;
      }
      if (advance) {
        const baseStep = focusMode
          ? 0.0045
          : workspaceMode === 'spatial'
            ? 0.017
            : workspaceMode === 'executive'
              ? 0.009
              : 0.014;
        phase += baseStep * speedFactor;
      }

      if (isMinimalEnv) {
        drawPerspectiveHorizonGrid();
        return;
      }

      if (!isQuantumEnv && !isTitaniumEnv) {
        drawNebulaBackdrop(phase);
      }
      if (isQuantumEnv || isTitaniumEnv || isNebulaEnv) {
        drawPerspectiveHorizonGrid();
      }
      if (isQuantumEnv || isCosmosEnv) {
        drawTopographicField(phase);
      }
      if (isAuroraEnv || isNebulaEnv) {
        drawAuroraWaves(phase);
      }

      if (particles.length === 0) return;

      const pxOffset = qualityBudget.enablePointerSpotlight ? (pointerX - 0.5) * 18 * depthFactor : 0;
      const pyOffset = qualityBudget.enablePointerSpotlight ? (pointerY - 0.5) * 14 * depthFactor : 0;
      const screenCoords: Array<{ sx: number; sy: number; p: Particle }> = [];

      for (const p of particles) {
        if (advance) {
          const speedMult = (focusMode ? 0.35 : 1) * speedFactor;
          p.x += p.vx * speedMult;
          p.y += p.vy * speedMult;
          if (pointerActive && qualityBudget.resolvedQuality !== 'low_power') {
            const dx = p.x - pointerX;
            const dy = p.y - pointerY;
            const distSq = dx * dx + dy * dy;
            if (distSq > 0.0004 && distSq < 0.025) {
              const dist = Math.sqrt(distSq);
              p.x += (dx / dist) * 0.00035;
              p.y += (dy / dist) * 0.00035;
            }
          }
          if (p.x < -0.02) p.x = 1.02;
          if (p.x > 1.02) p.x = -0.02;
          if (p.y < -0.02) p.y = 1.02;
          if (p.y > 1.02) p.y = -0.02;
        }
        const sx = p.x * width + pxOffset * p.depth;
        const sy = p.y * height + pyOffset * p.depth;
        screenCoords.push({ sx, sy, p });
      }

      const maxLinkDist = width < 768 ? 95 : 145;
      const maxLinkSq = maxLinkDist * maxLinkDist;
      ctx.lineWidth = 0.85;

      for (let i = 0; i < screenCoords.length; i += 1) {
        const a = screenCoords[i];
        for (let j = i + 1; j < screenCoords.length; j += 1) {
          const b = screenCoords[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          const dSq = dx * dx + dy * dy;
          if (dSq < maxLinkSq) {
            const ratio = 1 - Math.sqrt(dSq) / maxLinkDist;
            ctx.strokeStyle = `rgba(${primaryRgb}, ${(ratio * (isDark ? 0.16 : 0.1)).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();

            if (qualityBudget.resolvedQuality !== 'low_power' && (i + j) % 8 === 0 && ratio > 0.35) {
              const pulseU = (phase * 0.42 + i * 0.17) % 1;
              const px = a.sx + (b.sx - a.sx) * pulseU;
              const py = a.sy + (b.sy - a.sy) * pulseU;
              ctx.fillStyle = `rgba(${primaryRgb}, ${(ratio * (isDark ? 0.58 : 0.35)).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(px, py, 1.4, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      for (const { sx, sy, p } of screenCoords) {
        const rgb =
          p.hue === 'primary'
            ? primaryRgb
            : p.hue === 'tertiary'
              ? tertiaryRgb
              : secondaryRgb;

        ctx.fillStyle = `rgba(${rgb}, ${(isDark ? p.alpha : p.alpha * 0.58).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (reducedMotion || isSoftwareGl || qualityBudget.targetFps === 0) {
      drawFrame(false);
      window.addEventListener('resize', resize);
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    const minFrameMs = Math.max(20, Math.round(1000 / qualityBudget.targetFps));
    let lastTime = performance.now();
    let isRunning = !document.hidden;

    const tick = (now: number) => {
      if (!isRunning || document.hidden) {
        animId = 0;
        return;
      }
      if (now - lastTime >= minFrameMs) {
        lastTime = now;
        drawFrame(true);
      }
      animId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        isRunning = false;
        if (animId) {
          cancelAnimationFrame(animId);
          animId = 0;
        }
      } else {
        isRunning = true;
        lastTime = performance.now();
        if (!animId) {
          animId = requestAnimationFrame(tick);
        }
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    drawFrame(false);
    if (isRunning) {
      animId = requestAnimationFrame(tick);
    }

    return () => {
      isRunning = false;
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [
    isDark,
    isSilenceEnv,
    isMinimalEnv,
    isTitaniumEnv,
    isAuroraEnv,
    isCosmosEnv,
    isNebulaEnv,
    isQuantumEnv,
    environment,
    lightIntensity,
    speedFactor,
    depthFactor,
    reducedMotion,
    palette.gridRgb,
    primaryRgb,
    secondaryRgb,
    tertiaryRgb,
    pTuple,
    sTuple,
    tTuple,
    qualityBudget,
    isSoftwareGl,
    focusMode,
    workspaceMode,
  ]);

  const atmosphereOpacityClass =
    isSilenceEnv || focusMode
      ? isDark
        ? 'opacity-35'
        : 'opacity-25'
      : workspaceMode === 'executive'
        ? isDark
          ? 'opacity-70'
          : 'opacity-55'
        : isDark
          ? 'opacity-100'
          : 'opacity-75';

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-0 pointer-events-none overflow-hidden select-none transition-opacity duration-500 ${
        focusMode || isSilenceEnv ? 'opacity-65' : 'opacity-100'
      }`}
    >
      {/* Layer A: Adaptive Atmospheric Aurora Illumination */}
      {!isMinimalEnv && !isSilenceEnv && (
        <div
          className={`absolute -inset-24 ${
            isSoftwareGl || reducedMotion || focusMode ? '' : 'tn-aurora-layer'
          } transition-opacity duration-500 ${atmosphereOpacityClass}`}
          style={{
            background: isDark
              ? `radial-gradient(48% 40% at 20% 15%, rgba(${secondaryRgb}, ${(0.17 * lightIntensity).toFixed(3)}), transparent 70%), radial-gradient(42% 36% at 80% 22%, rgba(${primaryRgb}, ${(0.13 * lightIntensity).toFixed(3)}), transparent 72%), radial-gradient(44% 38% at 52% 84%, rgba(${tertiaryRgb}, ${(0.12 * lightIntensity).toFixed(3)}), transparent 75%)`
              : `radial-gradient(48% 40% at 18% 15%, rgba(${secondaryRgb}, ${(0.085 * lightIntensity).toFixed(3)}), transparent 72%), radial-gradient(42% 36% at 84% 20%, rgba(${primaryRgb}, ${(0.07 * lightIntensity).toFixed(3)}), transparent 75%), radial-gradient(40% 36% at 50% 88%, rgba(${tertiaryRgb}, ${(0.045 * lightIntensity).toFixed(3)}), transparent 75%)`,
          }}
        />
      )}

      {/* Layer B: Cursor-Responsive Ambient Spotlight */}
      {!isMinimalEnv && !isSilenceEnv && !focusMode && qualityBudget.enablePointerSpotlight && (
        <div
          ref={glowRef}
          className="absolute inset-0 transition-opacity duration-300"
          style={
            {
              '--ptr-x': '55%',
              '--ptr-y': '22%',
              background: isDark
                ? `radial-gradient(540px circle at var(--ptr-x) var(--ptr-y), rgba(${primaryRgb}, ${(0.08 * lightIntensity).toFixed(3)}), transparent 70%)`
                : `radial-gradient(540px circle at var(--ptr-x) var(--ptr-y), rgba(${secondaryRgb}, ${(0.045 * lightIntensity).toFixed(3)}), transparent 70%)`,
            } as React.CSSProperties
          }
        />
      )}

      {/* Subtle vertical scanning beam (dark mode, balanced/full profiles only) */}
      {isDark && !isMinimalEnv && !isSilenceEnv && !focusMode && !reducedMotion && !isSoftwareGl && qualityBudget.enableScanSweep && (
        <div
          className="absolute inset-x-0 h-36 tn-scan-line"
          style={{
            background: `linear-gradient(180deg, transparent 0%, rgba(${primaryRgb}, 0.045) 50%, transparent 100%)`,
          }}
        />
      )}

      {/* Layer C + D: Procedural Nebula + Perspective Horizon Grid + Topographic Flow + Aurora Ribbons + Quantum Particles */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
