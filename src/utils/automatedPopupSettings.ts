import { UserAccessTier } from '../firebase';

export type BuiltInAutomatedPopupId =
  | 'intro_6_session_package_offer'
  | 'claim_14_day_access'
  | 'test_data_flash'
  | 'irchester_parkrun_promo'
  | 'basic_macro_goal_questionnaire'
  | 'weekly_sunday_checkin'
  | 'goals_discovery_questionnaire'
  | 'whatsapp_community_invite'
  | 'fat_bastard_meal_alert'
  | 'custom_admin_announcement';

export type AutomatedPopupId = BuiltInAutomatedPopupId | string;

export const BUILT_IN_POPUP_IDS: BuiltInAutomatedPopupId[] = [
  'intro_6_session_package_offer',
  'test_data_flash',
  'claim_14_day_access',
  'irchester_parkrun_promo',
  'basic_macro_goal_questionnaire',
  'weekly_sunday_checkin',
  'goals_discovery_questionnaire',
  'whatsapp_community_invite',
  'fat_bastard_meal_alert',
  'custom_admin_announcement',
];

export type PopupTargetAudience =
  | 'all_users'
  | 'unregistered_or_no_booking_24h'
  | 'unregistered_visitors'
  | 'visitors_free_or_new_registered'
  | 'unrecognised_no_cookie'
  | 'registered_free'
  | 'paid_clients'
  | 'registered_all';

export type PopupTargetPage =
  | 'all_pages'
  | 'home'
  | 'diary'
  | 'fitness-hub'
  | 'fitness-tracker'
  | 'fitness-tracker-2'
  | 'meal-photo-ai'
  | 'meal-tracker-pro'
  | 'client-profile'
  | 'workout-schedule'
  | 'social-badges';

export type PopupTriggerType =
  | 'time_on_page'
  | 'scroll_depth'
  | 'on_registration'
  | 'on_booking'
  | 'on_registration_or_booking'
  | 'weekly_sunday_due'
  | 'exit_intent'
  | 'manual_only';

export type PopupFrequencyMode =
  | 'every_page_view'
  | 'once_per_visit'
  | 'max_n_per_visit'
  | 'once_per_day'
  | 'once_per_week'
  | 'once_ever'
  | 'custom_cooldown';

export interface AutomatedPopupRuleConfig {
  id: AutomatedPopupId;
  name: string;
  description: string;
  badgeCategory: string;
  enabled: boolean;
  audience: PopupTargetAudience;
  excludeAdmins: boolean;
  pages: PopupTargetPage[];
  triggerType: PopupTriggerType;
  delaySeconds: number;
  scrollThresholdPx: number;
  autoCloseSeconds: number; // 0 = stays open until dismissed
  frequencyMode: PopupFrequencyMode;
  maxTimesPerVisit: number;
  cooldownMinutes: number;
  // Optional custom content for custom_admin_announcement and AI-generated popups
  customHeadline?: string;
  customSubheadline?: string;
  customOfferPriceTag?: string;
  customBody?: string;
  customHighlights?: string[];
  customCtaLabel?: string;
  customCtaTargetPage?: PopupTargetPage;
  customFootnote?: string;
  isCustomGenerated?: boolean;
  createdAtIso?: string;
  generationPromptSummary?: string;
  // Optional single-meal calorie threshold for fat_bastard_meal_alert (default: 900 kcal)
  calorieThresholdKcal?: number;
}

export interface AutomatedPopupGlobalConfig {
  masterEnabled: boolean;
  updatedAtIso: string;
  updatedByEmail: string;
  rules: Record<AutomatedPopupId, AutomatedPopupRuleConfig>;
}

export interface PopupImpressionRecord {
  sessionCount: number;
  totalCount: number;
  lastShownAtMs: number;
  lastShownDateIso: string;
}

export const AUTOMATED_POPUP_CONFIG_STORAGE_KEY = 'collett_admin_automated_popup_config_v1';
export const AUTOMATED_POPUP_IMPRESSIONS_STORAGE_KEY =
  'collett_automated_popup_impressions_v1';
export const AUTOMATED_POPUP_CONFIG_UPDATED_EVENT = 'collett-automated-popup-config-updated';

