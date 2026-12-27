/**
 * Client-side sprint intensity calculation engine (pure ES module, no DOM dependencies).
 *
 * Derives 24 training distances (TS, fl., HS), average target speed (v avg),
 * and five intensity zones (I1-I5: fast / mid / slow) from up to four target times
 * (60m, 100m, 200m, 400m).
 */

export const INTENSITY_ZONES = Object.freeze([
  Object.freeze({ id: 'I1', label: 'I1', slowRatio: 0.95, pct: Object.freeze({ fast: 100, mid: 97.5, slow: 95 }) }),
  Object.freeze({ id: 'I2', label: 'I2', slowRatio: 0.90, pct: Object.freeze({ fast: 94, mid: 92, slow: 90 }) }),
  Object.freeze({ id: 'I3', label: 'I3', slowRatio: 0.80, pct: Object.freeze({ fast: 89, mid: 84.5, slow: 80 }) }),
  Object.freeze({ id: 'I4', label: 'I4', slowRatio: 0.65, pct: Object.freeze({ fast: 79, mid: 72, slow: 65 }) }),
  Object.freeze({ id: 'I5', label: 'I5', slowRatio: 0.50, pct: Object.freeze({ fast: 64, mid: 57, slow: 50 }) }),
]);

const HS_OFFSET_SHORT = 0.55;
const HS_OFFSET_LONG = 0.60;

