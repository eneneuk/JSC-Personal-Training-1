import { getOrCreateVisitorId } from './fairUsageClient';
import { getConfiguredVisitorMaxFreeTries } from './visitorTrialBannerSettings';

export const FREE_MEAL_PLANNER_MAX_TESTS = 3;
export const FREE_MEAL_PLANNER_TESTS_STORAGE_KEY = 'collett_free_ai_meal_planner_tests_v1';
export const UNIQUE_VISITOR_MEAL_PLANNER_TRIES_MAP_KEY =
  'jsc_unique_visitor_ai_meal_planner_tries_map_v1';
export const UNIQUE_VISITOR_MEAL_PLANNER_TRIES_COOKIE =
  'jsc_unique_visitor_ai_meal_planner_tries_v1';
export const FREE_MEAL_PLANNER_ACCESS_RESET_EVENT = 'jsc-ai-meal-planner-access-reset';
export const FREE_MEAL_PLANNER_TRIES_UPDATED_EVENT = 'jsc-ai-meal-planner-tries-updated';

export function readUniqueVisitorMealPlannerTries(visitorId?: string): number {
  if (typeof window === 'undefined') return 0;
  const resolvedVisitorId = visitorId || getOrCreateVisitorId();
  let maxCount = 0;

  try {
    const rawDirect = window.localStorage.getItem(FREE_MEAL_PLANNER_TESTS_STORAGE_KEY);
    const parsedDirect = parseInt(rawDirect || '0', 10);
    if (Number.isFinite(parsedDirect) && parsedDirect > maxCount) {
      maxCount = parsedDirect;
    }
  } catch {
    // ignore storage errors
  }

  try {
    const rawMap = window.localStorage.getItem(UNIQUE_VISITOR_MEAL_PLANNER_TRIES_MAP_KEY);
    if (rawMap) {
      const parsedMap = JSON.parse(rawMap) as Record<string, number>;
      const visitorVal = Number(parsedMap?.[resolvedVisitorId] || 0);
      if (Number.isFinite(visitorVal) && visitorVal > maxCount) {
        maxCount = visitorVal;
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    if (typeof document !== 'undefined' && document.cookie) {
      const match = document.cookie
        .split('; ')
        .find((row) => row.startsWith(`${UNIQUE_VISITOR_MEAL_PLANNER_TRIES_COOKIE}=`));
      if (match) {
        const cookieVal = parseInt(decodeURIComponent(match.split('=')[1] || '0'), 10);
        if (Number.isFinite(cookieVal) && cookieVal > maxCount) {
          maxCount = cookieVal;
        }
      }
    }
  } catch {
    // ignore cookie errors
  }

  return Math.max(0, maxCount);
}

export function persistUniqueVisitorMealPlannerTries(count: number, visitorId?: string): number {
  const maxAllowed = Math.max(FREE_MEAL_PLANNER_MAX_TESTS, getConfiguredVisitorMaxFreeTries());
  const safeCount = Math.max(0, Math.min(maxAllowed, Math.floor(count)));
  if (typeof window === 'undefined') return safeCount;
  const resolvedVisitorId = visitorId || getOrCreateVisitorId();

  try {
    window.localStorage.setItem(FREE_MEAL_PLANNER_TESTS_STORAGE_KEY, String(safeCount));
  } catch {
    // ignore storage errors
  }

  try {
    const rawMap = window.localStorage.getItem(UNIQUE_VISITOR_MEAL_PLANNER_TRIES_MAP_KEY);
    const parsedMap: Record<string, number> = rawMap ? JSON.parse(rawMap) : {};
    parsedMap[resolvedVisitorId] = safeCount;
    window.localStorage.setItem(
      UNIQUE_VISITOR_MEAL_PLANNER_TRIES_MAP_KEY,
      JSON.stringify(parsedMap)
    );
  } catch {
    // ignore storage errors
  }

  try {
    if (typeof document !== 'undefined') {
      document.cookie = `${UNIQUE_VISITOR_MEAL_PLANNER_TRIES_COOKIE}=${encodeURIComponent(
        String(safeCount)
      )}; max-age=31536000; path=/; SameSite=Lax`;
    }
  } catch {
    // ignore cookie errors
  }

  window.dispatchEvent(
    new CustomEvent<{ count: number }>(FREE_MEAL_PLANNER_TRIES_UPDATED_EVENT, {
      detail: { count: safeCount },
    })
  );

  return safeCount;
}

export function resetAllFreeAiMealPlannerTriesToZero(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FREE_MEAL_PLANNER_TESTS_STORAGE_KEY, '0');
    window.localStorage.setItem(UNIQUE_VISITOR_MEAL_PLANNER_TRIES_MAP_KEY, JSON.stringify({}));
    if (typeof document !== 'undefined') {
      document.cookie = `${UNIQUE_VISITOR_MEAL_PLANNER_TRIES_COOKIE}=0; max-age=31536000; path=/; SameSite=Lax`;
    }
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(FREE_MEAL_PLANNER_ACCESS_RESET_EVENT));
}