export const POPUP_AUDIENCE_OPTIONS: {
  id: PopupTargetAudience;
  label: string;
  description: string;
}[] = [
  {
    id: 'all_users',
    label: 'All Visitors & Members',
    description: 'Shown to everyone regardless of login or registration status',
  },
  {
    id: 'unregistered_or_no_booking_24h',
    label: 'Unregistered OR Registered With No Bookings Within 24h',
    description:
      'Shown to users who have not registered yet OR have registered but have not booked any sessions within 24 hours of registering',
  },
  {
    id: 'unregistered_visitors',
    label: 'Unregistered / Guest Visitors Only',
    description: 'Shown only to visitors who are not signed into a registered member account',
  },
  {
    id: 'visitors_free_or_new_registered',
    label: 'Free / Unlogged-In Visitors + Newly Registered (Pre-Questionnaire / Pre-Planner)',
    description:
      'Shown to Free Users, visitors not yet logged in, and newly registered users who have not yet completed the questionnaire or run the AI Meal Planner',
  },
  {
    id: 'unrecognised_no_cookie',
    label: 'Brand-New Visitors (No Registration Cookie)',
    description: 'Shown only to visitors with no active login and no browser registration cookie',
  },
  {
    id: 'registered_all',
    label: 'All Registered Clients (Free Trial + Paid)',
    description: 'Shown only to logged-in registered clients (both 1-week trial and paid clients)',
  },
  {
    id: 'registered_free',
    label: 'Registered Free / 1-Week Trial Users Only',
    description: 'Shown only to registered users who have not yet upgraded to a paid session pack',
  },
  {
    id: 'paid_clients',
    label: 'Paid Clients Only',
    description: 'Shown exclusively to active paid personal training clients',
  },
];

export const POPUP_PAGE_OPTIONS: {
  id: PopupTargetPage;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'all_pages', label: 'All Pages (Global)', shortLabel: 'All Pages' },
  { id: 'home', label: 'Home Page', shortLabel: 'Home' },
  { id: 'diary', label: 'Booking Diary & Offers', shortLabel: 'Diary' },
  { id: 'fitness-hub', label: 'Fitness Tracker (Legacy)', shortLabel: 'Fitness Tracker' },
  { id: 'fitness-tracker', label: 'Fitness Tracker', shortLabel: 'Fitness Tracker' },
  { id: 'meal-photo-ai', label: 'AI Meal Scanner', shortLabel: 'AI Meal Scanner' },
  { id: 'meal-tracker-pro', label: 'AI Meal Planner', shortLabel: 'AI Meal Planner' },
  { id: 'client-profile', label: 'Client Profile & Benchmarks', shortLabel: 'Client Profile' },
  { id: 'workout-schedule', label: 'Workout Schedule Planner', shortLabel: 'Workout Schedule' },
  { id: 'social-badges', label: 'Social Feed & Badges', shortLabel: 'Social & Badges' },
];

export const POPUP_TRIGGER_OPTIONS: {
  id: PopupTriggerType;
  label: string;
  description: string;
}[] = [
  {
    id: 'time_on_page',
    label: 'After Duration on Page (Timer)',
    description: 'Opens automatically after the user stays on the target page for X seconds',
  },
  {
    id: 'scroll_depth',
    label: 'On Page Scroll Depth (Pixels + Optional Delay)',
    description: 'Opens when the user scrolls past X pixels on the target page',
  },
  {
    id: 'exit_intent',
    label: 'Exit Intent (Mouse Leaves Top of Viewport)',
    description: 'Opens when the visitor moves their cursor toward the browser tab bar to leave',
  },
  {
    id: 'on_registration_or_booking',
    label: 'On Account Registration OR Session Booking',
    description: 'Opens automatically right after registering an account or confirming a booking',
  },
  {
    id: 'on_registration',
    label: 'On Account Registration Only',
    description: 'Opens automatically when a new user registers an account',
  },
  {
    id: 'on_booking',
    label: 'On Session Booking Confirmation Only',
    description: 'Opens automatically when a user books a training session',
  },
  {
    id: 'weekly_sunday_due',
    label: 'Weekly Sunday Check-In Due (Schedule Trigger)',
    description: 'Opens when a client has not yet completed their Weekly Sunday Check-In',
  },
  {
    id: 'manual_only',
    label: 'Manual Click Only (Disable Auto-Trigger)',
    description: 'Never pops up automatically — only opens when the user clicks its button',
  },
];

