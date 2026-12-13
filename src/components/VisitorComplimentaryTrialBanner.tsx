import React from 'react';
import { ArrowRight, Camera, ChefHat, Sparkles } from 'lucide-react';

interface VisitorComplimentaryTrialBannerProps {
  toolName: 'AI Meal Scanner' | 'AI Meal Planner';
  actionUnitSingular: string;
  actionUnitPlural: string;
  usedCount: number;
  maxTries: number;
  isViewingFinalResult?: boolean;
  onRequestSevenDayAccess: () => void;
  onJoinAsMember?: () => void;
  onSwitchToOtherTool?: () => void;
  otherToolName?: 'AI Meal Scanner' | 'AI Meal Planner';
}

export const VisitorComplimentaryTrialBanner: React.FC<VisitorComplimentaryTrialBannerProps> = ({
  toolName,
  actionUnitSingular,
  actionUnitPlural,
  usedCount,
  maxTries,
  isViewingFinalResult = false,
  onRequestSevenDayAccess,
  onJoinAsMember,
  onSwitchToOtherTool,
  otherToolName,
}) => {
  const safeMax = Math.max(1, maxTries);
  const clampedUsed = Math.min(safeMax, Math.max(0, usedCount));
  const remaining = Math.max(0, safeMax - clampedUsed);
  const isFinalTryActive = remaining === 0 && isViewingFinalResult;
  const isLastTryLeft = remaining === 1;

  const ToolIcon = toolName === 'AI Meal Scanner' ? Camera : ChefHat;

  return (
    <section
      aria-label={`${toolName} complimentary visitor preview`}
      className={`mb-6 rounded-2xl border transition-colors ${
        isFinalTryActive
          ? 'bg-amber-50/70 border-amber-300'
          : 'bg-white border-slate-200'
      }`}
    >
      <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        {/* Left: Clear editorial invitation & explanation */}
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500">
            <ToolIcon
              className={`w-3.5 h-3.5 shrink-0 ${
                isFinalTryActive ? 'text-amber-700' : 'text-rose-600'
              }`}
            />
            <span className={isFinalTryActive ? 'text-amber-900' : 'text-rose-700'}>
              {isFinalTryActive
                ? 'Final Complimentary Try Active'
                : 'Complimentary Visitor Preview'}
            </span>
            <span aria-hidden="true">·</span>
            <span>No Account Required</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-slate-700">
              {remaining} of {safeMax} free {remaining === 1 ? actionUnitSingular : actionUnitPlural}{' '}
              left
            </span>
          </div>

          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-snug">
            {isFinalTryActive ? (
              <>
                You&apos;ve enjoyed all {safeMax} complimentary {toolName} tries — explore your
                result below
              </>
            ) : clampedUsed === 0 ? (
              <>
                Try the {toolName} Free — {safeMax} Complimentary {actionUnitPlural} Included
              </>
            ) : isLastTryLeft ? (
              <>
                1 Complimentary {toolName} Try Remaining — Make It Count
              </>
            ) : (
              <>
                Keep Exploring — {remaining} of {safeMax} Complimentary {toolName} Tries Remaining
              </>
            )}
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {isFinalTryActive ? (
              <>
                Take your time reviewing everything generated below. Ready to keep using the{' '}
                <strong className="text-slate-900">{toolName}</strong> and unlock full Fitness Hub
                saving? Request a minimum of{' '}
                <strong className="text-slate-900">7-Day Free Access</strong> or{' '}
                <strong className="text-slate-900">join as a member</strong> (£12.99/month or
                Personal Training).
              </>
            ) : (
              <>
                Experience the full <strong className="text-slate-900">{toolName}</strong> up to{' '}
                <strong className="text-slate-900">{safeMax} times</strong> right now with zero
                sign-up. Once you&apos;ve used your {safeMax} complimentary {actionUnitPlural},
                simply request a minimum of{' '}
                <strong className="text-slate-900">7-Day Free Access</strong> or{' '}
                <strong className="text-slate-900">join as a member</strong> to continue.
              </>
            )}
          </p>
        </div>

        {/* Right: Clean 3-segment visual progress meter + discreet next-step actions */}
        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3.5 shrink-0 lg:min-w-[270px]">
          {/* 3-Step Segmented Allowance Meter */}
          <div className="w-full lg:w-[270px] space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 tabular-nums">
              <span>Complimentary allowance</span>
              <span
                className={`font-bold ${
                  remaining === 0
                    ? 'text-amber-800'
                    : remaining === 1
                      ? 'text-rose-700'
                      : 'text-emerald-700'
                }`}
              >
                {clampedUsed} / {safeMax} used
              </span>
            </div>
            <div
              className="grid gap-1.5"
              style={{ gridTemplateColumns: `repeat(${safeMax}, minmax(0, 1fr))` }}
              role="progressbar"
              aria-valuenow={clampedUsed}
              aria-valuemin={0}
              aria-valuemax={safeMax}
              aria-label={`${clampedUsed} of ${safeMax} complimentary ${toolName} tries used`}
            >
              {Array.from({ length: safeMax }).map((_, index) => {
                const isUsed = index < clampedUsed;
                return (
                  <div
                    key={index}
                    className={`h-2 rounded-full transition-colors ${
                      isUsed
                        ? isFinalTryActive
                          ? 'bg-amber-500'
                          : 'bg-slate-900'
                        : 'bg-emerald-500/25 border border-emerald-500/40'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <button
              type="button"
              onClick={onRequestSevenDayAccess}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isFinalTryActive
                  ? 'bg-slate-900 hover:bg-slate-800 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>Request 7-Day Free Access</span>
            </button>
            {onJoinAsMember && (
              <button
                type="button"
                onClick={onJoinAsMember}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Join as Member
              </button>
            )}
            {onSwitchToOtherTool && otherToolName && (
              <button
                type="button"
                onClick={onSwitchToOtherTool}
                className="text-xs font-semibold text-slate-600 hover:text-rose-700 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer px-1 py-1"
              >
                <span>Also try {otherToolName}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
