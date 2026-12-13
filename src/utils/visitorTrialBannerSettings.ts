import { useCallback, useEffect, useState } from 'react';

export const VISITOR_TRIAL_BANNER_STORAGE_KEY = 'jsc_admin_visitor_trial_banner_config_v1';
export const VISITOR_TRIAL_BANNER_UPDATED_EVENT = 'jsc-visitor-trial-banner-config-updated';

export type VisitorTrialBannerTriggerMode =
  | 'after_scroll_delay'
  | 'after_page_load_delay'
  | 'immediate';

export type VisitorTrialBannerPageId = 'meal-photo-ai' | 'meal-tracker-pro';

export interface VisitorTrialBannerConfig {
  enabledOnMealTracker: boolean;
  enabledOnMealPlanner: boolean;
  triggerMode: VisitorTrialBannerTriggerMode;
  delayAfterScrollSeconds: number;
  minScrollDownPx: number;
  autoHideAfterSeconds: number;
  maxFreeTries: number;
  updatedAtIso: string;
}

export const DEFAULT_VISITOR_TRIAL_BANNER_CONFIG: VisitorTrialBannerConfig = {
  enabledOnMealTracker: true,
  enabledOnMealPlanner: true,
  triggerMode: 'after_scroll_delay',
  delayAfterScrollSeconds: 5,
  minScrollDownPx: 8,
  autoHideAfterSeconds: 0,
  maxFreeTries: 3,
  updatedAtIso: '2026-01-01T00:00:00.000Z',
};

function sanitizeNumber(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

export function sanitizeVisitorTrialBannerConfig(
  raw: Partial<VisitorTrialBannerConfig> | null | undefined
): VisitorTrialBannerConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_VISITOR_TRIAL_BANNER_CONFIG };
  }

  const triggerMode: VisitorTrialBannerTriggerMode =
    raw.triggerMode === 'immediate' ||
    raw.triggerMode === 'after_page_load_delay' ||
    raw.triggerMode === 'after_scroll_delay'
      ? raw.triggerMode
      : DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.triggerMode;

  return {
    enabledOnMealTracker:
      typeof raw.enabledOnMealTracker === 'boolean'
        ? raw.enabledOnMealTracker
        : DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.enabledOnMealTracker,
    enabledOnMealPlanner:
      typeof raw.enabledOnMealPlanner === 'boolean'
        ? raw.enabledOnMealPlanner
        : DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.enabledOnMealPlanner,
    triggerMode,
    delayAfterScrollSeconds: sanitizeNumber(
      raw.delayAfterScrollSeconds,
      DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.delayAfterScrollSeconds,
      0,
      120
    ),
    minScrollDownPx: sanitizeNumber(
      raw.minScrollDownPx,
      DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.minScrollDownPx,
      1,
      1000
    ),
    autoHideAfterSeconds: sanitizeNumber(
      raw.autoHideAfterSeconds,
      DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.autoHideAfterSeconds,
      0,
      300
    ),
    maxFreeTries: sanitizeNumber(
      raw.maxFreeTries,
      DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.maxFreeTries,
      1,
      10
    ),
    updatedAtIso:
      typeof raw.updatedAtIso === 'string' && raw.updatedAtIso
        ? raw.updatedAtIso
        : DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.updatedAtIso,
  };
}

export function loadVisitorTrialBannerConfig(): VisitorTrialBannerConfig {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_VISITOR_TRIAL_BANNER_CONFIG };
  }
  try {
    const raw = window.localStorage.getItem(VISITOR_TRIAL_BANNER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VISITOR_TRIAL_BANNER_CONFIG };
    const parsed = JSON.parse(raw) as Partial<VisitorTrialBannerConfig>;
    return sanitizeVisitorTrialBannerConfig(parsed);
  } catch {
    return { ...DEFAULT_VISITOR_TRIAL_BANNER_CONFIG };
  }
}

export function saveVisitorTrialBannerConfig(
  next: Partial<VisitorTrialBannerConfig>
): VisitorTrialBannerConfig {
  const current = loadVisitorTrialBannerConfig();
  const merged = sanitizeVisitorTrialBannerConfig({
    ...current,
    ...next,
    updatedAtIso: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VISITOR_TRIAL_BANNER_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore quota/storage errors
    }
    window.dispatchEvent(
      new CustomEvent<VisitorTrialBannerConfig>(VISITOR_TRIAL_BANNER_UPDATED_EVENT, {
        detail: merged,
      })
    );
  }
  return merged;
}

export function resetVisitorTrialBannerConfigDefaults(): VisitorTrialBannerConfig {
  const defaults: VisitorTrialBannerConfig = {
    ...DEFAULT_VISITOR_TRIAL_BANNER_CONFIG,
    updatedAtIso: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VISITOR_TRIAL_BANNER_STORAGE_KEY, JSON.stringify(defaults));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(
      new CustomEvent<VisitorTrialBannerConfig>(VISITOR_TRIAL_BANNER_UPDATED_EVENT, {
        detail: defaults,
      })
    );
  }
  return defaults;
}