export const POPUP_FREQUENCY_OPTIONS: {
  id: PopupFrequencyMode;
  label: string;
  description: string;
}[] = [
  {
    id: 'every_page_view',
    label: 'Every Page View / Every Trigger',
    description: 'Shows each time the user visits a matching page or triggers the event',
  },
  {
    id: 'once_per_visit',
    label: 'Once Per Visit (Browser Session)',
    description: 'Shows at most 1 time during the user’s current browser session',
  },
  {
    id: 'max_n_per_visit',
    label: 'Up to N Times Per Visit (Configurable)',
    description: 'Shows up to a custom number of times per visit with an optional cooldown',
  },
  {
    id: 'once_per_day',
    label: 'Once Per Day (24-Hour Cooldown)',
    description: 'Shows at most once per calendar day (24 hours)',
  },
  {
    id: 'once_per_week',
    label: 'Once Per Week (7-Day / Sunday Cycle)',
    description: 'Shows at most once per 7-day week',
  },
  {
    id: 'custom_cooldown',
    label: 'Custom Cooldown Interval (Minutes)',
    description: 'Waits at least X minutes before showing the popup again',
  },
  {
    id: 'once_ever',
    label: 'Once Ever Per Device / Browser',
    description: 'Never shows again on the same browser once seen',
  },
];

export const DEFAULT_AUTOMATED_POPUP_RULES: Record<
  AutomatedPopupId,
  AutomatedPopupRuleConfig
