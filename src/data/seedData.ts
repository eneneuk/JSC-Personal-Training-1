import {
  AchievementBadge,
  BadgeCode,
  BadgeCategory,
  CommonExerciseName,
  DiarySlot,
  FitnessProgressEntry,
  ForumPost,
  FreeEventRsvp,
  MealScheduleEntry,
  MealSlotType,
  SocialMediaHighlight,
  TeamSquadName,
  TrainingOffer,
  WorkoutLog,
} from '../types';

export const IRCHESTER_PARKRUN_URL = 'https://www.parkrun.org.uk/irchestercountry/';

export function getNextSaturdayDateIso(weeksAhead = 0): string {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0 = Sun, 6 = Sat
  const daysUntilSaturday = (6 - dayOfWeek + 7) % 7 || 7;
  const target = new Date(now);
  target.setDate(now.getDate() + daysUntilSaturday + weeksAhead * 7);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const FREE_CLUB_EVENTS = [
  {
    eventId: 'irchester_parkrun_saturday',
    eventTitle: 'Irchester Country parkrun — Free Saturday Collett PT Squad',
    location: 'Irchester Country Park, Gipsy Lane, NN29 7DL (Meet 08:40 @ Cafe Start)',
    timeLabel: 'Every Saturday · 09:00 Start',
    description:
      'Join the JSC PT & Performance Program for FREE every Saturday morning at Irchester Country parkrun! Warm up together at 08:40, run or walk the 5K woodland trail with our pace captains, and grab a post-run coffee with your new training mates.',
  },
  {
    eventId: 'irchester_trail_mobility_cooldown',
    eventTitle: 'Post-Parkrun Guided Mobility & Nutrition Q&A (Free for Clients)',
    location: 'Irchester Country Park Picnic Lawn (Immediately After parkrun)',
    timeLabel: 'Every Saturday · 09:50 Start',
    description:
      'Free 25-minute lower-body mobility flow and weekly fat-loss / protein Q&A led by Coach Collett right after the Saturday 5K finish.',
  },
] as const;

export const SEED_PARKRUN_RSVPS: FreeEventRsvp[] = [
  {
    id: 'seed_parkrun_1',
    eventId: 'irchester_parkrun_saturday',
    eventTitle: 'Irchester Country parkrun — Free Saturday Collett PT Squad',
    saturdayDateIso: getNextSaturdayDateIso(0),
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    paceGroup: '25m-28m Social Pace',
    bringingMateName: 'Leading Warm-Up & All Pace Groups',
    visibility: 'community',
  },
];

export const BADGE_CATALOG: {
  code: BadgeCode;
  title: string;
  category: BadgeCategory;
  defaultDetail: string;
  criteria: string;
}[] = [
  {
    code: 'first_session',
    title: 'First Rack Check-In',
    category: 'session_milestone',
    defaultDetail: 'Completed 1st Collett PT Community Session',
    criteria: 'Attend your first scheduled session',
  },
  {
    code: 'five_club',
    title: '5-Session Consistency Squad',
    category: 'session_milestone',
    defaultDetail: '5 Scheduled Club Sessions Completed',
    criteria: 'Complete 5 studio or run club sessions',
  },
  {
    code: 'ten_club',
    title: '10-Session Iron Regular',
    category: 'session_milestone',
    defaultDetail: '10+ Sessions Without Missing a Week',
    criteria: 'Complete 10+ sessions with the squad',
  },
  {
    code: 'duo_partner',
    title: 'Locked-In Duo Partner',
    category: 'duo_accountability',
    defaultDetail: 'Booked & Completed a Duo Session With a Mate',
    criteria: 'Book a Duo or Group session with a training mate',
  },
  {
    code: 'run_club_pacer',
    title: 'Irchester parkrun & Run Club Pacer',
    category: 'challenge_completed',
    defaultDetail: 'Declared & Completed Saturday Irchester Country parkrun',
    criteria: 'Join the Saturday Irchester Park Run or Thursday Run Club',
  },
  {
    code: 'macro_streak',
    title: '7-Day Protein & Macro Streak',
    category: 'challenge_completed',
    defaultDetail: 'Hit Daily Protein & Macro Targets for 7 Days',
    criteria: 'Complete a weekly Weight Loss & Nutrition group habit block',
  },
  {
    code: 'consistency_streak',
    title: 'Consistency Streak',
    category: 'challenge_completed',
    defaultDetail: 'Hit Daily Macro Targets for 7 Consecutive Days',
    criteria: 'Automatically triggered when daily macro targets are met for 7 consecutive days',
  },
  {
    code: 'heavy_lifter_pb',
    title: 'Compound Lift / Cardio PB',
    category: 'personal_best',
    defaultDetail: 'New Personal Best Logged on the Studio Board',
    criteria: 'Log a verified Personal Best lift or timed run',
  },
  {
    code: 'meetup_host',
    title: 'Community Meetup Organizer',
    category: 'duo_accountability',
    defaultDetail: 'Organized an Informal Member Meetup in the Forum',
    criteria: 'Post or host an informal meetup in the Community Forum',
  },
];

export const ONE_TO_ONE_HOURLY_PRICE_PENCE = 2500; // £25.00 per hour

export const SEED_OFFERS: TrainingOffer[] = [
  {
    id: 'seed_offer_strength',
    title: 'Introduction to Barbell',
    category: 'strength',
    description:
      'Build rock-solid strength and complete confidence under the Olympic bar in a calm, ego-free private studio (£15 per session, maximum of 5 people). Dedicated coaching across Back Squat, Bench Press, Deadlift, and Overhead Press with tailored starting weights and posture mechanics.',
    pricePence: 1500,
    durationMinutes: 60,
    maxParticipants: 5,
    sessionFormat: '1-on-1',
    active: true,
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_offer_duo',
    title: 'Introduction to Circuit Training',
    category: 'duo',
    description:
      'Build all-round cardiovascular stamina, muscular endurance, and everyday fitness through a structured full-body circuit in a calm, ego-free private studio (£15 per session, maximum of 5 people). Dedicated coaching across kettlebells, dumbbells, goblet squats, rowing/ski ergs, and core stations scaled to your pace.',
    pricePence: 1500,
    durationMinutes: 60,
    maxParticipants: 5,
    sessionFormat: '1-on-1',
    active: true,
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_offer_nutrition',
    title: 'Introduction to Strength and Conditioning (Upper body)',
    category: 'nutrition_group',
    description:
      'Build rock-solid upper-body strength, shoulder stability, and pressing/pulling confidence in a calm, ego-free private studio (£15 per session, maximum of 5 people). Dedicated coaching across chest press, overhead press, rows, pull-downs, and upper-body conditioning finishers tailored to your posture mechanics.',
    pricePence: 1500,
    durationMinutes: 60,
    maxParticipants: 5,
    sessionFormat: '1-on-1',
    active: true,
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_offer_runclub',
    title: 'Introduction to Strength and Conditioning (Lower body)',
    category: 'running_club',
    description:
      'Build rock-solid lower-body strength, hip power, and athletic leg stamina in a calm, ego-free private studio (£15 per session, maximum of 5 people). Dedicated coaching across squat patterns, deadlifts/RDLs, split squats, glute work, and lower-body sled/erg conditioning finishers.',
    pricePence: 1500,
    durationMinutes: 60,
    maxParticipants: 5,
    sessionFormat: '1-on-1',
    active: true,
    authorId: 'collett_trainer',
  },
];

function getUpcomingDateIso(daysAhead: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const SEED_SLOTS: DiarySlot[] = [
  {
    id: 'seed_slot_1',
    offerId: 'seed_offer_strength',
    offerTitle: 'Introduction to Barbell',
    category: 'strength',
    dateIso: getUpcomingDateIso(1),
    startTime: '11:00',
    durationMinutes: 60,
    pricePence: 1500,
    maxCapacity: 5,
    bookedCount: 0,
    location: '10 Park Road Raunds NN9 6JL',
    status: 'open',
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_slot_2',
    offerId: 'seed_offer_duo',
    offerTitle: 'Introduction to Circuit Training',
    category: 'duo',
    dateIso: getUpcomingDateIso(1),
    startTime: '11:00',
    durationMinutes: 60,
    pricePence: 1500,
    maxCapacity: 5,
    bookedCount: 0,
    location: '10 Park Road Raunds NN9 6JL',
    status: 'open',
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_slot_3',
    offerId: 'seed_offer_nutrition',
    offerTitle: 'Introduction to Strength and Conditioning (Upper body)',
    category: 'nutrition_group',
    dateIso: getUpcomingDateIso(1),
    startTime: '11:00',
    durationMinutes: 60,
    pricePence: 1500,
    maxCapacity: 5,
    bookedCount: 0,
    location: '10 Park Road Raunds NN9 6JL',
    status: 'open',
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_slot_4',
    offerId: 'seed_offer_runclub',
    offerTitle: 'Introduction to Strength and Conditioning (Lower body)',
    category: 'running_club',
    dateIso: getUpcomingDateIso(2),
    startTime: '11:00',
    durationMinutes: 60,
    pricePence: 1500,
    maxCapacity: 5,
    bookedCount: 0,
    location: '10 Park Road Raunds NN9 6JL',
    status: 'open',
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_slot_5',
    offerId: 'seed_offer_duo',
    offerTitle: '1-to-1 Hyrox & Functional Conditioning PT',
    category: 'duo',
    dateIso: getUpcomingDateIso(2),
    startTime: '12:30',
    durationMinutes: 60,
    pricePence: 2500,
    maxCapacity: 2,
    bookedCount: 0,
    location: '10 Park Road Raunds NN9 6JL',
    status: 'open',
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_slot_6',
    offerId: 'seed_offer_strength',
    offerTitle: 'Foundational Strength & Barbell Club',
    category: 'strength',
    dateIso: getUpcomingDateIso(3),
    startTime: '17:30',
    durationMinutes: 60,
    pricePence: 3800,
    maxCapacity: 6,
    bookedCount: 0,
    location: '10 Park Road Raunds NN9 6JL',
    status: 'open',
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_slot_7',
    offerId: 'seed_offer_nutrition',
    offerTitle: 'Weight Loss & Nutrition Group Session',
    category: 'nutrition_group',
    dateIso: getUpcomingDateIso(4),
    startTime: '09:00',
    durationMinutes: 60,
    pricePence: 3200,
    maxCapacity: 6,
    bookedCount: 0,
    location: '10 Park Road Raunds NN9 6JL',
    status: 'open',
    authorId: 'collett_trainer',
  },
  {
    id: 'seed_slot_8',
    offerId: 'seed_offer_runclub',
    offerTitle: 'Collett Tempo & Social Running Club',
    category: 'running_club',
    dateIso: getUpcomingDateIso(5),
    startTime: '08:30',
    durationMinutes: 50,
    pricePence: 1600,
    maxCapacity: 6,
    bookedCount: 0,
    location: '10 Park Road Raunds NN9 6JL',
    status: 'open',
    authorId: 'collett_trainer',
  },
];

export const SEED_FORUM_POSTS: ForumPost[] = [
  {
    id: 'seed_post_meetup_1',
    authorId: 'collett_trainer',
    authorName: 'Coach Collett',
    category: 'Informal Meetup',
    title: 'Saturday 08:40 Irchester Country parkrun Warm-Up & Post-Run Coffee',
    body: 'Every Saturday morning we meet by the Irchester Country Park cafe at 08:40 before the 09:00 parkrun start. Completely free for everyone—declare your attendance in the app so the squad knows to look out for you!',
    meetupLocation: 'Irchester Country Park (NN29 7DL)',
    meetupDateIso: `${getNextSaturdayDateIso(0)} @ 08:40`,
    rsvpCount: 9,
    replyCount: 2,
    visibility: 'community',
  },
  {
    id: 'seed_post_training_1',
    authorId: 'collett_trainer',
    authorName: 'Coach Collett',
    category: 'Training Discussion',
    title: 'Progressive Overload Check-In: Trap-Bar Deadlift vs Barbell Back Squat Cues',
    body: 'For everyone on the 5×5 Strength Block this month: focus on a 2-second controlled eccentric and driving through mid-foot on your top set. Drop your working weights or form questions below before Thursday studio sessions!',
    meetupLocation: 'Collett Studio — Rack Zone A',
    meetupDateIso: 'This Week · Strength Block',
    rsvpCount: 11,
    replyCount: 3,
    visibility: 'community',
  },
  {
    id: 'seed_post_nutrition_1',
    authorId: 'collett_trainer',
    authorName: 'Coach Collett',
    category: 'Meal & Macro Prep',
    title: 'Batch-Prep High-Protein Lunches Under 550 kcal (Share Your Go-To Bowl)',
    body: 'Drop your favourite 40g+ protein lunch prep below so the Weight Loss & Nutrition crew can swap ideas before Monday check-ins. My current staple: 180g charred chicken thigh, lemon-herb quinoa, roasted peppers, and Greek yogurt tzatziki (46g protein / 510 kcal).',
    meetupLocation: 'Studio Nutrition Board',
    meetupDateIso: 'Weekly Check-In',
    rsvpCount: 7,
    replyCount: 1,
    visibility: 'community',
  },
];

export const SEED_SOCIAL_HIGHLIGHTS: SocialMediaHighlight[] = [
  {
    id: 'seed_social_1',
    authorId: 'collett_trainer',
    authorName: 'Coach Collett',
    sourcePlatform: 'All Official Channels',
    socialHandle: '@collett_pt_club',
    highlightType: 'Trainer Broadcast',
    caption:
      '07:00 Strength Squad hit 4 new trap-bar deadlift personal bests this morning! Proud of how everyone spots and backs their training mates.',
    workoutOrMealTag: '5x5 Compound Deadlift Block · 100% Squad Attendance',
    syndicatedNetworks: 'Instagram · TikTok · Strava · X',
    userConsentVerified: true,
    likesCount: 14,
    visibility: 'community',
  },
  {
    id: 'seed_social_2',
    authorId: 'collett_trainer',
    authorName: 'Coach Collett',
    sourcePlatform: 'In-App Workout Log',
    socialHandle: '@collett_pt_club',
    highlightType: 'Recent Workout',
    caption:
      'Logged Daily Exercise in User Profile: Trap-Bar Deadlift — 5 Sets × 5 Reps @ 150 kg (3,750 kg Total Volume). Clean lockout speed on every set with the morning Strength Squad.',
    workoutOrMealTag: 'Trap-Bar Deadlift · 5 × 5 @ 150 kg · 3,750 kg Volume',
    syndicatedNetworks: 'In-App Profile Workout Log · Recent Workout Card',
    userConsentVerified: true,
    likesCount: 9,
    visibility: 'community',
  },
];

export const COMMON_EXERCISES: CommonExerciseName[] = [
  'Barbell Back Squat',
  'Trap-Bar Deadlift',
  'Barbell Bench Press',
  'Overhead Barbell Press',
  'Romanian Deadlift (RDL)',
  'Kettlebell Front Rack Squat',
  'Weighted Pull-Ups',
  'Dumbbell Bulgarian Split Squat',
  'Barbell Hip Thrust',
  '5K Tempo Treadmill / Track Run',
];

export const SEED_WORKOUT_LOGS: WorkoutLog[] = [
  {
    id: 'seed_workout_1',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(0),
    exerciseName: 'Trap-Bar Deadlift',
    sets: 5,
    reps: 5,
    weightKg: 150,
    totalVolumeKg: 3750,
    notes: 'RPE 8 · Controlled 2-sec eccentric · Morning Rack Zone A squad',
    sharedToSocialFeed: true,
    visibility: 'community',
  },
  {
    id: 'seed_workout_2',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-2),
    exerciseName: 'Barbell Back Squat',
    sets: 4,
    reps: 8,
    weightKg: 115,
    totalVolumeKg: 3680,
    notes: 'Full depth pause on final rep of each set · +5kg over last week',
    sharedToSocialFeed: true,
    visibility: 'community',
  },
  {
    id: 'seed_workout_3',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-4),
    exerciseName: 'Barbell Bench Press',
    sets: 4,
    reps: 8,
    weightKg: 92,
    totalVolumeKg: 2944,
    notes: 'Spotted by Sam · Clean competition pause on chest',
    sharedToSocialFeed: true,
    visibility: 'community',
  },
  {
    id: 'seed_workout_4',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-6),
    exerciseName: 'Romanian Deadlift (RDL)',
    sets: 4,
    reps: 10,
    weightKg: 100,
    totalVolumeKg: 4000,
    notes: '3-sec hamstring stretch tempo · Straps on final 2 sets',
    sharedToSocialFeed: false,
    visibility: 'community',
  },
  {
    id: 'seed_workout_5',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-9),
    exerciseName: 'Barbell Hip Thrust',
    sets: 4,
    reps: 10,
    weightKg: 120,
    totalVolumeKg: 4800,
    notes: '2-sec top lockout hold · Glute & posterior chain block',
    sharedToSocialFeed: false,
    visibility: 'community',
  },
  {
    id: 'seed_workout_6',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-11),
    exerciseName: 'Trap-Bar Deadlift',
    sets: 5,
    reps: 5,
    weightKg: 142,
    totalVolumeKg: 3550,
    notes: 'Smooth bar speed across all 5 working sets',
    sharedToSocialFeed: true,
    visibility: 'community',
  },
  {
    id: 'seed_workout_7',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-14),
    exerciseName: 'Barbell Back Squat',
    sets: 4,
    reps: 8,
    weightKg: 110,
    totalVolumeKg: 3520,
    notes: 'Mid-block volume check · Strong bracing throughout',
    sharedToSocialFeed: false,
    visibility: 'community',
  },
  {
    id: 'seed_workout_8',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-17),
    exerciseName: 'Overhead Barbell Press',
    sets: 4,
    reps: 8,
    weightKg: 60,
    totalVolumeKg: 1920,
    notes: 'Strict standing military press · Zero leg drive',
    sharedToSocialFeed: false,
    visibility: 'community',
  },
  {
    id: 'seed_workout_9',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-20),
    exerciseName: 'Kettlebell Front Rack Squat',
    sets: 4,
    reps: 12,
    weightKg: 48,
    totalVolumeKg: 2304,
    notes: 'Dual 24kg kettlebells · Core & thoracic posture focus',
    sharedToSocialFeed: false,
    visibility: 'community',
  },
  {
    id: 'seed_workout_10',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-23),
    exerciseName: 'Barbell Bench Press',
    sets: 4,
    reps: 8,
    weightKg: 88,
    totalVolumeKg: 2816,
    notes: 'Week 1 bench volume baseline',
    sharedToSocialFeed: false,
    visibility: 'community',
  },
  {
    id: 'seed_workout_11',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    dateIso: getUpcomingDateIso(-26),
    exerciseName: 'Trap-Bar Deadlift',
    sets: 5,
    reps: 5,
    weightKg: 136,
    totalVolumeKg: 3400,
    notes: '30-day cycle opener · Focusing on crisp hinge mechanics',
    sharedToSocialFeed: false,
    visibility: 'community',
  },
];

