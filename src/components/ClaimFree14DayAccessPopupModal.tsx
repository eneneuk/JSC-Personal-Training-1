import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Camera,
  Check,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  isValidEmailAddress,
  requestNewClientRegistrationEmail,
  UserAccessTier,
} from '../firebase';
import {
  saveFitnessTracker2Mode,
  submitFreeVisitor14DayAccessRequest,
} from '../utils/fitnessTracker2Access';
import { setRegisteredUserCookie } from '../utils/registeredUserCookie';
import { triggerMacroGoalQuestionnaire } from '../utils/clientGoalMacroProfile';
import { GoogleCloudSecurityAssurance } from './GoogleCloudSecurityAssurance';

interface ClaimFree14DayAccessPopupModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  isRecognisedByCookie: boolean;
  recognisedUserEmail?: string;
  recognisedUserName?: string;
  onAuthSuccess?: (user: User, message: string, tier?: UserAccessTier) => void;
  onOpenAuthModal?: () => void;
}

export const ClaimFree14DayAccessPopupModal: React.FC<
  ClaimFree14DayAccessPopupModalProps
> = ({
  isOpen,
  onClose,
  currentUser,
  isRecognisedByCookie,
  recognisedUserEmail,
  recognisedUserName,
  onAuthSuccess,
  onOpenAuthModal,
}) => {
  const [regName, setRegName] = useState<string>(() => {
    const clean = (recognisedUserName || '').trim();
    if (
      !clean ||
      clean === 'Coach Craig Collett (Trainer Admin)' ||
      clean === 'Coach Craig Collett' ||
      clean === 'Jake Collett (Admin)' ||
      clean === 'Jake Collett' ||
      clean === 'Registered Member' ||
      clean === 'Free User'
    ) {
      return '';
    }
    return clean;
  });
  const [regEmail, setRegEmail] = useState<string>(
    recognisedUserEmail &&
      recognisedUserEmail !== 'free.user@collettpt.co.uk' &&
      recognisedUserEmail.toLowerCase() !== 'jsc.pt.performance@gmail.com'
      ? recognisedUserEmail
      : ''
  );
  const [regGoalNote, setRegGoalNote] = useState<string>(
    'I would like to request access for a Free 1-Week Trial (7 days) of the AI Meal Scanner, AI Meal Planner, Run Tracker & Cycle Tracker.'
  );
  const [regError, setRegError] = useState<string | null>(null);
  const [regSuccessNotice, setRegSuccessNotice] = useState<string | null>(null);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegSuccessNotice(null);

    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanName =
      regName.trim() || cleanEmail.split('@')[0] || 'Registered Visitor';

    if (!isValidEmailAddress(cleanEmail)) {
      setRegError(
        'Please enter a valid email address to request access for your Free 1-Week Trial.'
      );
      return;
    }

    setIsSubmittingRequest(true);
    try {
      let verificationEmailSent = false;
      try {
        await requestNewClientRegistrationEmail(cleanEmail, cleanName, true);
        verificationEmailSent = true;
      } catch {
        // Account may already exist; still record visitor cookie and trial request
      }
      setRegisteredUserCookie(cleanEmail, cleanName);

      const isAlreadyConfirmedUser = Boolean(
        currentUser?.emailVerified &&
          (currentUser.email || '').trim().toLowerCase() === cleanEmail
      );
      const reqRecord = submitFreeVisitor14DayAccessRequest({
        uid: currentUser?.uid || `free_vis_${Date.now()}`,
        email: cleanEmail,
        displayName: cleanName,
        goalNote: regGoalNote.trim() || 'Requesting access for a Free 1-Week Trial (7 days).',
        preferredMode: 'combined',
        emailConfirmed: isAlreadyConfirmedUser,
      });

      saveFitnessTracker2Mode('combined');
      setRegSuccessNotice(
        reqRecord.status === 'approved'
          ? `Your Free 7-Day Access for ${reqRecord.email} has been automatically approved! Your 7-day trial is unlocked now.`
          : verificationEmailSent
            ? `A verification email has been sent to ${reqRecord.email}. As soon as you confirm your email address and set your password, your Free 7-Day Access will be automatically approved!`
            : `Your Free 7-Day Access request for ${reqRecord.email} has been recorded. Confirm your registered email address to unlock your 7-day trial automatically!`
      );

      void onAuthSuccess;

      triggerMacroGoalQuestionnaire({
        triggerSource: 'registration',
        clientName: cleanName,
        clientEmail: cleanEmail,
      });
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="claim-14-day-access-popup-title"
    >
      <div className="relative w-full max-w-4xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] overflow-y-auto">
        {/* Top Modal Header Bar */}
        <div className="bg-slate-900 text-white px-5 sm:px-7 py-4 flex items-center justify-between gap-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-mono uppercase tracking-wider font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Free 1-Week Trial · Request Access</span>
            </span>
            <span className="text-xs text-slate-300 hidden sm:inline">
              Request Access for a Free 1-Week Trial (7 Days)
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close Free 1-Week Trial popup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-7">
          {regSuccessNotice && (
            <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm">
              <div className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{regSuccessNotice}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 7 Columns: Request Access for a Free 1-Week Trial Form */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-4"
            >
              <div className="border-b border-slate-200 pb-3.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 mb-1">
                  <UserPlus className="w-4 h-4" />
                  <span>Free 1-Week Trial Request</span>
                </div>
                <h2
                  id="claim-14-day-access-popup-title"
                  className="text-lg sm:text-xl font-bold text-slate-900"
                >
                  Request Access for a Free 1-Week Trial
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Enter your details below to request a{' '}
                  <strong className="text-slate-900">Free 1-Week Trial (7 days)</strong> of the AI
                  Meal Scanner, AI Meal Planner, Run Tracker &amp; Cycle Tracker. Once approved by
                  Jake Collett, your 7-day trial unlocks automatically.
                </p>
              </div>

              {regError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                  {regError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Jordan Taylor"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g., jordan@example.co.uk"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">Email Verification:</strong> New clients receive a system verification email to confirm ownership of their email address and set their desired password twice.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Training Goal / Note for Trainer Admin
                </label>
                <textarea
                  rows={2}
                  value={regGoalNote}
                  onChange={(e) => setRegGoalNote(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="text-xs text-slate-500">
                  {isRecognisedByCookie
                    ? `Recognised visitor (${recognisedUserEmail || 'active'}).`
                    : 'Submitting requests your Free 1-Week Trial and notifies the Trainer Admin.'}
                </div>
                <button
                  type="submit"
                  disabled={isSubmittingRequest}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>
                    {isSubmittingRequest
                      ? 'Submitting Request...'
                      : 'Request Free 1-Week Trial'}
                  </span>
                </button>
              </div>
            </form>

            {/* Right 5 Columns: Access Tier Breakdown & Quick Role Preview */}
            <div className="lg:col-span-5 space-y-4">
              <div className="border border-slate-200 rounded-2xl p-5 bg-slate-50 space-y-3.5">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  How Free 1-Week Trial Access Works
                </h3>
                <ul className="space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center shrink-0 mt-0.5">
                      7d
                    </span>
                    <div>
                      <strong className="text-slate-900">
                        New Users (Free 1-Week Trial, Optional £12.99/Month After):
                      </strong>{' '}
                      Request access for a complimentary 7-day trial to explore the AI Meal
                      Scanner, AI Meal Planner, Run Tracker, and Cycle Tracker — with no obligation.
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center shrink-0 mt-0.5">
                      ✓
                    </span>
                    <div>
                      <strong className="text-slate-900">Active PT Clients (Included):</strong>{' '}
                      Automatically unlocked for Paid Clients with active session bookings or
                      Member Login.
                    </div>
                  </li>
                </ul>

                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">
                    Already Have an Account?
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuthModal?.();
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Sign In to Your Account
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-2xl p-4 bg-white space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Camera className="w-4 h-4 text-emerald-600" />
                  <span>Strict Camera Privacy Guarantee</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Camera access is <strong>never</strong> requested automatically. Camera
                  permissions are only requested if you explicitly click{' '}
                  <strong>&ldquo;Use Camera to Photograph Meal&rdquo;</strong> inside the AI Meal
                  Scanner.
                </p>
              </div>

              <GoogleCloudSecurityAssurance variant="compact" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
