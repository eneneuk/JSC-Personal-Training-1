import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_VISITOR_TRIAL_BANNER_CONFIG,
  loadVisitorTrialBannerConfig,
  resetVisitorTrialBannerConfigDefaults,
  saveVisitorTrialBannerConfig,
  VISITOR_TRIAL_BANNER_UPDATED_EVENT,
  type VisitorTrialBannerConfig,
  type VisitorTrialBannerTriggerMode,
} from '../utils/visitorTrialBannerSettings';
import { resetAllFreeAiMealPlannerTriesToZero } from '../utils/freeMealPlannerVisitorTests';

interface AdminVisitorTrialBannerControlsProps {
  onStatusNotice?: (message: string) => void;
}

export const AdminVisitorTrialBannerControls: React.FC<AdminVisitorTrialBannerControlsProps> = ({
  onStatusNotice,
}) => {
  const [config, setConfig] = useState<VisitorTrialBannerConfig>(() =>
    loadVisitorTrialBannerConfig()
  );
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      setConfig(loadVisitorTrialBannerConfig());
    };
    window.addEventListener(VISITOR_TRIAL_BANNER_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(VISITOR_TRIAL_BANNER_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const notify = (msg: string) => {
    setLocalNotice(msg);
    onStatusNotice?.(msg);
    window.setTimeout(() => {
      setLocalNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const applyPatch = (patch: Partial<VisitorTrialBannerConfig>, message?: string) => {
    const saved = saveVisitorTrialBannerConfig(patch);
    setConfig(saved);
    if (message) {
      notify(message);
    }
  };

  const handleSaveExplicit = () => {
    const saved = saveVisitorTrialBannerConfig(config);
    setConfig(saved);
    notify(
      `Saved Unique Visitor Trial Pass parameters (${
        saved.triggerMode === 'after_scroll_delay'
          ? `${saved.delayAfterScrollSeconds}s after scroll down ≥ ${saved.minScrollDownPx}px`
          : saved.triggerMode === 'after_page_load_delay'
            ? `${saved.delayAfterScrollSeconds}s after page load`
            : 'Immediate on load'
      } · ${saved.maxFreeTries} Free Tries).`
    );
  };

  const handleRestoreDefaults = () => {
    const restored = resetVisitorTrialBannerConfigDefaults();
    setConfig(restored);
    notify(
      `Restored Unique Visitor Trial Pass defaults (${DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.delayAfterScrollSeconds}s after scroll down · ${DEFAULT_VISITOR_TRIAL_BANNER_CONFIG.maxFreeTries} Free Tries).`
    );
  };

  const handleResetAllVisitorTries = () => {
    try {
      window.localStorage.removeItem('collett_free_ai_meal_tracker_tests_v1');
      window.localStorage.removeItem('jsc_unique_visitor_ai_meal_tries_map_v1');
      window.localStorage.setItem('collett_free_ai_meal_tracker_tests_v2', '0');
      window.localStorage.setItem('jsc_unique_visitor_ai_meal_tries_map_v2', JSON.stringify({}));
      if (typeof document !== 'undefined') {
        document.cookie =
          'jsc_unique_visitor_ai_meal_tries_v2=0; max-age=31536000; path=/; SameSite=Lax';
      }
      window.dispatchEvent(new CustomEvent('jsc-ai-meal-tracker-access-reset'));
    } catch {
      // ignore storage errors
    }
    resetAllFreeAiMealPlannerTriesToZero();
    notify(
      `Reset all visitor trial counters to 0 of ${config.maxFreeTries} Free Tries Used across AI Meal Scanner & AI Meal Planner.`
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-emerald-700 font-bold">
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>Unique Visitor Trial Pass Banner Controls</span>
            <span aria-hidden="true">·</span>
            <span>AI Meal Scanner &amp; AI Meal Planner</span>
          </div>
          <h4 className="font-display text-lg sm:text-xl font-bold uppercase tracking-tight text-slate-900">
            Unique Visitor Trial Pass · Scroll Trigger, Delay &amp; Allowance Parameters
          </h4>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Control when the{' '}
            <strong className="text-slate-900">
              Unique Visitor Trial Pass · 0 of {config.maxFreeTries} Free Tries Used (
              {config.maxFreeTries} Remaining)
            </strong>{' '}
            banner appears on the <strong className="text-slate-900">AI Meal Scanner</strong> and{' '}
            <strong className="text-slate-900">AI Meal Planner</strong> pages. Default behaviour
            reveals the banner{' '}
            <strong className="text-emerald-700">
              5 seconds after the user starts scrolling down the page
            </strong>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSaveExplicit}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span>Save Parameters</span>
          </button>
          <button
            type="button"
            onClick={handleResetAllVisitorTries}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset Tries (0/{config.maxFreeTries})</span>
          </button>
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Restore Defaults</span>
          </button>
        </div>
      </div>

      {localNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{localNotice}</span>
        </div>
      )}

      {/* Page Visibility Toggles + Trigger Mode */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
          <div className="text-xs font-mono uppercase tracking-wider text-slate-500 font-semibold">
            1. AI Meal Scanner Page
          </div>
          <p className="text-xs text-slate-600">
            Show or hide the Unique Visitor Trial Pass banner on the AI Meal Scanner page.
          </p>
          <button
            type="button"
            onClick={() =>
              applyPatch(
                { enabledOnMealTracker: !config.enabledOnMealTracker },
                `AI Meal Scanner Visitor Trial Pass banner ${
                  !config.enabledOnMealTracker ? 'ENABLED' : 'HIDDEN'
                }.`
              )
            }
            className={`w-full px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors border ${
              config.enabledOnMealTracker
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                : 'bg-slate-200 hover:bg-slate-300 text-slate-700 border-slate-300'
            }`}
          >
            {config.enabledOnMealTracker ? (
              <>
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Enabled on AI Meal Scanner</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>Hidden on AI Meal Scanner</span>
              </>
            )}
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
          <div className="text-xs font-mono uppercase tracking-wider text-slate-500 font-semibold">
            2. AI Meal Planner Page
          </div>
          <p className="text-xs text-slate-600">
            Show or hide the Unique Visitor Trial Pass banner on the AI Meal Planner page.
          </p>
          <button
            type="button"
            onClick={() =>
              applyPatch(
                { enabledOnMealPlanner: !config.enabledOnMealPlanner },
                `AI Meal Planner Visitor Trial Pass banner ${
                  !config.enabledOnMealPlanner ? 'ENABLED' : 'HIDDEN'
                }.`
              )
            }
            className={`w-full px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors border ${
              config.enabledOnMealPlanner
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                : 'bg-slate-200 hover:bg-slate-300 text-slate-700 border-slate-300'
            }`}
          >
            {config.enabledOnMealPlanner ? (
              <>
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Enabled on AI Meal Planner</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>Hidden on AI Meal Planner</span>
              </>
            )}
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
          <label
            htmlFor="visitor-trial-trigger-mode"
            className="block text-xs font-mono uppercase tracking-wider text-slate-500 font-semibold"
          >
            3. Reveal Trigger Mode
          </label>
          <p className="text-xs text-slate-600">
            Choose whether the timer starts when the visitor begins scrolling down or on page load.
          </p>
          <select
            id="visitor-trial-trigger-mode"
            value={config.triggerMode}
            onChange={(e) =>
              applyPatch(
                { triggerMode: e.target.value as VisitorTrialBannerTriggerMode },
                `Updated trigger mode to "${e.target.selectedOptions[0]?.text || e.target.value}".`
              )
            }
            className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="after_scroll_delay">
              After User Starts Scrolling Down + Delay (Default)
            </option>
            <option value="after_page_load_delay">After Page Load Delay (No Scroll Needed)</option>
            <option value="immediate">Immediate on Page Load (0s)</option>
          </select>
        </div>
      </div>

      {/* Numeric Timing & Allowance Parameters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
          <label
            htmlFor="visitor-trial-delay-seconds"
            className="flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider text-slate-600 font-semibold"
          >
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Delay (Seconds)</span>
            </span>
            <span className="font-bold text-emerald-700 tabular-nums">
              {config.delayAfterScrollSeconds}s
            </span>
          </label>
          <input
            id="visitor-trial-delay-seconds"
            type="number"
            min={0}
            max={120}
            step={1}
            value={config.delayAfterScrollSeconds}
            onChange={(e) =>
              applyPatch({ delayAfterScrollSeconds: Math.max(0, Number(e.target.value) || 0) })
            }
            disabled={config.triggerMode === 'immediate'}
            className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm font-mono font-bold text-slate-900 tabular-nums disabled:opacity-50"
          />
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {[0, 3, 5, 8, 10, 15].map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={config.triggerMode === 'immediate'}
                onClick={() =>
                  applyPatch(
                    { delayAfterScrollSeconds: sec },
                    `Set Visitor Trial Pass reveal delay to ${sec} second${sec === 1 ? '' : 's'}.`
                  )
                }
                className={`px-2 py-1 rounded text-[11px] font-mono font-bold tabular-nums whitespace-nowrap cursor-pointer transition-colors ${
                  config.delayAfterScrollSeconds === sec
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            Seconds after scroll starts before showing banner (default: 5s).
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
          <label
            htmlFor="visitor-trial-scroll-px"
            className="flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider text-slate-600 font-semibold"
          >
            <span>Scroll Threshold (px)</span>
            <span className="font-bold text-slate-900 tabular-nums">{config.minScrollDownPx}px</span>
          </label>
          <input
            id="visitor-trial-scroll-px"
            type="number"
            min={1}
            max={1000}
            step={1}
            value={config.minScrollDownPx}
            onChange={(e) =>
              applyPatch({ minScrollDownPx: Math.max(1, Number(e.target.value) || 8) })
            }
            disabled={config.triggerMode !== 'after_scroll_delay'}
            className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm font-mono font-bold text-slate-900 tabular-nums disabled:opacity-50"
          />
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {[8, 40, 100, 200].map((px) => (
              <button
                key={px}
                type="button"
                disabled={config.triggerMode !== 'after_scroll_delay'}
                onClick={() =>
                  applyPatch(
                    { minScrollDownPx: px },
                    `Set downward scroll threshold to ${px}px.`
                  )
                }
                className={`px-2 py-1 rounded text-[11px] font-mono font-bold tabular-nums whitespace-nowrap cursor-pointer transition-colors ${
                  config.minScrollDownPx === px
                    ? 'bg-slate-900 text-white'
                    : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                }`}
              >
                {px}px
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            Minimum downward scroll distance required to start the delay timer.
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
          <label
            htmlFor="visitor-trial-autohide-sec"
            className="flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider text-slate-600 font-semibold"
          >
            <span>Auto-Hide After (s)</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {config.autoHideAfterSeconds === 0 ? 'Off' : `${config.autoHideAfterSeconds}s`}
            </span>
          </label>
          <input
            id="visitor-trial-autohide-sec"
            type="number"
            min={0}
            max={300}
            step={5}
            value={config.autoHideAfterSeconds}
            onChange={(e) =>
              applyPatch({ autoHideAfterSeconds: Math.max(0, Number(e.target.value) || 0) })
            }
            className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm font-mono font-bold text-slate-900 tabular-nums"
          />
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {[0, 15, 30, 60].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() =>
                  applyPatch(
                    { autoHideAfterSeconds: sec },
                    sec === 0
                      ? 'Auto-hide disabled (banner stays visible once revealed).'
                      : `Banner will auto-hide ${sec}s after appearing.`
                  )
                }
                className={`px-2 py-1 rounded text-[11px] font-mono font-bold tabular-nums whitespace-nowrap cursor-pointer transition-colors ${
                  config.autoHideAfterSeconds === sec
                    ? 'bg-slate-900 text-white'
                    : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                }`}
              >
                {sec === 0 ? 'Keep' : `${sec}s`}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            Set to 0 to keep the banner visible once revealed, or auto-hide after N seconds.
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
          <label
            htmlFor="visitor-trial-max-tries"
            className="flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider text-slate-600 font-semibold"
          >
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Max Free Tries</span>
            </span>
            <span className="font-bold text-slate-900 tabular-nums">{config.maxFreeTries}</span>
          </label>
          <input
            id="visitor-trial-max-tries"
            type="number"
            min={1}
            max={10}
            step={1}
            value={config.maxFreeTries}
            onChange={(e) =>
              applyPatch({ maxFreeTries: Math.min(10, Math.max(1, Number(e.target.value) || 3)) })
            }
            className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm font-mono font-bold text-slate-900 tabular-nums"
          />
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {[1, 2, 3, 5].map((tries) => (
              <button
                key={tries}
                type="button"
                onClick={() =>
                  applyPatch(
                    { maxFreeTries: tries },
                    `Set Unique Visitor Trial Pass allowance to ${tries} free ${
                      tries === 1 ? 'try' : 'tries'
                    }.`
                  )
                }
                className={`px-2 py-1 rounded text-[11px] font-mono font-bold tabular-nums whitespace-nowrap cursor-pointer transition-colors ${
                  config.maxFreeTries === tries
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                }`}
              >
                {tries} {tries === 1 ? 'Try' : 'Tries'}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            Free tries per unique visitor on AI Meal Scanner &amp; AI Meal Planner (default: 3).
          </p>
        </div>
      </div>
    </div>
  );
};
