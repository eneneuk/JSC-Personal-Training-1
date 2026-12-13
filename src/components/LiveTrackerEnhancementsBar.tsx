import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Gauge,
  Smartphone,
  Target,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';

export interface LiveTrackerEnhancementsBarProps {
  activityType: 'running' | 'cycling';
  isActiveTracking: boolean;
  liveDistanceMeters: number;
  liveSpeedKmh: number;
  elapsedSeconds: number;
  recordedClipsCount: number;
  onOpenProfileVault?: () => void;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

function playSplitChimeAndSpeak(kmCompleted: number, speedKmh: number, activityType: 'running' | 'cycling'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.38);
    }
  } catch {
    // ignore audio context block
  }

  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(
        `Kilometre ${kmCompleted} complete. ${activityType === 'cycling' ? 'Ride' : 'Run'} speed ${speedKmh.toFixed(1)} kilometres per hour.`
      );
      utter.rate = 1.04;
      window.speechSynthesis.speak(utter);
    }
  } catch {
    // ignore speech synthesis block
  }
}

export const LiveTrackerEnhancementsBar: React.FC<LiveTrackerEnhancementsBarProps> = ({
  activityType,
  isActiveTracking,
  liveDistanceMeters,
  liveSpeedKmh,
  elapsedSeconds,
  recordedClipsCount,
  onOpenProfileVault,
}) => {
  const [targetSpeedKmh, setTargetSpeedKmh] = useState<number>(() =>
    activityType === 'cycling' ? 25.0 : 11.0
  );
  const [audioSplitsEnabled, setAudioSplitsEnabled] = useState<boolean>(true);
  const [wakeLockEnabled, setWakeLockEnabled] = useState<boolean>(false);
  const [lastKmBanner, setLastKmBanner] = useState<string | null>(null);

  const wakeSentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const lastAnnouncedKmRef = useRef<number>(Math.floor(liveDistanceMeters / 1000));

  // Screen Wake Lock for mobile armband / handlebar visibility
  useEffect(() => {
    let cancelled = false;
    const releaseWake = async () => {
      if (wakeSentinelRef.current) {
        try {
          await wakeSentinelRef.current.release();
        } catch {
          // ignore
        }
        wakeSentinelRef.current = null;
      }
    };

    if (wakeLockEnabled && isActiveTracking) {
      const navWithWake = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (navWithWake.wakeLock?.request) {
        void navWithWake.wakeLock
          .request('screen')
          .then((sentinel) => {
            if (cancelled) {
              void sentinel.release();
            } else {
              wakeSentinelRef.current = sentinel;
            }
          })
          .catch(() => {
            // graceful fallback on browsers without wakeLock permission
          });
      }
    } else {
      void releaseWake();
    }

    return () => {
      cancelled = true;
      void releaseWake();
    };
  }, [wakeLockEnabled, isActiveTracking]);

  // Automatic 1km Split Detection + Audio/Visual Alert
  useEffect(() => {
    const completedKm = Math.floor(liveDistanceMeters / 1000);
    if (!isActiveTracking) {
      lastAnnouncedKmRef.current = completedKm;
      return;
    }
    if (completedKm > lastAnnouncedKmRef.current && completedKm >= 1) {
      lastAnnouncedKmRef.current = completedKm;
      setLastKmBanner(
        `1km Split #${completedKm} Reached · ${liveSpeedKmh.toFixed(1)} km/h`
      );
      if (audioSplitsEnabled) {
        playSplitChimeAndSpeak(completedKm, liveSpeedKmh, activityType);
      }
    }
  }, [liveDistanceMeters, liveSpeedKmh, isActiveTracking, audioSplitsEnabled, activityType]);

  // Ghost Pacer Distance & Speed Delta
  const ghostDistanceMeters = Math.round((targetSpeedKmh / 3.6) * Math.max(0, elapsedSeconds));
  const deltaMeters = Math.round(liveDistanceMeters - ghostDistanceMeters);
  const speedDeltaKmh = Number((liveSpeedKmh - targetSpeedKmh).toFixed(1));
  const isAhead = deltaMeters >= 0;

  const pacerPct = Math.max(
    12,
    Math.min(92, Math.round(50 + Math.max(-38, Math.min(38, (deltaMeters / 250) * 38))))
  );

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/95 p-3 text-white space-y-2.5">
      {/* Row 1: Ghost Pacer vs Target Speed */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-amber-300 font-bold">
            <Target className="w-3.5 h-3.5" />
            <span>Ghost Pacer Target:</span>
          </span>
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-950 border border-slate-700 px-1.5 py-0.5 font-mono tabular-nums">
            <button
              type="button"
              onClick={() =>
                setTargetSpeedKmh((s) =>
                  Number(Math.max(activityType === 'cycling' ? 10 : 4, s - 0.5).toFixed(1))
                )
              }
              className="px-1.5 py-0.5 rounded hover:bg-slate-800 text-slate-300 font-bold cursor-pointer"
              aria-label="Decrease target speed"
            >
              -
            </button>
            <span className="px-1.5 font-bold text-white">{targetSpeedKmh.toFixed(1)} km/h</span>
            <button
              type="button"
              onClick={() =>
                setTargetSpeedKmh((s) =>
                  Number(Math.min(activityType === 'cycling' ? 65 : 26, s + 0.5).toFixed(1))
                )
              }
              className="px-1.5 py-0.5 rounded hover:bg-slate-800 text-slate-300 font-bold cursor-pointer"
              aria-label="Increase target speed"
            >
              +
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
          <Gauge className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span
            className={`px-2 py-0.5 rounded font-bold ${
              isAhead
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            }`}
          >
            {isAhead ? 'AHEAD' : 'BEHIND'} {deltaMeters >= 0 ? `+${deltaMeters}m` : `${deltaMeters}m`} (
            {speedDeltaKmh >= 0 ? `+${speedDeltaKmh}` : speedDeltaKmh} km/h)
          </span>
        </div>
      </div>

      {/* Visual Ghost vs Athlete Comparison Track */}
      <svg
        viewBox="0 0 100 8"
        preserveAspectRatio="none"
        className="w-full h-2 rounded bg-slate-950 overflow-hidden block"
        aria-hidden="true"
      >
        <line x1="50" y1="0" x2="50" y2="8" stroke="#64748b" strokeWidth="0.8" />
        <rect
          x="0"
          y="1.5"
          width={pacerPct}
          height="5"
          rx="2"
          className={isAhead ? 'fill-emerald-400' : 'fill-amber-400'}
        />
      </svg>

      {/* Row 2: Mobile Cockpit Controls (1km Audio Splits, Screen Wake Lock, Profile Vault Link) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAudioSplitsEnabled((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              audioSplitsEnabled
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                : 'bg-slate-950 border-slate-700 text-slate-400'
            }`}
            title="Announce each 1km split and speed aloud during your run or ride"
          >
            {audioSplitsEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>1km Voice Splits: {audioSplitsEnabled ? 'On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => setWakeLockEnabled((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              wakeLockEnabled
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                : 'bg-slate-950 border-slate-700 text-slate-400'
            }`}
            title="Keep your mobile screen awake on a handlebar or armband during live tracking"
          >
            <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            <span>Keep Screen Awake: {wakeLockEnabled ? 'Active' : 'Off'}</span>
          </button>
        </div>

        {onOpenProfileVault && (
          <button
            type="button"
            onClick={() => {
              try {
                window.sessionStorage.setItem('jsc_open_profile_run_ride_vault', '1');
              } catch {
                // ignore
              }
              onOpenProfileVault();
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>
              Profile Vault {recordedClipsCount > 0 ? `(${recordedClipsCount} clips)` : ''}
            </span>
            <ArrowRight className="w-3 h-3" />
          </button>
        )}
      </div>

      {lastKmBanner && (
        <div className="px-3 py-1.5 rounded-lg bg-emerald-950 border border-emerald-700 text-emerald-200 font-mono text-[11px] flex items-center justify-between">
          <span>{lastKmBanner}</span>
          <button
            type="button"
            onClick={() => setLastKmBanner(null)}
            className="text-emerald-400 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
};
