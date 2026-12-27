import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DISTANCE_DEFS,
  INTENSITY_ZONES,
  calculateIntensityTable,
  formatDecimal,
  parseTargetTime,
  roundHalfUp,
} from '../../js/calc.js';

// Reference values derived from the local reference sheet for targets:
// 60m = 7.75s, 100m = 11.95s, 200m = 24.00s, 400m = 51.80s
const REFERENCE_INPUT = { t60: 7.75, t100: 11.95, t200: 24.0, t400: 51.8 };

const REFERENCE_TS_HS_ROWS = [
  ['30m TS', 6.484, [4.63, 4.75, 4.87, 4.88, 5.01, 5.14]],
  ['40m TS', 7.025, [5.69, 5.84, 5.99, 6.00, 6.17, 6.33]],
  ['50m TS', 7.452, [6.71, 6.89, 7.06, 7.07, 7.26, 7.46]],
  ['60m TS', 7.742, [7.75, 7.95, 8.16, 8.17, 8.39, 8.61]],
  ['30m HS', 7.359, [4.08, 4.18, 4.29, 4.30, 4.42, 4.53, 4.6, 4.9, 5.1, 5.2, 5.7, 6.3, 6.4, 7.3, 8.2]],
  ['40m HS', 7.776, [5.14, 5.28, 5.42, 5.43, 5.57, 5.72, 5.8, 6.1, 6.4, 6.5, 7.2, 7.9, 8.0, 9.2, 10.3]],
  ['50m HS', 8.117, [6.16, 6.32, 6.48, 6.49, 6.67, 6.84, 6.9, 7.3, 7.7, 7.8, 8.6, 9.5, 9.6, 10.9, 12.3]],
  ['60m HS', 8.333, [7.20, 7.39, 7.58, 7.59, 7.79, 8.00, 8.1, 8.6, 9.0, 9.1, 10.1, 11.1, 11.2, 12.8, 14.4]],
  ['80m HS', 8.627, [9.3, 9.5, 9.8, 9.9, 10.1, 10.3, 10.4, 11.0, 11.6, 11.7, 13.0, 14.3, 14.4, 16.5, 18.5]],
  ['100m HS', 8.772, [11.4, 11.7, 12.0, 12.1, 12.4, 12.7, 12.8, 13.5, 14.3, 14.4, 15.9, 17.5, 17.6, 20.2, 22.8]],
  ['120m HS', 8.781, [13.7, 14.0, 14.4, 14.5, 14.8, 15.2, 15.3, 16.2, 17.1, 17.2, 19.1, 21.0, 21.1, 24.2, 27.3]],
  ['150m HS', 8.625, [17.4, 17.8, 18.3, 18.4, 18.9, 19.3, 19.4, 20.6, 21.7, 21.8, 24.3, 26.8, 26.9, 30.8, 34.8]],
  ['180m HS', 8.644, [20.8, 21.4, 21.9, 22.0, 22.6, 23.1, 23.2, 24.6, 26.0, 26.1, 29.1, 32.0, 32.1, 36.9, 41.6]],
  ['200m HS', 8.547, [23.4, 24.0, 24.6, 24.7, 25.4, 26.0, 26.1, 27.7, 29.3, 29.4, 32.7, 36.0, 36.1, 41.5, 46.8]],
  ['220m HS', 8.500, [25.9, 26.6, 27.2, 27.3, 28.1, 28.8, 28.9, 30.6, 32.4, 32.5, 36.1, 39.8, 39.9, 45.8, 51.8]],
  ['250m HS', 8.333, [30.0, 30.8, 31.6, 31.7, 32.5, 33.3, 33.4, 35.5, 37.5, 37.6, 41.9, 46.2, 46.3, 53.1, 60.0]],
  ['300m HS', 8.260, [36.3, 37.3, 38.2, 38.3, 39.3, 40.4, 40.5, 42.9, 45.4, 45.5, 50.7, 55.9, 56.0, 64.3, 72.6]],
  ['350m HS', 8.057, [43.4, 44.6, 45.7, 45.8, 47.0, 48.3, 48.4, 51.3, 54.3, 54.4, 60.6, 66.8, 66.9, 76.9, 86.9]],
  ['400m HS', 7.813, [51.2, 52.5, 53.9, 54.0, 55.4, 56.9, 57.0, 60.5, 64.0, 64.1, 71.4, 78.8, 78.9, 90.6, 102.4]],
  ['450m HS', 7.586, [59.3, 60.9, 62.4, 62.5, 64.2, 65.9, 66.0, 70.1, 74.1, 74.2, 82.8, 91.3, 91.4, 105.0, 118.6]],
  ['500m HS', 7.320, [68.3, 70.1, 71.9, 72.0, 73.9, 75.9, 76.0, 80.7, 85.4, 85.5, 95.3, 105.1, 105.2, 120.9, 136.6]],
  ['600m HS', 6.854, [87.5, 89.8, 92.1, 92.2, 94.8, 97.3, 97.4, 103.4, 109.4, 109.5, 122.1, 134.7, 134.8, 154.9, 175.1]],
];