export const SEED_ACHIEVEMENTS: AchievementBadge[] = [
  {
    id: 'seed_badge_1',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    badgeCode: 'ten_club',
    badgeTitle: '10-Session Iron Regular',
    category: 'session_milestone',
    detail: 'Head Coach & Club Founder',
    visibility: 'community',
  },
];

export interface CalendarDayCell {
  dateIso: string;
  dayNumber: number;
  dayShortName: string;
  monthShortName: string;
  isToday: boolean;
  isPast: boolean;
}

export interface CalendarWeekRow {
  weekOffset: number;
  weekLabel: string;
  weekRangeText: string;
  startIso: string;
  endIso: string;
  days: CalendarDayCell[];
}

export function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMondayOfWeek(weekOffset = 0): Date {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const startOfFutureWeek = new Date(now);
  startOfFutureWeek.setDate(now.getDate() + 1 + Math.max(0, weekOffset) * 7);
  return startOfFutureWeek;
}

export function getRelativeWeekLabel(weekOffset: number): string {
  if (weekOffset <= 0) return 'Next 7 Days';
  if (weekOffset === 1) return 'Next Week (Week +1)';
  if (weekOffset === 2) return 'In 2 Weeks (Week +2)';
  if (weekOffset === 3) return 'In 3 Weeks (Week +3)';
  return `In ${weekOffset} Weeks (Week +${weekOffset})`;
}

