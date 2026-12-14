export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass?: number;
}

export interface Spring1DState {
  value: number;
  velocity: number;
}

export interface SpringVec3State {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export const GALAXY_POSITION_SPRING: SpringConfig = {
  stiffness: 155,
  damping: 18,
  mass: 1,
};

export const GALAXY_SCALE_SPRING: SpringConfig = {
  stiffness: 240,
  damping: 20,
  mass: 1,
};

export const TRUST_GRAPH_SPRING: SpringConfig = {
  stiffness: 185,
  damping: 19,
  mass: 1,
};

const MAX_DT_SEC = 0.05;
const SUBSTEP_SEC = 1 / 120;
const POS_EPSILON = 0.0015;
const VEL_EPSILON = 0.0025;

export function hashPhaseOffset(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (hash >>> 0) / 0xffffffff;
  return normalized * Math.PI * 2;
}

export function stepSpring1D(
  state: Spring1DState,
  target: number,
  dtSec: number,
  config: SpringConfig = GALAXY_SCALE_SPRING,
  reducedMotion = false,
): Spring1DState & { settled: boolean } {
  if (!Number.isFinite(target)) {
    return { value: state.value, velocity: 0, settled: true };
  }
  if (reducedMotion) {
    return { value: target, velocity: 0, settled: true };
  }

  let value = Number.isFinite(state.value) ? state.value : target;
  let velocity = Number.isFinite(state.velocity) ? state.velocity : 0;
  const clampedDt = Math.min(MAX_DT_SEC, Math.max(0.001, Number.isFinite(dtSec) ? dtSec : 0.016));
  const mass = Math.max(0.1, config.mass ?? 1);
  const k = Math.max(1, config.stiffness);
  const c = Math.max(0.5, config.damping);

  let remaining = clampedDt;
  while (remaining > 1e-6) {
    const h = Math.min(SUBSTEP_SEC, remaining);
    const force = -k * (value - target) - c * velocity;
    const accel = force / mass;
    velocity += accel * h;
    value += velocity * h;
    remaining -= h;
  }

  if (Math.abs(value - target) < POS_EPSILON && Math.abs(velocity) < VEL_EPSILON) {
    return { value: target, velocity: 0, settled: true };
  }

  return { value, velocity, settled: false };
}

export function stepSpringVec3(
  state: SpringVec3State,
  target: { x: number; y: number; z: number },
  dtSec: number,
  config: SpringConfig = GALAXY_POSITION_SPRING,
  reducedMotion = false,
): SpringVec3State & { settled: boolean } {
  const sx = stepSpring1D({ value: state.x, velocity: state.vx }, target.x, dtSec, config, reducedMotion);
  const sy = stepSpring1D({ value: state.y, velocity: state.vy }, target.y, dtSec, config, reducedMotion);
  const sz = stepSpring1D({ value: state.z, velocity: state.vz }, target.z, dtSec, config, reducedMotion);

  return {
    x: sx.value,
    y: sy.value,
    z: sz.value,
    vx: sx.velocity,
    vy: sy.velocity,
    vz: sz.velocity,
    settled: sx.settled && sy.settled && sz.settled,
  };
}

export function computePulseWave(
  timeSec: number,
  phaseOffset: number,
  speedHz = 0.72,
  reducedMotion = false,
): number {
  if (reducedMotion || !Number.isFinite(timeSec)) return 0.5;
  const wave = 0.5 + 0.5 * Math.sin(timeSec * speedHz * Math.PI * 2 + phaseOffset);
  return Math.max(0, Math.min(1, wave));
}

export interface NodePulseOptions {
  baseScale: number;
  isSelected?: boolean;
  isHovered?: boolean;
  isPathNode?: boolean;
  isRiskNode?: boolean;
  isVerifiedNode?: boolean;
  timeSec: number;
  phaseOffset: number;
  reducedMotion?: boolean;
}

export function computeNodePulseScale(options: NodePulseOptions): number {
  const {
    baseScale,
    isSelected = false,
    isHovered = false,
    isPathNode = false,
    isRiskNode = false,
    timeSec,
    phaseOffset,
    reducedMotion = false,
  } = options;

  if (reducedMotion) return baseScale;

  const wave = computePulseWave(
    timeSec,
    phaseOffset,
    isRiskNode ? 0.95 : isSelected || isHovered ? 0.8 : 0.45,
    false,
  );
  const centered = wave * 2 - 1; // [-1, 1]

  let amplitude = 0.014;
  if (isSelected) amplitude = 0.045;
  else if (isHovered) amplitude = 0.04;
  else if (isPathNode) amplitude = 0.036;
  else if (isRiskNode) amplitude = 0.042;

  return Math.max(0.2, baseScale * (1 + centered * amplitude));
}

export interface HaloPulseVisuals {
  haloScale: number;
  haloOpacity: number;
  emissiveIntensity: number;
}

export function computeHaloPulseVisuals(options: {
  isSelected?: boolean;
  isHovered?: boolean;
  isPathNode?: boolean;
  isRiskNode?: boolean;
  isVerifiedNode?: boolean;
  isNeighbor?: boolean;
  timeSec: number;
  phaseOffset: number;
  reducedMotion?: boolean;
}): HaloPulseVisuals {
  const {
    isSelected = false,
    isHovered = false,
    isPathNode = false,
    isRiskNode = false,
    isVerifiedNode = false,
    isNeighbor = true,
    timeSec,
    phaseOffset,
    reducedMotion = false,
  } = options;

  const speedHz = isRiskNode ? 0.95 : isSelected || isPathNode ? 0.78 : 0.46;
  const wave = computePulseWave(timeSec, phaseOffset, speedHz, reducedMotion);

  if (isSelected) {
    return {
      haloScale: 1.12 + wave * 0.28,
      haloOpacity: 0.56 + wave * 0.34,
      emissiveIntensity: 0.78 + wave * 0.26,
    };
  }
  if (isHovered) {
    return {
      haloScale: 1.08 + wave * 0.22,
      haloOpacity: 0.48 + wave * 0.32,
      emissiveIntensity: 0.62 + wave * 0.22,
    };
  }
  if (isPathNode) {
    return {
      haloScale: 1.1 + wave * 0.24,
      haloOpacity: 0.55 + wave * 0.35,
      emissiveIntensity: 0.68 + wave * 0.24,
    };
  }
  if (isRiskNode) {
    return {
      haloScale: 1.04 + wave * 0.26,
      haloOpacity: 0.34 + wave * 0.38,
      emissiveIntensity: 0.36 + wave * 0.26,
    };
  }
  if (isVerifiedNode) {
    return {
      haloScale: 1.0 + wave * 0.14,
      haloOpacity: 0.28 + wave * 0.2,
      emissiveIntensity: 0.24 + wave * 0.12,
    };
  }
  if (!isNeighbor) {
    return {
      haloScale: 0.96,
      haloOpacity: 0.14,
      emissiveIntensity: 0.08,
    };
  }

  return {
    haloScale: 1.0 + wave * 0.1,
    haloOpacity: 0.24 + wave * 0.16,
    emissiveIntensity: 0.2 + wave * 0.1,
  };
}

export function computeTrustNodeSpringTarget(options: {
  baseX: number;
  baseY: number;
  nodeId: string;
  focusNodeId: string | null;
  focusNodeBasePos: { x: number; y: number } | null;
  isNeighbor: boolean;
  isHovered: boolean;
  reducedMotion?: boolean;
}): { x: number; y: number } {
  const {
    baseX,
    baseY,
    nodeId,
    focusNodeId,
    focusNodeBasePos,
    isNeighbor,
    isHovered,
    reducedMotion = false,
  } = options;

  if (reducedMotion) {
    return { x: baseX, y: baseY };
  }

  let targetX = baseX;
  let targetY = baseY;

  if (focusNodeId && nodeId === focusNodeId) {
    targetY -= 4;
  } else if (isHovered) {
    targetY -= 3.5;
  }

  if (focusNodeId && focusNodeBasePos && nodeId !== focusNodeId && isNeighbor) {
    const dx = focusNodeBasePos.x - baseX;
    const dy = focusNodeBasePos.y - baseY;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      const pull = Math.min(7.5, dist * 0.045);
      targetX += (dx / dist) * pull;
      targetY += (dy / dist) * pull;
    }
  }

  return { x: targetX, y: targetY };
}
