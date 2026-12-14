export const ARENA_WIDTH = 1200;
export const ARENA_HEIGHT = 800;
export const PARTICLE_POOL_SIZE = 120;
export const MAX_WAVE = 5;

export type GameModeState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';

export type EnemyArchetype = 'swarmer' | 'sniper' | 'rammer' | 'boss';

export type SoundEventType =
  | 'shoot'
  | 'dash'
  | 'hit'
  | 'explosion'
  | 'pickup'
  | 'telegraph'
  | 'hurt'
  | 'wave_clear'
  | 'victory'
  | 'game_over';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  ghostHp: number;
  invulnTimer: number;
  fireCooldown: number;
  fireBufferTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashActiveTimer: number;
  dashBufferTimer: number;
  recoilScaleX: number;
  recoilScaleY: number;
  distanceTraveled: number;
  damageTaken: number;
}

export interface Projectile {
  id: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
}

export interface EnemyEntity {
  id: number;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  phase: number;
  hitFlashTimer: number;
  attackPhase: 'approach' | 'windup' | 'active' | 'recover';
  attackTimer: number;
  aimX: number;
  aimY: number;
  scoreValue: number;
}

export interface KoGhost {
  x: number;
  y: number;
  radius: number;
  archetype: EnemyArchetype;
  timer: number;
  maxTimer: number;
  spin: number;
}

export interface PickupOrb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  kind: 'shield' | 'overcharge';
}

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface GameInputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  fireHeld: boolean;
  fireJustPressed: boolean;
  dashJustPressed: boolean;
  aimX: number | null;
  aimY: number | null;
}

export interface RunSnapshot {
  score: number;
  bestScore: number;
  wave: number;
  elapsedSec: number;
  kills: number;
  damageTaken: number;
  bossHpRemaining: number;
}

export interface SentinelGameState {
  mode: GameModeState;
  score: number;
  bestScore: number;
  combo: number;
  comboTimer: number;
  wave: number;
  waveBannerTimer: number;
  elapsedSec: number;
  kills: number;
  hitstopTimer: number;
  trauma: number;
  defeatDelayTimer: number;
  nextId: number;
  spawnQueue: EnemyArchetype[];
  spawnCooldown: number;
  player: PlayerState;
  projectiles: Projectile[];
  enemies: EnemyEntity[];
  koGhosts: KoGhost[];
  pickups: PickupOrb[];
  particles: ParticleSlot[];
  particleCursor: number;
  soundQueue: SoundEventType[];
  endSnapshot: RunSnapshot | null;
  rngState: number;
}

function nextRand(state: SentinelGameState): number {
  // Deterministic Mulberry32 PRNG step for repeatable physics tests
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rngState ^ (state.rngState >>> 15), 1 | state.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function createParticlePool(): ParticleSlot[] {
  const pool: ParticleSlot[] = [];
  for (let i = 0; i < PARTICLE_POOL_SIZE; i += 1) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 2,
      color: '#38bdf8',
    });
  }
  return pool;
}

export function spawnParticles(
  state: SentinelGameState,
  x: number,
  y: number,
  count: number,
  speedMin: number,
  speedMax: number,
  color: string,
  size = 3,
): void {
  for (let i = 0; i < count; i += 1) {
    const slot = state.particles[state.particleCursor];
    state.particleCursor = (state.particleCursor + 1) % PARTICLE_POOL_SIZE;
    const angle = nextRand(state) * Math.PI * 2;
    const speed = speedMin + nextRand(state) * (speedMax - speedMin);
    const maxLife = 0.22 + nextRand(state) * 0.34;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = Math.cos(angle) * speed;
    slot.vy = Math.sin(angle) * speed;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.size = size;
    slot.color = color;
  }
}

export function buildWaveQueue(wave: number): EnemyArchetype[] {
  if (wave === 1) {
    return ['swarmer', 'swarmer', 'swarmer', 'sniper', 'swarmer', 'swarmer'];
  }
  if (wave === 2) {
    return ['swarmer', 'sniper', 'swarmer', 'rammer', 'swarmer', 'sniper', 'swarmer'];
  }
  if (wave === 3) {
    return ['swarmer', 'rammer', 'sniper', 'swarmer', 'rammer', 'sniper', 'swarmer', 'swarmer'];
  }
  if (wave === 4) {
    return ['rammer', 'sniper', 'swarmer', 'swarmer', 'rammer', 'sniper', 'rammer', 'sniper', 'swarmer'];
  }
  return ['boss', 'swarmer', 'sniper', 'rammer', 'swarmer', 'sniper'];
}