export const DISTANCE_DEFS = Object.freeze([
  // 60m block start (TS) group - zones I1 & I2 only
  Object.freeze({
    id: '30m_ts',
    label: '30m TS',
    distanceMeters: 30,
    startType: 'TS',
    inputKey: 't60',
    zoneCount: 2,
    twoDecimalZones: 2,
    computeBaseTime: (t60) => t60 / 1.675,
  }),
  Object.freeze({
    id: '40m_ts',
    label: '40m TS',
    distanceMeters: 40,
    startType: 'TS',
    inputKey: 't60',
    zoneCount: 2,
    twoDecimalZones: 2,
    computeBaseTime: (t60) => t60 / 1.361,
  }),
  Object.freeze({
    id: '50m_ts',
    label: '50m TS',
    distanceMeters: 50,
    startType: 'TS',
    inputKey: 't60',
    zoneCount: 2,
    twoDecimalZones: 2,
    computeBaseTime: (t60) => t60 / 1.155,
  }),
  Object.freeze({
    id: '60m_ts',
    label: '60m TS',
    distanceMeters: 60,
    startType: 'TS',
    inputKey: 't60',
    zoneCount: 2,
    twoDecimalZones: 2,
    computeBaseTime: (t60) => t60,
  }),

  // 60m flying (fl.) group - zones I1-I5 (2 decimals in I1-I3, 1 decimal in I4-I5)
  Object.freeze({
    id: '30_60m_fl',
    label: '30-60m fl.',
    distanceMeters: 30,
    startType: 'fl',
    inputKey: 't60',
    zoneCount: 5,
    twoDecimalZones: 3,
    computeBaseTime: (t60) => 30 / ((60 / t60) * 1.222175),
  }),
  Object.freeze({
    id: '40_70m_fl',
    label: '40-70m fl.',
    distanceMeters: 30,
    startType: 'fl',
    inputKey: 't60',
    zoneCount: 5,
    twoDecimalZones: 3,
    computeBaseTime: (t60) => 30 / ((60 / t60) * 1.24),
  }),

  // 60m standing start (HS) group - zones I1-I5 (2 decimals in I1-I2, 1 decimal in I3-I5)
  Object.freeze({
    id: '30m_hs',
    label: '30m HS',
    distanceMeters: 30,
    startType: 'HS',
    inputKey: 't60',
    zoneCount: 5,
    twoDecimalZones: 2,
    computeBaseTime: (t60) => (t60 / 1.675) - HS_OFFSET_SHORT,
  }),
  Object.freeze({
    id: '40m_hs',
    label: '40m HS',
    distanceMeters: 40,
    startType: 'HS',
    inputKey: 't60',
    zoneCount: 5,
    twoDecimalZones: 2,
    computeBaseTime: (t60) => (t60 / 1.361) - HS_OFFSET_SHORT,
  }),
  Object.freeze({
    id: '50m_hs',
    label: '50m HS',
    distanceMeters: 50,
    startType: 'HS',
    inputKey: 't60',
    zoneCount: 5,
    twoDecimalZones: 2,
    computeBaseTime: (t60) => (t60 / 1.155) - HS_OFFSET_SHORT,
  }),
  Object.freeze({
    id: '60m_hs',
    label: '60m HS',
    distanceMeters: 60,
    startType: 'HS',
    inputKey: 't60',
    zoneCount: 5,
    twoDecimalZones: 2,
    computeBaseTime: (t60) => t60 - HS_OFFSET_SHORT,
  }),

  // 100m standing start (HS) group
  Object.freeze({
    id: '80m_hs',
    label: '80m HS',
    distanceMeters: 80,
    startType: 'HS',
    inputKey: 't100',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t100) => t100 * 0.776,
  }),
  Object.freeze({
    id: '100m_hs',
    label: '100m HS',
    distanceMeters: 100,
    startType: 'HS',
    inputKey: 't100',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t100) => t100 - HS_OFFSET_SHORT,
  }),
  Object.freeze({
    id: '120m_hs',
    label: '120m HS',
    distanceMeters: 120,
    startType: 'HS',
    inputKey: 't100',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t100) => t100 * 1.14359,
  }),

  // 200m standing start (HS) group
  Object.freeze({
    id: '150m_hs',
    label: '150m HS',
    distanceMeters: 150,
    startType: 'HS',
    inputKey: 't200',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t200) => t200 / 1.38,
  }),
  Object.freeze({
    id: '180m_hs',
    label: '180m HS',
    distanceMeters: 180,
    startType: 'HS',
    inputKey: 't200',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t200) => t200 * 0.86765,
  }),
  Object.freeze({
    id: '200m_hs',
    label: '200m HS',
    distanceMeters: 200,
    startType: 'HS',
    inputKey: 't200',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t200) => t200 - HS_OFFSET_LONG,
  }),
  Object.freeze({
    id: '220m_hs',
    label: '220m HS',
    distanceMeters: 220,
    startType: 'HS',
    inputKey: 't200',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t200) => 220 / ((200 / t200) * 1.02),
  }),
  Object.freeze({
    id: '250m_hs',
    label: '250m HS',
    distanceMeters: 250,
    startType: 'HS',
    inputKey: 't200',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t200) => t200 * 1.25,
  }),

  // 400m standing start (HS) group
  Object.freeze({
    id: '300m_hs',
    label: '300m HS',
    distanceMeters: 300,
    startType: 'HS',
    inputKey: 't400',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t400) => t400 * 0.70115,
  }),
  Object.freeze({
    id: '350m_hs',
    label: '350m HS',
    distanceMeters: 350,
    startType: 'HS',
    inputKey: 't400',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t400) => t400 * 0.83862,
  }),
  Object.freeze({
    id: '400m_hs',
    label: '400m HS',
    distanceMeters: 400,
    startType: 'HS',
    inputKey: 't400',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t400) => t400 - HS_OFFSET_LONG,
  }),
  Object.freeze({
    id: '450m_hs',
    label: '450m HS',
    distanceMeters: 450,
    startType: 'HS',
    inputKey: 't400',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t400) => t400 * 1.14517,
  }),
  Object.freeze({
    id: '500m_hs',
    label: '500m HS',
    distanceMeters: 500,
    startType: 'HS',
    inputKey: 't400',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t400) => t400 * 1.31865,
  }),
  Object.freeze({
    id: '600m_hs',
    label: '600m HS',
    distanceMeters: 600,
    startType: 'HS',
    inputKey: 't400',
    zoneCount: 5,
    twoDecimalZones: 0,
    computeBaseTime: (t400) => t400 * 1.69,
  }),
]);

