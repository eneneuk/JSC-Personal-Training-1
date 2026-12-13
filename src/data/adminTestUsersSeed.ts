import {
  Booking,
  MealScheduleEntry,
  MemberGoal,
  MemberProfile,
  SocialPlatform,
  TeamSquadName,
  UserAccessTier,
  WorkoutLog,
} from '../types';

export type ProfileCompletionLevel = 'all' | 'some' | 'none';

export interface PrepopulatedTestUserRecord {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  accessTier: UserAccessTier;
  profileCompletionLevel: ProfileCompletionLevel;
  profileCompletionPct: number;
  completedFieldsList: string[];
  missingFieldsList: string[];
  registeredAtIso: string;
  lastActiveMinutesAgo: number;
  ipAddress: string;
  ispNetwork: string;
  locationCityRegion: string;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  osName: string;
  browserName: string;
  viewportResolution: string;
  referrerSource: string;
  goal: MemberGoal;
  bio: string;
  teamName: TeamSquadName;
  specificGoalTarget: string;
  socialPlatform: SocialPlatform;
  socialHandle: string;
  socialConsentGranted: boolean;
  targetDailyCalories: number;
  targetProteinGrams: number;
  targetCarbsGrams: number;
  targetFatGrams: number;
  currentWeightKg: number;
  targetWeightKg: number;
  sessionsCompleted: number;
  personalBestsCount: number;
  latestPbSummary: string;
  coachNotes: string;
  totalTimeSpentSeconds: number;
  pagesVisited: Array<{
    pageKey: string;
    pageTitle: string;
    pathOrHash: string;
    viewsCount: number;
    timeSpentSeconds: number;
    maxScrollDepthPct: number;
  }>;
  interactions: Array<{
    id: string;
    minutesAgo: number;
    category:
      | 'page_view'
      | 'dwell_time'
      | 'click_interaction'
      | 'diary_availability'
      | 'bespoke_schedule'
      | 'booking_checkout'
      | 'auth_tier'
      | 'fitness_meal_ai';
    pageKey: string;
    pageTitle: string;
    actionTitle: string;
    actionDetail: string;
  }>;
}

function createMealThumbnailDataUri(
  title: string,
  kcal: number,
  protein: number,
  accentHex: string,
  bgHex: string
): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">
    <rect width="320" height="200" rx="16" fill="${bgHex}"/>
    <circle cx="265" cy="45" r="55" fill="${accentHex}" opacity="0.16"/>
    <circle cx="65" cy="155" r="45" fill="${accentHex}" opacity="0.12"/>
    <rect x="20" y="20" width="96" height="24" rx="6" fill="${accentHex}"/>
    <text x="68" y="36" font-family="monospace" font-size="11" font-weight="bold" fill="#ffffff" text-anchor="middle">MEAL UPLOAD</text>
    <text x="20" y="76" font-family="sans-serif" font-size="16" font-weight="bold" fill="#0f172a">${safeTitle}</text>
    <rect x="20" y="96" width="280" height="1" fill="#cbd5e1"/>
    <text x="20" y="128" font-family="monospace" font-size="22" font-weight="bold" fill="${accentHex}">${kcal} kcal</text>
    <text x="155" y="128" font-family="monospace" font-size="18" font-weight="bold" fill="#0f172a">${protein}g Protein</text>
    <text x="20" y="166" font-family="monospace" font-size="11" fill="#475569">VERIFIED CLIENT PHOTO LOG · COLLETT PT</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function getRelativeIsoDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Retained Core Client Profile: paid_member ONLY.
 * All other legacy seeded/test users have been removed.
 */