export function createInitialGameState(
  bestScore = 0,
  mode: GameModeState = 'TITLE_MENU',
  seed = 1337,
): SentinelGameState {
  const state: SentinelGameState = {
    mode,
    score: 0,
    bestScore,
    combo: 1,
    comboTimer: 0,
    wave: 1,
    waveBannerTimer: 1.8,
    elapsedSec: 0,
    kills: 0,
    hitstopTimer: 0,
    trauma: 0,
    defeatDelayTimer: 0,
    nextId: 1,
    spawnQueue: buildWaveQueue(1),
    spawnCooldown: 1.2, // Gentle opening 1.2s clear runway
    player: {
      x: ARENA_WIDTH * 0.5,
      y: ARENA_HEIGHT * 0.5,
      vx: 0,
      vy: 0,
      radius: 17,
      aimAngle: -Math.PI / 2,
      hp: 5,
      maxHp: 5,
      ghostHp: 5,
      invulnTimer: 0,
      fireCooldown: 0,
      fireBufferTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: 1.5,
      dashActiveTimer: 0,
      dashBufferTimer: 0,
      recoilScaleX: 1,
      recoilScaleY: 1,
      distanceTraveled: 0,
      damageTaken: 0,
    },
    projectiles: [],
    enemies: [],
    koGhosts: [],
    pickups: [],
    particles: createParticlePool(),
    particleCursor: 0,
    soundQueue: [],
    endSnapshot: null,
    rngState: seed,
  };
  return state;
}

export function startNewRun(state: SentinelGameState): SentinelGameState {
  const fresh = createInitialGameState(Math.max(state.bestScore, state.score), 'PLAYING', state.rngState + 17);
  return fresh;
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: ARENA_WIDTH * 0.5, y: ARENA_HEIGHT * 0.5 };
  }
  const scale = Math.min(rect.width / ARENA_WIDTH, rect.height / ARENA_HEIGHT);
  const drawW = ARENA_WIDTH * scale;
  const drawH = ARENA_HEIGHT * scale;
  const offsetX = rect.left + (rect.width - drawW) * 0.5;
  const offsetY = rect.top + (rect.height - drawH) * 0.5;
  return {
    x: Math.max(0, Math.min(ARENA_WIDTH, (clientX - offsetX) / scale)),
    y: Math.max(0, Math.min(ARENA_HEIGHT, (clientY - offsetY) / scale)),
  };
}

function spawnEnemyOutsidePlayerRange(state: SentinelGameState, archetype: EnemyArchetype): void {
  const edge = Math.floor(nextRand(state) * 4);
  let x = 80;
  let y = 80;
  if (edge === 0) {
    x = 60 + nextRand(state) * (ARENA_WIDTH - 120);
    y = 44;
  } else if (edge === 1) {
    x = ARENA_WIDTH - 44;
    y = 60 + nextRand(state) * (ARENA_HEIGHT - 120);
  } else if (edge === 2) {
    x = 60 + nextRand(state) * (ARENA_WIDTH - 120);
    y = ARENA_HEIGHT - 44;
  } else {
    x = 44;
    y = 60 + nextRand(state) * (ARENA_HEIGHT - 120);
  }

  // Ensure safe spawn spacing away from player (> 220px)
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  if (Math.hypot(dx, dy) < 220) {
    x = state.player.x < ARENA_WIDTH * 0.5 ? ARENA_WIDTH - 70 : 70;
    y = state.player.y < ARENA_HEIGHT * 0.5 ? ARENA_HEIGHT - 70 : 70;
  }

  const maxHp =
    archetype === 'boss'
      ? 18
      : archetype === 'rammer'
        ? 3
        : archetype === 'sniper'
          ? 2
          : 1;

  const radius =
    archetype === 'boss'
      ? 36
      : archetype === 'rammer'
        ? 21
        : archetype === 'sniper'
          ? 16
          : 14;

  const scoreValue =
    archetype === 'boss'
      ? 1500
      : archetype === 'rammer'
        ? 240
        : archetype === 'sniper'
          ? 180
          : 100;

  state.enemies.push({
    id: state.nextId++,
    archetype,
    x,
    y,
    vx: 0,
    vy: 0,
    radius,
    hp: maxHp,
    maxHp,
    phase: nextRand(state) * Math.PI * 2,
    hitFlashTimer: 0,
    attackPhase: 'approach',
    attackTimer: 1.0 + nextRand(state) * 0.9,
    aimX: state.player.x,
    aimY: state.player.y,
    scoreValue,
  });
}

