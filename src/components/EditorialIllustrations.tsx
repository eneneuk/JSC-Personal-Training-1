import React from 'react';
import { OfferCategory } from '../types';

export const HeroStudioVisual: React.FC = () => {
  const [heroImageError, setHeroImageError] = React.useState(false);

  return (
    <div className="relative w-full h-[154px] sm:h-[182px] min-h-[154px] sm:min-h-[182px] bg-slate-900 text-white rounded-xl overflow-hidden flex flex-col justify-end p-4 sm:p-5 border border-slate-800 group">
      {!heroImageError ? (
        <>
          <img
            src="/assets/offers/hero-studio-community.jpg"
            alt="Bright daylight personal training studio with lifting rack, dumbbells, and conditioning stations"
            referrerPolicy="no-referrer"
            onError={() => setHeroImageError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center brightness-105 contrast-105 group-hover:scale-105 transition-transform duration-500"
          />
          {/* Lightened bottom-focused gradient scrim so the bright studio background remains clearly visible */}
          <div
            className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/35 to-transparent pointer-events-none"
            aria-hidden="true"
          />
        </>
      ) : (
        /* Fallback Architectural Grid & Daylight Beams if image fails */
        <svg
          className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
          viewBox="0 0 800 600"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="sunbeam" x1="0" y1="0" x2="800" y2="600" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
              <stop offset="60%" stopColor="#94a3b8" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x="40" y="30" width="220" height="360" stroke="#cbd5e1" strokeWidth="1.5" />
          <rect x="280" y="30" width="220" height="360" stroke="#cbd5e1" strokeWidth="1.5" />
          <rect x="520" y="30" width="220" height="360" stroke="#cbd5e1" strokeWidth="1.5" />
          <line x1="40" y1="210" x2="740" y2="210" stroke="#cbd5e1" strokeWidth="1" />
          <polygon points="40,30 260,30 520,580 120,580" fill="url(#sunbeam)" />
          <polygon points="280,30 500,30 760,580 360,580" fill="url(#sunbeam)" />
          <line x1="120" y1="470" x2="680" y2="470" stroke="#f8fafc" strokeWidth="6" strokeLinecap="round" />
          <rect x="165" y="410" width="22" height="120" rx="4" fill="#d4af37" />
          <rect x="192" y="422" width="16" height="96" rx="3" fill="#cbd5e1" />
          <rect x="613" y="410" width="22" height="120" rx="4" fill="#d4af37" />
          <rect x="592" y="422" width="16" height="96" rx="3" fill="#cbd5e1" />
        </svg>
      )}
    </div>
  );
};

const OFFER_STOCK_PHOTOS: Record<
  OfferCategory,
  {
    src: string;
    alt: string;
    dayBadge: string;
    dayBadgeClass: string;
    bottomTitle: string;
    bottomSub: string;
    bottomSubClass: string;
    objectPosition: string;
  }
> = {
  strength: {
    src: '/assets/offers/offer-1-barbell-club.jpg',
    alt: 'Introduction to Barbell (Tuesdays at 11am) — Athlete performing a barbell squat in the studio power rack',
    dayBadge: 'Tuesdays · 11:00am',
    dayBadgeClass: 'bg-amber-400 text-slate-950',
    bottomTitle: 'INTRODUCTION TO BARBELL (TUESDAYS 11AM)',
    bottomSub: 'Squat · Bench · Deadlift · Press',
    bottomSubClass: 'text-amber-300',
    objectPosition: 'object-center',
  },
  duo: {
    src: '/assets/offers/offer-2-hyrox-training.jpg',
    alt: 'Introduction to Circuit Training (Wednesdays at 11am) — Full-body functional circuit workout for general fitness, stamina, and core conditioning',
    dayBadge: 'Wednesdays · 11:00am',
    dayBadgeClass: 'bg-amber-400 text-slate-950',
    bottomTitle: 'INTRODUCTION TO CIRCUIT TRAINING (WEDNESDAYS 11AM)',
    bottomSub: 'Full Body · Cardio · Strength · Core',
    bottomSubClass: 'text-amber-300',
    objectPosition: 'object-center',
  },
  nutrition_group: {
    src: '/assets/offers/offer-3-learn-to-lift.jpg',
    alt: 'Introduction to Strength and Conditioning (Upper body) (Thursdays at 11am) — Guided upper-body resistance and conditioning coaching',
    dayBadge: 'Thursdays · 11:00am',
    dayBadgeClass: 'bg-amber-400 text-slate-950',
    bottomTitle: 'STRENGTH & CONDITIONING: UPPER BODY (THU 11AM)',
    bottomSub: 'Press · Row · Pull-Down · Upper Core',
    bottomSubClass: 'text-amber-300',
    objectPosition: 'object-center',
  },
  running_club: {
    src: '/assets/offers/offer-4-strength-conditioning.jpg',
    alt: 'Introduction to Strength and Conditioning (Lower body) (Fridays at 11am) — Guided lower-body strength, hip power, and leg conditioning',
    dayBadge: 'Fridays · 11:00am',
    dayBadgeClass: 'bg-amber-400 text-slate-950',
    bottomTitle: 'STRENGTH & CONDITIONING: LOWER BODY (FRI 11AM)',
    bottomSub: 'Squats · Hinges · Lunges · Sled Power',
    bottomSubClass: 'text-amber-300',
    objectPosition: 'object-center',
  },
};

export const OfferCategoryIllustration: React.FC<{
  category: OfferCategory;
  pricePence?: number;
}> = ({ category, pricePence = 2500 }) => {
  const [imageError, setImageError] = React.useState(false);
  const formattedPrice = `£${(pricePence / 100).toFixed(0)}/hr`;
  const photoMeta = OFFER_STOCK_PHOTOS[category] || OFFER_STOCK_PHOTOS.strength;

  return (
    <div className="w-full h-52 sm:h-56 bg-slate-950 rounded-xl overflow-hidden relative flex items-center justify-center border border-amber-500/40 select-none group">
      {!imageError ? (
        <>
          <img
            src={photoMeta.src}
            alt={photoMeta.alt}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImageError(true)}
            className={`w-full h-full object-cover ${photoMeta.objectPosition} brightness-125 contrast-105 group-hover:scale-105 transition-transform duration-300`}
          />
          {/* Subtle edge scrim that leaves the middle of the photo bright and detailed */}
          <div
            className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/30 pointer-events-none"
            aria-hidden="true"
          />
        </>
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-4 text-center">
          <span className="text-xs font-mono uppercase tracking-wider text-amber-300">
            {photoMeta.bottomTitle}
          </span>
        </div>
      )}

      {/* Top Badges */}
      <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between gap-2 z-10">
        <span
          className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold uppercase tracking-wider shadow-xs ${photoMeta.dayBadgeClass}`}
        >
          {photoMeta.dayBadge}
        </span>
        <span className="px-2.5 py-1 rounded-md bg-slate-950/90 border border-amber-400/60 text-amber-400 text-xs font-mono font-bold backdrop-blur-xs">
          {formattedPrice} · 1-to-1
        </span>
      </div>

      {/* Bottom Editorial Caption Strip */}
      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950 via-slate-950/85 to-transparent px-4 py-2.5 flex items-center justify-between z-10">
        <span className="text-xs font-mono font-semibold text-white tracking-wide">
          {photoMeta.bottomTitle}
        </span>
        <span className={`text-[11px] font-mono hidden sm:inline ${photoMeta.bottomSubClass}`}>
          {photoMeta.bottomSub}
        </span>
      </div>
    </div>
  );
};


