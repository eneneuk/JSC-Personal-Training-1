import { ActivityWeatherSnapshot, BLUEPRINT_CONSTRAINTS } from '../types';

const liveWeatherCache = new Map<
  string,
  { expiresAtMs: number; snapshot: ActivityWeatherSnapshot }
>();

function clampNum(value: unknown, min: number, max: number, fallback: number, decimals = 1): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, Math.min(max, n));
  if (decimals === 0) return Math.round(clamped);
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

export function inferOpenWeatherIconCode(
  conditionTypeRaw?: string,
  conditionTextRaw?: string,
  isDaytime = true
): string {
  const combined = `${conditionTypeRaw || ''} ${conditionTextRaw || ''}`.toUpperCase();
  const dn = isDaytime ? 'd' : 'n';
  if (combined.includes('THUNDER') || combined.includes('STORM') || combined.includes('LIGHTNING')) {
    return `11${dn}`;
  }
  if (
    combined.includes('SNOW') ||
    combined.includes('BLIZZARD') ||
    combined.includes('SLEET') ||
    combined.includes('HAIL') ||
    combined.includes('ICE')
  ) {
    return `13${dn}`;
  }
  if (
    combined.includes('HEAVY_RAIN') ||
    combined.includes('DOWNPOUR') ||
    combined.includes('SHOWER') ||
    combined.includes('DRIZZLE')
  ) {
    return `09${dn}`;
  }
  if (combined.includes('RAIN')) {
    return `10${dn}`;
  }
  if (combined.includes('FOG') || combined.includes('MIST') || combined.includes('HAZE')) {
    return `50${dn}`;
  }
  if (combined.includes('OVERCAST')) {
    return `04${dn}`;
  }
  if (combined.includes('MOSTLY_CLOUDY') || combined.includes('SCATTERED')) {
    return `03${dn}`;
  }
  if (combined.includes('PARTLY_CLOUDY') || combined.includes('CLOUD')) {
    return `02${dn}`;
  }
  if (combined.includes('CLEAR') || combined.includes('SUNNY')) {
    return `01${dn}`;
  }
  return `02${dn}`;
}

export function resolveWeatherIconUrl(
  w?: Pick<
    ActivityWeatherSnapshot,
    'iconCode' | 'iconBaseUri' | 'conditionType' | 'conditionText' | 'isDaytime'
  > | null
): string {
  if (!w) return '';
  const rawUri = typeof w.iconBaseUri === 'string' ? w.iconBaseUri.trim() : '';
  // Built-in vector weather icons render natively without any third-party OpenWeatherMap asset dependency
  if (rawUri && !rawUri.includes('openweathermap.org') && /^data:image\//i.test(rawUri)) {
    return rawUri;
  }
  return '';
}

