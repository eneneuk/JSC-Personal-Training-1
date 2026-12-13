import React from 'react';
import { ArrowLeft, Check, Cookie, FileText, Lock, ShieldCheck } from 'lucide-react';

export type LegalPageKey = 'terms-and-conditions' | 'data-protection' | 'cookies-policy';

export const COOKIE_CONSENT_STORAGE_KEY = 'collett_cookie_consent_14d_v1';
export const REGISTERED_TERMS_ACCEPTED_STORAGE_KEY = 'collett_registered_terms_accepted_v1';
export const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function hasRegisteredAndAcceptedTerms(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem(REGISTERED_TERMS_ACCEPTED_STORAGE_KEY) === 'true') {
      return true;
    }
    if (typeof document !== 'undefined' && document.cookie.includes('collett_terms_accepted=1')) {
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

export function markRegisteredAndAcceptedTerms(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REGISTERED_TERMS_ACCEPTED_STORAGE_KEY, 'true');
    window.localStorage.setItem(
      COOKIE_CONSENT_STORAGE_KEY,
      JSON.stringify({ acceptedAtMs: Date.now(), permanentViaRegistration: true })
    );
    if (typeof document !== 'undefined') {
      document.cookie = 'collett_terms_accepted=1; max-age=31536000; path=/; SameSite=Lax';
    }
  } catch {
    // ignore storage errors
  }
}

export function recordCookieConsentFor14Days(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      COOKIE_CONSENT_STORAGE_KEY,
      JSON.stringify({ acceptedAtMs: Date.now() })
    );
    if (typeof document !== 'undefined') {
      document.cookie = 'collett_cookie_consent_14d=1; max-age=1209600; path=/; SameSite=Lax';
    }
  } catch {
    // ignore storage errors
  }
}

export function shouldShowAcceptCookiesPopup(params: {
  isRegisteredClient: boolean;
  isRecognisedByCookie: boolean;
  isTrainerAdmin: boolean;
}): boolean {
  if (typeof window === 'undefined') return false;
  if (
    params.isTrainerAdmin ||
    params.isRegisteredClient ||
    params.isRecognisedByCookie ||
    hasRegisteredAndAcceptedTerms()
  ) {
    return false;
  }

  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { acceptedAtMs?: number; permanentViaRegistration?: boolean };
    if (parsed.permanentViaRegistration) return false;
    if (typeof parsed.acceptedAtMs !== 'number') return true;
    const elapsed = Date.now() - parsed.acceptedAtMs;
    return elapsed >= FOURTEEN_DAYS_MS;
  } catch {
    return true;
  }
}

interface LegalPolicyPageViewProps {
  activeLegalPage: LegalPageKey;
  onSelectLegalPage: (page: LegalPageKey) => void;
  onBackToHome: () => void;
}

