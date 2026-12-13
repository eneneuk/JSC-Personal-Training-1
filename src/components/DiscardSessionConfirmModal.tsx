import React, { useEffect } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface DiscardSessionConfirmModalProps {
  isOpen: boolean;
  activityType: 'run' | 'cycle';
  mode: 'discard_live' | 'delete_saved';
  sessionTitle?: string;
  sessionMeta?: string;
  clipsCount?: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export const DiscardSessionConfirmModal: React.FC<DiscardSessionConfirmModalProps> = ({
  isOpen,
  activityType,
  mode,
  sessionTitle,
  sessionMeta,
  clipsCount = 0,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const isCycle = activityType === 'cycle';
  const activityNoun = isCycle ? 'Cycle Session' : 'Run Session';
  const actionVerb = mode === 'discard_live' ? 'Discard' : 'Permanently Delete';
  const headingText =
    mode === 'discard_live'
      ? `Discard Active ${activityNoun}?`
      : `Delete Saved ${activityNoun} Card?`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="discard-session-confirm-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border-2 border-rose-500/80 bg-white shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-slate-950 text-white px-5 py-4 flex items-start justify-between gap-3 border-b border-rose-500/30">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-400 shrink-0 mt-0.5">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <span className="block text-[10px] font-mono uppercase tracking-wider font-bold text-rose-400">
                Permanent Data Removal Warning
              </span>
              <h3
                id="discard-session-confirm-title"
                className="font-display text-lg font-bold uppercase tracking-tight text-white"
              >
                {headingText}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel and keep session"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {(sessionTitle || sessionMeta) && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              {sessionTitle && (
                <p className="text-xs font-bold text-slate-900 truncate">{sessionTitle}</p>
              )}
              {sessionMeta && (
                <p className="text-[11px] font-mono text-slate-600 mt-0.5">{sessionMeta}</p>
              )}
            </div>
          )}

          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            Are you sure you want to permanently {mode === 'discard_live' ? 'discard' : 'delete'}{' '}
            this {isCycle ? 'cycle' : 'run'} session card?{' '}
            <strong className="text-rose-700">This action cannot be undone.</strong>
          </p>

          <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 space-y-1.5 text-xs text-rose-950">
            <p className="font-bold text-[11px] font-mono uppercase tracking-wider text-rose-800">
              All associated session data will be permanently removed:
            </p>
            <ul className="list-disc pl-4 space-y-1 text-[11px] text-rose-900">
              <li>Captured GPS coordinates, route trace &amp; comparison splits</li>
              <li>
                Duration, distance, {isCycle ? 'estimated wattage / power' : 'pace'}, elevation &amp;
                calorie metrics
              </li>
              <li>Real-time weather snapshot &amp; custom session notes</li>
              <li>
                {clipsCount > 0
                  ? `${clipsCount} attached video/photo clip${clipsCount === 1 ? '' : 's'} stored for this session`
                  : 'Any attached live camera clips & media blobs'}
              </li>
              {mode === 'delete_saved' && (
                <li>Linked Workout Diary entry &amp; historical route analytics log</li>
              )}
            </ul>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer transition-colors"
            >
              Cancel &amp; Keep Session
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Yes, {actionVerb} All Data</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