export function normalizeWeatherSnapshot(raw: unknown): ActivityWeatherSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const w = raw as Record<string, unknown>;

  const capturedRaw = typeof w.capturedAtIso === 'string' ? w.capturedAtIso.trim() : '';
  const capturedAtIso =
    capturedRaw.length >= 10 && capturedRaw.length <= 40
      ? capturedRaw
      : new Date().toISOString().slice(0, 24);

  const conditionTextRaw =
    typeof w.conditionText === 'string' ? w.conditionText.trim() : 'Partly Cloudy';
  const conditionText =
    conditionTextRaw.slice(0, BLUEPRINT_CONSTRAINTS.WEATHER_DESC_MAX) || 'Partly Cloudy';

  const conditionTypeRaw =
    typeof w.conditionType === 'string' ? w.conditionType.trim() : 'PARTLY_CLOUDY';
  const conditionType = conditionTypeRaw.slice(0, 60) || 'PARTLY_CLOUDY';

  const windCardinalRaw = typeof w.windCardinal === 'string' ? w.windCardinal.trim() : 'WSW';
  const windCardinal = windCardinalRaw.slice(0, 20) || 'WSW';

  const provider: ActivityWeatherSnapshot['provider'] =
    w.provider === 'openweathermap' ||
    w.provider === 'google_weather' ||
    w.provider === 'open_meteo' ||
    w.provider === 'regional_estimate_fallback'
      ? w.provider
      : 'regional_estimate_fallback';

  const isDaytime = typeof w.isDaytime === 'boolean' ? w.isDaytime : true;
  const iconCodeRaw = typeof w.iconCode === 'string' ? w.iconCode.trim().slice(0, 16) : '';
  const resolvedIconCode =
    iconCodeRaw.length >= 2
      ? iconCodeRaw
      : inferOpenWeatherIconCode(conditionType, conditionText, isDaytime);

  const out: ActivityWeatherSnapshot = {
    capturedAtIso,
    temperatureC: clampNum(w.temperatureC, -50, 60, 12.5, 1),
    feelsLikeC: clampNum(w.feelsLikeC, -60, 70, 11.2, 1),
    conditionText,
    conditionType,
    iconCode: resolvedIconCode,
    iconBaseUri: '',
    windSpeedKmh: clampNum(w.windSpeedKmh, 0, 250, 12, 1),
    windCardinal,
    humidityPct: clampNum(w.humidityPct, 0, 100, 68, 0),
    precipProbabilityPct: clampNum(w.precipProbabilityPct, 0, 100, 15, 0),
    provider,
  };

  if (typeof w.windDegrees === 'number' && Number.isFinite(w.windDegrees)) {
    out.windDegrees = clampNum(w.windDegrees, 0, 360, 240, 0);
  }
  if (typeof w.windGustKmh === 'number' && Number.isFinite(w.windGustKmh)) {
    out.windGustKmh = clampNum(w.windGustKmh, 0, 300, 20, 1);
  }
  if (typeof w.precipMm === 'number' && Number.isFinite(w.precipMm)) {
    out.precipMm = clampNum(w.precipMm, 0, 500, 0, 1);
  }
  if (typeof w.uvIndex === 'number' && Number.isFinite(w.uvIndex)) {
    out.uvIndex = clampNum(w.uvIndex, 0, 20, 2, 0);
  }
  if (typeof w.cloudCoverPct === 'number' && Number.isFinite(w.cloudCoverPct)) {
    out.cloudCoverPct = clampNum(w.cloudCoverPct, 0, 100, 40, 0);
  }
  if (typeof w.isDaytime === 'boolean') {
    out.isDaytime = w.isDaytime;
  }

  return out;
}

export function buildRegionalFallbackWeather(
  lat: number,
  lng: number,
  timestampIso?: string
): ActivityWeatherSnapshot {
  const dt = timestampIso ? new Date(timestampIso) : new Date();
  const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const month = safeDt.getUTCMonth(); // 0..11
  const hour = safeDt.getUTCHours();
  const seed = Math.abs(Math.sin((lat || 52.27) * 19.3 + (lng || -0.6) * 11.7 + safeDt.getUTCDate() * 3.1));

  // UK Midlands seasonal baseline + diurnal variation
  const seasonalBaseC = [5.5, 6.2, 8.8, 11.5, 14.8, 17.8, 19.6, 19.2, 16.4, 12.6, 8.6, 6.1][month] ?? 12;
  const diurnal = hour >= 6 && hour <= 19 ? Math.sin(((hour - 6) / 13) * Math.PI) * 3.8 : -2.2;
  const tempC = Number((seasonalBaseC + diurnal + (seed - 0.5) * 2.6).toFixed(1));
  const windKmh = Number((8 + seed * 16).toFixed(1));
  const feelsLikeC = Number((tempC - (windKmh > 14 ? 1.8 : 0.7)).toFixed(1));

  const cardinals = ['W', 'WSW', 'SW', 'NW', 'S', 'NNW', 'ENE'] as const;
  const cardinalIdx = Math.floor(seed * cardinals.length) % cardinals.length;
  const windDeg = [270, 248, 225, 315, 180, 337, 68][cardinalIdx] ?? 248;

  const conditionPool: Array<{
    type: string;
    text: string;
    rainProb: number;
    precipMm: number;
    humidity: number;
    clouds: number;
  }> = [
    { type: 'PARTLY_CLOUDY', text: 'Partly Cloudy', rainProb: 15, precipMm: 0, humidity: 64, clouds: 42 },
    { type: 'MOSTLY_CLEAR', text: 'Mostly Clear', rainProb: 10, precipMm: 0, humidity: 58, clouds: 18 },
    { type: 'OVERCAST', text: 'Overcast & Mild', rainProb: 25, precipMm: 0.1, humidity: 74, clouds: 82 },
    { type: 'LIGHT_RAIN', text: 'Light Passing Drizzle', rainProb: 60, precipMm: 0.8, humidity: 86, clouds: 90 },
  ];
  const picked = conditionPool[Math.floor(seed * 10) % conditionPool.length];
  const isDaytime = hour >= 7 && hour <= 19;
  const iconCode = inferOpenWeatherIconCode(picked.type, picked.text, isDaytime);

  return {
    capturedAtIso: safeDt.toISOString(),
    temperatureC: Math.max(-25, Math.min(45, tempC)),
    feelsLikeC: Math.max(-30, Math.min(48, feelsLikeC)),
    conditionText: picked.text,
    conditionType: picked.type,
    iconCode,
    iconBaseUri: '',
    windSpeedKmh: windKmh,
    windCardinal: cardinals[cardinalIdx],
    windDegrees: windDeg,
    windGustKmh: Number((windKmh * 1.38).toFixed(1)),
    humidityPct: picked.humidity,
    precipProbabilityPct: picked.rainProb,
    precipMm: picked.precipMm,
    uvIndex: isDaytime ? (month >= 4 && month <= 8 ? 5 : 2) : 0,
    cloudCoverPct: picked.clouds,
    isDaytime,
    provider: 'regional_estimate_fallback',
  };
}

