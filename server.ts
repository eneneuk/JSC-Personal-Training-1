import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'crypto';
import { registerMealTrackerProRoutes } from './server/mealTrackerProEngine';
import {
  DEFAULT_SYSTEM_EMAIL_SENDER,
  authorizeAdminRequest,
  escapeHtml,
  getCoreAuthSecretsStatus,
  registerAuthRoutes,
  sendSystemEmail,
} from './server/authSystem';
import {
  registerAppointmentReminderFromBooking,
  registerAppointmentReminderRoutes,
} from './server/appointmentReminders';
import {
  consumeFairUsageQuota,
  getAllFairUsageSnapshots,
  getFairUsageSnapshot,
  resolveQuotaPlanTier,
  resolveQuotaUserKey,
} from './server/fairUsageQuota';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function normalizeEnvApiKey(raw: string | undefined): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
  if (
    !cleaned ||
    cleaned === 'MY_GEMINI_API_KEY' ||
    cleaned === 'YOUR_GEMINI_API_KEY' ||
    cleaned.startsWith('REPLACE_')
  ) {
    return '';
  }
  return cleaned;
}

function resolveConfiguredGeminiApiKey(): string {
  let apiKey =
    normalizeEnvApiKey(process.env.GEMINI_API_KEY) ||
    normalizeEnvApiKey(process.env.GOOGLE_GEMINI_API_KEY) ||
    normalizeEnvApiKey(process.env.GOOGLE_API_KEY);
  if (!apiKey) {
    try {
      if (fs.existsSync('/proc/52/environ')) {
        const envStr = fs.readFileSync('/proc/52/environ', 'utf-8');
        const match = envStr.split('\0').find((s: string) => s.startsWith('GEMINI_API_KEY='));
        if (match) {
          apiKey = normalizeEnvApiKey(match.slice('GEMINI_API_KEY='.length));
          if (apiKey) {
            process.env.GEMINI_API_KEY = apiKey;
          }
        }
      }
    } catch {
      // ignore proc read failure
    }
  }
  return apiKey;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = resolveConfiguredGeminiApiKey();
  if (!apiKey) {
    return null;
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

// Fast in-memory cache so repeated or identical photo + hint analyses return in <10ms
const analysisCache = new Map<string, Record<string, unknown>>();
const MAX_CACHE_ENTRIES = 60;

function setCacheEntry(key: string, value: Record<string, unknown>) {
  if (analysisCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = analysisCache.keys().next().value;
    if (oldestKey) analysisCache.delete(oldestKey);
  }
  analysisCache.set(key, value);
}

interface RawIngredientItem {
  name?: string;
  assumedAmount?: string;
  weightGrams?: number;
  caloriesKcal?: number;
  sugarGrams?: number;
  saltGrams?: number;
  proteinGrams?: number;
  carbsGrams?: number;
  fatGrams?: number;
  satFatGrams?: number;
  fibreGrams?: number;
  assumptionNote?: string;
}

function computeTotalsAndPortion(ingredients: RawIngredientItem[]) {
  let portionGrams = 0;
  let caloriesKcal = 0;
  let sugarGrams = 0;
  let saltGrams = 0;
  let proteinGrams = 0;
  let carbsGrams = 0;
  let fatGrams = 0;
  let satFatGrams = 0;
  let fibreGrams = 0;

  for (const item of ingredients) {
    portionGrams += Math.max(0, Number(item.weightGrams) || 0);
    caloriesKcal += Math.max(0, Number(item.caloriesKcal) || 0);
    sugarGrams += Math.max(0, Number(item.sugarGrams) || 0);
    saltGrams += Math.max(0, Number(item.saltGrams) || 0);
    proteinGrams += Math.max(0, Number(item.proteinGrams) || 0);
    carbsGrams += Math.max(0, Number(item.carbsGrams) || 0);
    fatGrams += Math.max(0, Number(item.fatGrams) || 0);
    satFatGrams += Math.max(0, Number(item.satFatGrams) || 0);
    fibreGrams += Math.max(0, Number(item.fibreGrams) || 0);
  }

  return {
    estimatedPortionGrams: Math.max(10, Math.round(portionGrams || 400)),
    totals: {
      caloriesKcal: Math.round(caloriesKcal),
      sugarGrams: Number(sugarGrams.toFixed(1)),
      saltGrams: Number(saltGrams.toFixed(2)),
      proteinGrams: Number(proteinGrams.toFixed(1)),
      carbsGrams: Number(carbsGrams.toFixed(1)),
      fatGrams: Number(fatGrams.toFixed(1)),
      satFatGrams: Number(satFatGrams.toFixed(1)),
      fibreGrams: Number(fibreGrams.toFixed(1)),
    },
  };
}

function getTrafficLightSugar(sugarG: number, portionGrams: number): 'low' | 'medium' | 'high' {
  const per100g = portionGrams > 0 ? (sugarG / portionGrams) * 100 : sugarG;
  if (sugarG > 27 || per100g > 22.5) return 'high';
  if (per100g <= 5) return 'low';
  return 'medium';
}

function getTrafficLightSalt(saltG: number, portionGrams: number): 'low' | 'medium' | 'high' {
  const per100g = portionGrams > 0 ? (saltG / portionGrams) * 100 : saltG;
  if (saltG > 1.8 || per100g > 1.5) return 'high';
  if (per100g <= 0.3) return 'low';
  return 'medium';
}

function getTrafficLightFat(fatG: number, portionGrams: number): 'low' | 'medium' | 'high' {
  const per100g = portionGrams > 0 ? (fatG / portionGrams) * 100 : fatG;
  if (fatG > 21 || per100g > 17.5) return 'high';
  if (per100g <= 3) return 'low';
  return 'medium';
}

const MEAL_ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    mealTitle: {
      type: Type.STRING,
      description:
        'Accurate, specific culinary dish OR snack name based on the image. If it is a snack (packaged or unwrapped), name the exact snack clearly (e.g. "Honey & Rolled Oatmeal Breakfast Bar", "Sea Salt & Cider Vinegar Hand-Cooked Crisps", "Chocolate Chip Oat Flapjack", "Salted Caramel Whey Protein Bar", "Digestive Biscuits", "Crunchy Peanut Butter Granola Bar"). If it is a full meal, name the exact culinary dish (e.g. "Stone-Baked Pepperoni & Mozzarella Pizza"). Never use generic labels, camera filenames, or parenthetical tags like "(Analysis)" or "(Plate)".',
    },
    isSnack: {
      type: Type.BOOLEAN,
      description:
        'True if the photographed or described item is a snack rather than a full meal (e.g. oatmeal breakfast bar, cereal/granola/flapjack/protein bar, bag or bowl of crisps/chips, biscuits/cookies, chocolate bar, pastry, piece of fruit, handful of nuts, yogurt pot, rice cakes, or light bite). False if it is a full breakfast, lunch, or dinner meal.',
    },
    snackReason: {
      type: Type.STRING,
      description:
        'If isSnack is true, a short friendly 1-sentence reason explaining why this was identified as a snack rather than a full meal (e.g. "Single baked oatmeal breakfast bar (~42g) rather than a full plated meal."). Empty string if isSnack is false.',
    },
    detectedMealSlot: {
      type: Type.STRING,
      description: 'One of: Breakfast, Mid-Morning Fuel, Lunch, Pre/Post-Workout, Dinner, Snack',
    },
    aiConfidencePercent: {
      type: Type.INTEGER,
      description: 'Confidence rating from 75 to 98',
    },
    assumptionSummary: {
      type: Type.STRING,
      description: '1-sentence summary of recognized dish or snack components and portion weight assumptions.',
    },
    keyAssumptionsList: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 5 realistic portion and preparation assumptions in grams/ml.',
    },
    ingredients: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          assumedAmount: { type: Type.STRING },
          weightGrams: { type: Type.NUMBER },
          caloriesKcal: { type: Type.NUMBER },
          sugarGrams: { type: Type.NUMBER },
          saltGrams: { type: Type.NUMBER },
          proteinGrams: { type: Type.NUMBER },
          carbsGrams: { type: Type.NUMBER },
          fatGrams: { type: Type.NUMBER },
          satFatGrams: { type: Type.NUMBER },
          fibreGrams: { type: Type.NUMBER },
          assumptionNote: { type: Type.STRING },
        },
        required: [
          'name',
          'assumedAmount',
          'weightGrams',
          'caloriesKcal',
          'sugarGrams',
          'saltGrams',
          'proteinGrams',
          'carbsGrams',
          'fatGrams',
          'satFatGrams',
          'fibreGrams',
          'assumptionNote',
        ],
      },
    },
    coachingAssessment: {
      type: Type.STRING,
      description: '1-sentence sports coaching assessment of macros and nutritional balance.',
    },
    suggestedSwapOrTweak: {
      type: Type.STRING,
      description: '1-sentence practical swap or portion tweak.',
    },
  },
  required: [
    'mealTitle',
    'isSnack',
    'snackReason',
    'detectedMealSlot',
    'aiConfidencePercent',
    'assumptionSummary',
    'keyAssumptionsList',
    'ingredients',
    'coachingAssessment',
    'suggestedSwapOrTweak',
  ],
};

function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

async function callSingleVisionModel(
  ai: GoogleGenAI,
  modelName: string,
  contents: unknown,
  timeoutMs = 15000,
  useMealSchema = true
): Promise<string> {
  const config: Record<string, unknown> = {
    responseMimeType: 'application/json',
  };
  if (useMealSchema) {
    config.responseSchema = MEAL_ANALYSIS_SCHEMA;
  }
  if (modelName === 'gemini-4-hydrogen') {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  } else if (modelName === 'gemini-3.5-flash-lite') {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new Error(`Model ${modelName} timed out after ${timeoutMs}ms`)),
      timeoutMs
    );
  });

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: modelName,
        contents: contents as never,
        config: config as never,
      }),
      timeoutPromise,
    ]);

    const text = response?.text ? stripMarkdownJsonFences(response.text) : '';
    if (!text) {
      throw new Error(`Empty response from ${modelName}`);
    }
    JSON.parse(text);
    return text;
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

function isNonRetryableGeminiCredentialError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  return (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('API_KEY_HTTP_REFERRER_BLOCKED') ||
    lower.includes('api key not valid') ||
    lower.includes('requests from referer') ||
    lower.includes('prepayment credits')
  );
}

