import { DiarySlot, OfferCategory, SessionFormat, TrainingOffer } from '../types';

export type DayOfWeekKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DayOfWeekMeta {
  key: DayOfWeekKey;
  dayIndex: number; // 0 = Monday ... 6 = Sunday
  shortLabel: string;
  fullLabel: string;
}

export const DAYS_OF_WEEK_META: DayOfWeekMeta[] = [
  { key: 'mon', dayIndex: 0, shortLabel: 'Mon', fullLabel: 'Monday' },
  { key: 'tue', dayIndex: 1, shortLabel: 'Tue', fullLabel: 'Tuesday' },
  { key: 'wed', dayIndex: 2, shortLabel: 'Wed', fullLabel: 'Wednesday' },
  { key: 'thu', dayIndex: 3, shortLabel: 'Thu', fullLabel: 'Thursday' },
  { key: 'fri', dayIndex: 4, shortLabel: 'Fri', fullLabel: 'Friday' },
  { key: 'sat', dayIndex: 5, shortLabel: 'Sat', fullLabel: 'Saturday' },
  { key: 'sun', dayIndex: 6, shortLabel: 'Sun', fullLabel: 'Sunday' },
];

export type TrainingBlockId = 'early_morning' | 'morning' | 'afternoon' | 'evening_peak';

export type TrainingBlockAvailabilityStatus = 'open' | 'full' | 'closed';

export interface TrainingBlockSlotConfig {
  blockId: TrainingBlockId;
  blockLabel: string;
  blockWindow: string;
  startTime: string; // "06:30", "09:30", "13:00", "17:30"
  durationMinutes: number;
  status: TrainingBlockAvailabilityStatus;
  customPricePence?: number; // Optional override for this specific block; defaults to offer.pricePence
  spotsAvailable: number;
  studioZone: string;
}

export interface OfferAdminConfigItem {
  offerId: string;
  category: OfferCategory;
  title: string;
  signatureDayKey: DayOfWeekKey;
  signatureDayLabel: string;
  shortSubtitle: string;
  description: string;
  highlights: string[];
  pricePence: number; // Default 2500 (£25.00/hr)
  fourWeekBlockPricePence: number; // Default 9000 (£90 for 4x 1-to-1 sessions)
  durationMinutes: number;
  maxParticipants: number;
  sessionFormat: SessionFormat;
  location: string;
  /**
   * Availability for each day of the week -> each of the 4 training blocks
   */
  weeklyBlocksByDay: Record<DayOfWeekKey, TrainingBlockSlotConfig[]>;
}

export interface OneToOneAdminConfigStore {
  version: number;
  updatedAtIso: string;
  offersById: Record<string, OfferAdminConfigItem>;
}

export const ONE_TO_ONE_ADMIN_STORAGE_KEY = 'collett_1to1_offers_admin_config_v5';
export const ONE_TO_ONE_ADMIN_MODE_KEY = 'collett_admin_edit_mode_unlocked_v1';

function buildDefaultBlocksForDay(
  dayKey: DayOfWeekKey,
  signatureDayKey: DayOfWeekKey,
  defaultStudioZone: string,
  defaultMaxParticipants: number
): TrainingBlockSlotConfig[] {
  const isSignatureDay = dayKey === signatureDayKey;
  const isWeekend = dayKey === 'sat' || dayKey === 'sun';

  return [
    {
      blockId: 'early_morning',
      blockLabel: 'Early Morning',
      blockWindow: '06:00 – 08:30',
      startTime: isSignatureDay ? '06:30' : '07:00',
      durationMinutes: 60,
      status: isWeekend && dayKey === 'sun' ? 'closed' : 'open',
      spotsAvailable: defaultMaxParticipants,
      studioZone: defaultStudioZone,
    },
    {
      blockId: 'morning',
      blockLabel: 'Morning',
      blockWindow: '09:00 – 12:00',
      startTime: isSignatureDay ? '09:30' : '10:00',
      durationMinutes: 60,
      status: 'open',
      spotsAvailable: defaultMaxParticipants,
      studioZone: defaultStudioZone,
    },
    {
      blockId: 'afternoon',
      blockLabel: 'Afternoon',
      blockWindow: '12:30 – 16:00',
      startTime: isSignatureDay ? '13:00' : '13:30',
      durationMinutes: 60,
      status: isWeekend ? 'closed' : 'open',
      spotsAvailable: defaultMaxParticipants,
      studioZone: defaultStudioZone,
    },
    {
      blockId: 'evening_peak',
      blockLabel: 'Evening Peak',
      blockWindow: '17:00 – 20:30',
      startTime: isSignatureDay ? '17:30' : '18:00',
      durationMinutes: 60,
      status: isWeekend ? 'closed' : 'open',
      spotsAvailable: defaultMaxParticipants,
      studioZone: defaultStudioZone,
    },
  ];
}