export const PREPOPULATED_TEST_USERS: PrepopulatedTestUserRecord[] = [
  {
    uid: 'collett_paid_member_uid',
    displayName: 'Jordan Paid (Collett PT Member)',
    email: 'paid.member@collettpt.co.uk',
    phone: '07700 900412',
    accessTier: 'paid',
    profileCompletionLevel: 'all',
    profileCompletionPct: 100,
    completedFieldsList: [
      'Full Name',
      'Verified Email',
      'UK Mobile',
      'Primary Goal',
      'Training Bio',
      'Squad Assignment',
      'Daily Macro Targets',
      'Bodyweight Goal',
      'Social Handle',
    ],
    missingFieldsList: [],
    registeredAtIso: getRelativeIsoDate(-28),
    lastActiveMinutesAgo: 4,
    ipAddress: '86.142.94.118',
    ispNetwork: 'BT Broadband UK (AS2856)',
    locationCityRegion: 'Raunds, Wellingborough (NN9)',
    deviceType: 'Desktop',
    osName: 'macOS',
    browserName: 'Chrome 131',
    viewportResolution: '1512×982',
    referrerSource: 'Google Search ("personal trainer raunds wellingborough")',
    goal: 'Strength Training',
    bio: 'Training for sub-1:18 Hyrox & 160kg trap-bar deadlift. Regular at Wednesday 1-to-1 Hyrox & Raunds £6/hr sessions.',
    teamName: 'Iron Barbell Squad',
    specificGoalTarget: 'Sub-1:18 Hyrox Men Open & 160kg × 5 Trap-Bar Deadlift',
    socialPlatform: 'Instagram',
    socialHandle: '@jordan_hyrox_nn9',
    socialConsentGranted: true,
    targetDailyCalories: 2650,
    targetProteinGrams: 190,
    targetCarbsGrams: 290,
    targetFatGrams: 75,
    currentWeightKg: 83.4,
    targetWeightKg: 80.0,
    sessionsCompleted: 14,
    personalBestsCount: 5,
    latestPbSummary: '152.5kg Trap-Bar Deadlift × 5 reps + 1,000m SkiErg in 3:28',
    coachNotes:
      'Booked 4 upcoming sessions (2 × 1-to-1 Hyrox Wednesdays + 2 × £6/hr Raunds Group). Consistent daily meal photo uploader.',
    totalTimeSpentSeconds: 618,
    pagesVisited: [
      {
        pageKey: 'home',
        pageTitle: 'Home · General PT & £6/hr Raunds Group Timetable',
        pathOrHash: '/#home',
        viewsCount: 4,
        timeSpentSeconds: 210,
        maxScrollDepthPct: 96,
      },
      {
        pageKey: 'diary',
        pageTitle: 'Multi-Booking Diary & Express Studio Scheduler',
        pathOrHash: '/#diary',
        viewsCount: 3,
        timeSpentSeconds: 185,
        maxScrollDepthPct: 100,
      },
      {
        pageKey: 'meal-photo-ai',
        pageTitle: 'AI Meal Photo & Personal Daily Food Tracker',
        pathOrHash: '/#meal-photo-ai',
        viewsCount: 3,
        timeSpentSeconds: 138,
        maxScrollDepthPct: 92,
      },
      {
        pageKey: 'fitness-hub',
        pageTitle: 'Client Fitness, Calorie & PB Progress Hub',
        pathOrHash: '/#fitness-hub',
        viewsCount: 2,
        timeSpentSeconds: 85,
        maxScrollDepthPct: 88,
      },
    ],
    interactions: [
      {
        id: 'ev_paid01_1',
        minutesAgo: 4,
        category: 'booking_checkout',
        pageKey: 'diary',
        pageTitle: 'Multi-Booking Diary & Express Studio Scheduler',
        actionTitle: 'Completed Multi-Booking Checkout (£62.00)',
        actionDetail:
          'Confirmed 2 × 1-to-1 Hyrox Training (Wednesdays) + 2 × £6/hr Raunds Group Sessions.',
      },
      {
        id: 'ev_paid01_2',
        minutesAgo: 8,
        category: 'fitness_meal_ai',
        pageKey: 'meal-photo-ai',
        pageTitle: 'AI Meal Photo & Personal Daily Food Tracker',
        actionTitle: 'Uploaded Post-Workout Steak & Jasmine Rice Meal Photo',
        actionDetail: 'AI Macro Scan logged 780 kcal · 62g Protein · 84g Carbs · 21g Fat.',
      },
      {
        id: 'ev_paid01_3',
        minutesAgo: 12,
        category: 'bespoke_schedule',
        pageKey: 'home',
        pageTitle: 'Home · General PT & £6/hr Raunds Group Timetable',
        actionTitle: 'Added Wednesday 06:30 Hyrox 1-to-1 to Bespoke Schedule',
        actionDetail: 'Selected 60-minute 1-to-1 coaching slot (£25.00/hr).',
      },
      {
        id: 'ev_paid01_4',
        minutesAgo: 19,
        category: 'diary_availability',
        pageKey: 'home',
        pageTitle: 'Home · General PT & £6/hr Raunds Group Timetable',
        actionTitle: 'Expanded Diary Availability by Training Day',
        actionDetail: 'Inspected Wednesday & Friday 1-to-1 studio availability.',
      },
    ],
  },
];

/**
 * Confirmed Bookings for paid_member ONLY.
 */
