import {
  ActivityWeatherSnapshot,
  BikeAssumptions,
  BikeCategory,
  BLUEPRINT_CONSTRAINTS,
  CycleLogEntry,
  RunCoordinatePoint,
  RunKmSplit,
  RunLogSource,
  sanitizeId,
} from '../types';
import {
  buildGpsPointFromCoordinates,
  compareLocationTimePeriods,
  computeElevationGainMeters,
  computeGeoRouteSignature,
  computeRunKmSplits,
  computeTotalDistanceMeters,
  downsampleRoutePoints,
  formatDurationHms,
  haversineDistanceMeters,
  RunCompareBaselineKey,
  RunKmSplitComparison,
  RunTimePeriodKey,
} from './runTracking';
import { buildRegionalFallbackWeather } from './weatherClient';

export interface BikePresetOption {
  label: string;
  make: string;
  model: string;
  category: BikeCategory;
}

export const POPULAR_BIKE_PRESETS: BikePresetOption[] = [
  {
    label: 'Specialized Tarmac SL7 (Aero Road)',
    make: 'Specialized',
    model: 'Tarmac SL7',
    category: 'road_aero',
  },
  {
    label: 'Trek Domane SL 6 (Endurance Road)',
    make: 'Trek',
    model: 'Domane SL 6',
    category: 'road_endurance',
  },
  {
    label: 'Canyon Grizl CF SL (Gravel)',
    make: 'Canyon',
    model: 'Grizl CF SL',
    category: 'gravel',
  },
  {
    label: 'Trek Marlin 7 (Mountain Bike)',
    make: 'Trek',
    model: 'Marlin 7',
    category: 'mtb',
  },
  {
    label: 'Boardman HYB 8.8 (Hybrid Commuter)',
    make: 'Boardman',
    model: 'HYB 8.8',
    category: 'hybrid_commuter',
  },
  {
    label: 'Brompton C Line (Folding City)',
    make: 'Brompton',
    model: 'C Line',
    category: 'folding_city',
  },
  {
    label: 'Specialized Turbo Vado 4.0 (E-Bike)',
    make: 'Specialized',
    model: 'Turbo Vado 4.0',
    category: 'ebike',
  },
];

const SAVED_BIKE_STORAGE_KEY = 'collett_default_bike_profile_v1';

export interface SavedBikeProfile {
  make: string;
  model: string;
  assumptions: BikeAssumptions;
}

const MULTI_WORD_BIKE_MAKES = [
  'santa cruz',
  'de rosa',
  'van rysel',
  'van nicholas',
  'van moof',
  'eddy merckx',
  'wilier triestina',
  'planet x',
  'boardman bikes',
  'ribble cycles',
  'whyte bikes',
  'orro bikes',
  'vitus bikes',
];

export function formatBikeMakeAndModel(
  bikeMake?: string | null,
  bikeModel?: string | null,
  explicitCombined?: string | null
): string {
  const combinedClean = (explicitCombined || '').replace(/\s+/g, ' ').trim();
  if (combinedClean) return combinedClean.slice(0, 140);
  const make = (bikeMake || '').replace(/\s+/g, ' ').trim();
  const model = (bikeModel || '').replace(/\s+/g, ' ').trim();
  if (make && model) {
    if (model.toLowerCase() === make.toLowerCase()) return make;
    return `${make} ${model}`.slice(0, 140);
  }
  return make || model || 'Trek Domane SL 6';
}

export function parseBikeMakeAndModel(
  rawInput: string,
  fallbackMake = 'Trek',
  fallbackModel = 'Domane SL 6'
): { make: string; model: string; combined: string } {
  const cleaned = (rawInput || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    const safeMake =
      (fallbackMake || 'Trek').trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX) || 'Trek';
    const safeModel =
      (fallbackModel || 'Domane SL 6').trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) ||
      'Domane SL 6';
    return {
      make: safeMake,
      model: safeModel,
      combined: formatBikeMakeAndModel(safeMake, safeModel),
    };
  }

  // Support explicit delimiter e.g. "Trek - Domane SL 6", "Canyon / Grizl CF SL", "Specialized: Tarmac SL7"
  const delimiterMatch = cleaned.match(/^([^:/\-|]+?)\s*[:/\-|]\s*(.+)$/);
  if (delimiterMatch) {
    const makePart =
      delimiterMatch[1].trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX) || fallbackMake;
    const modelPart =
      delimiterMatch[2].trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) || 'Standard';
    return {
      make: makePart,
      model: modelPart,
      combined: formatBikeMakeAndModel(makePart, modelPart),
    };
  }

  const lower = cleaned.toLowerCase();
  for (const multiMake of MULTI_WORD_BIKE_MAKES) {
    if (lower === multiMake) {
      const makePart = cleaned.slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX);
      return {
        make: makePart,
        model: 'Standard',
        combined: formatBikeMakeAndModel(makePart, 'Standard'),
      };
    }
    if (lower.startsWith(`${multiMake} `)) {
      const makePart = cleaned
        .slice(0, multiMake.length)
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX);
      const modelPart =
        cleaned
          .slice(multiMake.length)
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) || 'Standard';
      return {
        make: makePart,
        model: modelPart,
        combined: formatBikeMakeAndModel(makePart, modelPart),
      };
    }
  }

  const tokens = cleaned.split(' ');
  if (tokens.length === 1) {
    const singleMake = tokens[0].slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX);
    return {
      make: singleMake,
      model: 'Standard',
      combined: `${singleMake} Standard`,
    };
  }

  const make = tokens[0].slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX);
  const model = tokens.slice(1).join(' ').slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) || 'Standard';
  return {
    make,
    model,
    combined: formatBikeMakeAndModel(make, model),
  };
}

export function normalizeBikeProfileKey(
  bikeMake?: string | null,
  bikeModel?: string | null,
  bikeMakeAndModel?: string | null
): string {
  const full = formatBikeMakeAndModel(bikeMake, bikeModel, bikeMakeAndModel);
  return full.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'default_bike';
}