function degreesToCompassCardinal(degRaw: unknown): string {
  const deg = Number(degRaw);
  if (!Number.isFinite(deg)) return 'W';
  const cardinals = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ];
  const normalized = ((deg % 360) + 360) % 360;
  return cardinals[Math.round(normalized / 22.5) % 16] || 'W';
}

function mapWmoWeatherCodeClient(wmoCode: number): { conditionType: string; conditionText: string } {
  if (wmoCode === 0) return { conditionType: 'CLEAR', conditionText: 'Clear Sky' };
  if (wmoCode === 1) return { conditionType: 'MOSTLY_CLEAR', conditionText: 'Mainly Clear' };
  if (wmoCode === 2) return { conditionType: 'PARTLY_CLOUDY', conditionText: 'Partly Cloudy' };
  if (wmoCode === 3) return { conditionType: 'OVERCAST', conditionText: 'Overcast' };
  if (wmoCode === 45 || wmoCode === 48) return { conditionType: 'FOG', conditionText: 'Mist & Fog' };
  if (wmoCode >= 51 && wmoCode <= 57) return { conditionType: 'DRIZZLE', conditionText: 'Light Drizzle' };
  if (wmoCode === 61 || wmoCode === 80) return { conditionType: 'LIGHT_RAIN', conditionText: 'Light Rain' };
  if (wmoCode === 63 || wmoCode === 81) return { conditionType: 'RAIN', conditionText: 'Moderate Rain' };
  if (wmoCode === 65 || wmoCode === 82 || wmoCode === 66 || wmoCode === 67) {
    return { conditionType: 'HEAVY_RAIN', conditionText: 'Heavy Rain' };
  }
  if ((wmoCode >= 71 && wmoCode <= 77) || wmoCode === 85 || wmoCode === 86) {
    return { conditionType: 'SNOW', conditionText: 'Snow Showers' };
  }
  if (wmoCode >= 95) return { conditionType: 'THUNDERSTORM', conditionText: 'Thunderstorm' };
  return { conditionType: 'PARTLY_CLOUDY', conditionText: 'Partly Cloudy' };
}