const DAY_SHORT_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function generateCalendarWeeks(startWeekOffset = 0, weekCount = 5): CalendarWeekRow[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = formatLocalIsoDate(today);
  const safeStartOffset = Math.max(0, startWeekOffset);

  const weeks: CalendarWeekRow[] = [];
  for (let i = 0; i < weekCount; i++) {
    const offset = safeStartOffset + i;
    const startOfWeek = getMondayOfWeek(offset);
    const days: CalendarDayCell[] = [];

    for (let d = 0; d < 7; d++) {
      const current = new Date(startOfWeek);
      current.setDate(startOfWeek.getDate() + d);
      const actualWeekdayIdx = (current.getDay() + 6) % 7;
      const dateIso = formatLocalIsoDate(current);
      days.push({
        dateIso,
        dayNumber: current.getDate(),
        dayShortName: DAY_SHORT_NAMES[actualWeekdayIdx],
        monthShortName: current.toLocaleDateString('en-GB', { month: 'short' }),
        isToday: dateIso === todayIso,
        isPast: dateIso < todayIso,
      });
    }

    const firstDay = days[0];
    const lastDay = days[6];
    const weekRangeText = `${firstDay.dayShortName} ${firstDay.dayNumber} ${firstDay.monthShortName} – ${lastDay.dayShortName} ${lastDay.dayNumber} ${lastDay.monthShortName}`;

    weeks.push({
      weekOffset: offset,
      weekLabel: getRelativeWeekLabel(offset),
      weekRangeText,
      startIso: firstDay.dateIso,
      endIso: lastDay.dateIso,
      days,
    });
  }

  return weeks;
}