export function inferLocalBikeAssumptions(
  makeRaw: string,
  modelRaw: string,
  categoryOverride?: BikeCategory
): BikeAssumptions {
  const make = (makeRaw || '').trim();
  const model = (modelRaw || '').trim();
  const combo = `${make} ${model}`.toLowerCase();

  let cat: BikeCategory = categoryOverride || 'road_endurance';
  if (!categoryOverride) {
    if (
      /\b(turbo|vado|creo|levo|ebike|e-bike|bosch|steps|gaint\s*explore\s*e|radpower|vanmoof|cowboy|ribbler\s*hybrid\s*al\s*e)\b/i.test(
        combo
      )
    ) {
      cat = 'ebike';
    } else if (/\b(shiv|speedmax|plasma|tt|tri|trinity|cadex\s*tri|aerium)\b/i.test(combo)) {
      cat = 'tt_triathlon';
    } else if (
      /\b(aeroad|tarmac|madone|propel|venge|allez|dogma|ostre|oltre|foil|reacto|noah|s5|systemsix|supersix|emonda)\b/i.test(
        combo
      )
    ) {
      cat = 'road_aero';
    } else if (
      /\b(grizl|grail|diverge|checkpoint|revolt|topstone|silex|terreno|terra|gravel|aspero|hakka|nuroad|kanzo)\b/i.test(
        combo
      )
    ) {
      cat = 'gravel';
    } else if (
      /\b(marlin|x-caliber|fuel|stumpjumper|chisel|rockhopper|epic|scalpel|habit|neuron|spectral|mtb|mountain|xc|trail|enduro|aspect)\b/i.test(
        combo
      )
    ) {
      cat = 'mtb';
    } else if (/\b(brompton|dahon|tern|fold|folding)\b/i.test(combo)) {
      cat = 'folding_city';
    } else if (
      /\b(hyb|hybrid|fx|sirrus|quick|escape|verve|sub\s*cross|city|commut|dutch)\b/i.test(combo)
    ) {
      cat = 'hybrid_commuter';
    } else if (
      /\b(domane|roubaix|defy|endurace|synapse|caliber|contend|scultura|ribbl?e\s*endurance|road)\b/i.test(
        combo
      )
    ) {
      cat = 'road_endurance';
    }
  }

  const label = make || model ? `${make} ${model}`.trim() : 'Road / Endurance Bike';

  switch (cat) {
    case 'road_aero':
      return {
        bikeCategory: 'road_aero',
        categoryLabel: 'Aero / Race Road',
        estimatedBikeWeightKg: 7.7,
        tireWidthMm: 28,
        rollingResistanceCrr: 0.0036,
        dragAreaCdaM2: 0.285,
        drivetrainEfficiency: 0.975,
        expectedCruiseSpeedKmhMin: 27,
        expectedCruiseSpeedKmhMax: 36,
        calorieMultiplierFactor: 0.96,
        ebikeAssistReductionPct: 0,
        assumptionRationale: `Assumed lightweight carbon aero race geometry (~7.7 kg, 28mm slicks, CdA 0.285 m²) for ${label}, requiring less wattage per km/h above 26 km/h.`,
        inferredBy: 'bike_catalog_fallback',
      };
    case 'tt_triathlon':
      return {
        bikeCategory: 'tt_triathlon',
        categoryLabel: 'TT / Triathlon',
        estimatedBikeWeightKg: 8.4,
        tireWidthMm: 26,
        rollingResistanceCrr: 0.0034,
        dragAreaCdaM2: 0.235,
        drivetrainEfficiency: 0.975,
        expectedCruiseSpeedKmhMin: 31,
        expectedCruiseSpeedKmhMax: 42,
        calorieMultiplierFactor: 0.93,
        ebikeAssistReductionPct: 0,
        assumptionRationale: `Assumed aero cockpit / time-trial position (CdA 0.235 m², 26mm low-Crr tires) for ${label}, cutting high-speed wind drag dramatically.`,
        inferredBy: 'bike_catalog_fallback',
      };
    case 'gravel':
      return {
        bikeCategory: 'gravel',
        categoryLabel: 'Gravel / All-Road',
        estimatedBikeWeightKg: 9.6,
        tireWidthMm: 42,
        rollingResistanceCrr: 0.0058,
        dragAreaCdaM2: 0.365,
        drivetrainEfficiency: 0.96,
        expectedCruiseSpeedKmhMin: 21,
        expectedCruiseSpeedKmhMax: 29,
        calorieMultiplierFactor: 1.07,
        ebikeAssistReductionPct: 0,
        assumptionRationale: `Assumed wider 42mm gravel tyres (Crr 0.0058) and ~9.6 kg endurance frame for ${label}, lifting rolling resistance and calorie burn per km on bridleways/tarmac.`,
        inferredBy: 'bike_catalog_fallback',
      };
    case 'mtb':
      return {
        bikeCategory: 'mtb',
        categoryLabel: 'Mountain Bike (MTB)',
        estimatedBikeWeightKg: 13.4,
        tireWidthMm: 57,
        rollingResistanceCrr: 0.0085,
        dragAreaCdaM2: 0.48,
        drivetrainEfficiency: 0.94,
        expectedCruiseSpeedKmhMin: 15,
        expectedCruiseSpeedKmhMax: 23,
        calorieMultiplierFactor: 1.18,
        ebikeAssistReductionPct: 0,
        assumptionRationale: `Assumed 13.4 kg suspension frame, upright flat-bar posture (CdA 0.48 m²) and 57mm knobby tread for ${label}, increasing muscular effort at a given speed.`,
        inferredBy: 'bike_catalog_fallback',
      };
    case 'hybrid_commuter':
      return {
        bikeCategory: 'hybrid_commuter',
        categoryLabel: 'Hybrid / Commuter',
        estimatedBikeWeightKg: 11.8,
        tireWidthMm: 38,
        rollingResistanceCrr: 0.0056,
        dragAreaCdaM2: 0.44,
        drivetrainEfficiency: 0.95,
        expectedCruiseSpeedKmhMin: 18,
        expectedCruiseSpeedKmhMax: 26,
        calorieMultiplierFactor: 1.08,
        ebikeAssistReductionPct: 0,
        assumptionRationale: `Assumed flat-bar urban upright fit (CdA 0.44 m², ~11.8 kg) with 38mm puncture-resistant tyres for ${label}, boosting air resistance over drop-bar road bikes.`,
        inferredBy: 'bike_catalog_fallback',
      };
    case 'folding_city':
      return {
        bikeCategory: 'folding_city',
        categoryLabel: 'Folding City Bike',
        estimatedBikeWeightKg: 11.6,
        tireWidthMm: 35,
        rollingResistanceCrr: 0.0064,
        dragAreaCdaM2: 0.46,
        drivetrainEfficiency: 0.935,
        expectedCruiseSpeedKmhMin: 16,
        expectedCruiseSpeedKmhMax: 23,
        calorieMultiplierFactor: 1.12,
        ebikeAssistReductionPct: 0,
        assumptionRationale: `Assumed compact 16"-20" wheels (higher bearing & rolling drag, Crr 0.0064) and upright posture for ${label}.`,
        inferredBy: 'bike_catalog_fallback',
      };
    case 'ebike':
      return {
        bikeCategory: 'ebike',
        categoryLabel: 'Electric Assist (E-Bike)',
        estimatedBikeWeightKg: 21.8,
        tireWidthMm: 45,
        rollingResistanceCrr: 0.0058,
        dragAreaCdaM2: 0.44,
        drivetrainEfficiency: 0.95,
        expectedCruiseSpeedKmhMin: 22,
        expectedCruiseSpeedKmhMax: 29,
        calorieMultiplierFactor: 0.58,
        ebikeAssistReductionPct: 48,
        assumptionRationale: `Assumed ~21.8 kg pedal-assist chassis with ~48% mid-drive/hub motor contribution for ${label}, lowering human metabolic calorie output to ~58% of unassisted work.`,
        inferredBy: 'bike_catalog_fallback',
      };
    case 'road_endurance':
    default:
      return {
        bikeCategory: 'road_endurance',
        categoryLabel: 'Endurance Road',
        estimatedBikeWeightKg: 8.5,
        tireWidthMm: 32,
        rollingResistanceCrr: 0.0041,
        dragAreaCdaM2: 0.32,
        drivetrainEfficiency: 0.97,
        expectedCruiseSpeedKmhMin: 24,
        expectedCruiseSpeedKmhMax: 33,
        calorieMultiplierFactor: 1.0,
        ebikeAssistReductionPct: 0,
        assumptionRationale: `Assumed ~8.5 kg drop-bar endurance road setup with 32mm tyres (Crr 0.0041, CdA 0.32 m²) for ${label}, balancing comfort and aero efficiency.`,
        inferredBy: 'bike_catalog_fallback',
      };
  }
}

export function normalizeBikeAssumptions(
  raw: Partial<BikeAssumptions> | null | undefined,
  make = 'Specialized',
  model = 'Tarmac SL7'
): BikeAssumptions {
  const base = inferLocalBikeAssumptions(make, model);
  if (!raw || typeof raw !== 'object') return base;

  const validCats: BikeCategory[] = [
    'road_aero',
    'road_endurance',
    'gravel',
    'mtb',
    'hybrid_commuter',
    'folding_city',
    'ebike',
    'tt_triathlon',
  ];
  const bikeCategory: BikeCategory = validCats.includes(raw.bikeCategory as BikeCategory)
    ? (raw.bikeCategory as BikeCategory)
    : base.bikeCategory;

  const minCruise = Math.max(
    5,
    Math.min(60, Math.round(Number(raw.expectedCruiseSpeedKmhMin) || base.expectedCruiseSpeedKmhMin))
  );
  const maxCruise = Math.max(
    minCruise + 2,
    Math.min(75, Math.round(Number(raw.expectedCruiseSpeedKmhMax) || base.expectedCruiseSpeedKmhMax))
  );

  return {
    bikeCategory,
    categoryLabel:
      (typeof raw.categoryLabel === 'string' && raw.categoryLabel.trim().slice(0, 60)) ||
      base.categoryLabel,
    estimatedBikeWeightKg: Number(
      Math.max(3, Math.min(45, Number(raw.estimatedBikeWeightKg) || base.estimatedBikeWeightKg)).toFixed(1)
    ),
    tireWidthMm: Math.max(18, Math.min(140, Math.round(Number(raw.tireWidthMm) || base.tireWidthMm))),
    rollingResistanceCrr: Number(
      Math.max(0.001, Math.min(0.05, Number(raw.rollingResistanceCrr) || base.rollingResistanceCrr)).toFixed(4)
    ),
    dragAreaCdaM2: Number(
      Math.max(0.15, Math.min(0.95, Number(raw.dragAreaCdaM2) || base.dragAreaCdaM2)).toFixed(3)
    ),
    drivetrainEfficiency: Number(
      Math.max(0.7, Math.min(1.0, Number(raw.drivetrainEfficiency) || base.drivetrainEfficiency)).toFixed(3)
    ),
    expectedCruiseSpeedKmhMin: minCruise,
    expectedCruiseSpeedKmhMax: maxCruise,
    calorieMultiplierFactor: Number(
      Math.max(0.15, Math.min(2.0, Number(raw.calorieMultiplierFactor) || base.calorieMultiplierFactor)).toFixed(2)
    ),
    ebikeAssistReductionPct: Math.max(
      0,
      Math.min(95, Math.round(Number(raw.ebikeAssistReductionPct ?? base.ebikeAssistReductionPct) || 0))
    ),
    assumptionRationale:
      (typeof raw.assumptionRationale === 'string' &&
        raw.assumptionRationale.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_RATIONALE_MAX)) ||
      base.assumptionRationale,
    inferredBy:
      raw.inferredBy === 'gemini_ai' ||
      raw.inferredBy === 'bike_catalog_fallback' ||
      raw.inferredBy === 'user_custom'
        ? raw.inferredBy
        : base.inferredBy,
  };
}

