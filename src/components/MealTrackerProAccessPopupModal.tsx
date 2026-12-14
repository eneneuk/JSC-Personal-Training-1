import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  ChefHat,
  Lock,
  Mail,
  RefreshCw,
  ShoppingBasket,
  Sparkles,
  UserPlus,
  Utensils,
  X,
} from 'lucide-react';
import {
  isValidEmailAddress,
  requestNewClientRegistrationEmail,
  UserAccessTier,
} from '../firebase';
import { appendAdminPotentialUserAlert } from './ClientGoalsQuestionnaireModal';
import { markRegisteredAndAcceptedTerms } from './LegalAndCookiesManager';
import { submitFreeVisitor14DayAccessRequest } from '../utils/fitnessTracker2Access';
import { setRegisteredUserCookie } from '../utils/registeredUserCookie';
import { GoogleCloudSecurityAssurance } from './GoogleCloudSecurityAssurance';

interface MealTrackerProAccessPopupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (user: User, message: string, tier?: UserAccessTier) => void;
  onRegisteredPendingConfirmation?: (email: string, displayName: string) => void;
  onSwitchToSignIn: () => void;
  onProceedToMealTrackerPro: () => void;
}

export const MealTrackerProAccessPopupModal: React.FC<
  MealTrackerProAccessPopupModalProps