> = {
  intro_6_session_package_offer: {
    id: 'intro_6_session_package_offer',
    name: 'Introductory Offer: Free 30 Min Consultation and 4 hours 1-1 Personal Training for £100',
    description:
      'Offers a Free 30 Min Consultation and 4 hours 1-1 Personal Training for £100 (replacing the old 30 minute consultation and 4 Introduction to... classes with 1-1 personal training slots).',
    badgeCategory: 'Introductory Offer (£100)',
    enabled: true,
    audience: 'unregistered_or_no_booking_24h',
    excludeAdmins: true,
    pages: ['diary'],
    triggerType: 'time_on_page',
    delaySeconds: 20,
    scrollThresholdPx: 0,
    autoCloseSeconds: 0,
    frequencyMode: 'once_per_visit',
    maxTimesPerVisit: 1,
    cooldownMinutes: 0,
  },
  claim_14_day_access: {
    id: 'claim_14_day_access',
    name: 'Request Free 1-Week Trial Popup',
    description:
      'Prompts visitors exploring the Fitness Tracker to request access for a Free 1-Week Trial (7 days).',
    badgeCategory: 'Lead Capture & Trial Conversion',
    enabled: true,
    audience: 'unregistered_visitors',
    excludeAdmins: true,
    pages: ['fitness-hub', 'fitness-tracker'],
    triggerType: 'time_on_page',
    delaySeconds: 6,
    scrollThresholdPx: 120,
    autoCloseSeconds: 0,
    frequencyMode: 'max_n_per_visit',
    maxTimesPerVisit: 2,
    cooldownMinutes: 0,
  },
  test_data_flash: {
    id: 'test_data_flash',
    name: 'Sample Test Data Preview Flash Banner',
    description:
      'Brief floating notice on the Fitness Tracker page only for non-signed-in users letting them know they are viewing sample test data.',
    badgeCategory: 'Visitor Onboarding Notice',
    enabled: true,
    audience: 'unregistered_visitors',
    excludeAdmins: true,
    pages: ['fitness-tracker'],
    triggerType: 'time_on_page',
    delaySeconds: 0,
    scrollThresholdPx: 0,
    autoCloseSeconds: 5,
    frequencyMode: 'every_page_view',
    maxTimesPerVisit: 50,
    cooldownMinutes: 0,
  },
  irchester_parkrun_promo: {
    id: 'irchester_parkrun_promo',
    name: 'Saturday Irchester parkrun Free Community Invite',
    description:
      'Invites visitors and members to join the free Saturday 08:40 Irchester Country parkrun meet-up.',
    badgeCategory: 'Community Event Promo',
    enabled: true,
    audience: 'all_users',
    excludeAdmins: true,
    pages: ['diary'],
    triggerType: 'scroll_depth',
    delaySeconds: 0,
    scrollThresholdPx: 80,
    autoCloseSeconds: 0,
    frequencyMode: 'once_per_visit',
    maxTimesPerVisit: 1,
    cooldownMinutes: 60,
  },
  basic_macro_goal_questionnaire: {
    id: 'basic_macro_goal_questionnaire',
    name: 'Basic Macro & Specific Goal Calculator Popup',
    description:
      'Calculates personalised daily calories, protein, carbs, and fats when a client registers or books a session.',
    badgeCategory: 'Client Macro Onboarding',
    enabled: true,
    audience: 'all_users',
    excludeAdmins: true,
    pages: ['all_pages'],
    triggerType: 'on_registration_or_booking',
    delaySeconds: 1,
    scrollThresholdPx: 100,
    autoCloseSeconds: 0,
    frequencyMode: 'every_page_view',
    maxTimesPerVisit: 3,
    cooldownMinutes: 0,
  },
  weekly_sunday_checkin: {
    id: 'weekly_sunday_checkin',
    name: 'Weekly Sunday Measurement & Benchmark Check-In Modal',
    description:
      'Prompts registered clients to log their weekly Sunday bodyweight, waist size, and key lift benchmarks.',
    badgeCategory: 'Client Retention & Benchmarking',
    enabled: true,
    audience: 'registered_all',
    excludeAdmins: true,
    pages: ['client-profile'],
    triggerType: 'weekly_sunday_due',
    delaySeconds: 0,
    scrollThresholdPx: 0,
    autoCloseSeconds: 0,
    frequencyMode: 'once_per_week',
    maxTimesPerVisit: 1,
    cooldownMinutes: 1440,
  },
  goals_discovery_questionnaire: {
    id: 'goals_discovery_questionnaire',
    name: 'Interactive Client Goals Discovery & Plan Finder',
    description:
      'Step-by-step goal discovery wizard matching visitors with 1-to-1 PT, Duo Sessions, or Raunds Group Coaching.',
    badgeCategory: 'Goal Discovery & Consultation',
    enabled: true,
    audience: 'unregistered_visitors',
    excludeAdmins: true,
    pages: ['home', 'diary'],
    triggerType: 'manual_only',
    delaySeconds: 20,
    scrollThresholdPx: 300,
    autoCloseSeconds: 0,
    frequencyMode: 'once_per_visit',
    maxTimesPerVisit: 1,
    cooldownMinutes: 60,
  },
  whatsapp_community_invite: {
    id: 'whatsapp_community_invite',
    name: 'Join Official WhatsApp Squad Group Popup',
    description:
      'Direct invite modal to join the Collett PT WhatsApp channels for session updates and duo partner matching.',
    badgeCategory: 'Community & WhatsApp Squad',
    enabled: true,
    audience: 'all_users',
    excludeAdmins: true,
    pages: ['home', 'social-badges'],
    triggerType: 'manual_only',
    delaySeconds: 30,
    scrollThresholdPx: 400,
    autoCloseSeconds: 0,
    frequencyMode: 'once_per_visit',
    maxTimesPerVisit: 1,
    cooldownMinutes: 120,
  },
  fat_bastard_meal_alert: {
    id: 'fat_bastard_meal_alert',
    name: 'Fat Bastard Alert (>900 kcal Meal Alert)',
    description:
      'High-calorie single-meal alert popup shown on the AI Meal Scanner when an analysed meal exceeds the configured calorie threshold (default 900 kcal), or on page rules below. Turned OFF by default.',
    badgeCategory: 'AI Meal Alert (>900 kcal)',
    enabled: false,
    audience: 'all_users',
    excludeAdmins: true,
    pages: ['meal-photo-ai'],
    triggerType: 'manual_only',
    delaySeconds: 0,
    scrollThresholdPx: 0,
    autoCloseSeconds: 0,
    frequencyMode: 'every_page_view',
    maxTimesPerVisit: 50,
    cooldownMinutes: 0,
    calorieThresholdKcal: 900,
  },
  custom_admin_announcement: {
    id: 'custom_admin_announcement',
    name: 'Custom Studio Promo / Announcement Popup',
    description:
      'Bespoke promotional or studio announcement popup with custom headline, message, and call-to-action button.',
    badgeCategory: 'Custom Admin Broadcast',
    enabled: false,
    audience: 'all_users',
    excludeAdmins: true,
    pages: ['home'],
    triggerType: 'time_on_page',
    delaySeconds: 8,
    scrollThresholdPx: 150,
    autoCloseSeconds: 0,
    frequencyMode: 'once_per_visit',
    maxTimesPerVisit: 1,
    cooldownMinutes: 60,
    customHeadline: 'New 6-Week Strength & Conditioning Block Now Open!',
    customBody:
      'Spaces are now live for our upcoming 1-to-1 and Small Group Strength & Fat-Loss blocks at 10 Park Rd, Raunds. Reserve your preferred training slots in the diary today.',
    customCtaLabel: 'View Available Training Slots →',
    customCtaTargetPage: 'diary',
  },
};