export function readSavedDefaultBike(): SavedBikeProfile {
  const defaultMake = 'Trek';
  const defaultModel = 'Domane SL 6';
  const fallback: SavedBikeProfile = {
    make: defaultMake,
    model: defaultModel,
    assumptions: inferLocalBikeAssumptions(defaultMake, defaultModel),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(SAVED_BIKE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedBikeProfile>;
    const make = (parsed.make || defaultMake).trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX) || defaultMake;
    const model =
      (parsed.model || defaultModel).trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) ||
      defaultModel;
    return {
      make,
      model,
      assumptions: normalizeBikeAssumptions(parsed.assumptions, make, model),
    };
  } catch {
    return fallback;
  }
}

export function writeSavedDefaultBike(profile: SavedBikeProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_BIKE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export async function fetchBikeAssumptions(
  bikeMake: string,
  bikeModel: string,
  riderWeightKg?: number
): Promise<BikeAssumptions> {
  const make = bikeMake.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX) || 'Road Bike';
  const model = bikeModel.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) || 'Standard';

  try {
    const resp = await fetch('/api/cycling/bike-assumptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ make, model, riderWeightKg }),
      signal:
        typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
          ? AbortSignal.timeout(5000)
          : undefined,
    });
    if (resp.ok) {
      const data = (await resp.json()) as { assumptions?: Partial<BikeAssumptions> };
      if (data?.assumptions) {
        return normalizeBikeAssumptions(data.assumptions, make, model);
      }
    }
  } catch {
    // fall back cleanly to deterministic classifier
  }

  return inferLocalBikeAssumptions(make, model);
}

/**
 * Physics-based cycling power (Watts) and metabolic calorie expenditure estimator.
 * Factors in rider weight, bike mass, rolling resistance (Crr), drag area (CdA),
 * elevation gain, wind speed, drivetrain loss, and e-bike motor assist deduction.
 */
export function calculateCyclingPowerAndCalories(params: {
  distanceMeters: number;
  durationSeconds: number;
  bodyweightKg: number;
  elevationGainM?: number;
  bikeAssumptions: BikeAssumptions;
  windSpeedKmh?: number;
}): { estimatedPowerWatts: number; caloriesBurned: number } {
  const safeDistM = Math.max(0, Number(params.distanceMeters) || 0);
  const safeDurationSec = Math.max(0, Number(params.durationSeconds) || 0);
  if (safeDurationSec === 0 || safeDistM === 0) {
    return { estimatedPowerWatts: 0, caloriesBurned: 0 };
  }

  const riderKg = Math.max(35, Math.min(250, Number(params.bodyweightKg) || 76));
  const ba = params.bikeAssumptions;
  const totalMassKg = riderKg + ba.estimatedBikeWeightKg;

  const speedMps = Math.max(0.5, Math.min(35, safeDistM / safeDurationSec));
  // Model mild effective headwind (~30% of ambient wind speed averaged across loop)
  const ambientWindMps = Math.max(0, Number(params.windSpeedKmh) || 0) / 3.6;
  const airSpeedMps = speedMps + ambientWindMps * 0.25;

  const airDensity = 1.225;
  const gravity = 9.81;
  const elevGainM = Math.max(0, Math.min(15000, Number(params.elevationGainM) || 0));
  const avgGrade = Math.min(0.15, elevGainM / Math.max(100, safeDistM));

  const aeroPowerW = 0.5 * airDensity * ba.dragAreaCdaM2 * airSpeedMps * airSpeedMps * speedMps;
  const rollingPowerW = ba.rollingResistanceCrr * totalMassKg * gravity * speedMps;
  const climbPowerW = totalMassKg * gravity * avgGrade * speedMps * 0.85;

  const wheelPowerW = aeroPowerW + rollingPowerW + climbPowerW;
  const rawCrankWatts = wheelPowerW / Math.max(0.7, ba.drivetrainEfficiency);

  const assistFactor = Math.max(0.05, 1 - (ba.ebikeAssistReductionPct || 0) / 100);
  const humanWatts = Math.max(
    35,
    Math.min(1200, Math.round(rawCrankWatts * assistFactor))
  );

  const durationHours = safeDurationSec / 3600;
  // ~24% human cycling gross efficiency: 1 Watt ≈ 3.6 kJ/hr ≈ ~3.6 kcal/hr metabolic
  const kcalFromWatts = humanWatts * durationHours * 3.6 * (ba.calorieMultiplierFactor || 1);
  const speedKmh = speedMps * 3.6;
  const baseMet =
    speedKmh < 16
      ? 4.0
      : speedKmh < 20
        ? 6.8
        : speedKmh < 25
          ? 8.5
          : speedKmh < 30
            ? 10.5
            : 12.8;
  const metKcal = baseMet * riderKg * durationHours * assistFactor * (ba.calorieMultiplierFactor || 1);
  const blendedKcal = Math.max(1, Math.min(25000, Math.round(kcalFromWatts * 0.6 + metKcal * 0.4)));

  return {
    estimatedPowerWatts: humanWatts,
    caloriesBurned: blendedKcal,
  };
}

/**
 * Rejects noisy cycling GPS points (low accuracy, stationary drift < 3.5m, or > 38 m/s spike).
 */
export function shouldAcceptCycleGpsSample(
  prevPoint: RunCoordinatePoint | null,
  nextPoint: RunCoordinatePoint
): { accept: boolean; segmentMeters: number; speedMps: number } {
  if (typeof nextPoint.accuracyMeters === 'number' && nextPoint.accuracyMeters > 75) {
    return { accept: false, segmentMeters: 0, speedMps: 0 };
  }

  if (!prevPoint) {
    return {
      accept: true,
      segmentMeters: 0,
      speedMps: typeof nextPoint.speedMps === 'number' ? nextPoint.speedMps : 0,
    };
  }

  const dist = haversineDistanceMeters(prevPoint, nextPoint);
  const dtSec = Math.max(0.5, (nextPoint.timestampMs - prevPoint.timestampMs) / 1000);
  const speedMps = dist / dtSec;

  // Reject GPS teleport spikes (> ~136 km/h)
  if (speedMps > 38.0) {
    return { accept: false, segmentMeters: 0, speedMps: 0 };
  }

  if (dist < 3.5) {
    return { accept: false, segmentMeters: 0, speedMps: 0 };
  }

  return { accept: true, segmentMeters: dist, speedMps };
}

export function buildCycleGpsPointFromCoordinates(
  coords: {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    altitude?: number | null;
    speed?: number | null;
  },
  timestampMs = Date.now()
): RunCoordinatePoint {
  const base = buildGpsPointFromCoordinates(coords, timestampMs);
  if (typeof coords.speed === 'number' && Number.isFinite(coords.speed) && coords.speed >= 0) {
    base.speedMps = Math.max(0, Math.min(45, Number(coords.speed.toFixed(2))));
  }
  return base;
}

export const KNOWN_CLUB_CYCLE_LOCATIONS: Array<{
  name: string;
  center: { lat: number; lng: number; alt: number };
  waypoints: Array<{ lat: number; lng: number; alt: number }>;
}> = [
  {
    name: 'Oundle & Lyveden Road Loop',
    center: { lat: 52.4582, lng: -0.521, alt: 58 },
    waypoints: [
      { lat: 52.4561, lng: -0.5238, alt: 52 },
      { lat: 52.4675, lng: -0.5142, alt: 68 },
      { lat: 52.4788, lng: -0.4915, alt: 74 },
      { lat: 52.4822, lng: -0.4682, alt: 46 },
      { lat: 52.4714, lng: -0.4698, alt: 54 },
      { lat: 52.4596, lng: -0.4892, alt: 69 },
      { lat: 52.4535, lng: -0.5095, alt: 61 },
      { lat: 52.4561, lng: -0.5238, alt: 52 },
    ],
  },
  {
    name: 'Brampton Valley & Sywell Gravel Trail',
    center: { lat: 52.3095, lng: -0.7852, alt: 94 },
    waypoints: [
      { lat: 52.3042, lng: -0.8054, alt: 88 },
      { lat: 52.3188, lng: -0.7995, alt: 96 },
      { lat: 52.3335, lng: -0.7882, alt: 109 },
      { lat: 52.3372, lng: -0.7644, alt: 118 },
      { lat: 52.3238, lng: -0.7521, alt: 102 },
      { lat: 52.3086, lng: -0.7684, alt: 91 },
      { lat: 52.3042, lng: -0.8054, alt: 88 },
    ],
  },
  {
    name: 'Stanwick & Higham Ferrers Circuit',
    center: { lat: 52.3215, lng: -0.5785, alt: 48 },
    waypoints: [
      { lat: 52.3248, lng: -0.5942, alt: 42 },
      { lat: 52.3345, lng: -0.5724, alt: 49 },
      { lat: 52.3318, lng: -0.5468, alt: 64 },
      { lat: 52.3162, lng: -0.5442, alt: 71 },
      { lat: 52.3065, lng: -0.5682, alt: 56 },
      { lat: 52.3135, lng: -0.5905, alt: 44 },
      { lat: 52.3248, lng: -0.5942, alt: 42 },
    ],
  },
];