describe('Sprint intensity calculator metadata & helpers', () => {
  it('defines 24 training distances and 5 intensity zones', () => {
    assert.equal(DISTANCE_DEFS.length, 24);
    assert.equal(INTENSITY_ZONES.length, 5);
  });

  it('rounds commercial half-up consistently on midpoint boundaries', () => {
    assert.equal(roundHalfUp(14.25, 1), 14.3);
    assert.equal(roundHalfUp(29.25, 1), 29.3);
    assert.equal(roundHalfUp(5.415, 2), 5.42);
    assert.equal(roundHalfUp(7.741935, 3), 7.742);
  });

  it('parses German comma and dot decimals and rejects invalid target inputs', () => {
    assert.equal(parseTargetTime('7,75'), 7.75);
    assert.equal(parseTargetTime(' 11.95 '), 11.95);
    assert.equal(parseTargetTime(24), 24);
    assert.equal(parseTargetTime(''), null);
    assert.equal(parseTargetTime(null), null);
    assert.equal(parseTargetTime('0'), null);
    assert.equal(parseTargetTime('-7.5'), null);
    assert.equal(parseTargetTime('abc'), null);
    assert.equal(parseTargetTime('7,7,5'), null);
    assert.equal(parseTargetTime(Number.NaN), null);
  });

  it('formats numbers with German decimal comma', () => {
    assert.equal(formatDecimal(7.75, 2), '7,75');
    assert.equal(formatDecimal(6.484, 3), '6,484');
    assert.equal(formatDecimal(11.4, 1), '11,4');
    assert.equal(formatDecimal(null, 2), '');
  });
});

describe('calculateIntensityTable against reference sheet values', () => {
  const result = calculateIntensityTable(REFERENCE_INPUT);
  const byLabel = new Map(result.rows.map((r) => [r.label, r]));

  it('matches all 316 v avg and I1-I5 values across all 22 TS and HS distances exactly', () => {
    for (const [label, expectedVAvg, expectedZonesFlat] of REFERENCE_TS_HS_ROWS) {
      const row = byLabel.get(label);
      assert.ok(row, `Row ${label} should exist`);
      assert.equal(row.hasValue, true, `Row ${label} should have computed values`);
      assert.equal(row.vAvg, expectedVAvg, `${label}: v avg mismatch`);

      const actualFlat = row.zones
        .filter((z) => z !== null)
        .flatMap((z) => [z.fast, z.mid, z.slow]);

      assert.deepEqual(actualFlat, expectedZonesFlat, `${label}: zone values mismatch`);
    }
  });

  it('leaves I3-I5 empty for 30m-60m TS rows', () => {
    for (const label of ['30m TS', '40m TS', '50m TS', '60m TS']) {
      const row = byLabel.get(label);
      assert.ok(row.zones[0] !== null);
      assert.ok(row.zones[1] !== null);
      assert.equal(row.zones[2], null);
      assert.equal(row.zones[3], null);
      assert.equal(row.zones[4], null);
    }
  });

  it('computes 30-60m fl. and 40-70m fl. with exact v avg and consistent 95/90/80/65/50% zones', () => {
    const fl30 = byLabel.get('30-60m fl.');
    assert.equal(fl30.vAvg, 9.462);
    assert.deepEqual(
      fl30.zones.flatMap((z) => [z.fast, z.mid, z.slow]),
      [3.17, 3.25, 3.34, 3.35, 3.44, 3.52, 3.53, 3.75, 3.96, 4.1, 4.5, 4.9, 5.0, 5.7, 6.3],
    );

    const fl40 = byLabel.get('40-70m fl.');
    assert.equal(fl40.vAvg, 9.600);
    assert.deepEqual(
      fl40.zones.flatMap((z) => [z.fast, z.mid, z.slow]),
      [3.13, 3.21, 3.29, 3.30, 3.39, 3.47, 3.48, 3.69, 3.91, 4.0, 4.4, 4.8, 4.9, 5.6, 6.3],
    );

    // Ensure strictly increasing zone times across all 15 cells
    for (const row of [fl30, fl40]) {
      const vals = row.zones.flatMap((z) => [z.fast, z.mid, z.slow]);
      for (let i = 1; i < vals.length; i++) {
        assert.ok(vals[i] > vals[i - 1], `${row.label}: cell ${i} (${vals[i]}) must be > cell ${i - 1} (${vals[i - 1]})`);
      }
    }
  });

  it('accepts German comma string inputs identically to numeric inputs', () => {
    const fromStrings = calculateIntensityTable({
      t60: '7,75',
      t100: '11,95',
      t200: '24,00',
      t400: '51,80',
    });
    assert.deepEqual(fromStrings, result);
  });
});

describe('Partial inputs and edge-case handling', () => {
  it('computes only the matching distance group when a single target time is provided', () => {
    const only60 = calculateIntensityTable({ t60: 7.75 });
    assert.equal(only60.rows.filter((r) => r.hasValue).length, 10);

    const only100 = calculateIntensityTable({ t100: 11.95 });
    assert.equal(only100.rows.filter((r) => r.hasValue).length, 3);

    const only200 = calculateIntensityTable({ t200: 24.0 });
    assert.equal(only200.rows.filter((r) => r.hasValue).length, 5);

    const only400 = calculateIntensityTable({ t400: 51.8 });
    assert.equal(only400.rows.filter((r) => r.hasValue).length, 6);
  });

  it('handles empty or unrealistically tiny inputs without NaN, Infinity, or negative times', () => {
    const empty = calculateIntensityTable({});
    assert.equal(empty.rows.length, 24);
    assert.equal(empty.rows.every((r) => !r.hasValue && r.vAvg === null), true);

    const tiny = calculateIntensityTable({ t60: 0.4, t100: 0.5, t200: 0.5, t400: 0.5 });
    const row60hs = tiny.rows.find((r) => r.id === '60m_hs');
    const row100hs = tiny.rows.find((r) => r.id === '100m_hs');
    const row200hs = tiny.rows.find((r) => r.id === '200m_hs');
    const row400hs = tiny.rows.find((r) => r.id === '400m_hs');
    assert.equal(row60hs.hasValue, false);
    assert.equal(row100hs.hasValue, false);
    assert.equal(row200hs.hasValue, false);
    assert.equal(row400hs.hasValue, false);
  });
});