function captureSnapshot(state: SentinelGameState): RunSnapshot {
  const boss = state.enemies.find((e) => e.archetype === 'boss');
  return {
    score: Math.round(state.score),
    bestScore: Math.round(Math.max(state.bestScore, state.score)),
    wave: state.wave,
    elapsedSec: Math.round(state.elapsedSec),
    kills: state.kills,
    damageTaken: state.player.damageTaken,
    bossHpRemaining: boss ? boss.hp : state.wave < MAX_WAVE ? 18 : 0,
  };
}

function damagePlayer(state: SentinelGameState, knockX: number, knockY: number): void {
  const p = state.player;
  if (p.invulnTimer > 0 || p.dashActiveTimer > 0 || state.defeatDelayTimer > 0) return;

  p.hp = Math.max(0, p.hp - 1);
  p.damageTaken += 1;
  p.invulnTimer = 0.85;
  p.recoilScaleX = 1.24;
  p.recoilScaleY = 0.78;
  p.vx += knockX * 320;
  p.vy += knockY * 320;
  state.combo = 1;
  state.comboTimer = 0;
  state.hitstopTimer = 0.055;
  state.trauma = Math.min(1, state.trauma + 0.55);
  state.soundQueue.push('hurt');
  spawnParticles(state, p.x, p.y, 18, 90, 290, '#f87171', 3.4);

  if (p.hp <= 0) {
    state.defeatDelayTimer = 0.45;
  }
}