export function suggestCycleNameFromLocations(params: {
  startLat: number;
  startLng: number;
  endLat?: number | null;
  endLng?: number | null;
  startLabel?: string | null;
  finishLabel?: string | null;
  distanceMeters?: number | null;
}): string {
  const { startLat, startLng, endLat, endLng, startLabel, finishLabel, distanceMeters } = params;
  const hasFinish =
    typeof endLat === 'number' &&
    Number.isFinite(endLat) &&
    typeof endLng === 'number' &&
    Number.isFinite(endLng);
  const gap = hasFinish
    ? haversineDistanceMeters({ lat: startLat, lng: startLng }, { lat: endLat!, lng: endLng! })
    : 0;
  const isLoop = hasFinish && gap <= 450;

  let closestKnown: { name: string; distanceMeters: number } | null = null;
  for (const loc of KNOWN_CLUB_CYCLE_LOCATIONS) {
    const d = haversineDistanceMeters({ lat: startLat, lng: startLng }, loc.center);
    if (d <= 1500 && (!closestKnown || d < closestKnown.distanceMeters)) {
      closestKnown = { name: loc.name, distanceMeters: Math.round(d) };
    }
  }

  const cleanStart = (startLabel || '').trim();
  const cleanFinish = (finishLabel || '').trim();
  const startBase =
    cleanStart && !/^(Ride|Cycle|Run)\s*\(/i.test(cleanStart)
      ? cleanStart
      : closestKnown?.name || `${startLat.toFixed(4)}, ${startLng.toFixed(4)}`;

  if (!hasFinish || isLoop) {
    if (closestKnown && startBase === closestKnown.name) {
      return closestKnown.name.slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
    }
    const hasTag = /\b(loop|circuit|trail|ride|cycle)\b/i.test(startBase);
    return (hasTag ? `${startBase} Ride` : `${startBase} Cycle Loop`).slice(
      0,
      BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX
    );
  }

  const finishBase =
    cleanFinish && !/^(Ride|Cycle|Run)\s*\(/i.test(cleanFinish)
      ? cleanFinish
      : `${endLat!.toFixed(4)}, ${endLng!.toFixed(4)}`;

  if (startBase.toLowerCase() === finishBase.toLowerCase()) {
    const distTag =
      typeof distanceMeters === 'number' && distanceMeters >= 500
        ? ` (${(distanceMeters / 1000).toFixed(1)} km)`
        : '';
    return `${startBase} Ride${distTag}`.slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
  }

  const combined = `${startBase} → ${finishBase}`;
  return combined.slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
}

function getLocalIsoDateFromMs(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function initializeLiveCycleLogEntry(params: {
  userId?: string | null;
  userName?: string | null;
  startPoint: RunCoordinatePoint;
  startTimestampMs?: number;
  routeName?: string;
  bodyweightKg?: number | null;
  bikeMake: string;
  bikeModel: string;
  bikeAssumptions: BikeAssumptions;
  weather?: ActivityWeatherSnapshot;
  source?: RunLogSource;
  notes?: string;
}): CycleLogEntry {
  const startTimestampMs = Math.max(1, Math.round(params.startTimestampMs ?? Date.now()));
  const startedAtIso = new Date(startTimestampMs).toISOString();
  const dateIso = getLocalIsoDateFromMs(startTimestampMs);
  const weightKg = Math.max(35, Math.min(250, Math.round(Number(params.bodyweightKg) || 76)));
  const cleanUserId = sanitizeId(params.userId || 'collett_member');
  const cleanUserName =
    (params.userName || 'Club Cyclist').trim().slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX) ||
    'Club Cyclist';

  const make =
    (params.bikeMake || 'Trek').trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX) || 'Trek';
  const model =
    (params.bikeModel || 'Domane SL 6').trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) ||
    'Domane SL 6';
  const assumptions = normalizeBikeAssumptions(params.bikeAssumptions, make, model);

  return {
    id: sanitizeId(`cyc_${cleanUserId.slice(0, 8)}_${startTimestampMs}`),
    activityType: 'cycling',
    userId: cleanUserId,
    userName: cleanUserName,
    dateIso,
    startedAtIso,
    endedAtIso: startedAtIso,
    startTimestampMs,
    status: 'tracking',
    routeName:
      (params.routeName || `Outdoor Bike Ride · ${dateIso}`)
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX) || 'Outdoor Bike Ride',
    routeSignature: 'geo_live_cycle_session',
    startLat: Number(params.startPoint.lat.toFixed(6)),
    startLng: Number(params.startPoint.lng.toFixed(6)),
    endLat: Number(params.startPoint.lat.toFixed(6)),
    endLng: Number(params.startPoint.lng.toFixed(6)),
    distanceMeters: 0,
    durationSeconds: 0,
    avgSpeedKmh: 0,
    maxSpeedKmh: 0,
    avgPaceSecPerKm: 0,
    caloriesBurned: 0,
    estimatedPowerWatts: 0,
    bodyweightKgUsed: weightKg,
    elevationGainM: 0,
    points: [params.startPoint],
    splits: [],
    source: params.source || 'gps_live',
    bikeMake: make,
    bikeModel: model,
    bikeMakeAndModel: formatBikeMakeAndModel(make, model),
    bikeAssumptions: assumptions,
    ...(params.weather ? { weather: params.weather } : {}),
    notes: (params.notes || '').trim().slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX),
  };
}

export function appendPointToLiveCycleEntry(
  session: CycleLogEntry,
  nextPoint: RunCoordinatePoint,
  nowMs = Date.now(),
  bypassDriftFilter = false
): { entry: CycleLogEntry; accepted: boolean } {
  const prevPt = session.points.length > 0 ? session.points[session.points.length - 1] : null;
  let segmentMeters = 0;
  let sampleSpeedKmh = 0;

  if (!bypassDriftFilter) {
    const check = shouldAcceptCycleGpsSample(prevPt, nextPoint);
    if (!check.accept) return { entry: session, accepted: false };
    segmentMeters = check.segmentMeters;
    const rawMps =
      typeof nextPoint.speedMps === 'number' && nextPoint.speedMps > 0
        ? nextPoint.speedMps
        : check.speedMps;
    sampleSpeedKmh = Number(Math.min(120, rawMps * 3.6).toFixed(2));
  } else if (prevPt) {
    segmentMeters = haversineDistanceMeters(prevPt, nextPoint);
    const dtSec = Math.max(1, (nextPoint.timestampMs - prevPt.timestampMs) / 1000);
    sampleSpeedKmh = Number(Math.min(120, (segmentMeters / dtSec) * 3.6).toFixed(2));
  }

  const nextPoints = [...session.points, nextPoint];
  const nextDistMeters = Math.max(
    Math.round((session.distanceMeters || 0) + segmentMeters),
    computeTotalDistanceMeters(nextPoints)
  );
  const startMs =
    session.startTimestampMs || Date.parse(session.startedAtIso) || nowMs - 1000;
  const elapsedSec = Math.max(1, Math.round((nowMs - startMs) / 1000));
  const avgSpeedKmh = Number(Math.min(90, nextDistMeters / 1000 / Math.max(0.00028, elapsedSec / 3600)).toFixed(2));
  const maxSpeedKmh = Number(
    Math.min(130, Math.max(session.maxSpeedKmh || 0, avgSpeedKmh, sampleSpeedKmh)).toFixed(2)
  );
  const avgPaceSecPerKm =
    nextDistMeters >= 20 ? Math.min(7200, Math.round((elapsedSec / nextDistMeters) * 1000)) : 0;
  const elevGain = computeElevationGainMeters(nextPoints);
  const perf = calculateCyclingPowerAndCalories({
    distanceMeters: nextDistMeters,
    durationSeconds: elapsedSec,
    bodyweightKg: session.bodyweightKgUsed || 76,
    elevationGainM: elevGain,
    bikeAssumptions: session.bikeAssumptions,
    windSpeedKmh: session.weather?.windSpeedKmh,
  });

  return {
    accepted: true,
    entry: {
      ...session,
      endLat: nextPoint.lat,
      endLng: nextPoint.lng,
      distanceMeters: nextDistMeters,
      durationSeconds: elapsedSec,
      avgSpeedKmh,
      maxSpeedKmh,
      avgPaceSecPerKm,
      caloriesBurned: perf.caloriesBurned,
      estimatedPowerWatts: perf.estimatedPowerWatts,
      elevationGainM: elevGain,
      points: nextPoints,
    },
  };
}

