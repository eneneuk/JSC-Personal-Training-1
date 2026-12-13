import { BikeAssumptions, CycleLogEntry, RunKmSplit, RunLogEntry } from '../types';
import { areRunsSameGeographicRoute, computeRunStaminaScore } from './runTracking';
import { formatBikeMakeAndModel } from './cycleTracking';

export type SplitMovementStatus = 'surge' | 'drop' | 'steady';
export type PacingPatternType =
  | 'negative_split'
  | 'late_fade'
  | 'even_pacing'
  | 'terrain_variable';

export type VarianceDriverCategory = 'terrain' | 'pacing' | 'weather' | 'equipment';
export type VarianceDirection = 'increase' | 'decrease' | 'neutral';

export interface SplitVariancePoint {
  kmIndex: number;
  kmLabel: string;
  splitSeconds: number;
  paceSecPerKm: number;
  speedKmh: number;
  estimatedWatts: number | null;
  elevationDeltaM: number;
  speedDeltaVsPrevSplitKmh: number | null;
  speedDeltaVsSessionAvgKmh: number;
  status: SplitMovementStatus;
}

export interface RouteAttemptVariancePoint {
  id: string;
  attemptNumber: number;
  dateIso: string;
  startedAtIso: string;
  routeName: string;
  distanceKm: number;
  durationSeconds: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  avgPaceSecPerKm: number;
  elevationGainM: number;
  estimatedPowerWatts: number | null;
  caloriesBurned: number;
  speedDeltaVsPrevAttemptKmh: number | null;
  timeDeltaVsPrevAttemptSec: number | null; // positive = faster (saved time), negative = slower
  powerDeltaVsPrevWatts: number | null;
  weatherSummary: string;
  windSpeedKmh: number | null;
  temperatureC: number | null;
  bikeLabel: string | null;
  bikeCategoryLabel: string | null;
}

export interface RouteVarianceDriver {
  category: VarianceDriverCategory;
  direction: VarianceDirection;
  title: string;
  explanation: string;
}

export interface RouteVarianceAnalysis {
  activityType: 'running' | 'cycling';
  routeName: string;
  selectedSessionId: string;
  attemptCount: number;
  selectedAttemptNumber: number;
  selectedAvgSpeedKmh: number;
  selectedPaceSecPerKm: number;
  selectedElevationGainM: number;
  selectedPowerWatts: number | null;
  firstHalfAvgKmh: number | null;
  secondHalfAvgKmh: number | null;
  halfShiftPct: number | null;
  pacingPattern: PacingPatternType;
  pacingLabel: string;
  netRouteSpeedChangeKmh: number | null;
  netRouteTimeSavedSec: number | null;
  deltaVsPrevSpeedKmh: number | null;
  deltaVsPrevTimeSec: number | null;
  strongestSurgeSplit: SplitVariancePoint | null;
  biggestDropSplit: SplitVariancePoint | null;
  splitBreakdown: SplitVariancePoint[];
  attemptTimeline: RouteAttemptVariancePoint[];
  drivers: RouteVarianceDriver[];
  headlineSummary: string;
}

function estimateSplitSpeedKmh(split: RunKmSplit, fallbackAvgSpeedKmh: number): number {
  const pace = split.paceSecPerKm > 0 ? split.paceSecPerKm : split.splitSeconds;
  if (pace > 0 && Number.isFinite(pace)) {
    return Number(Math.min(110, Math.max(2, 3600 / pace)).toFixed(2));
  }
  return Number((fallbackAvgSpeedKmh || 10).toFixed(2));
}

function synthesizeFallbackSplits(
  durationSeconds: number,
  distanceMeters: number,
  elevationGainM: number,
  avgSpeedKmh: number
): RunKmSplit[] {
  const totalKm = Math.max(1, Math.min(20, Math.round(distanceMeters / 1000)));
  const avgSplitSec = Math.max(60, Math.round(durationSeconds / totalKm));
  const out: RunKmSplit[] = [];
  for (let i = 1; i <= totalKm; i++) {
    const hillWave = Math.round(Math.sin((i / Math.max(2, totalKm)) * Math.PI * 2) * (elevationGainM / Math.max(1, totalKm)));
    const splitSec = Math.max(45, Math.round(avgSplitSec + hillWave * 0.45));
    out.push({
      kmIndex: i,
      splitSeconds: splitSec,
      paceSecPerKm: splitSec,
      elevationDeltaM: hillWave,
    });
  }
  return out;
}