async function fetchDirectOpenMeteoWeather(
  lat: number,
  lng: number,
  timestampIso?: string
): Promise<ActivityWeatherSnapshot | null> {
  const parsedMs = timestampIso ? Date.parse(timestampIso) : Date.now();
  const targetMs = Number.isFinite(parsedMs) ? parsedMs : Date.now();
  const ageMs = Date.now() - targetMs;
  const isLive = ageMs <= 45 * 60 * 1000 && ageMs >= -3 * 3600 * 1000;
  const isRecentHist = ageMs > 45 * 60 * 1000 && ageMs <= 7 * 24 * 3600 * 1000;
  if (!isLive && !isRecentHist) return null;

  try {
    const url = isLive
      ? `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(
          4
        )}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=precipitation_probability,uv_index&forecast_days=1&wind_speed_unit=kmh&timezone=UTC`
      : `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(
          4
        )}&past_days=7&forecast_days=1&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,is_day&wind_speed_unit=kmh&timezone=UTC`;

    const resp = await fetch(url, {
      signal:
        typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
          ? AbortSignal.timeout(4500)
          : undefined,
    });
    if (!resp.ok) return null;

    const json = (await resp.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        is_day?: number;
        precipitation?: number;
        weather_code?: number;
        cloud_cover?: number;
        wind_speed_10m?: number;
        wind_direction_10m?: number;
        wind_gusts_10m?: number;
      };
      hourly?: {
        time?: string[];
        temperature_2m?: Array<number | null>;
        apparent_temperature?: Array<number | null>;
        relative_humidity_2m?: Array<number | null>;
        precipitation_probability?: Array<number | null>;
        precipitation?: Array<number | null>;
        weather_code?: Array<number | null>;
        cloud_cover?: Array<number | null>;
        wind_speed_10m?: Array<number | null>;
        wind_direction_10m?: Array<number | null>;
        wind_gusts_10m?: Array<number | null>;
        uv_index?: Array<number | null>;
        is_day?: Array<number | null>;
      };
    };

    if (isLive && json.current && typeof json.current.temperature_2m === 'number') {
      const c = json.current;
      const wmo = mapWmoWeatherCodeClient(Number(c.weather_code) || 0);
      const isDaytime = c.is_day !== 0;
      const iconCode = inferOpenWeatherIconCode(wmo.conditionType, wmo.conditionText, isDaytime);
      const precipMm = Math.max(0, Number(c.precipitation) || 0);
      const cloudCoverPct = Math.max(0, Math.min(100, Math.round(Number(c.cloud_cover) || 0)));
      const targetHourPrefix = new Date(targetMs).toISOString().slice(0, 13);
      let hourlyPop: number | null = null;
      let hourlyUv: number | null = null;
      if (Array.isArray(json.hourly?.time)) {
        const idx = json.hourly.time.findIndex((t) => String(t).startsWith(targetHourPrefix));
        if (idx >= 0) {
          if (typeof json.hourly.precipitation_probability?.[idx] === 'number') {
            hourlyPop = json.hourly.precipitation_probability[idx];
          }
          if (typeof json.hourly.uv_index?.[idx] === 'number') {
            hourlyUv = json.hourly.uv_index[idx];
          }
        }
      }
      const precipProbabilityPct =
        hourlyPop !== null
          ? Math.max(0, Math.min(100, Math.round(hourlyPop)))
          : precipMm > 0 ||
              wmo.conditionType.includes('RAIN') ||
              wmo.conditionType.includes('DRIZZLE') ||
              wmo.conditionType.includes('SNOW')
            ? 80
            : Math.round(cloudCoverPct * 0.25);

      return (
        normalizeWeatherSnapshot({
          capturedAtIso: new Date(targetMs).toISOString(),
          temperatureC: c.temperature_2m,
          feelsLikeC: c.apparent_temperature ?? c.temperature_2m,
          conditionText: wmo.conditionText,
          conditionType: wmo.conditionType,
          iconCode,
          iconBaseUri: '',
          windSpeedKmh: c.wind_speed_10m ?? 0,
          windCardinal: degreesToCompassCardinal(c.wind_direction_10m),
          windDegrees: c.wind_direction_10m,
          windGustKmh: c.wind_gusts_10m,
          humidityPct: c.relative_humidity_2m ?? 65,
          precipProbabilityPct,
          precipMm,
          ...(hourlyUv !== null ? { uvIndex: hourlyUv } : {}),
          cloudCoverPct,
          isDaytime,
          provider: 'open_meteo',
        }) || null
      );
    }

    if (isRecentHist && Array.isArray(json.hourly?.time) && Array.isArray(json.hourly?.temperature_2m)) {
      const times = json.hourly.time;
      let bestIdx = -1;
      let bestDiff = Infinity;
      for (let i = 0; i < times.length; i++) {
        const tVal = json.hourly.temperature_2m[i];
        if (typeof tVal !== 'number' || !Number.isFinite(tVal)) continue;
        const rawTime = String(times[i] || '');
        const normalizedTime = rawTime.endsWith('Z')
          ? rawTime
          : rawTime.length === 16
            ? `${rawTime}:00Z`
            : `${rawTime}Z`;
        const slotMs = Date.parse(normalizedTime);
        if (!Number.isFinite(slotMs)) continue;
        const diff = Math.abs(slotMs - targetMs);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const h = json.hourly;
        const tempC = Number(h.temperature_2m![bestIdx]);
        const wmo = mapWmoWeatherCodeClient(Number(h.weather_code?.[bestIdx]) || 0);
        const rawDay = h.is_day?.[bestIdx];
        const hourUtc = new Date(targetMs).getUTCHours();
        const isDaytime = typeof rawDay === 'number' ? rawDay !== 0 : hourUtc >= 6 && hourUtc <= 20;
        const iconCode = inferOpenWeatherIconCode(wmo.conditionType, wmo.conditionText, isDaytime);
        const precipMm = Math.max(0, Number(h.precipitation?.[bestIdx]) || 0);
        const cloudCoverPct = Math.max(0, Math.min(100, Math.round(Number(h.cloud_cover?.[bestIdx]) || 0)));
        const rawPop = h.precipitation_probability?.[bestIdx];
        const precipProbabilityPct =
          typeof rawPop === 'number' && Number.isFinite(rawPop)
            ? Math.max(0, Math.min(100, Math.round(rawPop)))
            : precipMm > 0 || wmo.conditionType.includes('RAIN') || wmo.conditionType.includes('DRIZZLE')
              ? 80
              : Math.round(cloudCoverPct * 0.25);

        return (
          normalizeWeatherSnapshot({
            capturedAtIso: new Date(targetMs).toISOString(),
            temperatureC: tempC,
            feelsLikeC: h.apparent_temperature?.[bestIdx] ?? tempC,
            conditionText: wmo.conditionText,
            conditionType: wmo.conditionType,
            iconCode,
            iconBaseUri: '',
            windSpeedKmh: h.wind_speed_10m?.[bestIdx] ?? 0,
            windCardinal: degreesToCompassCardinal(h.wind_direction_10m?.[bestIdx]),
            windDegrees: h.wind_direction_10m?.[bestIdx],
            windGustKmh: h.wind_gusts_10m?.[bestIdx],
            humidityPct: h.relative_humidity_2m?.[bestIdx] ?? 65,
            precipProbabilityPct,
            precipMm,
            ...(typeof h.uv_index?.[bestIdx] === 'number' ? { uvIndex: h.uv_index![bestIdx] } : {}),
            cloudCoverPct,
            isDaytime,
            provider: 'open_meteo',
          }) || null
        );
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function fetchActivityWeather(
  lat: number,
  lng: number,
  timestampIso?: string
): Promise<ActivityWeatherSnapshot> {
  const safeLat = Number.isFinite(lat) ? lat : 52.2785;
  const safeLng = Number.isFinite(lng) ? lng : -0.598;
  const timeBucket = timestampIso
    ? timestampIso.slice(0, 13)
    : `live_${Math.floor(Date.now() / 180000)}`;
  const cacheKey = `${safeLat.toFixed(2)},${safeLng.toFixed(2)}_${timeBucket}`;
  const cached = liveWeatherCache.get(cacheKey);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.snapshot;
  }

  try {
    const resp = await fetch('/api/weather/conditions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: safeLat,
        lng: safeLng,
        timestampIso,
      }),
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(4500) : undefined,
    });
    if (resp.ok) {
      const data = (await resp.json()) as { weather?: unknown };
      const normalized = normalizeWeatherSnapshot(data?.weather);
      if (normalized && normalized.provider !== 'regional_estimate_fallback') {
        liveWeatherCache.set(cacheKey, {
          expiresAtMs: Date.now() + 180000,
          snapshot: normalized,
        });
        return normalized;
      }
    }
  } catch {
    // Fall through to direct keyless Open-Meteo client fetch
  }

  // Direct browser keyless Open-Meteo fetch fallback if server proxy was unavailable
  const directOpenMeteo = await fetchDirectOpenMeteoWeather(safeLat, safeLng, timestampIso);
  if (directOpenMeteo) {
    liveWeatherCache.set(cacheKey, {
      expiresAtMs: Date.now() + 180000,
      snapshot: directOpenMeteo,
    });
    return directOpenMeteo;
  }

  const fallback = buildRegionalFallbackWeather(safeLat, safeLng, timestampIso);
  liveWeatherCache.set(cacheKey, {
    expiresAtMs: Date.now() + 120000,
    snapshot: fallback,
  });
  return fallback;
}

export function formatWeatherCompactSummary(w?: ActivityWeatherSnapshot | null): string {
  if (!w) return '';
  const temp = `${Math.round(w.temperatureC)}°C`;
  const wind = `${Math.round(w.windSpeedKmh)} km/h ${w.windCardinal}`;
  return `${temp} ${w.conditionText} · Wind ${wind} · ${Math.round(w.precipProbabilityPct)}% rain`;
}