export function finalizeLiveCycleLogEntry(params: {
  session: CycleLogEntry;
  finalPoint?: RunCoordinatePoint | null;
  endTimestampMs?: number;
  routeName?: string;
  notes?: string;
  bodyweightKg?: number | null;
  elapsedSecondsOverride?: number;
  weather?: ActivityWeatherSnapshot;
}): CycleLogEntry {
  const { session } = params;
  const endTimestampMs = Math.max(1, Math.round(params.endTimestampMs ?? Date.now()));
  const startMs =
    session.startTimestampMs || Date.parse(session.startedAtIso) || endTimestampMs - 1000;
  const durationSeconds = Math.max(
    1,
    Math.min(
      86400,
      Math.round(
        typeof params.elapsedSecondsOverride === 'number' && params.elapsedSecondsOverride > 0
          ? params.elapsedSecondsOverride
          : (endTimestampMs - startMs) / 1000
      )
    )
  );

  let rawPoints = Array.isArray(session.points) ? session.points.slice() : [];
  if (params.finalPoint) {
    const last = rawPoints[rawPoints.length - 1];
    const distToLast = last ? haversineDistanceMeters(last, params.finalPoint) : 0;
    if (!last || distToLast >= 1 || params.finalPoint.timestampMs > last.timestampMs) {
      rawPoints.push({
        ...params.finalPoint,
        timestampMs: Math.max(last ? last.timestampMs + 1000 : startMs, endTimestampMs),
      });
    }
  }

  if (rawPoints.length < 2) {
    const base = rawPoints[0] || {
      lat: session.startLat || 52.4582,
      lng: session.startLng || -0.521,
      timestampMs: startMs,
    };
    rawPoints = [
      base,
      {
        lat: params.finalPoint?.lat ?? base.lat,
        lng: params.finalPoint?.lng ?? base.lng,
        timestampMs: Math.max(base.timestampMs + 1000, endTimestampMs),
      },
    ];
  }

  const tracedDist = computeTotalDistanceMeters(rawPoints);
  const distanceMeters = Math.max(1, Math.min(400000, Math.max(tracedDist, session.distanceMeters || 0, 1)));
  const avgSpeedKmh = Number(
    Math.min(90, distanceMeters / 1000 / Math.max(0.00028, durationSeconds / 3600)).toFixed(2)
  );
  const maxSpeedKmh = Number(
    Math.min(130, Math.max(avgSpeedKmh, session.maxSpeedKmh || avgSpeedKmh)).toFixed(2)
  );
  const avgPaceSecPerKm =
    distanceMeters >= 15 ? Math.min(7200, Math.round((durationSeconds / distanceMeters) * 1000)) : 0;
  const weightKg = Math.max(
    35,
    Math.min(250, Math.round(Number(params.bodyweightKg ?? session.bodyweightKgUsed) || 76))
  );
  const elevGain = computeElevationGainMeters(rawPoints);
  const compactPoints = downsampleRoutePoints(rawPoints, 90).map((pt) => ({
    ...pt,
    ...(typeof pt.speedMps === 'number'
      ? { speedMps: Math.max(0, Math.min(45, Number(pt.speedMps.toFixed(2)))) }
      : {}),
  }));
  const splits = computeRunKmSplits(rawPoints);
  const weather = params.weather || session.weather;

  const perf = calculateCyclingPowerAndCalories({
    distanceMeters,
    durationSeconds,
    bodyweightKg: weightKg,
    elevationGainM: elevGain,
    bikeAssumptions: session.bikeAssumptions,
    windSpeedKmh: weather?.windSpeedKmh,
  });

  const resolvedName =
    (params.routeName || session.routeName || `Outdoor Cycle · ${session.dateIso}`)
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX) || 'Outdoor Cycle Ride';

  const resolvedNotes =
    (
      params.notes ||
      session.notes ||
      `${session.bikeMake} ${session.bikeModel} (${session.bikeAssumptions.categoryLabel}) · ${(
        distanceMeters / 1000
      ).toFixed(2)}km · ${perf.estimatedPowerWatts}W avg · ${perf.caloriesBurned} kcal`
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX);

  return {
    ...session,
    activityType: 'cycling',
    endedAtIso: new Date(endTimestampMs).toISOString(),
    startTimestampMs: startMs,
    endTimestampMs,
    status: 'completed',
    routeName: resolvedName,
    routeSignature: computeGeoRouteSignature(compactPoints),
    startLat: compactPoints[0].lat,
    startLng: compactPoints[0].lng,
    endLat: compactPoints[compactPoints.length - 1].lat,
    endLng: compactPoints[compactPoints.length - 1].lng,
    distanceMeters,
    durationSeconds,
    avgSpeedKmh,
    maxSpeedKmh,
    avgPaceSecPerKm,
    caloriesBurned: perf.caloriesBurned,
    estimatedPowerWatts: perf.estimatedPowerWatts,
    bodyweightKgUsed: weightKg,
    elevationGainM: elevGain,
    points: compactPoints,
    splits,
    bikeMake: session.bikeMake,
    bikeModel: session.bikeModel,
    bikeMakeAndModel: formatBikeMakeAndModel(
      session.bikeMake,
      session.bikeModel,
      session.bikeMakeAndModel
    ),
    ...(weather ? { weather } : {}),
    notes: resolvedNotes,
  };
}