interface RecurringTemplateSlot {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  offerId: string;
  defaultTitle: string;
  category: DiarySlot['category'];
  startTime: string;
  durationMinutes: number;
  defaultPricePence: number;
  maxCapacity: number;
  location: string;
}

const WEEKLY_RECURRING_STUDIO_TIMETABLE: RecurringTemplateSlot[] = [
  // Monday
  {
    dayIndex: 0,
    offerId: 'seed_offer_strength',
    defaultTitle: 'Foundational Strength & Barbell Club',
    category: 'strength',
    startTime: '07:00',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone A',
  },
  {
    dayIndex: 0,
    offerId: 'seed_offer_nutrition',
    defaultTitle: 'Weight Loss & Nutrition Group Session',
    category: 'nutrition_group',
    startTime: '18:00',
    durationMinutes: 60,
    defaultPricePence: 3200,
    maxCapacity: 6,
    location: 'Collett Studio — Turf & Conditioning Hub',
  },
  // Tuesday
  {
    dayIndex: 1,
    offerId: 'seed_offer_duo',
    defaultTitle: 'Accountability Duo Partner Session',
    category: 'duo',
    startTime: '09:30',
    durationMinutes: 55,
    defaultPricePence: 5600,
    maxCapacity: 2,
    location: 'Collett Studio — Private Pod 1',
  },
  {
    dayIndex: 1,
    offerId: 'seed_offer_runclub',
    defaultTitle: 'Collett Tempo & Social Running Club',
    category: 'running_club',
    startTime: '18:30',
    durationMinutes: 50,
    defaultPricePence: 1600,
    maxCapacity: 6,
    location: 'Riverside Embankment Steps (Meet @ Studio)',
  },
  // Wednesday
  {
    dayIndex: 2,
    offerId: 'seed_offer_strength',
    defaultTitle: 'Foundational Strength & Barbell Club',
    category: 'strength',
    startTime: '07:00',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone A',
  },
  {
    dayIndex: 2,
    offerId: 'seed_offer_duo',
    defaultTitle: 'Accountability Duo Partner Session',
    category: 'duo',
    startTime: '12:30',
    durationMinutes: 55,
    defaultPricePence: 5600,
    maxCapacity: 2,
    location: 'Collett Studio — Private Pod 1',
  },
  // Thursday
  {
    dayIndex: 3,
    offerId: 'seed_offer_runclub',
    defaultTitle: 'Collett Tempo & Social Running Club',
    category: 'running_club',
    startTime: '06:45',
    durationMinutes: 50,
    defaultPricePence: 1600,
    maxCapacity: 6,
    location: 'Riverside Embankment Steps (Meet @ Studio)',
  },
  {
    dayIndex: 3,
    offerId: 'seed_offer_nutrition',
    defaultTitle: 'Weight Loss & Nutrition Group Session',
    category: 'nutrition_group',
    startTime: '18:00',
    durationMinutes: 60,
    defaultPricePence: 3200,
    maxCapacity: 6,
    location: 'Collett Studio — Turf & Conditioning Hub',
  },
  // Friday
  {
    dayIndex: 4,
    offerId: 'seed_offer_strength',
    defaultTitle: 'Foundational Strength & Barbell Club',
    category: 'strength',
    startTime: '07:00',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone A',
  },
  {
    dayIndex: 4,
    offerId: 'seed_offer_duo',
    defaultTitle: 'Accountability Duo Partner Session',
    category: 'duo',
    startTime: '16:30',
    durationMinutes: 55,
    defaultPricePence: 5600,
    maxCapacity: 2,
    location: 'Collett Studio — Private Pod 1',
  },
  // Saturday
  {
    dayIndex: 5,
    offerId: 'seed_offer_runclub',
    defaultTitle: 'Collett Tempo & Social Running Club',
    category: 'running_club',
    startTime: '08:40',
    durationMinutes: 50,
    defaultPricePence: 1600,
    maxCapacity: 6,
    location: 'Irchester Country Park — Cafe Start',
  },
  {
    dayIndex: 5,
    offerId: 'seed_offer_strength',
    defaultTitle: 'Foundational Strength & Barbell Club',
    category: 'strength',
    startTime: '10:30',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone A',
  },
  // Sunday
  {
    dayIndex: 6,
    offerId: 'seed_offer_nutrition',
    defaultTitle: 'Weight Loss & Nutrition Group Session',
    category: 'nutrition_group',
    startTime: '09:30',
    durationMinutes: 60,
    defaultPricePence: 3200,
    maxCapacity: 6,
    location: 'Collett Studio — Turf & Conditioning Hub',
  },
  {
    dayIndex: 6,
    offerId: 'seed_offer_duo',
    defaultTitle: 'Accountability Duo Partner Session',
    category: 'duo',
    startTime: '11:00',
    durationMinutes: 55,
    defaultPricePence: 5600,
    maxCapacity: 2,
    location: 'Collett Studio — Private Pod 1',
  },
];

