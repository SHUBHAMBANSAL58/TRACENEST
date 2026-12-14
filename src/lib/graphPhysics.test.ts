import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GALAXY_POSITION_SPRING,
  GALAXY_SCALE_SPRING,
  TRUST_GRAPH_SPRING,
  computeHaloPulseVisuals,
  computeNodePulseScale,
  computePulseWave,
  computeTrustNodeSpringTarget,
  hashPhaseOffset,
  stepSpring1D,
  stepSpringVec3,
} from './graphPhysics';

test('stepSpring1D converges monotonically toward target within finite steps without NaN', () => {
  let state = { value: 0.4, velocity: 0 };
  for (let i = 0; i < 120; i += 1) {
    const next = stepSpring1D(state, 1.3, 1 / 60, GALAXY_SCALE_SPRING, false);
    assert.ok(Number.isFinite(next.value));
    assert.ok(Number.isFinite(next.velocity));
    state = next;
  }
  assert.ok(Math.abs(state.value - 1.3) < 0.01, `expected convergence near 1.3, got ${state.value}`);
  assert.ok(Math.abs(state.velocity) < 0.05);
});

test('stepSpring1D handles large clamped dt safely and snaps under reducedMotion', () => {
  const stepped = stepSpring1D({ value: 0, velocity: 0 }, 2, 1.5, GALAXY_SCALE_SPRING, false);
  assert.ok(Number.isFinite(stepped.value));
  assert.ok(stepped.value > 0 && stepped.value < 3.5);

  const reduced = stepSpring1D({ value: 0.2, velocity: 4 }, 1.25, 0.016, GALAXY_SCALE_SPRING, true);
  assert.equal(reduced.value, 1.25);
  assert.equal(reduced.velocity, 0);
  assert.equal(reduced.settled, true);
});

test('stepSpringVec3 settles 3D galaxy coordinates toward orbital targets', () => {
  let pos = { x: 0, y: -1.5, z: 0, vx: 0, vy: 2.2, vz: 0 };
  const target = { x: 2.5, y: 0.8, z: -1.6 };
  let settled = false;
  for (let i = 0; i < 180; i += 1) {
    const next = stepSpringVec3(pos, target, 1 / 60, GALAXY_POSITION_SPRING, false);
    pos = next;
    settled = next.settled;
    if (settled) break;
  }
  assert.equal(settled, true);
  assert.equal(pos.x, target.x);
  assert.equal(pos.y, target.y);
  assert.equal(pos.z, target.z);
});

test('hashPhaseOffset spreads node IDs across [0, 2π) deterministically', () => {
  const p1 = hashPhaseOffset('prod:smart-kettle');
  const p2 = hashPhaseOffset('notice:rec-01');
  assert.equal(p1, hashPhaseOffset('prod:smart-kettle'));
  assert.ok(p1 >= 0 && p1 <= Math.PI * 2);
  assert.ok(p2 >= 0 && p2 <= Math.PI * 2);
  assert.notEqual(p1, p2);
});

test('computePulseWave, computeNodePulseScale, and computeHaloPulseVisuals stay bounded and respect reducedMotion', () => {
  for (let t = 0; t < 4; t += 0.25) {
    const wave = computePulseWave(t, 0.4, 0.8, false);
    assert.ok(wave >= 0 && wave <= 1);
    const scale = computeNodePulseScale({
      baseScale: 1.2,
      isSelected: true,
      timeSec: t,
      phaseOffset: 0.4,
      reducedMotion: false,
    });
    assert.ok(scale >= 1.1 && scale <= 1.3);

    const halo = computeHaloPulseVisuals({
      isRiskNode: true,
      timeSec: t,
      phaseOffset: 0.4,
      reducedMotion: false,
    });
    assert.ok(halo.haloScale >= 1.0 && halo.haloScale <= 1.45);
    assert.ok(halo.haloOpacity >= 0.3 && halo.haloOpacity <= 0.8);
  }

  assert.equal(computePulseWave(1.7, 0.9, 1, true), 0.5);
  assert.equal(
    computeNodePulseScale({
      baseScale: 1.2,
      isSelected: true,
      timeSec: 1.7,
      phaseOffset: 0.9,
      reducedMotion: true,
    }),
    1.2,
  );
});

test('computeTrustNodeSpringTarget pulls neighbor nodes gently without altering reducedMotion', () => {
  const focused = computeTrustNodeSpringTarget({
    baseX: 280,
    baseY: 140,
    nodeId: 'n1',
    focusNodeId: 'n1',
    focusNodeBasePos: { x: 280, y: 140 },
    isNeighbor: false,
    isHovered: false,
  });
  assert.equal(focused.x, 280);
  assert.ok(focused.y < 140);

  const neighbor = computeTrustNodeSpringTarget({
    baseX: 470,
    baseY: 140,
    nodeId: 'n2',
    focusNodeId: 'n1',
    focusNodeBasePos: { x: 280, y: 140 },
    isNeighbor: true,
    isHovered: false,
  });
  assert.ok(neighbor.x < 470 && neighbor.x >= 462.5);
  assert.equal(neighbor.y, 140);

  // Reduced motion snaps immediately to exact base coordinate
  const reduced = computeTrustNodeSpringTarget({
    baseX: 470,
    baseY: 140,
    nodeId: 'n2',
    focusNodeId: 'n1',
    focusNodeBasePos: { x: 280, y: 140 },
    isNeighbor: true,
    isHovered: true,
    reducedMotion: true,
  });
  assert.deepEqual(reduced, { x: 470, y: 140 });

  // Verify spring solves cleanly for Trust Graph target
  const springStep = stepSpring1D(
    { value: 470, velocity: 0 },
    neighbor.x,
    1 / 60,
    TRUST_GRAPH_SPRING,
    false,
  );
  assert.ok(springStep.value < 470);
});