export const PREPOPULATED_TEST_BOOKINGS: Booking[] = [
  {
    id: 'bk_test_jordan_01',
    slotId: 'seed_slot_hyrox_wed_01',
    offerTitle: 'Hyrox Training (Wednesdays)',
    dateIso: getRelativeIsoDate(1),
    startTime: '06:30',
    userId: 'collett_paid_member_uid',
    userName: 'Jordan Paid (Collett PT Member)',
    bookingType: 'individual',
    spotsBooked: 1,
    partnerId: 'none',
    partnerName: 'Solo Session',
    amountPaidPence: 2500,
    paymentRef: 'CPT-JRD-901A',
    status: 'confirmed',
    sharedWithCommunity: true,
    visibility: 'community',
  },
  {
    id: 'bk_test_jordan_02',
    slotId: 'seed_slot_raunds_thu_01',
    offerTitle: '£6/hr Raunds Group Strength & Conditioning',
    dateIso: getRelativeIsoDate(2),
    startTime: '18:30',
    userId: 'collett_paid_member_uid',
    userName: 'Jordan Paid (Collett PT Member)',
    bookingType: 'group',
    spotsBooked: 1,
    partnerId: 'none',
    partnerName: 'Raunds Group Squad',
    amountPaidPence: 600,
    paymentRef: 'CPT-JRD-901B',
    status: 'confirmed',
    sharedWithCommunity: true,
    visibility: 'community',
  },
  {
    id: 'bk_test_jordan_03',
    slotId: 'seed_slot_hyrox_wed_02',
    offerTitle: 'Hyrox Training (Wednesdays)',
    dateIso: getRelativeIsoDate(8),
    startTime: '06:30',
    userId: 'collett_paid_member_uid',
    userName: 'Jordan Paid (Collett PT Member)',
    bookingType: 'individual',
    spotsBooked: 1,
    partnerId: 'none',
    partnerName: 'Solo Session',
    amountPaidPence: 2500,
    paymentRef: 'CPT-JRD-901C',
    status: 'confirmed',
    sharedWithCommunity: true,
    visibility: 'community',
  },
  {
    id: 'bk_test_jordan_04',
    slotId: 'seed_slot_raunds_sat_01',
    offerTitle: '£6/hr Raunds Saturday Morning Sweat & Lift',
    dateIso: getRelativeIsoDate(4),
    startTime: '08:30',
    userId: 'collett_paid_member_uid',
    userName: 'Jordan Paid (Collett PT Member)',
    bookingType: 'group',
    spotsBooked: 1,
    partnerId: 'none',
    partnerName: 'Raunds Group Squad',
    amountPaidPence: 600,
    paymentRef: 'CPT-JRD-901D',
    status: 'confirmed',
    sharedWithCommunity: true,
    visibility: 'community',
  },
];

/**
 * Uploaded Meals for paid_member ONLY.
 */
export const PREPOPULATED_TEST_MEALS: MealScheduleEntry[] = [
  {
    id: 'meal_test_jordan_01',
    userId: 'collett_paid_member_uid',
    userName: 'Jordan Paid (Collett PT Member)',
    teamName: 'Iron Barbell Squad',
    dateIso: getRelativeIsoDate(0),
    mealSlot: 'Pre/Post-Workout',
    scheduleTitle: 'Sirloin Steak, Jasmine Rice & Tenderstem Broccoli',
    itemsSummary:
      '220g lean sirloin steak, 180g cooked jasmine rice, 100g broccoli, 1 tsp olive oil',
    caloriesKcal: 780,
    proteinGrams: 62,
    carbsGrams: 84,
    fatGrams: 21,
    fibreGrams: 6,
    waterLitres: 3.2,
    sugarGrams: 4,
    saltGrams: 1.4,
    photoDataUrl: createMealThumbnailDataUri(
      'Sirloin Steak & Rice',
      780,
      62,
      '#e11d48',
      '#fff1f2'
    ),
    sharedWithTeam: true,
    visibility: 'community',
  },
  {
    id: 'meal_test_jordan_02',
    userId: 'collett_paid_member_uid',
    userName: 'Jordan Paid (Collett PT Member)',
    teamName: 'Iron Barbell Squad',
    dateIso: getRelativeIsoDate(0),
    mealSlot: 'Breakfast',
    scheduleTitle: '4-Egg Sourdough Scramble & Smoked Salmon',
    itemsSummary:
      '3 whole eggs + 100ml egg whites, 80g smoked salmon, 2 slices toasted sourdough',
    caloriesKcal: 640,
    proteinGrams: 48,
    carbsGrams: 54,
    fatGrams: 24,
    fibreGrams: 5,
    waterLitres: 3.2,
    sugarGrams: 3,
    saltGrams: 1.8,
    photoDataUrl: createMealThumbnailDataUri(
      'Salmon & Egg Sourdough',
      640,
      48,
      '#0284c7',
      '#f0f9ff'
    ),
    sharedWithTeam: true,
    visibility: 'community',
  },
  {
    id: 'meal_test_jordan_03',
    userId: 'collett_paid_member_uid',
    userName: 'Jordan Paid (Collett PT Member)',
    teamName: 'Iron Barbell Squad',
    dateIso: getRelativeIsoDate(-1),
    mealSlot: 'Dinner',
    scheduleTitle: 'Chicken Breast Katsu Curry & Basmati Rice',
    itemsSummary:
      '200g grilled chicken breast, homemade light curry sauce, 160g basmati rice, edamame',
    caloriesKcal: 710,
    proteinGrams: 58,
    carbsGrams: 82,
    fatGrams: 15,
    fibreGrams: 7,
    waterLitres: 3.0,
    sugarGrams: 6,
    saltGrams: 1.5,
    photoDataUrl: createMealThumbnailDataUri(
      'High-Protein Chicken Katsu',
      710,
      58,
      '#059669',
      '#ecfdf5'
    ),
    sharedWithTeam: true,
    visibility: 'community',
  },
];