export function getMergedCalendarSlotsForWeeks(
  weeks: CalendarWeekRow[],
  firestoreSlots: DiarySlot[],
  offers: TrainingOffer[]
): DiarySlot[] {
  const offerById = new Map<string, TrainingOffer>();
  offers.forEach((o) => offerById.set(o.id, o));

  const mergedMap = new Map<string, DiarySlot>();
  const dateTimeKeySet = new Set<string>();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = formatLocalIsoDate(today);

  // 1. Add future Firestore slots so real bookings, custom admin slots, and capacities take priority
  firestoreSlots.forEach((slot) => {
    if (slot.dateIso <= todayIso) return;
    mergedMap.set(slot.id, slot);
    dateTimeKeySet.add(`${slot.dateIso}_${slot.startTime}_${slot.category}`);
  });

  // 2. Populate recurring calendar diary timetable across all visible future weeks
  weeks.forEach((week) => {
    week.days.forEach((dayCell) => {
      if (dayCell.dateIso <= todayIso) return;
      const [y, m, d] = dayCell.dateIso.split('-').map(Number);
      const actualDayIdx = (new Date(y, (m || 1) - 1, d || 1).getDay() + 6) % 7;
      const templates = WEEKLY_RECURRING_STUDIO_TIMETABLE.filter(
        (t) => t.dayIndex === actualDayIdx
      );
      templates.forEach((tpl) => {
        const compositeKey = `${dayCell.dateIso}_${tpl.startTime}_${tpl.category}`;
        const deterministicId = `seed_slot_${dayCell.dateIso.replace(/-/g, '')}_${tpl.startTime.replace(':', '')}`;
        if (!mergedMap.has(deterministicId) && !dateTimeKeySet.has(compositeKey)) {
          mergedMap.set(deterministicId, {
            id: deterministicId,
            offerId: tpl.offerId,
            offerTitle: tpl.defaultTitle,
            category: tpl.category,
            dateIso: dayCell.dateIso,
            startTime: tpl.startTime,
            durationMinutes: tpl.durationMinutes,
            pricePence: tpl.maxCapacity <= 2 ? 2500 : tpl.defaultPricePence,
            maxCapacity: tpl.maxCapacity,
            bookedCount: 0,
            location: tpl.location,
            status: 'open',
            authorId: 'collett_trainer',
          });
        }
      });
    });
  });

  return Array.from(mergedMap.values()).sort((a, b) => {
    const cmpDate = a.dateIso.localeCompare(b.dateIso);
    return cmpDate !== 0 ? cmpDate : a.startTime.localeCompare(b.startTime);
  });
}

export interface HourlyScheduleTemplate {
  hour24: number; // 5 .. 20
  hourLabel: string; // "05:00" .. "20:00"
  displayPeriod: string; // "5:00 AM" .. "8:00 PM"
  timeWindowLabel: string; // "05:00 – 06:00"
  periodBlock: 'Early Morning' | 'Morning' | 'Midday & Afternoon' | 'Evening Peak';
  offerId: string;
  defaultTitle: string;
  category: DiarySlot['category'];
  durationMinutes: number;
  defaultPricePence: number;
  maxCapacity: number;
  location: string;
  slotFormatLabel: string;
}

export const HOURLY_STUDIO_SCHEDULE_5AM_TO_8PM: HourlyScheduleTemplate[] = [
  {
    hour24: 5,
    hourLabel: '05:00',
    displayPeriod: '5:00 AM',
    timeWindowLabel: '05:00 – 06:00',
    periodBlock: 'Early Morning',
    offerId: 'seed_offer_strength',
    defaultTitle: '5AM Early-Bird Barbell & Strength Pod',
    category: 'strength',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone A',
    slotFormatLabel: 'Early Risers Strength Squad',
  },
  {
    hour24: 6,
    hourLabel: '06:00',
    displayPeriod: '6:00 AM',
    timeWindowLabel: '06:00 – 07:00',
    periodBlock: 'Early Morning',
    offerId: 'seed_offer_duo',
    defaultTitle: '6AM Dawn Accountability Duo PT',
    category: 'duo',
    durationMinutes: 55,
    defaultPricePence: 5600,
    maxCapacity: 2,
    location: 'Collett Studio — Private Pod 1',
    slotFormatLabel: '2-Person Shared PT Slot',
  },
  {
    hour24: 7,
    hourLabel: '07:00',
    displayPeriod: '7:00 AM',
    timeWindowLabel: '07:00 – 08:00',
    periodBlock: 'Early Morning',
    offerId: 'seed_offer_strength',
    defaultTitle: 'Foundational Strength & Barbell Club',
    category: 'strength',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone A',
    slotFormatLabel: 'Small-Group Barbell Squad',
  },
  {
    hour24: 8,
    hourLabel: '08:00',
    displayPeriod: '8:00 AM',
    timeWindowLabel: '08:00 – 09:00',
    periodBlock: 'Morning',
    offerId: 'seed_offer_runclub',
    defaultTitle: 'Morning Tempo & Conditioning Run Club',
    category: 'running_club',
    durationMinutes: 50,
    defaultPricePence: 1600,
    maxCapacity: 6,
    location: 'Riverside Embankment Steps (Meet @ Studio)',
    slotFormatLabel: 'Paced Outdoor Run Squad',
  },
  {
    hour24: 9,
    hourLabel: '09:00',
    displayPeriod: '9:00 AM',
    timeWindowLabel: '09:00 – 10:00',
    periodBlock: 'Morning',
    offerId: 'seed_offer_duo',
    defaultTitle: 'Accountability Duo Partner Session',
    category: 'duo',
    durationMinutes: 55,
    defaultPricePence: 5600,
    maxCapacity: 2,
    location: 'Collett Studio — Private Pod 1',
    slotFormatLabel: '2-Person Shared PT Slot',
  },
  {
    hour24: 10,
    hourLabel: '10:00',
    displayPeriod: '10:00 AM',
    timeWindowLabel: '10:00 – 11:00',
    periodBlock: 'Morning',
    offerId: 'seed_offer_nutrition',
    defaultTitle: 'Weight Loss, Conditioning & Macro Check-In',
    category: 'nutrition_group',
    durationMinutes: 60,
    defaultPricePence: 3200,
    maxCapacity: 6,
    location: 'Collett Studio — Turf & Conditioning Hub',
    slotFormatLabel: 'Metabolic Conditioning & Nutrition',
  },
  {
    hour24: 11,
    hourLabel: '11:00',
    displayPeriod: '11:00 AM',
    timeWindowLabel: '11:00 – 12:00',
    periodBlock: 'Morning',
    offerId: 'seed_offer_strength',
    defaultTitle: 'Late-Morning Strength & Technique Coaching',
    category: 'strength',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone B',
    slotFormatLabel: 'Open Platform Coaching',
  },
  {
    hour24: 12,
    hourLabel: '12:00',
    displayPeriod: '12:00 PM',
    timeWindowLabel: '12:00 – 13:00',
    periodBlock: 'Midday & Afternoon',
    offerId: 'seed_offer_duo',
    defaultTitle: 'Lunchtime Express Duo Partner PT',
    category: 'duo',
    durationMinutes: 55,
    defaultPricePence: 5600,
    maxCapacity: 2,
    location: 'Collett Studio — Private Pod 1',
    slotFormatLabel: 'Midday Duo Accountability',
  },
  {
    hour24: 13,
    hourLabel: '13:00',
    displayPeriod: '1:00 PM',
    timeWindowLabel: '13:00 – 14:00',
    periodBlock: 'Midday & Afternoon',
    offerId: 'seed_offer_strength',
    defaultTitle: '1PM Hypertrophy & Accessory Barbell Pod',
    category: 'strength',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone A',
    slotFormatLabel: 'Small-Group Strength Pod',
  },
  {
    hour24: 14,
    hourLabel: '14:00',
    displayPeriod: '2:00 PM',
    timeWindowLabel: '14:00 – 15:00',
    periodBlock: 'Midday & Afternoon',
    offerId: 'seed_offer_nutrition',
    defaultTitle: 'Afternoon Fat-Loss Circuits & Habit Clinic',
    category: 'nutrition_group',
    durationMinutes: 60,
    defaultPricePence: 3200,
    maxCapacity: 6,
    location: 'Collett Studio — Turf & Conditioning Hub',
    slotFormatLabel: 'Fat-Loss & Nutrition Squad',
  },
  {
    hour24: 15,
    hourLabel: '15:00',
    displayPeriod: '3:00 PM',
    timeWindowLabel: '15:00 – 16:00',
    periodBlock: 'Midday & Afternoon',
    offerId: 'seed_offer_duo',
    defaultTitle: 'Afternoon Duo Partner Strength & Mobility',
    category: 'duo',
    durationMinutes: 55,
    defaultPricePence: 5600,
    maxCapacity: 2,
    location: 'Collett Studio — Private Pod 2',
    slotFormatLabel: '2-Person Shared PT Slot',
  },
  {
    hour24: 16,
    hourLabel: '16:00',
    displayPeriod: '4:00 PM',
    timeWindowLabel: '16:00 – 17:00',
    periodBlock: 'Midday & Afternoon',
    offerId: 'seed_offer_duo',
    defaultTitle: 'Pre-Peak Accountability Duo Session',
    category: 'duo',
    durationMinutes: 55,
    defaultPricePence: 5600,
    maxCapacity: 2,
    location: 'Collett Studio — Private Pod 1',
    slotFormatLabel: '2-Person Shared PT Slot',
  },
  {
    hour24: 17,
    hourLabel: '17:00',
    displayPeriod: '5:00 PM',
    timeWindowLabel: '17:00 – 18:00',
    periodBlock: 'Evening Peak',
    offerId: 'seed_offer_strength',
    defaultTitle: '5PM After-Work Barbell & Deadlift Squad',
    category: 'strength',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone A',
    slotFormatLabel: 'Evening Peak Barbell Squad',
  },
  {
    hour24: 18,
    hourLabel: '18:00',
    displayPeriod: '6:00 PM',
    timeWindowLabel: '18:00 – 19:00',
    periodBlock: 'Evening Peak',
    offerId: 'seed_offer_nutrition',
    defaultTitle: 'Weight Loss & Nutrition Group Session',
    category: 'nutrition_group',
    durationMinutes: 60,
    defaultPricePence: 3200,
    maxCapacity: 6,
    location: 'Collett Studio — Turf & Conditioning Hub',
    slotFormatLabel: 'Evening Nutrition & Turf Squad',
  },
  {
    hour24: 19,
    hourLabel: '19:00',
    displayPeriod: '7:00 PM',
    timeWindowLabel: '19:00 – 20:00',
    periodBlock: 'Evening Peak',
    offerId: 'seed_offer_runclub',
    defaultTitle: '7PM Floodlit Tempo & Interval Running Club',
    category: 'running_club',
    durationMinutes: 50,
    defaultPricePence: 1600,
    maxCapacity: 6,
    location: 'Riverside Embankment Steps (Meet @ Studio)',
    slotFormatLabel: 'Evening Social Run Squad',
  },
  {
    hour24: 20,
    hourLabel: '20:00',
    displayPeriod: '8:00 PM',
    timeWindowLabel: '20:00 – 21:00',
    periodBlock: 'Evening Peak',
    offerId: 'seed_offer_strength',
    defaultTitle: '8PM Late-Night Iron & Core Wrap-Up',
    category: 'strength',
    durationMinutes: 60,
    defaultPricePence: 3800,
    maxCapacity: 6,
    location: 'Collett Studio — Rack Zone A',
    slotFormatLabel: 'Late-Evening Strength Squad',
  },
];