function estimateSplitWatts(
  speedKmh: number,
  elevationDeltaM: number,
  bodyweightKg: number,
  bikeAssumptions: BikeAssumptions,
  windSpeedKmh?: number
): number {
  const riderKg = Math.max(35, Math.min(250, bodyweightKg || 76));
  const totalMass = riderKg + bikeAssumptions.estimatedBikeWeightKg;
  const speedMps = Math.max(0.5, speedKmh / 3.6);
  const airMps = speedMps + Math.max(0, windSpeedKmh || 0) / 3.6 * 0.25;
  const grade = Math.max(-0.08, Math.min(0.14, elevationDeltaM / 1000));
  const aero = 0.5 * 1.225 * bikeAssumptions.dragAreaCdaM2 * airMps * airMps * speedMps;
  const rolling = bikeAssumptions.rollingResistanceCrr * totalMass * 9.81 * speedMps;
  const climb = totalMass * 9.81 * grade * speedMps * 0.9;
  const rawWatts = Math.max(35, (aero + rolling + climb) / Math.max(0.7, bikeAssumptions.drivetrainEfficiency));
  const assistFactor = Math.max(0.1, 1 - (bikeAssumptions.ebikeAssistReductionPct || 0) / 100);
  return Math.max(35, Math.min(1200, Math.round(rawWatts * assistFactor)));
}

function buildSplitBreakdown(params: {
  splits: RunKmSplit[];
  avgSpeedKmh: number;
  durationSeconds: number;
  distanceMeters: number;
  elevationGainM: number;
  activityType: 'running' | 'cycling';
  bodyweightKg: number;
  bikeAssumptions?: BikeAssumptions;
  windSpeedKmh?: number;
}): SplitVariancePoint[] {
  const sourceSplits =
    params.splits && params.splits.length > 0
      ? params.splits
      : synthesizeFallbackSplits(
          params.durationSeconds,
          params.distanceMeters,
          params.elevationGainM,
          params.avgSpeedKmh
        );

  const sessionAvg =
    params.avgSpeedKmh > 0
      ? params.avgSpeedKmh
      : sourceSplits.reduce((acc, s) => acc + estimateSplitSpeedKmh(s, 10), 0) /
        Math.max(1, sourceSplits.length);

  const surgeThreshold = params.activityType === 'cycling' ? 0.7 : 0.3;

  return sourceSplits.map((sp, idx) => {
    const speedKmh = estimateSplitSpeedKmh(sp, sessionAvg);
    const prevSpeed =
      idx > 0 ? estimateSplitSpeedKmh(sourceSplits[idx - 1], sessionAvg) : null;
    const speedDeltaVsPrevSplitKmh =
      prevSpeed !== null ? Number((speedKmh - prevSpeed).toFixed(2)) : null;
    const speedDeltaVsSessionAvgKmh = Number((speedKmh - sessionAvg).toFixed(2));
    const elevDelta = Math.round(Number(sp.elevationDeltaM) || 0);

    let status: SplitMovementStatus = 'steady';
    if (speedDeltaVsSessionAvgKmh >= surgeThreshold || (speedDeltaVsPrevSplitKmh !== null && speedDeltaVsPrevSplitKmh >= surgeThreshold * 1.25)) {
      status = 'surge';
    } else if (speedDeltaVsSessionAvgKmh <= -surgeThreshold || (speedDeltaVsPrevSplitKmh !== null && speedDeltaVsPrevSplitKmh <= -surgeThreshold * 1.25)) {
      status = 'drop';
    }

    const estimatedWatts =
      params.activityType === 'cycling' && params.bikeAssumptions
        ? estimateSplitWatts(
            speedKmh,
            elevDelta,
            params.bodyweightKg,
            params.bikeAssumptions,
            params.windSpeedKmh
          )
        : null;

    return {
      kmIndex: sp.kmIndex || idx + 1,
      kmLabel: `KM ${sp.kmIndex || idx + 1}`,
      splitSeconds: sp.splitSeconds,
      paceSecPerKm: sp.paceSecPerKm || sp.splitSeconds,
      speedKmh,
      estimatedWatts,
      elevationDeltaM: elevDelta,
      speedDeltaVsPrevSplitKmh,
      speedDeltaVsSessionAvgKmh,
      status,
    };
  });
}