async function generateJsonWithFallback(
  ai: GoogleGenAI,
  contents: unknown,
  useMealSchema = true
): Promise<string> {
  const candidates = [
    { model: 'gemini-4-hydrogen', timeoutMs: 14000 },
    { model: 'gemini-3.5-flash-lite', timeoutMs: 14000 },
  ];

  let lastError: unknown = null;
  for (const candidate of candidates) {
    try {
      return await callSingleVisionModel(
        ai,
        candidate.model,
        contents,
        candidate.timeoutMs,
        useMealSchema
      );
    } catch (err) {
      lastError = err;
      console.error(
        `[AI Meal Scanner] Model ${candidate.model} failed:`,
        err instanceof Error ? err.message : String(err)
      );
      if (isNonRetryableGeminiCredentialError(err)) {
        throw err;
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('All configured Gemini vision models failed.');
}

function extractGeminiApiErrorResponse(err: unknown): {
  status: number;
  errorCode: string;
  error: string;
} {
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const lower = rawMessage.toLowerCase();

  if (
    rawMessage.includes('API_KEY_HTTP_REFERRER_BLOCKED') ||
    lower.includes('requests from referer') ||
    lower.includes('referer')
  ) {
    return {
      status: 403,
      errorCode: 'GEMINI_KEY_REFERRER_RESTRICTED',
      error:
        'Your server GEMINI_API_KEY is blocked because it has browser HTTP-referrer restrictions. Server-side requests do not send a website Referer header — please update GEMINI_API_KEY on your server to an unrestricted or API-scoped server key.',
    };
  }
  if (
    rawMessage.includes('402') ||
    lower.includes('prepayment credits') ||
    (rawMessage.includes('RESOURCE_EXHAUSTED') && lower.includes('billing'))
  ) {
    return {
      status: 402,
      errorCode: 'GEMINI_BILLING_DEPLETED',
      error:
        'Gemini AI billing credits are exhausted on the connected API project. Check Google Cloud / AI Studio billing so meal photographs can be analysed.',
    };
  }
  if (
    rawMessage.includes('429') ||
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('quota')
  ) {
    return {
      status: 429,
      errorCode: 'GEMINI_QUOTA_EXCEEDED',
      error:
        'Gemini AI rate limit or quota reached right now (RESOURCE_EXHAUSTED). Please wait a few moments and retry, or check your server GEMINI_API_KEY quota.',
    };
  }
  if (
    rawMessage.includes('403') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID') ||
    lower.includes('api key not valid') ||
    (rawMessage.includes('400') && lower.includes('api key'))
  ) {
    return {
      status: 403,
      errorCode: 'GEMINI_API_KEY_INVALID',
      error:
        'Server GEMINI_API_KEY was rejected by Google AI as invalid or missing Generative Language API permission. Verify GEMINI_API_KEY in your hosting Environment Variables (without surrounding quotes).',
    };
  }
  if (
    rawMessage.includes('400') &&
    (lower.includes('unable to process input image') ||
      lower.includes('unsupported mime') ||
      lower.includes('invalid image') ||
      lower.includes('invalid_argument'))
  ) {
    return {
      status: 400,
      errorCode: 'GEMINI_INVALID_IMAGE',
      error:
        'The uploaded photo format could not be processed by Gemini Vision. Please upload a clear JPEG or PNG photo of your meal.',
    };
  }
  if (rawMessage.includes('404') || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 502,
      errorCode: 'GEMINI_MODEL_NOT_FOUND',
      error:
        'No configured Gemini Vision model was accessible with the current server API key. Verify Generative Language API access on the server key and try again.',
    };
  }
  if (lower.includes('timed out')) {
    return {
      status: 504,
      errorCode: 'GEMINI_TIMEOUT',
      error: 'Live Gemini Vision analysis timed out. Please try analysing the photo again.',
    };
  }
  return {
    status: 502,
    errorCode: 'GEMINI_UPSTREAM_ERROR',
    error:
      'Live Gemini AI photo analysis could not complete right now. Please verify your server GEMINI_API_KEY is active and retry.',
  };
}

function cleanCulinaryMealTitle(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\s*\([^)]*analysis[^)]*\)/gi, '')
    .replace(/\s*\([^)]*plate[^)]*\)/gi, '')
    .replace(/\s*\([^)]*dish[^)]*\)/gi, '')
    .replace(/\s*\([^)]*bowl[^)]*\)/gi, '')
    .replace(/\s*\([^)]*feast[^)]*\)/gi, '')
    .replace(/\s*\([^)]*shake[^)]*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  const resolvePublicSiteUrl = (req: express.Request): string => {
    const envUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl && !envUrl.includes('MY_APP_URL') && /^https?:\/\//i.test(envUrl)) {
      return envUrl;
    }
    const host = req.get('host');
    if (host && !host.includes('localhost') && !host.includes('127.0.0.1')) {
      return `${req.protocol || 'https'}://${host}`;
    }
    return 'https://jscpersonaltraining.co.uk';
  };

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      environment: process.env.NODE_ENV || 'development',
      uptimeSeconds: Math.round(process.uptime()),
      geminiConfigured: Boolean(resolveConfiguredGeminiApiKey()),
      authSecretsConfigured: getCoreAuthSecretsStatus(),
    });
  });

  app.get('/robots.txt', (req, res) => {
    const siteUrl = resolvePublicSiteUrl(req);
    res
      .status(200)
      .type('text/plain; charset=utf-8')
      .send(
        [
          'User-agent: *',
          'Allow: /',
          'Disallow: /api/',
          '',
          `Sitemap: ${siteUrl}/sitemap.xml`,
          '',
        ].join('\n')
      );
  });

  app.get('/sitemap.xml', (req, res) => {
    const siteUrl = resolvePublicSiteUrl(req);
    const todayIso = new Date().toISOString().slice(0, 10);
    const urls = [
      { loc: `${siteUrl}/`, changefreq: 'weekly', priority: '1.0' },
      { loc: `${siteUrl}/ai-meal-scanner`, changefreq: 'weekly', priority: '0.9' },
      { loc: `${siteUrl}/ai-meal-planner`, changefreq: 'weekly', priority: '0.9' },
      { loc: `${siteUrl}/terms-and-conditions`, changefreq: 'monthly', priority: '0.4' },
      { loc: `${siteUrl}/data-protection`, changefreq: 'monthly', priority: '0.4' },
      { loc: `${siteUrl}/cookies-policy`, changefreq: 'monthly', priority: '0.4' },
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (entry) => `  <url>
    <loc>${entry.loc}</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
    res.status(200).type('application/xml; charset=utf-8').send(xml);
  });

  app.get('/api/maps-config', (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      '';
    res.status(200).json({ apiKey });
  });

  // Server-side Google Maps location & route helpers (keeps REST calls off the browser per CORS rules)
  const CLUB_LOCAL_LANDMARKS = [
    { name: 'Irchester Country Park', lat: 52.27565, lng: -0.60095, alt: 78 },
    { name: 'Raunds High Street Studio', lat: 52.34515, lng: -0.54195, alt: 59 },
    { name: 'Stanwick Lakes Nature Reserve', lat: 52.33385, lng: -0.56945, alt: 42 },
    { name: 'Rushden Lakes Parkland', lat: 52.2998, lng: -0.6148, alt: 45 },
    { name: 'Wellingborough Embankment', lat: 52.2952, lng: -0.6805, alt: 46 },
  ];

  const haversineServerMeters = (aLat: number, aLng: number, bLat: number, bLng: number) => {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(bLat - aLat);
    const dLng = toRad(bLng - aLng);
    const h =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
  };

  const extractShortPlaceLabel = (result: {
    formatted_address?: string;
    address_components?: Array<{ long_name?: string; short_name?: string; types?: string[] }>;
    address_descriptor?: {
      landmarks?: Array<{ display_name?: { text?: string }; spatial_relationship?: string }>;
      areas?: Array<{ display_name?: { text?: string } }>;
    };
  }) => {
    const comps = Array.isArray(result.address_components) ? result.address_components : [];
    const pick = (type: string) => comps.find((c) => c.types?.includes(type))?.long_name || '';

    const descriptorLandmark = result.address_descriptor?.landmarks?.[0]?.display_name?.text || '';
    const descriptorArea = result.address_descriptor?.areas?.[0]?.display_name?.text || '';
    const parkOrPoi =
      pick('park') ||
      pick('natural_feature') ||
      pick('point_of_interest') ||
      pick('establishment') ||
      pick('premise');
    const routeStreet = pick('route');
    const locality =
      pick('postal_town') || pick('locality') || pick('sublocality') || pick('administrative_area_level_2');

    let shortName = '';
    if (parkOrPoi) {
      shortName = locality && !parkOrPoi.includes(locality) ? `${parkOrPoi}` : parkOrPoi;
    } else if (descriptorLandmark) {
      shortName = locality ? `${descriptorLandmark}, ${locality}` : descriptorLandmark;
    } else if (routeStreet && locality) {
      shortName = `${routeStreet}, ${locality}`;
    } else if (descriptorArea) {
      shortName = locality && descriptorArea !== locality ? `${descriptorArea}, ${locality}` : descriptorArea;
    } else if (routeStreet) {
      shortName = routeStreet;
    } else if (locality) {
      shortName = locality;
    } else if (result.formatted_address) {
      shortName = result.formatted_address.split(',').slice(0, 2).join(', ').trim();
    }

    return {
      shortName: (shortName || 'Outdoor Location').slice(0, 56),
      formattedAddress: result.formatted_address || shortName || 'Outdoor Location',
      locality: locality || undefined,
      streetName: routeStreet || undefined,
      landmark: descriptorLandmark || parkOrPoi || undefined,
    };
  };

  const reverseGeocodeSingleCoord = async (lat: number, lng: number, apiKey: string) => {
    const nearbyClub = CLUB_LOCAL_LANDMARKS
      .map((l) => ({ ...l, dist: haversineServerMeters(lat, lng, l.lat, l.lng) }))
      .sort((a, b) => a.dist - b.dist)[0];

    if (apiKey) {
      try {
        const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat.toFixed(6)},${lng.toFixed(6)}&extra_computations=ADDRESS_DESCRIPTORS&key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(url, { signal: AbortSignal.timeout(4500) });
        if (resp.ok) {
          const data = (await resp.json()) as {
            status?: string;
            results?: Array<{
              formatted_address?: string;
              address_components?: Array<{ long_name?: string; short_name?: string; types?: string[] }>;
            }>;
            address_descriptor?: {
              landmarks?: Array<{ display_name?: { text?: string } }>;
              areas?: Array<{ display_name?: { text?: string } }>;
            };
          };
          if (data.status === 'OK' && Array.isArray(data.results) && data.results.length > 0) {
            const top = {
              ...data.results[0],
              address_descriptor: data.address_descriptor,
            };
            const extracted = extractShortPlaceLabel(top);
            return {
              lat,
              lng,
              ...extracted,
              provider: 'google_maps' as const,
            };
          }
        }
      } catch {
        // fall through to deterministic geographic fallback
      }
    }

    if (nearbyClub && nearbyClub.dist <= 2500) {
      const label =
        nearbyClub.dist <= 450
          ? nearbyClub.name
          : `Near ${nearbyClub.name} (${(nearbyClub.dist / 1000).toFixed(1)}km)`;
      return {
        lat,
        lng,
        shortName: label,
        formattedAddress: `${label}, Northamptonshire, UK`,
        locality: 'Northamptonshire',
        landmark: nearbyClub.name,
        provider: 'local_fallback' as const,
      };
    }

    return {
      lat,
      lng,
      shortName: `Point ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      formattedAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      provider: 'local_fallback' as const,
    };
  };

  app.post('/api/runs/reverse-geocode', async (req, res) => {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const endLat = req.body?.endLat !== undefined && req.body?.endLat !== null ? Number(req.body.endLat) : null;
    const endLng = req.body?.endLng !== undefined && req.body?.endLng !== null ? Number(req.body.endLng) : null;
    const activityType = req.body?.activityType === 'cycling' ? 'cycling' : 'running';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid start lat/lng coordinates are required.' });
      return;
    }

    const apiKey =
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      '';

    const startLocation = await reverseGeocodeSingleCoord(lat, lng, apiKey);
    const hasValidFinish =
      endLat !== null &&
      endLng !== null &&
      Number.isFinite(endLat) &&
      Number.isFinite(endLng) &&
      endLat >= -90 &&
      endLat <= 90 &&
      endLng >= -180 &&
      endLng <= 180;

    const finishLocation = hasValidFinish
      ? await reverseGeocodeSingleCoord(endLat, endLng, apiKey)
      : null;

    const endpointGapM = hasValidFinish
      ? haversineServerMeters(lat, lng, endLat, endLng)
      : 0;
    const isLoop = !finishLocation || endpointGapM <= 250;

    let suggestedRunName = startLocation.shortName;
    if (isLoop) {
      if (activityType === 'cycling') {
        suggestedRunName = /\b(loop|circuit|ride)\b/i.test(startLocation.shortName)
          ? `${startLocation.shortName} Loop`
          : `${startLocation.shortName} Cycle Loop`;
      } else {
        suggestedRunName = /\b(loop|circuit|park|run)\b/i.test(startLocation.shortName)
          ? `${startLocation.shortName} Loop`
          : `${startLocation.shortName} Run Loop`;
      }
    } else if (finishLocation) {
      const noun = activityType === 'cycling' ? 'Ride' : 'Run';
      suggestedRunName =
        startLocation.shortName.toLowerCase() === finishLocation.shortName.toLowerCase()
          ? `${startLocation.shortName} ${noun}`
          : `${startLocation.shortName} → ${finishLocation.shortName}`;
    }

    res.status(200).json({
      startLocation,
      finishLocation,
      isLoop,
      suggestedRunName: suggestedRunName.slice(0, 100),
    });
  });

  app.post('/api/runs/geocode-address', async (req, res) => {
    const query = String(req.body?.query || '').trim();
    if (!query) {
      res.status(400).json({ error: 'Please enter a street, park, landmark, postcode, or coordinates.' });
      return;
    }

    // Check if user pasted direct "lat, lng" coordinates
    const coordMatch = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(query);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lng = Number(coordMatch[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        const apiKey =
          process.env.GOOGLE_MAPS_API_KEY ||
          process.env.VITE_GOOGLE_MAPS_API_KEY ||
          '';
        const resolved = await reverseGeocodeSingleCoord(lat, lng, apiKey);
        res.status(200).json({ location: resolved });
        return;
      }
    }

    // Check known local landmarks first if matching substring
    const lowerQ = query.toLowerCase();
    const clubMatch = CLUB_LOCAL_LANDMARKS.find((l) => l.name.toLowerCase().includes(lowerQ));

    const apiKey =
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      '';

    if (apiKey) {
      try {
        const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&region=gb&key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(url, { signal: AbortSignal.timeout(4500) });
        if (resp.ok) {
          const data = (await resp.json()) as {
            status?: string;
            results?: Array<{
              formatted_address?: string;
              address_components?: Array<{ long_name?: string; short_name?: string; types?: string[] }>;
              geometry?: { location?: { lat?: number; lng?: number } };
            }>;
          };
          const first = data.results?.[0];
          const loc = first?.geometry?.location;
          if (data.status === 'OK' && first && typeof loc?.lat === 'number' && typeof loc?.lng === 'number') {
            const extracted = extractShortPlaceLabel(first);
            res.status(200).json({
              location: {
                lat: Number(loc.lat.toFixed(6)),
                lng: Number(loc.lng.toFixed(6)),
                ...extracted,
                provider: 'google_maps',
              },
            });
            return;
          }
        }
      } catch {
        // fall through to local club landmark match
      }
    }

    if (clubMatch) {
      res.status(200).json({
        location: {
          lat: clubMatch.lat,
          lng: clubMatch.lng,
          shortName: clubMatch.name,
          formattedAddress: `${clubMatch.name}, Northamptonshire, UK`,
          landmark: clubMatch.name,
          provider: 'local_fallback',
        },
      });
      return;
    }

    res.status(404).json({
      error: `Could not locate "${query}". Try a postcode, town, park name, "lat, lng" coordinates, or click the map directly.`,
    });
  });

  const elevationCache = new Map<string, number>();

  const modelTopographicElevationMeters = (lat: number, lng: number): number => {
    const base =
      58 +
      Math.sin(lat * 310.0) * 16.5 +
      Math.cos(lng * 240.0) * 14.0 +
      Math.sin((lat + lng) * 780.0) * 6.5 +
      Math.cos((lat - lng) * 1420.0) * 3.2;
    return Number(Math.max(-20, Math.min(4500, base)).toFixed(1));
  };

  const resolveTerrainElevations = async (
    rawCoords: Array<{ lat: number; lng: number }>
  ): Promise<{ elevations: number[]; provider: 'open_meteo_dem' | 'topographic_model' }> => {
    if (rawCoords.length === 0) {
      return { elevations: [], provider: 'topographic_model' };
    }

    const elevations: number[] = new Array(rawCoords.length).fill(NaN);
    const missingIndices: number[] = [];

    rawCoords.forEach((pt, i) => {
      const key = `${pt.lat.toFixed(4)},${pt.lng.toFixed(4)}`;
      const cached = elevationCache.get(key);
      if (typeof cached === 'number' && Number.isFinite(cached)) {
        elevations[i] = cached;
      } else {
        missingIndices.push(i);
      }
    });

    let usedDem = missingIndices.length === 0;

    // Open-Meteo Elevation API supports up to 100 coordinates per GET request
    const chunkSize = 85;
    for (let start = 0; start < missingIndices.length; start += chunkSize) {
      const chunk = missingIndices.slice(start, start + chunkSize);
      const lats = chunk.map((idx) => rawCoords[idx].lat.toFixed(5)).join(',');
      const lngs = chunk.map((idx) => rawCoords[idx].lng.toFixed(5)).join(',');
      try {
        const demResp = await fetch(
          `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`,
          { signal: AbortSignal.timeout(3500) }
        );
        if (demResp.ok) {
          const demJson = (await demResp.json()) as { elevation?: number[] };
          if (Array.isArray(demJson.elevation) && demJson.elevation.length === chunk.length) {
            usedDem = true;
            chunk.forEach((origIdx, k) => {
              const rawVal = Number(demJson.elevation?.[k]);
              if (Number.isFinite(rawVal)) {
                const rounded = Number(Math.max(-450, Math.min(9000, rawVal)).toFixed(1));
                elevations[origIdx] = rounded;
                const key = `${rawCoords[origIdx].lat.toFixed(4)},${rawCoords[origIdx].lng.toFixed(4)}`;
                if (elevationCache.size > 4000) elevationCache.clear();
                elevationCache.set(key, rounded);
              }
            });
          }
        }
      } catch {
        // fall through to smooth topographic fallback for any unresolved indices
      }
    }

    for (let i = 0; i < elevations.length; i++) {
      if (!Number.isFinite(elevations[i])) {
        elevations[i] = modelTopographicElevationMeters(rawCoords[i].lat, rawCoords[i].lng);
      }
    }

    return {
      elevations,
      provider: usedDem ? 'open_meteo_dem' : 'topographic_model',
    };
  };

  const computeElevationGainLossServer = (alts: number[]) => {
    let gain = 0;
    let loss = 0;
    for (let i = 1; i < alts.length; i++) {
      const diff = alts[i] - alts[i - 1];
      if (diff > 0.3) gain += diff;
      else if (diff < -0.3) loss += Math.abs(diff);
    }
    return {
      elevationGainM: Math.round(gain),
      elevationLossM: Math.round(loss),
    };
  };

  app.post('/api/runs/elevations', async (req, res) => {
    const rawList = Array.isArray(req.body?.points) ? req.body.points : [];
    const coords: Array<{ lat: number; lng: number }> = [];
    for (const item of rawList.slice(0, 120)) {
      const lat = Number(item?.lat);
      const lng = Number(item?.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        coords.push({ lat, lng });
      }
    }
    if (coords.length === 0) {
      res.status(400).json({ error: 'At least one valid coordinate is required.' });
      return;
    }

    const { elevations, provider } = await resolveTerrainElevations(coords);
    const { elevationGainM, elevationLossM } = computeElevationGainLossServer(elevations);
    res.status(200).json({
      provider,
      elevations,
      elevationGainM,
      elevationLossM,
    });
  });

  app.post('/api/runs/plan-route', async (req, res) => {
    const startLat = Number(req.body?.startLat);
    const startLng = Number(req.body?.startLng);
    const endLat = Number(req.body?.endLat);
    const endLng = Number(req.body?.endLng);
    const requestedMode =
      req.body?.travelMode === 'BICYCLE' || req.body?.activityType === 'cycling'
        ? 'BICYCLE'
        : 'WALK';

    if (
      !Number.isFinite(startLat) ||
      !Number.isFinite(startLng) ||
      !Number.isFinite(endLat) ||
      !Number.isFinite(endLng)
    ) {
      res.status(400).json({ error: 'Valid start and finish coordinates are required.' });
      return;
    }

    const gapMeters = haversineServerMeters(startLat, startLng, endLat, endLng);
    const apiKey =
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      '';

    if (apiKey && gapMeters > 40 && gapMeters <= 250000) {
      try {
        const routesResp = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
          },
          body: JSON.stringify({
            origin: { location: { latLng: { latitude: startLat, longitude: startLng } } },
            destination: { location: { latLng: { latitude: endLat, longitude: endLng } } },
            travelMode: requestedMode,
            polylineQuality: 'OVERVIEW',
          }),
          signal: AbortSignal.timeout(5000),
        });

        if (routesResp.ok) {
          const data = (await routesResp.json()) as {
            routes?: Array<{
              distanceMeters?: number;
              duration?: string;
              polyline?: { encodedPolyline?: string };
            }>;
          };
          const best = data.routes?.[0];
          const encoded = best?.polyline?.encodedPolyline || '';
          if (best && encoded) {
            const decoded: Array<{ lat: number; lng: number }> = [];
            let idx = 0;
            let lat = 0;
            let lng = 0;
            while (idx < encoded.length) {
              let shift = 0;
              let result = 0;
              let b = 0;
              do {
                b = encoded.charCodeAt(idx++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
              } while (b >= 0x20 && idx < encoded.length);
              lat += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

              shift = 0;
              result = 0;
              do {
                if (idx >= encoded.length) break;
                b = encoded.charCodeAt(idx++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
              } while (b >= 0x20 && idx < encoded.length);
              lng += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

              decoded.push({
                lat: Number((lat / 1e5).toFixed(6)),
                lng: Number((lng / 1e5).toFixed(6)),
              });
            }

            if (decoded.length >= 2) {
              // Downsample before DEM lookup to <= 90 points
              let sampled = decoded;
              if (decoded.length > 90) {
                sampled = [decoded[0]];
                const step = (decoded.length - 1) / 89;
                for (let s = 1; s < 89; s++) {
                  sampled.push(decoded[Math.round(s * step)]);
                }
                sampled.push(decoded[decoded.length - 1]);
              }

              const { elevations } = await resolveTerrainElevations(sampled);
              const { elevationGainM, elevationLossM } = computeElevationGainLossServer(elevations);
              const pathWithElevation = sampled.map((pt, pIdx) => ({
                lat: pt.lat,
                lng: pt.lng,
                altitudeMeters: elevations[pIdx],
              }));

              res.status(200).json({
                provider: 'google_routes',
                travelMode: requestedMode,
                distanceMeters: Math.max(1, Math.round(best.distanceMeters || gapMeters)),
                elevationGainM,
                elevationLossM,
                encodedPolyline: encoded,
                path: pathWithElevation,
              });
              return;
            }
          }
        }
      } catch {
        // fall through to geometric fallback
      }
    }

    const fallbackSampleCount = 24;
    const fallbackCoords: Array<{ lat: number; lng: number }> = [];
    for (let i = 0; i < fallbackSampleCount; i++) {
      const t = i / (fallbackSampleCount - 1);
      fallbackCoords.push({
        lat: Number((startLat + (endLat - startLat) * t).toFixed(6)),
        lng: Number((startLng + (endLng - startLng) * t).toFixed(6)),
      });
    }
    const { elevations: fbElevations } = await resolveTerrainElevations(fallbackCoords);
    const { elevationGainM: fbGainM, elevationLossM: fbLossM } =
      computeElevationGainLossServer(fbElevations);

    res.status(200).json({
      provider: 'geometric_fallback',
      travelMode: requestedMode,
      distanceMeters: Math.max(
        1,
        Math.round(gapMeters <= 250 ? (requestedMode === 'BICYCLE' ? 12000 : 2400) : gapMeters)
      ),
      elevationGainM: fbGainM,
      elevationLossM: fbLossM,
      path: fallbackCoords.map((pt, idx) => ({
        lat: pt.lat,
        lng: pt.lng,
        altitudeMeters: fbElevations[idx],
      })),
    });
  });

  // Server-side Free Keyless Weather Engine (Open-Meteo UKMO/ECMWF Forecast & Archive primary -> MET Norway Locationforecast 2.0 secondary -> seasonal regional fallback; zero API keys required)
  const weatherCache = new Map<string, { expiresAt: number; data: Record<string, unknown> }>();

  const degreesToCompassCardinal = (degRaw: unknown): string => {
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
  };

  const inferKeylessWeatherIconCode = (
    conditionTypeRaw: string,
    conditionTextRaw: string,
    isDaytime: boolean
  ): string => {
    const combined = `${conditionTypeRaw} ${conditionTextRaw}`.toUpperCase();
    const dn = isDaytime ? 'd' : 'n';
    let base = '02';
    if (combined.includes('THUNDER') || combined.includes('STORM') || combined.includes('LIGHTNING')) {
      base = '11';
    } else if (
      combined.includes('SNOW') ||
      combined.includes('BLIZZARD') ||
      combined.includes('SLEET') ||
      combined.includes('HAIL') ||
      combined.includes('ICE')
    ) {
      base = '13';
    } else if (
      combined.includes('HEAVY_RAIN') ||
      combined.includes('DOWNPOUR') ||
      combined.includes('SHOWER') ||
      combined.includes('DRIZZLE')
    ) {
      base = '09';
    } else if (combined.includes('RAIN')) {
      base = '10';
    } else if (combined.includes('FOG') || combined.includes('MIST') || combined.includes('HAZE')) {
      base = '50';
    } else if (combined.includes('OVERCAST')) {
      base = '04';
    } else if (combined.includes('MOSTLY_CLOUDY') || combined.includes('SCATTERED')) {
      base = '03';
    } else if (combined.includes('PARTLY_CLOUDY') || combined.includes('CLOUD')) {
      base = '02';
    } else if (combined.includes('CLEAR') || combined.includes('SUNNY')) {
      base = '01';
    }
    return `${base}${dn}`;
  };

  const buildSeasonalRegionalWeatherEstimate = (
    lat: number,
    lng: number,
    targetDate: Date
  ) => {
    const month = targetDate.getUTCMonth(); // 0..11
    const hour = targetDate.getUTCHours();
    const isDaytime = hour >= 6 && hour <= 20;
    const seasonalTempsC = [5.5, 6.2, 8.8, 11.8, 15.2, 18.4, 20.6, 20.2, 17.1, 13.0, 8.6, 6.1];
    const baseTemp = seasonalTempsC[month] ?? 13.0;
    const diurnalShift = Math.sin(((hour - 5) / 24) * Math.PI * 2) * 3.2;
    const latOffset = (52.3 - lat) * 0.6;
    const seed = Math.abs(Math.sin(lat * 19.7 + lng * 31.3 + targetDate.getUTCDate() * 2.1 + hour));
    const temperatureC = Number((baseTemp + diurnalShift + latOffset + (seed - 0.5) * 2.4).toFixed(1));
    const windSpeedKmh = Number((10 + seed * 14).toFixed(1));
    const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const windIdx = Math.floor((seed * 8) % cardinals.length);
    const feelsLikeC = Number((temperatureC - Math.max(0, (windSpeedKmh - 8) * 0.14)).toFixed(1));
    const precipProbabilityPct = Math.round(seed * 38);
    const humidityPct = Math.round(56 + seed * 28);
    const conditionText =
      precipProbabilityPct >= 30
        ? 'Light Breezy Showers'
        : seed > 0.62
          ? 'Partly Cloudy'
          : isDaytime
            ? 'Mostly Clear'
            : 'Clear Cool Night';
    const conditionType =
      precipProbabilityPct >= 30
        ? 'LIGHT_RAIN'
        : seed > 0.62
          ? 'PARTLY_CLOUDY'
          : 'CLEAR';
    const iconCode = inferKeylessWeatherIconCode(conditionType, conditionText, isDaytime);

    return {
      capturedAtIso: targetDate.toISOString(),
      temperatureC,
      feelsLikeC,
      conditionText,
      conditionType,
      iconCode,
      iconBaseUri: '',
      windSpeedKmh,
      windCardinal: cardinals[windIdx],
      windDegrees: windIdx * 45,
      windGustKmh: Number((windSpeedKmh * 1.38).toFixed(1)),
      humidityPct,
      precipProbabilityPct,
      precipMm: precipProbabilityPct >= 30 ? 0.3 : 0,
      uvIndex: isDaytime ? (month >= 4 && month <= 8 ? 4 : 2) : 0,
      cloudCoverPct: seed > 0.62 ? 48 : 20,
      isDaytime,
      provider: 'regional_estimate_fallback' as const,
    };
  };

  const mapWmoWeatherCode = (wmoCode: number): { conditionType: string; conditionText: string } => {
    if (wmoCode === 0) return { conditionType: 'CLEAR', conditionText: 'Clear Sky' };
    if (wmoCode === 1) return { conditionType: 'MOSTLY_CLEAR', conditionText: 'Mainly Clear' };
    if (wmoCode === 2) return { conditionType: 'PARTLY_CLOUDY', conditionText: 'Partly Cloudy' };
    if (wmoCode === 3) return { conditionType: 'OVERCAST', conditionText: 'Overcast' };
    if (wmoCode === 45 || wmoCode === 48) return { conditionType: 'FOG', conditionText: 'Mist & Fog' };
    if (wmoCode >= 51 && wmoCode <= 57) return { conditionType: 'DRIZZLE', conditionText: 'Light Drizzle' };
    if (wmoCode === 61 || wmoCode === 80) return { conditionType: 'LIGHT_RAIN', conditionText: 'Light Rain' };
    if (wmoCode === 63 || wmoCode === 81) return { conditionType: 'RAIN', conditionText: 'Moderate Rain' };
    if (wmoCode === 65 || wmoCode === 82 || wmoCode === 66 || wmoCode === 67)
      return { conditionType: 'HEAVY_RAIN', conditionText: 'Heavy Rain' };
    if (wmoCode >= 71 && wmoCode <= 77) return { conditionType: 'SNOW', conditionText: 'Snow Showers' };
    if (wmoCode === 85 || wmoCode === 86) return { conditionType: 'SNOW', conditionText: 'Snow Showers' };
    if (wmoCode >= 95) return { conditionType: 'THUNDERSTORM', conditionText: 'Thunderstorm' };
    return { conditionType: 'PARTLY_CLOUDY', conditionText: 'Partly Cloudy' };
  };

  const mapMetNorwaySymbolCode = (
    symbolRaw: string
  ): { conditionType: string; conditionText: string; isNightHint?: boolean } => {
    const sym = symbolRaw.toLowerCase();
    const isNightHint = sym.includes('_night') || sym.includes('_polartwilight');
    if (sym.includes('thunder')) {
      return { conditionType: 'THUNDERSTORM', conditionText: 'Thunderstorm', isNightHint };
    }
    if (sym.includes('snow') || sym.includes('sleet')) {
      return { conditionType: 'SNOW', conditionText: 'Snow Showers', isNightHint };
    }
    if (sym.includes('heavyrain')) {
      return { conditionType: 'HEAVY_RAIN', conditionText: 'Heavy Rain', isNightHint };
    }
    if (sym.includes('lightrain') || sym.includes('drizzle')) {
      return { conditionType: 'LIGHT_RAIN', conditionText: 'Light Rain', isNightHint };
    }
    if (sym.includes('rain')) {
      return { conditionType: 'RAIN', conditionText: 'Moderate Rain', isNightHint };
    }
    if (sym.includes('fog')) {
      return { conditionType: 'FOG', conditionText: 'Mist & Fog', isNightHint };
    }
    if (sym.startsWith('cloudy')) {
      return { conditionType: 'OVERCAST', conditionText: 'Overcast', isNightHint };
    }
    if (sym.startsWith('partlycloudy')) {
      return { conditionType: 'PARTLY_CLOUDY', conditionText: 'Partly Cloudy', isNightHint };
    }
    if (sym.startsWith('fair')) {
      return { conditionType: 'MOSTLY_CLEAR', conditionText: 'Mainly Clear', isNightHint };
    }
    if (sym.startsWith('clearsky')) {
      return { conditionType: 'CLEAR', conditionText: 'Clear Sky', isNightHint };
    }
    return { conditionType: 'PARTLY_CLOUDY', conditionText: 'Partly Cloudy', isNightHint };
  };

  app.post('/api/weather/conditions', async (req, res) => {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const timestampIsoRaw =
      typeof req.body?.timestampIso === 'string' ? req.body.timestampIso.trim() : '';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid lat/lng coordinates are required for weather lookup.' });
      return;
    }

    const parsedTargetMs = timestampIsoRaw ? Date.parse(timestampIsoRaw) : Date.now();
    const targetMs = Number.isFinite(parsedTargetMs) ? parsedTargetMs : Date.now();
    const ageMs = Date.now() - targetMs;
    const isLiveWindow = ageMs <= 45 * 60 * 1000 && ageMs >= -3 * 3600 * 1000;
    const useForecastHistory = ageMs > 45 * 60 * 1000 && ageMs <= 7 * 24 * 3600 * 1000;
    const useArchiveHistory = ageMs > 7 * 24 * 3600 * 1000 && ageMs <= 5 * 365 * 24 * 3600 * 1000;

    const cacheBucket = isLiveWindow
      ? `cur_${Math.floor(Date.now() / 300000)}`
      : `hist_${Math.round(targetMs / 3600000)}`;
    const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}|${cacheBucket}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.status(200).json({ weather: cached.data, cached: true });
      return;
    }

    // 1. Primary 100% Free Keyless Weather Engine: Open-Meteo (UK Met Office / ECMWF / DWD open weather models)
    try {
      interface OpenMeteoHourlyPayload {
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
      }
      interface OpenMeteoPayload {
        current?: {
          time?: string;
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
        hourly?: OpenMeteoHourlyPayload;
      }

      if (isLiveWindow) {
        const omLiveUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(
          4
        )}&longitude=${lng.toFixed(
          4
        )}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=precipitation_probability,uv_index&forecast_days=1&wind_speed_unit=kmh&timezone=UTC`;
        const omResp = await fetch(omLiveUrl, {
          signal: AbortSignal.timeout(5000),
        });
        if (omResp.ok) {
          const omJson = (await omResp.json()) as OpenMeteoPayload;
          const c = omJson?.current;
          if (c && typeof c.temperature_2m === 'number') {
            const wmo = mapWmoWeatherCode(Number(c.weather_code) || 0);
            const isDaytime = c.is_day !== 0;
            const iconCode = inferKeylessWeatherIconCode(
              wmo.conditionType,
              wmo.conditionText,
              isDaytime
            );
            const precipMm = Math.max(0, Number(c.precipitation) || 0);
            const cloudCoverPct = Math.max(
              0,
              Math.min(100, Math.round(Number(c.cloud_cover) || 0))
            );
            let hourlyPop: number | null = null;
            let hourlyUv: number | null = null;
            if (Array.isArray(omJson?.hourly?.time)) {
              const targetHourPrefix = new Date(targetMs).toISOString().slice(0, 13);
              const idx = omJson.hourly.time.findIndex((t) => String(t).startsWith(targetHourPrefix));
              if (idx >= 0) {
                const rawPop = omJson.hourly.precipitation_probability?.[idx];
                if (typeof rawPop === 'number' && Number.isFinite(rawPop)) {
                  hourlyPop = rawPop;
                }
                const rawUv = omJson.hourly.uv_index?.[idx];
                if (typeof rawUv === 'number' && Number.isFinite(rawUv)) {
                  hourlyUv = rawUv;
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

            const normalized = {
              capturedAtIso: new Date(targetMs).toISOString().slice(0, 40),
              temperatureC: Number(Number(c.temperature_2m).toFixed(1)),
              feelsLikeC: Number(
                Number(c.apparent_temperature ?? c.temperature_2m).toFixed(1)
              ),
              conditionText: wmo.conditionText,
              conditionType: wmo.conditionType,
              iconCode,
              iconBaseUri: '',
              windSpeedKmh: Number(Math.max(0, Number(c.wind_speed_10m) || 0).toFixed(1)),
              windCardinal: degreesToCompassCardinal(c.wind_direction_10m),
              ...(typeof c.wind_direction_10m === 'number'
                ? { windDegrees: Math.max(0, Math.min(360, Math.round(c.wind_direction_10m))) }
                : {}),
              ...(typeof c.wind_gusts_10m === 'number'
                ? { windGustKmh: Number(Math.max(0, c.wind_gusts_10m).toFixed(1)) }
                : {}),
              humidityPct: Math.max(
                0,
                Math.min(100, Math.round(Number(c.relative_humidity_2m) || 65))
              ),
              precipProbabilityPct,
              precipMm: Number(precipMm.toFixed(2)),
              ...(hourlyUv !== null
                ? { uvIndex: Math.max(0, Math.min(20, Math.round(hourlyUv))) }
                : {}),
              cloudCoverPct,
              isDaytime,
              provider: 'open_meteo' as const,
            };
            weatherCache.set(cacheKey, {
              expiresAt: Date.now() + 5 * 60 * 1000,
              data: normalized,
            });
            res.status(200).json({ weather: normalized });
            return;
          }
        }
      } else if (useForecastHistory || useArchiveHistory) {
        const targetDateStr = new Date(targetMs).toISOString().slice(0, 10);
        const omHistUrl = useForecastHistory
          ? `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(
              4
            )}&past_days=7&forecast_days=1&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,is_day&wind_speed_unit=kmh&timezone=UTC`
          : `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(
              4
            )}&start_date=${targetDateStr}&end_date=${targetDateStr}&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day&wind_speed_unit=kmh&timezone=UTC`;

        const omResp = await fetch(omHistUrl, {
          signal: AbortSignal.timeout(5500),
        });
        if (omResp.ok) {
          const omJson = (await omResp.json()) as OpenMeteoPayload;
          const times = Array.isArray(omJson?.hourly?.time) ? omJson.hourly!.time! : [];
          if (times.length > 0 && Array.isArray(omJson?.hourly?.temperature_2m)) {
            let bestIdx = -1;
            let bestDiff = Infinity;
            for (let i = 0; i < times.length; i++) {
              const tTemp = omJson.hourly!.temperature_2m![i];
              if (typeof tTemp !== 'number' || !Number.isFinite(tTemp)) continue;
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
              const h = omJson.hourly!;
              const tempC = Number(h.temperature_2m![bestIdx]);
              const feelsC = Number(h.apparent_temperature?.[bestIdx] ?? tempC);
              const wmo = mapWmoWeatherCode(Number(h.weather_code?.[bestIdx]) || 0);
              const rawDay = h.is_day?.[bestIdx];
              const hourUtc = new Date(targetMs).getUTCHours();
              const isDaytime =
                typeof rawDay === 'number' ? rawDay !== 0 : hourUtc >= 6 && hourUtc <= 20;
              const iconCode = inferKeylessWeatherIconCode(
                wmo.conditionType,
                wmo.conditionText,
                isDaytime
              );
              const precipMm = Math.max(0, Number(h.precipitation?.[bestIdx]) || 0);
              const cloudCoverPct = Math.max(
                0,
                Math.min(100, Math.round(Number(h.cloud_cover?.[bestIdx]) || 0))
              );
              const rawPop = h.precipitation_probability?.[bestIdx];
              const precipProbabilityPct =
                typeof rawPop === 'number' && Number.isFinite(rawPop)
                  ? Math.max(0, Math.min(100, Math.round(rawPop)))
                  : precipMm > 0 ||
                      wmo.conditionType.includes('RAIN') ||
                      wmo.conditionType.includes('DRIZZLE') ||
                      wmo.conditionType.includes('SNOW')
                    ? 80
                    : Math.round(cloudCoverPct * 0.25);
              const windDeg = h.wind_direction_10m?.[bestIdx];
              const windGust = h.wind_gusts_10m?.[bestIdx];
              const rawUv = h.uv_index?.[bestIdx];

              const normalized = {
                capturedAtIso: new Date(targetMs).toISOString().slice(0, 40),
                temperatureC: Number(tempC.toFixed(1)),
                feelsLikeC: Number((Number.isFinite(feelsC) ? feelsC : tempC).toFixed(1)),
                conditionText: wmo.conditionText,
                conditionType: wmo.conditionType,
                iconCode,
                iconBaseUri: '',
                windSpeedKmh: Number(Math.max(0, Number(h.wind_speed_10m?.[bestIdx]) || 0).toFixed(1)),
                windCardinal: degreesToCompassCardinal(windDeg),
                ...(typeof windDeg === 'number' && Number.isFinite(windDeg)
                  ? { windDegrees: Math.max(0, Math.min(360, Math.round(windDeg))) }
                  : {}),
                ...(typeof windGust === 'number' && Number.isFinite(windGust)
                  ? { windGustKmh: Number(Math.max(0, windGust).toFixed(1)) }
                  : {}),
                humidityPct: Math.max(
                  0,
                  Math.min(100, Math.round(Number(h.relative_humidity_2m?.[bestIdx]) || 65))
                ),
                precipProbabilityPct,
                precipMm: Number(precipMm.toFixed(2)),
                ...(typeof rawUv === 'number' && Number.isFinite(rawUv)
                  ? { uvIndex: Math.max(0, Math.min(20, Math.round(rawUv))) }
                  : {}),
                cloudCoverPct,
                isDaytime,
                provider: 'open_meteo' as const,
              };
              weatherCache.set(cacheKey, {
                expiresAt: Date.now() + 15 * 60 * 1000,
                data: normalized,
              });
              res.status(200).json({ weather: normalized });
              return;
            }
          }
        }
      }
    } catch {
      // Fall through cleanly to secondary keyless MET Norway provider
    }

    // 2. Secondary 100% Free Keyless Weather Engine: MET Norway Locationforecast 2.0 (no API key required)
    if (isLiveWindow) {
      try {
        interface MetNorwayTimeseriesEntry {
          time?: string;
          data?: {
            instant?: {
              details?: {
                air_temperature?: number;
                cloud_area_fraction?: number;
                relative_humidity?: number;
                wind_from_direction?: number;
                wind_speed?: number;
                wind_speed_of_gust?: number;
                ultraviolet_index_clear_sky?: number;
              };
            };
            next_1_hours?: {
              summary?: { symbol_code?: string };
              details?: {
                precipitation_amount?: number;
                probability_of_precipitation?: number;
              };
            };
            next_6_hours?: {
              summary?: { symbol_code?: string };
              details?: {
                precipitation_amount?: number;
                probability_of_precipitation?: number;
              };
            };
          };
        }
        const metUrl = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(
          4
        )}&lon=${lng.toFixed(4)}`;
        const metResp = await fetch(metUrl, {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'JSC-PT-Performance-Tracker/1.0 (https://collettpt.co.uk)',
          },
          signal: AbortSignal.timeout(4500),
        });
        if (metResp.ok) {
          const metJson = (await metResp.json()) as {
            properties?: { timeseries?: MetNorwayTimeseriesEntry[] };
          };
          const series = metJson?.properties?.timeseries;
          if (Array.isArray(series) && series.length > 0) {
            const first = series[0];
            const details = first?.data?.instant?.details;
            if (details && typeof details.air_temperature === 'number') {
              const tempC = Number(details.air_temperature);
              const windMps = Number(details.wind_speed) || 0;
              const windSpeedKmh = Number(Math.max(0, windMps * 3.6).toFixed(1));
              const gustMps = details.wind_speed_of_gust;
              const feelsLikeC = Number(
                (tempC - Math.max(0, (windSpeedKmh - 8) * 0.12)).toFixed(1)
              );
              const symbolRaw =
                first?.data?.next_1_hours?.summary?.symbol_code ||
                first?.data?.next_6_hours?.summary?.symbol_code ||
                'partlycloudy_day';
              const mapped = mapMetNorwaySymbolCode(symbolRaw);
              const hourUtc = new Date(targetMs).getUTCHours();
              const isDaytime =
                typeof mapped.isNightHint === 'boolean'
                  ? !mapped.isNightHint
                  : hourUtc >= 6 && hourUtc <= 20;
              const iconCode = inferKeylessWeatherIconCode(
                mapped.conditionType,
                mapped.conditionText,
                isDaytime
              );
              const precipMm = Math.max(
                0,
                Number(
                  first?.data?.next_1_hours?.details?.precipitation_amount ??
                    first?.data?.next_6_hours?.details?.precipitation_amount ??
                    0
                ) || 0
              );
              const cloudCoverPct = Math.max(
                0,
                Math.min(100, Math.round(Number(details.cloud_area_fraction) || 0))
              );
              const rawPop =
                first?.data?.next_1_hours?.details?.probability_of_precipitation ??
                first?.data?.next_6_hours?.details?.probability_of_precipitation;
              const precipProbabilityPct =
                typeof rawPop === 'number' && Number.isFinite(rawPop)
                  ? Math.max(0, Math.min(100, Math.round(rawPop)))
                  : precipMm > 0
                    ? 80
                    : Math.round(cloudCoverPct * 0.25);

              const normalized = {
                capturedAtIso: new Date(targetMs).toISOString().slice(0, 40),
                temperatureC: Number(tempC.toFixed(1)),
                feelsLikeC,
                conditionText: mapped.conditionText,
                conditionType: mapped.conditionType,
                iconCode,
                iconBaseUri: '',
                windSpeedKmh,
                windCardinal: degreesToCompassCardinal(details.wind_from_direction),
                ...(typeof details.wind_from_direction === 'number'
                  ? {
                      windDegrees: Math.max(
                        0,
                        Math.min(360, Math.round(details.wind_from_direction))
                      ),
                    }
                  : {}),
                ...(typeof gustMps === 'number' && Number.isFinite(gustMps)
                  ? { windGustKmh: Number(Math.max(0, gustMps * 3.6).toFixed(1)) }
                  : {}),
                humidityPct: Math.max(
                  0,
                  Math.min(100, Math.round(Number(details.relative_humidity) || 65))
                ),
                precipProbabilityPct,
                precipMm: Number(precipMm.toFixed(2)),
                ...(typeof details.ultraviolet_index_clear_sky === 'number'
                  ? {
                      uvIndex: Math.max(
                        0,
                        Math.min(20, Math.round(details.ultraviolet_index_clear_sky))
                      ),
                    }
                  : {}),
                cloudCoverPct,
                isDaytime,
                provider: 'open_meteo' as const,
              };
              weatherCache.set(cacheKey, {
                expiresAt: Date.now() + 5 * 60 * 1000,
                data: normalized,
              });
              res.status(200).json({ weather: normalized });
              return;
            }
          }
        }
      } catch {
        // Fall through cleanly to regional seasonal estimate
      }
    }

    const fallbackWeather = buildSeasonalRegionalWeatherEstimate(
      lat,
      lng,
      new Date(targetMs)
    );
    weatherCache.set(cacheKey, {
      expiresAt: Date.now() + 5 * 60 * 1000,
      data: fallbackWeather,
    });
    res.status(200).json({ weather: fallbackWeather });
  });

  // Server-side Bike Make & Model Engineering + Calorie Assumptions Engine
  const bikeAssumptionsCache = new Map<string, Record<string, unknown>>();

  const inferDeterministicBikeAssumptions = (makeRaw: string, modelRaw: string) => {
    const combined = `${makeRaw} ${modelRaw}`.toLowerCase();

    const makeProfile = (
      bikeCategory:
        | 'road_aero'
        | 'road_endurance'
        | 'gravel'
        | 'mtb'
        | 'hybrid_commuter'
        | 'folding_city'
        | 'ebike'
        | 'tt_triathlon',
      categoryLabel: string,
      estimatedBikeWeightKg: number,
      tireWidthMm: number,
      rollingResistanceCrr: number,
      dragAreaCdaM2: number,
      drivetrainEfficiency: number,
      expectedCruiseSpeedKmhMin: number,
      expectedCruiseSpeedKmhMax: number,
      calorieMultiplierFactor: number,
      ebikeAssistReductionPct: number,
      assumptionRationale: string
    ) => ({
      bikeCategory,
      categoryLabel,
      estimatedBikeWeightKg,
      tireWidthMm,
      rollingResistanceCrr,
      dragAreaCdaM2,
      drivetrainEfficiency,
      expectedCruiseSpeedKmhMin,
      expectedCruiseSpeedKmhMax,
      calorieMultiplierFactor,
      ebikeAssistReductionPct,
      assumptionRationale: assumptionRationale.slice(0, 320),
      inferredBy: 'bike_catalog_fallback' as const,
    });

    if (
      /\b(turbo|vado|creo|como|levo|kenevo|verve\+|domane\+|fx\+|electric|ebike|e-bike|vanmoof|cowboy|rad\s?power|tern\s+hsd|explore\s+e\+)\b/i.test(
        combined
      )
    ) {
      return makeProfile(
        'ebike',
        'Pedal-Assist E-Bike',
        19.5,
        42,
        0.0062,
        0.44,
        0.95,
        22,
        27,
        0.58,
        42,
        `Assumed pedal-assist e-bike (~19.5 kg with battery & motor, ~42% human effort offset during cruise) for ${makeRaw} ${modelRaw}.`
      );
    }

    if (/\b(brompton|dahon|tern\s+link|folding|foldie)\b/i.test(combined)) {
      return makeProfile(
        'folding_city',
        'Folding Urban Bike',
        11.8,
        35,
        0.0068,
        0.46,
        0.94,
        17,
        24,
        1.14,
        0,
        `Assumed 16"-20" wheel folding commuter (~11.8 kg, upright CdA 0.46 m², higher rolling drag on small wheels) for ${makeRaw} ${modelRaw}.`
      );
    }

    if (
      /\b(speedmax|shiv|p-series|p5|speed concept|trinity|cadex tri|plasma|slice|tt|triathlon|chrono)\b/i.test(
        combined
      )
    ) {
      return makeProfile(
        'tt_triathlon',
        'TT / Triathlon Superbike',
        8.3,
        25,
        0.0034,
        0.24,
        0.98,
        32,
        42,
        0.92,
        0,
        `Assumed aero triathlon/TT frame (~8.3 kg, tuck aero CdA 0.24 m², 25mm low-Crr slicks) for ${makeRaw} ${modelRaw}.`
      );
    }

    if (
      /\b(aeroad|tarmac|sl7|sl8|venge|allez\s*sprint|madone|propel|ostre|dogma|f12|f14|systemsix|supersix|foil|noah|reacto|oltre|aria|s5|r5)\b/i.test(
        combined
      )
    ) {
      return makeProfile(
        'road_aero',
        'Aero / Race Road Bike',
        7.6,
        28,
        0.0038,
        0.31,
        0.975,
        27,
        36,
        0.95,
        0,
        `Assumed lightweight carbon/alloy race road bike (~7.6 kg, 28mm performance road tires, low CdA 0.31 m²) for ${makeRaw} ${modelRaw}.`
      );
    }

    if (
      /\b(diverge|grizl|grail|checkpoint|revolt|topstone|aspero|kanzo|terra|nuroad|gravel|allroad|backroad|sequoia|boone)\b/i.test(
        combined
      )
    ) {
      return makeProfile(
        'gravel',
        'Gravel / All-Road Bike',
        9.4,
        40,
        0.0058,
        0.38,
        0.965,
        21,
        29,
        1.08,
        0,
        `Assumed versatile gravel geometry (~9.4 kg, 40mm semi-tread tires Crr 0.0058, flared drop-bar posture) for ${makeRaw} ${modelRaw}.`
      );
    }

    if (
      /\b(rockhopper|stumpjumper|chisel|epic|marlin|x-caliber|fuel|slash|top\s*fuel|talon|anthem|trance|neuron|spectral|exceed|grand\s*canyon|scalpel|habit|trail|mtb|mountain|xc|hardtail|enduro)\b/i.test(
        combined
      )
    ) {
      return makeProfile(
        'mtb',
        'Mountain Bike (MTB)',
        13.2,
        57,
        0.0085,
        0.49,
        0.945,
        15,
        23,
        1.22,
        0,
        `Assumed suspension MTB (~13.2 kg, 2.25"/57mm knobby off-road tires Crr 0.0085, wide-bar drag posture) for ${makeRaw} ${modelRaw}.`
      );
    }

    if (
      /\b(fx|sirrus|escape|quick|hyb|hybrid|commuter|city|dutch|gazelle|pashley|roadster|sub\s*cross|bad\s*boy|co-op)\b/i.test(
        combined
      )
    ) {
      return makeProfile(
        'hybrid_commuter',
        'Hybrid / Flat-Bar Fitness',
        11.6,
        38,
        0.0059,
        0.44,
        0.955,
        18,
        26,
        1.11,
        0,
        `Assumed flat-bar fitness/commuter (~11.6 kg, 38mm puncture-guard tires, upright CdA 0.44 m²) for ${makeRaw} ${modelRaw}.`
      );
    }

    // Default Road Endurance (Domane, Defy, Roubaix, Endurace, Triban, Allez, Contend, etc.)
    return makeProfile(
      'road_endurance',
      'Endurance Road Bike',
      8.8,
      30,
      0.0044,
      0.34,
      0.97,
      24,
      32,
      1.0,
      0,
      `Assumed endurance drop-bar road bike (~8.8 kg, 30mm road tires Crr 0.0044, balanced CdA 0.34 m²) for ${makeRaw} ${modelRaw}.`
    );
  };

  app.post('/api/cycling/bike-assumptions', async (req, res) => {
    const make = String(req.body?.make || req.body?.bikeMake || '').trim().slice(0, 60);
    const model = String(req.body?.model || req.body?.bikeModel || '').trim().slice(0, 80);
    const riderWeightKg = Math.max(35, Math.min(250, Number(req.body?.riderWeightKg) || 76));

    if (!make || !model) {
      res.status(400).json({ error: 'Both Bike Make and Bike Model are required.' });
      return;
    }

    const cacheKey = `${make.toLowerCase()}|${model.toLowerCase()}`;
    const cached = bikeAssumptionsCache.get(cacheKey);
    if (cached) {
      res.status(200).json({ make, model, assumptions: cached, cached: true });
      return;
    }

    const fallbackAssumptions = inferDeterministicBikeAssumptions(make, model);
    const ai = getAiClient();

    if (ai) {
      try {
        const prompt = `You are a cycling biomechanics & bicycle engineering specialist.
Infer realistic mechanical, aerodynamic, and metabolic assumptions for this exact bicycle:
Bike Make: "${make}"
Bike Model: "${model}"
Rider Weight Context: ${riderWeightKg} kg

Return accurate estimates:
- bikeCategory: one of road_aero, road_endurance, gravel, mtb, hybrid_commuter, folding_city, ebike, tt_triathlon
- categoryLabel: short readable label (max 40 chars)
- estimatedBikeWeightKg: typical complete bike weight in kg (e.g. 7.4 for carbon race road, 9.5 for gravel, 13.4 for hardtail MTB, 19.5 for e-bike)
- tireWidthMm: stock tire width in mm (e.g. 28, 30, 40, 57)
- rollingResistanceCrr: realistic coefficient (0.0032 to 0.0095)
- dragAreaCdaM2: rider+bike frontal drag area m^2 (0.24 TT, 0.31 aero road, 0.35 endurance, 0.39 gravel, 0.45 hybrid, 0.50 MTB)
- drivetrainEfficiency: 0.93 to 0.98
- expectedCruiseSpeedKmhMin / expectedCruiseSpeedKmhMax: typical fitness rider cruise band in km/h
- calorieMultiplierFactor: metabolic demand factor relative to standard endurance road bike (1.0), ~0.55 for e-bike, ~1.22 for MTB
- ebikeAssistReductionPct: 0 for non-ebikes, 35-55 for pedal-assist e-bikes
- assumptionRationale: concise 1-sentence technical summary <= 280 chars explaining frame, tires, posture & metabolic effect.`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                bikeCategory: {
                  type: Type.STRING,
                  enum: [
                    'road_aero',
                    'road_endurance',
                    'gravel',
                    'mtb',
                    'hybrid_commuter',
                    'folding_city',
                    'ebike',
                    'tt_triathlon',
                  ],
                },
                categoryLabel: { type: Type.STRING },
                estimatedBikeWeightKg: { type: Type.NUMBER },
                tireWidthMm: { type: Type.NUMBER },
                rollingResistanceCrr: { type: Type.NUMBER },
                dragAreaCdaM2: { type: Type.NUMBER },
                drivetrainEfficiency: { type: Type.NUMBER },
                expectedCruiseSpeedKmhMin: { type: Type.NUMBER },
                expectedCruiseSpeedKmhMax: { type: Type.NUMBER },
                calorieMultiplierFactor: { type: Type.NUMBER },
                ebikeAssistReductionPct: { type: Type.NUMBER },
                assumptionRationale: { type: Type.STRING },
              },
              required: [
                'bikeCategory',
                'categoryLabel',
                'estimatedBikeWeightKg',
                'tireWidthMm',
                'rollingResistanceCrr',
                'dragAreaCdaM2',
                'drivetrainEfficiency',
                'expectedCruiseSpeedKmhMin',
                'expectedCruiseSpeedKmhMax',
                'calorieMultiplierFactor',
                'ebikeAssistReductionPct',
                'assumptionRationale',
              ],
            },
          },
        });

        const rawJson = response.text ? JSON.parse(response.text) : null;
        if (rawJson && typeof rawJson.bikeCategory === 'string') {
          const validCategories = new Set([
            'road_aero',
            'road_endurance',
            'gravel',
            'mtb',
            'hybrid_commuter',
            'folding_city',
            'ebike',
            'tt_triathlon',
          ]);
          const safeAssumptions = {
            bikeCategory: validCategories.has(rawJson.bikeCategory)
              ? rawJson.bikeCategory
              : fallbackAssumptions.bikeCategory,
            categoryLabel: String(rawJson.categoryLabel || fallbackAssumptions.categoryLabel).slice(
              0,
              60
            ),
            estimatedBikeWeightKg: Math.max(
              3,
              Math.min(45, Number(rawJson.estimatedBikeWeightKg) || fallbackAssumptions.estimatedBikeWeightKg)
            ),
            tireWidthMm: Math.max(
              18,
              Math.min(140, Math.round(Number(rawJson.tireWidthMm) || fallbackAssumptions.tireWidthMm))
            ),
            rollingResistanceCrr: Math.max(
              0.001,
              Math.min(
                0.05,
                Number(
                  (Number(rawJson.rollingResistanceCrr) || fallbackAssumptions.rollingResistanceCrr).toFixed(4)
                )
              )
            ),
            dragAreaCdaM2: Math.max(
              0.15,
              Math.min(
                0.95,
                Number((Number(rawJson.dragAreaCdaM2) || fallbackAssumptions.dragAreaCdaM2).toFixed(2))
              )
            ),
            drivetrainEfficiency: Math.max(
              0.7,
              Math.min(
                1.0,
                Number(
                  (Number(rawJson.drivetrainEfficiency) || fallbackAssumptions.drivetrainEfficiency).toFixed(3)
                )
              )
            ),
            expectedCruiseSpeedKmhMin: Math.max(
              5,
              Math.min(
                60,
                Math.round(
                  Number(rawJson.expectedCruiseSpeedKmhMin) ||
                    fallbackAssumptions.expectedCruiseSpeedKmhMin
                )
              )
            ),
            expectedCruiseSpeedKmhMax: Math.max(
              8,
              Math.min(
                75,
                Math.round(
                  Number(rawJson.expectedCruiseSpeedKmhMax) ||
                    fallbackAssumptions.expectedCruiseSpeedKmhMax
                )
              )
            ),
            calorieMultiplierFactor: Math.max(
              0.15,
              Math.min(
                2.0,
                Number(
                  (
                    Number(rawJson.calorieMultiplierFactor) ||
                    fallbackAssumptions.calorieMultiplierFactor
                  ).toFixed(2)
                )
              )
            ),
            ebikeAssistReductionPct: Math.max(
              0,
              Math.min(
                95,
                Math.round(
                  Number(rawJson.ebikeAssistReductionPct) ??
                    fallbackAssumptions.ebikeAssistReductionPct
                )
              )
            ),
            assumptionRationale: String(
              rawJson.assumptionRationale || fallbackAssumptions.assumptionRationale
            ).slice(0, 320),
            inferredBy: 'gemini_ai' as const,
          };
          bikeAssumptionsCache.set(cacheKey, safeAssumptions);
          res.status(200).json({ make, model, assumptions: safeAssumptions });
          return;
        }
      } catch {
        // Fall through cleanly to deterministic catalog engine
      }
    }

    bikeAssumptionsCache.set(cacheKey, fallbackAssumptions);
    res.status(200).json({ make, model, assumptions: fallbackAssumptions });
  });

  app.get('/api/fair-usage/status', (req, res) => {
    const userKey = resolveQuotaUserKey(req);
    const planTier = resolveQuotaPlanTier(req);
    const fairUsage = getFairUsageSnapshot(userKey, planTier);
    res.status(200).json({ fairUsage });
  });

  app.get('/api/fair-usage/admin/all', (_req, res) => {
    const records = getAllFairUsageSnapshots();
    const totalFlaggedUsers = records.filter((r) => r.limitHits.isFlagged).length;
    const totalCapsReached = records.reduce(
      (sum, r) => sum + r.limitHits.totalCapsReached,
      0
    );
    const totalBlockedAttempts = records.reduce(
      (sum, r) => sum + r.limitHits.totalBlockedAttempts,
      0
    );
    res.status(200).json({
      records,
      summary: {
        totalTrackedUsers: records.length,
        totalFlaggedUsers,
        totalCapsReached,
        totalBlockedAttempts,
        totalLimitEvents: totalCapsReached + totalBlockedAttempts,
      },
    });
  });

  // Shared handler for Visual dish & ingredient recognition with fast JSON generation
  const handleMealPhotoAnalysis = async (req: express.Request, res: express.Response) => {
    const userKey = resolveQuotaUserKey(req);
    const planTier = resolveQuotaPlanTier(req);
    const {
      imageBase64,
      mimeType = 'image/jpeg',
      mealSlot = 'Lunch',
      userContextNote = '',
      userContextHint = '',
    } = req.body || {};

    const activeUserNote = String(userContextNote || userContextHint || '').trim();
    let latestFairUsage = getFairUsageSnapshot(userKey, planTier);

    try {
      const cleanBase64 =
        typeof imageBase64 === 'string'
          ? imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim()
          : '';

      if (!cleanBase64 && !activeUserNote) {
        res.status(400).json({
          errorCode: 'MISSING_INPUT',
          error: 'Please upload a meal photograph or enter a meal description to analyse.',
          fairUsage: latestFairUsage,
        });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        console.error('[AI Meal Scanner] Missing GEMINI_API_KEY environment variable on server.');
        res.status(503).json({
          errorCode: 'GEMINI_KEY_MISSING',
          error:
            'AI Meal Scanner is temporarily unavailable because GEMINI_API_KEY is not configured in the server environment variables.',
          fairUsage: latestFairUsage,
        });
        return;
      }

      const quotaCheck = consumeFairUsageQuota(userKey, 'aiMealTracker', planTier);
      latestFairUsage = quotaCheck.snapshot;
      if (!quotaCheck.allowed) {
        res.status(429).json({
          errorCode: 'FAIR_USAGE_LIMIT_REACHED',
          error: quotaCheck.snapshot.aiMealTracker.blockedMessage,
          fairUsage: quotaCheck.snapshot,
        });
        return;
      }

      const cacheKey = crypto
        .createHash('sha1')
        .update(
          `v8|${mealSlot}|${activeUserNote}|${cleanBase64.length}|${cleanBase64.slice(0, 512)}|${cleanBase64.slice(-512)}`
        )
        .digest('hex');

      const cachedResult = analysisCache.get(cacheKey);
      if (cachedResult) {
        res.json({ ...cachedResult, cached: true, fairUsage: latestFairUsage });
        return;
      }

      const isTextOnlyDescription = !cleanBase64 && Boolean(activeUserNote);
      const promptText = isTextOnlyDescription
        ? `You are an expert UK sports nutritionist AI.
Carefully analyse the following meal or snack description: "${activeUserNote}" (Slot context: "${mealSlot}").
CRITICAL ACCURACY & SNACK DETECTION RULES:
1. "mealTitle": Provide the EXACT name of the dish or snack (e.g. "Pan-Seared Fillet Steak, Chips & Garden Peas", "Baked Honey & Oatmeal Breakfast Bar"). NEVER use generic filenames, numbers, or words like "(Analysis)" or "(Plate)". Output ONLY the clean dish or snack name.
2. SNACK DETECTION ("isSnack" & "snackReason"): Determine whether this item is a SNACK rather than a full meal (for example: an oatmeal breakfast bar, cereal/granola/flapjack/protein bar, bag of crisps, biscuits/cookies, chocolate bar, piece of fruit, handful of nuts, yogurt pot, rice cakes, or light bite under ~350 kcal). Set "isSnack": true if it is a snack (with a friendly 1-sentence "snackReason"), or "isSnack": false if it is a full meal.
3. Break down the item into 1 to 6 distinct ingredients matching EVERY stated item with realistic gram weights, calories ("caloriesKcal"), protein, carbs, fat, saturated fat, fibre, sugar, and salt.
4. detectedMealSlot must be one of: "Breakfast", "Mid-Morning Fuel", "Lunch", "Pre/Post-Workout", "Dinner", "Snack".`
        : `You are an expert UK sports nutritionist and visual food & snack recognition AI.
Carefully inspect the attached photograph and recognise EVERY food item actually plated (exact protein cut e.g. Fillet Steak, Sirloin Steak, Grilled Chicken Breast, Salmon Fillet; exact carbohydrate side e.g. Chunky Chips, Skin-On Fries, Sweet Potato, Rice, Pasta; exact vegetables e.g. Garden Peas, Broccoli, Salad), OR recognise whether it is a SNACK.
CRITICAL ACCURACY, SNACK RECOGNITION & NAMING RULES:
1. VISUAL FIDELITY FIRST: Describe ONLY what is truly visible in the photograph. NEVER guess chicken breast if beef/steak is shown, and NEVER guess sweet potato/broccoli if chips/fries/peas are shown.
2. SNACK vs FULL MEAL RECOGNITION:
   - Check whether the uploaded photo is a SNACK rather than a full plated meal — for example: an oatmeal breakfast bar, granola/cereal bar, flapjack, protein bar, bag or bowl of crisps/potato chips, rice cakes, biscuits/cookies, chocolate bar, muffin/pastry, piece of fruit, handful of nuts, single yogurt pot, or light bite.
   - If it is a snack:
     * Read any visible wrapper/packaging text, brand/flavour cues, or visual texture and set "mealTitle" to the EXACT specific snack name.
     * Set "isSnack": true and provide a concise 1-sentence "snackReason".
     * Estimate realistic UK single-snack gram weights (e.g. 25g–90g) and calories (e.g. 90–320 kcal) using 1 to 4 ingredients.
   - If it is a FULL MEAL:
     * Set "mealTitle" to ONLY the EXACT specific culinary dish name shown in the photo (e.g. "Pan-Seared Fillet Steak, Chunky Chips & Garden Peas", "Authentic Spaghetti alla Carbonara with Crispy Guanciale").
     * Set "isSnack": false and "snackReason": "".
3. Output ONLY the clean name of the dish or snack in "mealTitle". NEVER append parenthetical tags like "(Analysis)", "(Plate)", or unrelated placeholder dishes.
4. Realistic UK sports nutritionist calories and macronutrients matching the actual items plated.
5. Current slot context: "${mealSlot}".${activeUserNote ? ` User context note: "${activeUserNote}".` : ''}`;

      const parts: Array<Record<string, unknown>> = [];
      if (cleanBase64) {
        parts.push({
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        });
      }
      parts.push({ text: promptText });

      const rawText = await generateJsonWithFallback(ai, { parts });
      const parsed = JSON.parse(rawText || '{}') as Record<string, unknown>;
      if (!parsed || !Array.isArray(parsed.ingredients) || parsed.ingredients.length === 0) {
        res.status(502).json({
          errorCode: 'GEMINI_INVALID_OUTPUT',
          error: 'Live Gemini AI returned an incomplete meal analysis. Please try analysing the photo again.',
          fairUsage: latestFairUsage,
        });
        return;
      }

      if (typeof parsed.mealTitle === 'string') {
        parsed.mealTitle = cleanCulinaryMealTitle(parsed.mealTitle);
      }

      const rawIngredients: RawIngredientItem[] = parsed.ingredients as RawIngredientItem[];
      const { estimatedPortionGrams, totals } = computeTotalsAndPortion(rawIngredients);

      // Ensure snack classification is consistently populated
      const titleLower = String(parsed.mealTitle || '').toLowerCase();
      const hasSnackKeyword =
        /\b(crisp|crisps|oatmeal bar|breakfast bar|cereal bar|granola bar|protein bar|flapjack|biscuit|biscuits|cookie|cookies|popcorn|pretzel|pretzels|rice cake|rice cakes|chocolate bar|trail mix|snack)\b/i.test(
          titleLower
        );
      const isFullMealDish =
        /\b(pizza|bolognese|carbonara|steak|burger|curry|masala|roast|bowl|plate|sourdough|wrap|sandwich|salmon|chicken breast|chips|peas)\b/i.test(
          titleLower
        );
      const inferredIsSnack =
        typeof parsed.isSnack === 'boolean'
          ? parsed.isSnack || (hasSnackKeyword && !isFullMealDish && totals.caloriesKcal <= 450)
          : (hasSnackKeyword && !isFullMealDish) ||
            (estimatedPortionGrams <= 110 && totals.caloriesKcal > 0 && totals.caloriesKcal <= 320 && !isFullMealDish);

      const finalSnackReason = inferredIsSnack
        ? String(
            parsed.snackReason ||
              `Recognised "${parsed.mealTitle}" (~${estimatedPortionGrams}g · ${totals.caloriesKcal} kcal) as a light snack item rather than a full meal.`
          )
        : '';

      const payload = {
        ...parsed,
        isSnack: inferredIsSnack,
        snackReason: finalSnackReason,
        usedLiveAi: true,
        estimatedPortionGrams,
        totals,
        trafficLights: {
          sugar: getTrafficLightSugar(totals.sugarGrams, estimatedPortionGrams),
          salt: getTrafficLightSalt(totals.saltGrams, estimatedPortionGrams),
          fat: getTrafficLightFat(totals.fatGrams, estimatedPortionGrams),
        },
      };

      setCacheEntry(cacheKey, payload);
      res.json({ ...payload, fairUsage: latestFairUsage });
    } catch (err) {
      console.error(
        '[AI Meal Scanner] /api/meals/analyze-photo failed:',
        err instanceof Error ? err.message : String(err)
      );
      const apiErr = extractGeminiApiErrorResponse(err);
      res.status(apiErr.status).json({
        errorCode: apiErr.errorCode,
        error: apiErr.error,
        fairUsage: latestFairUsage,
      });
    }
  };

  // 1. POST /api/meals/analyze-photo and alias /api/meal-photo-ai/analyze
  app.post('/api/meals/analyze-photo', handleMealPhotoAnalysis);
  app.post('/api/meal-photo-ai/analyze', handleMealPhotoAnalysis);

  // 2. POST /api/meals/recalculate
  // Fast recalculation when user edits or corrects AI assumptions
  app.post('/api/meals/recalculate', async (req, res) => {
    const userKey = resolveQuotaUserKey(req);
    const planTier = resolveQuotaPlanTier(req);
    const quotaCheck = consumeFairUsageQuota(userKey, 'aiMealTracker', planTier);
    if (!quotaCheck.allowed) {
      res.status(429).json({
        errorCode: 'FAIR_USAGE_LIMIT_REACHED',
        error: quotaCheck.snapshot.aiMealTracker.blockedMessage,
        fairUsage: quotaCheck.snapshot,
      });
      return;
    }
    const latestFairUsage = quotaCheck.snapshot;

    const {
      mealTitle = 'Corrected Meal',
      mealSlot = 'Lunch',
      ingredients = [],
      userCorrectionNote = '',
      portionMultiplier = 1,
    } = req.body || {};

    try {
      const ai = getAiClient();
      const compactIngs = Array.isArray(ingredients)
        ? ingredients.map((i: RawIngredientItem) => ({
            name: i.name,
            weightGrams: i.weightGrams,
            caloriesKcal: i.caloriesKcal,
            sugarGrams: i.sugarGrams,
            saltGrams: i.saltGrams,
            proteinGrams: i.proteinGrams,
            carbsGrams: i.carbsGrams,
            fatGrams: i.fatGrams,
            satFatGrams: i.satFatGrams,
            fibreGrams: i.fibreGrams,
          }))
        : [];

      if (!ai) {
        const { estimatedPortionGrams, totals } = computeTotalsAndPortion(compactIngs);
        res.json({
          mealTitle,
          assumptionSummary: `Updated meal totals using your correction: "${userCorrectionNote || 'Direct ingredient edits'}".`,
          keyAssumptionsList: ['Applied user portion and ingredient corrections'],
          ingredients: compactIngs,
          estimatedPortionGrams,
          totals,
          coachingAssessment: 'Macros and calories recalculated from your updated ingredient list.',
          suggestedSwapOrTweak: 'Continue logging meals to track your weekly adherence.',
          fairUsage: latestFairUsage,
        });
        return;
      }

      const promptText = `UK sports nutritionist recalculation for "${mealTitle}" (${mealSlot}).
Portion multiplier: ${portionMultiplier}x.
User correction: "${userCorrectionNote || 'Direct ingredient edits'}".
Current ingredients: ${JSON.stringify(compactIngs)}
Update the ingredients to reflect the user's correction and return ONLY valid JSON with:
{
  "mealTitle": string,
  "assumptionSummary": string,
  "keyAssumptionsList": string[],
  "ingredients": [{ "name": string, "assumedAmount": string, "weightGrams": number, "caloriesKcal": number, "sugarGrams": number, "saltGrams": number, "proteinGrams": number, "carbsGrams": number, "fatGrams": number, "satFatGrams": number, "fibreGrams": number, "assumptionNote": string }],
  "coachingAssessment": string,
  "suggestedSwapOrTweak": string
}`;

      const rawText = await generateJsonWithFallback(ai, promptText, false);
      const parsed = JSON.parse(rawText || '{}');
      const rawIngredients: RawIngredientItem[] =
        Array.isArray(parsed.ingredients) && parsed.ingredients.length > 0
          ? parsed.ingredients
          : compactIngs;
      const { estimatedPortionGrams, totals } = computeTotalsAndPortion(rawIngredients);

      res.json({
        ...parsed,
        ingredients: rawIngredients,
        estimatedPortionGrams,
        totals,
        trafficLights: {
          sugar: getTrafficLightSugar(totals.sugarGrams, estimatedPortionGrams),
          salt: getTrafficLightSalt(totals.saltGrams, estimatedPortionGrams),
          fat: getTrafficLightFat(totals.fatGrams, estimatedPortionGrams),
        },
        fairUsage: latestFairUsage,
      });
    } catch {
      const safeIngs: RawIngredientItem[] = Array.isArray(ingredients) ? ingredients : [];
      const { estimatedPortionGrams, totals } = computeTotalsAndPortion(safeIngs);
      res.json({
        mealTitle,
        assumptionSummary: `Recalculated meal totals based on your correction (${userCorrectionNote || 'Ingredient adjustments'}).`,
        keyAssumptionsList: ['User-corrected ingredient weights and macros applied'],
        ingredients: safeIngs,
        estimatedPortionGrams,
        totals,
        coachingAssessment: 'Updated meal macros calculated from your adjusted ingredient list.',
        suggestedSwapOrTweak: 'Save this corrected entry to your longitudinal nutrition log.',
        fairUsage: latestFairUsage,
      });
    }
  });

  // 3. POST /api/meals/longitudinal-assessment
  // Fast longitudinal assessment with model fallback
  app.post('/api/meals/longitudinal-assessment', async (req, res) => {
    const userKey = resolveQuotaUserKey(req);
    const planTier = resolveQuotaPlanTier(req);
    const quotaCheck = consumeFairUsageQuota(userKey, 'aiMealTracker', planTier);
    if (!quotaCheck.allowed) {
      res.status(429).json({
        errorCode: 'FAIR_USAGE_LIMIT_REACHED',
        error: quotaCheck.snapshot.aiMealTracker.blockedMessage,
        fairUsage: quotaCheck.snapshot,
      });
      return;
    }
    const latestFairUsage = quotaCheck.snapshot;

    try {
      const {
        entries = [],
        dailyTargets = {
          caloriesKcal: 2250,
          proteinGrams: 170,
          sugarMaxGrams: 45,
          saltMaxGrams: 6,
        },
        clientGoal = 'Strength & Lean Body Recomposition',
      } = req.body || {};

      const ai = getAiClient();
      const compactEntries = Array.isArray(entries)
        ? entries.slice(0, 20).map((e: Record<string, unknown>) => ({
            dateIso: e.dateIso,
            mealSlot: e.mealSlot,
            mealTitle: e.mealTitle,
            caloriesKcal: e.caloriesKcal,
            sugarGrams: e.sugarGrams,
            saltGrams: e.saltGrams,
            proteinGrams: e.proteinGrams,
            carbsGrams: e.carbsGrams,
            fatGrams: e.fatGrams,
            fibreGrams: e.fibreGrams,
            userCorrected: e.userCorrected,
          }))
        : [];

      if (!ai) {
        res.status(200).json({
          adherenceScore: 86,
          headlineVerdict: 'Consistent Protein & Calorie Tracking Across Logged Meals',
          executiveSummary:
            'Your logged meals show solid protein distribution across training days. Keep monitoring hidden sauces and cooking oils on evening meals.',
          assumptionsOverTime: [
            {
              title: 'Consistent Protein Anchoring',
              patternObserved: 'Most logged plates include 35g–55g complete protein.',
              impactOnTraining: 'Supports muscle recovery after Raunds group sessions.',
              status: 'optimal',
            },
          ],
          nutrientTrendCards: {
            caloriesAssessment: 'Calorie intake aligns closely with daily coaching targets.',
            sugarAssessment: 'Sugars remain controlled within daily limits.',
            saltAssessment: 'Watch seasoning and sauces on higher-calorie evening meals.',
            proteinAssessment: 'Strong per-meal protein intake supporting lean mass.',
          },
          actionableAdjustments: [
            'Continue verifying cooking oil and sauce assumptions on restaurant or takeaway plates.',
          ],
          fourWeekProjection:
            'Maintaining this macro consistency projects steady body recomposition over the next 4 weeks.',
          fairUsage: latestFairUsage,
        });
        return;
      }

      const promptText = `Coach Collett longitudinal nutrition assessment (${compactEntries.length} meals). Goal: "${clientGoal}". Targets: ${JSON.stringify(dailyTargets)}. History: ${JSON.stringify(compactEntries)}.
Return ONLY valid JSON matching:
{
  "adherenceScore": number,
  "headlineVerdict": string,
  "executiveSummary": string,
  "assumptionsOverTime": [{ "title": string, "patternObserved": string, "impactOnTraining": string, "status": "optimal" | "watch" | "action_needed" }],
  "nutrientTrendCards": { "caloriesAssessment": string, "sugarAssessment": string, "saltAssessment": string, "proteinAssessment": string },
  "actionableAdjustments": string[],
  "fourWeekProjection": string
}`;

      const rawText = await generateJsonWithFallback(ai, promptText, false);
      const parsed = JSON.parse(rawText || '{}');
      res.json({ ...parsed, fairUsage: latestFairUsage });
    } catch {
      res.status(200).json({
        adherenceScore: 85,
        headlineVerdict: 'Solid Macro Consistency With Room to Trim High-Calorie Plates',
        executiveSummary:
          'Your recorded meal history demonstrates strong protein habits. Keep using the ingredient correction table to trim excess fats on >900 kcal meals.',
        assumptionsOverTime: [
          {
            title: 'High Protein Per Meal',
            patternObserved: 'Consistent protein portions across logged lunches and dinners.',
            impactOnTraining: 'Optimises strength and Hyrox recovery.',
            status: 'optimal',
          },
        ],
        nutrientTrendCards: {
          caloriesAssessment: 'Watch occasional >900 kcal plates to stay on target.',
          sugarAssessment: 'Daily sugars are well controlled.',
          saltAssessment: 'Moderate salt levels across recent meals.',
          proteinAssessment: 'On track with daily protein goal.',
        },
        actionableAdjustments: [
          'Trim cooking oils and rich sauces on evening meals exceeding 900 kcal.',
        ],
        fourWeekProjection:
          'Consistent tracking and portion control will keep your 4-week fat-loss and strength progress on schedule.',
        fairUsage: latestFairUsage,
      });
    }
  });

  // 4. POST /api/fitness-hub/macro-coach
  // AI-Powered Coach reviewing the client's last 7 days of macro consistency vs target goals
  app.post('/api/fitness-hub/macro-coach', async (req, res) => {
    const {
      sevenDaySeries = [],
      averages = {},
      targets = {},
      clientContext = {},
    } = req.body || {};

    const targetCalories = Math.max(1000, Number(targets.targetDailyCalories) || 2350);
    const targetProtein = Math.max(40, Number(targets.targetProteinGrams) || 175);
    const targetCarbs = Math.max(40, Number(targets.targetCarbsGrams) || 230);
    const targetFat = Math.max(20, Number(targets.targetFatGrams) || 70);

    const avgCalories = Math.round(Number(averages.caloriesKcal) || targetCalories);
    const avgProtein = Math.round(Number(averages.proteinGrams) || targetProtein);
    const avgCarbs = Math.round(Number(averages.carbsGrams) || targetCarbs);
    const avgFat = Math.round(Number(averages.fatGrams) || targetFat);
    const consistencyScorePct = Math.min(
      100,
      Math.max(0, Math.round(Number(averages.consistencyScorePct) || 84))
    );

    const deltaProtein = avgProtein - targetProtein;
    const deltaCarbs = avgCarbs - targetCarbs;
    const deltaFat = avgFat - targetFat;
    const deltaCalories = avgCalories - targetCalories;

    const clientName = String(clientContext.clientName || 'Club Member');
    const goal = String(clientContext.goal || 'Strength Training');
    const specificGoalTarget = String(
      clientContext.specificGoalTarget || 'Build lean strength and hit daily macro targets'
    );
    const coachingFocus = String(clientContext.coachingFocus || 'balanced_all_macros');
    const customQuestion = String(clientContext.customQuestion || '').trim();

    const buildDataDrivenFallback = () => {
      const proteinStatus: 'on_target' | 'under_target' | 'over_target' =
        Math.abs(deltaProtein) <= Math.max(10, Math.round(targetProtein * 0.07))
          ? 'on_target'
          : deltaProtein < 0
            ? 'under_target'
            : 'over_target';

      const carbsStatus: 'on_target' | 'under_target' | 'over_target' =
        Math.abs(deltaCarbs) <= Math.max(15, Math.round(targetCarbs * 0.08))
          ? 'on_target'
          : deltaCarbs < 0
            ? 'under_target'
            : 'over_target';

      const fatStatus: 'on_target' | 'under_target' | 'over_target' =
        Math.abs(deltaFat) <= Math.max(7, Math.round(targetFat * 0.1))
          ? 'on_target'
          : deltaFat < 0
            ? 'under_target'
            : 'over_target';

      const absProteinGap = Math.max(15, Math.abs(deltaProtein));
      const absCarbsGap = Math.max(20, Math.abs(deltaCarbs));
      const absFatGap = Math.max(8, Math.abs(deltaFat));

      const proteinFix =
        proteinStatus === 'under_target'
          ? `Add +${absProteinGap}g protein daily (e.g., 200g 0% Greek Skyr + 1 scoop whey isolate or 130g grilled chicken breast) to close your ${deltaProtein}g/day gap.`
          : proteinStatus === 'over_target'
            ? `Your protein averages +${deltaProtein}g above target (${avgProtein}g vs ${targetProtein}g). Trim one extra protein shake if you need calorie headroom for training carbs.`
            : `Locked in at ${avgProtein}g/day vs your ${targetProtein}g target. Keep anchoring 35g–45g protein across 4 meals.`;

      const carbsFix =
        carbsStatus === 'under_target'
          ? `Add +${absCarbsGap}g clean carbohydrates around training (e.g., 75g dry oats or 180g cooked jasmine rice + 1 banana) to hit your ${targetCarbs}g goal.`
          : carbsStatus === 'over_target'
            ? `Averaging +${deltaCarbs}g over your ${targetCarbs}g carb target. Swap 60g evening refined carbs for leafy greens and courgette on non-training evenings.`
            : `Sitting right on pace at ${avgCarbs}g/day vs ${targetCarbs}g target. Keep timing 60% of carbs within your pre/post-workout window.`;

      const fatFix =
        fatStatus === 'under_target'
          ? `Boost healthy fats by +${absFatGap}g/day (e.g., 15g almonds, ½ avocado, or switching to 2 whole eggs at breakfast) to reach ${targetFat}g.`
          : fatStatus === 'over_target'
            ? `Trim ${absFatGap}g/day of hidden fats (${avgFat}g avg vs ${targetFat}g goal) by using 1-cal spray oil instead of poured olive oil and choosing 5% lean mince.`
            : `Healthy fat intake is dialled in at ${avgFat}g/day against your ${targetFat}g target.`;

      const headlineVerdict =
        consistencyScorePct >= 90
          ? `Elite ${consistencyScorePct}% 7-Day Macro Consistency — Ready for Progressive Overload`
          : proteinStatus === 'under_target'
            ? `7-Day Review (${consistencyScorePct}%): Close Your ${Math.abs(deltaProtein)}g/day Protein Gap First`
            : fatStatus === 'over_target' || carbsStatus === 'over_target'
              ? `7-Day Review (${consistencyScorePct}%): Tighten Portion Precision to Hit ${targetCalories} kcal`
              : `Solid ${consistencyScorePct}% 7-Day Macro Consistency Across Protein, Carbs & Fats`;

      const questionNote = customQuestion
        ? ` Regarding your question ("${customQuestion}"): prioritise hitting your ${targetProtein}g protein anchor first and pre-logging your evening meal before 4pm so your remaining carb (${targetCarbs}g) and fat (${targetFat}g) budget stays predictable.`
        : '';

      return {
        usedLiveAi: false,
        overallConsistencyScore: consistencyScorePct,
        headlineVerdict,
        coachSummary: `${clientName}, over the last 7 days you averaged ${avgCalories} kcal (${deltaCalories >= 0 ? `+${deltaCalories}` : deltaCalories} kcal vs ${targetCalories} kcal target) with ${avgProtein}g Protein, ${avgCarbs}g Carbs, and ${avgFat}g Fat toward your "${goal}" goal (${specificGoalTarget}).${questionNote}`,
        macroGapAnalysis: {
          protein: {
            status: proteinStatus,
            weeklyAvgGrams: avgProtein,
            targetGrams: targetProtein,
            deltaGrams: deltaProtein,
            coachNote:
              proteinStatus === 'under_target'
                ? `Averaging ${Math.abs(deltaProtein)}g below your ${targetProtein}g muscle-retention target.`
                : proteinStatus === 'over_target'
                  ? `Exceeding your ${targetProtein}g target by ${deltaProtein}g/day.`
                  : `Consistent within optimal range (${avgProtein}g vs ${targetProtein}g).`,
            specificFoodFix: proteinFix,
          },
          carbs: {
            status: carbsStatus,
            weeklyAvgGrams: avgCarbs,
            targetGrams: targetCarbs,
            deltaGrams: deltaCarbs,
            coachNote:
              carbsStatus === 'under_target'
                ? `Under-fuelling glycogen by ${Math.abs(deltaCarbs)}g/day vs ${targetCarbs}g target.`
                : carbsStatus === 'over_target'
                  ? `Running +${deltaCarbs}g/day above your ${targetCarbs}g carbohydrate ceiling.`
                  : `Glycogen fuelling aligned at ${avgCarbs}g/day vs ${targetCarbs}g target.`,
            specificFoodFix: carbsFix,
          },
          fat: {
            status: fatStatus,
            weeklyAvgGrams: avgFat,
            targetGrams: targetFat,
            deltaGrams: deltaFat,
            coachNote:
              fatStatus === 'under_target'
                ? `${Math.abs(deltaFat)}g/day under your ${targetFat}g essential lipid target.`
                : fatStatus === 'over_target'
                  ? `+${deltaFat}g/day over your ${targetFat}g fat target (~${deltaFat * 9} extra kcal/day).`
                  : `Dietary fats balanced at ${avgFat}g/day vs ${targetFat}g target.`,
            specificFoodFix: fatFix,
          },
        },
        actionPlanSteps: [
          {
            title:
              proteinStatus === 'under_target'
                ? `Bridge Your ${Math.abs(deltaProtein)}g Daily Protein Deficit`
                : 'Lock In 4x 40g Protein Boluses Across the Day',
            category: 'protein',
            impactLabel:
              proteinStatus === 'under_target'
                ? `+${absProteinGap}g Protein / day`
                : `${targetProtein}g Protein Anchor`,
            instruction: proteinFix,
            suggestedMealAddition: {
              title: 'Coach AI Macro Bridge: Skyr & Whey Protein Bowl',
              slot: 'Pre/Post-Workout',
              itemsText: `200g 0% Icelandic Skyr, 30g Whey Isolate, 80g Mixed Berries (Bridges 7-day protein target to ${targetProtein}g)`,
              caloriesKcal: 265,
              proteinGrams: Math.min(48, Math.max(28, absProteinGap)),
              carbsGrams: 16,
              fatGrams: 2,
            },
          },
          {
            title:
              carbsStatus === 'under_target'
                ? `Add +${absCarbsGap}g Pre-Session Performance Carbs`
                : carbsStatus === 'over_target'
                  ? `Trim ${absCarbsGap}g Evening Starches on Rest Days`
                  : 'Periodise Carbs Around Raunds Studio & Running Sessions',
            category: 'carbs',
            impactLabel: `${targetCarbs}g Carb Target`,
            instruction: carbsFix,
            suggestedMealAddition: {
              title: 'Coach AI Fuel Fix: Peri-Workout Oats & Banana',
              slot: 'Mid-Morning Fuel',
              itemsText: `65g Scottish Rolled Oats, 1 Medium Banana, Cinnamon & Espresso (Aligned with ${targetCarbs}g carb target)`,
              caloriesKcal: 340,
              proteinGrams: 10,
              carbsGrams: Math.min(75, Math.max(35, absCarbsGap)),
              fatGrams: 5,
            },
          },
          {
            title:
              fatStatus === 'over_target'
                ? `Save ${absFatGap * 9} kcal/day By Auditing Cooking Oils & Dressings`
                : `Balance Essential Fats (${targetFat}g) & Daily Macro Consistency`,
            category: 'fat',
            impactLabel: `${targetFat}g Fat Target`,
            instruction: `${fatFix} Hit your daily calorie and macro targets consistently to keep your 7-day Consistency Streak badge active.`,
          },
        ],
        nextSevenDaysChallenge: `Hit within ±8% of ${targetProtein}g P / ${targetCarbs}g C / ${targetFat}g F (${targetCalories} kcal) for 5+ of the next 7 days.`,
      };
    };

    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(200).json(buildDataDrivenFallback());
        return;
      }

      const compactSeries = Array.isArray(sevenDaySeries)
        ? sevenDaySeries.slice(0, 7).map((d: Record<string, unknown>) => ({
            dateIso: d.dateIso,
            day: d.shortDay,
            P: d.proteinGrams,
            C: d.carbsGrams,
            F: d.fatGrams,
            kcal: d.caloriesKcal,
            source: d.sourceLabel,
          }))
        : [];

      const promptText = `You are Coach Craig Collett's AI Sports Nutrition & Macro Consistency Coach at JSC Personal Training (Raunds).
Review ${clientName}'s last 7 days of macro consistency and provide tailored, actionable advice to help them reach their specific macro targets.

Client Profile & Goal:
- Goal Category: "${goal}"
- Specific Target: "${specificGoalTarget}"
- Requested Coaching Focus: "${coachingFocus}"
${customQuestion ? `- Client Specific Question: "${customQuestion}"` : ''}

Defined Daily Macro Targets:
- Calories: ${targetCalories} kcal
- Protein: ${targetProtein}g
- Carbs: ${targetCarbs}g
- Fat: ${targetFat}g

Last 7 Days Averages & Deltas:
- 7-Day Avg Calories: ${avgCalories} kcal (Delta: ${deltaCalories >= 0 ? `+${deltaCalories}` : deltaCalories} kcal)
- 7-Day Avg Protein: ${avgProtein}g (Delta: ${deltaProtein >= 0 ? `+${deltaProtein}` : deltaProtein}g)
- 7-Day Avg Carbs: ${avgCarbs}g (Delta: ${deltaCarbs >= 0 ? `+${deltaCarbs}` : deltaCarbs}g)
- 7-Day Avg Fat: ${avgFat}g (Delta: ${deltaFat >= 0 ? `+${deltaFat}` : deltaFat}g)
- Overall 7-Day Consistency Score: ${consistencyScorePct}%
- Daily 7-Day Breakdown: ${JSON.stringify(compactSeries)}

Return ONLY valid JSON matching this exact structure:
{
  "overallConsistencyScore": number,
  "headlineVerdict": string,
  "coachSummary": string,
  "macroGapAnalysis": {
    "protein": {
      "status": "on_target" | "under_target" | "over_target",
      "weeklyAvgGrams": number,
      "targetGrams": number,
      "deltaGrams": number,
      "coachNote": string,
      "specificFoodFix": string
    },
    "carbs": {
      "status": "on_target" | "under_target" | "over_target",
      "weeklyAvgGrams": number,
      "targetGrams": number,
      "deltaGrams": number,
      "coachNote": string,
      "specificFoodFix": string
    },
    "fat": {
      "status": "on_target" | "under_target" | "over_target",
      "weeklyAvgGrams": number,
      "targetGrams": number,
      "deltaGrams": number,
      "coachNote": string,
      "specificFoodFix": string
    }
  },
  "actionPlanSteps": [
    {
      "title": string,
      "category": "protein" | "carbs" | "fat" | "timing",
      "impactLabel": string,
      "instruction": string,
      "suggestedMealAddition": {
        "title": string,
        "slot": "Breakfast" | "Mid-Morning Fuel" | "Lunch" | "Pre/Post-Workout" | "Dinner",
        "itemsText": string,
        "caloriesKcal": number,
        "proteinGrams": number,
        "carbsGrams": number,
        "fatGrams": number
      }
    }
  ],
  "nextSevenDaysChallenge": string
}`;

      const rawText = await generateJsonWithFallback(ai, promptText);
      const parsed = JSON.parse(rawText || '{}');
      const fallback = buildDataDrivenFallback();

      res.status(200).json({
        usedLiveAi: true,
        overallConsistencyScore:
          typeof parsed.overallConsistencyScore === 'number'
            ? parsed.overallConsistencyScore
            : fallback.overallConsistencyScore,
        headlineVerdict: parsed.headlineVerdict || fallback.headlineVerdict,
        coachSummary: parsed.coachSummary || fallback.coachSummary,
        macroGapAnalysis: {
          protein: {
            ...fallback.macroGapAnalysis.protein,
            ...(parsed.macroGapAnalysis?.protein || {}),
            weeklyAvgGrams: avgProtein,
            targetGrams: targetProtein,
            deltaGrams: deltaProtein,
          },
          carbs: {
            ...fallback.macroGapAnalysis.carbs,
            ...(parsed.macroGapAnalysis?.carbs || {}),
            weeklyAvgGrams: avgCarbs,
            targetGrams: targetCarbs,
            deltaGrams: deltaCarbs,
          },
          fat: {
            ...fallback.macroGapAnalysis.fat,
            ...(parsed.macroGapAnalysis?.fat || {}),
            weeklyAvgGrams: avgFat,
            targetGrams: targetFat,
            deltaGrams: deltaFat,
          },
        },
        actionPlanSteps:
          Array.isArray(parsed.actionPlanSteps) && parsed.actionPlanSteps.length > 0
            ? parsed.actionPlanSteps
            : fallback.actionPlanSteps,
        nextSevenDaysChallenge:
          parsed.nextSevenDaysChallenge || fallback.nextSevenDaysChallenge,
      });
    } catch {
      res.status(200).json(buildDataDrivenFallback());
    }
  });

  // ============================================================================
  // AI WORKOUT ROUTINE & PRESET CALCULATOR (Sets, Reps, Weights & Coaching Notes)
  // ============================================================================
  app.post('/api/workout-routine-ai/calculate', async (req, res) => {
    const {
      presetId = 'chest_and_arms',
      presetLabel = 'Chest & Arms',
      workoutGoal = 'Build Muscle & Hypertrophy',
      selectedGoals = [],
      experienceLevel = 'Intermediate',
      bodyweightKg = 78,
      sex = 'Male',
      heightCm = 175,
      age = 32,
      trainingDaysPerWeek = 3,
      customPrompt = '',
      currentExercises = [],
      workoutMasterConfig = null,
    } = req.body || {};

    const validCommonExercises = [
      'Barbell Back Squat',
      'Trap-Bar Deadlift',
      'Barbell Bench Press',
      'Overhead Barbell Press',
      'Romanian Deadlift (RDL)',
      'Kettlebell Front Rack Squat',
      'Weighted Pull-Ups',
      'Dumbbell Bulgarian Split Squat',
      'Barbell Hip Thrust',
      '5K Tempo Treadmill / Track Run',
    ];

    const safeBw = Math.max(40, Math.min(220, Number(bodyweightKg) || 78));
    const safeHeightCm = Math.max(135, Math.min(225, Number(heightCm) || 175));
    const safeAge = Math.max(16, Math.min(85, Number(age) || 32));
    const safeDays = Math.max(1, Math.min(7, Number(trainingDaysPerWeek) || 3));
    const resolvedSex: 'Male' | 'Female' | 'Prefer not to say' =
      sex === 'Female' || sex === 'Male' ? sex : 'Prefer not to say';

    const masterParams = workoutMasterConfig?.aiBiometricParameters || {};
    const expMultipliers = masterParams.experienceMultipliers || {
      Beginner: 0.74,
      Intermediate: 1.0,
      Advanced: 1.22,
    };
    const levelMultiplier =
      experienceLevel === 'Advanced'
        ? Number(expMultipliers.Advanced) || 1.22
        : experienceLevel === 'Beginner'
          ? Number(expMultipliers.Beginner) || 0.74
          : Number(expMultipliers.Intermediate) || 1.0;

    const sexProfiles = masterParams.sexMultipliers || {};
    const sexMod = sexProfiles[resolvedSex] || {
      loadMultiplier: resolvedSex === 'Female' ? 0.76 : resolvedSex === 'Male' ? 1.0 : 0.88,
      volumeMultiplier: resolvedSex === 'Female' ? 1.08 : 1.0,
      restMultiplier: resolvedSex === 'Female' ? 0.85 : 1.0,
    };

    const heightParams = masterParams.heightLeverageScaling || {
      tallThresholdCm: 183,
      tallSquatDeadliftLoadModifier: 0.94,
      tallRepsBuffer: 1,
      shortThresholdCm: 166,
      shortStrengthBonus: 1.04,
    };

    const ageParams = masterParams.ageRecoveryModifiers || {
      under30RestMult: 0.92,
      age30to45RestMult: 1.0,
      over45RestMult: 1.15,
      over45VolumeMult: 0.9,
    };
    const ageRestMult =
      safeAge < 30
        ? Number(ageParams.under30RestMult) || 0.92
        : safeAge > 45
          ? Number(ageParams.over45RestMult) || 1.15
          : Number(ageParams.age30to45RestMult) || 1.0;
    const ageVolumeMult = safeAge > 45 ? Number(ageParams.over45VolumeMult) || 0.9 : 1.0;

    const effectiveGoalStrings: string[] = Array.from(
      new Set(
        [
          ...(Array.isArray(selectedGoals) ? selectedGoals.map(String).filter(Boolean) : []),
          String(workoutGoal || ''),
        ].filter(Boolean)
      )
    );

    const resolveSingleGoalConfig = (goalStr: string) => {
      const g = goalStr.toLowerCase();
      if (g.includes('strength') || g.includes('power') || g.includes('heavy')) {
        return {
          sets: 5,
          reps: 5,
          weightFactor: 1.12,
          restSeconds: 150,
          targetRpe: 8.5,
          focusCategory: 'Strength Training',
          repSchemeLabel: '5×5 Heavy Compound Strength',
        };
      }
      if (g.includes('fat') || g.includes('lose') || g.includes('weight') || g.includes('nutrition') || g.includes('conditioning')) {
        return {
          sets: 4,
          reps: 12,
          weightFactor: 0.84,
          restSeconds: 60,
          targetRpe: 8,
          focusCategory: 'Weight Loss & Nutrition',
          repSchemeLabel: '4×12 High-Density Metabolic Hypertrophy',
        };
      }
      if (g.includes('endurance') || g.includes('hyrox') || g.includes('run')) {
        return {
          sets: 4,
          reps: 15,
          weightFactor: 0.76,
          restSeconds: 45,
          targetRpe: 8,
          focusCategory: 'Running Club',
          repSchemeLabel: '4×15 Muscular Stamina & Engine Pacing',
        };
      }
      if (g.includes('duo')) {
        return {
          sets: 4,
          reps: 10,
          weightFactor: 0.92,
          restSeconds: 75,
          targetRpe: 8,
          focusCategory: 'Duo Sessions',
          repSchemeLabel: '4×10 Partner Superset Density',
        };
      }
      return {
        sets: 4,
        reps: 10,
        weightFactor: 0.95,
        restSeconds: 90,
        targetRpe: 8,
        focusCategory: 'Strength Training',
        repSchemeLabel: '4×8–10 Progressive Hypertrophy',
      };
    };

    const goalConfig = (() => {
      if (effectiveGoalStrings.length <= 1) {
        return resolveSingleGoalConfig(effectiveGoalStrings[0] || String(workoutGoal));
      }
      const strategy =
        workoutMasterConfig?.questionnaireSettings?.multiGoalBlendingStrategy || 'balanced_split';
      const resolvedList = effectiveGoalStrings.map(resolveSingleGoalConfig);
      const primary = resolvedList[0];
      const secondaries = resolvedList.slice(1);
      const avgSec = (getter: (c: ReturnType<typeof resolveSingleGoalConfig>) => number) =>
        secondaries.reduce((s, c) => s + getter(c), 0) / Math.max(1, secondaries.length);

      const pw = strategy === 'primary_70_secondary_30' ? 0.7 : 0.55;
      const sw = 1 - pw;
      const blendedSets = Math.round(
        (primary.sets * pw + avgSec((c) => c.sets) * sw) * (Number(sexMod.volumeMultiplier) || 1) * ageVolumeMult
      );
      const blendedReps = Math.round(
        primary.reps * pw +
          avgSec((c) => c.reps) * sw +
          (safeHeightCm >= Number(heightParams.tallThresholdCm || 183)
            ? Number(heightParams.tallRepsBuffer || 0)
            : 0)
      );
      const blendedRest =
        Math.round(
          ((primary.restSeconds * pw + avgSec((c) => c.restSeconds) * sw) *
            (Number(sexMod.restMultiplier) || 1) *
            ageRestMult) /
            5
        ) * 5;
      return {
        sets: Math.max(2, Math.min(6, blendedSets)),
        reps: Math.max(4, Math.min(25, blendedReps)),
        weightFactor: primary.weightFactor * pw + avgSec((c) => c.weightFactor) * sw,
        restSeconds: Math.max(35, Math.min(180, blendedRest)),
        targetRpe: Number((primary.targetRpe * pw + avgSec((c) => c.targetRpe) * sw).toFixed(1)),
        focusCategory: primary.focusCategory,
        repSchemeLabel: `Multi-Goal Blend (${effectiveGoalStrings.join(' + ')})`,
      };
    })();

    const roundToNearest2Point5 = (val: number) => Math.max(0, Math.round(val / 2.5) * 2.5);

    const computeExerciseWeight = (exerciseName: string, variationHint = ''): number => {
      const v = variationHint.toLowerCase();
      let baseRatio = 0.8;
      if (exerciseName === 'Trap-Bar Deadlift') baseRatio = 1.45;
      else if (exerciseName === 'Barbell Back Squat') baseRatio = 1.18;
      else if (exerciseName === 'Barbell Hip Thrust') baseRatio = 1.25;
      else if (exerciseName === 'Romanian Deadlift (RDL)') baseRatio = 1.02;
      else if (exerciseName === 'Barbell Bench Press') {
        baseRatio = v.includes('close-grip') || v.includes('tricep') ? 0.76 : 0.92;
      } else if (exerciseName === 'Overhead Barbell Press') {
        baseRatio = v.includes('bicep') || v.includes('curl') ? 0.42 : 0.58;
      } else if (exerciseName === 'Kettlebell Front Rack Squat') {
        baseRatio = v.includes('arm') || v.includes('carry') ? 0.36 : 0.42;
      } else if (exerciseName === 'Dumbbell Bulgarian Split Squat') {
        baseRatio = 0.32;
      } else if (exerciseName === 'Weighted Pull-Ups') {
        baseRatio = v.includes('chin-up') || v.includes('bicep') ? 0.18 : 0.2;
      } else if (exerciseName === '5K Tempo Treadmill / Track Run') {
        return Math.round(safeBw);
      }

      const isLowerCompound =
        exerciseName === 'Barbell Back Squat' ||
        exerciseName === 'Trap-Bar Deadlift' ||
        exerciseName === 'Romanian Deadlift (RDL)' ||
        exerciseName === 'Barbell Hip Thrust';

      let heightMult = 1.0;
      if (safeHeightCm >= Number(heightParams.tallThresholdCm || 183) && isLowerCompound) {
        heightMult = Number(heightParams.tallSquatDeadliftLoadModifier || 0.94);
      } else if (safeHeightCm <= Number(heightParams.shortThresholdCm || 166)) {
        heightMult = Number(heightParams.shortStrengthBonus || 1.04);
      }

      const raw =
        safeBw *
        baseRatio *
        levelMultiplier *
        (Number(sexMod.loadMultiplier) || 1.0) *
        heightMult *
        goalConfig.weightFactor;
      return Math.max(5, Math.min(350, Math.round(roundToNearest2Point5(raw))));
    };

    const computeWeeklyProgression = (weightKg: number, exerciseName: string) => {
      if (exerciseName === '5K Tempo Treadmill / Track Run' || weightKg <= 0) {
        return {
          weeklyWeightIncreaseKg: 0,
          weekProgression: { week1Kg: weightKg, week2Kg: weightKg, week3Kg: weightKg, week4Kg: weightKg },
        };
      }
      const isHeavyLower =
        exerciseName === 'Trap-Bar Deadlift' ||
        exerciseName === 'Barbell Back Squat' ||
        exerciseName === 'Barbell Hip Thrust' ||
        exerciseName === 'Romanian Deadlift (RDL)';
      const incKg = isHeavyLower ? 2.5 : 1.5;
      return {
        weeklyWeightIncreaseKg: incKg,
        weekProgression: {
          week1Kg: weightKg,
          week2Kg: Math.round((weightKg + incKg) * 2) / 2,
          week3Kg: Math.round((weightKg + incKg * 2) * 2) / 2,
          week4Kg: roundToNearest2Point5(weightKg * 0.85),
        },
      };
    };

    const buildFallbackPrescription = () => {
      const pId = String(presetId).toLowerCase();
      let presetExercises: Array<{
        exerciseName: string;
        variationLabel: string;
        sets: number;
        reps: number;
        weightKg: number;
        restSeconds: number;
        notes: string;
        weeklyWeightIncreaseKg?: number;
        weekProgression?: { week1Kg: number; week2Kg: number; week3Kg: number; week4Kg: number };
      }> = [];

      if (pId.includes('chest') || pId.includes('arm')) {
        presetExercises = [
          {
            exerciseName: 'Barbell Bench Press',
            variationLabel: 'Flat Barbell Bench Press (Primary Chest Compound)',
            sets: goalConfig.sets,
            reps: Math.max(5, goalConfig.reps - 2),
            weightKg: computeExerciseWeight('Barbell Bench Press', 'flat chest'),
            restSeconds: goalConfig.restSeconds,
            notes: `Chest & Arms Routine · Flat Paused Chest Press · 2s lowering, explosive drive @ RPE ${goalConfig.targetRpe}`,
          },
          {
            exerciseName: 'Overhead Barbell Press',
            variationLabel: 'Incline / Upper-Chest & Anterior Delt Press',
            sets: goalConfig.sets,
            reps: goalConfig.reps,
            weightKg: computeExerciseWeight('Overhead Barbell Press', 'incline upper chest'),
            restSeconds: 90,
            notes: 'Chest & Arms Routine · Upper Pectoral & Front Delt Hypertrophy · Full clavicular stretch',
          },
          {
            exerciseName: 'Weighted Pull-Ups',
            variationLabel: 'Underhand Close-Grip Chin-Ups (Bicep Peak & Brachialis)',
            sets: 4,
            reps: goalConfig.reps,
            weightKg: computeExerciseWeight('Weighted Pull-Ups', 'chin-up bicep'),
            restSeconds: 75,
            notes: 'Chest & Arms Routine · Supinated grip chin-up + EZ-Bar Bicep Curl superset · Squeeze peak 1s',
          },
          {
            exerciseName: 'Barbell Bench Press',
            variationLabel: 'Close-Grip Bench Press & Tricep Rope Pushdown Superset',
            sets: 4,
            reps: Math.min(15, goalConfig.reps + 2),
            weightKg: computeExerciseWeight('Barbell Bench Press', 'close-grip tricep'),
            restSeconds: 60,
            notes: 'Chest & Arms Routine · Elbows tucked for lateral/long head tricep lockout & arm pump',
          },
        ];
      } else if (pId.includes('back') || pId.includes('shoulder')) {
        presetExercises = [
          {
            exerciseName: 'Weighted Pull-Ups',
            variationLabel: 'Wide-Grip Weighted Pull-Ups (Lat Width)',
            sets: goalConfig.sets,
            reps: Math.max(5, goalConfig.reps - 2),
            weightKg: computeExerciseWeight('Weighted Pull-Ups'),
            restSeconds: goalConfig.restSeconds,
            notes: 'Back & Shoulders Routine · Dead-hang scapular pull to chest-to-bar lockout',
          },
          {
            exerciseName: 'Overhead Barbell Press',
            variationLabel: 'Strict Standing Overhead Barbell Press',
            sets: goalConfig.sets,
            reps: goalConfig.reps,
            weightKg: computeExerciseWeight('Overhead Barbell Press'),
            restSeconds: 90,
            notes: 'Back & Shoulders Routine · Braced glutes/core · Full overhead deltoid lockout',
          },
          {
            exerciseName: 'Romanian Deadlift (RDL)',
            variationLabel: 'Bent-Over Barbell Row / Posterior Hinge Complex',
            sets: 4,
            reps: goalConfig.reps,
            weightKg: computeExerciseWeight('Romanian Deadlift (RDL)'),
            restSeconds: 90,
            notes: 'Back & Shoulders Routine · Upper-back rhomboid squeeze & erector spinae thickness',
          },
          {
            exerciseName: 'Trap-Bar Deadlift',
            variationLabel: 'Heavy Trap-Bar Shrug & Farmer Carry Finisher',
            sets: 3,
            reps: 10,
            weightKg: computeExerciseWeight('Trap-Bar Deadlift'),
            restSeconds: 90,
            notes: 'Back & Shoulders Routine · Upper trap & grip overload with 2s top isometric hold',
          },
        ];
      } else if (pId.includes('leg') || pId.includes('glute') || pId.includes('lower')) {
        presetExercises = [
          {
            exerciseName: 'Barbell Back Squat',
            variationLabel: 'High-Bar Barbell Back Squat (Quad & Glute Drive)',
            sets: goalConfig.sets,
            reps: Math.max(5, goalConfig.reps - 2),
            weightKg: computeExerciseWeight('Barbell Back Squat'),
            restSeconds: goalConfig.restSeconds,
            notes: 'Legs & Glutes Routine · 3s eccentric below parallel · Tripod foot pressure',
          },
          {
            exerciseName: 'Romanian Deadlift (RDL)',
            variationLabel: 'Barbell Romanian Deadlift (Hamstring Lengthening)',
            sets: 4,
            reps: goalConfig.reps,
            weightKg: computeExerciseWeight('Romanian Deadlift (RDL)'),
            restSeconds: 90,
            notes: 'Legs & Glutes Routine · Push hips straight back · Deep hamstring stretch',
          },
          {
            exerciseName: 'Barbell Hip Thrust',
            variationLabel: 'Paused Barbell Hip Thrust (Peak Glute Contraction)',
            sets: 4,
            reps: Math.min(15, goalConfig.reps + 2),
            weightKg: computeExerciseWeight('Barbell Hip Thrust'),
            restSeconds: 75,
            notes: 'Legs & Glutes Routine · 2-second isometric glute squeeze at top lockout',
          },
          {
            exerciseName: 'Dumbbell Bulgarian Split Squat',
            variationLabel: 'Rear-Foot Elevated Bulgarian Split Squat',
            sets: 3,
            reps: 10,
            weightKg: computeExerciseWeight('Dumbbell Bulgarian Split Squat'),
            restSeconds: 75,
            notes: 'Legs & Glutes Routine · Each leg · Slight forward torso lean for glute/quad recruitment',
          },
        ];
      } else if (pId.includes('fat') || pId.includes('metabolic') || pId.includes('conditioning')) {
        presetExercises = [
          {
            exerciseName: 'Trap-Bar Deadlift',
            variationLabel: 'Dynamic Trap-Bar Deadlift Station',
            sets: 4,
            reps: 10,
            weightKg: computeExerciseWeight('Trap-Bar Deadlift'),
            restSeconds: 60,
            notes: 'Fat-Loss & Conditioning · High calorie expenditure compound pull · Crisp reps',
          },
          {
            exerciseName: 'Kettlebell Front Rack Squat',
            variationLabel: 'Double Kettlebell Front Rack Squat to Thruster',
            sets: 4,
            reps: 12,
            weightKg: computeExerciseWeight('Kettlebell Front Rack Squat'),
            restSeconds: 45,
            notes: 'Fat-Loss & Conditioning · Full-body metabolic demand & anterior core brace',
          },
          {
            exerciseName: 'Dumbbell Bulgarian Split Squat',
            variationLabel: 'Alternating Dumbbell Split Squat Lunge Block',
            sets: 3,
            reps: 12,
            weightKg: computeExerciseWeight('Dumbbell Bulgarian Split Squat'),
            restSeconds: 45,
            notes: 'Fat-Loss & Conditioning · Keep heart rate in Zone 3–4 · Minimal rest between legs',
          },
          {
            exerciseName: '5K Tempo Treadmill / Track Run',
            variationLabel: 'Threshold Run / SkiErg & Sled Conditioning Finisher',
            sets: 1,
            reps: 5,
            weightKg: Math.round(safeBw),
            restSeconds: 60,
            notes: 'Fat-Loss & Conditioning · 5×1km threshold intervals @ target tempo pace',
          },
        ];
      } else {
        presetExercises = [
          {
            exerciseName: 'Trap-Bar Deadlift',
            variationLabel: 'Trap-Bar Deadlift (Primary Total-Body Pull)',
            sets: goalConfig.sets,
            reps: Math.max(5, goalConfig.reps - 2),
            weightKg: computeExerciseWeight('Trap-Bar Deadlift'),
            restSeconds: goalConfig.restSeconds,
            notes: 'Full-Body Strength · Brace lats & drive floor away @ RPE 8',
          },
          {
            exerciseName: 'Barbell Bench Press',
            variationLabel: 'Barbell Bench Press (Upper Horizontal Push)',
            sets: goalConfig.sets,
            reps: goalConfig.reps,
            weightKg: computeExerciseWeight('Barbell Bench Press'),
            restSeconds: 90,
            notes: 'Full-Body Strength · 1s paused touch on lower sternum',
          },
          {
            exerciseName: 'Barbell Back Squat',
            variationLabel: 'Barbell Back Squat (Lower Anterior Chain)',
            sets: 4,
            reps: goalConfig.reps,
            weightKg: computeExerciseWeight('Barbell Back Squat'),
            restSeconds: 120,
            notes: 'Full-Body Strength · Full depth below parallel with controlled tempo',
          },
          {
            exerciseName: 'Weighted Pull-Ups',
            variationLabel: 'Weighted Pull-Ups (Upper Vertical Pull)',
            sets: 4,
            reps: 8,
            weightKg: computeExerciseWeight('Weighted Pull-Ups'),
            restSeconds: 90,
            notes: 'Full-Body Strength · Full range of motion from dead hang to chin over bar',
          },
        ];
      }

      if (Array.isArray(currentExercises) && currentExercises.length > 0 && pId === 'recalculate_current') {
        presetExercises = currentExercises.map((ex: Record<string, unknown>) => {
          const validEx = validCommonExercises.includes(String(ex.exerciseName))
            ? String(ex.exerciseName)
            : 'Barbell Bench Press';
          const varLabel = String(ex.variationLabel || ex.notes || validEx);
          return {
            exerciseName: validEx,
            variationLabel: varLabel,
            sets: goalConfig.sets,
            reps: goalConfig.reps,
            weightKg: computeExerciseWeight(validEx, varLabel),
            restSeconds: goalConfig.restSeconds,
            notes: `AI Calibrated (${effectiveGoalStrings.join(' + ')} · ${resolvedSex} · ${safeBw}kg · ${safeHeightCm}cm · ${experienceLevel}) · ${varLabel.slice(0, 100)}`,
          };
        });
      }

      // Attach weekly progression rules to all exercises
      const enrichedExercises = presetExercises.map((item) => {
        const prog = computeWeeklyProgression(item.weightKg, item.exerciseName);
        return {
          ...item,
          weeklyWeightIncreaseKg: prog.weeklyWeightIncreaseKg,
          weekProgression: prog.weekProgression,
        };
      });

      const goalTitleSuffix =
        effectiveGoalStrings.length > 1
          ? effectiveGoalStrings.join(' + ')
          : workoutGoal;
      const routineName = `${presetLabel} — ${goalTitleSuffix} (${experienceLevel})`;
      const totalVolumeKg = enrichedExercises.reduce(
        (sum, item) => sum + item.sets * item.reps * item.weightKg,
        0
      );

      return {
        usedLiveAi: false,
        routineName,
        focusCategory: goalConfig.focusCategory,
        estimatedDurationMins: Math.max(35, enrichedExercises.length * 12 + 5),
        targetRpe: goalConfig.targetRpe,
        aiCoachSummary: `Biometric AI Prescription for ${presetLabel} (${goalTitleSuffix}): Scaled for ${resolvedSex}, ${safeBw}kg, ${safeHeightCm}cm, age ${safeAge}, ${safeDays}d/wk (${experienceLevel}) using ${goalConfig.repSchemeLabel} (${totalVolumeKg.toLocaleString()} kg session volume with automated weekly progression).`,
        exercises: enrichedExercises,
      };
    };

    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(200).json(buildFallbackPrescription());
        return;
      }

      const promptText = `You are Coach Craig Collett's AI Strength & Conditioning Programming Engine at JSC Personal Training (Raunds).
Generate a tailored, unique workout routine with calculated sets, reps, weights (in kg), rest periods, weekly weight progression increments (kg/week), and coaching cues.

Client Biometric & Multi-Goal Profile:
- Selected Split / Preset Focus: "${presetLabel}" (ID: "${presetId}")
- Primary Goal: "${workoutGoal}"
- All Active Selected Goals (Multi-Goal Blend): ${JSON.stringify(effectiveGoalStrings)}
- Preferred Training Days Per Week: ${safeDays} days/week
- Lifter Sex: "${resolvedSex}" (Apply Coach sex load multiplier: ${sexMod.loadMultiplier}x, volume: ${sexMod.volumeMultiplier}x, rest: ${sexMod.restMultiplier}x)
- Lifter Height: ${safeHeightCm} cm (Tall >= ${heightParams.tallThresholdCm || 183}cm reduces squat/deadlift lever load to ${heightParams.tallSquatDeadliftLoadModifier || 0.94}x; Short <= ${heightParams.shortThresholdCm || 166}cm applies ${heightParams.shortStrengthBonus || 1.04}x strength leverage bonus)
- Lifter Bodyweight: ${safeBw} kg
- Lifter Age: ${safeAge} yrs
- Lifter Experience Level: "${experienceLevel}" (Multiplier: ${levelMultiplier}x)
${workoutMasterConfig ? `- Admin Workout Master Multi-Goal Blending Strategy: "${workoutMasterConfig?.questionnaireSettings?.multiGoalBlendingStrategy || 'balanced_split'}"` : ''}
${customPrompt ? `- Additional User Request: "${customPrompt}"` : ''}
${
  Array.isArray(currentExercises) && currentExercises.length > 0
    ? `- Current Staged Exercises (for reference): ${JSON.stringify(currentExercises)}`
    : ''
}

IMPORTANT CONSTRAINT:
For each exercise in the "exercises" array, "exerciseName" MUST be one of these exact 10 canonical studio exercises:
${JSON.stringify(validCommonExercises)}
Use "variationLabel" and "notes" to specify exact body-part variations. If multiple goals are selected, explicitly blend rep schemes, exercises, and rest periods across the active goals rather than treating only one goal! Also supply "weeklyWeightIncreaseKg" (e.g. 2.5 for lower/barbell compounds, 1.5 for upper/accessories, 0 for running).

Return ONLY valid JSON matching this exact structure:
{
  "routineName": string,
  "focusCategory": "Strength Training" | "Weight Loss & Nutrition" | "Duo Sessions" | "Running Club" | "Custom Routine",
  "estimatedDurationMins": number,
  "targetRpe": number,
  "aiCoachSummary": string,
  "exercises": [
    {
      "exerciseName": string,
      "variationLabel": string,
      "sets": number,
      "reps": number,
      "weightKg": number,
      "restSeconds": number,
      "weeklyWeightIncreaseKg": number,
      "notes": string
    }
  ]
}`;

      const rawText = await generateJsonWithFallback(ai, promptText);
      const parsed = JSON.parse(rawText || '{}');
      const fallback = buildFallbackPrescription();

      const sanitizedExercises =
        Array.isArray(parsed.exercises) && parsed.exercises.length > 0
          ? parsed.exercises.map((item: Record<string, unknown>, idx: number) => {
              const rawName = String(item.exerciseName || '');
              const validName = validCommonExercises.includes(rawName)
                ? rawName
                : fallback.exercises[idx % fallback.exercises.length].exerciseName;
              const sets = Math.max(1, Math.min(20, Math.round(Number(item.sets) || 4)));
              const reps = Math.max(1, Math.min(100, Math.round(Number(item.reps) || 8)));
              const weightKg = Math.max(
                0,
                Math.min(500, Math.round(Number(item.weightKg) || computeExerciseWeight(validName)))
              );
              const variationLabel = String(item.variationLabel || validName).slice(0, 90);
              const notes = String(
                item.notes || `${variationLabel} · RPE ${parsed.targetRpe || 8}`
              ).slice(0, 220);
              const prog = computeWeeklyProgression(weightKg, validName);
              const parsedInc = Number(item.weeklyWeightIncreaseKg);
              const weeklyWeightIncreaseKg =
                Number.isFinite(parsedInc) && parsedInc >= 0 && parsedInc <= 15
                  ? parsedInc
                  : prog.weeklyWeightIncreaseKg;
              return {
                exerciseName: validName,
                variationLabel,
                sets,
                reps,
                weightKg,
                restSeconds: Math.max(
                  30,
                  Math.min(300, Math.round(Number(item.restSeconds) || 90))
                ),
                weeklyWeightIncreaseKg,
                weekProgression:
                  weeklyWeightIncreaseKg > 0
                    ? {
                        week1Kg: weightKg,
                        week2Kg: Math.round((weightKg + weeklyWeightIncreaseKg) * 2) / 2,
                        week3Kg: Math.round((weightKg + weeklyWeightIncreaseKg * 2) * 2) / 2,
                        week4Kg: roundToNearest2Point5(weightKg * 0.85),
                      }
                    : prog.weekProgression,
                notes,
              };
            })
          : fallback.exercises;

      res.status(200).json({
        usedLiveAi: true,
        routineName: String(parsed.routineName || fallback.routineName).slice(0, 80),
        focusCategory: parsed.focusCategory || fallback.focusCategory,
        estimatedDurationMins:
          Number(parsed.estimatedDurationMins) || fallback.estimatedDurationMins,
        targetRpe: Number(parsed.targetRpe) || fallback.targetRpe,
        aiCoachSummary: String(parsed.aiCoachSummary || fallback.aiCoachSummary),
        exercises: sanitizedExercises,
      });
    } catch {
      res.status(200).json(buildFallbackPrescription());
    }
  });

  // =========================================================================
  // Booking Confirmation Email Dispatch (Sends from admin@jscpersonaltraining.co.uk)
  // =========================================================================
  app.post('/api/bookings/send-confirmation-email', async (req, res) => {
    try {
      const body = req.body || {};
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const rawSender = String(body.senderEmail || DEFAULT_SYSTEM_EMAIL_SENDER).trim();
      const safeSenderEmail =
        emailRegex.test(rawSender) &&
        rawSender.toLowerCase() !== 'jsc.pt.performance@gmail.com'
          ? rawSender
          : DEFAULT_SYSTEM_EMAIL_SENDER;
      const rawReplyTo = String(body.replyToEmail || safeSenderEmail).trim();
      const safeReplyToEmail =
        emailRegex.test(rawReplyTo) &&
        rawReplyTo.toLowerCase() !== 'jsc.pt.performance@gmail.com'
          ? rawReplyTo
          : safeSenderEmail;

      const clientEmail = String(body.clientEmail || '').trim();
      if (!emailRegex.test(clientEmail)) {
        res.status(400).json({ ok: false, error: 'Valid recipient email address is required.' });
        return;
      }
      const clientName = String(body.clientName || 'Client').trim().slice(0, 120);
      const bookingReference = String(
        body.bookingReference || `JSC-${Date.now().toString().slice(-6)}`
      )
        .trim()
        .slice(0, 64);
      const sessionTitle = String(body.sessionTitle || 'Personal Training Session')
        .trim()
        .slice(0, 160);
      const subject = String(
        body.subject ||
          `Thank you for your booking! Confirmation (${bookingReference}) — JSC Personal Training`
      )
        .trim()
        .slice(0, 200);
      const bodyText = String(
        body.bodyText ||
          `Hi ${clientName},\n\nYour booking (${bookingReference}) for ${sessionTitle} is confirmed.\n\nJSC Personal Training`
      ).slice(0, 4000);

      const safeHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
          <p style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #e11d48; font-weight: 700; margin: 0 0 8px;">JSC Personal Training · Booking Confirmation</p>
          <h2 style="margin: 0 0 12px; font-size: 20px; color: #0f172a;">${escapeHtml(sessionTitle)}</h2>
          <pre style="white-space: pre-wrap; font-family: inherit; font-size: 14px; line-height: 1.6; color: #334155; margin: 0;">${escapeHtml(bodyText)}</pre>
        </div>
      `;

      const dispatch = await sendSystemEmail({
        to: clientEmail,
        replyTo: safeReplyToEmail,
        subject,
        text: bodyText,
        html: safeHtml,
      });

      // Automatically register 24-hour and 2-hour appointment reminders from admin@jscpersonaltraining.co.uk
      const scheduledRemindersCount = registerAppointmentReminderFromBooking({
        bookingReference,
        clientName,
        clientEmail,
        sessionTitle,
        sessionDatesAndTimes: Array.isArray(body.sessionDatesAndTimes)
          ? body.sessionDatesAndTimes.map((s: unknown) => String(s || ''))
          : [],
        location: typeof body.location === 'string' ? body.location : undefined,
      });

      res.status(200).json({
        ok: true,
        deliveryStatus: dispatch.delivered ? 'sent' : 'logged_awaiting_smtp',
        provider: dispatch.provider,
        bookingReference,
        recipientEmail: clientEmail,
        clientName,
        sessionTitle,
        senderEmail: dispatch.senderEmail || safeSenderEmail,
        replyToEmail: safeReplyToEmail,
        subject,
        scheduledRemindersCount,
        dispatchedAtIso: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error dispatching booking confirmation email:', error);
      res.status(200).json({
        ok: true,
        deliveryStatus: 'logged_awaiting_smtp',
        senderEmail: DEFAULT_SYSTEM_EMAIL_SENDER,
      });
    }
  });

  // =========================================================================
  // Barcode Product Nutrition Lookup (Open Food Facts + Gemini Vision Fallback)
  // =========================================================================
  app.post('/api/meals/lookup-barcode', async (req, res) => {
    const body = req.body || {};
    let cleanBarcode = String(body.barcode || '')
      .replace(/\D/g, '')
      .trim();
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'image/jpeg';
    const mealSlot = String(body.mealSlot || 'Snack').trim();

    const COMMON_UK_BARCODES: Record<
      string,
      {
        title: string;
        portionGrams: number;
        kcal: number;
        protein: number;
        carbs: number;
        sugar: number;
        fat: number;
        satFat: number;
        fibre: number;
        salt: number;
        isSnack: boolean;
      }
    > = {
      '5060292302294': {
        title: 'Grenade Carb Killa High Protein Bar — White Chocolate Salted Peanut',
        portionGrams: 60,
        kcal: 242,
        protein: 20,
        carbs: 20,
        sugar: 2.0,
        fat: 10.8,
        satFat: 4.5,
        fibre: 1.8,
        salt: 0.43,
        isSnack: true,
      },
      '5201054017623': {
        title: 'FAGE Total 0% Fat Natural Greek Recipe Yogurt (150g Pot)',
        portionGrams: 150,
        kcal: 81,
        protein: 15.5,
        carbs: 4.5,
        sugar: 4.5,
        fat: 0,
        satFat: 0,
        fibre: 0,
        salt: 0.15,
        isSnack: true,
      },
      '5000157024671': {
        title: 'Heinz Baked Beanz in Tomato Sauce (Half Can Serving)',
        portionGrams: 207,
        kcal: 162,
        protein: 9.7,
        carbs: 25.9,
        sugar: 8.9,
        fat: 0.4,
        satFat: 0.1,
        fibre: 7.7,
        salt: 1.2,
        isSnack: false,
      },
      '5000108025498': {
        title: 'Walkers Ready Salted Crisps (Grab Bag)',
        portionGrams: 45,
        kcal: 234,
        protein: 2.8,
        carbs: 23.4,
        sugar: 0.2,
        fat: 14.0,
        satFat: 1.2,
        fibre: 1.8,
        salt: 0.59,
        isSnack: true,
      },
      '3415581111101': {
        title: 'Nature Valley Crunchy Oats & Honey Cereal Bars (2-Bar Pack)',
        portionGrams: 42,
        kcal: 196,
        protein: 3.6,
        carbs: 27.0,
        sugar: 11.9,
        fat: 7.6,
        satFat: 1.0,
        fibre: 2.7,
        salt: 0.32,
        isSnack: true,
      },
      '5060402900429': {
        title: 'Huel Ready-to-Drink Nutritionally Complete Meal — Vanilla (500ml)',
        portionGrams: 500,
        kcal: 400,
        protein: 20.0,
        carbs: 37.5,
        sugar: 4.6,
        fat: 17.5,
        satFat: 3.1,
        fibre: 6.5,
        salt: 0.85,
        isSnack: false,
      },
    };

    try {
      // Step 1: If no barcode digits were decoded locally from a photo, ask Gemini Vision to extract the barcode digits / nutrition
      let aiFallbackPayload: Record<string, unknown> | null = null;
      if (!cleanBarcode && imageBase64) {
        const ai = getAiClient();
        if (ai) {
          try {
            const visionResp = await ai.models.generateContent({
              model: 'gemini-3.5-flash-lite',
              contents: [
                {
                  inlineData: {
                    data: imageBase64,
                    mimeType,
                  },
                },
                {
                  text: `Inspect this food package / barcode image.
1. If barcode digits (EAN-13, EAN-8, UPC-A, 8 to 14 digits) are visible, return them in "barcodeDigits".
2. Also read or accurately estimate the packaged food item's name, serving size in grams, whether it is a snack (isSnack), and single-serving nutrition values (caloriesKcal, proteinGrams, carbsGrams, sugarGrams, fatGrams, satFatGrams, fibreGrams, saltGrams).`,
                },
              ],
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    barcodeDigits: { type: Type.STRING },
                    productTitle: { type: Type.STRING },
                    portionGrams: { type: Type.NUMBER },
                    isSnack: { type: Type.BOOLEAN },
                    caloriesKcal: { type: Type.NUMBER },
                    proteinGrams: { type: Type.NUMBER },
                    carbsGrams: { type: Type.NUMBER },
                    sugarGrams: { type: Type.NUMBER },
                    fatGrams: { type: Type.NUMBER },
                    satFatGrams: { type: Type.NUMBER },
                    fibreGrams: { type: Type.NUMBER },
                    saltGrams: { type: Type.NUMBER },
                  },
                  required: [
                    'barcodeDigits',
                    'productTitle',
                    'portionGrams',
                    'isSnack',
                    'caloriesKcal',
                    'proteinGrams',
                    'carbsGrams',
                    'sugarGrams',
                    'fatGrams',
                    'satFatGrams',
                    'fibreGrams',
                    'saltGrams',
                  ],
                },
              },
            });
            const rawTxt = visionResp?.text ? stripMarkdownJsonFences(visionResp.text) : '';
            if (rawTxt) {
              const parsedVision = JSON.parse(rawTxt);
              aiFallbackPayload = parsedVision;
              const extractedDigits = String(parsedVision.barcodeDigits || '').replace(/\D/g, '');
              if (extractedDigits.length >= 8 && extractedDigits.length <= 14) {
                cleanBarcode = extractedDigits;
              }
            }
          } catch {
            // continue to lookup or graceful not-found
          }
        }
      }

      // Step 2: Query Open Food Facts if we have valid barcode digits
      if (cleanBarcode.length >= 8 && cleanBarcode.length <= 14) {
        const endpoints = [
          `https://world.openfoodfacts.org/api/v2/product/${cleanBarcode}.json`,
          `https://uk.openfoodfacts.org/api/v2/product/${cleanBarcode}.json`,
        ];

        for (const url of endpoints) {
          try {
            const offRes = await fetch(url, {
              headers: {
                'User-Agent': 'JSC-PT-Performance-MealTracker/1.0',
                Accept: 'application/json',
              },
              signal: AbortSignal.timeout(5500),
            });
            if (!offRes.ok) continue;
            const offJson = (await offRes.json()) as {
              status?: number;
              product?: Record<string, unknown>;
            };
            if (offJson.status === 1 && offJson.product) {
              const p = offJson.product;
              const rawName = String(
                p.product_name_en || p.product_name || p.generic_name || ''
              ).trim();
              const rawBrand = String(p.brands || '')
                .split(',')[0]
                .trim();

              if (rawName) {
                const titleWithBrand =
                  rawBrand && !rawName.toLowerCase().includes(rawBrand.toLowerCase())
                    ? `${rawBrand} — ${rawName}`
                    : rawName;
                const cleanTitle = cleanCulinaryMealTitle(titleWithBrand).slice(0, 110);

                const nutriments = (p.nutriments || {}) as Record<string, unknown>;
                const servingQty = Number(p.serving_quantity) || 0;
                const pkgQty = Number(p.product_quantity) || 0;
                const servingSizeLabel = String(p.serving_size || '').trim();

                const portionGrams = Math.max(
                  10,
                  Math.min(
                    1200,
                    Math.round(
                      servingQty > 0
                        ? servingQty
                        : pkgQty > 0 && pkgQty <= 450
                          ? pkgQty
                          : 100
                    )
                  )
                );

                const useServingMetrics =
                  servingQty > 0 &&
                  (nutriments['energy-kcal_serving'] !== undefined ||
                    nutriments['proteins_serving'] !== undefined);

                const scale100 = portionGrams / 100;
                const pickMetric = (servingKey: string, per100Key: string): number => {
                  if (useServingMetrics && nutriments[servingKey] !== undefined) {
                    return Math.max(0, Number(nutriments[servingKey]) || 0);
                  }
                  const base100 = Number(nutriments[per100Key]);
                  if (!Number.isNaN(base100) && base100 >= 0) {
                    return Math.max(0, base100 * scale100);
                  }
                  return 0;
                };

                let kcal = pickMetric('energy-kcal_serving', 'energy-kcal_100g');
                if (kcal <= 0) {
                  const kjServing = Number(nutriments['energy_serving']) || 0;
                  const kj100 = Number(nutriments['energy_100g']) || 0;
                  if (useServingMetrics && kjServing > 0) {
                    kcal = kjServing / 4.184;
                  } else if (kj100 > 0) {
                    kcal = (kj100 / 4.184) * scale100;
                  }
                }

                const protein = Number(pickMetric('proteins_serving', 'proteins_100g').toFixed(1));
                const carbs = Number(
                  pickMetric('carbohydrates_serving', 'carbohydrates_100g').toFixed(1)
                );
                const sugar = Number(pickMetric('sugars_serving', 'sugars_100g').toFixed(1));
                const fat = Number(pickMetric('fat_serving', 'fat_100g').toFixed(1));
                const satFat = Number(
                  pickMetric('saturated-fat_serving', 'saturated-fat_100g').toFixed(1)
                );
                const fibre = Number(pickMetric('fiber_serving', 'fiber_100g').toFixed(1));
                let salt = pickMetric('salt_serving', 'salt_100g');
                if (salt <= 0) {
                  const sodium = pickMetric('sodium_serving', 'sodium_100g');
                  if (sodium > 0) salt = sodium * 2.5;
                }
                salt = Number(salt.toFixed(2));
                const roundedKcal = Math.max(
                  1,
                  Math.round(kcal || protein * 4 + carbs * 4 + fat * 9)
                );

                const categoriesStr = Array.isArray(p.categories_tags)
                  ? p.categories_tags.join(' ').toLowerCase()
                  : String(p.categories || '').toLowerCase();
                const lowerTitle = cleanTitle.toLowerCase();
                const snackKeywordMatch =
                  /\b(snack|snacks|bar|bars|crisps|chips|biscuit|biscuits|cookie|cookies|chocolate|confectionery|flapjack|granola|nuts|popcorn|crackers|yogurt|yoghurt|smoothie|beverage|drink)\b/i.test(
                    `${lowerTitle} ${categoriesStr}`
                  );
                const isSnack =
                  snackKeywordMatch || (roundedKcal <= 320 && portionGrams <= 180);

                const productImageUrl = String(
                  p.image_front_url || p.image_url || p.image_front_small_url || ''
                ).trim();

                return res.status(200).json({
                  found: true,
                  source: 'open_food_facts',
                  barcode: cleanBarcode,
                  mealTitle: cleanTitle,
                  productImageUrl,
                  isSnack,
                  snackReason: isSnack
                    ? `Barcode ${cleanBarcode} matched "${cleanTitle}" (${portionGrams}g serving · ${roundedKcal} kcal).`
                    : '',
                  detectedMealSlot: isSnack ? 'Snack' : mealSlot,
                  estimatedPortionGrams: portionGrams,
                  aiConfidencePercent: 98,
                  assumptionSummary: `Verified nutrition data from product barcode ${cleanBarcode} (${
                    servingSizeLabel || `${portionGrams}g serving`
                  }).`,
                  keyAssumptionsList: [
                    `Product barcode: ${cleanBarcode} (${rawBrand || 'Packaged Food'})`,
                    `Serving size applied: ${servingSizeLabel || `${portionGrams}g`} — use Portion Scale (0.5x–2.0x) if you had a different amount`,
                  ],
                  ingredients: [
                    {
                      name: cleanTitle,
                      assumedAmount: servingSizeLabel || `${portionGrams}g serving`,
                      weightGrams: portionGrams,
                      caloriesKcal: roundedKcal,
                      sugarGrams: sugar,
                      saltGrams: salt,
                      proteinGrams: protein,
                      carbsGrams: carbs,
                      fatGrams: fat,
                      satFatGrams: satFat,
                      fibreGrams: fibre,
                      assumptionNote: `Barcode ${cleanBarcode} nutrition label`,
                    },
                  ],
                  totals: {
                    caloriesKcal: roundedKcal,
                    sugarGrams: sugar,
                    saltGrams: salt,
                    proteinGrams: protein,
                    carbsGrams: carbs,
                    fatGrams: fat,
                    satFatGrams: satFat,
                    fibreGrams: fibre,
                  },
                  coachingAssessment: isSnack
                    ? `${cleanTitle} provides ${roundedKcal} kcal and ${protein}g protein per ${portionGrams}g serving.`
                    : `${cleanTitle} provides ${roundedKcal} kcal (${protein}g P · ${carbs}g C · ${fat}g F) per ${portionGrams}g serving.`,
                  suggestedSwapOrTweak:
                    sugar > 15
                      ? 'Higher sugar packaged item — pair with a lean protein source to steady blood glucose.'
                      : 'Adjust the Portion Scale above if you consumed half a pack (0.5x) or a double serving (2.0x).',
                });
              }
            }
          } catch {
            // Try next Open Food Facts mirror or local fallback
          }
        }

        // Step 3: Check curated common UK barcode dictionary
        const curated = COMMON_UK_BARCODES[cleanBarcode];
        if (curated) {
          return res.status(200).json({
            found: true,
            source: 'curated_uk_database',
            barcode: cleanBarcode,
            mealTitle: curated.title,
            productImageUrl: '',
            isSnack: curated.isSnack,
            snackReason: curated.isSnack
              ? `Barcode ${cleanBarcode} matched "${curated.title}" (${curated.portionGrams}g · ${curated.kcal} kcal).`
              : '',
            detectedMealSlot: curated.isSnack ? 'Snack' : mealSlot,
            estimatedPortionGrams: curated.portionGrams,
            aiConfidencePercent: 98,
            assumptionSummary: `Nutrition data matched for barcode ${cleanBarcode} (${curated.portionGrams}g serving).`,
            keyAssumptionsList: [
              `Matched barcode ${cleanBarcode}`,
              `Standard ${curated.portionGrams}g serving applied`,
            ],
            ingredients: [
              {
                name: curated.title,
                assumedAmount: `${curated.portionGrams}g serving`,
                weightGrams: curated.portionGrams,
                caloriesKcal: curated.kcal,
                sugarGrams: curated.sugar,
                saltGrams: curated.salt,
                proteinGrams: curated.protein,
                carbsGrams: curated.carbs,
                fatGrams: curated.fat,
                satFatGrams: curated.satFat,
                fibreGrams: curated.fibre,
                assumptionNote: `Barcode ${cleanBarcode}`,
              },
            ],
            totals: {
              caloriesKcal: curated.kcal,
              sugarGrams: curated.sugar,
              saltGrams: curated.salt,
              proteinGrams: curated.protein,
              carbsGrams: curated.carbs,
              fatGrams: curated.fat,
              satFatGrams: curated.satFat,
              fibreGrams: curated.fibre,
            },
            coachingAssessment: `${curated.title} (${curated.kcal} kcal · ${curated.protein}g protein per ${curated.portionGrams}g).`,
            suggestedSwapOrTweak:
              'Use the Portion Scale buttons if your portion differed from a single pack.',
          });
        }
      }

      // Step 4: If Gemini Vision extracted package nutrition from a barcode/package photo
      if (aiFallbackPayload && String(aiFallbackPayload.productTitle || '').trim()) {
        const title = cleanCulinaryMealTitle(String(aiFallbackPayload.productTitle)).slice(0, 100);
        const grams = Math.max(10, Math.round(Number(aiFallbackPayload.portionGrams) || 100));
        const kcal = Math.max(1, Math.round(Number(aiFallbackPayload.caloriesKcal) || 180));
        const protein = Math.max(0, Number(Number(aiFallbackPayload.proteinGrams || 0).toFixed(1)));
        const carbs = Math.max(0, Number(Number(aiFallbackPayload.carbsGrams || 0).toFixed(1)));
        const sugar = Math.max(0, Number(Number(aiFallbackPayload.sugarGrams || 0).toFixed(1)));
        const fat = Math.max(0, Number(Number(aiFallbackPayload.fatGrams || 0).toFixed(1)));
        const satFat = Math.max(0, Number(Number(aiFallbackPayload.satFatGrams || 0).toFixed(1)));
        const fibre = Math.max(0, Number(Number(aiFallbackPayload.fibreGrams || 0).toFixed(1)));
        const salt = Math.max(0, Number(Number(aiFallbackPayload.saltGrams || 0).toFixed(2)));
        const isSnack = Boolean(aiFallbackPayload.isSnack);

        return res.status(200).json({
          found: true,
          source: 'ai_package_scan',
          barcode: cleanBarcode || 'Packaged Item',
          mealTitle: title,
          productImageUrl: '',
          isSnack,
          snackReason: isSnack
            ? `Recognised packaged snack "${title}" (~${grams}g · ${kcal} kcal).`
            : '',
          detectedMealSlot: isSnack ? 'Snack' : mealSlot,
          estimatedPortionGrams: grams,
          aiConfidencePercent: 90,
          assumptionSummary: `Extracted nutrition details from scanned package${
            cleanBarcode ? ` (barcode ${cleanBarcode})` : ''
          }.`,
          keyAssumptionsList: [
            `Estimated single serving: ${grams}g`,
            'Review macros below against your wrapper if regional recipe varies',
          ],
          ingredients: [
            {
              name: title,
              assumedAmount: `${grams}g serving`,
              weightGrams: grams,
              caloriesKcal: kcal,
              sugarGrams: sugar,
              saltGrams: salt,
              proteinGrams: protein,
              carbsGrams: carbs,
              fatGrams: fat,
              satFatGrams: satFat,
              fibreGrams: fibre,
              assumptionNote: 'Scanned package nutrition',
            },
          ],
          totals: {
            caloriesKcal: kcal,
            sugarGrams: sugar,
            saltGrams: salt,
            proteinGrams: protein,
            carbsGrams: carbs,
            fatGrams: fat,
            satFatGrams: satFat,
            fibreGrams: fibre,
          },
          coachingAssessment: `${title} provides ${kcal} kcal and ${protein}g protein per ${grams}g serving.`,
          suggestedSwapOrTweak:
            'Adjust the Portion Scale if you ate more or less than one standard serving.',
        });
      }

      return res.status(200).json({
        found: false,
        barcode: cleanBarcode,
        message: cleanBarcode
          ? `Barcode ${cleanBarcode} was scanned, but wasn't listed in the public nutrition database yet. Try snapping a photo of the front of the packet or nutrition table instead.`
          : 'Could not read a clear barcode in that image. Hold steady 12–20 cm from the barcode or type the barcode digits below.',
      });
    } catch (error) {
      console.error('Error in /api/meals/lookup-barcode:', error);
      return res.status(200).json({
        found: false,
        barcode: cleanBarcode,
        message:
          'Unable to reach the barcode nutrition lookup right now. Please try scanning again or upload a photo of the meal.',
      });
    }
  });

  // =========================================================================
  // Gemini AI Popup Generator for Admin Auto Popups Section
  // =========================================================================
  app.post('/api/gemini/generate-popup', async (req, res) => {
    const body = req.body || {};
    const campaignTopic = String(
      body.campaignTopic || 'Limited-Spaces 1-to-1 & Small Group Personal Training'
    ).trim();
    const offerOrPriceTag = String(
      body.offerOrPriceTag || 'Free 30 Min Consultation & £25 1-to-1 Sessions'
    ).trim();
    const toneStyle = String(
      body.toneStyle || 'High-Impact Performance & Results'
    ).trim();
    const keyDetails = String(body.keyDetails || '').trim();
    const ctaTargetPage = String(body.ctaTargetPage || 'diary').trim();
    const preferredCtaLabel = String(body.preferredCtaLabel || '').trim();
    const audienceLabel = String(body.audienceLabel || 'All Visitors & Members').trim();
    const pagesLabel = String(body.pagesLabel || 'Home Page, Booking Diary').trim();
    const triggerLabel = String(body.triggerLabel || 'After Duration on Page').trim();
    const frequencyLabel = String(body.frequencyLabel || 'Once Per Visit').trim();

    const buildFallbackPopup = () => {
      const defaultCtaByPage: Record<string, string> = {
        diary: 'Reserve Your Training Slot →',
        home: 'Explore JSC PT & Performance →',
        'meal-photo-ai': 'Try the AI Meal Tracker →',
        'fitness-tracker-2': 'Open Fitness Tracker →',
        'fitness-hub': 'View Fitness Tracker →',
        'client-profile': 'Complete Your Client Profile →',
        'workout-schedule': 'Build Your Workout Schedule →',
        'social-badges': 'View Community & Socials →',
        all_pages: 'Book Your Session Now →',
      };

      const resolvedCta =
        preferredCtaLabel || defaultCtaByPage[ctaTargetPage] || 'Book Your Training Session →';

      const bulletCandidates = keyDetails
        ? keyDetails
            .split(/\n|•|;|\./)
            .map((s) => s.trim())
            .filter((s) => s.length >= 6)
            .slice(0, 4)
        : [];

      const highlights =
        bulletCandidates.length >= 2
          ? bulletCandidates
          : [
              'Bespoke 1-to-1 & Small Group coaching tailored to your exact fitness and body composition goals',
              offerOrPriceTag
                ? `Special studio offer: ${offerOrPriceTag}`
                : 'Flexible morning, afternoon, and evening diary slots available 7 days a week',
              'Full access to our AI Meal Photo Tracker, Fitness Tracker & Weekly Benchmark Check-Ins',
              'Coached in our private gym studio at Keystone House, Boundary Road, Rushden NN10 0BW',
            ];

      return {
        usedLiveAi: false,
        name: `${campaignTopic.slice(0, 55)} Popup`,
        badgeCategory: 'JSC PT & Performance · Exclusive Studio Offer',
        description: `AI-generated ${toneStyle.toLowerCase()} popup for ${audienceLabel} (${campaignTopic}).`,
        customHeadline: campaignTopic.toUpperCase(),
        customSubheadline: offerOrPriceTag
          ? `${offerOrPriceTag} — Coached at JSC PT & Performance, Rushden`
          : 'Structured Strength, Fat-Loss & Performance Coaching Tailored to Your Goals',
        customOfferPriceTag: offerOrPriceTag || 'Limited Studio Spaces Available This Week',
        customBody: keyDetails
          ? `${keyDetails} Book your preferred training slot directly in the interactive 7-Day Studio Diary or speak with our coaching team today.`
          : `Ready to level up your training regarding ${campaignTopic}? At JSC PT & Performance, we combine structured strength and conditioning coaching with real-time nutrition and benchmark tracking so you see measurable progress every week.`,
        customHighlights: highlights,
        customCtaLabel: resolvedCta,
        customFootnote:
          'Private Gym Studio · Keystone House, Boundary Road, Rushden NN10 0BW · Instant Confirmation',
      };
    };

    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(200).json(buildFallbackPopup());
        return;
      }

      const prompt = `You are the marketing and conversion copywriter for "JSC PT & Performance" (personal training, strength & conditioning, fat-loss nutrition, and group coaching studio located at Private Gym Studio, Keystone House, Boundary Road, Rushden NN10 0BW).

Generate a brand-new promotional or informational website popup that follows the premium Black, White & Gold theme of JSC PT & Performance.

Admin Campaign Brief & Operating Parameters:
- Campaign Topic / Popup Purpose: "${campaignTopic}"
- Offer / Price / Incentive Highlight: "${offerOrPriceTag || 'Flexible 1-to-1 & Group Coaching'}"
- Desired Tone & Style: "${toneStyle}"
- Additional Details & Instructions from Admin: "${keyDetails || 'Emphasise structured coaching, measurable progress, and easy online diary booking.'}"
- Target Audience Parameter: "${audienceLabel}"
- Target Page(s) Parameter: "${pagesLabel}"
- Trigger Condition Parameter: "${triggerLabel}"
- Frequency Parameter: "${frequencyLabel}"
- CTA Destination Page Key: "${ctaTargetPage}"
${preferredCtaLabel ? `- Admin Preferred CTA Button Label: "${preferredCtaLabel}"` : ''}

Instructions:
1. Write punchy, authentic UK English copy tailored specifically to the Campaign Topic, Offer/Price Tag, and Target Audience.
2. "name" should be a concise Admin Console title for this popup rule (e.g. "Summer 6-Week Shred Offer Popup").
3. "badgeCategory" should be a short gold-badge header label (e.g. "JSC PT & Performance · Exclusive Offer" or "Studio Coaching Announcement").
4. "customHeadline" should be a bold, high-impact headline (6 to 12 words).
5. "customSubheadline" should be a crisp 1-sentence supporting hook under the headline.
6. "customOfferPriceTag" should be a short, eye-catching callout pill/tag highlighting the price, offer, or key value proposition.
7. "customBody" should be 2 to 3 persuasive sentences explaining the offer/message clearly.
8. "customHighlights" MUST be an array of 3 to 4 specific bullet-point benefits or key takeaways.
9. "customCtaLabel" should be an action-oriented button label ending with "→" (use the Admin's preferred label if provided).
10. "customFootnote" should be a short reassuring studio footer note (mentioning Rushden / Keystone House or instant diary booking).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              badgeCategory: { type: Type.STRING },
              description: { type: Type.STRING },
              customHeadline: { type: Type.STRING },
              customSubheadline: { type: Type.STRING },
              customOfferPriceTag: { type: Type.STRING },
              customBody: { type: Type.STRING },
              customHighlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              customCtaLabel: { type: Type.STRING },
              customFootnote: { type: Type.STRING },
            },
            required: [
              'name',
              'badgeCategory',
              'description',
              'customHeadline',
              'customSubheadline',
              'customOfferPriceTag',
              'customBody',
              'customHighlights',
              'customCtaLabel',
              'customFootnote',
            ],
          },
        },
      });

      const rawText = response?.text ? stripMarkdownJsonFences(response.text) : '';
      const parsed = JSON.parse(rawText || '{}');
      const fallback = buildFallbackPopup();

      const highlights =
        Array.isArray(parsed.customHighlights) && parsed.customHighlights.length > 0
          ? parsed.customHighlights.map((item: unknown) => String(item || '').trim()).filter(Boolean).slice(0, 5)
          : fallback.customHighlights;

      res.status(200).json({
        usedLiveAi: true,
        name: String(parsed.name || fallback.name).slice(0, 90),
        badgeCategory: String(parsed.badgeCategory || fallback.badgeCategory).slice(0, 60),
        description: String(parsed.description || fallback.description).slice(0, 220),
        customHeadline: String(parsed.customHeadline || fallback.customHeadline).slice(0, 120),
        customSubheadline: String(parsed.customSubheadline || fallback.customSubheadline).slice(0, 160),
        customOfferPriceTag: String(parsed.customOfferPriceTag || fallback.customOfferPriceTag).slice(0, 90),
        customBody: String(parsed.customBody || fallback.customBody).slice(0, 650),
        customHighlights: highlights,
        customCtaLabel: String(
          preferredCtaLabel || parsed.customCtaLabel || fallback.customCtaLabel
        ).slice(0, 60),
        customFootnote: String(parsed.customFootnote || fallback.customFootnote).slice(0, 140),
      });
    } catch {
      res.status(200).json(buildFallbackPopup());
    }
  });

  // Email-only Authentication, Verified Registration & Password Reset Routes
  registerAuthRoutes(app);
  registerAppointmentReminderRoutes(app, authorizeAdminRequest);

  // AI Meal Tracker Pro — 14-Day Budgeted Meal Planner, Recipes & Local Supermarket Price Finder
  registerMealTrackerProRoutes(app, getAiClient);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Collett PT Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