export function stepSentinelGame(
  state: SentinelGameState,
  rawDt: number,
  input: GameInputState,
): void {
  const dt = Math.max(0, Math.min(rawDt, 0.05));
  state.soundQueue.length = 0;

  if (state.mode !== 'PLAYING') {
    return;
  }

  // Real-time visual decays (shake, flashes, particles, ghosts continue during hitstop)
  state.trauma = Math.max(0, state.trauma - dt * 1.9);
  state.player.ghostHp += (state.player.hp - state.player.ghostHp) * Math.min(1, dt * 4.2);

  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const pt = state.particles[i];
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) {
      pt.active = false;
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.94;
    pt.vy *= 0.94;
  }

  for (let i = state.koGhosts.length - 1; i >= 0; i -= 1) {
    state.koGhosts[i].timer -= dt;
    state.koGhosts[i].spin += dt * 7;
    if (state.koGhosts[i].timer <= 0) {
      state.koGhosts.splice(i, 1);
    }
  }

  if (state.defeatDelayTimer > 0) {
    state.defeatDelayTimer -= dt;
    if (state.defeatDelayTimer <= 0) {
      state.mode = 'GAME_OVER';
      state.bestScore = Math.max(state.bestScore, state.score);
      state.endSnapshot = captureSnapshot(state);
      state.soundQueue.push('game_over');
    }
    return;
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  state.elapsedSec += dt;
  state.waveBannerTimer = Math.max(0, state.waveBannerTimer - dt);
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) state.combo = 1;
  }

  const p = state.player;
  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.fireCooldown = Math.max(0, p.fireCooldown - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.dashActiveTimer = Math.max(0, p.dashActiveTimer - dt);
  p.fireBufferTimer = input.fireJustPressed
    ? 0.12
    : Math.max(0, p.fireBufferTimer - dt);
  p.dashBufferTimer = input.dashJustPressed
    ? 0.12
    : Math.max(0, p.dashBufferTimer - dt);
  p.recoilScaleX += (1 - p.recoilScaleX) * Math.min(1, dt * 16);
  p.recoilScaleY += (1 - p.recoilScaleY) * Math.min(1, dt * 16);

  // Movement input
  let moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let moveY = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const moveMag = Math.hypot(moveX, moveY);
  if (moveMag > 0) {
    moveX /= moveMag;
    moveY /= moveMag;
  }

  if (p.dashBufferTimer > 0 && p.dashCooldown <= 0) {
    p.dashBufferTimer = 0;
    p.dashCooldown = p.dashMaxCooldown;
    p.dashActiveTimer = 0.18;
    p.recoilScaleX = 1.26;
    p.recoilScaleY = 0.78;
    const dashDirX = moveMag > 0 ? moveX : Math.cos(p.aimAngle);
    const dashDirY = moveMag > 0 ? moveY : Math.sin(p.aimAngle);
    p.vx = dashDirX * 760;
    p.vy = dashDirY * 760;
    state.soundQueue.push('dash');
    spawnParticles(state, p.x, p.y, 12, 60, 220, '#35dfff', 2.8);
  }

  const accel = p.dashActiveTimer > 0 ? 450 : 1950;
  p.vx += moveX * accel * dt;
  p.vy += moveY * accel * dt;

  const drag = p.dashActiveTimer > 0 ? 0.96 : 0.87;
  p.vx *= Math.pow(drag, dt * 60);
  p.vy *= Math.pow(drag, dt * 60);

  const prevX = p.x;
  const prevY = p.y;
  p.x = Math.max(p.radius + 14, Math.min(ARENA_WIDTH - p.radius - 14, p.x + p.vx * dt));
  p.y = Math.max(p.radius + 14, Math.min(ARENA_HEIGHT - p.radius - 14, p.y + p.vy * dt));
  p.distanceTraveled += Math.hypot(p.x - prevX, p.y - prevY);

  // Aim direction: pointer if provided, else nearest enemy or movement vector
  if (input.aimX !== null && input.aimY !== null) {
    p.aimAngle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  } else if (state.enemies.length > 0) {
    let bestEnemy = state.enemies[0];
    let bestDist = Infinity;
    for (const e of state.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        bestEnemy = e;
      }
    }
    p.aimAngle = Math.atan2(bestEnemy.y - p.y, bestEnemy.x - p.x);
  } else if (moveMag > 0) {
    p.aimAngle = Math.atan2(moveY, moveX);
  }

  // Player pulse fire (supports buffered single tap or held burst)
  if ((p.fireBufferTimer > 0 || input.fireHeld) && p.fireCooldown <= 0) {
    p.fireBufferTimer = 0;
    p.fireCooldown = 0.145;
    p.recoilScaleX = 0.86;
    p.recoilScaleY = 1.15;
    const speed = 780;
    const cos = Math.cos(p.aimAngle);
    const sin = Math.sin(p.aimAngle);
    state.projectiles.push({
      id: state.nextId++,
      fromPlayer: true,
      x: p.x + cos * 20,
      y: p.y + sin * 20,
      vx: cos * speed,
      vy: sin * speed,
      radius: 5,
      damage: 1,
      life: 1.5,
      color: '#35dfff',
    });
    state.soundQueue.push('shoot');
    spawnParticles(state, p.x + cos * 18, p.y + sin * 18, 4, 50, 140, '#7dd3fc', 2);
  }

  // Wave spawning logic
  if (state.spawnQueue.length > 0) {
    state.spawnCooldown -= dt;
    if (state.spawnCooldown <= 0 && state.enemies.length < 7) {
      const nextType = state.spawnQueue.shift()!;
      spawnEnemyOutsidePlayerRange(state, nextType);
      state.spawnCooldown = Math.max(0.65, 1.55 - state.wave * 0.16);
    }
  } else if (state.enemies.length === 0) {
    if (state.wave >= MAX_WAVE) {
      state.mode = 'VICTORY';
      state.bestScore = Math.max(state.bestScore, state.score);
      state.endSnapshot = captureSnapshot(state);
      state.soundQueue.push('victory');
      return;
    }
    state.wave += 1;
    state.waveBannerTimer = 2.0;
    state.spawnQueue = buildWaveQueue(state.wave);
    state.spawnCooldown = 1.1;
    state.score += 250;
    state.soundQueue.push('wave_clear');
  }

  // Count active telegraphed attackers to respect crowd attack token cap
  const maxAttackTokens = state.wave >= MAX_WAVE ? 3 : 2;
  let activeTelegraphs = state.enemies.filter(
    (e) => e.attackPhase === 'windup' || e.attackPhase === 'active',
  ).length;

  const speedScale = 1 + (state.wave - 1) * 0.08;

  // Step Enemies (3+ genuinely distinct movement/decision policies)
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const e = state.enemies[i];
    e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
    e.phase += dt * 3.8;

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    if (e.archetype === 'swarmer') {
      // Policy 1: Vector Swarmer — agile sinusoidal flanking weave
      const perpX = -ny;
      const perpY = nx;
      const weave = Math.sin(e.phase * 1.4) * 0.65;
      const spd = 165 * speedScale;
      e.vx = (nx + perpX * weave) * spd;
      e.vy = (ny + perpY * weave) * spd;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    } else if (e.archetype === 'sniper') {
      // Policy 2: Orbit Sniper — maintains mid-range 270-340px orbit + 0.65s laser windup telegraph
      const desiredDist = 300;
      const radialPush = dist < desiredDist - 35 ? -1 : dist > desiredDist + 35 ? 1 : 0;
      const tangentX = -ny;
      const tangentY = nx;
      if (e.attackPhase === 'approach') {
        e.vx = (nx * radialPush * 0.7 + tangentX * 0.85) * 125 * speedScale;
        e.vy = (ny * radialPush * 0.7 + tangentY * 0.85) * 125 * speedScale;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0 && activeTelegraphs < maxAttackTokens) {
          e.attackPhase = 'windup';
          e.attackTimer = 0.65; // Visible sight-line windup telegraph
          e.aimX = p.x;
          e.aimY = p.y;
          activeTelegraphs += 1;
          state.soundQueue.push('telegraph');
        }
      } else if (e.attackPhase === 'windup') {
        e.aimX += (p.x - e.aimX) * Math.min(1, dt * 3);
        e.aimY += (p.y - e.aimY) * Math.min(1, dt * 3);
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          const adx = e.aimX - e.x;
          const ady = e.aimY - e.y;
          const adist = Math.hypot(adx, ady) || 1;
          state.projectiles.push({
            id: state.nextId++,
            fromPlayer: false,
            x: e.x,
            y: e.y,
            vx: (adx / adist) * 410,
            vy: (ady / adist) * 410,
            radius: 6,
            damage: 1,
            life: 2.6,
            color: '#fbbf24',
          });
          e.attackPhase = 'recover';
          e.attackTimer = 1.4;
        }
      } else {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackPhase = 'approach';
          e.attackTimer = 1.6;
        }
      }
    } else if (e.archetype === 'rammer') {
      // Policy 3: Barrier Rammer — closes in slowly, telegraphs crimson charge cone, then dashes fast
      if (e.attackPhase === 'approach') {
        e.vx = nx * 95 * speedScale;
        e.vy = ny * 95 * speedScale;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0 && dist < 440 && activeTelegraphs < maxAttackTokens) {
          e.attackPhase = 'windup';
          e.attackTimer = 0.55;
          e.aimX = nx;
          e.aimY = ny;
          activeTelegraphs += 1;
          state.soundQueue.push('telegraph');
        }
      } else if (e.attackPhase === 'windup') {
        e.vx = 0;
        e.vy = 0;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackPhase = 'active';
          e.attackTimer = 0.42;
          e.vx = e.aimX * 480;
          e.vy = e.aimY * 480;
        }
      } else if (e.attackPhase === 'active') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackPhase = 'recover';
          e.attackTimer = 1.1;
        }
      } else {
        e.vx *= 0.88;
        e.vy *= 0.88;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackPhase = 'approach';
          e.attackTimer = 1.4;
        }
      }
    } else {
      // Policy 4: Wave 5 Omega Dreadnought Boss — figure-eight patrol + telegraphed 6-way radial burst
      const targetX = ARENA_WIDTH * 0.5 + Math.cos(state.elapsedSec * 0.7) * 280;
      const targetY = 180 + Math.sin(state.elapsedSec * 1.4) * 90;
      e.x += (targetX - e.x) * Math.min(1, dt * 1.6);
      e.y += (targetY - e.y) * Math.min(1, dt * 1.6);

      if (e.attackPhase === 'approach') {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackPhase = 'windup';
          e.attackTimer = 0.7;
          state.soundQueue.push('telegraph');
        }
      } else if (e.attackPhase === 'windup') {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          const baseAngle = Math.atan2(p.y - e.y, p.x - e.x);
          const count = 7;
          for (let b = 0; b < count; b += 1) {
            const ang = baseAngle + (b - (count - 1) / 2) * 0.24;
            state.projectiles.push({
              id: state.nextId++,
              fromPlayer: false,
              x: e.x,
              y: e.y,
              vx: Math.cos(ang) * 320,
              vy: Math.sin(ang) * 320,
              radius: 7,
              damage: 1,
              life: 3.4,
              color: '#f43f5e',
            });
          }
          e.attackPhase = 'recover';
          e.attackTimer = 1.75;
        }
      } else {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackPhase = 'approach';
          e.attackTimer = 1.25;
        }
      }
    }

    // Clamp enemy inside arena bounds
    e.x = Math.max(e.radius + 10, Math.min(ARENA_WIDTH - e.radius - 10, e.x));
    e.y = Math.max(e.radius + 10, Math.min(ARENA_HEIGHT - e.radius - 10, e.y));

    // Enemy <-> Player collision
    if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius - 2) {
      damagePlayer(state, nx, ny);
    }
  }

  // Step Projectiles & Collisions
  for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
    const proj = state.projectiles[i];
    proj.life -= dt;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;

    if (
      proj.life <= 0 ||
      proj.x < -20 ||
      proj.x > ARENA_WIDTH + 20 ||
      proj.y < -20 ||
      proj.y > ARENA_HEIGHT + 20
    ) {
      state.projectiles.splice(i, 1);
      continue;
    }

    if (proj.fromPlayer) {
      let consumed = false;
      for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
        const e = state.enemies[j];
        if (Math.hypot(proj.x - e.x, proj.y - e.y) <= proj.radius + e.radius) {
          e.hp -= proj.damage;
          e.hitFlashTimer = 0.06;
          consumed = true;
          spawnParticles(state, proj.x, proj.y, 6, 60, 180, '#38bdf8', 2.4);

          if (e.hp <= 0) {
            state.kills += 1;
            state.combo = Math.min(8, state.combo + 1);
            state.comboTimer = 3.2;
            state.score += e.scoreValue * state.combo;
            state.hitstopTimer = e.archetype === 'boss' ? 0.08 : 0.038;
            state.trauma = Math.min(1, state.trauma + (e.archetype === 'boss' ? 0.7 : 0.28));
            state.soundQueue.push('explosion');
            spawnParticles(
              state,
              e.x,
              e.y,
              e.archetype === 'boss' ? 28 : 16,
              90,
              320,
              e.archetype === 'rammer' ? '#c084fc' : e.archetype === 'sniper' ? '#fbbf24' : '#f87171',
              3.5,
            );
            state.koGhosts.push({
              x: e.x,
              y: e.y,
              radius: e.radius,
              archetype: e.archetype,
              timer: 0.34,
              maxTimer: 0.34,
              spin: 0,
            });
            if (nextRand(state) < 0.28 && e.archetype !== 'boss') {
              state.pickups.push({
                id: state.nextId++,
                x: e.x,
                y: e.y,
                vx: (nextRand(state) - 0.5) * 40,
                vy: (nextRand(state) - 0.5) * 40,
                life: 9,
                kind: nextRand(state) < 0.65 ? 'shield' : 'overcharge',
              });
            }
            state.enemies.splice(j, 1);
          } else {
            state.soundQueue.push('hit');
          }
          break;
        }
      }
      if (consumed) {
        state.projectiles.splice(i, 1);
      }
    } else {
      const dx = p.x - proj.x;
      const dy = p.y - proj.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist <= proj.radius + p.radius - 2) {
        state.projectiles.splice(i, 1);
        damagePlayer(state, dx / dist, dy / dist);
      }
    }
  }

  // Step Pickups
  for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
    const orb = state.pickups[i];
    orb.life -= dt;
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;
    if (orb.life <= 0) {
      state.pickups.splice(i, 1);
      continue;
    }
    const dist = Math.hypot(p.x - orb.x, p.y - orb.y);
    if (dist < 140) {
      // Slight magnetic pull when nearby
      orb.x += ((p.x - orb.x) / (dist || 1)) * 180 * dt;
      orb.y += ((p.y - orb.y) / (dist || 1)) * 180 * dt;
    }
    if (dist <= p.radius + 14) {
      if (orb.kind === 'shield') {
        p.hp = Math.min(p.maxHp, p.hp + 1);
      } else {
        p.dashCooldown = 0;
      }
      state.score += 150;
      state.soundQueue.push('pickup');
      spawnParticles(state, orb.x, orb.y, 8, 50, 160, '#34d399', 2.6);
      state.pickups.splice(i, 1);
    }
  }
}
