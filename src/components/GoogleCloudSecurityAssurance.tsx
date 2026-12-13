import React from 'react';
import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';

interface GoogleCloudSecurityAssuranceProps {
  variant: 'section' | 'footer' | 'compact';
  onOpenDataProtectionPolicy?: () => void;
}

const GoogleCloudMark: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M15.7 9.15a4.9 4.9 0 0 0-8.98-1.4A4.2 4.2 0 0 0 3 11.9c0 2.32 1.88 4.2 4.2 4.2h1.5v-2.1H7.2a2.1 2.1 0 0 1 0-4.2h.95l.25-.9A2.8 2.8 0 0 1 13.7 9.5l.28.75.8.05c1.5.1 2.72 1.35 2.72 2.88a2.88 2.88 0 0 1-2.88 2.92h-1.82v2.1h1.82a4.98 4.98 0 0 0 1.08-9.85Z"
      fill="#4285F4"
    />
    <path
      d="M7.2 14a2.1 2.1 0 0 1 0-4.2h.95l.25-.9A2.8 2.8 0 0 1 11.1 6.8V4.7a4.9 4.9 0 0 0-4.38 3.05A4.2 4.2 0 0 0 3 11.9c0 2.32 1.88 4.2 4.2 4.2h3.9V14H7.2Z"
      fill="#EA4335"
    />
    <path
      d="M7.2 16.1h5.6V14H7.2a2.1 2.1 0 0 1-1.92-1.26l-1.92.84A4.2 4.2 0 0 0 7.2 16.1Z"
      fill="#34A853"
    />
    <path
      d="M5.28 12.74A2.1 2.1 0 0 1 5.1 11.9c0-1.16.94-2.1 2.1-2.1h.95l.25-.9a2.8 2.8 0 0 1 .4-.82l-1.72-1.24a4.9 4.9 0 0 0-.36.91A4.2 4.2 0 0 0 3 11.9c0 .6.13 1.17.36 1.68l1.92-.84Z"
      fill="#FBBC05"
    />
  </svg>
);

export const GoogleCloudSecurityAssurance: React.FC<GoogleCloudSecurityAssuranceProps> = ({
  variant,
  onOpenDataProtectionPolicy,
}) => {
  if (variant === 'compact') {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
          <GoogleCloudMark className="w-5 h-5" />
        </div>
        <div className="space-y-0.5 text-xs leading-relaxed">
          <div className="flex flex-wrap items-center gap-x-1.5 font-semibold text-slate-900">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Your Data Is Secured by Google Cloud</span>
          </div>
          <p className="text-[11px] text-slate-600">
            Amid global cybersecurity concerns, all account details, bookings, and personal fitness
            data are encrypted and safeguarded on{' '}
            <strong className="text-slate-800">Google Cloud</strong> — one of the world&apos;s most
            secure cloud data platforms.
          </p>
        </div>
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 max-w-3xl">
          <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
            <GoogleCloudMark className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>All User Data Secured by Google Cloud</span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="text-slate-600 font-normal">
                End-to-End Encryption &amp; UK GDPR Compliant
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Given ongoing global security challenges, every user can be confident that all
              account credentials, coaching bookings, meal scans, and fitness records are stored on{' '}
              <strong className="text-slate-900">Google Cloud</strong> — engineered with
              enterprise-grade encryption in transit and at rest, isolated per-user access controls,
              and continuous global threat protection.
            </p>
          </div>
        </div>

        {onOpenDataProtectionPolicy && (
          <button
            type="button"
            onClick={onOpenDataProtectionPolicy}
            className="self-start lg:self-center px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            <span>Data Protection &amp; Security</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        )}
      </div>
    );
  }

  return (
    <section
      id="google-cloud-security"
      aria-label="Google Cloud Data Security Assurance"
      className="border-t border-b border-slate-200 bg-slate-50/70"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Narrative Column */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono uppercase tracking-wider font-semibold text-slate-600">
              <GoogleCloudMark className="w-4 h-4 shrink-0" />
              <span className="text-slate-900">Secured by Google Cloud</span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span>Global Data Protection</span>
            </div>

            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Your Personal Data Is Held on Google Cloud&apos;s Most Secure Data Platform
            </h2>

            <p className="text-sm text-slate-600 leading-relaxed">
              In light of growing global cybersecurity threats, we want every visitor, trial user,
              and personal training client to have complete peace of mind. Every piece of data you
              entrust to us — from your verified email and password to your bookings, AI meal scans,
              and fitness logs — is protected on{' '}
              <strong className="text-slate-900">Google Cloud</strong> infrastructure.
            </p>

            {onOpenDataProtectionPolicy && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenDataProtectionPolicy}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:text-rose-700 transition-colors cursor-pointer"
                >
                  <span>Read our full Data Protection &amp; Privacy Policy</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            )}
          </div>

          {/* Right Structured Security Safeguards Ledger */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200">
            <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Encrypted in Transit &amp; at Rest</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  All traffic is encrypted over HTTPS/TLS, and stored client records are
                  automatically encrypted at rest inside Google Cloud&apos;s hardened data centres.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Continuous Global Threat Defence</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Backed by Google&apos;s global network security, automated DDoS mitigation, and
                  24/7 security monitoring engineered to defend against modern global threats.
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <div className="text-sm font-bold text-slate-900">
                  Strict Per-User Account Isolation
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Email-verified account ownership and strict server-side access rules ensure your
                  personal profile, workouts, and nutrition logs remain private by default.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="text-sm font-bold text-slate-900">
                  UK GDPR Compliant &amp; Never Sold
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Your details are used strictly to support your coaching, meal planning, and
                  bookings — never sold, rented, or disclosed to external data brokers.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