export interface HourlyLedgerEntry {
  hour24: number;
  hourLabel: string; // "05:00" .. "20:00"
  displayPeriod: string; // "5:00 AM" .. "8:00 PM"
  timeWindowLabel: string; // "05:00 – 06:00"
  periodBlock: 'Early Morning' | 'Morning' | 'Midday & Afternoon' | 'Evening Peak';
  slotFormatLabel: string;
  slot: DiarySlot;
}

export function getHourlyLedgerForDate(
  dateIso: string,
  allSlots: DiarySlot[],
  offers: TrainingOffer[]
): HourlyLedgerEntry[] {
  const offerById = new Map<string, TrainingOffer>();
  offers.forEach((o) => offerById.set(o.id, o));

  const daySlots = allSlots.filter((s) => s.dateIso === dateIso);

  return HOURLY_STUDIO_SCHEDULE_5AM_TO_8PM.map((tpl) => {
    const hourPrefix = String(tpl.hour24).padStart(2, '0');
    const deterministicId = `seed_slot_${dateIso.replace(/-/g, '')}_${hourPrefix}00`;

    // Match any existing Firestore/calendar slot on this date that starts in this hour (e.g. "06:45" for hour 6, "07:00" for hour 7)
    const existingSlot =
      daySlots.find((s) => s.id === deterministicId) ||
      daySlots.find((s) => s.startTime.startsWith(`${hourPrefix}:`));

    if (existingSlot) {
      return {
        hour24: tpl.hour24,
        hourLabel: tpl.hourLabel,
        displayPeriod: tpl.displayPeriod,
        timeWindowLabel: tpl.timeWindowLabel,
        periodBlock: tpl.periodBlock,
        slotFormatLabel: tpl.slotFormatLabel,
        slot: existingSlot,
      };
    }

    const matchedOffer = offerById.get(tpl.offerId);
    const generatedSlot: DiarySlot = {
      id: deterministicId,
      offerId: tpl.offerId,
      offerTitle: matchedOffer ? matchedOffer.title : tpl.defaultTitle,
      category: tpl.category,
      dateIso,
      startTime: tpl.hourLabel,
      durationMinutes: matchedOffer ? matchedOffer.durationMinutes : tpl.durationMinutes,
      pricePence: matchedOffer ? matchedOffer.pricePence : tpl.defaultPricePence,
      maxCapacity: matchedOffer ? matchedOffer.maxParticipants : tpl.maxCapacity,
      bookedCount: 0,
      location: tpl.location,
      status: 'open',
      authorId: 'collett_trainer',
    };

    return {
      hour24: tpl.hour24,
      hourLabel: tpl.hourLabel,
      displayPeriod: tpl.displayPeriod,
      timeWindowLabel: tpl.timeWindowLabel,
      periodBlock: tpl.periodBlock,
      slotFormatLabel: tpl.slotFormatLabel,
      slot: generatedSlot,
    };
  });
}

export interface TeamSquadInfo {
  name: TeamSquadName;
  focus: string;
  weeklyTargetDesc: string;
  defaultCalorieTarget: number;
  defaultProteinTarget: number;
}