export function buildPlannedPointToPointCycleEntry(params: {
  userId?: string | null;
  userName?: string | null;
  startPoint: { lat: number; lng: number; altitudeMeters?: number; label?: string };
  finishPoint: { lat: number; lng: number; altitudeMeters?: number; label?: string };
  routePath?: Array<{ lat: number; lng: number; altitudeMeters?: number }>;
  distanceMetersOverride?: number | null;
  startTimestampMs: number;
  endTimestampMs: number;
  bodyweightKg?: number | null;
  bikeMake: string;
  bikeModel: string;
  bikeAssumptions: BikeAssumptions;
  weather?: ActivityWeatherSnapshot;
  customRideName?: string | null;
  customNotes?: string | null;
  source?: RunLogSource;
}): CycleLogEntry {
  const safeStartMs = Math.max(1, Math.round(params.startTimestampMs));
  const safeEndMs = Math.max(safeStartMs + 1000, Math.round(params.endTimestampMs));
  const durationSeconds = Math.max(1, Math.min(86400, Math.round((safeEndMs - safeStartMs) / 1000)));
  const dateIso = getLocalIsoDateFromMs(safeStartMs);

  let basePath: Array<{ lat: number; lng: number; altitudeMeters?: number }> = [];
  const gapM = haversineDistanceMeters(params.startPoint, params.finishPoint);
  const baseAlt = params.startPoint.altitudeMeters ?? 65;

  if (Array.isArray(params.routePath) && params.routePath.length >= 2) {
    basePath = params.routePath;
  } else if (gapM <= 350) {
    // Model ~12 km road/gravel loop around start coordinate
    const radiusLat = 0.017;
    const radiusLng = 0.026;
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      basePath.push({
        lat: Number(
          (i === 0 || i === steps
            ? params.startPoint.lat
            : params.startPoint.lat + (1 - Math.cos(t)) * radiusLat
          ).toFixed(6)
        ),
        lng: Number(
          (i === 0 || i === steps
            ? params.startPoint.lng
            : params.startPoint.lng + Math.sin(t) * radiusLng
          ).toFixed(6)
        ),
        altitudeMeters: Number((baseAlt + Math.sin(t * 2) * 18).toFixed(1)),
      });
    }
  } else {
    const steps = 24;
    for (let i = 0; i < steps; i++) {
      const f = i / (steps - 1);
      basePath.push({
        lat: Number((params.startPoint.lat + (params.finishPoint.lat - params.startPoint.lat) * f).toFixed(6)),
        lng: Number((params.startPoint.lng + (params.finishPoint.lng - params.startPoint.lng) * f).toFixed(6)),
        altitudeMeters: Number((baseAlt + Math.sin(f * Math.PI) * 22).toFixed(1)),
      });
    }
  }

  const ptsRaw: RunCoordinatePoint[] = basePath.map((p, idx) => ({
    lat: Number(p.lat.toFixed(6)),
    lng: Number(p.lng.toFixed(6)),
    altitudeMeters: typeof p.altitudeMeters === 'number' ? p.altitudeMeters : baseAlt,
    accuracyMeters: 6,
    timestampMs: Math.round(
      safeStartMs + (idx / Math.max(1, basePath.length - 1)) * (safeEndMs - safeStartMs)
    ),
  }));

  const pts = downsampleRoutePoints(ptsRaw, 90);
  const pathDist = computeTotalDistanceMeters(pts);
  const distanceMeters = Math.max(
    1,
    Math.min(
      400000,
      Math.round(
        typeof params.distanceMetersOverride === 'number' && params.distanceMetersOverride > 0
          ? params.distanceMetersOverride
          : Math.max(pathDist, gapM, 1)
      )
    )
  );
  const calibratedMps = Math.max(0.5, Math.min(40, distanceMeters / durationSeconds));
  const finalPts = pts.map((p, idx) => ({
    ...p,
    speedMps: Number(
      Math.min(45, calibratedMps * (0.94 + Math.sin(idx * 0.5) * 0.12)).toFixed(2)
    ),
  }));

  const avgSpeedKmh = Number(
    Math.min(90, distanceMeters / 1000 / Math.max(0.00028, durationSeconds / 3600)).toFixed(2)
  );
  const maxSpeedKmh = Number(Math.min(130, avgSpeedKmh * 1.24).toFixed(2));
  const avgPaceSecPerKm =
    distanceMeters >= 15 ? Math.min(7200, Math.round((durationSeconds / distanceMeters) * 1000)) : 0;
  const weightKg = Math.max(35, Math.min(250, Math.round(Number(params.bodyweightKg) || 76)));
  const elevGain = computeElevationGainMeters(finalPts);
  const splits = computeRunKmSplits(finalPts);
  const make = (params.bikeMake || 'Trek').trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MAKE_MAX) || 'Trek';
  const model =
    (params.bikeModel || 'Domane SL 6').trim().slice(0, BLUEPRINT_CONSTRAINTS.BIKE_MODEL_MAX) ||
    'Domane SL 6';
  const ba = normalizeBikeAssumptions(params.bikeAssumptions, make, model);
  const perf = calculateCyclingPowerAndCalories({
    distanceMeters,
    durationSeconds,
    bodyweightKg: weightKg,
    elevationGainM: elevGain,
    bikeAssumptions: ba,
    windSpeedKmh: params.weather?.windSpeedKmh,
  });

  const assumedName = suggestCycleNameFromLocations({
    startLat: params.startPoint.lat,
    startLng: params.startPoint.lng,
    endLat: params.finishPoint.lat,
    endLng: params.finishPoint.lng,
    startLabel: params.startPoint.label,
    finishLabel: params.finishPoint.label,
    distanceMeters,
  });
  const routeName =
    (params.customRideName || assumedName)
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX) || assumedName;

  const autoNotes = `${make} ${model} (${ba.categoryLabel}) · ${(distanceMeters / 1000).toFixed(
    2
  )}km · ${perf.estimatedPowerWatts}W avg · ${perf.caloriesBurned} kcal`;
  const notes = (params.customNotes?.trim() ? `${params.customNotes.trim()} · ${autoNotes}` : autoNotes)
    .trim()
    .slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX);

  const cleanUserId = sanitizeId(params.userId || 'collett_member');
  const cleanUserName =
    (params.userName || 'Club Cyclist').trim().slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX) ||
    'Club Cyclist';

  return {
    id: sanitizeId(`cyc_${cleanUserId.slice(0, 8)}_${Date.now()}`),
    activityType: 'cycling',
    userId: cleanUserId,
    userName: cleanUserName,
    dateIso,
    startedAtIso: new Date(safeStartMs).toISOString(),
    endedAtIso: new Date(safeEndMs).toISOString(),
    startTimestampMs: safeStartMs,
    endTimestampMs: safeEndMs,
    status: 'completed',
    routeName,
    routeSignature: computeGeoRouteSignature(finalPts),
    startLat: finalPts[0].lat,
    startLng: finalPts[0].lng,
    endLat: finalPts[finalPts.length - 1].lat,
    endLng: finalPts[finalPts.length - 1].lng,
    distanceMeters,
    durationSeconds,
    avgSpeedKmh,
    maxSpeedKmh,
    avgPaceSecPerKm,
    caloriesBurned: perf.caloriesBurned,
    estimatedPowerWatts: perf.estimatedPowerWatts,
    bodyweightKgUsed: weightKg,
    elevationGainM: elevGain,
    points: finalPts,
    splits,
    source: params.source || 'manual_route',
    bikeMake: make,
    bikeModel: model,
    bikeMakeAndModel: formatBikeMakeAndModel(make, model),
    bikeAssumptions: ba,
    ...(params.weather ? { weather: params.weather } : {}),
    notes,
  };
}

export function buildSeedDemoCycleLogs(
  userId: string,
  userName: string,
  bodyweightKg = 76
): CycleLogEntry[] {
  const now = Date.now();
  const buildFromCourse = (
    id: string,
    daysAgo: number,
    courseIdx: number,
    durationSeconds: number,
    bikeMake: string,
    bikeModel: string,
    seedPhase: number,
    noteText: string
  ): CycleLogEntry => {
    const course = KNOWN_CLUB_CYCLE_LOCATIONS[courseIdx];
    const startedMs = now - daysAgo * 86400000 - durationSeconds * 1000;
    const pts: RunCoordinatePoint[] = [];
    const totalSamples = 32;
    for (let i = 0; i < totalSamples; i++) {
      const p = i / (totalSamples - 1);
      const exactIdx = p * (course.waypoints.length - 1);
      const lo = Math.floor(exactIdx);
      const hi = Math.min(course.waypoints.length - 1, lo + 1);
      const frac = exactIdx - lo;
      const w0 = course.waypoints[lo];
      const w1 = course.waypoints[hi];
      pts.push({
        lat: Number((w0.lat + (w1.lat - w0.lat) * frac + Math.sin(i + seedPhase) * 0.00006).toFixed(6)),
        lng: Number((w0.lng + (w1.lng - w0.lng) * frac + Math.cos(i + seedPhase) * 0.00008).toFixed(6)),
        altitudeMeters: Number((w0.alt + (w1.alt - w0.alt) * frac).toFixed(1)),
        accuracyMeters: 6,
        timestampMs: Math.round(startedMs + p * durationSeconds * 1000),
      });
    }
    const distM = computeTotalDistanceMeters(pts);
    const avgSpeedKmh = Number((distM / 1000 / Math.max(0.001, durationSeconds / 3600)).toFixed(2));
    const maxSpeedKmh = Number((avgSpeedKmh * 1.28).toFixed(2));
    const avgPaceSecPerKm = distM > 0 ? Math.round((durationSeconds / distM) * 1000) : 0;
    const elevGain = computeElevationGainMeters(pts);
    const splits = computeRunKmSplits(pts);
    const ba = inferLocalBikeAssumptions(bikeMake, bikeModel);
    const startedAtIso = new Date(startedMs).toISOString();
    const weather = buildRegionalFallbackWeather(pts[0].lat, pts[0].lng, startedAtIso);
    const perf = calculateCyclingPowerAndCalories({
      distanceMeters: distM,
      durationSeconds,
      bodyweightKg,
      elevationGainM: elevGain,
      bikeAssumptions: ba,
      windSpeedKmh: weather.windSpeedKmh,
    });

    return {
      id,
      activityType: 'cycling',
      userId,
      userName,
      dateIso: new Date(startedMs).toISOString().slice(0, 10),
      startedAtIso,
      endedAtIso: new Date(startedMs + durationSeconds * 1000).toISOString(),
      routeName: course.name,
      routeSignature: computeGeoRouteSignature(pts),
      startLat: pts[0].lat,
      startLng: pts[0].lng,
      endLat: pts[pts.length - 1].lat,
      endLng: pts[pts.length - 1].lng,
      distanceMeters: distM,
      durationSeconds,
      avgSpeedKmh,
      maxSpeedKmh,
      avgPaceSecPerKm,
      caloriesBurned: perf.caloriesBurned,
      estimatedPowerWatts: perf.estimatedPowerWatts,
      bodyweightKgUsed: Math.round(bodyweightKg),
      elevationGainM: elevGain,
      points: pts,
      splits,
      source: 'gps_simulated',
      bikeMake,
      bikeModel,
      bikeMakeAndModel: formatBikeMakeAndModel(bikeMake, bikeModel),
      bikeAssumptions: ba,
      weather,
      notes: `${bikeMake} ${bikeModel} · ${noteText}`,
    };
  };

  return [
    buildFromCourse(
      'seed_cycle_oundle_0',
      54,
      0,
      1680,
      'Trek',
      'Domane SL 6',
      0.4,
      'Steady Zone 2 aero positioning check across Oundle lanes.'
    ),
    buildFromCourse(
      'seed_cycle_oundle_1',
      21,
      0,
      1530,
      'Specialized',
      'Tarmac SL7',
      1.1,
      'Monthly endurance tempo ride · +2.6 km/h avg gain.'
    ),
    buildFromCourse(
      'seed_cycle_oundle_2',
      4,
      0,
      1410,
      'Specialized',
      'Tarmac SL7',
      1.8,
      'Route PB! Held strong cadence into the valley headwind.'
    ),
    buildFromCourse(
      'seed_cycle_brampton_0',
      35,
      1,
      2040,
      'Canyon',
      'Grizl CF SL',
      2.3,
      '42mm gravel tyres along Brampton Valley bridleway.'
    ),
    buildFromCourse(
      'seed_cycle_brampton_1',
      7,
      1,
      1860,
      'Canyon',
      'Grizl CF SL',
      3.0,
      'Smoother rolling pace & higher sustainable wattage.'
    ),
    buildFromCourse(
      'seed_cycle_stanwick_0',
      14,
      2,
      1380,
      'Trek',
      'Domane SL 6',
      4.2,
      'Evening aerobic loop around Higham Ferrers & Stanwick.'
    ),
  ];
}