> = ({
  isOpen,
  onClose,
  onRegisteredPendingConfirmation,
  onSwitchToSignIn,
}) => {
  const [step, setStep] = useState<'register_request' | 'verify_email'>('register_request');
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [requestNote, setRequestNote] = useState<string>(
    'I would like to register and request access to AI Meal Planner (7/14-day AI meal & recipe planner, dish photos, and local supermarket prices).'
  );
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const [deliveryMessage, setDeliveryMessage] = useState<string>('');
  const [providerSetupNote, setProviderSetupNote] = useState<string | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep('register_request');
      setErrorMessage(null);
      setInfoMessage(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const recordProAccessRequest = (cleanEmail: string, cleanName: string, uid?: string) => {
    submitFreeVisitor14DayAccessRequest({
      uid: uid || `pro_req_${Date.now()}`,
      email: cleanEmail,
      displayName: cleanName,
      goalNote: `[AI Meal Planner Enhanced Access Request] ${requestNote.trim() || 'Requesting enhanced meal planning & local price access.'}`,
      preferredMode: 'combined',
    });

    appendAdminPotentialUserAlert({
      id: `pro_alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      submittedAtIso: new Date().toISOString(),
      alertType: 'free_consultation',
      clientName: cleanName,
      clientEmail: cleanEmail,
      clientPhone: 'Not provided',
      localTown: 'Online · AI Meal Planner Request',
      ageBracket: 'Not specified',
      physiologyContext: 'Requested enhanced AI Meal Planner access',
      primaryGoals: ['AI Meal Planner (7/14-Day Meal Planner & Recipes)'],
      specificMilestone: 'Unlock AI Meal Planner enhanced nutrition & shopping tools',
      timeframeCommitment: 'Immediate Trial / Registration',
      preferredFormat: 'AI Meal Planner Enhanced Functionality',
      weeklySessions: 'N/A',
      preferredTimeWindows: ['Flexible'],
      startReadiness: 'Registered & requesting enhanced access',
      customGoalNote: requestNote.trim(),
      suggestedDailyCalories: 2000,
      suggestedDailyProteinGrams: 140,
      status: 'unread',
    });
  };

  const handleRegisterAndRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || cleanName.length < 2) {
      setErrorMessage('Please enter your full name so we can register your account.');
      return;
    }
    if (!isValidEmailAddress(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage(
        'Please accept the Terms & Conditions, Data Protection Policy, and Cookies Policy to register.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await requestNewClientRegistrationEmail(cleanEmail, cleanName, true);
      markRegisteredAndAcceptedTerms();
      setRegisteredUserCookie(result.email, result.displayName);
      recordProAccessRequest(result.email, result.displayName);

      setDeliveryMessage(result.message);
      setProviderSetupNote(
        result.needsEmailProviderSetup
          ? 'Add ADMIN_EMAIL_PASSWORD for admin@jscpersonaltraining.co.uk in Settings → Secrets or hosting Environment Variables so verification emails are delivered automatically.'
          : undefined
      );
      setStep('verify_email');
      setInfoMessage(
        `Verification email sent to ${result.email}! As soon as you confirm your email address and set your password, your Free 7-Day Access will be automatically approved.`
      );
      if (onRegisteredPendingConfirmation) {
        onRegisteredPendingConfirmation(result.email, result.displayName);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to send your verification email right now. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerificationEmail = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setIsSubmitting(true);
    try {
      const result = await requestNewClientRegistrationEmail(
        email.trim().toLowerCase(),
        fullName.trim() || email.trim().split('@')[0] || 'Client',
        true
      );
      setDeliveryMessage(result.message);
      setProviderSetupNote(
        result.needsEmailProviderSetup
          ? 'Add ADMIN_EMAIL_PASSWORD for admin@jscpersonaltraining.co.uk in Settings → Secrets or hosting Environment Variables so verification emails are delivered automatically.'
          : undefined
      );
      setInfoMessage(`A fresh verification email has been sent to ${result.email}.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to resend the verification email right now.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meal-tracker-pro-access-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white border-2 border-slate-900 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl my-auto">
        {/* Sticky Dark Header */}
        <div className="bg-slate-950 text-white px-5 py-4 flex items-start justify-between gap-4 border-b-2 border-amber-400 shrink-0">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>7-Day Free Access · AI Meal Scanner &amp; AI Meal Planner</span>
            </div>
            <h2
              id="meal-tracker-pro-access-modal-title"
              className="font-display text-lg sm:text-2xl font-bold uppercase tracking-tight text-white"
            >
              Request 7-Day Free Access
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close AI Meal Planner registration popup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Feature Preview Banner */}
          <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Request 7-Day Free Access below to unlock both the AI Meal Scanner and the AI Meal Planner for 7 days free — or join as a Paying Member (£12.99/month) / Personal Training Client:
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-slate-800">
              <div className="p-2.5 rounded-lg bg-white border border-amber-200 flex items-start gap-2">
                <ChefHat className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-900">7/14-Day AI Recipe Planner</div>
                  <div className="text-[11px] text-slate-600">
                    Bespoke meal plans with custom allergens &amp; macros.
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-amber-200 flex items-start gap-2">
                <Utensils className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-900">Ingredient-Matched Photos</div>
                  <div className="text-[11px] text-slate-600">
                    Visual dish previews and 1-click individual swaps.
                  </div>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-amber-200 flex items-start gap-2">
                <ShoppingBasket className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-900">Local UK Store Prices</div>
                  <div className="text-[11px] text-slate-600">
                    Cheapest local supermarkets &amp; Excel checklist export.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
              {errorMessage}
            </div>
          )}

          {infoMessage && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-medium flex items-start gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{infoMessage}</span>
            </div>
          )}

          {step === 'register_request' ? (
            <form onSubmit={handleRegisterAndRequestSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Jordan Taylor"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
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
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">Email Verification Required:</strong> We will send a system verification email to confirm this email address belongs to you. Clicking the link in your inbox lets you enter your desired password twice to finish setting up your account.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Access Request Note for Coach (AI Meal Planner)
                </label>
                <textarea
                  rows={2}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  I accept the <strong>Terms &amp; Conditions</strong>,{' '}
                  <strong>Data Protection Policy</strong>, and <strong>Cookies Policy</strong>, and
                  I request access to <strong>AI Meal Planner</strong>.
                </span>
              </label>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSwitchToSignIn();
                  }}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-950 underline cursor-pointer text-left"
                >
                  Already registered? Sign In with Email &amp; Password →
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-900 text-amber-300 border border-amber-400 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? 'Sending Verification Email...'
                      : 'Send Verification Email & Request Trial →'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs text-slate-700">
                <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                  <Mail className="w-4 h-4 text-emerald-600" />
                  <span>Check Your Email to Set Your Password</span>
                </div>
                <p>
                  We have sent a system verification email to{' '}
                  <strong className="text-slate-900">{email}</strong> and logged your{' '}
                  <strong>Free 1-Week Trial</strong> request.
                </p>
                {deliveryMessage && (
                  <p className="text-slate-600">{deliveryMessage}</p>
                )}
                <p>
                  Open the email in your inbox and click the verification link. You will then be asked to enter your desired password <strong>twice</strong> to activate your account and sign in.
                </p>
                {providerSetupNote && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                    {providerSetupNote}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleResendVerificationEmail}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Resending...' : 'Resend Verification Email'}</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>Done</span>
                </button>
              </div>
            </div>
          )}

          <GoogleCloudSecurityAssurance variant="compact" />
        </div>
      </div>
    </div>
  );
};