function classifyPacingPattern(splits: SplitVariancePoint[]): {
  firstHalfAvgKmh: number | null;
  secondHalfAvgKmh: number | null;
  halfShiftPct: number | null;
  pacingPattern: PacingPatternType;
  pacingLabel: string;
} {
  if (splits.length < 2) {
    return {
      firstHalfAvgKmh: splits[0]?.speedKmh ?? null,
      secondHalfAvgKmh: splits[0]?.speedKmh ?? null,
      halfShiftPct: 0,
      pacingPattern: 'even_pacing',
      pacingLabel: 'Single Split Steady',
    };
  }

  const mid = Math.ceil(splits.length / 2);
  const firstHalf = splits.slice(0, mid);
  const secondHalf = splits.slice(mid);
  const firstHalfAvgKmh = Number(
    (firstHalf.reduce((s, x) => s + x.speedKmh, 0) / Math.max(1, firstHalf.length)).toFixed(2)
  );
  const secondHalfAvgKmh = Number(
    (secondHalf.reduce((s, x) => s + x.speedKmh, 0) / Math.max(1, secondHalf.length)).toFixed(2)
  );
  const halfShiftPct =
    firstHalfAvgKmh > 0
      ? Number((((secondHalfAvgKmh - firstHalfAvgKmh) / firstHalfAvgKmh) * 100).toFixed(1))
      : 0;

  const hasHeavyTerrain = splits.some((s) => Math.abs(s.elevationDeltaM) >= 12);

  if (halfShiftPct >= 2.2) {
    return {
      firstHalfAvgKmh,
      secondHalfAvgKmh,
      halfShiftPct,
      pacingPattern: 'negative_split',
      pacingLabel: 'Negative Split Surge',
    };
  }
  if (halfShiftPct <= -2.5) {
    return {
      firstHalfAvgKmh,
      secondHalfAvgKmh,
      halfShiftPct,
      pacingPattern: hasHeavyTerrain ? 'terrain_variable' : 'late_fade',
      pacingLabel: hasHeavyTerrain ? 'Terrain-Driven Dip' : 'Late-Session Fade',
    };
  }
  if (hasHeavyTerrain) {
    return {
      firstHalfAvgKmh,
      secondHalfAvgKmh,
      halfShiftPct,
      pacingPattern: 'terrain_variable',
      pacingLabel: 'Rolling Terrain Response',
    };
  }
  return {
    firstHalfAvgKmh,
    secondHalfAvgKmh,
    halfShiftPct,
    pacingPattern: 'even_pacing',
    pacingLabel: 'Controlled Even Pacing',
  };
}

function clusterSameRouteForVariance<T extends RunLogEntry | CycleLogEntry>(
  allEntries: T[],
  selectedEntry: T
): T[] {
  const normName = (selectedEntry.routeName || '').trim().toLowerCase();
  const matched = allEntries.filter((candidate) => {
    if (candidate.id === selectedEntry.id) return true;
    if (
      selectedEntry.routeSignature &&
      candidate.routeSignature &&
      selectedEntry.routeSignature === candidate.routeSignature
    ) {
      return true;
    }
    if (normName && (candidate.routeName || '').trim().toLowerCase() === normName) {
      return true;
    }
    return areRunsSameGeographicRoute(
      candidate as unknown as RunLogEntry,
      selectedEntry as unknown as RunLogEntry
    );
  });

  return matched.sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso));
}