export function getConfiguredVisitorMaxFreeTries(): number {
  return loadVisitorTrialBannerConfig().maxFreeTries;
}

function getCurrentScrollY(): number {
  if (typeof window === 'undefined') return 0;
  return Math.max(
    window.scrollY || 0,
    document.documentElement?.scrollTop || 0,
    document.body?.scrollTop || 0
  );
}

export function useVisitorTrialBannerVisibility(
  page: VisitorTrialBannerPageId,
  isEligibleVisitor: boolean
): {
  isBannerVisible: boolean;
  config: VisitorTrialBannerConfig;
  dismissBanner: () => void;
} {
  const [config, setConfig] = useState<VisitorTrialBannerConfig>(() =>
    loadVisitorTrialBannerConfig()
  );
  const [isBannerVisible, setIsBannerVisible] = useState<boolean>(false);
  const [manuallyDismissed, setManuallyDismissed] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncConfig = () => {
      setConfig(loadVisitorTrialBannerConfig());
    };
    window.addEventListener(VISITOR_TRIAL_BANNER_UPDATED_EVENT, syncConfig);
    window.addEventListener('storage', syncConfig);
    return () => {
      window.removeEventListener(VISITOR_TRIAL_BANNER_UPDATED_EVENT, syncConfig);
      window.removeEventListener('storage', syncConfig);
    };
  }, []);

  const isEnabledForPage =
    page === 'meal-photo-ai' ? config.enabledOnMealTracker : config.enabledOnMealPlanner;

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (!isEligibleVisitor || !isEnabledForPage || manuallyDismissed) {
      setIsBannerVisible(false);
      return;
    }

    let revealTimerId: number | null = null;
    let autoHideTimerId: number | null = null;
    let hasTriggeredScrollDelay = false;

    const scheduleAutoHideIfNeeded = () => {
      if (config.autoHideAfterSeconds > 0) {
        autoHideTimerId = window.setTimeout(() => {
          setIsBannerVisible(false);
        }, config.autoHideAfterSeconds * 1000);
      }
    };

    const revealBannerNow = () => {
      setIsBannerVisible(true);
      scheduleAutoHideIfNeeded();
    };

    if (config.triggerMode === 'immediate') {
      revealBannerNow();
      return () => {
        if (autoHideTimerId !== null) window.clearTimeout(autoHideTimerId);
      };
    }

    // Reset hidden while waiting for page delay or downward scroll trigger
    setIsBannerVisible(false);

    if (config.triggerMode === 'after_page_load_delay') {
      revealTimerId = window.setTimeout(() => {
        revealBannerNow();
      }, Math.max(0, config.delayAfterScrollSeconds) * 1000);

      return () => {
        if (revealTimerId !== null) window.clearTimeout(revealTimerId);
        if (autoHideTimerId !== null) window.clearTimeout(autoHideTimerId);
      };
    }

    // Default mode: 'after_scroll_delay' — wait until user starts scrolling down, then wait delayAfterScrollSeconds (default 5s)
    const initialScrollY = getCurrentScrollY();
    const thresholdPx = Math.max(1, config.minScrollDownPx);

    const handleScroll = (event?: Event) => {
      if (hasTriggeredScrollDelay) return;
      let scrolledDownEnough = getCurrentScrollY() >= initialScrollY + thresholdPx;

      if (!scrolledDownEnough && event?.target && event.target instanceof HTMLElement) {
        if (event.target.scrollTop >= thresholdPx) {
          scrolledDownEnough = true;
        }
      }

      if (!scrolledDownEnough) return;

      hasTriggeredScrollDelay = true;
      window.removeEventListener('scroll', handleScroll, true);

      const delayMs = Math.max(0, config.delayAfterScrollSeconds) * 1000;
      if (delayMs === 0) {
        revealBannerNow();
      } else {
        revealTimerId = window.setTimeout(() => {
          revealBannerNow();
        }, delayMs);
      }
    };

    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      if (revealTimerId !== null) window.clearTimeout(revealTimerId);
      if (autoHideTimerId !== null) window.clearTimeout(autoHideTimerId);
    };
  }, [
    page,
    isEligibleVisitor,
    isEnabledForPage,
    manuallyDismissed,
    config.triggerMode,
    config.delayAfterScrollSeconds,
    config.minScrollDownPx,
    config.autoHideAfterSeconds,
  ]);

  const dismissBanner = useCallback(() => {
    setManuallyDismissed(true);
    setIsBannerVisible(false);
  }, []);

  return {
    isBannerVisible: isEligibleVisitor && isEnabledForPage && !manuallyDismissed && isBannerVisible,
    config,
    dismissBanner,
  };
}