function buildWeeklyMap(
  signatureDayKey: DayOfWeekKey,
  defaultStudioZone: string,
  defaultMaxParticipants: number
): Record<DayOfWeekKey, TrainingBlockSlotConfig[]> {
  return {
    mon: buildDefaultBlocksForDay('mon', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    tue: buildDefaultBlocksForDay('tue', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    wed: buildDefaultBlocksForDay('wed', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    thu: buildDefaultBlocksForDay('thu', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    fri: buildDefaultBlocksForDay('fri', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    sat: buildDefaultBlocksForDay('sat', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    sun: buildDefaultBlocksForDay('sun', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
  };
}

function buildIntroClassBlocksForDay(
  dayKey: DayOfWeekKey,
  signatureDayKey: DayOfWeekKey,
  defaultStudioZone: string,
  defaultMaxParticipants: number
): TrainingBlockSlotConfig[] {
  const isSignatureDay = dayKey === signatureDayKey;
  return [
    {
      blockId: 'morning',
      blockLabel: '11:00am Morning Session',
      blockWindow: '11:00 – 12:00',
      startTime: '11:00',
      durationMinutes: 60,
      status: isSignatureDay ? 'open' : 'closed',
      spotsAvailable: defaultMaxParticipants,
      studioZone: defaultStudioZone,
    },
  ];
}

function buildIntroClassWeeklyMap(
  signatureDayKey: DayOfWeekKey,
  defaultStudioZone: string,
  defaultMaxParticipants: number
): Record<DayOfWeekKey, TrainingBlockSlotConfig[]> {
  return {
    mon: buildIntroClassBlocksForDay('mon', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    tue: buildIntroClassBlocksForDay('tue', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    wed: buildIntroClassBlocksForDay('wed', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    thu: buildIntroClassBlocksForDay('thu', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    fri: buildIntroClassBlocksForDay('fri', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    sat: buildIntroClassBlocksForDay('sat', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
    sun: buildIntroClassBlocksForDay('sun', signatureDayKey, defaultStudioZone, defaultMaxParticipants),
  };
}

export const MAIN_ONE_TO_ONE_OFFER_ID = 'seed_offer_main_1to1';

export const MAIN_ONE_TO_ONE_OFFER: OfferAdminConfigItem = {
  offerId: MAIN_ONE_TO_ONE_OFFER_ID,
  category: 'strength',
  title: '1-to-1 Personal Training',
  signatureDayKey: 'mon',
  signatureDayLabel: 'Available Daily (Mon–Sun · 6am to 8pm)',
  shortSubtitle: 'Main Offering · Bespoke 1-to-1 Personal Training · Any Day & Time',
  description:
    'Our flagship 1-to-1 Personal Training session tailored completely to your goals, fitness level, and schedule. Available any day of the week across all non-specialist hours (dependent on Admin Settings).',
  highlights: [
    'Bespoke 1-to-1 coaching tailored to your exact strength, conditioning, or fat-loss goals',
    'Bookable any day of the week across all available 1-hour slots between 6am and 8pm',
    'Full private studio pod access with tailored programming and live technique coaching',
    'Pay in full by card or choose Cash on the Day (with a 20% card slot deposit)',
  ],
  pricePence: 2500,
  fourWeekBlockPricePence: 9000,
  durationMinutes: 60,
  maxParticipants: 1,
  sessionFormat: '1-on-1',
  location: '10 Park Road Raunds NN9 6JL',
  weeklyBlocksByDay: buildWeeklyMap(
    'mon',
    '10 Park Road Raunds NN9 6JL',
    1
  ),
};

export const DEFAULT_FOUR_ONE_TO_ONE_OFFERS: OfferAdminConfigItem[] = [
  {
    offerId: 'seed_offer_strength',
    category: 'strength',
    title: 'Introduction to Barbell',
    signatureDayKey: 'tue',
    signatureDayLabel: 'Tuesdays · 11:00am–12:00pm',
    shortSubtitle: 'Scheduled Tuesday Session · £15 · 11:00am · Maximum of 5 people',
    description:
      'Build rock-solid strength and complete confidence under the Olympic bar in a calm, ego-free private studio (£15). Scheduled on Tuesdays at 11:00am. Maximum of 5 people per session.',
    highlights: [
      'Maximum of 5 people per session for dedicated hands-on coaching',
      'Step-by-step technique breakdown for Squat, Bench Press, Deadlift & Overhead Press',
      'Scheduled every Tuesday at 11:00am–12:00pm (£15 per session)',
      'Core bracing, breathing mechanics, and joint mobility prep before every lifting block',
      'Structured 12-week beginner progression logbook to track your first barbell milestones',
    ],
    pricePence: 1500,
    fourWeekBlockPricePence: 5400,
    durationMinutes: 60,
    maxParticipants: 5,
    sessionFormat: '1-on-1',
    location: '10 Park Road Raunds NN9 6JL',
    weeklyBlocksByDay: buildIntroClassWeeklyMap(
      'tue',
      '10 Park Road Raunds NN9 6JL',
      5
    ),
  },
  {
    offerId: 'seed_offer_duo',
    category: 'duo',
    title: 'Introduction to Circuit Training',
    signatureDayKey: 'wed',
    signatureDayLabel: 'Wednesdays · 11:00am–12:00pm',
    shortSubtitle: 'Scheduled Wednesday Session · £15 · 11:00am · Maximum of 5 people',
    description:
      'Build all-round cardiovascular stamina, muscular endurance, and general fitness through a structured full-body circuit in a calm, ego-free private studio (£15). Scheduled on Wednesdays at 11:00am. Maximum of 5 people per session.',
    highlights: [
      'Maximum of 5 people per session for dedicated hands-on coaching',
      'Full-body circuit rotating across Kettlebells, Dumbbells, Goblet Squats, Ergs & Core Stations',
      'Scheduled every Wednesday at 11:00am–12:00pm (£15 per session)',
      'Scaled work-to-rest intervals matched to your current fitness level for steady fat loss & stamina',
      'Coaching on posture bracing, breathing control, and safe transitions across every round',
    ],
    pricePence: 1500,
    fourWeekBlockPricePence: 5400,
    durationMinutes: 60,
    maxParticipants: 5,
    sessionFormat: '1-on-1',
    location: '10 Park Road Raunds NN9 6JL',
    weeklyBlocksByDay: buildIntroClassWeeklyMap(
      'wed',
      '10 Park Road Raunds NN9 6JL',
      5
    ),
  },
  {
    offerId: 'seed_offer_nutrition',
    category: 'nutrition_group',
    title: 'Introduction to Strength and Conditioning (Upper body)',
    signatureDayKey: 'thu',
    signatureDayLabel: 'Thursdays · 11:00am–12:00pm',
    shortSubtitle: 'Scheduled Thursday Session · £15 · 11:00am · Maximum of 5 people',
    description:
      'Build rock-solid upper-body strength, shoulder stability, and pressing/pulling confidence in a calm, ego-free private studio (£15). Scheduled on Thursdays at 11:00am. Maximum of 5 people per session.',
    highlights: [
      'Maximum of 5 people per session for dedicated hands-on coaching',
      'Step-by-step coaching across Chest Press, Overhead Press, Rows, Pull-Downs & Core Bracing',
      'Scheduled every Thursday at 11:00am–12:00pm (£15 per session)',
      'Upper-body conditioning finishers and tailored starting weights matched to your posture & joints',
      'Structured sets, tempo mechanics, and scapular control for lasting upper-body progress',
    ],
    pricePence: 1500,
    fourWeekBlockPricePence: 5400,
    durationMinutes: 60,
    maxParticipants: 5,
    sessionFormat: '1-on-1',
    location: '10 Park Road Raunds NN9 6JL',
    weeklyBlocksByDay: buildIntroClassWeeklyMap(
      'thu',
      '10 Park Road Raunds NN9 6JL',
      5
    ),
  },
  {
    offerId: 'seed_offer_runclub',
    category: 'running_club',
    title: 'Introduction to Strength and Conditioning (Lower body)',
    signatureDayKey: 'fri',
    signatureDayLabel: 'Fridays · 11:00am–12:00pm',
    shortSubtitle: 'Scheduled Friday Session · £15 · 11:00am · Maximum of 5 people',
    description:
      'Build rock-solid lower-body power, hip drive, and athletic leg stamina in a calm, ego-free private studio (£15). Scheduled on Fridays at 11:00am. Maximum of 5 people per session.',
    highlights: [
      'Maximum of 5 people per session for dedicated hands-on coaching',
      'Step-by-step coaching across Squats, Deadlifts/RDLs, Split Squats, Glute Drive & Posterior Chain',
      'Scheduled every Friday at 11:00am–12:00pm (£15 per session)',
      'Lower-body conditioning finishers on the sled turf and ergs scaled to your fitness level',
      'Ankle, hip, and knee mobility prep plus safe core bracing mechanics before every lift',
    ],
    pricePence: 1500,
    fourWeekBlockPricePence: 5400,
    durationMinutes: 60,
    maxParticipants: 5,
    sessionFormat: '1-on-1',
    location: '10 Park Road Raunds NN9 6JL',
    weeklyBlocksByDay: buildIntroClassWeeklyMap(
      'fri',
      '10 Park Road Raunds NN9 6JL',
      5
    ),
  },
];

export const ALL_ONE_TO_ONE_OFFERS_WITH_MAIN: OfferAdminConfigItem[] = [
  MAIN_ONE_TO_ONE_OFFER,
  ...DEFAULT_FOUR_ONE_TO_ONE_OFFERS,
];

export function buildDefaultOneToOneAdminStore(): OneToOneAdminConfigStore {
  const offersById: Record<string, OfferAdminConfigItem> = {};
  ALL_ONE_TO_ONE_OFFERS_WITH_MAIN.forEach((item) => {
    offersById[item.offerId] = JSON.parse(JSON.stringify(item));
  });
  return {
    version: 6,
    updatedAtIso: new Date().toISOString(),
    offersById,
  };
}

const PREVIOUS_CLASS_TITLES_TO_REFRESH = new Set([
  'Circuit Training',
  'Introduction to Hydrox Training',
  'Introduction to Hyrox Training',
  'Introduction to Lifting',
  'Introduction to Strength & Conditioning',
]);

export function loadOneToOneAdminConfig(): OneToOneAdminConfigStore {
  const fallback = buildDefaultOneToOneAdminStore();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(ONE_TO_ONE_ADMIN_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<OneToOneAdminConfigStore>;
    if (!parsed || typeof parsed !== 'object' || !parsed.offersById) {
      return fallback;
    }

    const mergedOffersById: Record<string, OfferAdminConfigItem> = {};
    ALL_ONE_TO_ONE_OFFERS_WITH_MAIN.forEach((def) => {
      const saved = parsed.offersById?.[def.offerId];
      if (!saved) {
        mergedOffersById[def.offerId] = def;
      } else {
        const shouldUpgradeCopy =
          PREVIOUS_CLASS_TITLES_TO_REFRESH.has(String(saved.title || '').trim()) ||
          (typeof parsed.version === 'number' && parsed.version < 6 && def.offerId !== 'seed_offer_strength' && def.offerId !== MAIN_ONE_TO_ONE_OFFER_ID);
        mergedOffersById[def.offerId] = {
          ...def,
          ...saved,
          ...(shouldUpgradeCopy
            ? {
                title: def.title,
                description: def.description,
                highlights: def.highlights,
                shortSubtitle: def.shortSubtitle,
              }
            : {
                shortSubtitle: (saved.shortSubtitle || def.shortSubtitle).replace(/^0[1-4]\s*·\s*/, ''),
              }),
          weeklyBlocksByDay: {
            ...def.weeklyBlocksByDay,
            ...(saved.weeklyBlocksByDay || {}),
          },
        };
      }
    });

    // Also preserve any additional custom offers saved by admin
    Object.keys(parsed.offersById).forEach((id) => {
      if (!mergedOffersById[id]) {
        mergedOffersById[id] = parsed.offersById![id];
      }
    });

    return {
      version: 6,
      updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
      offersById: mergedOffersById,
    };
  } catch {
    return fallback;
  }
}

export function saveOneToOneAdminConfig(store: OneToOneAdminConfigStore): void {
  if (typeof window === 'undefined') return;
  try {
    const updated: OneToOneAdminConfigStore = {
      ...store,
      updatedAtIso: new Date().toISOString(),
    };
    window.localStorage.setItem(ONE_TO_ONE_ADMIN_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('collett-1to1-config-updated'));
  } catch {
    // ignore storage errors
  }
}

export function resetOneToOneAdminConfigToDefaults(): OneToOneAdminConfigStore {
  const defaults = buildDefaultOneToOneAdminStore();
  saveOneToOneAdminConfig(defaults);
  return defaults;
}

export function loadAdminEditModeUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ONE_TO_ONE_ADMIN_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAdminEditModeUnlocked(unlocked: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ONE_TO_ONE_ADMIN_MODE_KEY, unlocked ? '1' : '0');
    window.dispatchEvent(new CustomEvent('collett-admin-mode-updated'));
  } catch {
    // ignore
  }
}

/**
 * Given a week offset (0 = This Week, 1 = Next Week, 2 = In 2 Weeks) and dayIndex (0=Mon..6=Sun),
 * returns the YYYY-MM-DD ISO date and formatted British date string.
 */
export function getDateForWeekAndDayIndex(
  weekOffset: number,
  dayIndex: number
): { dateIso: string; shortDateLabel: string; fullDateLabel: string; isPast: boolean } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const currentDayIndex = (today.getDay() + 6) % 7; // 0 = Mon ... 6 = Sun
  const daysAhead = ((dayIndex - currentDayIndex + 7) % 7) || 7;

  const target = new Date(today);
  target.setDate(today.getDate() + daysAhead + Math.max(0, weekOffset) * 7);

  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  const dateIso = `${yyyy}-${mm}-${dd}`;

  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;

  const ddMmYyyy = `${dd}-${mm}-${yyyy}`;
  const weekday = target.toLocaleDateString('en-GB', { weekday: 'short' });

  return {
    dateIso,
    shortDateLabel: ddMmYyyy,
    fullDateLabel: `${weekday}, ${ddMmYyyy}`,
    isPast: dateIso < todayIso,
  };
}

/**
 * Converts a TrainingBlockSlotConfig for a specific Offer + Date into a bookable DiarySlot
 */
export function materializeOneToOneBlockAsDiarySlot(
  offerConfig: OfferAdminConfigItem,
  dayKey: DayOfWeekKey,
  dateIso: string,
  block: TrainingBlockSlotConfig,
  existingBookingsCount = 0
): DiarySlot {
  const cleanDate = dateIso.replace(/-/g, '');
  const cleanTime = block.startTime.replace(':', '');
  const slotId = `pt_1to1_${offerConfig.offerId}_${cleanDate}_${block.blockId}_${cleanTime}`;
  const effectivePricePence =
    typeof block.customPricePence === 'number' && block.customPricePence > 0
      ? block.customPricePence
      : offerConfig.pricePence;
  const maxCap = Math.max(1, block.spotsAvailable || offerConfig.maxParticipants || 1);
  const unavailCheck = isDateAndHourBlockedByAdminUnavailability(dateIso, block.startTime);
  const isBlockedOrClosed = block.status === 'closed' || unavailCheck.blocked;
  const bookedCount =
    block.status === 'full'
      ? maxCap
      : Math.min(maxCap, existingBookingsCount);

  return {
    id: slotId,
    offerId: offerConfig.offerId,
    offerTitle: `${offerConfig.title} — ${block.blockLabel.replace(/^Block \d+ · /, '')}`,
    category: offerConfig.category,
    dateIso,
    startTime: block.startTime,
    durationMinutes: block.durationMinutes || offerConfig.durationMinutes || 60,
    pricePence: effectivePricePence,
    maxCapacity: maxCap,
    bookedCount,
    location: block.studioZone || offerConfig.location,
    status:
      isBlockedOrClosed
        ? 'cancelled'
        : bookedCount >= maxCap || block.status === 'full'
          ? 'full'
          : 'open',
    authorId: 'collett_trainer',
  };
}

/**
 * Synchronizes raw TrainingOffer[] from Firestore/cache with the 4 canonical 1-to-1 offers
 * and any Admin overrides in OneToOneAdminConfigStore.
 */
export function mergeOffersWithOneToOneAdminConfig(
  rawOffers: TrainingOffer[],
  adminStore?: OneToOneAdminConfigStore
): TrainingOffer[] {
  const store = adminStore || loadOneToOneAdminConfig();
  const legacyTitlesToMigrate = new Set([
    'Foundational Strength & Barbell Club',
    '1-to-1 Foundational Strength & Barbell Coaching',
    'Accountability Duo Partner Session',
    '1-to-1 Hyrox & Functional Conditioning PT',
    'Weight Loss & Nutrition Group Session',
    '1-to-1 Weight Loss, Nutrition & Learn to Lift PT',
    'Collett Tempo & Social Running Club',
    '1-to-1 Running Technique, Stamina & Strength PT',
    'Beginner Barbell Club',
    'Beginner Barbell Club (Tuesdays)',
    'Hyrox Training',
    'Hyrox Training (Wednesdays)',
    'Hydrox Training',
    'Circuit Training',
    'Introduction to Hydrox Training',
    'Introduction to Hyrox Training',
    'Learn to Lift',
    'Learn to Lift (Thursday)',
    'Introduction to Lifting',
    'Strength & Conditioning',
    'Strength & Conditioning (Fridays)',
    'Introduction to Strength & Conditioning',
  ]);

  const resultById = new Map<string, TrainingOffer>();

  // Ensure all 4 main 1-to-1 offers exist in canonical order
  DEFAULT_FOUR_ONE_TO_ONE_OFFERS.forEach((def) => {
    const adminItem = store.offersById[def.offerId] || def;
    const rawMatch = rawOffers.find((r) => r.id === def.offerId);

    const isLegacyTitle = Boolean(rawMatch && legacyTitlesToMigrate.has(rawMatch.title));
    const useAdminTitle =
      !rawMatch ||
      isLegacyTitle ||
      adminItem.title !== def.title;

    resultById.set(def.offerId, {
      id: def.offerId,
      title: useAdminTitle ? adminItem.title : rawMatch.title,
      category: def.category,
      description:
        adminItem.description || rawMatch?.description || def.description,
      pricePence: adminItem.pricePence || 1500,
      durationMinutes: adminItem.durationMinutes || rawMatch?.durationMinutes || 60,
      maxParticipants: 5,
      sessionFormat: '1-on-1',
      active: true,
      authorId: rawMatch?.authorId || 'collett_trainer',
      createdAt: rawMatch?.createdAt,
      updatedAt: rawMatch?.updatedAt,
    });
  });

  // Keep any additional custom offers created by the admin
  rawOffers.forEach((offer) => {
    if (!resultById.has(offer.id)) {
      const customConfig = store.offersById[offer.id];
      resultById.set(offer.id, {
        ...offer,
        pricePence: customConfig?.pricePence ?? offer.pricePence,
        durationMinutes: customConfig?.durationMinutes ?? offer.durationMinutes,
        title: customConfig?.title ?? offer.title,
        description: customConfig?.description ?? offer.description,
      });
    }
  });

  return Array.from(resultById.values());
}

/**
 * Shared Bespoke Schedule (Multi-Booking Cart) Store
 * Allows users to click "Book 06:30" etc. anywhere in the app to add slots to their
 * Bespoke Schedule and pay for them together in Multi-Booking rather than requiring immediate single-slot payment.
 */
export interface BespokeScheduleItem {
  slot: DiarySlot;
  stationId: string;
  stationLabel: string;
  focusGoal?: string;
}

export const BESPOKE_SCHEDULE_STORAGE_KEY = 'collett_bespoke_multi_booking_schedule_v1';
export const BESPOKE_SCHEDULE_UPDATED_EVENT = 'collett-bespoke-schedule-updated';

export function loadBespokeSchedule(): BespokeScheduleItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BESPOKE_SCHEDULE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BespokeScheduleItem =>
        Boolean(item && item.slot && typeof item.slot.id === 'string')
    );
  } catch {
    return [];
  }
}

export function saveBespokeSchedule(items: BespokeScheduleItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BESPOKE_SCHEDULE_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(BESPOKE_SCHEDULE_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function addSlotToBespokeSchedule(
  slot: DiarySlot,
  options?: { stationId?: string; stationLabel?: string; focusGoal?: string }
): { alreadyExisted: boolean; items: BespokeScheduleItem[] } {
  const current = loadBespokeSchedule();
  const exists = current.some((item) => item.slot.id === slot.id);
  if (exists) {
    return { alreadyExisted: true, items: current };
  }
  const isRaunds =
    slot.id.startsWith('raunds_') ||
    slot.id.startsWith('slot_raunds_') ||
    slot.pricePence === 600 ||
    slot.location.toLowerCase().includes('raunds');
  const nextItem: BespokeScheduleItem = {
    slot,
    stationId: options?.stationId || (isRaunds ? 'raunds_group_floor' : 'studio_main'),
    stationLabel:
      options?.stationLabel ||
      (isRaunds
        ? '10 Park Rd, Raunds · £6/hr Group + 1-to-1 Feedback'
        : slot.location || 'Collett Private Studio'),
    focusGoal: options?.focusGoal,
  };
  const next = [...current, nextItem].sort((a, b) =>
    `${a.slot.dateIso}_${a.slot.startTime}`.localeCompare(
      `${b.slot.dateIso}_${b.slot.startTime}`
    )
  );
  saveBespokeSchedule(next);
  return { alreadyExisted: false, items: next };
}

export function toggleSlotInBespokeSchedule(
  slot: DiarySlot,
  options?: { stationId?: string; stationLabel?: string; focusGoal?: string }
): { added: boolean; items: BespokeScheduleItem[] } {
  const current = loadBespokeSchedule();
  const exists = current.some((item) => item.slot.id === slot.id);
  if (exists) {
    const next = current.filter((item) => item.slot.id !== slot.id);
    saveBespokeSchedule(next);
    return { added: false, items: next };
  }
  const res = addSlotToBespokeSchedule(slot, options);
  return { added: true, items: res.items };
}

export function removeSlotFromBespokeSchedule(slotId: string): BespokeScheduleItem[] {
  const current = loadBespokeSchedule();
  const next = current.filter((item) => item.slot.id !== slotId);
  saveBespokeSchedule(next);
  return next;
}

export function clearBespokeSchedule(): void {
  saveBespokeSchedule([]);
}

/**
 * ============================================================================
 * 6AM TO 8PM (06:00 – 20:00) HOURLY SCHEDULE OF AVAILABILITY PER TRAINING OFFER
 * Allows clients to view the next 7 days (and scroll forward to following weeks)
 * with the availability for each training offer for each day between 6am and 8pm,
 * and allows the Admin to change the schedule of availability for each offer & day.
 * ============================================================================
 */
export const ALL_HOURLY_SLOTS_6AM_TO_8PM: string[] = [
  '06:00',
  '07:00',
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
];

export function formatHourSlotAmPm(startTime: string): string {
  const hour = parseInt(startTime.split(':')[0] || '6', 10);
  if (hour === 12) return '12:00pm';
  if (hour === 0) return '12:00am';
  if (hour < 12) return `${hour}:00am`;
  return `${hour - 12}:00pm`;
}

export function formatHourWindowAmPm(startTime: string): string {
  const hour = parseInt(startTime.split(':')[0] || '6', 10);
  const nextHour = (hour + 1) % 24;
  const nextStr = `${String(nextHour).padStart(2, '0')}:00`;
  return `${formatHourSlotAmPm(startTime)} – ${formatHourSlotAmPm(nextStr)}`;
}

export type HourlySlotAdminStatus = 'open' | 'booked' | 'closed';

export interface OfferDayHourlySchedule {
  enabled: boolean;
  startHour: string; // e.g. '06:00'
  endHour: string; // e.g. '20:00'
  slotsByHour: Record<string, HourlySlotAdminStatus>;
}

export interface OneToOneHourlyScheduleStore {
  version: number;
  updatedAtIso: string;
  /**
   * offerId -> dayKey ('mon'..'sun') -> OfferDayHourlySchedule
   */
  scheduleByOfferId: Record<string, Record<DayOfWeekKey, OfferDayHourlySchedule>>;
}

export const ONE_TO_ONE_HOURLY_SCHEDULE_STORAGE_KEY =
  'collett_1to1_hourly_6am_8pm_schedule_v4';
export const ONE_TO_ONE_HOURLY_SCHEDULE_UPDATED_EVENT =
  'collett-1to1-hourly-schedule-updated';

/**
 * Only make the other 4 training offerings available on the day they are scheduled for:
 * - Introduction to Barbell: Tuesday ('tue') at 11:00am
 * - Introduction to Circuit Training: Wednesday ('wed') at 11:00am
 * - Introduction to Strength and Conditioning (Upper body): Thursday ('thu') at 11:00am
 * - Introduction to Strength and Conditioning (Lower body): Friday ('fri') at 11:00am
 * And main 1-to-1 Personal Training ('seed_offer_main_1to1') is enabled every day ('mon'..'sun').
 */
export function isOfferEnabledOnDayByDefault(offerId: string, dayKey: DayOfWeekKey): boolean {
  switch (offerId) {
    case MAIN_ONE_TO_ONE_OFFER_ID:
      return true;
    case 'seed_offer_strength': // Introduction to Barbell (Tuesdays)
      return dayKey === 'tue';
    case 'seed_offer_duo': // Introduction to Circuit Training (Wednesdays)
      return dayKey === 'wed';
    case 'seed_offer_nutrition': // Introduction to Strength and Conditioning (Upper body) (Thursdays)
      return dayKey === 'thu';
    case 'seed_offer_runclub': // Introduction to Strength and Conditioning (Lower body) (Fridays)
      return dayKey === 'fri';
    default:
      return true;
  }
}

export function hasScheduledSpecialistOfferOnDay(dayKey: DayOfWeekKey): boolean {
  return dayKey === 'tue' || dayKey === 'wed' || dayKey === 'thu' || dayKey === 'fri';
}

function buildDefaultDayHourlySchedule(
  offerId: string,
  offerIndex: number,
  dayKey: DayOfWeekKey
): OfferDayHourlySchedule {
  const slotsByHour: Record<string, HourlySlotAdminStatus> = {};
  const dayIdx = DAYS_OF_WEEK_META.find((d) => d.key === dayKey)?.dayIndex ?? 0;

  if (offerId === MAIN_ONE_TO_ONE_OFFER_ID) {
    // Main Offering: Simple 1-to-1 Personal Training
    // On days when one of the 4 Introduction to... classes is scheduled (Tue-Fri),
    // 11:00am ('11:00') is reserved for that scheduled Introduction class (1 class per day),
    // and ALL other times are available for simple 1-to-1 Personal Training!
    // On Mon, Sat, Sun, all hours (including 11:00am) are available for simple 1-to-1 PT.
    const specialistDay = hasScheduledSpecialistOfferOnDay(dayKey);
    ALL_HOURLY_SLOTS_6AM_TO_8PM.forEach((hourStr, hrIdx) => {
      if (specialistDay && hourStr === '11:00') {
        slotsByHour[hourStr] = 'closed';
        return;
      }
      // Pre-mark 1 realistic mid-day slot as 'booked' so users can see booked vs open slots
      const isPreBooked = hrIdx === ((dayIdx + 3) % 6) + 6;
      slotsByHour[hourStr] = isPreBooked ? 'booked' : 'open';
    });

    return {
      enabled: true,
      startHour: '06:00',
      endHour: '20:00',
      slotsByHour,
    };
  }

  // The 4 Introduction to... classes: ONLY 1 session per day at 11:00am ('11:00')
  // on the scheduled day of the week for that class. All other hours are 'closed'.
  ALL_HOURLY_SLOTS_6AM_TO_8PM.forEach((hourStr) => {
    if (hourStr === '11:00') {
      slotsByHour[hourStr] = 'open';
    } else {
      slotsByHour[hourStr] = 'closed';
    }
  });

  return {
    enabled: isOfferEnabledOnDayByDefault(offerId, dayKey),
    startHour: '11:00',
    endHour: '11:00',
    slotsByHour,
  };
}

export function buildDefaultOneToOneHourlyScheduleStore(): OneToOneHourlyScheduleStore {
  const scheduleByOfferId: Record<string, Record<DayOfWeekKey, OfferDayHourlySchedule>> = {};

  ALL_ONE_TO_ONE_OFFERS_WITH_MAIN.forEach((offer, offerIdx) => {
    scheduleByOfferId[offer.offerId] = {
      mon: buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'mon'),
      tue: buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'tue'),
      wed: buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'wed'),
      thu: buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'thu'),
      fri: buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'fri'),
      sat: buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'sat'),
      sun: buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'sun'),
    };
  });

  return {
    version: 4,
    updatedAtIso: new Date().toISOString(),
    scheduleByOfferId,
  };
}

export function loadOneToOneHourlySchedule(): OneToOneHourlyScheduleStore {
  const fallback = buildDefaultOneToOneHourlyScheduleStore();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(ONE_TO_ONE_HOURLY_SCHEDULE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<OneToOneHourlyScheduleStore>;
    if (!parsed || typeof parsed !== 'object' || !parsed.scheduleByOfferId) {
      return fallback;
    }

    const merged: Record<string, Record<DayOfWeekKey, OfferDayHourlySchedule>> = {};
    ALL_ONE_TO_ONE_OFFERS_WITH_MAIN.forEach((offer, offerIdx) => {
      const savedOfferDays = parsed.scheduleByOfferId?.[offer.offerId];
      merged[offer.offerId] = {
        mon: savedOfferDays?.mon || buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'mon'),
        tue: savedOfferDays?.tue || buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'tue'),
        wed: savedOfferDays?.wed || buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'wed'),
        thu: savedOfferDays?.thu || buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'thu'),
        fri: savedOfferDays?.fri || buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'fri'),
        sat: savedOfferDays?.sat || buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'sat'),
        sun: savedOfferDays?.sun || buildDefaultDayHourlySchedule(offer.offerId, offerIdx, 'sun'),
      };
    });

    return {
      version: 3,
      updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
      scheduleByOfferId: merged,
    };
  } catch {
    return fallback;
  }
}