/**
 * Commercial half-up rounding matching spreadsheet display semantics
 * (e.g. 14.25 -> 14.3, 29.25 -> 29.3).
 */
export function roundHalfUp(value, decimals) {
  if (!Number.isFinite(value)) return NaN;
  const factor = 10 ** decimals;
  return Math.round((value + 1e-10) * factor) / factor;
}

/**
 * Parses a positive target time from number or localized string (comma or dot).
 * Returns null for empty or invalid values.
 */
export function parseTargetTime(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (!/^\d+(?:[.,]\d+)?$/.test(trimmed)) return null;

  const parsed = Number(trimmed.replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Formats a numeric value using German decimal comma notation.
 */
export function formatDecimal(value, decimals = 2) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '';
  }
  return roundHalfUp(value, decimals).toFixed(decimals).replace('.', ',');
}

/**
 * Calculates a single distance row including v avg and intensity zones I1-I5.
 */
function calculateRow(def, targetSeconds) {
  const emptyZones = INTENSITY_ZONES.map(() => null);

  if (targetSeconds === null) {
    return {
      id: def.id,
      label: def.label,
      distanceMeters: def.distanceMeters,
      startType: def.startType,
      inputKey: def.inputKey,
      hasValue: false,
      baseTime: null,
      vAvg: null,
      vAvgFormatted: '',
      zones: emptyZones,
    };
  }

  const baseTime = def.computeBaseTime(targetSeconds);
  if (!Number.isFinite(baseTime) || baseTime <= 0) {
    return {
      id: def.id,
      label: def.label,
      distanceMeters: def.distanceMeters,
      startType: def.startType,
      inputKey: def.inputKey,
      hasValue: false,
      baseTime: null,
      vAvg: null,
      vAvgFormatted: '',
      zones: emptyZones,
    };
  }

  const vAvg = roundHalfUp(def.distanceMeters / baseTime, 3);
  const zones = [];
  let prevSlowRaw = null;

  for (let z = 0; z < INTENSITY_ZONES.length; z++) {
    if (z >= def.zoneCount) {
      zones.push(null);
      continue;
    }

    const zoneDef = INTENSITY_ZONES[z];
    const decimals = z < def.twoDecimalZones ? 2 : 1;
    const step = decimals === 2 ? 0.01 : 0.1;

    const fastRaw = z === 0 ? baseTime : prevSlowRaw + step;
    const slowRaw = baseTime / zoneDef.slowRatio;
    const midRaw = (fastRaw + slowRaw) / 2;

    const fast = roundHalfUp(fastRaw, decimals);
    const mid = roundHalfUp(midRaw, decimals);
    const slow = roundHalfUp(slowRaw, decimals);

    zones.push({
      id: zoneDef.id,
      decimals,
      fast,
      mid,
      slow,
      fastFormatted: fast.toFixed(decimals).replace('.', ','),
      midFormatted: mid.toFixed(decimals).replace('.', ','),
      slowFormatted: slow.toFixed(decimals).replace('.', ','),
    });

    prevSlowRaw = slowRaw;
  }

  return {
    id: def.id,
    label: def.label,
    distanceMeters: def.distanceMeters,
    startType: def.startType,
    inputKey: def.inputKey,
    hasValue: true,
    baseTime,
    vAvg,
    vAvgFormatted: vAvg.toFixed(3).replace('.', ','),
    zones,
  };
}

/**
 * Calculates the full 24-row sprint intensity table from target times.
 *
 * @param {{ t60?: number|string|null, t100?: number|string|null, t200?: number|string|null, t400?: number|string|null }} input
 */
export function calculateIntensityTable(input = {}) {
  const targets = {
    t60: parseTargetTime(input.t60),
    t100: parseTargetTime(input.t100),
    t200: parseTargetTime(input.t200),
    t400: parseTargetTime(input.t400),
  };

  const rows = DISTANCE_DEFS.map((def) => calculateRow(def, targets[def.inputKey]));

  return { targets, rows };
}