function buildDrivers(params: {
  activityType: 'running' | 'cycling';
  selected: RouteAttemptVariancePoint;
  previous: RouteAttemptVariancePoint | null;
  baseline: RouteAttemptVariancePoint;
  splits: SplitVariancePoint[];
  strongestSurgeSplit: SplitVariancePoint | null;
  biggestDropSplit: SplitVariancePoint | null;
  halfShiftPct: number | null;
  pacingPattern: PacingPatternType;
  selectedRunOrRide: RunLogEntry | CycleLogEntry;
  previousRunOrRide: RunLogEntry | CycleLogEntry | null;
}): RouteVarianceDriver[] {
  const drivers: RouteVarianceDriver[] = [];
  const {
    activityType,
    selected,
    previous,
    baseline,
    strongestSurgeSplit,
    biggestDropSplit,
    halfShiftPct,
    pacingPattern,
    selectedRunOrRide,
    previousRunOrRide,
  } = params;

  const noun = activityType === 'cycling' ? 'ride' : 'run';

  // 1. Terrain & Elevation driver
  const climbSplit = biggestDropSplit && biggestDropSplit.elevationDeltaM > 2
    ? biggestDropSplit
    : params.splits.reduce<SplitVariancePoint | null>(
        (best, s) => (!best || s.elevationDeltaM > best.elevationDeltaM ? s : best),
        null
      );
  const fastDescentSplit = strongestSurgeSplit && strongestSurgeSplit.elevationDeltaM < -2
    ? strongestSurgeSplit
    : params.splits.reduce<SplitVariancePoint | null>(
        (best, s) => (!best || s.elevationDeltaM < best.elevationDeltaM ? s : best),
        null
      );

  if (climbSplit && climbSplit.elevationDeltaM >= 4) {
    const dir: VarianceDirection =
      climbSplit.speedDeltaVsSessionAvgKmh < 0 ? 'decrease' : 'increase';
    const powerNote =
      activityType === 'cycling' && climbSplit.estimatedWatts
        ? ` while output spiked to ~${climbSplit.estimatedWatts}W`
        : '';
    drivers.push({
      category: 'terrain',
      direction: dir,
      title: `Gradient Load on ${climbSplit.kmLabel} (+${climbSplit.elevationDeltaM}m climb)`,
      explanation: `${climbSplit.kmLabel} climbed +${climbSplit.elevationDeltaM}m, moving speed to ${climbSplit.speedKmh.toFixed(1)} km/h (${climbSplit.speedDeltaVsSessionAvgKmh >= 0 ? '+' : ''}${climbSplit.speedDeltaVsSessionAvgKmh.toFixed(1)} km/h vs session avg)${powerNote}.`,
    });
  } else if (fastDescentSplit && fastDescentSplit.elevationDeltaM <= -3) {
    drivers.push({
      category: 'terrain',
      direction: 'increase',
      title: `Downhill Momentum Gain on ${fastDescentSplit.kmLabel} (${fastDescentSplit.elevationDeltaM}m)`,
      explanation: `Gravity assistance down ${fastDescentSplit.kmLabel} lifted split speed to ${fastDescentSplit.speedKmh.toFixed(1)} km/h (+${Math.max(0, fastDescentSplit.speedDeltaVsSessionAvgKmh).toFixed(1)} km/h above route average).`,
    });
  } else {
    drivers.push({
      category: 'terrain',
      direction: 'neutral',
      title: `Relatively Flat Profile (${selected.elevationGainM}m total gain)`,
      explanation: `Low elevation variance across this ${noun} means speed changes mostly reflect pacing control and wind exposure rather than steep hills.`,
    });
  }

  // 2. Pacing drift / Negative vs Positive Split driver
  if (halfShiftPct !== null && params.splits.length >= 2) {
    const dir: VarianceDirection =
      pacingPattern === 'negative_split'
        ? 'increase'
        : pacingPattern === 'late_fade' || pacingPattern === 'terrain_variable'
          ? 'decrease'
          : 'neutral';
    const splitNote = strongestSurgeSplit
      ? ` Peak surge occurred on ${strongestSurgeSplit.kmLabel} at ${strongestSurgeSplit.speedKmh.toFixed(1)} km/h.`
      : '';
    drivers.push({
      category: 'pacing',
      direction: dir,
      title:
        pacingPattern === 'negative_split'
          ? `Second-Half Speed Increase (+${Math.abs(halfShiftPct).toFixed(1)}%)`
          : pacingPattern === 'late_fade'
            ? `Second-Half Pace Decrease (${halfShiftPct.toFixed(1)}%)`
            : `Even Split Control (${halfShiftPct >= 0 ? '+' : ''}${halfShiftPct.toFixed(1)}% shift)`,
      explanation:
        pacingPattern === 'negative_split'
          ? `You finished stronger than you started, conserving early glycogen and kicking late across the back half of this route.${splitNote}`
          : pacingPattern === 'late_fade'
            ? `Speed dropped by ${Math.abs(halfShiftPct).toFixed(1)}% in the second half—indicating an aggressive opening km or late muscular fatigue.${splitNote}`
            : `Half-to-half speed variance stayed tightly balanced within ±2.5%.${splitNote}`,
    });
  }

  // 3. Weather / Wind resistance driver
  const curW = selectedRunOrRide.weather;
  const prevW = previousRunOrRide?.weather;
  if (curW) {
    const windDelta =
      prevW && typeof prevW.windSpeedKmh === 'number'
        ? Number((curW.windSpeedKmh - prevW.windSpeedKmh).toFixed(1))
        : null;
    const isToughWeather =
      curW.windSpeedKmh >= 18 ||
      curW.precipProbabilityPct >= 50 ||
      /rain|storm|drizzle|wind|gale/i.test(`${curW.conditionType} ${curW.conditionText}`);
    drivers.push({
      category: 'weather',
      direction: isToughWeather ? 'decrease' : curW.windSpeedKmh <= 10 ? 'increase' : 'neutral',
      title: `Conditions: ${Math.round(curW.temperatureC)}°C · ${curW.conditionText} (${Math.round(curW.windSpeedKmh)} km/h wind)`,
      explanation:
        windDelta !== null && Math.abs(windDelta) >= 4
          ? `Wind shifted by ${windDelta > 0 ? `+${windDelta}` : windDelta} km/h vs previous route attempt, ${windDelta > 0 ? 'increasing aerodynamic drag on exposed sections.' : 'lowering headwind resistance along the corridor.'}`
          : isToughWeather
            ? `Heavier air/surface conditions (${Math.round(curW.windSpeedKmh)} km/h wind) explain why maintaining identical effort yields slightly lower road speed.`
            : `Clean conditions (${Math.round(curW.temperatureC)}°C, ${Math.round(curW.windSpeedKmh)} km/h wind) supported efficient aerobic pacing.`,
    });
  }

  // 4. Equipment (Cycling bike switch) OR Longitudinal Route Progression
  if (activityType === 'cycling') {
    const curCycle = selectedRunOrRide as CycleLogEntry;
    const prevCycle = previousRunOrRide as CycleLogEntry | null;
    if (
      prevCycle &&
      (prevCycle.bikeMake !== curCycle.bikeMake || prevCycle.bikeModel !== curCycle.bikeModel)
    ) {
      const cdaDiff = Number(
        ((curCycle.bikeAssumptions.dragAreaCdaM2 - prevCycle.bikeAssumptions.dragAreaCdaM2) * 1000).toFixed(0)
      );
      drivers.push({
        category: 'equipment',
        direction: cdaDiff < 0 ? 'increase' : cdaDiff > 0 ? 'decrease' : 'neutral',
        title: `Bike Change: ${formatBikeMakeAndModel(prevCycle.bikeMake, prevCycle.bikeModel)} → ${formatBikeMakeAndModel(curCycle.bikeMake, curCycle.bikeModel)}`,
        explanation:
          cdaDiff < 0
            ? `Switching to the lighter/more aero ${curCycle.bikeMake} ${curCycle.bikeModel} (${curCycle.bikeAssumptions.categoryLabel}) cut drag profile and helped speed rise.`
            : `Riding the heavier/higher-Crr ${curCycle.bikeMake} ${curCycle.bikeModel} (${curCycle.bikeAssumptions.categoryLabel}) increases rolling & aero wattage required per km/h.`,
      });
    } else if (previous) {
      const spdDiff = selected.speedDeltaVsPrevAttemptKmh ?? 0;
      const wattsDiff = selected.powerDeltaVsPrevWatts ?? 0;
      drivers.push({
        category: 'equipment',
        direction: spdDiff > 0.25 ? 'increase' : spdDiff < -0.25 ? 'decrease' : 'neutral',
        title: `${curCycle.bikeMake} ${curCycle.bikeModel} Route Output (${selected.estimatedPowerWatts ?? curCycle.estimatedPowerWatts}W)`,
        explanation:
          wattsDiff !== 0
            ? `On the same bike, average power shifted ${wattsDiff > 0 ? `+${wattsDiff}W` : `${wattsDiff}W`} vs prior attempt, driving a ${spdDiff >= 0 ? `+${spdDiff.toFixed(1)}` : spdDiff.toFixed(1)} km/h change.`
            : `Consistent bike setup (${curCycle.bikeAssumptions.categoryLabel}, ~${curCycle.bikeAssumptions.estimatedBikeWeightKg}kg) isolates fitness & cadence improvements on this route.`,
      });
    }
  } else if (previous && selected.attemptNumber > 1) {
    const curStamina = computeRunStaminaScore(selectedRunOrRide as RunLogEntry);
    const baseStamina = computeRunStaminaScore(params.baseline ? (previousRunOrRide as RunLogEntry) : (selectedRunOrRide as RunLogEntry));
    const speedDeltaVsFirst = Number((selected.avgSpeedKmh - baseline.avgSpeedKmh).toFixed(2));
    drivers.push({
      category: 'pacing',
      direction: speedDeltaVsFirst > 0.15 ? 'increase' : speedDeltaVsFirst < -0.15 ? 'decrease' : 'neutral',
      title: `Route Progression Across ${selected.attemptNumber} Attempts`,
      explanation: `Speed changed by ${speedDeltaVsFirst >= 0 ? '+' : ''}${speedDeltaVsFirst.toFixed(1)} km/h vs attempt #1 (${curStamina >= baseStamina ? 'higher' : 'adjusted'} aerobic stamina output index ${curStamina}).`,
    });
  }

  return drivers.slice(0, 4);
}

