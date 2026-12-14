import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateForecastTransparency } from './forecastTransparency';
import { SEED_RECALL_NOTICES, createDemoProducts } from './seedData';

test('evaluateForecastTransparency flags insufficient_data when product or notice history is sparse', () => {
  const demo = createDemoProducts('demo_test');
  const emptyReport = evaluateForecastTransparency([], SEED_RECALL_NOTICES);
  assert.equal(emptyReport.status, 'insufficient_data');
  assert.equal(emptyReport.minRequiredProducts, 2);

  const singleProductReport = evaluateForecastTransparency([demo[0]], SEED_RECALL_NOTICES);
  assert.equal(singleProductReport.status, 'insufficient_data');

  const noNoticesReport = evaluateForecastTransparency(demo, []);
  assert.equal(noNoticesReport.status, 'insufficient_data');
});

test('evaluateForecastTransparency returns ready report with explicit method, horizon, assumptions, and limitations', () => {
  const demo = createDemoProducts('demo_test');
  const published = SEED_RECALL_NOTICES.filter((n) => n.status === 'published');
  const report = evaluateForecastTransparency(demo, published);

  assert.equal(report.status, 'ready');
  assert.ok(report.inputDataSummary.includes(`${demo.length} product(s)`));
  assert.ok(report.methodSummary.includes('Weighted heuristic'));
  assert.ok(report.horizonSummary.includes('6-month'));
  assert.ok(report.assumptions.length >= 2);
  assert.ok(report.limitations.some((l) => l.includes('not an actuarial probability') || l.includes('Heuristic') || l.includes('heuristic')));
});