/**
 * Workout Logs for paid_member ONLY.
 */
export const PREPOPULATED_TEST_WORKOUTS: WorkoutLog[] = [
  {
    id: 'wk_test_jordan_01',
    userId: 'collett_paid_member_uid',
    userName: 'Jordan Paid (Collett PT Member)',
    dateIso: getRelativeIsoDate(-1),
    exerciseName: 'Trap-Bar Deadlift',
    sets: 5,
    reps: 5,
    weightKg: 152.5,
    totalVolumeKg: 3812.5,
    notes: 'Wednesday Hyrox 1-to-1 strength block — fast concentric drive.',
    sharedToSocialFeed: true,
    visibility: 'community',
  },
  {
    id: 'wk_test_jordan_02',
    userId: 'collett_paid_member_uid',
    userName: 'Jordan Paid (Collett PT Member)',
    dateIso: getRelativeIsoDate(-3),
    exerciseName: '5K Tempo Treadmill / Track Run',
    sets: 1,
    reps: 1,
    weightKg: 83,
    totalVolumeKg: 83,
    notes: '20:42 5K Hyrox threshold pace + 4 × 250m sled push intervals.',
    sharedToSocialFeed: true,
    visibility: 'community',
  },
];

/**
 * Converts retained core users into MemberProfile[] objects.
 */
export function buildPrepopulatedMemberProfiles(): MemberProfile[] {
  return PREPOPULATED_TEST_USERS.map((u) => ({
    id: u.uid,
    uid: u.uid,
    displayName: u.displayName,
    email: u.email,
    accessTier: u.accessTier,
    goal: u.goal,
    bio:
      u.bio ||
      (u.profileCompletionLevel === 'none'
        ? 'No profile bio submitted yet (Free Access registration only).'
        : 'Partial profile completed — finishing onboarding setup.'),
    sessionsCompleted: u.sessionsCompleted,
    level: u.accessTier === 'paid' ? 3 : u.profileCompletionLevel === 'all' ? 2 : 1,
    coachPersonalNote: u.coachNotes,
    challengesCompleted: u.accessTier === 'paid' ? 3 : u.profileCompletionLevel === 'all' ? 1 : 0,
    personalBestsCount: u.personalBestsCount,
    latestPbSummary: u.latestPbSummary || 'No PB recorded yet',
    socialConsentGranted: u.socialConsentGranted,
    socialPlatform: u.socialPlatform,
    socialHandle: u.socialHandle,
    teamName: u.teamName,
    specificGoalTarget: u.specificGoalTarget,
    targetDailyCalories: u.targetDailyCalories || undefined,
    targetProteinGrams: u.targetProteinGrams || undefined,
    targetCarbsGrams: u.targetCarbsGrams || undefined,
    targetFatGrams: u.targetFatGrams || undefined,
    currentWeightKg: u.currentWeightKg || undefined,
    targetWeightKg: u.targetWeightKg || undefined,
    shareBookingsWithCommunity: u.accessTier === 'paid',
    allowDirectMessages: true,
    shareMealsWithCommunity: true,
    shareProgressWithCommunity: true,
    visibility: 'community',
  }));
}

export { createMealThumbnailDataUri, getRelativeIsoDate };