export const DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG: AutomatedPopupGlobalConfig = {
  masterEnabled: true,
  updatedAtIso: new Date().toISOString(),
  updatedByEmail: 'jsc.pt.performance@gmail.com',
  rules: DEFAULT_AUTOMATED_POPUP_RULES,
};

// In-memory session counter per popup ID so 'once_per_visit' and 'max_n_per_visit' work reliably within the tab session
const sessionImpressionsMemory: Record<string, number> = {};

export function loadAutomatedPopupConfig(): AutomatedPopupGlobalConfig {
  if (typeof window === 'undefined') {
    return DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG;
  }
  try {
    const raw = window.localStorage.getItem(AUTOMATED_POPUP_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG;
    }

    const mergedRules: Record<AutomatedPopupId, AutomatedPopupRuleConfig> = {
      ...DEFAULT_AUTOMATED_POPUP_RULES,
    };

    (Object.keys(DEFAULT_AUTOMATED_POPUP_RULES) as AutomatedPopupId[]).forEach((id) => {
      const def = DEFAULT_AUTOMATED_POPUP_RULES[id];
      const savedRule = parsed.rules?.[id];
      if (savedRule && typeof savedRule === 'object') {
        if (id === 'test_data_flash' && parsed.testDataFlashReinstatedV2 !== true) {
          mergedRules[id] = { ...def };
          return;
        }
        mergedRules[id] = {
          ...def,
          ...savedRule,
          id,
          excludeAdmins: true,
          audience:
            id === 'test_data_flash'
              ? 'unregistered_visitors'
              : savedRule.audience || def.audience,
          pages:
            id === 'test_data_flash'
              ? ['fitness-tracker']
              : Array.isArray(savedRule.pages) && savedRule.pages.length > 0
                ? savedRule.pages
                : def.pages,
          delaySeconds:
            typeof savedRule.delaySeconds === 'number' && savedRule.delaySeconds >= 0
              ? savedRule.delaySeconds
              : def.delaySeconds,
          scrollThresholdPx:
            typeof savedRule.scrollThresholdPx === 'number' && savedRule.scrollThresholdPx >= 0
              ? savedRule.scrollThresholdPx
              : def.scrollThresholdPx,
          autoCloseSeconds:
            typeof savedRule.autoCloseSeconds === 'number' && savedRule.autoCloseSeconds >= 0
              ? savedRule.autoCloseSeconds
              : def.autoCloseSeconds,
          maxTimesPerVisit:
            typeof savedRule.maxTimesPerVisit === 'number' && savedRule.maxTimesPerVisit >= 1
              ? savedRule.maxTimesPerVisit
              : def.maxTimesPerVisit,
          cooldownMinutes:
            typeof savedRule.cooldownMinutes === 'number' && savedRule.cooldownMinutes >= 0
              ? savedRule.cooldownMinutes
              : def.cooldownMinutes,
          ...(id === 'fat_bastard_meal_alert'
            ? {
                calorieThresholdKcal:
                  typeof savedRule.calorieThresholdKcal === 'number' &&
                  savedRule.calorieThresholdKcal >= 300
                    ? savedRule.calorieThresholdKcal
                    : def.calorieThresholdKcal ?? 900,
              }
            : {}),
        };
      }
    });

    // Also preserve any custom / Gemini-generated popups stored in parsed.rules
    if (parsed.rules && typeof parsed.rules === 'object') {
      Object.keys(parsed.rules).forEach((id) => {
        if (mergedRules[id]) return;
        const savedRule = parsed.rules[id];
        if (savedRule && typeof savedRule === 'object' && savedRule.name) {
          mergedRules[id] = {
            ...DEFAULT_AUTOMATED_POPUP_RULES.custom_admin_announcement,
            ...savedRule,
            id,
            isCustomGenerated: true,
            excludeAdmins: true,
            pages:
              Array.isArray(savedRule.pages) && savedRule.pages.length > 0
                ? savedRule.pages
                : ['home'],
            delaySeconds:
              typeof savedRule.delaySeconds === 'number' && savedRule.delaySeconds >= 0
                ? savedRule.delaySeconds
                : 8,
            scrollThresholdPx:
              typeof savedRule.scrollThresholdPx === 'number' && savedRule.scrollThresholdPx >= 0
                ? savedRule.scrollThresholdPx
                : 150,
            autoCloseSeconds:
              typeof savedRule.autoCloseSeconds === 'number' && savedRule.autoCloseSeconds >= 0
                ? savedRule.autoCloseSeconds
                : 0,
            maxTimesPerVisit:
              typeof savedRule.maxTimesPerVisit === 'number' && savedRule.maxTimesPerVisit >= 1
                ? savedRule.maxTimesPerVisit
                : 1,
            cooldownMinutes:
              typeof savedRule.cooldownMinutes === 'number' && savedRule.cooldownMinutes >= 0
                ? savedRule.cooldownMinutes
                : 60,
          };
        }
      });
    }

    return {
      masterEnabled:
        typeof parsed.masterEnabled === 'boolean'
          ? parsed.masterEnabled
          : DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG.masterEnabled,
      updatedAtIso:
        typeof parsed.updatedAtIso === 'string'
          ? parsed.updatedAtIso
          : DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG.updatedAtIso,
      updatedByEmail:
        typeof parsed.updatedByEmail === 'string'
          ? parsed.updatedByEmail
          : DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG.updatedByEmail,
      rules: mergedRules,
    };
  } catch {
    return DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG;
  }
}