export function computeCycleStaminaScore(ride: CycleLogEntry): number {
  const distKm = Math.max(0.2, ride.distanceMeters / 1000);
  const speed = Math.max(5, ride.avgSpeedKmh || 20);
  const powerBonus = (ride.estimatedPowerWatts || 160) * 0.45;
  return Math.max(1, Math.round(distKm * (speed / 2.2) + powerBonus));
}

export interface CycleGeoRouteGroup {
  routeKey: string;
  routeName: string;
  ridesChronological: CycleLogEntry[];
  ridesNewestFirst: CycleLogEntry[];
  firstRide: CycleLogEntry;
  latestRide: CycleLogEntry;
  pbRide: CycleLogEntry;
  avgDistanceMeters: number;
  totalImprovementVsFirstSec: number;
}

export interface SelectedCycleComparison {
  selectedRide: CycleLogEntry;
  routeGroup: CycleGeoRouteGroup;
  previousRideOnRoute: CycleLogEntry | null;
  baselineFirstRide: CycleLogEntry;
  pbRideOnRoute: CycleLogEntry;
  isPersonalBest: boolean;
  timeSavedVsPreviousSec: number | null;
  timeSavedVsFirstSec: number | null;
  speedDeltaVsPreviousKmh: number | null;
  speedDeltaVsFirstKmh: number | null;
  powerDeltaVsPreviousW: number | null;
  kmSplitComparisons: RunKmSplitComparison[];
}

function areRidesSameGeoRoute(a: CycleLogEntry, b: CycleLogEntry): boolean {
  if (a.routeSignature && b.routeSignature && a.routeSignature === b.routeSignature) return true;
  const maxDist = Math.max(a.distanceMeters, b.distanceMeters, 1);
  if (Math.abs(a.distanceMeters - b.distanceMeters) / maxDist > 0.25) return false;
  const sDist = haversineDistanceMeters({ lat: a.startLat, lng: a.startLng }, { lat: b.startLat, lng: b.startLng });
  const eDist = haversineDistanceMeters({ lat: a.endLat, lng: a.endLng }, { lat: b.endLat, lng: b.endLng });
  return sDist <= 450 && eDist <= 450;
}

export function groupCyclesByGeoRoute(rides: CycleLogEntry[]): CycleGeoRouteGroup[] {
  const clusters: CycleLogEntry[][] = [];
  const chrono = rides.slice().sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
  for (const ride of chrono) {
    const found = clusters.find((c) => areRidesSameGeoRoute(ride, c[0]));
    if (found) found.push(ride);
    else clusters.push([ride]);
  }
  return clusters
    .map((cluster) => {
      const sorted = cluster.slice().sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
      const firstRide = sorted[0];
      const latestRide = sorted[sorted.length - 1];
      const pbRide = sorted.reduce(
        (best, r) => (r.avgSpeedKmh > best.avgSpeedKmh ? r : best),
        sorted[0]
      );
      const avgDistanceMeters = Math.round(
        sorted.reduce((s, r) => s + r.distanceMeters, 0) / sorted.length
      );
      const normFirstSec = Math.round(
        (firstRide.durationSeconds / Math.max(1, firstRide.distanceMeters)) *
          Math.max(1, latestRide.distanceMeters)
      );
      return {
        routeKey: firstRide.routeSignature || computeGeoRouteSignature(firstRide.points),
        routeName: latestRide.routeName || firstRide.routeName,
        ridesChronological: sorted,
        ridesNewestFirst: sorted.slice().reverse(),
        firstRide,
        latestRide,
        pbRide,
        avgDistanceMeters,
        totalImprovementVsFirstSec: sorted.length >= 2 ? normFirstSec - latestRide.durationSeconds : 0,
      };
    })
    .sort((a, b) => b.latestRide.startedAtIso.localeCompare(a.latestRide.startedAtIso));
}

export function compareCycleAgainstRoute(
  rideId: string,
  allRides: CycleLogEntry[]
): SelectedCycleComparison | null {
  const groups = groupCyclesByGeoRoute(allRides);
  const routeGroup = groups.find((g) => g.ridesChronological.some((r) => r.id === rideId));
  if (!routeGroup) return null;
  const idx = routeGroup.ridesChronological.findIndex((r) => r.id === rideId);
  const selectedRide = routeGroup.ridesChronological[idx];
  const previousRideOnRoute = idx > 0 ? routeGroup.ridesChronological[idx - 1] : null;
  const baselineFirstRide = routeGroup.firstRide;
  const pbRideOnRoute = routeGroup.pbRide;

  const normPrevSec = previousRideOnRoute
    ? Math.round(
        (previousRideOnRoute.durationSeconds / Math.max(1, previousRideOnRoute.distanceMeters)) *
          Math.max(1, selectedRide.distanceMeters)
      )
    : null;
  const timeSavedVsPreviousSec =
    normPrevSec !== null ? normPrevSec - selectedRide.durationSeconds : null;
  const normFirstSec =
    idx > 0
      ? Math.round(
          (baselineFirstRide.durationSeconds / Math.max(1, baselineFirstRide.distanceMeters)) *
            Math.max(1, selectedRide.distanceMeters)
        )
      : null;
  const timeSavedVsFirstSec =
    normFirstSec !== null ? normFirstSec - selectedRide.durationSeconds : null;
  const speedDeltaVsPreviousKmh = previousRideOnRoute
    ? Number((selectedRide.avgSpeedKmh - previousRideOnRoute.avgSpeedKmh).toFixed(2))
    : null;
  const speedDeltaVsFirstKmh =
    idx > 0
      ? Number((selectedRide.avgSpeedKmh - baselineFirstRide.avgSpeedKmh).toFixed(2))
      : null;
  const powerDeltaVsPreviousW = previousRideOnRoute
    ? Math.round((selectedRide.estimatedPowerWatts || 0) - (previousRideOnRoute.estimatedPowerWatts || 0))
    : null;

  const kmSplitComparisons: RunKmSplitComparison[] = (selectedRide.splits || []).map((sp) => {
    const baseSp = previousRideOnRoute?.splits?.find((b) => b.kmIndex === sp.kmIndex) || null;
    return {
      kmIndex: sp.kmIndex,
      selectedSplitSec: sp.splitSeconds,
      baselineSplitSec: baseSp ? baseSp.splitSeconds : null,
      deltaSeconds: baseSp ? sp.splitSeconds - baseSp.splitSeconds : null,
      selectedPaceSecPerKm: sp.paceSecPerKm,
    };
  });

  return {
    selectedRide,
    routeGroup,
    previousRideOnRoute,
    baselineFirstRide,
    pbRideOnRoute,
    isPersonalBest: pbRideOnRoute.id === selectedRide.id,
    timeSavedVsPreviousSec,
    timeSavedVsFirstSec,
    speedDeltaVsPreviousKmh,
    speedDeltaVsFirstKmh,
    powerDeltaVsPreviousW,
    kmSplitComparisons,
  };
}

export interface CycleLocationGroup {
  locationKey: string;
  locationName: string;
  ridesChronological: CycleLogEntry[];
  ridesNewestFirst: CycleLogEntry[];
  firstRide: CycleLogEntry;
  latestRide: CycleLogEntry;
  pbSpeedRide: CycleLogEntry;
  avgSpeedKmh: number;
  avgPowerWatts: number;
  totalDistanceMeters: number;
  totalCalories: number;
  speedDeltaVsFirstKmh: number;
  staminaDeltaPctVsFirst: number;
  centerLat: number;
  centerLng: number;
}