export function saveOneToOneHourlySchedule(store: OneToOneHourlyScheduleStore): void {
  if (typeof window === 'undefined') return;
  try {
    const updated: OneToOneHourlyScheduleStore = {
      ...store,
      updatedAtIso: new Date().toISOString(),
    };
    window.localStorage.setItem(
      ONE_TO_ONE_HOURLY_SCHEDULE_STORAGE_KEY,
      JSON.stringify(updated)
    );
    window.dispatchEvent(new CustomEvent(ONE_TO_ONE_HOURLY_SCHEDULE_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function resetOneToOneHourlyScheduleToDefaults(): OneToOneHourlyScheduleStore {
  const defaults = buildDefaultOneToOneHourlyScheduleStore();
  saveOneToOneHourlySchedule(defaults);
  return defaults;
}

export function materializeHourlyOneToOneSlot(
  offerConfig: OfferAdminConfigItem,
  dateIso: string,
  startTime: string,
  adminStatus: HourlySlotAdminStatus,
  existingBookingsCount = 0
): DiarySlot & {
  amPmLabel: string;
  isAlreadyTaken: boolean;
  isClosedByAdmin: boolean;
  unavailabilityReason?: string;
} {
  const cleanDate = dateIso.replace(/-/g, '');
  const cleanTime = startTime.replace(':', '');
  const slotId = `pt_1to1_hr_${offerConfig.offerId}_${cleanDate}_${cleanTime}`;
  const unavailCheck = isDateAndHourBlockedByAdminUnavailability(dateIso, startTime);
  const isClosedByAdmin = adminStatus === 'closed' || unavailCheck.blocked;
  const maxCap =
    offerConfig.offerId === MAIN_ONE_TO_ONE_OFFER_ID
      ? Math.max(1, offerConfig.maxParticipants || 1)
      : Math.max(1, offerConfig.maxParticipants || 5);
  const isAlreadyTaken =
    !isClosedByAdmin && (adminStatus === 'booked' || existingBookingsCount >= maxCap);
  const effectiveBookedCount =
    adminStatus === 'booked'
      ? maxCap
      : Math.min(maxCap, Math.max(0, existingBookingsCount));

  return {
    id: slotId,
    offerId: offerConfig.offerId,
    offerTitle: `${offerConfig.title} (${formatHourSlotAmPm(startTime)})`,
    category: offerConfig.category,
    dateIso,
    startTime,
    durationMinutes: offerConfig.durationMinutes || 60,
    pricePence:
      offerConfig.pricePence ||
      (offerConfig.offerId === MAIN_ONE_TO_ONE_OFFER_ID ? 2500 : 1500),
    maxCapacity: maxCap,
    bookedCount: effectiveBookedCount,
    location: offerConfig.location,
    status: isClosedByAdmin ? 'cancelled' : isAlreadyTaken ? 'full' : 'open',
    authorId: 'collett_trainer',
    amPmLabel: formatHourSlotAmPm(startTime),
    isAlreadyTaken,
    isClosedByAdmin,
    unavailabilityReason: unavailCheck.reason,
  };
}

/**
 * ============================================================================
 * ADMIN STUDIO DIARY UNAVAILABILITY & HOLIDAY BLOCKOUT SYSTEM
 * Allows the Admin in the 7-Day Studio Diary to block out:
 * - A Full Day (06:00 – 20:00)
 * - A Morning (06:00 – 11:00 / 6am – 12pm)
 * - An Afternoon (12:00 – 16:00 / 12pm – 5pm)
 * - An Evening (17:00 – 20:00 / 5pm – 9pm)
 * - A Specified Multi-Day Period / Holiday (e.g., 3 days, 1 week, 2 weeks)
 * - Or Custom Hours on a single day or date range
 * ============================================================================
 */
export type AdminUnavailabilityPeriodType =
  | 'full_day'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'holiday_range'
  | 'custom_hours';

export interface AdminUnavailabilityBlock {
  id: string;
  startDateIso: string; // YYYY-MM-DD
  endDateIso: string; // YYYY-MM-DD (same as startDateIso for single day, or later for holidays)
  periodType: AdminUnavailabilityPeriodType;
  startHour: string; // '06:00' .. '20:00'
  endHour: string; // '06:00' .. '20:00' (inclusive slot start hour)
  label: string; // e.g. 'Morning Unavailable', 'Annual Holiday', 'Afternoon Off-Diary'
  createdAtIso: string;
}

export const ADMIN_UNAVAILABILITY_STORAGE_KEY = 'jsc_admin_unavailability_blocks_v1';
export const ADMIN_UNAVAILABILITY_UPDATED_EVENT = 'jsc-admin-unavailability-updated';

export const PERIOD_TIME_WINDOWS: Record<
  Exclude<AdminUnavailabilityPeriodType, 'custom_hours'>,
  { startHour: string; endHour: string; shortLabel: string; timeRangeLabel: string }
> = {
  full_day: {
    startHour: '06:00',
    endHour: '20:00',
    shortLabel: 'Full Day',
    timeRangeLabel: 'All Day (6:00am – 9:00pm)',
  },
  morning: {
    startHour: '06:00',
    endHour: '11:00',
    shortLabel: 'Morning',
    timeRangeLabel: 'Morning (6:00am – 12:00pm)',
  },
  afternoon: {
    startHour: '12:00',
    endHour: '16:00',
    shortLabel: 'Afternoon',
    timeRangeLabel: 'Afternoon (12:00pm – 5:00pm)',
  },
  evening: {
    startHour: '17:00',
    endHour: '20:00',
    shortLabel: 'Evening',
    timeRangeLabel: 'Evening (5:00pm – 9:00pm)',
  },
  holiday_range: {
    startHour: '06:00',
    endHour: '20:00',
    shortLabel: 'Holiday / Multi-Day Period',
    timeRangeLabel: 'All Day across Selected Dates',
  },
};

export function loadAdminUnavailabilityBlocks(): AdminUnavailabilityBlock[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ADMIN_UNAVAILABILITY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (b): b is AdminUnavailabilityBlock =>
          Boolean(
            b &&
              typeof b.id === 'string' &&
              typeof b.startDateIso === 'string' &&
              typeof b.endDateIso === 'string'
          )
      )
      .sort((a, b) => {
        if (a.startDateIso !== b.startDateIso) return a.startDateIso.localeCompare(b.startDateIso);
        return a.startHour.localeCompare(b.startHour);
      });
  } catch {
    return [];
  }
}

export function saveAdminUnavailabilityBlocks(blocks: AdminUnavailabilityBlock[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADMIN_UNAVAILABILITY_STORAGE_KEY, JSON.stringify(blocks));
    window.dispatchEvent(new CustomEvent(ADMIN_UNAVAILABILITY_UPDATED_EVENT));
    window.dispatchEvent(new CustomEvent(ONE_TO_ONE_HOURLY_SCHEDULE_UPDATED_EVENT));
    window.dispatchEvent(new CustomEvent('collett-1to1-config-updated'));
  } catch {
    // ignore storage errors
  }
}

export function addAdminUnavailabilityBlock(
  input: Omit<AdminUnavailabilityBlock, 'id' | 'createdAtIso'>
): AdminUnavailabilityBlock[] {
  const current = loadAdminUnavailabilityBlocks();
  const cleanStart = input.startDateIso <= input.endDateIso ? input.startDateIso : input.endDateIso;
  const cleanEnd = input.endDateIso >= input.startDateIso ? input.endDateIso : input.startDateIso;
  const newBlock: AdminUnavailabilityBlock = {
    ...input,
    startDateIso: cleanStart,
    endDateIso: cleanEnd,
    id: `unavail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAtIso: new Date().toISOString(),
  };
  const next = [...current, newBlock].sort((a, b) => {
    if (a.startDateIso !== b.startDateIso) return a.startDateIso.localeCompare(b.startDateIso);
    return a.startHour.localeCompare(b.startHour);
  });
  saveAdminUnavailabilityBlocks(next);
  return next;
}

export function removeAdminUnavailabilityBlock(blockId: string): AdminUnavailabilityBlock[] {
  const current = loadAdminUnavailabilityBlocks();
  const next = current.filter((b) => b.id !== blockId);
  saveAdminUnavailabilityBlocks(next);
  return next;
}

export function toggleSingleDayPeriodUnavailability(
  dateIso: string,
  periodType: 'full_day' | 'morning' | 'afternoon' | 'evening',
  customLabel?: string
): { added: boolean; blocks: AdminUnavailabilityBlock[] } {
  const current = loadAdminUnavailabilityBlocks();
  const windowMeta = PERIOD_TIME_WINDOWS[periodType];
  const existingExact = current.find(
    (b) =>
      b.startDateIso === dateIso &&
      b.endDateIso === dateIso &&
      (b.periodType === periodType ||
        (periodType !== 'full_day' && b.periodType === 'full_day'))
  );

  if (existingExact && existingExact.periodType === periodType) {
    const next = current.filter((b) => b.id !== existingExact.id);
    saveAdminUnavailabilityBlocks(next);
    return { added: false, blocks: next };
  }

  // If toggling full_day on, remove any partial single-day blocks for this date first
  const filtered =
    periodType === 'full_day'
      ? current.filter((b) => !(b.startDateIso === dateIso && b.endDateIso === dateIso))
      : current;

  const newBlock: AdminUnavailabilityBlock = {
    id: `unavail_${dateIso}_${periodType}_${Date.now()}`,
    startDateIso: dateIso,
    endDateIso: dateIso,
    periodType,
    startHour: windowMeta.startHour,
    endHour: windowMeta.endHour,
    label:
      customLabel ||
      (periodType === 'full_day'
        ? 'Unavailable — Full Day'
        : `Unavailable — ${windowMeta.shortLabel}`),
    createdAtIso: new Date().toISOString(),
  };

  const next = [...filtered, newBlock].sort((a, b) => {
    if (a.startDateIso !== b.startDateIso) return a.startDateIso.localeCompare(b.startDateIso);
    return a.startHour.localeCompare(b.startHour);
  });
  saveAdminUnavailabilityBlocks(next);
  return { added: true, blocks: next };
}

function parseMinutesFromTimeStr(timeStr: string): number {
  const parts = (timeStr || '06:00').split(':');
  const h = parseInt(parts[0] || '6', 10);
  const m = parseInt(parts[1] || '0', 10);
  return (Number.isNaN(h) ? 6 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

export function isDateAndHourBlockedByAdminUnavailability(
  dateIso: string,
  startTime: string,
  blocksInput?: AdminUnavailabilityBlock[]
): { blocked: boolean; reason?: string; block?: AdminUnavailabilityBlock } {
  const blocks = blocksInput || loadAdminUnavailabilityBlocks();
  if (blocks.length === 0) return { blocked: false };

  const slotStartMins = parseMinutesFromTimeStr(startTime);

  for (const b of blocks) {
    if (dateIso >= b.startDateIso && dateIso <= b.endDateIso) {
      const blockStartMins = parseMinutesFromTimeStr(b.startHour);
      // endHour is the last blocked slot start hour (e.g. '11:00' covers 11:00–12:00, so up to 11:59)
      const blockEndMins = parseMinutesFromTimeStr(b.endHour) + 59;
      if (slotStartMins >= blockStartMins && slotStartMins <= blockEndMins) {
        return {
          blocked: true,
          reason: b.label || 'Trainer Unavailable',
          block: b,
        };
      }
    }
  }
  return { blocked: false };
}

export function getDayUnavailabilitySummary(
  dateIso: string,
  blocksInput?: AdminUnavailabilityBlock[]
): {
  isFullDayBlocked: boolean;
  isMorningBlocked: boolean;
  isAfternoonBlocked: boolean;
  isEveningBlocked: boolean;
  isHolidayRangeBlocked: boolean;
  matchingBlocks: AdminUnavailabilityBlock[];
} {
  const blocks = blocksInput || loadAdminUnavailabilityBlocks();
  const matchingBlocks = blocks.filter(
    (b) => dateIso >= b.startDateIso && dateIso <= b.endDateIso
  );

  const isHolidayRangeBlocked = matchingBlocks.some(
    (b) => b.periodType === 'holiday_range' || b.startDateIso !== b.endDateIso
  );
  const isFullDayBlocked = matchingBlocks.some(
    (b) =>
      b.periodType === 'full_day' ||
      b.periodType === 'holiday_range' ||
      (b.startHour <= '06:00' && b.endHour >= '20:00')
  );
  const isMorningBlocked =
    isFullDayBlocked ||
    matchingBlocks.some(
      (b) => b.periodType === 'morning' || (b.startHour <= '06:00' && b.endHour >= '11:00')
    );
  const isAfternoonBlocked =
    isFullDayBlocked ||
    matchingBlocks.some(
      (b) => b.periodType === 'afternoon' || (b.startHour <= '12:00' && b.endHour >= '16:00')
    );
  const isEveningBlocked =
    isFullDayBlocked ||
    matchingBlocks.some(
      (b) => b.periodType === 'evening' || (b.startHour <= '17:00' && b.endHour >= '20:00')
    );

  return {
    isFullDayBlocked,
    isMorningBlocked,
    isAfternoonBlocked,
    isEveningBlocked,
    isHolidayRangeBlocked,
    matchingBlocks,
  };
}



