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

const LAST_UPDATED_LABEL = 'December 2026';

export const LegalPolicyPageView: React.FC<LegalPolicyPageViewProps> = ({
  activeLegalPage,
  onSelectLegalPage,
  onBackToHome,
}) => {
  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Top Bar: Back Link & Policy Switcher */}
      <nav
        aria-label="Legal documents navigation"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200"
      >
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onBackToHome();
          }}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-950 cursor-pointer self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Homepage</span>
        </a>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/terms-and-conditions"
            onClick={(e) => {
              e.preventDefault();
              onSelectLegalPage('terms-and-conditions');
            }}
            aria-current={activeLegalPage === 'terms-and-conditions' ? 'page' : undefined}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeLegalPage === 'terms-and-conditions'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Terms &amp; Conditions</span>
          </a>
          <a
            href="/data-protection"
            onClick={(e) => {
              e.preventDefault();
              onSelectLegalPage('data-protection');
            }}
            aria-current={activeLegalPage === 'data-protection' ? 'page' : undefined}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeLegalPage === 'data-protection'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Data Protection Policy</span>
          </a>
          <a
            href="/cookies-policy"
            onClick={(e) => {
              e.preventDefault();
              onSelectLegalPage('cookies-policy');
            }}
            aria-current={activeLegalPage === 'cookies-policy' ? 'page' : undefined}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeLegalPage === 'cookies-policy'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Cookie className="w-3.5 h-3.5" />
            <span>Cookies Policy</span>
          </a>
        </div>
      </nav>

      {/* 1. Terms and Conditions */}
      {activeLegalPage === 'terms-and-conditions' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-6 shadow-xs">
          <header className="space-y-2 border-b border-slate-100 pb-5">
            <p className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
              JSC PT &amp; Performance · jscpersonaltraining.co.uk
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
              Terms &amp; Conditions
            </h1>
            <p className="text-xs text-slate-500">
              Last Updated: {LAST_UPDATED_LABEL} · Address: 10 Park Road, Raunds, Northamptonshire
              NN9 6JL · Contact: admin@jscpersonaltraining.co.uk · Tel: 07425 252 351
            </p>
          </header>

          <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                1. Introduction &amp; Acceptance of Terms
              </h2>
              <p>
                These Terms &amp; Conditions govern your access to and use of{' '}
                <strong>jscpersonaltraining.co.uk</strong> (&ldquo;the Website&rdquo;), our online
                booking, fitness tracking, and AI nutrition tools, and any in-person or online
                coaching services operated by <strong>JSC PT &amp; Performance</strong> (&ldquo;we&rdquo;,
                &ldquo;us&rdquo;, &ldquo;our&rdquo;). By browsing the Website, creating an account,
                or booking a session, you agree to comply with these Terms &amp; Conditions.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                2. Eligibility, Accounts &amp; Acceptable Use
              </h2>
              <p>
                You must be at least 18 years old (or have written parent/guardian consent for
                coaching services) to create a user account or book training. You are responsible
                for providing accurate registration details, keeping your login credentials
                confidential, and ensuring that you do not misuse, scrape, disrupt, or attempt
                unauthorised access to our Website or APIs.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                3. Consultations, Bookings &amp; Cancellation Policy
              </h2>
              <p>
                All personal training sessions, small-group classes, and consultations must be
                booked in advance through the Website or directly with your coach. New clients
                are required to complete a pre-exercise readiness screening (PAR-Q) and goal
                discovery review before commencing training.
              </p>
              <p>
                If you need to cancel or reschedule a booked session, please give at least{' '}
                <strong>24 hours&apos; notice</strong>. Cancellations or missed appointments with
                less than 24 hours&apos; notice may forfeit that session credit or fee unless
                agreed otherwise for exceptional circumstances.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                4. Subscriptions, Trials &amp; Payments
              </h2>
              <p>
                Pricing for coaching packages, group sessions, and digital access plans (such as
                the 7-Day Free Trial and £12.99/month member plan where applicable) is displayed on
                the Website in Pounds Sterling (GBP). We reserve the right to update service pricing
                with reasonable advance notice to active subscribers. Subscriptions may be cancelled
                prior to renewal by contacting us at{' '}
                <a
                  href="mailto:admin@jscpersonaltraining.co.uk"
                  className="text-rose-700 underline hover:text-rose-800"
                >
                  admin@jscpersonaltraining.co.uk
                </a>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                5. Health, Exercise Risk &amp; AI Nutrition Disclaimer
              </h2>
              <p>
                Physical exercise carries inherent risks. By participating in training sessions or
                following exercise programmes, you confirm that you are medically fit to exercise
                and will immediately inform your coach of any injury, dizziness, chest pain, or
                change in medical status.
              </p>
              <p>
                Any calorie, macro, ingredient, or meal plan figures generated by the AI Meal
                Scanner or AI Meal Planner are automated estimates provided solely for general
                fitness and educational purposes. They are not medical or clinical dietetic advice,
                and you remain responsible for verifying food labels, ingredients, and allergens.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                6. Intellectual Property &amp; Limitation of Liability
              </h2>
              <p>
                All Website branding, content, training templates, software, and graphics belong to
                JSC PT &amp; Performance or its licensors and may not be copied or redistributed for
                commercial purposes without written permission. Nothing in these Terms limits
                liability for death or personal injury caused by negligence, fraud, or any liability
                that cannot be excluded under English law.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                7. Changes &amp; Governing Law
              </h2>
              <p>
                We may revise these Terms &amp; Conditions from time to time by publishing an updated
                version on this page. These Terms &amp; Conditions are governed by and construed in
                accordance with the laws of England and Wales, and any disputes shall be subject to
                the exclusive jurisdiction of the courts of England and Wales.
              </p>
            </section>
          </div>
        </article>
      )}

      {/* 2. Data Protection Policy */}
      {activeLegalPage === 'data-protection' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-6 shadow-xs">
          <header className="space-y-2 border-b border-slate-100 pb-5">
            <p className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
              UK GDPR &amp; Data Protection Act 2018
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
              Data Protection Policy
            </h1>
            <p className="text-xs text-slate-500">
              Last Updated: {LAST_UPDATED_LABEL} · Data Controller: JSC PT &amp; Performance, 10
              Park Road, Raunds NN9 6JL · Contact: admin@jscpersonaltraining.co.uk
            </p>
          </header>

          <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                1. Purpose &amp; Data Controller
              </h2>
              <p>
                <strong>JSC PT &amp; Performance</strong> respects your privacy and is committed to
                safeguarding personal data in accordance with the UK General Data Protection
                Regulation (UK GDPR) and the Data Protection Act 2018. This policy explains what
                personal information we collect when you use{' '}
                <strong>jscpersonaltraining.co.uk</strong>, why we process it, how long we keep it,
                and your statutory rights.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                2. Personal Information We Collect
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Account &amp; Contact Information:</strong> Name, email address, telephone
                  number, and account authentication details submitted during sign-up, booking, or
                  enquiries.
                </li>
                <li>
                  <strong>Health, Goals &amp; Fitness Data:</strong> Pre-exercise screening (PAR-Q)
                  disclosures, body measurements, workout logs, GPS activity tracks, and fitness
                  goals shared to tailor your coaching safely.
                </li>
                <li>
                  <strong>Nutrition &amp; Meal Photo Data:</strong> Meal photographs, food logs,
                  and dietary preferences submitted to the AI Meal Scanner or AI Meal Planner.
                </li>
                <li>
                  <strong>Technical &amp; Usage Information:</strong> Browser type, IP address, and
                  essential security/rate-limiting logs required to protect the Website and maintain
                  service stability.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                3. Lawful Bases &amp; How We Use Your Data
              </h2>
              <p>We process your personal data strictly where permitted by UK data protection law:</p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Contractual Necessity:</strong> To register your account, manage session
                  bookings, send transactional confirmation or password-reset emails, and provide
                  requested coaching or digital tools.
                </li>
                <li>
                  <strong>Explicit Consent (Health Data):</strong> To review PAR-Q health disclosures,
                  injuries, and optional meal/community sharing preferences.
                </li>
                <li>
                  <strong>Legitimate Interests:</strong> To prevent abuse, maintain service
                  security, handle client enquiries, and improve Website reliability.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                4. Data Sharing, Storage &amp; Security
              </h2>
              <p>
                We do not sell, rent, or trade your personal data to third-party marketers. Data is
                shared only with trusted infrastructure providers necessary to run the Website
                (such as cloud hosting, authentication, email delivery, and AI processing services
                for requested meal/map features) under strict confidentiality and security controls.
                All Website traffic is protected via HTTPS/TLS encryption, and account access is
                restricted by hashed credentials and role-based permissions.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                5. Data Retention
              </h2>
              <p>
                We retain your account and coaching records only for as long as your account remains
                active or as necessary to deliver our services and satisfy legal, tax, and insurance
                record-keeping obligations. You may request deletion of your account and personal
                records at any time.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                6. Your Data Protection Rights
              </h2>
              <p>Under the UK GDPR, you have the right to:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Request access to a copy of the personal data we hold about you.</li>
                <li>Request correction of inaccurate or incomplete information.</li>
                <li>Request erasure of your data or restriction of processing in certain cases.</li>
                <li>Withdraw consent at any time where processing is based on consent.</li>
                <li>
                  Lodge a complaint with the UK Information Commissioner&apos;s Office (ICO) at{' '}
                  <a
                    href="https://ico.org.uk"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-rose-700 underline hover:text-rose-800"
                  >
                    ico.org.uk
                  </a>
                  .
                </li>
              </ul>
              <p>
                To exercise any right, email{' '}
                <a
                  href="mailto:admin@jscpersonaltraining.co.uk"
                  className="text-rose-700 underline hover:text-rose-800"
                >
                  admin@jscpersonaltraining.co.uk
                </a>{' '}
                or write to JSC PT &amp; Performance, 10 Park Road, Raunds, Northamptonshire NN9 6JL.
              </p>
            </section>
          </div>
        </article>
      )}

      {/* 3. Cookies Policy */}
      {activeLegalPage === 'cookies-policy' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-6 shadow-xs">
          <header className="space-y-2 border-b border-slate-100 pb-5">
            <p className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
              Privacy &amp; Electronic Communications Regulations (PECR)
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
              Cookies Policy
            </h1>
            <p className="text-xs text-slate-500">
              Last Updated: {LAST_UPDATED_LABEL} · JSC PT &amp; Performance ·
              jscpersonaltraining.co.uk
            </p>
          </header>

          <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                1. What Are Cookies &amp; Local Storage?
              </h2>
              <p>
                Cookies are small text files placed on your computer, tablet, or smartphone by
                websites you visit. Alongside standard browser storage (<code>localStorage</code> and{' '}
                <code>sessionStorage</code>), they enable core website features such as keeping you
                signed in, remembering your preferences, and preserving in-progress workout or meal
                logs if your connection drops.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                2. Categories of Cookies &amp; Browser Storage We Use
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Strictly Necessary Authentication &amp; Security Storage:</strong> Essential
                  to verify signed-in sessions, maintain account state, and protect forms and APIs
                  against misuse. These cannot be disabled if you want to stay logged in.
                </li>
                <li>
                  <strong>Preference &amp; Consent Storage:</strong> Records whether you have
                  accepted our cookie notice (for up to 14 days for visitors, or persistently once
                  registered) so you are not repeatedly prompted on every page load.
                </li>
                <li>
                  <strong>Functional Fitness &amp; Nutrition Persistence:</strong> Temporarily stores
                  your active diary filters, cached workout templates, and recent meal logs locally
                  for faster performance inside the gym.
                </li>
                <li>
                  <strong>Third-Party Service Cookies:</strong> Embedded third-party services (such
                  as interactive Google Maps route tools) may set their own technical cookies in
                  line with Google&apos;s privacy policies when you open those features.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                3. Managing or Disabling Cookies
              </h2>
              <p>
                You can block, restrict, or delete cookies and site data at any time through your web
                browser settings (Chrome, Safari, Firefox, Edge). Please note that clearing site
                cookies or disabling essential storage may sign you out of your account and reset
                locally saved browser preferences.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-slate-900 uppercase">
                4. Contact Regarding This Policy
              </h2>
              <p>
                If you have questions about how cookies or browser storage are used on{' '}
                <strong>jscpersonaltraining.co.uk</strong>, contact us at{' '}
                <a
                  href="mailto:admin@jscpersonaltraining.co.uk"
                  className="text-rose-700 underline hover:text-rose-800"
                >
                  admin@jscpersonaltraining.co.uk
                </a>{' '}
                or call 07425 252 351.
              </p>
            </section>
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
            We use essential cookies and browser storage to run our interactive booking diary, save
            your fitness &amp; AI meal logs, and remember your preferences. For unregistered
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
            <a
              href="/cookies-policy"
              onClick={(e) => {
                e.preventDefault();
                onOpenLegalPage('cookies-policy');
              }}
              className="underline hover:text-white cursor-pointer"
            >
              Cookies Policy
            </a>
            <span>·</span>
            <a
              href="/data-protection"
              onClick={(e) => {
                e.preventDefault();
                onOpenLegalPage('data-protection');
              }}
              className="underline hover:text-white cursor-pointer"
            >
              Data Protection Policy
            </a>
            <span>·</span>
            <a
              href="/terms-and-conditions"
              onClick={(e) => {
                e.preventDefault();
                onOpenLegalPage('terms-and-conditions');
              }}
              className="underline hover:text-white cursor-pointer"
            >
              Terms &amp; Conditions
            </a>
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
