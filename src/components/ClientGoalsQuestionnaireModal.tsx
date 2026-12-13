import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  Brain,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Dumbbell,
  ExternalLink,
  Flame,
  Heart,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { MemberGoal, OfferCategory } from '../types';
import { ClientGoalDiscoverySubmission, PT_GOAL_OPTIONS } from './GeneralPtHomePage';
import { getDefaultSelectedTrainingDays } from './ClientWorkoutRoutinePlannerTab';
import {
  buildBespokeWeeklyRoutineForUser,
  loadWorkoutMasterConfig,
} from '../utils/workoutMasterConfig';

import {
  BRANDING_THEME_UPDATED_EVENT,
  loadBrandingThemeConfig,
  resolveActiveBrandLogoUrl,
} from '../utils/brandingThemeConfig';

import {
  loadSocialMediaLinks,
  type SocialMediaChannelLink,
  type SocialPlatformType,
} from '../utils/socialMediaLinks';
import {
  loadSharedClientContactInfo,
  saveSharedClientContactInfo,
} from '../utils/sharedClientContactInfo';

export interface BusinessSocialLink {
  id: SocialPlatformType | 'google';
  name: string;
  handle: string;
  url: string;
  badgeColor: string;
  hoverColor: string;
}

export function getSocialPlatformColors(platform: SocialPlatformType | 'google'): {
  badgeColor: string;
  hoverColor: string;
} {
  switch (platform) {
    case 'instagram':
      return {
        badgeColor: 'bg-gradient-to-tr from-amber-500 via-rose-600 to-purple-700 text-white',
        hoverColor: 'hover:opacity-95',
      };
    case 'facebook':
      return {
        badgeColor: 'bg-[#1877F2] text-white',
        hoverColor: 'hover:bg-[#166fe5]',
      };
    case 'tiktok':
      return {
        badgeColor: 'bg-slate-900 text-white',
        hoverColor: 'hover:bg-slate-800',
      };
    case 'youtube':
      return {
        badgeColor: 'bg-[#FF0000] text-white',
        hoverColor: 'hover:bg-[#d90000]',
      };
    case 'strava':
      return {
        badgeColor: 'bg-[#FC4C02] text-white',
        hoverColor: 'hover:bg-[#e34402]',
      };
    case 'x_twitter':
      return {
        badgeColor: 'bg-black text-white',
        hoverColor: 'hover:bg-slate-800',
      };
    case 'linkedin':
      return {
        badgeColor: 'bg-[#0A66C2] text-white',
        hoverColor: 'hover:bg-[#0854a0]',
      };
    case 'threads':
      return {
        badgeColor: 'bg-slate-900 text-white',
        hoverColor: 'hover:bg-slate-800',
      };
    case 'whatsapp':
      return {
        badgeColor: 'bg-[#25D366] text-slate-950',
        hoverColor: 'hover:bg-[#20bd5a]',
      };
    default:
      return {
        badgeColor: 'bg-slate-800 text-amber-300',
        hoverColor: 'hover:bg-slate-700',
      };
  }
}

export const COLLETT_BUSINESS_SOCIAL_LINKS: BusinessSocialLink[] = [
  {
    id: 'instagram',
    name: 'Instagram',
    handle: '@jscptperformance',
    url: 'https://www.instagram.com/jscptperformance',
    badgeColor: 'bg-gradient-to-tr from-amber-500 via-rose-600 to-purple-700 text-white',
    hoverColor: 'hover:opacity-95',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    handle: 'JSC PT & Performance',
    url: 'https://www.facebook.com/jscptperformance',
    badgeColor: 'bg-[#1877F2] text-white',
    hoverColor: 'hover:bg-[#166fe5]',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    handle: '@jscptperformance',
    url: 'https://www.tiktok.com/@jscptperformance',
    badgeColor: 'bg-slate-900 text-white',
    hoverColor: 'hover:bg-slate-800',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    handle: 'JSC PT & Performance',
    url: 'https://www.youtube.com/@jscptperformance',
    badgeColor: 'bg-[#FF0000] text-white',
    hoverColor: 'hover:bg-[#d90000]',
  },
  {
    id: 'strava',
    name: 'Strava Club',
    handle: 'JSC Run & Conditioning',
    url: 'https://www.strava.com/clubs/jscptperformance',
    badgeColor: 'bg-[#FC4C02] text-white',
    hoverColor: 'hover:bg-[#e34402]',
  },
];

export const SocialBrandIcon: React.FC<{ id: BusinessSocialLink['id']; className?: string }> = ({
  id,
  className = 'w-4 h-4 fill-current shrink-0',
}) => {
  switch (id) {
    case 'instagram':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M22.675 0h-21.35c-.732 0-1.325.593-1.325 1.325v21.351c0 .731.593 1.324 1.325 1.324h11.495v-9.294h-3.128v-3.622h3.128v-2.671c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12v9.293h6.116c.73 0 1.323-.593 1.323-1.325v-21.35c0-.732-.593-1.325-1.325-1.325z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'strava':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
        </svg>
      );
    case 'x_twitter':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      );
    case 'whatsapp':
      return <MessageSquare className={className} />;
    case 'threads':
    case 'website':
      return <ExternalLink className={className} />;
    case 'google':
      return <MapPin className={className} />;
  }
};