export const TEAM_SQUADS_CATALOG: TeamSquadInfo[] = [
  {
    name: 'Iron Barbell Squad',
    focus: 'Progressive Overload, Squat / Bench / Deadlift PBs & Strength',
    weeklyTargetDesc: '3x Barbell Sessions + 160g+ Daily Protein',
    defaultCalorieTarget: 2650,
    defaultProteinTarget: 185,
  },
  {
    name: 'Fat-Loss & Macro Titans',
    focus: 'Sustainable Calorie Deficit, High-Protein Meal Prep & Turf Conditioning',
    weeklyTargetDesc: 'Daily Meal Schedule Logged + 3x Studio Sessions',
    defaultCalorieTarget: 1950,
    defaultProteinTarget: 155,
  },
  {
    name: 'Riverside Tempo Crew',
    focus: '5K / 10K Pacing, Saturday Irchester parkrun & Engine Conditioning',
    weeklyTargetDesc: '2x Run Club + Saturday parkrun + High-Carb Fueling',
    defaultCalorieTarget: 2450,
    defaultProteinTarget: 150,
  },
  {
    name: 'Duo Accountability Chargers',
    focus: 'Shared 2-Person PT Sessions, Partner SpotChecks & Consistency Streaks',
    weeklyTargetDesc: '2x Duo Sessions Booked With a Mate + Macro Consistency',
    defaultCalorieTarget: 2250,
    defaultProteinTarget: 165,
  },
];

export interface FoodReferenceItem {
  id: string;
  name: string;
  portionLabel: string;
  defaultSlot: MealSlotType;
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fibreGrams: number;
}

export const COMMON_FOOD_DATABASE: FoodReferenceItem[] = [
  {
    id: 'oats_whey_berries',
    name: '80g Rolled Oats + 1 Scoop Whey Isolate + 100g Blueberries',
    portionLabel: '1 Bowl (380g)',
    defaultSlot: 'Breakfast',
    caloriesKcal: 485,
    proteinGrams: 38,
    carbsGrams: 64,
    fatGrams: 8,
    fibreGrams: 9,
  },
  {
    id: 'eggs_sourdough_avocado',
    name: '3 Poached Eggs + 2 Slices Sourdough + Half Avocado',
    portionLabel: '1 Plate (320g)',
    defaultSlot: 'Breakfast',
    caloriesKcal: 540,
    proteinGrams: 29,
    carbsGrams: 42,
    fatGrams: 28,
    fibreGrams: 7,
  },
  {
    id: 'greek_yogurt_granola',
    name: '250g 0% Greek Yogurt + 30g Almonds & Honey',
    portionLabel: '1 Pot (295g)',
    defaultSlot: 'Mid-Morning Fuel',
    caloriesKcal: 345,
    proteinGrams: 31,
    carbsGrams: 24,
    fatGrams: 14,
    fibreGrams: 4,
  },
  {
    id: 'chicken_jasmine_rice_broccoli',
    name: '200g Grilled Chicken Breast + 220g Cooked Jasmine Rice + Greens',
    portionLabel: '1 Meal Prep Box (520g)',
    defaultSlot: 'Lunch',
    caloriesKcal: 610,
    proteinGrams: 58,
    carbsGrams: 68,
    fatGrams: 9,
    fibreGrams: 6,
  },
  {
    id: 'turkey_wrap_sweet_potato',
    name: '180g Lean Turkey Breast Wrap + 150g Roasted Sweet Potato Wedges',
    portionLabel: '1 Wrap & Side (410g)',
    defaultSlot: 'Lunch',
    caloriesKcal: 530,
    proteinGrams: 46,
    carbsGrams: 62,
    fatGrams: 10,
    fibreGrams: 8,
  },
  {
    id: 'banana_whey_creatine',
    name: 'Post-Lift Whey Shake + 1 Large Banana + 5g Creatine + Rice Cakes',
    portionLabel: 'Post-Workout Stack',
    defaultSlot: 'Pre/Post-Workout',
    caloriesKcal: 330,
    proteinGrams: 30,
    carbsGrams: 46,
    fatGrams: 3,
    fibreGrams: 4,
  },
  {
    id: 'salmon_potatoes_asparagus',
    name: '180g Atlantic Salmon Fillet + 250g Baby Potatoes + Asparagus',
    portionLabel: '1 Dinner Plate (530g)',
    defaultSlot: 'Dinner',
    caloriesKcal: 675,
    proteinGrams: 44,
    carbsGrams: 52,
    fatGrams: 31,
    fibreGrams: 7,
  },
  {
    id: 'sirloin_steak_rice_peppers',
    name: '200g Lean Sirloin Steak + 200g Basmati Rice + Stir-Fry Peppers',
    portionLabel: '1 Dinner Plate (500g)',
    defaultSlot: 'Dinner',
    caloriesKcal: 690,
    proteinGrams: 56,
    carbsGrams: 60,
    fatGrams: 24,
    fibreGrams: 5,
  },
  {
    id: 'tofu_edamame_quinoa_bowl',
    name: '220g Crispy Tofu & Edamame + 200g Quinoa + Sesame Greens',
    portionLabel: '1 Plant Power Bowl (480g)',
    defaultSlot: 'Dinner',
    caloriesKcal: 560,
    proteinGrams: 36,
    carbsGrams: 58,
    fatGrams: 19,
    fibreGrams: 11,
  },
];

export interface ParsedMealScheduleCalculation {
  scheduleTitle: string;
  itemsSummary: string;
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fibreGrams: number;
  matchedItemsCount: number;
}

/**
 * Parses an uploaded or pasted meal schedule text/CSV and automatically calculates
 * total calories (kcal), protein (g), carbs (g), fat (g), and fibre (g).
 */