export const LegalPolicyPageView: React.FC<LegalPolicyPageViewProps> = ({
  activeLegalPage,
  onSelectLegalPage,
  onBackToHome,
}) => {
  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Top Bar: Back Button & Policy Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-950 cursor-pointer self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Homepage</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {activeLegalPage !== 'terms-and-conditions' && (
            <button
              type="button"
              onClick={() => onSelectLegalPage('terms-and-conditions')}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Terms &amp; Conditions</span>
            </button>
          )}
          {activeLegalPage !== 'data-protection' && (
            <button
              type="button"
              onClick={() => onSelectLegalPage('data-protection')}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Data Protection</span>
            </button>
          )}
          {activeLegalPage !== 'cookies-policy' && (
            <button
              type="button"
              onClick={() => onSelectLegalPage('cookies-policy')}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <Cookie className="w-3.5 h-3.5" />
              <span>Cookies Policy</span>
            </button>
          )}
        </div>
      </div>

      {/* Policy Document Container */}
      {activeLegalPage === 'terms-and-conditions' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-6 shadow-xs">
          <div className="space-y-2 border-b border-slate-100 pb-5">
            <p className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
              JSC PT &amp; Performance
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
              Terms &amp; Conditions
            </h1>
            <p className="text-xs text-slate-500">
              Last Updated: {new Date().getFullYear()} · Studio Address: 10 Park Road, Raunds,
              Northamptonshire NN9 6JL · Tel: 07425 252 351
            </p>
          </div>

          <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                1. Introduction &amp; Agreement to Terms
              </h2>
              <p>
                These Terms &amp; Conditions govern your use of the JSC PT &amp; Performance
                website, digital fitness and nutrition tracking platform, and in-person coaching
                services located at 10 Park Road, Raunds NN9 6JL. By registering a client account,
                booking a consultation or training session, or subscribing to the AI Meal Planner,
                you agree to be bound by these Terms &amp; Conditions.
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                2. Consultations, Group Sessions &amp; Booking Policy
              </h2>
              <p>
                All new clients are required to complete a goals discovery questionnaire and/or
                attend a complimentary 30 minute consultation prior to booking paid training
                sessions. Group coaching sessions are strictly capped at a maximum of 6 participants
                per class to ensure safe supervision and individual coaching feedback.
              </p>
              <p>
                Session bookings must be made in advance via the Interactive Booking Diary by
                registered members. Please provide at least 24 hours&apos; notice if you need to
                reschedule or cancel a booked training slot. Cancellations made with less than 24
                hours&apos; notice may result in the session credit or deposit being forfeited.
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                3. AI Meal Planner &amp; Free 1-Week Trial Subscription
              </h2>
              <p>
                New clients may request access for a Free 1-Week Trial (7 days) to explore the AI
                Meal Planner, daily food intake tracker, and GPS Run &amp; Cycle Trackers. After
                your 7-day trial window, you can upgrade to unlimited access at £12.99 per month or
                receive unlimited access included with active Personal Training coaching. You may
                cancel a subscription at any time by contacting Jake Collett or via your account
                profile.
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                4. Health, Medical Readiness &amp; Studio Conduct
              </h2>
              <p>
                You confirm that you are physically fit to participate in resistance, cardiovascular,
                and mobility training, and that you will disclose any relevant medical conditions,
                injuries, or medications prior to commencing training. Nutritional macro and calorie
                targets provided in the AI Meal Scanner are for general educational and fitness
                guidance and do not constitute clinical medical advice.
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                5. Limitation of Liability &amp; Governing Law
              </h2>
              <p>
                JSC PT &amp; Performance maintains full professional indemnity and public liability
                insurance as a qualified Level 2 Gym Instructor and Level 3 Personal Trainer. Nothing
                in these terms excludes liability for death or personal injury caused by negligence.
                These Terms &amp; Conditions are governed by the laws of England and Wales.
              </p>
            </div>
          </div>
        </article>
      )}

      {activeLegalPage === 'data-protection' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-6 shadow-xs">
          <div className="space-y-2 border-b border-slate-100 pb-5">
            <p className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
              UK GDPR &amp; Data Protection Act 2018 Compliance
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
              Data Protection &amp; Privacy Policy
            </h1>
            <p className="text-xs text-slate-500">
              Last Updated: {new Date().getFullYear()} · Data Controller: JSC PT &amp; Performance,
              10 Park Road, Raunds NN9 6JL
            </p>
          </div>

          <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                1. Data Controller &amp; Overview
              </h2>
              <p>
                JSC PT &amp; Performance (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;us&rdquo;) is
                committed to protecting your personal information in accordance with the UK General
                Data Protection Regulation (UK GDPR) and the Data Protection Act 2018. This policy
                explains what data we collect, how we use and safeguard it, and your statutory
                rights.
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                2. Personal Data We Collect
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Identity &amp; Contact Data:</strong> Your name, email address, and phone
                  number submitted when registering an account, booking a consultation, or
                  completing the &ldquo;What Are Your Goals&rdquo; questionnaire.
                </li>
                <li>
                  <strong>Training, Nutrition &amp; Goal Data:</strong> Workout logs, exercise
                  weights/reps, bodyweight and waist measurements, daily food intake logs, meal
                  photos, and calorie/macro targets.
                </li>
                <li>
                  <strong>Subscription &amp; Mandate Verification Data:</strong> Masked bank account
                  verification records used strictly to administer the 14-day AI Meal Planner trial
                  and prevent duplicate trial claims.
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                3. How We Use &amp; Share Your Data
              </h2>
              <p>
                Your information is used solely to deliver personalised coaching, manage studio
                session bookings, calculate macro and calorie guidance, and alert Jake
                Collett to new client enquiries. Your personal meal logs remain private by default
                unless you explicitly click &ldquo;Share Meals&rdquo; to share a meal with the
                member network. We never sell or rent your personal data to third parties.
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                4. Google Cloud Data Security, Retention &amp; Your Rights
              </h2>
              <p>
                In light of global cybersecurity threats, all user account credentials, bookings,
                fitness logs, and nutrition records are stored and protected on{' '}
                <strong>Google Cloud</strong> — one of the world&apos;s most secure enterprise cloud
                data platforms. All data is encrypted in transit (HTTPS/TLS) and encrypted at rest,
                safeguarded by strict per-user access controls, verified email authentication, and
                Google Cloud&apos;s continuous global network and threat defence.
              </p>
              <p>
                Under the UK GDPR, you have the right to request access to, rectification of, or
                erasure of your personal data at any time by contacting us at 10 Park Road, Raunds
                NN9 6JL or calling 07425 252 351.
              </p>
            </div>
          </div>
        </article>
      )}

      {activeLegalPage === 'cookies-policy' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-6 shadow-xs">
          <div className="space-y-2 border-b border-slate-100 pb-5">
            <p className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
              Privacy &amp; Electronic Communications Regulations (PECR)
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
              Cookies Policy
            </h1>
            <p className="text-xs text-slate-500">
              Last Updated: {new Date().getFullYear()} · JSC PT &amp; Performance Studio, 10 Park
              Road, Raunds NN9 6JL
            </p>
          </div>

          <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                1. What Are Cookies &amp; Local Storage?
              </h2>
              <p>
                Cookies and browser local storage are small text files stored on your device when you
                visit our website. They help us remember your login session, recognise whether you
                are a registered studio member, cache your workout and meal logs for offline studio
                use, and remember your cookie consent preferences.
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                2. Types of Cookies We Use
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Essential Authentication &amp; Member Recognition Cookies:</strong> Used to
                  keep you signed in securely and recognise registered clients so introductory
                  visitor prompts are automatically hidden.
                </li>
                <li>
                  <strong>14-Day Visitor Cookie Consent Preference:</strong> For new and
                  unregistered visitors, your cookie consent choice is stored for 14 days, after
                  which we will re-confirm your preference until you register an account and accept
                  our Terms &amp; Conditions.
                </li>
                <li>
                  <strong>Registered Terms &amp; Conditions Cookie:</strong> Once you register an
                  account and accept our Terms &amp; Conditions, we store a permanent preference
                  token so you are no longer prompted by the 14-day cookie banner.
                </li>
                <li>
                  <strong>Offline Studio Persistence Storage:</strong> Caches your training diary
                  and workout logs locally so the app remains responsive inside the studio even if
                  mobile signal drops.
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                3. Managing or Clearing Your Cookies
              </h2>
              <p>
                You can clear your browser cookies at any time through your browser settings. Please
                note that disabling essential cookies may prevent you from staying signed in or
                booking training sessions.
              </p>
            </div>
          </div>
        </article>
      )}
    </section>
  );
};