export function analyzeRunRouteVariance(
  allRuns: RunLogEntry[],
  selectedRunId?: string | null
): RouteVarianceAnalysis | null {
  if (!allRuns || allRuns.length === 0) return null;
  const selectedRun =
    (selectedRunId ? allRuns.find((r) => r.id === selectedRunId) : null) || allRuns[0];
  if (!selectedRun) return null;

  const chrono = clusterSameRouteForVariance(allRuns, selectedRun);
  const selectedIdx = Math.max(0, chrono.findIndex((r) => r.id === selectedRun.id));
  const previousRun = selectedIdx > 0 ? chrono[selectedIdx - 1] : null;
  const baselineRun = chrono[0];

  const splitBreakdown = buildSplitBreakdown({
    splits: selectedRun.splits,
    avgSpeedKmh: selectedRun.avgSpeedKmh,
    durationSeconds: selectedRun.durationSeconds,
    distanceMeters: selectedRun.distanceMeters,
    elevationGainM: selectedRun.elevationGainM,
    activityType: 'running',
    bodyweightKg: selectedRun.bodyweightKgUsed,
    windSpeedKmh: selectedRun.weather?.windSpeedKmh,
  });

  const { firstHalfAvgKmh, secondHalfAvgKmh, halfShiftPct, pacingPattern, pacingLabel } =
    classifyPacingPattern(splitBreakdown);

  const strongestSurgeSplit = splitBreakdown.reduce<SplitVariancePoint | null>(
    (best, sp) => (!best || sp.speedKmh > best.speedKmh ? sp : best),
    null
  );
  const biggestDropSplit = splitBreakdown.reduce<SplitVariancePoint | null>(
    (worst, sp) => (!worst || sp.speedKmh < worst.speedKmh ? sp : worst),
    null
  );

  const attemptTimeline: RouteAttemptVariancePoint[] = chrono.map((run, idx) => {
    const prev = idx > 0 ? chrono[idx - 1] : null;
    const speedDelta = prev
      ? Number((run.avgSpeedKmh - prev.avgSpeedKmh).toFixed(2))
      : null;
    const prevNormDuration =
      prev && prev.distanceMeters > 0
        ? Math.round((prev.durationSeconds / prev.distanceMeters) * run.distanceMeters)
        : prev?.durationSeconds ?? null;
    const timeDelta =
      prevNormDuration !== null ? prevNormDuration - run.durationSeconds : null;

    return {
      id: run.id,
      attemptNumber: idx + 1,
      dateIso: run.dateIso,
      startedAtIso: run.startedAtIso,
      routeName: run.routeName,
      distanceKm: Number((run.distanceMeters / 1000).toFixed(2)),
      durationSeconds: run.durationSeconds,
      avgSpeedKmh: run.avgSpeedKmh,
      maxSpeedKmh: run.maxSpeedKmh,
      avgPaceSecPerKm: run.avgPaceSecPerKm,
      elevationGainM: run.elevationGainM,
      estimatedPowerWatts: null,
      caloriesBurned: run.caloriesBurned,
      speedDeltaVsPrevAttemptKmh: speedDelta,
      timeDeltaVsPrevAttemptSec: timeDelta,
      powerDeltaVsPrevWatts: null,
      weatherSummary: run.weather
        ? `${Math.round(run.weather.temperatureC)}°C · ${run.weather.conditionText}`
        : 'Weather N/A',
      windSpeedKmh: run.weather?.windSpeedKmh ?? null,
      temperatureC: run.weather?.temperatureC ?? null,
      bikeLabel: null,
      bikeCategoryLabel: null,
    };
  });

  const selectedAttempt = attemptTimeline[selectedIdx];
  const prevAttempt = selectedIdx > 0 ? attemptTimeline[selectedIdx - 1] : null;
  const baselineAttempt = attemptTimeline[0];

  const netRouteSpeedChangeKmh =
    selectedIdx > 0
      ? Number((selectedRun.avgSpeedKmh - baselineRun.avgSpeedKmh).toFixed(2))
      : null;
  const baseNormSec =
    baselineRun.distanceMeters > 0
      ? Math.round((baselineRun.durationSeconds / baselineRun.distanceMeters) * selectedRun.distanceMeters)
      : baselineRun.durationSeconds;
  const netRouteTimeSavedSec = selectedIdx > 0 ? baseNormSec - selectedRun.durationSeconds : null;

  const drivers = buildDrivers({
    activityType: 'running',
    selected: selectedAttempt,
    previous: prevAttempt,
    baseline: baselineAttempt,
    splits: splitBreakdown,
    strongestSurgeSplit,
    biggestDropSplit,
    halfShiftPct,
    pacingPattern,
    selectedRunOrRide: selectedRun,
    previousRunOrRide: previousRun,
  });

  const headlineSummary =
    netRouteSpeedChangeKmh !== null
      ? `Attempt #${selectedIdx + 1} vs Baseline: ${netRouteSpeedChangeKmh >= 0 ? '+' : ''}${netRouteSpeedChangeKmh.toFixed(1)} km/h (${pacingLabel}).`
      : `${pacingLabel}: fastest km at ${strongestSurgeSplit?.speedKmh.toFixed(1) ?? selectedRun.avgSpeedKmh.toFixed(1)} km/h, slowest at ${biggestDropSplit?.speedKmh.toFixed(1) ?? selectedRun.avgSpeedKmh.toFixed(1)} km/h.`;

  return {
    activityType: 'running',
    routeName: selectedRun.routeName,
    selectedSessionId: selectedRun.id,
    attemptCount: chrono.length,
    selectedAttemptNumber: selectedIdx + 1,
    selectedAvgSpeedKmh: selectedRun.avgSpeedKmh,
    selectedPaceSecPerKm: selectedRun.avgPaceSecPerKm,
    selectedElevationGainM: selectedRun.elevationGainM,
    selectedPowerWatts: null,
    firstHalfAvgKmh,
    secondHalfAvgKmh,
    halfShiftPct,
    pacingPattern,
    pacingLabel,
    netRouteSpeedChangeKmh,
    netRouteTimeSavedSec,
    deltaVsPrevSpeedKmh: selectedAttempt.speedDeltaVsPrevAttemptKmh,
    deltaVsPrevTimeSec: selectedAttempt.timeDeltaVsPrevAttemptSec,
    strongestSurgeSplit,
    biggestDropSplit,
    splitBreakdown,
    attemptTimeline,
    drivers,
    headlineSummary,
  };
}