export function saveAutomatedPopupConfig(config: AutomatedPopupGlobalConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const normalizedConfig: AutomatedPopupGlobalConfig = {
      ...config,
      rules: {
        ...config.rules,
        ...(config.rules.test_data_flash
          ? {
              test_data_flash: {
                ...config.rules.test_data_flash,
                audience: 'unregistered_visitors',
                pages: ['fitness-tracker'],
                excludeAdmins: true,
              },
            }
          : {}),
      },
    };
    window.localStorage.setItem(
      AUTOMATED_POPUP_CONFIG_STORAGE_KEY,
      JSON.stringify({ ...normalizedConfig, testDataFlashReinstatedV2: true })
    );
    window.dispatchEvent(
      new CustomEvent(AUTOMATED_POPUP_CONFIG_UPDATED_EVENT, { detail: normalizedConfig })
    );
  } catch {
    // ignore storage errors
  }
}

export function loadAllPopupImpressionRecords(): Record<
  AutomatedPopupId,
  PopupImpressionRecord
> {
  const empty: Record<AutomatedPopupId, PopupImpressionRecord> = {
    intro_6_session_package_offer: {
      sessionCount: 0,
      totalCount: 0,
      lastShownAtMs: 0,
      lastShownDateIso: '',
    },
    claim_14_day_access: { sessionCount: 0, totalCount: 0, lastShownAtMs: 0, lastShownDateIso: '' },
    test_data_flash: { sessionCount: 0, totalCount: 0, lastShownAtMs: 0, lastShownDateIso: '' },
    irchester_parkrun_promo: {
      sessionCount: 0,
      totalCount: 0,
      lastShownAtMs: 0,
      lastShownDateIso: '',
    },
    basic_macro_goal_questionnaire: {
      sessionCount: 0,
      totalCount: 0,
      lastShownAtMs: 0,
      lastShownDateIso: '',
    },
    weekly_sunday_checkin: {
      sessionCount: 0,
      totalCount: 0,
      lastShownAtMs: 0,
      lastShownDateIso: '',
    },
    goals_discovery_questionnaire: {
      sessionCount: 0,
      totalCount: 0,
      lastShownAtMs: 0,
      lastShownDateIso: '',
    },
    whatsapp_community_invite: {
      sessionCount: 0,
      totalCount: 0,
      lastShownAtMs: 0,
      lastShownDateIso: '',
    },
    fat_bastard_meal_alert: {
      sessionCount: 0,
      totalCount: 0,
      lastShownAtMs: 0,
      lastShownDateIso: '',
    },
    custom_admin_announcement: {
      sessionCount: 0,
      totalCount: 0,
      lastShownAtMs: 0,
      lastShownDateIso: '',
    },
  };

  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(AUTOMATED_POPUP_IMPRESSIONS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const allKeys = new Set<string>([
      ...Object.keys(empty),
      ...(parsed && typeof parsed === 'object' ? Object.keys(parsed) : []),
      ...Object.keys(sessionImpressionsMemory),
    ]);
    allKeys.forEach((id) => {
      const rec = parsed?.[id];
      const memCount = sessionImpressionsMemory[id] || 0;
      if (rec && typeof rec === 'object') {
        empty[id] = {
          sessionCount: memCount,
          totalCount: typeof rec.totalCount === 'number' ? rec.totalCount : memCount,
          lastShownAtMs: typeof rec.lastShownAtMs === 'number' ? rec.lastShownAtMs : 0,
          lastShownDateIso: typeof rec.lastShownDateIso === 'string' ? rec.lastShownDateIso : '',
        };
      } else {
        empty[id] = {
          sessionCount: memCount,
          totalCount: memCount,
          lastShownAtMs: 0,
          lastShownDateIso: '',
        };
      }
    });
    return empty;
  } catch {
    return empty;
  }
}

