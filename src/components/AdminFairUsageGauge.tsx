import React from 'react';
import { AlertTriangle, ChefHat, Flag, RefreshCw, Utensils } from 'lucide-react';
import { ResolvedUserFairUsageMetrics } from '../utils/fairUsageClient';

interface SemiDialGaugeProps {
  percent: number;
  label: string;
  valueLabel: string;
  subLabel?: string;
  size?: 'sm' | 'md';
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
}

const TONE_COLORS: Record<
  SemiDialGaugeProps['tone'],
  { arc: string; text: string; track: string; bg: string; border: string }
> = {
  emerald: {
    arc: '#059669',
    text: 'text-emerald-700',
    track: '#e2e8f0',
    bg: 'bg-emerald-50/70',
    border: 'border-emerald-200',
  },
  amber: {
    arc: '#d97706',
    text: 'text-amber-700',
    track: '#fde68a',
    bg: 'bg-amber-50/80',
    border: 'border-amber-300',
  },
  rose: {
    arc: '#e11d48',
    text: 'text-rose-700',
    track: '#fecdd3',
    bg: 'bg-rose-50',
    border: 'border-rose-300',
  },
  slate: {
    arc: '#64748b',
    text: 'text-slate-600',
    track: '#e2e8f0',
    bg: 'bg-slate-50',
    border: 'border-slate-200',
  },
};

const SemiDialGauge: React.FC<SemiDialGaugeProps> = ({
  percent,
  label,
  valueLabel,
  subLabel,
  size = 'sm',
  tone,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const palette = TONE_COLORS[tone];
  const r = size === 'md' ? 32 : 24;
  const stroke = size === 'md' ? 7 : 5.5;
  const cx = r + stroke;
  const cy = r + stroke;
  const width = (r + stroke) * 2;
  const height = r + stroke + 6;
  const circumference = Math.PI * r;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div
      className={`rounded-xl border ${palette.border} ${palette.bg} ${
        size === 'md' ? 'p-3' : 'px-2.5 py-2'
      } flex items-center gap-2.5 min-w-0`}
    >
      <div className="shrink-0 relative flex flex-col items-center justify-center">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          aria-label={`${label}: ${clamped}%`}
        >
          <path
            d={`M ${stroke} ${cy} A ${r} ${r} 0 0 1 ${width - stroke} ${cy}`}
            fill="none"
            stroke={palette.track}
            strokeWidth={stroke}
            strokeLinecap="round"
          />
          <path
            d={`M ${stroke} ${cy} A ${r} ${r} 0 0 1 ${width - stroke} ${cy}`}
            fill="none"
            stroke={palette.arc}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span
          className={`font-mono font-extrabold ${
            size === 'md' ? 'text-[11px] -mt-3.5' : 'text-[10px] -mt-3'
          } ${palette.text}`}
        >
          {clamped}%
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 truncate">
          {label}
        </div>
        <div
          className={`font-mono font-extrabold ${
            size === 'md' ? 'text-sm' : 'text-xs'
          } text-slate-900 truncate`}
        >
          {valueLabel}
        </div>
        {subLabel && (
          <div className="text-[10px] text-slate-500 font-medium truncate">{subLabel}</div>
        )}
      </div>
    </div>
  );
};

interface AdminFairUsageGaugeProps {
  metrics: ResolvedUserFairUsageMetrics;
  variant?: 'compact' | 'detailed';
}

function getToneForUsage(percent: number, warningThreshold: number): SemiDialGaugeProps['tone'] {
  if (percent >= 100) return 'rose';
  if (percent >= warningThreshold) return 'amber';
  if (percent > 0) return 'emerald';
  return 'slate';
}