export function groupCyclesByNamedLocation(rides: CycleLogEntry[]): CycleLocationGroup[] {
  const byKey: Record<string, CycleLogEntry[]> = {};
  for (const ride of rides) {
    const name =
      (ride.routeName || '').trim() ||
      `Ride (${ride.startLat.toFixed(3)}, ${ride.startLng.toFixed(3)})`;
    const key = name.toLowerCase().replace(/\s+/g, ' ');
    if (!byKey[key]) byKey[key] = [];
    byKey[key].push(ride);
  }
  return Object.entries(byKey)
    .map(([locationKey, items]) => {
      const chrono = items.slice().sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
      const firstRide = chrono[0];
      const latestRide = chrono[chrono.length - 1];
      const pbSpeedRide = chrono.reduce(
        (best, r) => (r.avgSpeedKmh > best.avgSpeedKmh ? r : best),
        chrono[0]
      );
      const firstStam = computeCycleStaminaScore(firstRide);
      const latestStam = computeCycleStaminaScore(latestRide);
      return {
        locationKey,
        locationName: latestRide.routeName,
        ridesChronological: chrono,
        ridesNewestFirst: chrono.slice().reverse(),
        firstRide,
        latestRide,
        pbSpeedRide,
        avgSpeedKmh: Number(
          (chrono.reduce((s, r) => s + r.avgSpeedKmh, 0) / chrono.length).toFixed(2)
        ),
        avgPowerWatts: Math.round(
          chrono.reduce((s, r) => s + (r.estimatedPowerWatts || 0), 0) / chrono.length
        ),
        totalDistanceMeters: chrono.reduce((s, r) => s + r.distanceMeters, 0),
        totalCalories: chrono.reduce((s, r) => s + r.caloriesBurned, 0),
        speedDeltaVsFirstKmh:
          chrono.length >= 2
            ? Number((latestRide.avgSpeedKmh - firstRide.avgSpeedKmh).toFixed(2))
            : 0,
        staminaDeltaPctVsFirst:
          chrono.length >= 2 && firstStam > 0
            ? Number((((latestStam - firstStam) / firstStam) * 100).toFixed(1))
            : 0,
        centerLat: latestRide.startLat,
        centerLng: latestRide.startLng,
      };
    })
    .sort((a, b) => b.latestRide.startedAtIso.localeCompare(a.latestRide.startedAtIso));
}

export function compareCycleLocationTimePeriods(
  rides: CycleLogEntry[],
  primaryPeriod: RunTimePeriodKey,
  compareBaseline: RunCompareBaselineKey,
  customStartIso?: string,
  customEndIso?: string
) {
  // Reuse date window & delta engine cleanly via compatible RunLog shape
  return compareLocationTimePeriods(
    rides as unknown as Parameters<typeof compareLocationTimePeriods>[0],
    primaryPeriod,
    compareBaseline,
    customStartIso,
    customEndIso
  );
}

export interface BikeProfileAggregate {
  bikeKey: string;
  bikeName: string;
  bikeMake: string;
  bikeModel: string;
  bikeAssumptions: BikeAssumptions;
  ridesCount: number;
  ridesChronological: CycleLogEntry[];
  ridesNewestFirst: CycleLogEntry[];
  totalDistanceMeters: number;
  totalDistanceKm: number;
  shareOfTotalDistancePct: number;
  shareOfTotalRidesPct: number;
  totalDurationSeconds: number;
  weightedAvgSpeedKmh: number;
  meanRideAvgSpeedKmh: number;
  bestRideAvgSpeedKmh: number;
  peakMaxSpeedKmh: number;
  avgPowerWatts: number;
  peakRideAvgPowerWatts: number;
  totalCaloriesBurned: number;
  totalElevationGainM: number;
  longestRideMeters: number;
  longestRideDurationSeconds: number;
  firstRideDateIso: string;
  latestRideDateIso: string;
  uniqueRoutesCount: number;
}

export function groupCyclesByBikeProfile(rides: CycleLogEntry[]): BikeProfileAggregate[] {
  if (!Array.isArray(rides) || rides.length === 0) return [];

  const grandTotalDistanceM = rides.reduce((sum, r) => sum + Math.max(0, r.distanceMeters || 0), 0);
  const grandTotalRides = rides.length;

  const byBikeKey = new Map<string, CycleLogEntry[]>();
  for (const ride of rides) {
    const key = normalizeBikeProfileKey(ride.bikeMake, ride.bikeModel, ride.bikeMakeAndModel);
    const list = byBikeKey.get(key);
    if (list) list.push(ride);
    else byBikeKey.set(key, [ride]);
  }

  return Array.from(byBikeKey.entries())
    .map(([bikeKey, items]) => {
      const chrono = items.slice().sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
      const latest = chrono[chrono.length - 1];
      const first = chrono[0];

      const totalDistanceMeters = chrono.reduce(
        (sum, r) => sum + Math.max(0, r.distanceMeters || 0),
        0
      );
      const totalDistanceKm = Number((totalDistanceMeters / 1000).toFixed(2));
      const totalDurationSeconds = chrono.reduce(
        (sum, r) => sum + Math.max(0, r.durationSeconds || 0),
        0
      );
      const weightedAvgSpeedKmh =
        totalDurationSeconds > 0
          ? Number(((totalDistanceMeters / 1000) / (totalDurationSeconds / 3600)).toFixed(2))
          : 0;
      const meanRideAvgSpeedKmh = Number(
        (chrono.reduce((sum, r) => sum + (r.avgSpeedKmh || 0), 0) / chrono.length).toFixed(2)
      );
      const bestRideAvgSpeedKmh = Number(
        Math.max(...chrono.map((r) => r.avgSpeedKmh || 0)).toFixed(2)
      );
      const peakMaxSpeedKmh = Number(
        Math.max(...chrono.map((r) => Math.max(r.maxSpeedKmh || 0, r.avgSpeedKmh || 0))).toFixed(2)
      );

      const weightedPowerNumerator = chrono.reduce(
        (sum, r) => sum + (r.estimatedPowerWatts || 0) * Math.max(1, r.durationSeconds || 1),
        0
      );
      const avgPowerWatts =
        totalDurationSeconds > 0
          ? Math.round(weightedPowerNumerator / totalDurationSeconds)
          : Math.round(
              chrono.reduce((sum, r) => sum + (r.estimatedPowerWatts || 0), 0) / chrono.length
            );
      const peakRideAvgPowerWatts = Math.round(
        Math.max(...chrono.map((r) => r.estimatedPowerWatts || 0))
      );

      const totalCaloriesBurned = chrono.reduce(
        (sum, r) => sum + Math.max(0, r.caloriesBurned || 0),
        0
      );
      const totalElevationGainM = chrono.reduce(
        (sum, r) => sum + Math.max(0, r.elevationGainM || 0),
        0
      );
      const longestRideMeters = Math.max(...chrono.map((r) => r.distanceMeters || 0));
      const longestRideDurationSeconds = Math.max(...chrono.map((r) => r.durationSeconds || 0));

      const uniqueRouteKeys = new Set(
        chrono.map((r) => (r.routeName || r.routeSignature || '').trim().toLowerCase())
      );

      const bikeMake = (latest.bikeMake || 'Trek').trim() || 'Trek';
      const bikeModel = (latest.bikeModel || 'Domane SL 6').trim() || 'Domane SL 6';
      const bikeName = formatBikeMakeAndModel(bikeMake, bikeModel, latest.bikeMakeAndModel);

      return {
        bikeKey,
        bikeName,
        bikeMake,
        bikeModel,
        bikeAssumptions: normalizeBikeAssumptions(latest.bikeAssumptions, bikeMake, bikeModel),
        ridesCount: chrono.length,
        ridesChronological: chrono,
        ridesNewestFirst: chrono.slice().reverse(),
        totalDistanceMeters,
        totalDistanceKm,
        shareOfTotalDistancePct:
          grandTotalDistanceM > 0
            ? Number(((totalDistanceMeters / grandTotalDistanceM) * 100).toFixed(1))
            : Number(((chrono.length / Math.max(1, grandTotalRides)) * 100).toFixed(1)),
        shareOfTotalRidesPct: Number(
          ((chrono.length / Math.max(1, grandTotalRides)) * 100).toFixed(1)
        ),
        totalDurationSeconds,
        weightedAvgSpeedKmh,
        meanRideAvgSpeedKmh,
        bestRideAvgSpeedKmh,
        peakMaxSpeedKmh,
        avgPowerWatts,
        peakRideAvgPowerWatts,
        totalCaloriesBurned,
        totalElevationGainM,
        longestRideMeters,
        longestRideDurationSeconds,
        firstRideDateIso: first.dateIso,
        latestRideDateIso: latest.dateIso,
        uniqueRoutesCount: uniqueRouteKeys.size,
      };
    })
    .sort((a, b) => {
      if (b.totalDistanceMeters !== a.totalDistanceMeters) {
        return b.totalDistanceMeters - a.totalDistanceMeters;
      }
      return b.ridesCount - a.ridesCount;
    });
}

export { formatDurationHms };