export function recordPopupImpression(id: AutomatedPopupId): void {
  sessionImpressionsMemory[id] = (sessionImpressionsMemory[id] || 0) + 1;
  if (typeof window === 'undefined') return;
  try {
    const current = loadAllPopupImpressionRecords();
    const prev = current[id] || {
      sessionCount: 0,
      totalCount: 0,
      lastShownAtMs: 0,
      lastShownDateIso: '',
    };
    const now = Date.now();
    const todayIso = new Date(now).toISOString().slice(0, 10);
    current[id] = {
      sessionCount: sessionImpressionsMemory[id],
      totalCount: prev.totalCount + 1,
      lastShownAtMs: now,
      lastShownDateIso: todayIso,
    };
    window.localStorage.setItem(AUTOMATED_POPUP_IMPRESSIONS_STORAGE_KEY, JSON.stringify(current));
    window.dispatchEvent(new CustomEvent(AUTOMATED_POPUP_CONFIG_UPDATED_EVENT));
  } catch {
    // ignore
  }
}

export function resetAllPopupImpressions(popupId?: AutomatedPopupId): void {
  if (popupId) {
    sessionImpressionsMemory[popupId] = 0;
  } else {
    Object.keys(sessionImpressionsMemory).forEach((k) => {
      sessionImpressionsMemory[k] = 0;
    });
  }
  if (typeof window === 'undefined') return;
  try {
    if (!popupId) {
      window.localStorage.removeItem(AUTOMATED_POPUP_IMPRESSIONS_STORAGE_KEY);
      window.sessionStorage.removeItem('collett_parkrun_popup_shown_this_visit');
    } else {
      const current = loadAllPopupImpressionRecords();
      current[popupId] = {
        sessionCount: 0,
        totalCount: 0,
        lastShownAtMs: 0,
        lastShownDateIso: '',
      };
      window.localStorage.setItem(
        AUTOMATED_POPUP_IMPRESSIONS_STORAGE_KEY,
        JSON.stringify(current)
      );
      if (popupId === 'irchester_parkrun_promo') {
        window.sessionStorage.removeItem('collett_parkrun_popup_shown_this_visit');
      }
    }
    window.dispatchEvent(new CustomEvent(AUTOMATED_POPUP_CONFIG_UPDATED_EVENT));
  } catch {
    // ignore
  }
}

export function doesPopupMatchAudience(
  rule: AutomatedPopupRuleConfig,
  context: {
    isRegisteredClient: boolean;
    isRecognisedByCookie: boolean;
    userAccessTier: UserAccessTier;
    isTrainerAdmin: boolean;
    hasBookedWithin24Hours?: boolean;
    hasClearedTestData?: boolean;
    hasRegisteredCompletedQuestionnaire?: boolean;
    hasRegisteredRunMealPlanner?: boolean;
  }
): boolean {
  // Never auto-trigger popups to Admin users; Admin users only view/change popups from the Admin Panel
  if (
    context.isTrainerAdmin ||
    context.userAccessTier === 'admin' ||
    context.userAccessTier === 'developer'
  ) {
    return false;
  }

  switch (rule.audience) {
    case 'all_users':
      return true;
    case 'unregistered_or_no_booking_24h':
      return !context.hasBookedWithin24Hours;
    case 'unregistered_visitors':
      return !context.isRegisteredClient;
    case 'visitors_free_or_new_registered':
      if (!context.isRegisteredClient) {
        return true;
      }
      if (context.hasClearedTestData) {
        return false;
      }
      return (
        !context.hasRegisteredCompletedQuestionnaire && !context.hasRegisteredRunMealPlanner
      );
    case 'unrecognised_no_cookie':
      return !context.isRegisteredClient && !context.isRecognisedByCookie;
    case 'registered_all':
      return context.isRegisteredClient;
    case 'registered_free':
      return context.isRegisteredClient && context.userAccessTier === 'free';
    case 'paid_clients':
      return (
        context.isRegisteredClient &&
        (context.userAccessTier === 'paid' || context.userAccessTier === 'paying_user')
      );
    default:
      return true;
  }
}