export function analyzeCycleRouteVariance(
  allRides: CycleLogEntry[],
  selectedRideId?: string | null
): RouteVarianceAnalysis | null {
  if (!allRides || allRides.length === 0) return null;
  const selectedRide =
    (selectedRideId ? allRides.find((r) => r.id === selectedRideId) : null) || allRides[0];
  if (!selectedRide) return null;

  const chrono = clusterSameRouteForVariance(allRides, selectedRide);
  const selectedIdx = Math.max(0, chrono.findIndex((r) => r.id === selectedRide.id));
  const previousRide = selectedIdx > 0 ? chrono[selectedIdx - 1] : null;
  const baselineRide = chrono[0];

  const splitBreakdown = buildSplitBreakdown({
    splits: selectedRide.splits,
    avgSpeedKmh: selectedRide.avgSpeedKmh,
    durationSeconds: selectedRide.durationSeconds,
    distanceMeters: selectedRide.distanceMeters,
    elevationGainM: selectedRide.elevationGainM,
    activityType: 'cycling',
    bodyweightKg: selectedRide.bodyweightKgUsed,
    bikeAssumptions: selectedRide.bikeAssumptions,
    windSpeedKmh: selectedRide.weather?.windSpeedKmh,
  });

  const { firstHalfAvgKmh, secondHalfAvgKmh, halfShiftPct, pacingPattern, pacingLabel } =
    classifyPacingPattern(splitBreakdown);

  const strongestSurgeSplit = splitBreakdown.reduce<SplitVariancePoint | null>(
    (best, sp) => (!best || sp.speedKmh > best.speedKmh ? sp : best),
    null
  );
  const biggestDropSplit = splitBreakdown.reduce<SplitVariancePoint | null>(
    (worst, sp) => (!worst || sp.speedKmh < worst.speedKmh ? sp : worst),
    null
  );

  const attemptTimeline: RouteAttemptVariancePoint[] = chrono.map((ride, idx) => {
    const prev = idx > 0 ? chrono[idx - 1] : null;
    const speedDelta = prev
      ? Number((ride.avgSpeedKmh - prev.avgSpeedKmh).toFixed(2))
      : null;
    const prevNormDuration =
      prev && prev.distanceMeters > 0
        ? Math.round((prev.durationSeconds / prev.distanceMeters) * ride.distanceMeters)
        : prev?.durationSeconds ?? null;
    const timeDelta =
      prevNormDuration !== null ? prevNormDuration - ride.durationSeconds : null;
    const powerDelta = prev
      ? Math.round((ride.estimatedPowerWatts || 0) - (prev.estimatedPowerWatts || 0))
      : null;

    return {
      id: ride.id,
      attemptNumber: idx + 1,
      dateIso: ride.dateIso,
      startedAtIso: ride.startedAtIso,
      routeName: ride.routeName,
      distanceKm: Number((ride.distanceMeters / 1000).toFixed(2)),
      durationSeconds: ride.durationSeconds,
      avgSpeedKmh: ride.avgSpeedKmh,
      maxSpeedKmh: ride.maxSpeedKmh,
      avgPaceSecPerKm: ride.avgPaceSecPerKm,
      elevationGainM: ride.elevationGainM,
      estimatedPowerWatts: ride.estimatedPowerWatts,
      caloriesBurned: ride.caloriesBurned,
      speedDeltaVsPrevAttemptKmh: speedDelta,
      timeDeltaVsPrevAttemptSec: timeDelta,
      powerDeltaVsPrevWatts: powerDelta,
      weatherSummary: ride.weather
        ? `${Math.round(ride.weather.temperatureC)}°C · ${ride.weather.conditionText}`
        : 'Weather N/A',
      windSpeedKmh: ride.weather?.windSpeedKmh ?? null,
      temperatureC: ride.weather?.temperatureC ?? null,
      bikeLabel: formatBikeMakeAndModel(ride.bikeMake, ride.bikeModel, ride.bikeMakeAndModel),
      bikeCategoryLabel: ride.bikeAssumptions?.categoryLabel || null,
    };
  });

  const selectedAttempt = attemptTimeline[selectedIdx];
  const prevAttempt = selectedIdx > 0 ? attemptTimeline[selectedIdx - 1] : null;
  const baselineAttempt = attemptTimeline[0];

  const netRouteSpeedChangeKmh =
    selectedIdx > 0
      ? Number((selectedRide.avgSpeedKmh - baselineRide.avgSpeedKmh).toFixed(2))
      : null;
  const baseNormSec =
    baselineRide.distanceMeters > 0
      ? Math.round((baselineRide.durationSeconds / baselineRide.distanceMeters) * selectedRide.distanceMeters)
      : baselineRide.durationSeconds;
  const netRouteTimeSavedSec = selectedIdx > 0 ? baseNormSec - selectedRide.durationSeconds : null;

  const drivers = buildDrivers({
    activityType: 'cycling',
    selected: selectedAttempt,
    previous: prevAttempt,
    baseline: baselineAttempt,
    splits: splitBreakdown,
    strongestSurgeSplit,
    biggestDropSplit,
    halfShiftPct,
    pacingPattern,
    selectedRunOrRide: selectedRide,
    previousRunOrRide: previousRide,
  });

  const headlineSummary =
    netRouteSpeedChangeKmh !== null
      ? `Attempt #${selectedIdx + 1} (${selectedRide.bikeMake} ${selectedRide.bikeModel}): ${netRouteSpeedChangeKmh >= 0 ? '+' : ''}${netRouteSpeedChangeKmh.toFixed(1)} km/h vs baseline (${pacingLabel}).`
      : `${pacingLabel}: peak km at ${strongestSurgeSplit?.speedKmh.toFixed(1) ?? selectedRide.avgSpeedKmh.toFixed(1)} km/h (~${strongestSurgeSplit?.estimatedWatts ?? selectedRide.estimatedPowerWatts}W).`;

  return {
    activityType: 'cycling',
    routeName: selectedRide.routeName,
    selectedSessionId: selectedRide.id,
    attemptCount: chrono.length,
    selectedAttemptNumber: selectedIdx + 1,
    selectedAvgSpeedKmh: selectedRide.avgSpeedKmh,
    selectedPaceSecPerKm: selectedRide.avgPaceSecPerKm,
    selectedElevationGainM: selectedRide.elevationGainM,
    selectedPowerWatts: selectedRide.estimatedPowerWatts,
    firstHalfAvgKmh,
    secondHalfAvgKmh,
    halfShiftPct,
    pacingPattern,
    pacingLabel,
    netRouteSpeedChangeKmh,
    netRouteTimeSavedSec,
    deltaVsPrevSpeedKmh: selectedAttempt.speedDeltaVsPrevAttemptKmh,
    deltaVsPrevTimeSec: selectedAttempt.timeDeltaVsPrevAttemptSec,
    strongestSurgeSplit,
    biggestDropSplit,
    splitBreakdown,
    attemptTimeline,
    drivers,
    headlineSummary,
  };
}