export const AdminFairUsageGauge: React.FC<AdminFairUsageGaugeProps> = ({
  metrics,
  variant = 'compact',
}) => {
  const trackerTone = metrics.isUnlimited ? 'emerald' : getToneForUsage(metrics.trackerPercent, 80);
  const plannerTone = metrics.isUnlimited ? 'emerald' : getToneForUsage(metrics.plannerPercent, 67);
  const swapTone = metrics.isUnlimited ? 'emerald' : getToneForUsage(metrics.swapsPercent, 75);

  const hitFrequencyText =
    !metrics.isUnlimited && metrics.isUnregisteredVisitor && metrics.totalLimitEvents > 0
      ? `Reached visitor preview limit ${metrics.totalCapsReached}×${
          metrics.totalBlockedAttempts > 0
            ? ` (+${metrics.totalBlockedAttempts} additional ${
                metrics.totalBlockedAttempts === 1 ? 'attempt' : 'attempts'
              })`
            : ''
        }`
      : null;

  if (variant === 'compact') {
    if (metrics.isUnlimited) {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <SemiDialGauge
            percent={0}
            label="AI Meal Scanner"
            valueLabel="Unlimited Access"
            subLabel={`${metrics.trackerUsedToday} logged today · ${metrics.accessTierLabel}`}
            size="sm"
            tone="emerald"
          />
          <SemiDialGauge
            percent={0}
            label="AI Meal Planner & Trackers"
            valueLabel="Unlimited · Run & Cycle Active"
            subLabel={`${metrics.plannerUsedThisMonth} plans · ${metrics.swapsUsedThisMonth} meal changes`}
            size="sm"
            tone="emerald"
          />
        </div>
      );
    }

    return (
      <div className="space-y-1.5">
        {metrics.isFlagged && hitFrequencyText && (
          <div className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold flex flex-wrap items-center justify-between gap-1.5 shadow-2xs">
            <span className="inline-flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 shrink-0 fill-current" />
              <span>FLAGGED · {hitFrequencyText}</span>
            </span>
            <span className="text-[10px] font-mono bg-rose-800/80 px-1.5 py-0.5 rounded">
              Tracker {metrics.trackerHits}× · Planner {metrics.plannerHits}× · Changes{' '}
              {metrics.swapHits}×
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <SemiDialGauge
            percent={metrics.trackerPercent}
            label="AI Meal Scanner"
            valueLabel={
              metrics.isUnregisteredVisitor
                ? `${metrics.trackerUsedToday}/${metrics.trackerLimitPerDay} previews`
                : 'Trial Expired · Upgrade'
            }
            subLabel={
              metrics.isUnregisteredVisitor
                ? 'Register for Unlimited 7-Day Free Access'
                : 'Upgrade for Unlimited Access'
            }
            size="sm"
            tone={trackerTone}
          />
          <SemiDialGauge
            percent={metrics.plannerPercent}
            label="AI Meal Planner"
            valueLabel={
              metrics.isUnregisteredVisitor
                ? `${metrics.plannerUsedThisMonth}/${metrics.plannerLimitThisMonth} previews`
                : 'Trial Expired · Upgrade'
            }
            subLabel={
              metrics.isUnregisteredVisitor
                ? 'Register for Unlimited 7-Day Free Access'
                : 'Upgrade for Unlimited Access'
            }
            size="sm"
            tone={plannerTone}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border-2 p-4 sm:p-5 space-y-3 ${
        metrics.isFlagged
          ? 'border-rose-400 bg-rose-50/40'
          : 'border-slate-200 bg-slate-50/70'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Utensils className="w-4 h-4 text-rose-600 shrink-0" />
          <ChefHat className="w-4 h-4 text-amber-600 shrink-0" />
          <div>
            <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
              AI Meal Scanner &amp; AI Meal Planner · Access &amp; Usage Summary
            </h5>
            <p className="text-[11px] text-slate-600">
              {metrics.isUnlimited
                ? `${metrics.accessTierLabel}: Unlimited AI Meal Scanner, AI Meal Planner, meal swaps, Run Tracker & Cycle Tracker.`
                : metrics.isUnregisteredVisitor
                  ? 'Unregistered Visitor: 3 complimentary previews before registering for Unlimited 7-Day Free Access.'
                  : '7-Day Free Access ended — grant membership or Personal Training privileges for unlimited AI Meal Scanner & AI Meal Planner access.'}
            </p>
          </div>
        </div>

        {metrics.isUnlimited ? (
          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
            Unlimited Tier · All Trackers Active
          </span>
        ) : metrics.isFlagged && hitFrequencyText ? (
          <div className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>FLAGGED: {hitFrequencyText}</span>
          </div>
        ) : (
          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
            Within Limits (0 limit hits)
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <SemiDialGauge
          percent={metrics.trackerPercent}
          label="AI Meal Scanner"
          valueLabel={
            metrics.isUnlimited
              ? 'Unlimited'
              : metrics.isUnregisteredVisitor
                ? `${metrics.trackerUsedToday} / ${metrics.trackerLimitPerDay} previews`
                : 'Trial Expired'
          }
          subLabel={
            metrics.isUnlimited
              ? `${metrics.trackerUsedToday} scanned today`
              : metrics.isUnregisteredVisitor
                ? 'Register for Unlimited 7-Day Free Access'
                : 'Upgrade for Unlimited Access'
          }
          size="md"
          tone={trackerTone}
        />
        <SemiDialGauge
          percent={metrics.plannerPercent}
          label="AI Meal Planner"
          valueLabel={
            metrics.isUnlimited
              ? 'Unlimited'
              : metrics.isUnregisteredVisitor
                ? `${metrics.plannerUsedThisMonth} / ${metrics.plannerLimitThisMonth} previews`
                : 'Trial Expired'
          }
          subLabel={
            metrics.isUnlimited
              ? `${metrics.plannerUsedThisMonth} generated`
              : metrics.isUnregisteredVisitor
                ? 'Register for Unlimited 7-Day Free Access'
                : 'Upgrade for Unlimited Access'
          }
          size="md"
          tone={plannerTone}
        />
        <SemiDialGauge
          percent={metrics.swapsPercent}
          label="AI Meal Swaps"
          valueLabel={metrics.isUnlimited ? 'Unlimited' : 'Unlimited w/ Access'}
          subLabel={`${metrics.swapsUsedThisMonth} swaps logged`}
          size="md"
          tone={swapTone}
        />
      </div>

      {!metrics.isUnlimited && metrics.lastLimitHitAtIso && (
        <div className="text-[11px] font-mono text-rose-800 flex items-center gap-1.5">
          <RefreshCw className="w-3 h-3" />
          <span>
            Most recent cap event:{' '}
            {new Date(metrics.lastLimitHitAtIso).toLocaleString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>
      )}
    </div>
  );
};