export function doesPopupMatchPage(
  rule: AutomatedPopupRuleConfig,
  effectivePageKey: PopupTargetPage
): boolean {
  if (rule.pages.includes('all_pages')) return true;
  if (
    effectivePageKey === 'fitness-tracker' &&
    (rule.pages.includes('fitness-tracker') || rule.pages.includes('fitness-tracker-2'))
  ) {
    return true;
  }
  return rule.pages.includes(effectivePageKey);
}

export function doesPopupPassFrequencyCheck(rule: AutomatedPopupRuleConfig): boolean {
  const records = loadAllPopupImpressionRecords();
  const rec = records[rule.id] || {
    sessionCount: 0,
    totalCount: 0,
    lastShownAtMs: 0,
    lastShownDateIso: '',
  };
  const now = Date.now();
  const todayIso = new Date(now).toISOString().slice(0, 10);

  // Check optional cooldownMinutes across all modes if cooldownMinutes > 0 and already shown at least once
  if (
    rule.cooldownMinutes > 0 &&
    rec.lastShownAtMs > 0 &&
    rule.frequencyMode !== 'every_page_view'
  ) {
    const elapsedMinutes = (now - rec.lastShownAtMs) / 60000;
    if (elapsedMinutes < rule.cooldownMinutes) {
      return false;
    }
  }

  switch (rule.frequencyMode) {
    case 'every_page_view':
      return true;
    case 'once_per_visit':
      return rec.sessionCount < 1;
    case 'max_n_per_visit':
      return rec.sessionCount < Math.max(1, rule.maxTimesPerVisit);
    case 'once_per_day':
      return rec.lastShownDateIso !== todayIso;
    case 'once_per_week': {
      if (!rec.lastShownAtMs) return true;
      const daysSince = (now - rec.lastShownAtMs) / (1000 * 60 * 60 * 24);
      return daysSince >= 7;
    }
    case 'custom_cooldown': {
      if (!rec.lastShownAtMs) return true;
      const elapsedMinutes = (now - rec.lastShownAtMs) / 60000;
      return elapsedMinutes >= Math.max(1, rule.cooldownMinutes);
    }
    case 'once_ever':
      return rec.totalCount < 1;
    default:
      return true;
  }
}

export function canAutoTriggerPopup(
  config: AutomatedPopupGlobalConfig,
  popupId: AutomatedPopupId,
  context: {
    effectivePageKey: PopupTargetPage;
    isRegisteredClient: boolean;
    isRecognisedByCookie: boolean;
    userAccessTier: UserAccessTier;
    isTrainerAdmin: boolean;
    hasBookedWithin24Hours?: boolean;
    hasBookedIntroOffer?: boolean;
    hasClearedTestData?: boolean;
    hasRegisteredCompletedQuestionnaire?: boolean;
    hasRegisteredRunMealPlanner?: boolean;
    expectedTriggerTypes: PopupTriggerType[];
  }
): { allowed: boolean; rule: AutomatedPopupRuleConfig } {
  const rule = config.rules[popupId] || DEFAULT_AUTOMATED_POPUP_RULES[popupId];
  if (!rule) {
    return { allowed: false, rule: DEFAULT_AUTOMATED_POPUP_RULES.custom_admin_announcement };
  }
  // Never auto-trigger popups for Admin users; Admins only open popups when they select to view/change them in the Admin Panel
  if (
    context.isTrainerAdmin ||
    context.userAccessTier === 'admin' ||
    context.userAccessTier === 'developer'
  ) {
    return { allowed: false, rule };
  }
  if (popupId === 'intro_6_session_package_offer' && context.hasBookedIntroOffer) {
    return { allowed: false, rule };
  }
  if (!config.masterEnabled || !rule.enabled) {
    return { allowed: false, rule };
  }
  if (rule.triggerType === 'manual_only') {
    return { allowed: false, rule };
  }
  if (!context.expectedTriggerTypes.includes(rule.triggerType)) {
    return { allowed: false, rule };
  }
  if (!doesPopupMatchAudience(rule, context)) {
    return { allowed: false, rule };
  }
  if (!doesPopupMatchPage(rule, context.effectivePageKey)) {
    return { allowed: false, rule };
  }
  if (!doesPopupPassFrequencyCheck(rule)) {
    return { allowed: false, rule };
  }
  return { allowed: true, rule };
}
