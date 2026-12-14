import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  PARTICLE_POOL_SIZE,
  createInitialGameState,
  screenToWorld,
  stepSentinelGame,
  type GameInputState,
} from './sentinelGamePhysics';

const IDLE_INPUT: GameInputState = {
  up: false,
  down: false,
  left: false,
  right: false,
  fireHeld: false,
  fireJustPressed: false,
  dashJustPressed: false,
  aimX: null,
  aimY: null,
};

test('initial game state spawns player in open center and survives idle first 1.5s', () => {
  const state = createInitialGameState(0, 'PLAYING');
  assert.equal(state.player.x, ARENA_WIDTH * 0.5);
  assert.equal(state.player.y, ARENA_HEIGHT * 0.5);
  assert.equal(state.enemies.length, 0);
  assert.equal(state.particles.length, PARTICLE_POOL_SIZE);

  for (let i = 0; i < 45; i += 1) {
    stepSentinelGame(state, 1 / 30, IDLE_INPUT);
  }
  assert.equal(state.mode, 'PLAYING');
  assert.equal(state.player.hp, state.player.maxHp);
});

test('clamped dt bounds physics and player thrust + pulse projectiles respond to input', () => {
  const state = createInitialGameState(0, 'PLAYING');
  stepSentinelGame(state, 5.0, {
    ...IDLE_INPUT,
    right: true,
    fireJustPressed: true,
  });
  assert.ok(state.elapsedSec <= 0.05 + 1e-6);
  assert.ok(state.player.x > ARENA_WIDTH * 0.5);
  assert.equal(state.projectiles.length, 1);
  assert.equal(state.projectiles[0].fromPlayer, true);
});

test('distinct enemy AI policies transition cleanly into windup telegraphs and active fire', () => {
  const state = createInitialGameState(0, 'PLAYING');
  state.spawnQueue = [];
  state.enemies = [
    {
      id: 10,
      archetype: 'swarmer',
      x: 200,
      y: 200,
      vx: 0,
      vy: 0,
      radius: 14,
      hp: 1,
      maxHp: 1,
      phase: 0,
      hitFlashTimer: 0,
      attackPhase: 'approach',
      attackTimer: 1,
      aimX: 0,
      aimY: 0,
      scoreValue: 100,
    },
    {
      id: 11,
      archetype: 'sniper',
      x: 900,
      y: 400,
      vx: 0,
      vy: 0,
      radius: 16,
      hp: 2,
      maxHp: 2,
      phase: 0,
      hitFlashTimer: 0,
      attackPhase: 'approach',
      attackTimer: 0.02,
      aimX: 0,
      aimY: 0,
      scoreValue: 180,
    },
    {
      id: 12,
      archetype: 'rammer',
      x: 650,
      y: 400,
      vx: 0,
      vy: 0,
      radius: 21,
      hp: 3,
      maxHp: 3,
      phase: 0,
      hitFlashTimer: 0,
      attackPhase: 'approach',
      attackTimer: 0.02,
      aimX: 0,
      aimY: 0,
      scoreValue: 240,
    },
  ];

  // Step once -> both sniper and rammer enter windup telegraph (attack token cap = 2)
  stepSentinelGame(state, 0.03, IDLE_INPUT);
  assert.equal(state.enemies[1].attackPhase, 'windup');
  assert.equal(state.enemies[2].attackPhase, 'windup');
  assert.ok(state.soundQueue.includes('telegraph'));

  // Advance past windup duration (0.7s) -> sniper fires projectile, rammer activates dash
  for (let i = 0; i < 20; i += 1) {
    stepSentinelGame(state, 0.04, IDLE_INPUT);
  }
  assert.ok(state.projectiles.some((pr) => !pr.fromPlayer));
  assert.ok(['active', 'recover'].includes(state.enemies[2].attackPhase));
});

test('reachable defeat transitions to GAME_OVER and wave 5 clear transitions to VICTORY', () => {
  // 1. Defeat reachability
  const defeatState = createInitialGameState(0, 'PLAYING');
  defeatState.player.hp = 1;
  defeatState.enemies = [
    {
      id: 50,
      archetype: 'swarmer',
      x: defeatState.player.x,
      y: defeatState.player.y,
      vx: 0,
      vy: 0,
      radius: 14,
      hp: 1,
      maxHp: 1,
      phase: 0,
      hitFlashTimer: 0,
      attackPhase: 'approach',
      attackTimer: 1,
      aimX: 0,
      aimY: 0,
      scoreValue: 100,
    },
  ];
  stepSentinelGame(defeatState, 0.016, IDLE_INPUT);
  assert.equal(defeatState.player.hp, 0);
  // Advance past defeat dissolve delay (0.45s)
  for (let i = 0; i < 15; i += 1) {
    stepSentinelGame(defeatState, 0.04, IDLE_INPUT);
  }
  assert.equal(defeatState.mode, 'GAME_OVER');
  assert.ok(defeatState.endSnapshot !== null);

  // 2. Victory on Wave 5 completion
  const winState = createInitialGameState(0, 'PLAYING');
  winState.wave = 5;
  winState.spawnQueue = [];
  winState.enemies = [];
  stepSentinelGame(winState, 0.016, IDLE_INPUT);
  assert.equal(winState.mode, 'VICTORY');
  assert.ok(winState.endSnapshot !== null);
});

test('screenToWorld projects viewport coordinates accurately inside letterboxed canvas', () => {
  const pt = screenToWorld(720, 450, { left: 0, top: 0, width: 1440, height: 900 });
  assert.ok(Math.abs(pt.x - ARENA_WIDTH * 0.5) < 1);
  assert.ok(Math.abs(pt.y - ARENA_HEIGHT * 0.5) < 1);
});