interface AcceptCookiesPopupBannerProps {
  isOpen: boolean;
  onAcceptCookies: () => void;
  onOpenLegalPage: (page: LegalPageKey) => void;
  onOpenRegisterModal: () => void;
}

export const AcceptCookiesPopupBanner: React.FC<AcceptCookiesPopupBannerProps> = ({
  isOpen,
  onAcceptCookies,
  onOpenLegalPage,
  onOpenRegisterModal,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="region"
      aria-label="Cookie consent notice"
      className="fixed bottom-4 left-4 right-4 z-50 max-w-4xl mx-auto pointer-events-auto"
    >
      <div className="rounded-2xl bg-slate-900 text-white border-2 border-slate-700 shadow-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
            <Cookie className="w-4 h-4 shrink-0" />
            <span>Cookies &amp; Privacy Notice · JSC PT &amp; Performance</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            We use essential cookies and local storage to run our interactive booking diary, save
            your fitness &amp; AI meal logs, and personalise your experience. For unregistered
            visitors, this cookie prompt appears every <strong>14 days</strong> until you{' '}
            <button
              type="button"
              onClick={onOpenRegisterModal}
              className="underline font-semibold text-white hover:text-amber-300 cursor-pointer"
            >
              register an account and accept our Terms &amp; Conditions
            </button>
            .
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-slate-400">
            <button
              type="button"
              onClick={() => onOpenLegalPage('cookies-policy')}
              className="underline hover:text-white cursor-pointer"
            >
              Cookies Policy
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => onOpenLegalPage('data-protection')}
              className="underline hover:text-white cursor-pointer"
            >
              Data Protection
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => onOpenLegalPage('terms-and-conditions')}
              className="underline hover:text-white cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onAcceptCookies}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>Accept Cookies</span>
          </button>
          <button
            type="button"
            onClick={onOpenRegisterModal}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Register &amp; Accept Terms</span>
          </button>
        </div>
      </div>
    </div>
  );
};