export function parseAndCalculateMealSchedule(rawText: string): ParsedMealScheduleCalculation {
  const clean = rawText.trim();
  if (!clean) {
    return {
      scheduleTitle: 'Custom Daily Meal Schedule',
      itemsSummary: '',
      caloriesKcal: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
      fibreGrams: 0,
      matchedItemsCount: 0,
    };
  }

  const lines = clean
    .split(/\r?\n|,|;/)
    .map((l) => l.trim())
    .filter(Boolean);

  let totalP = 0;
  let totalC = 0;
  let totalF = 0;
  let totalFibre = 0;
  let explicitKcal = 0;
  let matchedCount = 0;

  const keywordNutrientRules: Array<{
    regex: RegExp;
    p: number;
    c: number;
    f: number;
    fib: number;
  }> = [
    { regex: /oat|porridge/i, p: 11, c: 54, f: 6, fib: 8 },
    { regex: /whey|protein shake|isolate/i, p: 27, c: 3, f: 2, fib: 0 },
    { regex: /egg/i, p: 19, c: 2, f: 15, fib: 0 },
    { regex: /chicken/i, p: 46, c: 0, f: 6, fib: 0 },
    { regex: /turkey/i, p: 42, c: 2, f: 5, fib: 0 },
    { regex: /salmon|fish|cod|tuna/i, p: 40, c: 0, f: 22, fib: 0 },
    { regex: /steak|beef|mince|sirloin/i, p: 48, c: 0, f: 20, fib: 0 },
    { regex: /tofu|tempeh|edamame/i, p: 28, c: 16, f: 14, fib: 6 },
    { regex: /rice|basmati|jasmine/i, p: 6, c: 56, f: 1, fib: 2 },
    { regex: /potato|sweet potato|wedges/i, p: 5, c: 44, f: 1, fib: 6 },
    { regex: /pasta|noodle|quinoa/i, p: 10, c: 58, f: 3, fib: 5 },
    { regex: /bread|sourdough|toast|wrap|bagel/i, p: 9, c: 38, f: 3, fib: 4 },
    { regex: /yogurt|skyr|cottage/i, p: 22, c: 10, f: 2, fib: 0 },
    { regex: /avocado|almond|peanut|nut|olive/i, p: 5, c: 6, f: 18, fib: 5 },
    { regex: /banana|berry|berries|apple|fruit/i, p: 2, c: 26, f: 1, fib: 4 },
    { regex: /broccoli|asparagus|spinach|veg|salad|greens/i, p: 4, c: 10, f: 1, fib: 5 },
  ];

  lines.forEach((line) => {
    // Check if line contains explicit kcal or macro numbers like "600kcal" or "45g protein"
    const kcalMatch = line.match(/(\d{2,4})\s*(?:kcal|cal|calories)/i);
    const pMatch = line.match(/(\d{1,3})\s*g?\s*(?:protein|prot|\bp\b)/i);
    const cMatch = line.match(/(\d{1,3})\s*g?\s*(?:carbs|carb|\bc\b)/i);
    const fMatch = line.match(/(\d{1,3})\s*g?\s*(?:fats|fat|\bf\b)/i);

    let lineMatched = false;
    if (kcalMatch) {
      explicitKcal += Number(kcalMatch[1]);
      lineMatched = true;
    }
    if (pMatch) {
      totalP += Number(pMatch[1]);
      lineMatched = true;
    }
    if (cMatch) {
      totalC += Number(cMatch[1]);
      lineMatched = true;
    }
    if (fMatch) {
      totalF += Number(fMatch[1]);
      lineMatched = true;
    }

    keywordNutrientRules.forEach((rule) => {
      if (rule.regex.test(line)) {
        lineMatched = true;
        if (!pMatch) totalP += rule.p;
        if (!cMatch) totalC += rule.c;
        if (!fMatch) totalF += rule.f;
        totalFibre += rule.fib;
      }
    });

    if (lineMatched) {
      matchedCount += 1;
    }
  });

  if (matchedCount === 0) {
    // Fallback estimation based on number of meal lines uploaded
    const mealCount = Math.max(1, Math.min(5, lines.length));
    totalP = mealCount * 35;
    totalC = mealCount * 48;
    totalF = mealCount * 15;
    totalFibre = mealCount * 6;
    matchedCount = mealCount;
  }

  const macroCalories = totalP * 4 + totalC * 4 + totalF * 9;
  const finalCalories = explicitKcal > 0 ? explicitKcal : Math.max(250, macroCalories);

  return {
    scheduleTitle:
      lines[0]?.slice(0, 80) || 'Uploaded Full-Day Nutrition & Macro Schedule',
    itemsSummary: lines.join(' · ').slice(0, 480),
    caloriesKcal: Math.min(10000, Math.round(finalCalories)),
    proteinGrams: Math.min(600, Math.round(totalP)),
    carbsGrams: Math.min(1200, Math.round(totalC)),
    fatGrams: Math.min(500, Math.round(totalF)),
    fibreGrams: Math.min(200, Math.round(totalFibre || 8)),
    matchedItemsCount: matchedCount,
  };
}

function getRelativePastDateIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return formatLocalIsoDate(d);
}

export const SEED_MEAL_SCHEDULES: MealScheduleEntry[] = [
  {
    id: 'seed_meal_d6',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    teamName: 'Iron Barbell Squad',
    dateIso: getRelativePastDateIso(6),
    mealSlot: 'Full Day Schedule Upload',
    scheduleTitle: 'Monday Squat Volume Fueling',
    itemsSummary:
      'Breakfast: 80g Oats + Whey + Berries · Lunch: 200g Chicken + Jasmine Rice · Dinner: 200g Sirloin Steak + Potatoes',
    caloriesKcal: 2420,
    proteinGrams: 184,
    carbsGrams: 238,
    fatGrams: 69,
    fibreGrams: 27,
    waterLitres: 4,
    sharedWithTeam: true,
    visibility: 'community',
  },
  {
    id: 'seed_meal_1',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    teamName: 'Iron Barbell Squad',
    dateIso: getRelativePastDateIso(3),
    mealSlot: 'Full Day Schedule Upload',
    scheduleTitle: 'Strength Day Full Meal Prep Schedule',
    itemsSummary:
      'Breakfast: 80g Oats + Whey + Berries · Lunch: 200g Chicken + Jasmine Rice · Post-Workout: Whey + Banana · Dinner: 200g Sirloin Steak + Sweet Potato + Greens',
    caloriesKcal: 2480,
    proteinGrams: 192,
    carbsGrams: 245,
    fatGrams: 68,
    fibreGrams: 28,
    waterLitres: 4,
    sharedWithTeam: true,
    visibility: 'community',
  },
  {
    id: 'seed_meal_4',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    teamName: 'Riverside Tempo Crew',
    dateIso: getRelativePastDateIso(0),
    mealSlot: 'Full Day Schedule Upload',
    scheduleTitle: 'Morning Run Club & Barbell Fuel Schedule',
    itemsSummary:
      'Breakfast: 80g Rolled Oats + Whey Isolate + Blueberries · Lunch: 200g Grilled Chicken + 220g Jasmine Rice · Dinner: 180g Atlantic Salmon + Baby Potatoes + Asparagus',
    caloriesKcal: 2360,
    proteinGrams: 186,
    carbsGrams: 234,
    fatGrams: 65,
    fibreGrams: 28,
    waterLitres: 4,
    sharedWithTeam: true,
    visibility: 'community',
  },
];

export const SEED_PROGRESS_CHECKINS: FitnessProgressEntry[] = [
  {
    id: 'seed_progress_d3',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    teamName: 'Iron Barbell Squad',
    dateIso: getRelativePastDateIso(3),
    bodyweightKg: 82,
    benchmarkLiftKg: 156,
    fiveKmTimeSeconds: 1460,
    weeklySessionsCount: 4,
    readinessScore: 9,
    proteinGrams: 192,
    carbsGrams: 245,
    fatGrams: 68,
    totalMacrosGrams: 505,
    caloriesKcal: 2480,
    note: 'Strength day fueling check-in — full compound recovery macros hit (505g total macros).',
    sharedWithTeam: true,
    visibility: 'community',
  },
  {
    id: 'seed_progress_d0',
    userId: 'collett_trainer',
    userName: 'Coach Collett',
    teamName: 'Iron Barbell Squad',
    dateIso: getRelativePastDateIso(0),
    bodyweightKg: 81,
    benchmarkLiftKg: 180,
    fiveKmTimeSeconds: 1290,
    weeklySessionsCount: 5,
    readinessScore: 9,
    proteinGrams: 186,
    carbsGrams: 234,
    fatGrams: 65,
    totalMacrosGrams: 485,
    caloriesKcal: 2360,
    note: 'Leading morning barbell squad + Saturday Irchester 5K parkrun pacing (485g total macros).',
    sharedWithTeam: true,
    visibility: 'community',
  },
];