export const BusinessSocialLinksBar: React.FC<{
  variant?: 'compact' | 'cards' | 'footer';
  className?: string;
}> = ({ variant = 'compact', className = '' }) => {
  const [dynamicLinks, setDynamicLinks] = useState<SocialMediaChannelLink[]>(() => loadSocialMediaLinks());

  useEffect(() => {
    const syncLinks = () => {
      setDynamicLinks(loadSocialMediaLinks());
    };
    window.addEventListener('jsc-social-links-updated', syncLinks);
    window.addEventListener('storage', syncLinks);
    return () => {
      window.removeEventListener('jsc-social-links-updated', syncLinks);
      window.removeEventListener('storage', syncLinks);
    };
  }, []);

  const enabledItems = dynamicLinks
    .filter((item) => item.enabled !== false)
    .map((item) => {
      const colors = getSocialPlatformColors(item.platform);
      return {
        key: item.id,
        id: item.platform,
        name: item.label,
        handle: item.handle,
        url: item.url,
        badgeColor: colors.badgeColor,
        hoverColor: colors.hoverColor,
      };
    });

  if (enabledItems.length === 0) {
    return null;
  }

  if (variant === 'cards') {
    return (
      <div className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 ${className}`}>
        {enabledItems.map((item) => (
          <a
            key={item.key}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="p-3 rounded-xl border border-slate-200 bg-white hover:border-slate-900 transition-all flex flex-col justify-between gap-2 group"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center ${item.badgeColor}`}
              >
                <SocialBrandIcon id={item.id} className="w-3.5 h-3.5 fill-current" />
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-900 transition-colors" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">{item.name}</p>
              <p className="text-[11px] text-slate-500 truncate">{item.handle}</p>
            </div>
          </a>
        ))}
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className={`flex flex-wrap items-center justify-center sm:justify-start gap-2 ${className}`}>
        {enabledItems.map((item) => (
          <a
            key={item.key}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Follow JSC PT & Performance on ${item.name}`}
            title={item.handle ? `${item.name} (${item.handle})` : item.name}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${item.badgeColor} ${item.hoverColor}`}
          >
            <SocialBrandIcon id={item.id} className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{item.name}</span>
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {enabledItems.slice(0, 6).map((item) => (
        <a
          key={item.key}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          title={`${item.name} · ${item.handle}`}
          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${item.badgeColor} ${item.hoverColor}`}
        >
          <SocialBrandIcon id={item.id} className="w-3 h-3 fill-current shrink-0" />
          <span>{item.name}</span>
        </a>
      ))}
    </div>
  );
};

export const COLLETT_ADMIN_POTENTIAL_USER_ALERTS_KEY =
  'collett_admin_new_potential_user_alerts_v1';
export const COLLETT_SAVED_ORIGINAL_QUESTIONNAIRE_KEY =
  'collett_client_goals_questionnaire_v2';
export const COLLETT_ADMIN_POTENTIAL_USER_ALERT_EVENT =
  'collett-admin-potential-user-alert';

export interface AdminNewPotentialUserAlert {
  id: string;
  submittedAtIso: string;
  alertType: 'goals_questionnaire' | 'free_consultation';
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  localTown: string;
  ageBracket: string;
  physiologyContext: string;
  primaryGoals: string[];
  specificMilestone: string;
  timeframeCommitment: string;
  preferredFormat: string;
  weeklySessions: string;
  preferredTimeWindows: string[];
  startReadiness: string;
  customGoalNote: string;
  suggestedDailyCalories: number;
  suggestedDailyProteinGrams: number;
  status: 'unread' | 'reviewed' | 'archived';
}

const DEFAULT_SEED_ADMIN_POTENTIAL_USER_ALERTS: AdminNewPotentialUserAlert[] = [
  {
    id: 'lead_seed_raunds_1',
    submittedAtIso: '2026-11-05T09:15:00.000Z',
    alertType: 'free_consultation',
    clientName: 'Hannah T.',
    clientEmail: 'hannah.t.raunds@example.co.uk',
    clientPhone: '07700 900412',
    localTown: 'Raunds (NN9)',
    ageBracket: '30–39',
    physiologyContext: 'Post-pregnancy return to strength & fat loss',
    primaryGoals: ['Lose Weight & Improve Nutrition', 'Tone Up & Build Lean Muscle'],
    specificMilestone: 'Drop 8kg and feel confident lifting weights again',
    timeframeCommitment: '12 Weeks',
    preferredFormat: '1-to-1 Studio Personal Training (10 Park Rd, Raunds)',
    weeklySessions: '2x per week',
    preferredTimeWindows: ['Mornings (9am–12pm)', 'Evenings (5pm–8pm)'],
    startReadiness: 'Ready to start this week',
    customGoalNote: 'Looking for structured 1-to-1 guidance and simple family-friendly macro targets.',
    suggestedDailyCalories: 1750,
    suggestedDailyProteinGrams: 125,
    status: 'unread',
  },
  {
    id: 'lead_seed_rushden_2',
    submittedAtIso: '2026-11-04T18:40:00.000Z',
    alertType: 'goals_questionnaire',
    clientName: 'Marcus V.',
    clientEmail: 'marcus.v.rushden@example.co.uk',
    clientPhone: '07700 900885',
    localTown: 'Rushden (NN10)',
    ageBracket: '40–49',
    physiologyContext: 'Desk-based role, stiff lower back',
    primaryGoals: ['Build Strength & Muscle Mass', 'Improve Core & Mobility'],
    specificMilestone: 'Deadlift 140kg pain-free and lose 5cm off waist',
    timeframeCommitment: '12 Weeks',
    preferredFormat: 'Small Group PT or 1-to-1 Studio Sessions',
    weeklySessions: '3x per week',
    preferredTimeWindows: ['Early Mornings (6am–8am)', 'Evenings (6pm–8pm)'],
    startReadiness: 'Book 30-Min Consultation first',
    customGoalNote: 'Used to train years ago; keen to join the Raunds studio sessions after work.',
    suggestedDailyCalories: 2250,
    suggestedDailyProteinGrams: 165,
    status: 'unread',
  },
  {
    id: 'lead_seed_thrapston_3',
    submittedAtIso: '2026-11-03T14:20:00.000Z',
    alertType: 'goals_questionnaire',
    clientName: 'Chloe B.',
    clientEmail: 'chloe.b.thrapston@example.co.uk',
    clientPhone: '07700 900319',
    localTown: 'Thrapston (NN14)',
    ageBracket: '25–29',
    physiologyContext: 'Preparing for first 10k & charity HYROX',
    primaryGoals: ['Cardio Fitness & 5k/10k Stamina', 'Tone Up & Build Lean Muscle'],
    specificMilestone: 'Sub-52 min 10k and stronger sled push stamina',
    timeframeCommitment: '8–12 Weeks',
    preferredFormat: 'Duo Partner PT or Raunds Studio Group',
    weeklySessions: '2x per week',
    preferredTimeWindows: ['Evenings (5pm–8pm)', 'Saturday Morning'],
    startReadiness: 'Ready to start immediately',
    customGoalNote: 'Would love to combine Saturday Parkrun prep with 2 studio strength sessions.',
    suggestedDailyCalories: 1950,
    suggestedDailyProteinGrams: 135,
    status: 'reviewed',
  },
];

export function loadAdminPotentialUserAlerts(): AdminNewPotentialUserAlert[] {
  if (typeof window === 'undefined') return DEFAULT_SEED_ADMIN_POTENTIAL_USER_ALERTS;
  try {
    const raw = window.localStorage.getItem(COLLETT_ADMIN_POTENTIAL_USER_ALERTS_KEY);
    if (!raw) {
      window.localStorage.setItem(
        COLLETT_ADMIN_POTENTIAL_USER_ALERTS_KEY,
        JSON.stringify(DEFAULT_SEED_ADMIN_POTENTIAL_USER_ALERTS)
      );
      return DEFAULT_SEED_ADMIN_POTENTIAL_USER_ALERTS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return DEFAULT_SEED_ADMIN_POTENTIAL_USER_ALERTS;
  } catch {
    return DEFAULT_SEED_ADMIN_POTENTIAL_USER_ALERTS;
  }
}

export function appendAdminPotentialUserAlert(alert: AdminNewPotentialUserAlert): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadAdminPotentialUserAlerts();
    const updated = [alert, ...existing.filter((a) => a.id !== alert.id)].slice(0, 100);
    window.localStorage.setItem(
      COLLETT_ADMIN_POTENTIAL_USER_ALERTS_KEY,
      JSON.stringify(updated)
    );
    window.dispatchEvent(new CustomEvent(COLLETT_ADMIN_POTENTIAL_USER_ALERT_EVENT, { detail: alert }));
  } catch {
    // ignore storage errors
  }
}

interface ClientGoalsQuestionnaireModalProps {
  isOpen: boolean;
  initialClientName?: string;
  initialGoalId?: string;
  isRegisteredClient?: boolean;
  reopenSavedMode?: boolean;
  onClose: () => void;
  onSaveClientGoalDiscovery: (submission: ClientGoalDiscoverySubmission) => void;
  onNavigateToTrainingOffers: (
    sectionHash?: string,
    filterCategory?: 'all' | OfferCategory
  ) => void;
  onOpenWhatsAppModal?: () => void;
  isDarkMode?: boolean;
}

const AGE_BRACKETS = ['Under 25', '25–34', '35–44', '45–54', '55–64', '65+'] as const;

const LOCAL_TOWNS = [
  'Raunds (NN9)',
  'Irchester / Wellingborough',
  'Rushden / Higham Ferrers',
  'Thrapston / Ringstead',
  'Stanwick / Kimbolton',
  'Kettering / Other Northants',
] as const;

const PHYSIOLOGY_CONTEXT_OPTIONS = [
  'Male Physiology',
  'Female Physiology',
  'Female · Post-Natal / Core Rebuild',
  'Female · Perimenopause / Menopause Strength',
  'Prefer Not to Say',
] as const;

const OCCUPATION_ACTIVITY_OPTIONS = [
  {
    id: 'desk_sedentary',
    label: 'Mostly Seated / Desk or Driving',
    desc: 'Office, remote work, or driving with long periods sitting',
  },
  {
    id: 'lightly_active',
    label: 'Lightly Active Day-to-Day',
    desc: 'Mix of desk work, walking, errands, or school runs',
  },
  {
    id: 'moderately_active',
    label: 'On My Feet Most of the Day',
    desc: 'Healthcare, teaching, retail, hospitality, or active routine',
  },
  {
    id: 'physically_demanding',
    label: 'Physically Demanding / Manual Trade',
    desc: 'Construction, warehouse, engineering, or heavy lifting at work',
  },
] as const;

const WORK_SHIFT_PATTERNS = [
  'Standard Daytime Hours (e.g. 8am–5pm / 9am–5pm)',
  'Flexible / Work From Home / Self-Employed',
  'Early Morning Starter or Evening Finisher',
  'Rotating Shifts / Night Shifts / Emergency Services',
  'Parent / Full-Time Carer Routine',
] as const;

const DAILY_STEP_ESTIMATES = [
  'Under 4,000 steps / day',
  '4,000 – 7,000 steps / day',
  '7,000 – 10,000 steps / day',
  '10,000+ steps / day',
] as const;

const FAT_LOSS_FOCUS_AREAS = [
  'Drop 1–2 dress / waist sizes & trim midsection',
  'Lose 5kg – 10kg steadily without crash dieting',
  'Lose 10kg+ for a complete health & body transformation',
  'Lean out while keeping muscle tone & strength',
  'Stop weekend weight rebound & emotional eating',
] as const;

const STRENGTH_FOCUS_AREAS = [
  'Master barbell Squat, Deadlift & Bench Press form',
  'Upper-body strength, shoulders, chest & arm definition',
  'Glute, hamstring & lower-body power',
  'Core stability, posture & back resilience',
  'Hit first unassisted pull-ups / press-ups / PB lifts',
] as const;

const RUNNING_CURRENT_ABILITY = [
  'New to running / walk-jogger looking to complete 5K comfortably',
  'Currently run 5K in 30–38 minutes',
  'Currently run 5K in 24–30 minutes',
  'Sub-24 minute 5K runner chasing a faster PB or 10K/Half',
  'Training specifically for Hyrox Solo / Doubles race stations',
] as const;

const MOTIVATION_DRIVERS = [
  'Feel confident, athletic & comfortable in my clothes again',
  'Build long-term strength, bone density & joint longevity',
  'Have higher daily energy for my family, partner & career',
  'Doctor / health check wakeup call (blood pressure, cholesterol, joints)',
  'Upcoming holiday, wedding, milestone birthday, or race event',
  'Mental wellbeing, stress relief & structured headspace',
  'Prove to myself I can commit and hit a genuine PB',
] as const;

const IF_NOTHING_CHANGES_OPTIONS = [
  'I worry my energy, fitness & weight will keep creeping in the wrong direction',
  'Old joint aches and stiffness will limit what I can do physically',
  'I will keep starting and stopping random gym routines without real progress',
  'I am ready to break the cycle now and make this my priority',
] as const;

const TIMEFRAME_OPTIONS = [
  '6-Week Kickstart & Technique Foundation',
  '12-Week Signature Body & Strength Transformation',
  '6-Month Complete Lifestyle & Athletic Overhaul',
  'Long-Term Ongoing Coaching & Club Accountability',
] as const;

const PAST_METHODS_TRIED = [
  'Commercial gym membership (went alone, lost motivation)',
  'Slimming clubs, calorie-crash diets or meal replacement shakes',
  'Home workout apps / YouTube routines',
  'Running or cycling alone without strength work',
  'Worked with a Personal Trainer previously',
  'Brand new — never followed a structured programme before',
] as const;

const PAST_OBSTACLES_OPTIONS = [
  'Lack of accountability when nobody notices if I skip a session',
  'Intimidation or waiting for kit on a busy commercial gym floor',
  'Not knowing how to lift properly or what weights/reps to choose',
  'Work stress, long hours, or exhaustion by the evening',
  'All-or-nothing mindset (one bad meal or missed workout derails the week)',
  'Inconsistent nutrition, evening snacking, or social weekends',
  'Past joint niggles or fear of hurting my back/knees',
] as const;

const PARQ_MEDICAL_OPTIONS = [
  'Cleared for exercise — No known medical conditions',
  'High or low blood pressure / cardiovascular condition',
  'Chest pain, palpitations, or dizziness during physical exertion',
  'Asthma, shortness of breath, or respiratory condition',
  'Diabetes (Type 1 / Type 2 / Pre-diabetic), Thyroid, or PCOS',
  'Surgery, hospitalisation, or medical procedure in the past 12 months',
  'Currently pregnant or within 6 months post-partum',
  'Taking prescribed medication thatCoach Collett should be aware of',
] as const;

const JOINT_CONSIDERATIONS = [
  'No current injuries — pain-free movement across all joints',
  'Lower back stiffness, disc history, or sciatica sensitivity',
  'Knee pain or clicking on squats, lunges, stairs, or running',
  'Shoulder impingement, rotator cuff, or overhead tightness',
  'Hip tightness, groin pinch, or glute weakness from sitting',
  'Ankle mobility restriction, Achilles, or plantar fascia',
  'Wrist, elbow (tennis/golfer elbow), or grip discomfort',
  'Neck / upper-trap tension or diastasis / pelvic floor focus',
] as const;

const PAIN_SEVERITY_OPTIONS = [
  'Mild stiffness that eases once warmed up properly',
  'Moderate discomfort on specific angles — needs exercise swaps',
  'Currently seeing a physio/osteo — following rehab guidelines',
  'Old historical injury — fully healed but want to build strength around it',
] as const;

const POSTURE_FLEXIBILITY_OPTIONS = [
  'Desk posture (rounded shoulders / tight chest & hip flexors)',
  'Tight hamstrings & calves (struggle to touch toes or squat deep)',
  'Stiff lower back first thing in the morning',
  'Good overall flexibility & range of motion',
] as const;

const CURRENT_FREQUENCY_OPTIONS = [
  'Not exercising currently (starting fresh after a break)',
  'Sporadic / 1 session per week when time allows',
  'Consistent 2–3 sessions per week',
  '4+ sessions per week (looking for expert programming & progression)',
] as const;

const BARBELL_CONFIDENCE_OPTIONS = [
  {
    id: 'beginner',
    label: 'Complete Beginner to Free Weights',
    desc: 'Never lifted barbells or returning after years away — want patient, step-by-step teaching',
  },
  {
    id: 'some_exp',
    label: 'Used Gym Machines / Light Dumbbells Only',
    desc: 'Unsure if my squat, hinge, or press form is right — want proper technique coaching',
  },
  {
    id: 'intermediate',
    label: 'Comfortable With Dumbbells & Kettlebells',
    desc: 'Know the basics and ready for structured barbell progression & heavier loads',
  },
  {
    id: 'experienced',
    label: 'Experienced Lifter / Competitive Athlete',
    desc: 'Confident with compound lifts — looking for periodised programming, PBs & coach eye',
  },
] as const;

const ENJOYED_TRAINING_STYLES = [
  'Barbell strength lifting (Squats, Deadlifts, Bench, Presses)',
  'Dumbbell, Kettlebell & Cable functional strength',
  'Sled pushes, SkiErg, Rower & Hyrox athletic conditioning',
  'Boxing padwork, battle ropes & high-energy circuits',
  'Core, mobility & posture strengthening',
  'Guided 5K outdoor running & interval pacing',
] as const;

const DISLIKED_EXERCISES = [
  'Long monotonous treadmill or cross-trainer slog',
  'High-impact jumping or endless burpees',
  'Crowded commercial gyms where people stare',
  'Overly complicated dance/coordination routines',
  'Happy to try anything that gets results!',
] as const;

const SLEEP_ENERGY_OPTIONS = [
  '7.5–8+ hours restful sleep · Wake up energised',
  '6.5–7 hours sleep · Generally okay with occasional dip',
  'Under 6 hours or broken sleep · Often wake up tired',
  'Shift work or irregular sleep pattern',
] as const;

const STRESS_LOAD_OPTIONS = [
  'Low & manageable daily stress',
  'Moderate busy work & family pace',
  'High mental stress — often feel drained by 5pm',
  'Very high pressure — need training to be my stress release',
] as const;

const ENERGY_CURVE_OPTIONS = [
  'Sharpest first thing in the morning (6am–10am)',
  'Best energy mid-morning to afternoon (10am–3pm)',
  'Hit a 3pm slump, then get a second wind at 5:30pm–8pm',
  'Energy fluctuates day-to-day depending on sleep & food',
] as const;

const EATING_PATTERN_OPTIONS = [
  '3 structured meals a day (mostly home-cooked)',
  'Disciplined Mon–Thu, then takeaways/drinks Fri–Sun',
  'Skip breakfast or grab coffee, then overeat late afternoon/evening',
  'Busy grab-and-go meal deals & irregular lunch times',
  'Already tracking calories or macros consistently',
] as const;

const PROTEIN_HYDRATION_OPTIONS = [
  'Hit high protein consistently at every meal',
  'Eat protein at dinner, but breakfast/lunch are carb-heavy',
  'Struggle to eat enough protein throughout the day',
  'Unsure how many calories or grams of protein my body actually needs',
] as const;

const NUTRITION_CHALLENGES = [
  'Sweet tooth / chocolate / biscuit cravings after dinner',
  'Savoury grazing (crisps, cheese, bread, nuts) while cooking or watching TV',
  'Takeaways, work lunches, or restaurant meals 2+ times a week',
  'Weekend wine, beer, or social drinks undoing weekday effort',
  'Stress, boredom, or emotional comfort eating',
  'Large portion sizes / finishing the kids’ leftovers',
  'Lack of time to prep healthy high-protein lunches',
] as const;

const DIETARY_PREFERENCES = [
  'No restrictions (Eat everything)',
  'High-Protein Wholefoods Focus',
  'Vegetarian',
  'Vegan / Plant-Based',
  'Gluten-Free or Coeliac',
  'Dairy-Free / Lactose Intolerant',
  'Halal / Other Preference',
] as const;

const MEAL_PREP_STYLE_OPTIONS = [
  'Happy to cook quick 15–20 min fresh meals',
  'Prefer batch-cooking 2–3 days of lunches in advance',
  'Need family-friendly meals my partner & kids will eat too',
  'Need simple grab-and-go high-protein supermarket options',
] as const;

const COACHING_PSYCHOLOGY_STYLES = [
  {
    id: 'empathetic_teacher',
    label: 'Patient, Encouraging & Step-by-Step',
    desc: 'Build my confidence steadily, explain the "why" behind each movement, and celebrate consistency',
  },
  {
    id: 'technical_precision',
    label: 'Technical, Data-Driven & Form-Focused',
    desc: 'Coach my biomechanics closely, track every kg and rep in the logbook, and optimise my macros',
  },
  {
    id: 'firm_accountability',
    label: 'High-Energy Push & Firm Accountability',
    desc: 'Challenge me to lift heavier than I would alone, call out excuses, and keep me locked in',
  },
  {
    id: 'sociable_squad',
    label: 'Friendly Banter & Sociable Squad Atmosphere',
    desc: 'Make training the best hour of my day alongside welcoming local people on the same journey',
  },
] as const;

const ACCOUNTABILITY_SUPPORT_OPTIONS = [
  'Weekly WhatsApp check-in & progress review with Coach Collett',
  'Photographing meals in the AI Macro Tracker for instant nutrition feedback',
  'Locking in fixed weekly session times so exercise is non-negotiable',
  'Training alongside a partner/friend or small Raunds group squad',
  'Tracking bodyweight, waist & strength PBs on the 7-day trend chart',
  'Joining the free Saturday 9am Irchester parkrun community meetup',
] as const;

const COACHING_ENVIRONMENT_OPTIONS = [
  {
    id: '1-on-1 Private PT',
    label: '1-on-1 Private Personal Training',
    desc: 'Dedicated individual coaching tailored 100% around your body, pace, and schedule',
  },
  {
    id: '2-on-1 Duo Partner PT',
    label: '2-on-1 Duo Partner PT (With a Partner, Friend, or Family Member)',
    desc: 'Train side-by-side with someone you know, get individualised weights, and split the cost',
  },
  {
    id: 'Raunds £6/hr Group Squad',
    label: '£6/hr Raunds Weekly Group Training (With 1-to-1 Trainer Feedback)',
    desc: 'Mon–Fri 6:30am & 7:00pm pre-arranged sessions at 10 Park Rd, Raunds NN9 6JL',
  },
  {
    id: 'Small-Group Coaching Pod',
    label: 'Small-Group Barbell & Conditioning Pod (Up to 8)',
    desc: 'High-energy studio squad sessions with personal form correction and load progression',
  },
  {
    id: 'Hybrid 1-on-1 + Group Squad',
    label: 'Hybrid Plan (1-on-1 Technique PT + £6/hr Raunds Group Sessions)',
    desc: 'Combine private 1-on-1 coaching with our £6/hr weekly Raunds timetable for maximum results',
  },
  {
    id: 'Not Sure Yet — Advise Me',
    label: 'Recommend the Best Starting Pathway From My Answers',
    desc: 'Let Coach Collett review your full profile and advise the most effective option',
  },
] as const;

const WEEKLY_COMMITMENT_OPTIONS = [
  '1x coached session / week + structured home/parkrun plan',
  '2x coached sessions / week (Most Popular for Consistent Results)',
  '3x coached sessions / week (Optimal 12-Week Transformation Split)',
  '4+ coached sessions / week (Full Athletic & Squad Immersion)',
] as const;

const PREFERRED_TIME_WINDOWS = [
  'Early Mornings Mon–Fri (6:30am – 8:30am)',
  'Mid-Morning (9:00am – 12:00pm)',
  'Daytime / Afternoon (12:00pm – 4:30pm)',
  'Evening Peak Mon–Fri (5:30pm – 8:00pm)',
  'Saturday Morning (Free 5K Irchester parkrun & Weekend PT)',
  'Flexible / Varies Week-to-Week',
] as const;

const START_READINESS_OPTIONS = [
  'Ready to start immediately (This week)',
  'Looking to start within the next 1–2 weeks',
  'Starting at the beginning of next month',
  'Want a free 15–30 min chat with Coach Collett first',
] as const;

export const ClientGoalsQuestionnaireModal: React.FC<ClientGoalsQuestionnaireModalProps> = ({
  isOpen,
  initialClientName = '',
  initialGoalId,
  isRegisteredClient = false,
  reopenSavedMode = false,
  isDarkMode = false,
  onClose,
  onSaveClientGoalDiscovery,
  onNavigateToTrainingOffers,
  onOpenWhatsAppModal,
}) => {
  const [brandingConfig, setBrandingConfig] = useState(() => loadBrandingThemeConfig());
  useEffect(() => {
    const onSync = () => setBrandingConfig(loadBrandingThemeConfig());
    window.addEventListener(BRANDING_THEME_UPDATED_EVENT, onSync);
    return () => window.removeEventListener(BRANDING_THEME_UPDATED_EVENT, onSync);
  }, []);
  const activeLogoUrl = resolveActiveBrandLogoUrl(isDarkMode, brandingConfig);
  // Progressive Reveal State — starts at 1 and expands stage-by-stage as the client completes each section.
  // At NO point does the UI display how many stages or questions exist in total.
  const [unlockedStage, setUnlockedStage] = useState<number>(1);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [submitValidationError, setSubmitValidationError] = useState<string | null>(null);

  // Stage 1: Personal Details, Local Area & Physical Baseline
  const [clientName, setClientName] = useState<string>(isRegisteredClient ? initialClientName : '');
  const [clientEmail, setClientEmail] = useState<string>('');
  const [clientContact, setClientContact] = useState<string>('');
  const [localTown, setLocalTown] = useState<string>('');
  const [ageBracket, setAgeBracket] = useState<string>('');
  const [physiologyContext, setPhysiologyContext] = useState<string>('');
  const [heightCmInput, setHeightCmInput] = useState<string>('');
  const [currentWeightInput, setCurrentWeightInput] = useState<string>('');
  const [targetWeightInput, setTargetWeightInput] = useState<string>('');
  const [waistOrClothingGoal, setWaistOrClothingGoal] = useState<string>('');

  // Stage 2: Workday Demands, Shift Pattern & Daily Steps (NEAT)
  const [occupationActivity, setOccupationActivity] = useState<string>('');
  const [workShiftPattern, setWorkShiftPattern] = useState<string>('');
  const [dailyStepsEstimate, setDailyStepsEstimate] = useState<string>('');

  // Stage 3: Primary & Secondary Goals + Dynamic Goal-Specific Deep Dive
  const [selectedGoalIds, setSelectedGoalIds] = useState<string[]>(
    initialGoalId ? [initialGoalId] : []
  );
  const [fatLossFocusAreas, setFatLossFocusAreas] = useState<string[]>([]);
  const [strengthFocusAreas, setStrengthFocusAreas] = useState<string[]>([]);
  const [runningCurrentAbility, setRunningCurrentAbility] = useState<string>('');
  const [specificMilestone, setSpecificMilestone] = useState<string>('');

  // Stage 4: Deep Emotional Motivation, Readiness & Commitment Scale
  const [motivationDrivers, setMotivationDrivers] = useState<string[]>([]);
  const [ifNothingChanges, setIfNothingChanges] = useState<string>('');
  const [goalImportanceScore, setGoalImportanceScore] = useState<number>(9);
  const [timeframeCommitment, setTimeframeCommitment] = useState<string>('');

  // Stage 5: Past Fitness Attempts, Diet History & Root Obstacles
  const [pastMethodsTried, setPastMethodsTried] = useState<string[]>([]);
  const [pastObstacles, setPastObstacles] = useState<string[]>([]);

  // Stage 6: PAR-Q Medical Readiness & Clinical Health Screening
  const [parqSelections, setParqSelections] = useState<string[]>([]);
  const [parqMedicalNotes, setParqMedicalNotes] = useState<string>('');

  // Stage 7: Orthopaedic Joint, Spine, Posture & Movement Assessment
  const [jointSelections, setJointSelections] = useState<string[]>([]);
  const [painSeverity, setPainSeverity] = useState<string>('');
  const [injuryDetailNote, setInjuryDetailNote] = useState<string>('');
  const [postureSelections, setPostureSelections] = useState<string[]>([]);

  // Stage 8: Training History, Barbell Confidence & Exercise Preferences
  const [currentFrequency, setCurrentFrequency] = useState<string>('');
  const [barbellConfidence, setBarbellConfidence] = useState<string>('');
  const [enjoyedStyles, setEnjoyedStyles] = useState<string[]>([]);
  const [dislikedExercises, setDislikedExercises] = useState<string[]>([]);

  // Stage 9: Sleep Quality, Stress Load, Energy Curve & Recovery
  const [sleepAndEnergy, setSleepAndEnergy] = useState<string>('');
  const [stressLoad, setStressLoad] = useState<string>('');
  const [energyCurve, setEnergyCurve] = useState<string>('');

  // Stage 10: Comprehensive Nutrition, Protein, Cravings & Meal Prep Audit
  const [eatingPattern, setEatingPattern] = useState<string>('');
  const [proteinHydration, setProteinHydration] = useState<string>('');
  const [nutritionChallenges, setNutritionChallenges] = useState<string[]>([]);
  const [dietaryPreference, setDietaryPreference] = useState<string>('');
  const [mealPrepStyle, setMealPrepStyle] = useState<string>('');

  // Stage 11: Coaching Psychology, Trainer Feedback Style & Accountability
  const [coachingPsychology, setCoachingPsychology] = useState<string>('');
  const [accountabilitySupport, setAccountabilitySupport] = useState<string[]>([]);

  // Stage 12: Preferred Coaching Pathway, Weekly Schedule, Start Window & Final Note
  const [preferredFormat, setPreferredFormat] = useState<string>('');
  const [weeklySessions, setWeeklySessions] = useState<string>('');
  const [preferredTimeWindows, setPreferredTimeWindows] = useState<string[]>([]);
  const [startReadiness, setStartReadiness] = useState<string>('');
  const [personalCoachNote, setPersonalCoachNote] = useState<string>('');

  // Refs for smooth auto-scrolling as each new stage expands
  const stageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const resultsRef = useRef<HTMLDivElement | null>(null);

  // When opened:
  // - New visitors / unregistered users (!isRegisteredClient && !reopenSavedMode) see a fresh BLANK questionnaire.
  // - Logged-in users OR users reopening their last completed questionnaire (reopenSavedMode) restore their saved questionnaire.
  useEffect(() => {
    if (!isOpen) return;
    setSubmitValidationError(null);
    const shouldRestoreSaved = Boolean(isRegisteredClient || reopenSavedMode);
    const sharedContact = loadSharedClientContactInfo();
    if (!shouldRestoreSaved) {
      setUnlockedStage(1);
      setIsSubmitted(false);
      setClientName(sharedContact.fullName || '');
      setClientEmail(sharedContact.email || '');
      setClientContact(sharedContact.phone || '');
      setLocalTown('');
      setAgeBracket('');
      setPhysiologyContext('');
      setHeightCmInput('');
      setCurrentWeightInput('');
      setTargetWeightInput('');
      setWaistOrClothingGoal('');
      setOccupationActivity('');
      setWorkShiftPattern('');
      setDailyStepsEstimate('');
      setSelectedGoalIds(initialGoalId ? [initialGoalId] : []);
      setFatLossFocusAreas([]);
      setStrengthFocusAreas([]);
      setRunningCurrentAbility('');
      setSpecificMilestone('');
      setMotivationDrivers([]);
      setIfNothingChanges('');
      setGoalImportanceScore(9);
      setTimeframeCommitment('');
      setPastMethodsTried([]);
      setPastObstacles([]);
      setParqSelections([]);
      setParqMedicalNotes('');
      setJointSelections([]);
      setPainSeverity('');
      setInjuryDetailNote('');
      setPostureSelections([]);
      setCurrentFrequency('');
      setBarbellConfidence('');
      setEnjoyedStyles([]);
      setDislikedExercises([]);
      setSleepAndEnergy('');
      setStressLoad('');
      setEnergyCurve('');
      setEatingPattern('');
      setProteinHydration('');
      setNutritionChallenges([]);
      setDietaryPreference('');
      setMealPrepStyle('');
      setCoachingPsychology('');
      setAccountabilitySupport([]);
      setPreferredFormat('');
      setWeeklySessions('');
      setPreferredTimeWindows([]);
      setStartReadiness('');
      setPersonalCoachNote('');
    } else {
      // Restore their last completed questionnaire if saved in localStorage
      setIsSubmitted(false);
      try {
        const raw = window.localStorage.getItem(COLLETT_SAVED_ORIGINAL_QUESTIONNAIRE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            setClientName(parsed.clientName || sharedContact.fullName || initialClientName || '');
            setClientEmail(parsed.clientEmail || sharedContact.email || '');
            setClientContact(parsed.clientContact || sharedContact.phone || '');
            setLocalTown(parsed.localTown || '');
            setAgeBracket(parsed.ageBracket || '');
            setPhysiologyContext(parsed.physiologyContext || '');
            setHeightCmInput(parsed.heightCmInput || '');
            setCurrentWeightInput(parsed.currentWeightInput || '');
            setTargetWeightInput(parsed.targetWeightInput || '');
            setWaistOrClothingGoal(parsed.waistOrClothingGoal || '');
            setOccupationActivity(parsed.occupationActivity || '');
            setWorkShiftPattern(parsed.workShiftPattern || '');
            setDailyStepsEstimate(parsed.dailyStepsEstimate || '');
            if (Array.isArray(parsed.selectedGoalIds) && parsed.selectedGoalIds.length > 0) {
              setSelectedGoalIds(parsed.selectedGoalIds);
            }
            if (Array.isArray(parsed.fatLossFocusAreas)) {
              setFatLossFocusAreas(parsed.fatLossFocusAreas);
            }
            if (Array.isArray(parsed.strengthFocusAreas)) {
              setStrengthFocusAreas(parsed.strengthFocusAreas);
            }
            if (typeof parsed.runningCurrentAbility === 'string') {
              setRunningCurrentAbility(parsed.runningCurrentAbility);
            }
            setSpecificMilestone(parsed.specificMilestone || '');
            if (Array.isArray(parsed.motivationDrivers)) {
              setMotivationDrivers(parsed.motivationDrivers);
            }
            if (typeof parsed.ifNothingChanges === 'string') {
              setIfNothingChanges(parsed.ifNothingChanges);
            }
            if (typeof parsed.goalImportanceScore === 'number') {
              setGoalImportanceScore(parsed.goalImportanceScore);
            }
            setTimeframeCommitment(parsed.timeframeCommitment || '');
            if (Array.isArray(parsed.pastMethodsTried)) {
              setPastMethodsTried(parsed.pastMethodsTried);
            }
            if (Array.isArray(parsed.pastObstacles)) {
              setPastObstacles(parsed.pastObstacles);
            }
            if (Array.isArray(parsed.parqSelections)) {
              setParqSelections(parsed.parqSelections);
            }
            if (typeof parsed.parqMedicalNotes === 'string') {
              setParqMedicalNotes(parsed.parqMedicalNotes);
            }
            if (Array.isArray(parsed.jointSelections)) {
              setJointSelections(parsed.jointSelections);
            }
            if (typeof parsed.painSeverity === 'string') {
              setPainSeverity(parsed.painSeverity);
            }
            if (typeof parsed.injuryDetailNote === 'string') {
              setInjuryDetailNote(parsed.injuryDetailNote);
            }
            if (Array.isArray(parsed.postureSelections)) {
              setPostureSelections(parsed.postureSelections);
            }
            if (typeof parsed.currentFrequency === 'string') {
              setCurrentFrequency(parsed.currentFrequency);
            }
            if (typeof parsed.barbellConfidence === 'string') {
              setBarbellConfidence(parsed.barbellConfidence);
            }
            if (Array.isArray(parsed.enjoyedStyles)) {
              setEnjoyedStyles(parsed.enjoyedStyles);
            }
            if (Array.isArray(parsed.dislikedExercises)) {
              setDislikedExercises(parsed.dislikedExercises);
            }
            if (typeof parsed.sleepAndEnergy === 'string') {
              setSleepAndEnergy(parsed.sleepAndEnergy);
            }
            if (typeof parsed.stressLoad === 'string') {
              setStressLoad(parsed.stressLoad);
            }
            if (typeof parsed.energyCurve === 'string') {
              setEnergyCurve(parsed.energyCurve);
            }
            if (typeof parsed.eatingPattern === 'string') {
              setEatingPattern(parsed.eatingPattern);
            }
            if (typeof parsed.proteinHydration === 'string') {
              setProteinHydration(parsed.proteinHydration);
            }
            if (Array.isArray(parsed.nutritionChallenges)) {
              setNutritionChallenges(parsed.nutritionChallenges);
            }
            if (typeof parsed.dietaryPreference === 'string') {
              setDietaryPreference(parsed.dietaryPreference);
            }
            if (typeof parsed.mealPrepStyle === 'string') {
              setMealPrepStyle(parsed.mealPrepStyle);
            }
            if (typeof parsed.coachingPsychology === 'string') {
              setCoachingPsychology(parsed.coachingPsychology);
            }
            if (Array.isArray(parsed.accountabilitySupport)) {
              setAccountabilitySupport(parsed.accountabilitySupport);
            }
            setPreferredFormat(parsed.preferredFormat || '');
            setWeeklySessions(parsed.weeklySessions || '');
            if (Array.isArray(parsed.preferredTimeWindows)) {
              setPreferredTimeWindows(parsed.preferredTimeWindows);
            }
            setStartReadiness(parsed.startReadiness || '');
            setPersonalCoachNote(parsed.personalCoachNote || '');
            setUnlockedStage(12);
          }
        } else {
          setClientName(sharedContact.fullName || initialClientName || '');
          setClientEmail(sharedContact.email || '');
          setClientContact(sharedContact.phone || '');
        }
      } catch {
        setClientName(sharedContact.fullName || initialClientName || '');
        setClientEmail(sharedContact.email || '');
        setClientContact(sharedContact.phone || '');
      }
    }
  }, [isOpen, isRegisteredClient, reopenSavedMode, initialClientName, initialGoalId]);

  // Dynamic conditional checks
  const hasFatLossSelected = selectedGoalIds.includes('fat_loss_nutrition');
  const hasStrengthSelected =
    selectedGoalIds.includes('strength_muscle') ||
    selectedGoalIds.includes('confidence_mobility') ||
    selectedGoalIds.includes('duo_partner_pt');
  const hasRunningSelected = selectedGoalIds.includes('running_endurance');

  const hasMedicalFlag =
    parqSelections.length > 0 &&
    !parqSelections.includes('Cleared for exercise — No known medical conditions');

  const hasJointNiggle =
    jointSelections.length > 0 &&
    !jointSelections.includes('No current injuries — pain-free movement across all joints');

  // Stage Completion Evaluators
  const isStage1Complete =
    clientName.trim().length >= 2 &&
    ageBracket !== '';

  const isStage2Complete =
    occupationActivity !== '' &&
    workShiftPattern !== '' &&
    dailyStepsEstimate !== '';

  const isStage3Complete =
    selectedGoalIds.length > 0 &&
    (!hasFatLossSelected || fatLossFocusAreas.length > 0) &&
    (!hasStrengthSelected || strengthFocusAreas.length > 0) &&
    (!hasRunningSelected || runningCurrentAbility !== '');

  const isStage4Complete =
    motivationDrivers.length > 0 &&
    ifNothingChanges !== '' &&
    timeframeCommitment !== '';

  const isStage5Complete =
    pastMethodsTried.length > 0 &&
    pastObstacles.length > 0;

  const isStage6Complete =
    parqSelections.length > 0 &&
    (!hasMedicalFlag || parqMedicalNotes.trim().length >= 3);

  const isStage7Complete =
    jointSelections.length > 0 &&
    (!hasJointNiggle || painSeverity !== '') &&
    postureSelections.length > 0;

  const isStage8Complete =
    currentFrequency !== '' &&
    barbellConfidence !== '' &&
    enjoyedStyles.length > 0 &&
    dislikedExercises.length > 0;

  const isStage9Complete =
    sleepAndEnergy !== '' &&
    stressLoad !== '' &&
    energyCurve !== '';

  const isStage10Complete =
    eatingPattern !== '' &&
    proteinHydration !== '' &&
    nutritionChallenges.length > 0 &&
    dietaryPreference !== '' &&
    mealPrepStyle !== '';

  const isStage11Complete =
    coachingPsychology !== '' &&
    accountabilitySupport.length > 0;

  const isStage12Complete =
    preferredFormat !== '' &&
    weeklySessions !== '' &&
    preferredTimeWindows.length > 0 &&
    startReadiness !== '';

  const stageCompletionMap: Record<number, boolean> = {
    1: isStage1Complete,
    2: isStage2Complete,
    3: isStage3Complete,
    4: isStage4Complete,
    5: isStage5Complete,
    6: isStage6Complete,
    7: isStage7Complete,
    8: isStage8Complete,
    9: isStage9Complete,
    10: isStage10Complete,
    11: isStage11Complete,
    12: isStage12Complete,
  };

  // Automatically expand the next stage as soon as the current stage's questions are answered
  useEffect(() => {
    if (unlockedStage < 12 && stageCompletionMap[unlockedStage]) {
      const timer = window.setTimeout(() => {
        setUnlockedStage((prev) => Math.max(prev, unlockedStage + 1));
      }, 240);
      return () => window.clearTimeout(timer);
    }
  }, [
    unlockedStage,
    isStage1Complete,
    isStage2Complete,
    isStage3Complete,
    isStage4Complete,
    isStage5Complete,
    isStage6Complete,
    isStage7Complete,
    isStage8Complete,
    isStage9Complete,
    isStage10Complete,
    isStage11Complete,
  ]);

  // Smooth scroll into the newly revealed stage
  useEffect(() => {
    if (unlockedStage > 1) {
      const targetEl = stageRefs.current[unlockedStage];
      if (targetEl) {
        const timer = window.setTimeout(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 140);
        return () => window.clearTimeout(timer);
      }
    }
  }, [unlockedStage]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleMultiItem = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    item: string
  ) => {
    setList((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const masterConfig = loadWorkoutMasterConfig();
  const handleToggleGoalOption = (goalId: string) => {
    const allowMulti = masterConfig.questionnaireSettings.allowMultipleGoals;
    const maxGoals = Math.max(1, masterConfig.questionnaireSettings.maxSelectableGoals || 3);
    setSelectedGoalIds((prev) => {
      if (!allowMulti) {
        return [goalId];
      }
      if (prev.includes(goalId)) {
        return prev.length > 1 ? prev.filter((x) => x !== goalId) : prev;
      }
      if (prev.length >= maxGoals) {
        return [...prev.slice(0, maxGoals - 1), goalId];
      }
      return [...prev, goalId];
    });
  };

  const toggleExclusiveCleared = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    item: string,
    exclusiveOption: string
  ) => {
    setList((prev) => {
      if (item === exclusiveOption) {
        return prev.includes(exclusiveOption) ? [] : [exclusiveOption];
      }
      const withoutExclusive = prev.filter((x) => x !== exclusiveOption);
      return withoutExclusive.includes(item)
        ? withoutExclusive.filter((x) => x !== item)
        : [...withoutExclusive, item];
    });
  };

  const primaryGoalObj =
    PT_GOAL_OPTIONS.find((g) => g.id === selectedGoalIds[0]) || PT_GOAL_OPTIONS[0];

  // Tailored Anthropometric, Calorie, Macro & Hydration Calculations
  const parsedCurrentWeight = parseFloat(currentWeightInput);
  const parsedTargetWeight = parseFloat(targetWeightInput);
  const parsedHeightCm = parseFloat(heightCmInput);

  const baseWeightKg =
    !Number.isNaN(parsedCurrentWeight) && parsedCurrentWeight >= 38 && parsedCurrentWeight <= 240
      ? parsedCurrentWeight
      : physiologyContext.startsWith('Female')
        ? 68
        : 82;

  const suggestedDailyProteinGrams = Math.round(baseWeightKg * 2.1);
  const perMealProteinGrams = Math.round(suggestedDailyProteinGrams / 3);

  const neatBonus =
    dailyStepsEstimate === '10,000+ steps / day'
      ? 2
      : dailyStepsEstimate === '7,000 – 10,000 steps / day'
        ? 1
        : 0;

  const activityMultiplier =
    (occupationActivity === 'physically_demanding'
      ? 33
      : occupationActivity === 'moderately_active'
        ? 30
        : occupationActivity === 'lightly_active'
          ? 28
          : 26) + neatBonus;

  const maintenanceKcal = Math.round(baseWeightKg * activityMultiplier);
  const suggestedDailyCalories = hasFatLossSelected
    ? Math.max(1400, maintenanceKcal - 420)
    : maintenanceKcal + 150;

  const suggestedFatsGrams = Math.round((suggestedDailyCalories * 0.27) / 9);
  const suggestedCarbsGrams = Math.max(
    90,
    Math.round(
      (suggestedDailyCalories - suggestedDailyProteinGrams * 4 - suggestedFatsGrams * 9) / 4
    )
  );

  const weightDeltaKg =
    !Number.isNaN(parsedCurrentWeight) && !Number.isNaN(parsedTargetWeight)
      ? +(parsedTargetWeight - parsedCurrentWeight).toFixed(1)
      : null;

  const resolvedQuestionnaireMemberGoals: MemberGoal[] = (() => {
    const mapped = PT_GOAL_OPTIONS.filter((g) => selectedGoalIds.includes(g.id)).map(
      (g) => g.mappedGoal as MemberGoal
    );
    const unique = Array.from(new Set(mapped));
    return unique.length > 0 ? unique : [primaryGoalObj.mappedGoal as MemberGoal];
  })();

  const parsedDaysCount = (() => {
    const match = (weeklySessions || '').match(/(\d+)/);
    return match ? Math.max(1, Math.min(7, Number(match[1]))) : 3;
  })();

  // Safe fallback values so submitting at any stage produces a complete, personalised PT blueprint
  const displayClientName = clientName.trim() || initialClientName || 'Valued Client';

  const exampleBespokeRoutinePreview = (() => {
    const resolvedSex: 'Male' | 'Female' | 'Prefer not to say' =
      physiologyContext.toLowerCase().startsWith('female')
        ? 'Female'
        : physiologyContext.toLowerCase().startsWith('male')
          ? 'Male'
          : 'Prefer not to say';
    const trainingDays = getDefaultSelectedTrainingDays(parsedDaysCount);
    const weeklyMap = buildBespokeWeeklyRoutineForUser({
      profile: {
        uid: clientEmail.trim() || displayClientName || 'visitor_preview',
        displayName: displayClientName,
        primaryGoal: resolvedQuestionnaireMemberGoals[0],
        selectedGoals: resolvedQuestionnaireMemberGoals,
        baselineWeightKg: baseWeightKg,
        heightCm:
          !Number.isNaN(parsedHeightCm) && parsedHeightCm >= 120 ? Math.round(parsedHeightCm) : 175,
        sex: resolvedSex,
        preferredTrainingDaysPerWeek: parsedDaysCount,
      },
      trainingDays,
      selectedGoalsOverride: resolvedQuestionnaireMemberGoals,
      config: masterConfig,
    });
    return trainingDays.map((day) => weeklyMap[day]).filter((d) => d && d.exercises.length > 0);
  })();

  const handleUnlockNextStage = () => {
    if (unlockedStage < 12) {
      setUnlockedStage((prev) => Math.min(12, prev + 1));
    }
  };
  const displayLocalTown = localTown || 'Ashby-de-la-Zouch & Local Area';
  const displayTimeframe = timeframeCommitment || '12-Week Transformation Block';
  const displayWeeklySessions = weeklySessions || '2–3 Coached Sessions / Week';
  const displayCoachingPsychology =
    coachingPsychology || 'Supportive, Structured & Results-Driven Coaching';
  const displayPreferredFormat =
    preferredFormat || '1-to-1 or Small-Group Personal Training (Ashby)';
  const displayStartReadiness = startReadiness || 'Ready to start this week';
  const displayPreferredTimeWindows =
    preferredTimeWindows.length > 0
      ? preferredTimeWindows
      : ['Flexible weekday mornings or evenings'];
  const displayWorkShift = workShiftPattern || 'Standard daytime schedule';
  const displayEnergyCurve = energyCurve || 'Balanced daily energy rhythm';
  const displayBarbellConfidence = barbellConfidence || 'Tailored to your starting ability';
  const displayJointSelections =
    jointSelections.length > 0
      ? jointSelections
      : ['Full movement & joint screening included in Session 1'];
  const displayPostureSelections =
    postureSelections.length > 0
      ? postureSelections
      : ['Core stability, hip mobility & posture alignment'];
  const displayEnjoyedStyles =
    enjoyedStyles.length > 0
      ? enjoyedStyles
      : ['Progressive strength training & metabolic conditioning'];
  const displayDislikedExercises =
    dislikedExercises.length > 0
      ? dislikedExercises
      : ['Any movements that feel uncomfortable on your joints'];
  const displayDietaryPreference = dietaryPreference || 'Balanced Whole-Food Nutrition';
  const displayMealPrepStyle = mealPrepStyle || 'Quick, practical high-protein meals';
  const displayNutritionChallenges =
    nutritionChallenges.length > 0
      ? nutritionChallenges
      : ['Busy schedule & keeping daily protein consistent'];
  const displayAccountabilitySupport =
    accountabilitySupport.length > 0
      ? accountabilitySupport
      : ['Weekly Coach Check-Ins & In-App Progress Tracking'];

  const handleFinalSubmit = (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
    }

    if (!isRegisteredClient) {
      if (clientName.trim().length < 2) {
        setSubmitValidationError(
          'Please enter your Full Name in Section 1 so Coach Collett knows who completed this questionnaire.'
        );
        return;
      }
      if (clientEmail.trim().length < 4 && clientContact.trim().length < 5) {
        setSubmitValidationError(
          'Please enter your Email Address or Mobile / WhatsApp Number in Section 1 so Coach Collett can follow up with your bespoke plan.'
        );
        return;
      }
    }
    setSubmitValidationError(null);

    const selectedGoalTitles = PT_GOAL_OPTIONS.filter((g) =>
      selectedGoalIds.includes(g.id)
    ).map((g) => g.title);

    const effectiveGoalTitles =
      selectedGoalTitles.length > 0 ? selectedGoalTitles : [primaryGoalObj.title];

    const richSummaryNote = [
      clientEmail.trim() ? `Email: ${clientEmail.trim()}` : '',
      clientContact.trim() ? `Phone: ${clientContact.trim()}` : '',
      localTown ? `Area: ${localTown}` : '',
      ageBracket ? `Age: ${ageBracket}` : '',
      specificMilestone.trim() ? `90-Day Target: ${specificMilestone.trim()}` : '',
      barbellConfidence ? `Experience: ${barbellConfidence}` : '',
      jointSelections.length > 0 ? `Movement: ${jointSelections.join(', ')}` : '',
      dietaryPreference ? `Diet: ${dietaryPreference}` : '',
      coachingPsychology ? `Coaching Style: ${coachingPsychology}` : '',
      preferredTimeWindows.length > 0 ? `Times: ${preferredTimeWindows.join(', ')}` : '',
      startReadiness ? `Start: ${startReadiness}` : '',
      personalCoachNote.trim() ? `Note: ${personalCoachNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    // Save the completed questionnaire to localStorage for original questionnaire review & reopening
    try {
      window.localStorage.setItem(
        COLLETT_SAVED_ORIGINAL_QUESTIONNAIRE_KEY,
        JSON.stringify({
          submittedAtIso: new Date().toISOString(),
          clientName: displayClientName,
          clientEmail: clientEmail.trim(),
          clientContact: clientContact.trim(),
          localTown,
          ageBracket,
          physiologyContext,
          heightCmInput,
          currentWeightInput,
          targetWeightInput,
          waistOrClothingGoal,
          occupationActivity,
          workShiftPattern,
          dailyStepsEstimate,
          selectedGoalIds,
          selectedGoalTitles: effectiveGoalTitles,
          fatLossFocusAreas,
          strengthFocusAreas,
          runningCurrentAbility,
          specificMilestone: specificMilestone.trim(),
          motivationDrivers,
          ifNothingChanges,
          goalImportanceScore,
          timeframeCommitment: displayTimeframe,
          pastMethodsTried,
          pastObstacles,
          parqSelections,
          parqMedicalNotes,
          jointSelections,
          painSeverity,
          injuryDetailNote,
          postureSelections,
          currentFrequency,
          barbellConfidence,
          enjoyedStyles,
          dislikedExercises,
          sleepAndEnergy,
          stressLoad,
          energyCurve,
          eatingPattern,
          proteinHydration,
          nutritionChallenges,
          dietaryPreference,
          mealPrepStyle,
          coachingPsychology,
          accountabilitySupport,
          preferredFormat: displayPreferredFormat,
          weeklySessions: displayWeeklySessions,
          preferredTimeWindows: displayPreferredTimeWindows,
          startReadiness: displayStartReadiness,
          personalCoachNote: personalCoachNote.trim(),
          suggestedDailyCalories,
          suggestedDailyProteinGrams,
        })
      );
    } catch {
      // ignore storage errors
    }

    // Sync contact information so Book 30 Minute Consultation forms are automatically prepopulated
    saveSharedClientContactInfo({
      fullName: clientName.trim() || displayClientName,
      email: clientEmail.trim(),
      phone: clientContact.trim(),
      source: 'questionnaire',
    });

    // Send the newly completed questionnaire to the Admin alerting them to a new potential user
    appendAdminPotentialUserAlert({
      id: `lead_q_${Date.now()}`,
      submittedAtIso: new Date().toISOString(),
      alertType: 'goals_questionnaire',
      clientName: displayClientName,
      clientEmail: clientEmail.trim() || 'Not provided',
      clientPhone: clientContact.trim() || 'Not provided',
      localTown: displayLocalTown,
      ageBracket: ageBracket || 'Not specified',
      physiologyContext: physiologyContext || 'Not specified',
      primaryGoals: effectiveGoalTitles,
      specificMilestone: specificMilestone.trim() || 'General transformation & strength',
      timeframeCommitment: displayTimeframe,
      preferredFormat: displayPreferredFormat,
      weeklySessions: displayWeeklySessions,
      preferredTimeWindows: displayPreferredTimeWindows,
      startReadiness: displayStartReadiness,
      customGoalNote: richSummaryNote || 'New Visitor Completed Goals Questionnaire',
      suggestedDailyCalories,
      suggestedDailyProteinGrams,
      status: 'unread',
    });

    const mappedSelectedMemberGoals = Array.from(
      new Set(
        PT_GOAL_OPTIONS.filter((g) => selectedGoalIds.includes(g.id)).map(
          (g) => g.mappedGoal as MemberGoal
        )
      )
    );
    const resolvedSex: 'Male' | 'Female' | 'Prefer not to say' =
      physiologyContext.toLowerCase().startsWith('female')
        ? 'Female'
        : physiologyContext.toLowerCase().startsWith('male')
          ? 'Male'
          : 'Prefer not to say';

    onSaveClientGoalDiscovery({
      primaryGoals: effectiveGoalTitles,
      primaryGoalId: primaryGoalObj.id,
      mappedMemberGoal: primaryGoalObj.mappedGoal as MemberGoal,
      selectedGoals:
        mappedSelectedMemberGoals.length > 0
          ? mappedSelectedMemberGoals
          : [primaryGoalObj.mappedGoal as MemberGoal],
      sex: resolvedSex,
      heightCm:
        !Number.isNaN(parsedHeightCm) && parsedHeightCm >= 120
          ? Math.round(parsedHeightCm)
          : undefined,
      mappedOfferCategory: primaryGoalObj.mappedCategory as OfferCategory,
      preferredFormat: displayPreferredFormat,
      weeklySessions: displayWeeklySessions,
      customGoalNote: richSummaryNote || 'Personal Trainer Goals Consultation Submitted',
      clientName: displayClientName,
      clientEmail: clientEmail.trim() || undefined,
      clientContact: clientContact.trim() || undefined,
      ageBracket: ageBracket || undefined,
      occupationActivity: occupationActivity || undefined,
      dailyStepsEstimate: dailyStepsEstimate || undefined,
      motivationDrivers: motivationDrivers.length > 0 ? motivationDrivers : undefined,
      ifNothingChanges: ifNothingChanges || undefined,
      pastObstacles: pastObstacles.length > 0 ? pastObstacles : undefined,
      parqSelections: parqSelections.length > 0 ? parqSelections : undefined,
      parqMedicalNotes: parqMedicalNotes.trim() || undefined,
      jointSelections: jointSelections.length > 0 ? jointSelections : undefined,
      injuryDetailNote: injuryDetailNote.trim() || undefined,
      postureSelections: postureSelections.length > 0 ? postureSelections : undefined,
      barbellConfidence: barbellConfidence || undefined,
      dietaryPreference: dietaryPreference || undefined,
      eatingPattern: eatingPattern || undefined,
      preferredTimeWindows:
        displayPreferredTimeWindows.length > 0 ? displayPreferredTimeWindows : undefined,
      suggestedDailyCalories,
      suggestedDailyProteinGrams,
      suggestedCarbsGrams,
      suggestedFatGrams: suggestedFatsGrams,
      currentWeightKg: baseWeightKg,
      targetWeightKg:
        !Number.isNaN(parsedTargetWeight) && parsedTargetWeight >= 35
          ? parsedTargetWeight
          : undefined,
    });

    setIsSubmitted(true);
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleResetQuestionnaire = () => {
    setIsSubmitted(false);
    setUnlockedStage(1);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-goals-questionnaire-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white border-2 border-slate-900 rounded-2xl max-w-3xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl my-auto">
        {/* Top Close & Title Bar */}
        <div className="bg-slate-900 text-white px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Target className="w-5 h-5 text-rose-400 shrink-0" />
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-rose-400 font-semibold">
                {isRegisteredClient
                  ? 'Logged-In Client · Original "What Are Your Goals" Questionnaire'
                  : 'New Client Discovery · Blank Intake Questionnaire (Sent to Admin)'}
              </p>
              <h2
                id="client-goals-questionnaire-title"
                className="font-display text-lg sm:text-xl font-bold uppercase tracking-tight text-white"
              >
                {isRegisteredClient
                  ? 'Your Original "What Are Your Goals" Questionnaire'
                  : 'What Are Your Goals? · New Client Intake Questionnaire'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
            aria-label="Close client goals questionnaire"
          >
            <span>Close</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Questionnaire Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {/* Centralised Logo Banner on Desktop & Mobile */}
          <div className="flex flex-col items-center justify-center text-center border-b border-slate-200 pb-5">
            <img
              src={activeLogoUrl}
              alt="JSC PT & Performance"
              className="h-36 sm:h-44 md:h-56 lg:h-64 xl:h-72 w-auto object-contain rounded-xl bg-transparent mx-auto block"
            />
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl mt-2 leading-relaxed">
              This consultation covers your goals, daily lifestyle, movement &amp; joint screening,
              nutrition habits, and coaching preferences so Coach Collett can build your bespoke
              plan. <strong className="text-slate-900">Each section expands automatically as you answer.</strong>
            </p>
          </div>

          {submitValidationError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border-2 border-rose-500 text-xs sm:text-sm font-semibold text-rose-900 flex items-center justify-between gap-3">
              <span>{submitValidationError}</span>
              <button
                type="button"
                onClick={() => setSubmitValidationError(null)}
                className="text-xs font-bold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {!isSubmitted ? (
            <form onSubmit={handleFinalSubmit} className="space-y-6">
              {/* ========================================================= */}
              {/* STAGE 1: PERSONAL PROFILE, LOCAL AREA & BASELINE STATS    */}
              {/* ========================================================= */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-rose-600 shrink-0" />
                    <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                      About You &amp; Your Contact Information
                    </h3>
                  </div>
                  {isStage1Complete && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <Check className="w-3.5 h-3.5" />
                      <span>Completed</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Your Full Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      onBlur={() => {
                        if (clientName.trim()) {
                          saveSharedClientContactInfo({
                            fullName: clientName.trim(),
                            source: 'questionnaire',
                          });
                        }
                      }}
                      placeholder="e.g. Alex Taylor"
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Your Email Address <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      onBlur={() => {
                        if (clientEmail.trim()) {
                          saveSharedClientContactInfo({
                            email: clientEmail.trim(),
                            source: 'questionnaire',
                          });
                        }
                      }}
                      placeholder="e.g. alex@email.com"
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Mobile / WhatsApp Number <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="tel"
                      value={clientContact}
                      onChange={(e) => setClientContact(e.target.value)}
                      onBlur={() => {
                        if (clientContact.trim()) {
                          saveSharedClientContactInfo({
                            phone: clientContact.trim(),
                            source: 'questionnaire',
                          });
                        }
                      }}
                      placeholder="e.g. 07700 900123"
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>

                {/* Age Bracket */}
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-2">
                    Your Age Group <span className="text-rose-600">*</span>
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {AGE_BRACKETS.map((age) => {
                      const active = ageBracket === age;
                      return (
                        <button
                          key={age}
                          type="button"
                          onClick={() => setAgeBracket(age)}
                          className={`py-2 px-2.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          {age}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Body Stats */}
                <div className="space-y-4 pt-2 border-t border-slate-200/80">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Height in cm (Optional)
                        </label>
                        <input
                          type="number"
                          min="120"
                          max="230"
                          value={heightCmInput}
                          onChange={(e) => setHeightCmInput(e.target.value)}
                          placeholder="e.g. 172"
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Current Weight kg (Opt)
                        </label>
                        <input
                          type="number"
                          min="35"
                          max="250"
                          step="0.5"
                          value={currentWeightInput}
                          onChange={(e) => setCurrentWeightInput(e.target.value)}
                          placeholder="e.g. 82"
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Goal Weight kg (Opt)
                        </label>
                        <input
                          type="number"
                          min="35"
                          max="250"
                          step="0.5"
                          value={targetWeightInput}
                          onChange={(e) => setTargetWeightInput(e.target.value)}
                          placeholder="e.g. 74"
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Waist / Clothing Goal (Opt)
                        </label>
                        <input
                          type="text"
                          value={waistOrClothingGoal}
                          onChange={(e) => setWaistOrClothingGoal(e.target.value)}
                          placeholder="e.g. 32in waist / Size 12"
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
              </div>

              {/* ========================================================= */}
              {/* STAGE 2: WORKDAY DEMANDS, SHIFT PATTERN & DAILY NEAT      */}
              {/* ========================================================= */}
              {unlockedStage >= 2 && (
                <div
                  ref={(el) => {
                    stageRefs.current[2] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        Your Workday Routine, Schedule Pattern &amp; Daily Movement
                      </h3>
                    </div>
                    {isStage2Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      How Active Is Your Typical Day Outside of Exercise?{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {OCCUPATION_ACTIVITY_OPTIONS.map((opt) => {
                        const active = occupationActivity === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setOccupationActivity(opt.id)}
                            className={`p-3 rounded-xl border text-left transition-all flex items-start justify-between gap-2.5 cursor-pointer ${
                              active
                                ? 'border-rose-600 bg-rose-50/70 ring-1 ring-rose-600'
                                : 'border-slate-200 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div>
                              <p className="text-xs sm:text-sm font-bold text-slate-900">
                                {opt.label}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                            </div>
                            <div
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                                active
                                  ? 'bg-rose-600 border-rose-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-slate-200/80">
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          Which Best Describes Your Working Hours / Weekly Pattern?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {WORK_SHIFT_PATTERNS.map((pat) => {
                            const active = workShiftPattern === pat;
                            return (
                              <button
                                key={pat}
                                type="button"
                                onClick={() => setWorkShiftPattern(pat)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{pat}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          Approximate Daily Step Count Right Now <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {DAILY_STEP_ESTIMATES.map((st) => {
                            const active = dailyStepsEstimate === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setDailyStepsEstimate(st)}
                                className={`p-2.5 rounded-lg border text-center text-xs font-semibold transition-all cursor-pointer ${
                                  active
                                    ? 'border-rose-600 bg-rose-50/80 text-rose-900 ring-1 ring-rose-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                {st}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 3: PRIMARY GOALS + DYNAMIC GOAL-SPECIFIC DEEP DIVE  */}
              {/* ========================================================= */}
              {unlockedStage >= 3 && (
                <div
                  ref={(el) => {
                    stageRefs.current[3] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Target className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        Your Core Goals &amp; Specific Targets
                      </h3>
                    </div>
                    {isStage3Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      What Do You Most Want to Achieve With Coach Collett?{' '}
                      {masterConfig.questionnaireSettings.allowMultipleGoals
                        ? `(Select up to ${masterConfig.questionnaireSettings.maxSelectableGoals} goals — multi-goal selection blends your workout routine)`
                        : '(Select 1 primary goal)'}{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 gap-2">
                      {PT_GOAL_OPTIONS.map((option) => {
                        const active = selectedGoalIds.includes(option.id);
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => handleToggleGoalOption(option.id)}
                            className={`w-full text-left p-3 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                              active
                                ? 'border-rose-600 bg-rose-50/70 ring-1 ring-rose-600'
                                : 'border-slate-200 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div>
                              <p className="text-xs sm:text-sm font-bold text-slate-900">
                                {option.title}
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">{option.subtitle}</p>
                            </div>
                            <div
                              className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 border ${
                                active
                                  ? 'bg-rose-600 border-rose-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {active && <Check className="w-3.5 h-3.5" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {exampleBespokeRoutinePreview.length > 0 && (
                      <div className="mt-3 p-3.5 rounded-xl bg-slate-900 text-white border border-slate-800 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                            <Dumbbell className="w-3.5 h-3.5" />
                            <span>
                              Live Example Routine Preview ({resolvedQuestionnaireMemberGoals.join(' + ')} · {parsedDaysCount}d/wk)
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-300">
                            Calibrated to {Math.round(baseWeightKg)}kg ·{' '}
                            {!Number.isNaN(parsedHeightCm) && parsedHeightCm >= 120
                              ? `${Math.round(parsedHeightCm)}cm`
                              : '175cm'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {exampleBespokeRoutinePreview.slice(0, 2).map((dayPlan) => (
                            <div
                              key={dayPlan.day}
                              className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 space-y-1"
                            >
                              <div className="text-[11px] font-bold text-emerald-300 truncate">
                                {dayPlan.day}: {dayPlan.focusTitle}
                              </div>
                              <ul className="space-y-0.5 text-[10px] text-slate-200">
                                {dayPlan.exercises.slice(0, 3).map((ex) => (
                                  <li key={ex.id} className="flex items-center justify-between gap-2">
                                    <span className="truncate">{ex.title}</span>
                                    <span className="font-mono text-amber-200 shrink-0">
                                      {ex.sets}×{ex.reps} @ {ex.weightKg}kg
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Dynamic Follow-Up 3A: Fat Loss Specifics */}
                  {hasFatLossSelected && (
                    <div className="animate-section-reveal p-3.5 rounded-xl bg-white border border-rose-200 space-y-2.5">
                      <label className="block text-xs font-bold text-rose-900">
                        Fat Loss &amp; Body Composition Focus — Which of these apply to you?{' '}
                        <span className="text-rose-600">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {FAT_LOSS_FOCUS_AREAS.map((area) => {
                          const active = fatLossFocusAreas.includes(area);
                          return (
                            <button
                              key={area}
                              type="button"
                              onClick={() =>
                                toggleMultiItem(fatLossFocusAreas, setFatLossFocusAreas, area)
                              }
                              className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                active
                                  ? 'bg-rose-600 text-white border-rose-600 font-semibold'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              <span>{area}</span>
                              {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Dynamic Follow-Up 3B: Strength & Muscle Specifics */}
                  {hasStrengthSelected && (
                    <div className="animate-section-reveal p-3.5 rounded-xl bg-white border border-slate-300 space-y-2.5">
                      <label className="block text-xs font-bold text-slate-900">
                        Strength, Muscle &amp; Lifting Focus — What would you love to build most?{' '}
                        <span className="text-rose-600">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {STRENGTH_FOCUS_AREAS.map((area) => {
                          const active = strengthFocusAreas.includes(area);
                          return (
                            <button
                              key={area}
                              type="button"
                              onClick={() =>
                                toggleMultiItem(strengthFocusAreas, setStrengthFocusAreas, area)
                              }
                              className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                active
                                  ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              <span>{area}</span>
                              {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Dynamic Follow-Up 3C: Running / Endurance Specifics */}
                  {hasRunningSelected && (
                    <div className="animate-section-reveal p-3.5 rounded-xl bg-white border border-emerald-200 space-y-2.5">
                      <label className="block text-xs font-bold text-emerald-950">
                        Running &amp; Stamina Focus — Where is your running currently at?{' '}
                        <span className="text-rose-600">*</span>
                      </label>
                      <div className="grid grid-cols-1 gap-2">
                        {RUNNING_CURRENT_ABILITY.map((abil) => {
                          const active = runningCurrentAbility === abil;
                          return (
                            <button
                              key={abil}
                              type="button"
                              onClick={() => setRunningCurrentAbility(abil)}
                              className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                active
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              <span>{abil}</span>
                              {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Concrete 90-Day Vision */}
                  {selectedGoalIds.length > 0 && (
                    <div className="animate-section-reveal pt-1">
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Your 90-Day Vision: If we fast-forward 12 weeks, what specific result would
                        make you thrilled you started? (Optional)
                      </label>
                      <input
                        type="text"
                        value={specificMilestone}
                        onChange={(e) => setSpecificMilestone(e.target.value)}
                        placeholder="e.g. Drop 8kg before my holiday, deadlift 100kg pain-free, or run Irchester parkrun under 26 mins"
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 4: DEEP EMOTIONAL MOTIVATION & COMMITMENT HORIZON   */}
              {/* ========================================================= */}
              {unlockedStage >= 4 && (
                <div
                  ref={(el) => {
                    stageRefs.current[4] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Flame className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        Your Deeper &ldquo;Why&rdquo; &amp; Commitment Horizon
                      </h3>
                    </div>
                    {isStage4Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      Why Is Achieving This Goal Meaningful to You Right Now? (Select all that apply){' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {MOTIVATION_DRIVERS.map((driver) => {
                        const active = motivationDrivers.includes(driver);
                        return (
                          <button
                            key={driver}
                            type="button"
                            onClick={() =>
                              toggleMultiItem(motivationDrivers, setMotivationDrivers, driver)
                            }
                            className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <span>{driver}</span>
                            {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-slate-200/80">
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          Honest Reflection: How Do You Feel About Where Things Will Be in 6 Months
                          If Nothing Changes? <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 gap-2">
                          {IF_NOTHING_CHANGES_OPTIONS.map((opt) => {
                            const active = ifNothingChanges === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setIfNothingChanges(opt)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'border-rose-600 bg-rose-50/80 text-rose-900 ring-1 ring-rose-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{opt}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 1-10 Importance Scale */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-semibold text-slate-800">
                            On a Scale of 1–10, How Important Is Reaching This Goal to You?
                          </label>
                          <span className="font-mono text-xs font-bold text-rose-700">
                            {goalImportanceScore} / 10
                          </span>
                        </div>
                        <div className="grid grid-cols-10 gap-1">
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                            <button
                              key={num}
                              type="button"
                              onClick={() => setGoalImportanceScore(num)}
                              className={`py-2 text-xs font-mono font-bold rounded-md border transition-all cursor-pointer ${
                                goalImportanceScore === num
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              {num}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Variable Time Period (1 / 2 / 3 / 4 Weeks for Frequent Calorie Adjustments) */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1">
                          Variable Calorie &amp; Nutrition Adjustment Period (1 / 2 / 3 / 4 Weeks){' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <p className="text-[11px] text-slate-600 mb-2">
                          Select your review cycle length (1, 2, 3, or 4 weeks) as your daily
                          calories will be adjusted frequently based on your progress.
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                          {[
                            '1 Week (Frequent Calorie Adjustments)',
                            '2 Weeks (Bi-Weekly Calorie Adjustments)',
                            '3 Weeks (3-Week Calorie Adjustment Block)',
                            '4 Weeks (4-Week Calorie Adjustment Block)',
                          ].map((wkOpt) => {
                            const active = timeframeCommitment === wkOpt;
                            return (
                              <button
                                key={wkOpt}
                                type="button"
                                onClick={() => setTimeframeCommitment(wkOpt)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-bold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                                    : 'bg-white text-slate-800 border-slate-300 hover:border-slate-500'
                                }`}
                              >
                                <span>{wkOpt.split(' (')[0]}</span>
                                {active && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                              </button>
                            );
                          })}
                        </div>

                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          Or Select a Longer Coaching Timeframe Commitment:{' '}
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {TIMEFRAME_OPTIONS.map((tf) => {
                            const active = timeframeCommitment === tf;
                            return (
                              <button
                                key={tf}
                                type="button"
                                onClick={() => setTimeframeCommitment(tf)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{tf}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 5: PAST ATTEMPTS & ROOT OBSTACLES                   */}
              {/* ========================================================= */}
              {unlockedStage >= 5 && (
                <div
                  ref={(el) => {
                    stageRefs.current[5] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        What You&apos;ve Tried Before &amp; What Stopped You
                      </h3>
                    </div>
                    {isStage5Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      Which Approaches Have You Tried in the Past? (Select all that apply){' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {PAST_METHODS_TRIED.map((meth) => {
                        const active = pastMethodsTried.includes(meth);
                        return (
                          <button
                            key={meth}
                            type="button"
                            onClick={() =>
                              toggleMultiItem(pastMethodsTried, setPastMethodsTried, meth)
                            }
                            className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                              active
                                ? 'border-rose-600 bg-rose-50/80 text-rose-900 ring-1 ring-rose-600 font-semibold'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <span>{meth}</span>
                            {active && <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80">
                      <label className="block text-xs font-semibold text-slate-800 mb-2">
                        What Were the Biggest Obstacles That Caused You to Stop or Plateau? (Select
                        all that apply) <span className="text-rose-600">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {PAST_OBSTACLES_OPTIONS.map((obs) => {
                          const active = pastObstacles.includes(obs);
                          return (
                            <button
                              key={obs}
                              type="button"
                              onClick={() =>
                                toggleMultiItem(pastObstacles, setPastObstacles, obs)
                              }
                              className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                active
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              <span>{obs}</span>
                              {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 6: PAR-Q MEDICAL READINESS & CLINICAL SCREENING     */}
              {/* ========================================================= */}
              {unlockedStage >= 6 && (
                <div
                  ref={(el) => {
                    stageRefs.current[6] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        PAR-Q Medical Readiness &amp; Health Screening
                      </h3>
                    </div>
                    {isStage6Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      Physical Activity Readiness (PAR-Q): Do any of the following apply to you?{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {PARQ_MEDICAL_OPTIONS.map((med) => {
                        const active = parqSelections.includes(med);
                        return (
                          <button
                            key={med}
                            type="button"
                            onClick={() =>
                              toggleExclusiveCleared(
                                parqSelections,
                                setParqSelections,
                                med,
                                'Cleared for exercise — No known medical conditions'
                              )
                            }
                            className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                              active
                                ? med.startsWith('Cleared')
                                  ? 'bg-emerald-700 text-white border-emerald-700 font-semibold'
                                  : 'border-rose-600 bg-rose-50/90 text-rose-900 ring-1 ring-rose-600 font-semibold'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <span>{med}</span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Dynamic Medical Follow-Up */}
                  {hasMedicalFlag && (
                    <div className="animate-section-reveal p-3.5 rounded-xl bg-white border border-rose-200 space-y-2">
                      <label className="block text-xs font-bold text-rose-900">
                        Confidential Medical / Medication / GP Clearance Details{' '}
                        <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={parqMedicalNotes}
                        onChange={(e) => setParqMedicalNotes(e.target.value)}
                        placeholder="Please briefly note medication, blood pressure status, or doctor guidance so we keep training 100% safe..."
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 7: ORTHOPAEDIC JOINT, SPINE & POSTURE SCREENING     */}
              {/* ========================================================= */}
              {unlockedStage >= 7 && (
                <div
                  ref={(el) => {
                    stageRefs.current[7] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        Joint Health, Biomechanics &amp; Posture Screening
                      </h3>
                    </div>
                    {isStage7Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      Do You Have Any Current or Past Joint Niggles We Should Tailor Exercises Around?{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {JOINT_CONSIDERATIONS.map((item) => {
                        const active = jointSelections.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() =>
                              toggleExclusiveCleared(
                                jointSelections,
                                setJointSelections,
                                item,
                                'No current injuries — pain-free movement across all joints'
                              )
                            }
                            className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                              active
                                ? item.startsWith('No current')
                                  ? 'bg-emerald-700 text-white border-emerald-700 font-semibold'
                                  : 'border-rose-600 bg-rose-50/80 text-rose-900 ring-1 ring-rose-600 font-semibold'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <span>{item}</span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Dynamic Joint Follow-Up */}
                  {hasJointNiggle && (
                    <div className="animate-section-reveal p-3.5 rounded-xl bg-white border border-rose-200 space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-rose-900 mb-2">
                          How Does This Joint / Movement Issue Behave?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {PAIN_SEVERITY_OPTIONS.map((sev) => {
                            const active = painSeverity === sev;
                            return (
                              <button
                                key={sev}
                                type="button"
                                onClick={() => setPainSeverity(sev)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{sev}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1">
                          Specific Movements That Trigger It or Physio Notes (Optional)
                        </label>
                        <input
                          type="text"
                          value={injuryDetailNote}
                          onChange={(e) => setInjuryDetailNote(e.target.value)}
                          placeholder="e.g. Deep knee flexion hurts left knee — box squats and trap-bar deadlifts feel much better"
                          className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                        />
                      </div>
                    </div>
                  )}

                  {/* Posture & Mobility */}
                  <div className="pt-2 border-t border-slate-200/80">
                      <label className="block text-xs font-semibold text-slate-800 mb-2">
                        Posture &amp; Mobility Check: Which of these do you notice day-to-day?{' '}
                        <span className="text-rose-600">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {POSTURE_FLEXIBILITY_OPTIONS.map((pos) => {
                          const active = postureSelections.includes(pos);
                          return (
                            <button
                              key={pos}
                              type="button"
                              onClick={() =>
                                toggleMultiItem(postureSelections, setPostureSelections, pos)
                              }
                              className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                active
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              <span>{pos}</span>
                              {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 8: TRAINING HISTORY, CONFIDENCE & EXERCISE TASTES   */}
              {/* ========================================================= */}
              {unlockedStage >= 8 && (
                <div
                  ref={(el) => {
                    stageRefs.current[8] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Dumbbell className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        Training Experience, Gym Confidence &amp; Exercise Preferences
                      </h3>
                    </div>
                    {isStage8Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      How Often Have You Exercised Over the Past 6 Months?{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {CURRENT_FREQUENCY_OPTIONS.map((freq) => {
                        const active = currentFrequency === freq;
                        return (
                          <button
                            key={freq}
                            type="button"
                            onClick={() => setCurrentFrequency(freq)}
                            className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <span>{freq}</span>
                            {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-slate-200/80">
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          How Confident Do You Feel With Free Weights &amp; Barbell Lifts?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {BARBELL_CONFIDENCE_OPTIONS.map((conf) => {
                            const active = barbellConfidence === conf.label;
                            return (
                              <button
                                key={conf.id}
                                type="button"
                                onClick={() => setBarbellConfidence(conf.label)}
                                className={`p-3 rounded-xl border text-left transition-all flex items-start justify-between gap-2.5 cursor-pointer ${
                                  active
                                    ? 'border-rose-600 bg-rose-50/70 ring-1 ring-rose-600'
                                    : 'border-slate-200 bg-white hover:border-slate-400'
                                }`}
                              >
                                <div>
                                  <p className="text-xs sm:text-sm font-bold text-slate-900">
                                    {conf.label}
                                  </p>
                                  <p className="text-[11px] text-slate-500 mt-0.5">{conf.desc}</p>
                                </div>
                                <div
                                  className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                                    active
                                      ? 'bg-rose-600 border-rose-600 text-white'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {active && <Check className="w-3 h-3" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          Which Training Styles Sound Most Enjoyable or Appealing to You?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {ENJOYED_TRAINING_STYLES.map((st) => {
                            const active = enjoyedStyles.includes(st);
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() =>
                                  toggleMultiItem(enjoyedStyles, setEnjoyedStyles, st)
                                }
                                className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{st}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          Anything You Dread or Prefer Not to Do in Workouts?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {DISLIKED_EXERCISES.map((dis) => {
                            const active = dislikedExercises.includes(dis);
                            return (
                              <button
                                key={dis}
                                type="button"
                                onClick={() =>
                                  toggleMultiItem(dislikedExercises, setDislikedExercises, dis)
                                }
                                className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'border-rose-600 bg-rose-50/80 text-rose-900 ring-1 ring-rose-600 font-semibold'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{dis}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 9: SLEEP QUALITY, STRESS LOAD & ENERGY PHYSIOLOGY   */}
              {/* ========================================================= */}
              {unlockedStage >= 9 && (
                <div
                  ref={(el) => {
                    stageRefs.current[9] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        Sleep Quality, Daily Stress Load &amp; Energy Curve
                      </h3>
                    </div>
                    {isStage9Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      How Would You Describe Your Typical Nightly Sleep?{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {SLEEP_ENERGY_OPTIONS.map((slp) => {
                        const active = sleepAndEnergy === slp;
                        return (
                          <button
                            key={slp}
                            type="button"
                            onClick={() => setSleepAndEnergy(slp)}
                            className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <span>{slp}</span>
                            {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-slate-200/80">
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          How High Is Your Typical Work &amp; Life Stress Load?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {STRESS_LOAD_OPTIONS.map((str) => {
                            const active = stressLoad === str;
                            return (
                              <button
                                key={str}
                                type="button"
                                onClick={() => setStressLoad(str)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'border-rose-600 bg-rose-50/80 text-rose-900 ring-1 ring-rose-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{str}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          When Does Your Energy Peak vs. Dip During the Day?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {ENERGY_CURVE_OPTIONS.map((ec) => {
                            const active = energyCurve === ec;
                            return (
                              <button
                                key={ec}
                                type="button"
                                onClick={() => setEnergyCurve(ec)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{ec}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 10: NUTRITION, PROTEIN, CRAVINGS & MEAL PREP AUDIT  */}
              {/* ========================================================= */}
              {unlockedStage >= 10 && (
                <div
                  ref={(el) => {
                    stageRefs.current[10] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Utensils className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        Nutrition, Protein, Cravings &amp; Daily Eating Audit
                      </h3>
                    </div>
                    {isStage10Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      Which Best Describes Your Current Daily Eating Structure?{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {EATING_PATTERN_OPTIONS.map((pat) => {
                        const active = eatingPattern === pat;
                        return (
                          <button
                            key={pat}
                            type="button"
                            onClick={() => setEatingPattern(pat)}
                            className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <span>{pat}</span>
                            {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-slate-200/80">
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          How Consistent Is Your Daily Protein Intake?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {PROTEIN_HYDRATION_OPTIONS.map((pro) => {
                            const active = proteinHydration === pro;
                            return (
                              <button
                                key={pro}
                                type="button"
                                onClick={() => setProteinHydration(pro)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'border-rose-600 bg-rose-50/80 text-rose-900 ring-1 ring-rose-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{pro}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          Which Nutrition Traps or Cravings Trip You Up Most Often? (Select all that
                          apply) <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {NUTRITION_CHALLENGES.map((chal) => {
                            const active = nutritionChallenges.includes(chal);
                            return (
                              <button
                                key={chal}
                                type="button"
                                onClick={() =>
                                  toggleMultiItem(
                                    nutritionChallenges,
                                    setNutritionChallenges,
                                    chal
                                  )
                                }
                                className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{chal}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          Dietary Preferences or Allergies <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {DIETARY_PREFERENCES.map((diet) => {
                            const active = dietaryPreference === diet;
                            return (
                              <button
                                key={diet}
                                type="button"
                                onClick={() => setDietaryPreference(diet)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'border-rose-600 bg-rose-50/80 text-rose-900 ring-1 ring-rose-600'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{diet}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          How Do You Prefer to Handle Cooking &amp; Meals?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {MEAL_PREP_STYLE_OPTIONS.map((mp) => {
                            const active = mealPrepStyle === mp;
                            return (
                              <button
                                key={mp}
                                type="button"
                                onClick={() => setMealPrepStyle(mp)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{mp}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 11: COACHING PSYCHOLOGY & ACCOUNTABILITY SUPPORT    */}
              {/* ========================================================= */}
              {unlockedStage >= 11 && (
                <div
                  ref={(el) => {
                    stageRefs.current[11] = el;
                  }}
                  className="animate-section-reveal rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Brain className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        Coaching Psychology &amp; How You Like to Be Supported
                      </h3>
                    </div>
                    {isStage11Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      What Coaching Style Brings Out the Very Best in You?{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {COACHING_PSYCHOLOGY_STYLES.map((style) => {
                        const active = coachingPsychology === style.label;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => setCoachingPsychology(style.label)}
                            className={`p-3 rounded-xl border text-left transition-all flex items-start justify-between gap-2.5 cursor-pointer ${
                              active
                                ? 'border-rose-600 bg-rose-50/70 ring-1 ring-rose-600'
                                : 'border-slate-200 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div>
                              <p className="text-xs sm:text-sm font-bold text-slate-900">
                                {style.label}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">{style.desc}</p>
                            </div>
                            <div
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                                active
                                  ? 'bg-rose-600 border-rose-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80">
                      <label className="block text-xs font-semibold text-slate-800 mb-2">
                        Which Between-Session Accountability Tools Would Help You Most? (Select all
                        that apply) <span className="text-rose-600">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ACCOUNTABILITY_SUPPORT_OPTIONS.map((acc) => {
                          const active = accountabilitySupport.includes(acc);
                          return (
                            <button
                              key={acc}
                              type="button"
                              onClick={() =>
                                toggleMultiItem(
                                  accountabilitySupport,
                                  setAccountabilitySupport,
                                  acc
                                )
                              }
                              className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                active
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              <span>{acc}</span>
                              {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* STAGE 12: COACHING PATHWAY, WEEKLY SCHEDULE & SUBMISSION  */}
              {/* ========================================================= */}
              {unlockedStage >= 12 && (
                <div
                  ref={(el) => {
                    stageRefs.current[12] = el;
                  }}
                  className="animate-section-reveal rounded-xl border-2 border-slate-900 bg-slate-50 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase text-slate-900">
                        Preferred Coaching Format, Weekly Availability &amp; Start Date
                      </h3>
                    </div>
                    {isStage12Complete && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        <span>Ready to Generate Your Blueprint</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                      Which Coaching Environment Appeals to You Most?{' '}
                      <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 gap-2">
                      {COACHING_ENVIRONMENT_OPTIONS.map((env) => {
                        const active = preferredFormat === env.id;
                        return (
                          <button
                            key={env.id}
                            type="button"
                            onClick={() => setPreferredFormat(env.id)}
                            className={`p-3 rounded-xl border text-left transition-all flex items-start justify-between gap-3 cursor-pointer ${
                              active
                                ? 'border-rose-600 bg-rose-50/70 ring-1 ring-rose-600'
                                : 'border-slate-200 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div>
                              <p className="text-xs sm:text-sm font-bold text-slate-900">
                                {env.label}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">{env.desc}</p>
                            </div>
                            <div
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                                active
                                  ? 'bg-rose-600 border-rose-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-slate-200/80">
                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          How Many Coached Sessions Per Week Can You Realistically Commit To?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {WEEKLY_COMMITMENT_OPTIONS.map((wk) => {
                            const active = weeklySessions === wk;
                            return (
                              <button
                                key={wk}
                                type="button"
                                onClick={() => setWeeklySessions(wk)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{wk}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          Which Days / Time Windows Suit Your Schedule Best? (Select all that apply){' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {PREFERRED_TIME_WINDOWS.map((tw) => {
                            const active = preferredTimeWindows.includes(tw);
                            return (
                              <button
                                key={tw}
                                type="button"
                                onClick={() =>
                                  toggleMultiItem(
                                    preferredTimeWindows,
                                    setPreferredTimeWindows,
                                    tw
                                  )
                                }
                                className={`p-2.5 rounded-lg border text-left text-xs font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'border-rose-600 bg-rose-50/80 text-rose-900 ring-1 ring-rose-600 font-semibold'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{tw}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-2">
                          When Would You Ideally Like to Get Started?{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {START_READINESS_OPTIONS.map((sr) => {
                            const active = startReadiness === sr;
                            return (
                              <button
                                key={sr}
                                type="button"
                                onClick={() => setStartReadiness(sr)}
                                className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span>{sr}</span>
                                {active && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-800 mb-1">
                          Any Final Questions, Partner Names, or Notes for Coach Collett? (Optional)
                        </label>
                        <textarea
                          rows={2}
                          value={personalCoachNote}
                          onChange={(e) => setPersonalCoachNote(e.target.value)}
                          placeholder="Anything else you'd like Coach Collett to know before your first session or consultation..."
                          className="w-full px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                        />
                      </div>
                    </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* ALWAYS-VISIBLE CONTINUE & SUBMIT QUESTIONNAIRE PANEL      */}
              {/* ========================================================= */}
              <div className="rounded-xl border-2 border-slate-900 bg-slate-900 text-white p-4 sm:p-5 space-y-3 shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-rose-400 font-semibold">
                      {unlockedStage < 12
                        ? 'Progressive Personal Trainer Consultation'
                        : 'All Consultation Sections Unlocked'}
                    </p>
                    <h4 className="font-display text-base sm:text-lg font-bold uppercase text-white">
                      {unlockedStage < 12
                        ? 'Continue Answering or Submit Your Questionnaire Now'
                        : 'Ready to Generate Your Personalised PT Blueprint'}
                    </h4>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {unlockedStage < 12
                    ? 'New sections unlock automatically as you complete each part above — or click "Unlock Next Section" below to expand more questions, or "Complete & Submit Questionnaire" right away to generate your tailored coaching plan.'
                    : 'Click below to complete your consultation and generate your personalised JSC PT & Performance blueprint, daily calorie & protein targets, and recommended coaching pathway.'}
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                  {unlockedStage < 12 && (
                    <button
                      type="button"
                      onClick={handleUnlockNextStage}
                      className="py-3 px-4 text-xs sm:text-sm font-bold uppercase tracking-wide rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Unlock Next Section</span>
                      <ArrowRight className="w-4 h-4 text-rose-400" />
                    </button>
                  )}

                  <button
                    type="submit"
                    className="flex-1 py-3.5 px-5 text-xs sm:text-sm font-bold uppercase tracking-wide rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Complete &amp; Submit Goals Questionnaire</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </div>
            </form>
          ) : (
            /* ============================================================= */
            /* PERSONALISED CLIENT DIAGNOSTIC & 12-WEEK COACHING BLUEPRINT   */
            /* ============================================================= */
            <div ref={resultsRef} className="animate-section-reveal space-y-5">
              <div className="p-4 sm:p-5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-mono uppercase tracking-wider text-emerald-800 font-bold">
                    Questionnaire Sent to Trainer Admin · {displayClientName} ({displayLocalTown})
                  </p>
                  <h3 className="font-display text-lg sm:text-xl font-bold uppercase text-slate-900">
                    Recommended Pathway: {primaryGoalObj.recommendedProgram}
                  </h3>
                  <p className="text-xs sm:text-sm text-emerald-950 leading-relaxed">
                    Your newly completed questionnaire and contact details (
                    {clientEmail.trim() || clientContact.trim() || 'Recorded'}) have been sent
                    directly to the Trainer Admin alerting Coach Collett to a new potential client!
                  </p>
                </div>
              </div>

              {/* Tailored Daily Nutrition, Macro & Hydration Prescription */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-1">
                  <span className="text-[11px] font-mono uppercase text-rose-400 font-semibold">
                    Daily Calorie Target
                  </span>
                  <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums">
                    {suggestedDailyCalories.toLocaleString()} kcal
                  </p>
                  <p className="text-[11px] text-slate-300">
                    {hasFatLossSelected ? 'Sustainable fat-loss deficit' : 'Performance & lean muscle'}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-1">
                  <span className="text-[11px] font-mono uppercase text-emerald-400 font-semibold">
                    Daily Protein Goal
                  </span>
                  <p className="font-mono text-xl sm:text-2xl font-bold tabular-nums">
                    {suggestedDailyProteinGrams}g / day
                  </p>
                  <p className="text-[11px] text-slate-300">
                    ~{perMealProteinGrams}g per meal across 3 meals
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-1">
                  <span className="text-[11px] font-mono uppercase text-amber-400 font-semibold">
                    Carbs &amp; Healthy Fats
                  </span>
                  <p className="font-mono text-lg sm:text-xl font-bold tabular-nums">
                    {suggestedCarbsGrams}g C · {suggestedFatsGrams}g F
                  </p>
                  <p className="text-[11px] text-slate-300">
                    Balanced performance fuel around workouts
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-1">
                  <span className="text-[11px] font-mono uppercase text-sky-400 font-semibold">
                    Coaching Format
                  </span>
                  <p className="text-xs sm:text-sm font-bold text-white leading-snug pt-0.5">
                    {displayPreferredFormat}
                  </p>
                  <p className="text-[11px] text-slate-300">{displayStartReadiness}</p>
                </div>
              </div>

              {/* 5-Pillar Clinical & Coaching Breakdown */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-3.5 text-xs sm:text-sm">
                <div className="space-y-2 pt-0.5">
                  <p className="text-xs font-mono uppercase text-slate-500 font-bold">
                    01 · Weekly Training Split &amp; Bespoke Schedule ({resolvedQuestionnaireMemberGoals.join(' + ')})
                  </p>
                  <p className="text-slate-800 leading-relaxed">
                    {primaryGoalObj.weeklyBlueprint} Preferred training windows:{' '}
                    <strong className="text-slate-900">
                      {displayPreferredTimeWindows.join(' · ')}
                    </strong>{' '}
                    (aligned with your <strong className="text-slate-900">{displayWorkShift}</strong>{' '}
                    and <strong className="text-slate-900">{displayEnergyCurve.toLowerCase()}</strong>).
                  </p>
                  {exampleBespokeRoutinePreview.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {exampleBespokeRoutinePreview.map((dayPlan) => (
                        <div
                          key={dayPlan.day}
                          className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1"
                        >
                          <div className="text-[11px] font-bold text-slate-900">
                            {dayPlan.day}: {dayPlan.focusTitle}
                          </div>
                          <ul className="space-y-0.5 text-[10px] text-slate-600">
                            {dayPlan.exercises.slice(0, 3).map((ex) => (
                              <li key={ex.id} className="flex items-center justify-between gap-2">
                                <span className="truncate">{ex.title}</span>
                                <span className="font-mono font-bold text-slate-900 shrink-0">
                                  {ex.sets}×{ex.reps} @ {ex.weightKg}kg
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1 pt-2.5 border-t border-slate-200">
                  <p className="text-xs font-mono uppercase text-slate-500 font-bold">
                    02 · Biomechanics, Joint &amp; PAR-Q Exercise Tailoring
                  </p>
                  <p className="text-slate-800 leading-relaxed">
                    Confidence level: <strong className="text-slate-900">{displayBarbellConfidence}</strong>.
                    Joint screening:{' '}
                    <strong className="text-slate-900">{displayJointSelections.join(', ')}</strong>
                    {painSeverity ? ` (${painSeverity})` : ''}
                    {injuryDetailNote.trim() ? ` — "${injuryDetailNote.trim()}"` : ''}. Posture focus:{' '}
                    <strong className="text-slate-900">{displayPostureSelections.join(', ')}</strong>. We
                    will prioritise the training styles you enjoy ({displayEnjoyedStyles.join(', ')}) and
                    eliminate what you dislike ({displayDislikedExercises.join(', ')}).
                  </p>
                </div>

                <div className="space-y-1 pt-2.5 border-t border-slate-200">
                  <p className="text-xs font-mono uppercase text-slate-500 font-bold">
                    03 · Nutrition &amp; Cravings Gameplan ({displayDietaryPreference})
                  </p>
                  <p className="text-slate-800 leading-relaxed">
                    Designed for <strong className="text-slate-900">{displayMealPrepStyle.toLowerCase()}</strong>.
                    To overcome <strong className="text-slate-900">{displayNutritionChallenges.join(', ').toLowerCase()}</strong>,
                    we will anchor your day with {perMealProteinGrams}g+ protein per meal and use the
                    in-app AI Meal Photo Scanner for effortless calorie &amp; macro accountability.
                  </p>
                </div>

                <div className="space-y-1 pt-2.5 border-t border-slate-200">
                  <p className="text-xs font-mono uppercase text-rose-700 font-bold">
                    04 · Projected 12-Week Outcome &amp; Accountability Protocol
                  </p>
                  <p className="text-slate-800 leading-relaxed">
                    {primaryGoalObj.expectedOutcome12Weeks}
                    {weightDeltaKg !== null
                      ? ` Target weight change: ${weightDeltaKg > 0 ? `+${weightDeltaKg}` : weightDeltaKg}kg.`
                      : ''}
                    {specificMilestone.trim()
                      ? ` Focused on your 90-day vision: "${specificMilestone.trim()}".`
                      : ''}{' '}
                    Accountability support active:{' '}
                    <strong className="text-slate-900">{displayAccountabilitySupport.join(' · ')}</strong>.
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToTrainingOffers(
                      '#offers',
                      primaryGoalObj.mappedCategory as OfferCategory
                    );
                  }}
                  className="flex-1 py-3 px-5 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <span>View Matching Training Offers &amp; Book</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToTrainingOffers('#fitness-hub', 'all');
                  }}
                  className="py-3 px-4 text-xs sm:text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Open Client Macro &amp; Progress Hub
                </button>

                {onOpenWhatsAppModal && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenWhatsAppModal();
                    }}
                    className="py-3 px-4 text-xs sm:text-sm font-semibold text-white bg-[#25D366] hover:bg-[#1da851] rounded-xl transition-colors cursor-pointer"
                  >
                    Join Our WhatsApp Group
                  </button>
                )}
              </div>

              {/* Official Business Social Channels */}
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Follow JSC PT &amp; Performance on Instagram, Facebook &amp; Socials:
                </p>
                <BusinessSocialLinksBar variant="footer" />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <button
                  type="button"
                  onClick={handleResetQuestionnaire}
                  className="hover:text-slate-900 underline cursor-pointer"
                >
                  Review or Edit Questionnaire Answers
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  Close Window
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Persistent Sticky Bottom Completion & Submit Bar */}
        {!isSubmitted && (
          <div className="bg-slate-50 border-t border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2">
              {unlockedStage < 12 ? (
                <button
                  type="button"
                  onClick={handleUnlockNextStage}
                  className="px-3.5 py-2 text-xs font-bold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next Section</span>
                  <ArrowRight className="w-3.5 h-3.5 text-rose-600" />
                </button>
              ) : (
                <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>All sections unlocked</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleFinalSubmit()}
                className="px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold uppercase tracking-wide text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-all inline-flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>Complete &amp; Submit Goals</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
