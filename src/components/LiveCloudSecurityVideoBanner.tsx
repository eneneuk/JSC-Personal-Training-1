import React from 'react';
import { Cloud, Lock, ShieldCheck, Video } from 'lucide-react';

export interface LiveCloudSecurityVideoBannerProps {
  activityType: 'running' | 'cycling';
  isRegisteredClient: boolean;
  hasTrackerAccess: boolean;
  isLiveRecordingActive?: boolean;
  clipsCount?: number;
  onJumpToLiveRecorder?: () => void;
  onOpenAuthModal?: (mode: 'signin' | 'register') => void;
}

export const LiveCloudSecurityVideoBanner: React.FC<LiveCloudSecurityVideoBannerProps> = ({
  activityType,
  isRegisteredClient,
  hasTrackerAccess,
  isLiveRecordingActive = false,
  clipsCount = 0,
  onJumpToLiveRecorder,
  onOpenAuthModal,
}) => {
  const isCycle = activityType === 'cycling';
  const sessionWord = isCycle ? 'Cycle' : 'Run';
  const sessionPlural = isCycle ? 'cycles' : 'runs';

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 shadow-xs ${
        isCycle
          ? 'border-sky-200 bg-gradient-to-r from-slate-950 via-slate-900 to-sky-950 text-white'
          : 'border-emerald-200 bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 text-white'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold uppercase tracking-wider ${
                isCycle
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                  : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Included With All Subscriptions · Major Personal Security Feature</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-[11px] font-mono font-semibold text-amber-200">
              <Cloud className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              <span>Real-Time Collett PT Cloud (Firebase)</span>
            </span>
          </div>

          <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-white flex flex-wrap items-center gap-2">
            <Video
              className={`w-5 h-5 shrink-0 ${isCycle ? 'text-sky-400' : 'text-emerald-400'}`}
            />
            <span>
              Video Record My {sessionWord} — Live Real-Time Cloud Security Feed
            </span>
          </h3>

          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            A unique safety &amp; security service exclusive to{' '}
            <strong className="text-white">JSC Personal Training</strong> subscriptions. Clients
            can record their external outdoor {sessionPlural}{' '}
            <strong className="text-white">live in real time</strong>, syncing their active camera
            feed, exact GPS route coordinates, and timestamps directly to the{' '}
            <strong className="text-white">JSC Personal Training Cloud (Firebase)</strong> so
            every outdoor workout session is securely captured and stored.
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5 text-[11px] font-mono text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  isLiveRecordingActive ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                }`}
              />
              <span>
                {isLiveRecordingActive
                  ? 'Live Session Active · Ready to Record & Sync'
                  : 'Live GPS + Real-Time Video Capture'}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-amber-300" />
              <span>Stored Securely in Firebase Cloud</span>
            </span>
            {clipsCount > 0 && (
              <span className="text-emerald-300 font-bold">
                {clipsCount} Cloud-Synced Clip{clipsCount === 1 ? '' : 's'} Attached
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasTrackerAccess && onJumpToLiveRecorder ? (
            <button
              type="button"
              onClick={onJumpToLiveRecorder}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-sm ${
                isCycle
                  ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              }`}
            >
              <Video className="w-4 h-4" />
              <span>Open Live Video {sessionWord} Recorder</span>
            </button>
          ) : (
            onOpenAuthModal && (
              <button
                type="button"
                onClick={() => onOpenAuthModal(isRegisteredClient ? 'signin' : 'register')}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {isRegisteredClient
                    ? 'Unlock With Subscription'
                    : 'Join Collett PT · Included in All Plans'}
                </span>
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
};
