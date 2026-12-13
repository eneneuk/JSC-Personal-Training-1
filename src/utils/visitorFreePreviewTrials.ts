import { getOrCreateVisitorId } from './fairUsageClient';

export const NUTRIENT_FREE_TEST_LIMIT = 3;
export const GPS_RUN_FREE_TEST_LIMIT = 1;
export const GPS_CYCLE_FREE_TEST_LIMIT = 1;

const TRIAL_STORAGE_KEY = 'jsc_visitor_free_trials_v1';
const TRIAL_COOKIE_NAME = 'jsc_visitor_free_trials_v1';
const TRIAL_UPDATE_EVENT = 'jsc-visitor-trials-updated';

interface StoredVisitorTrialPayload {
  visitorId: string;
  nutrientUsesUsed: number;
  runFreeTrialUsed: boolean;
  cycleFreeTrialUsed: boolean;
  updatedAtIso: string;
}

export interface VisitorFreeTrialState {
  visitorId: string;
  nutrientUsesUsed: number;
  nutrientUsesRemaining: number;
  nutrientLimit: number;
  runFreeTrialUsed: boolean;
  runFreeTrialRemaining: number;
  cycleFreeTrialUsed: boolean;
  cycleFreeTrialRemaining: number;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

const clampNutrientUses = (val: unknown): number => {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(NUTRIENT_FREE_TEST_LIMIT, Math.floor(n)));
};

const readCookieRaw = (name: string): string | null => {
  if (typeof document === 'undefined') return null;
  try {
    const prefix = `${name}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length));
      }
    }
  } catch {
    // Ignore cookie read error
  }
  return null;
};

const writeCookieRaw = (name: string, value: string): void => {
  if (typeof document === 'undefined') return;
  try {
    const maxAgeSeconds = 60 * 60 * 24 * 365;
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
  } catch {
    // Ignore cookie write error
  }
};

const parsePayload = (raw: string | null): StoredVisitorTrialPayload | null => {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    return {
      visitorId: typeof parsed.visitorId === 'string' ? parsed.visitorId : '',
      nutrientUsesUsed: clampNutrientUses(parsed.nutrientUsesUsed),
      runFreeTrialUsed: Boolean(parsed.runFreeTrialUsed),
      cycleFreeTrialUsed: Boolean(parsed.cycleFreeTrialUsed),
      updatedAtIso:
        typeof parsed.updatedAtIso === 'string'
          ? parsed.updatedAtIso
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
};

const toPublicState = (
  visitorId: string,
  payload: StoredVisitorTrialPayload
): VisitorFreeTrialState => {
  const nutrientUsesUsed = clampNutrientUses(payload.nutrientUsesUsed);
  return {
    visitorId,
    nutrientUsesUsed,
    nutrientUsesRemaining: Math.max(0, NUTRIENT_FREE_TEST_LIMIT - nutrientUsesUsed),
    nutrientLimit: NUTRIENT_FREE_TEST_LIMIT,
    runFreeTrialUsed: payload.runFreeTrialUsed,
    runFreeTrialRemaining: payload.runFreeTrialUsed ? 0 : GPS_RUN_FREE_TEST_LIMIT,
    cycleFreeTrialUsed: payload.cycleFreeTrialUsed,
    cycleFreeTrialRemaining: payload.cycleFreeTrialUsed ? 0 : GPS_CYCLE_FREE_TEST_LIMIT,
  };
};

const readStoredPayload = (): StoredVisitorTrialPayload => {
  const visitorId = getOrCreateVisitorId();
  let fromStorage: StoredVisitorTrialPayload | null = null;
  if (typeof window !== 'undefined') {
    try {
      fromStorage = parsePayload(window.localStorage.getItem(TRIAL_STORAGE_KEY));
    } catch {
      fromStorage = null;
    }
  }
  const fromCookie = parsePayload(readCookieRaw(TRIAL_COOKIE_NAME));

  // Merge conservatively (take the max/used state so clearing only one store doesn't reset trial caps)
  const merged: StoredVisitorTrialPayload = {
    visitorId,
    nutrientUsesUsed: Math.max(
      fromStorage?.nutrientUsesUsed ?? 0,
      fromCookie?.nutrientUsesUsed ?? 0
    ),
    runFreeTrialUsed: Boolean(fromStorage?.runFreeTrialUsed || fromCookie?.runFreeTrialUsed),
    cycleFreeTrialUsed: Boolean(fromStorage?.cycleFreeTrialUsed || fromCookie?.cycleFreeTrialUsed),
    updatedAtIso:
      fromStorage?.updatedAtIso || fromCookie?.updatedAtIso || new Date().toISOString(),
  };

  return merged;
};

const writeStoredPayload = (payload: StoredVisitorTrialPayload): VisitorFreeTrialState => {
  const serialized = JSON.stringify(payload);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TRIAL_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota errors
    }
  }
  writeCookieRaw(TRIAL_COOKIE_NAME, serialized);
  const nextState = toPublicState(payload.visitorId, payload);
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent<VisitorFreeTrialState>(TRIAL_UPDATE_EVENT, { detail: nextState }));
    } catch {
      // Ignore event dispatch error
    }
  }
  return nextState;
};

export const readVisitorFreeTrialState = (): VisitorFreeTrialState => {
  const payload = readStoredPayload();
  return toPublicState(payload.visitorId, payload);
};

export const consumeNutrientFreeTest = (): {
  consumed: boolean;
  state: VisitorFreeTrialState;
} => {
  const current = readStoredPayload();
  if (current.nutrientUsesUsed >= NUTRIENT_FREE_TEST_LIMIT) {
    return {
      consumed: false,
      state: toPublicState(current.visitorId, current),
    };
  }
  const updated = writeStoredPayload({
    ...current,
    nutrientUsesUsed: clampNutrientUses(current.nutrientUsesUsed + 1),
    updatedAtIso: new Date().toISOString(),
  });
  return {
    consumed: true,
    state: updated,
  };
};

export const consumeGpsFreeTest = (
  kind: 'run' | 'cycle'
): {
  consumed: boolean;
  state: VisitorFreeTrialState;
} => {
  const current = readStoredPayload();
  const alreadyUsed = kind === 'run' ? current.runFreeTrialUsed : current.cycleFreeTrialUsed;
  if (alreadyUsed) {
    return {
      consumed: false,
      state: toPublicState(current.visitorId, current),
    };
  }
  const updated = writeStoredPayload({
    ...current,
    runFreeTrialUsed: kind === 'run' ? true : current.runFreeTrialUsed,
    cycleFreeTrialUsed: kind === 'cycle' ? true : current.cycleFreeTrialUsed,
    updatedAtIso: new Date().toISOString(),
  });
  return {
    consumed: true,
    state: updated,
  };
};

export const subscribeVisitorFreeTrials = (
  listener: (state: VisitorFreeTrialState) => void
): (() => void) => {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = (event: Event) => {
    const customEvent = event as CustomEvent<VisitorFreeTrialState>;
    if (customEvent.detail) {
      listener(customEvent.detail);
    } else {
      listener(readVisitorFreeTrialState());
    }
  };
  const handleStorage = (event: StorageEvent) => {
    if (event.key === TRIAL_STORAGE_KEY) {
      listener(readVisitorFreeTrialState());
    }
  };
  window.addEventListener(TRIAL_UPDATE_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(TRIAL_UPDATE_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
};
