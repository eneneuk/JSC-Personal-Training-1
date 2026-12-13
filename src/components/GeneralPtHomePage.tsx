import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  Camera,
  Check,
  ChefHat,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  CreditCard,
  Dumbbell,
  ExternalLink,
  Flame,
  Heart,
  Lock,
  MapPin,
  Phone,
  PhoneOff,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Booking, DiarySlot, MemberGoal, OfferCategory, TrainingOffer } from '../types';
import { HeroStudioVisual, OfferCategoryIllustration } from './EditorialIllustrations';
import {
  appendAdminPotentialUserAlert,
  BusinessSocialLinksBar,
} from './ClientGoalsQuestionnaireModal';
import { syncSessionsToGoogleCalendarOneClick } from './GoogleCalendarSyncPanel';
import { sendBookingConfirmationEmail } from '../utils/bookingConfirmationEmail';
import {
  loadSharedClientContactInfo,
  saveSharedClientContactInfo,
  SHARED_CLIENT_CONTACT_UPDATED_EVENT,
} from '../utils/sharedClientContactInfo';
import {
  OneToOneAdminAvailabilityManager,
  OneToOneOfferDiaryAvailabilityPanel,
} from './OneToOneOfferDiaryAvailabilityPanel';
import {
  BESPOKE_SCHEDULE_UPDATED_EVENT,
  BespokeScheduleItem,
  clearBespokeSchedule,
  DAYS_OF_WEEK_META,
  DayOfWeekKey,
  DEFAULT_FOUR_ONE_TO_ONE_OFFERS,
  loadBespokeSchedule,
  loadOneToOneAdminConfig,
  loadOneToOneHourlySchedule,
  MAIN_ONE_TO_ONE_OFFER_ID,
  ONE_TO_ONE_HOURLY_SCHEDULE_UPDATED_EVENT,
  OneToOneAdminConfigStore,
  OneToOneHourlyScheduleStore,
  removeSlotFromBespokeSchedule,
  toggleSlotInBespokeSchedule,
} from '../utils/oneToOneAvailability';
import {
  CallBusinessHoursConfig,
  DEFAULT_CALL_BUSINESS_HOURS,
  evaluateCallBusinessHours,
} from '../utils/callBusinessHours';
import {
  BRANDING_THEME_UPDATED_EVENT,
  loadBrandingThemeConfig,
  resolveActiveBrandLogoUrl,
} from '../utils/brandingThemeConfig';
import {
  FREE_MEAL_PLANNER_ACCESS_RESET_EVENT,
  FREE_MEAL_PLANNER_MAX_TESTS,
  FREE_MEAL_PLANNER_TRIES_UPDATED_EVENT,
  readUniqueVisitorMealPlannerTries,
} from '../utils/freeMealPlannerVisitorTests';
import { GoogleCloudSecurityAssurance } from './GoogleCloudSecurityAssurance';

export interface ClientGoalDiscoverySubmission {
  primaryGoals: string[];
  primaryGoalId?: string;
  mappedMemberGoal: MemberGoal;
  selectedGoals?: MemberGoal[];
  sex?: 'Male' | 'Female' | 'Prefer not to say';
  heightCm?: number;
  mappedOfferCategory: OfferCategory;
  preferredFormat: string;
  weeklySessions: string;
  weeklySessionsCount?: number;
  customGoalNote: string;
  clientName: string;
  clientEmail?: string;
  clientContact?: string;
  ageBracket?: string;
  occupationActivity?: string;
  dailyStepsEstimate?: string;
  motivationDrivers?: string[];
  ifNothingChanges?: string;
  pastObstacles?: string[];
  parqSelections?: string[];
  parqMedicalNotes?: string;
  jointSelections?: string[];
  injuryDetailNote?: string;
  postureSelections?: string[];
  barbellConfidence?: string;
  dietaryPreference?: string;
  eatingPattern?: string;
  preferredTimeWindows?: string[];
  suggestedDailyCalories?: number;
  suggestedDailyProteinGrams?: number;
  suggestedCarbsGrams?: number;
  suggestedFatGrams?: number;
  currentWeightKg?: number;
  targetWeightKg?: number;
}

export interface RaundsHomepageBookingItem {
  slot: DiarySlot;
  dayName: string;
  timeDisplay: string;
  individualRequirementNote?: string;
}

interface GeneralPtHomePageProps {
  offers: TrainingOffer[];
  bookings?: Booking[];
  isTrainerAdmin?: boolean;
  isPureAdminOnly?: boolean;
  isRegisteredClient?: boolean;
  onBookOneToOneSlot?: (slot: DiarySlot) => void;
  currentUserName?: string;
  currentUserEmail?: string;
  isSignedIn: boolean;
  isRecognisedRegisteredUser?: boolean;
  recognisedUserEmailOrName?: string;
  hasBookedPaidSession?: boolean;
  hasBookedAnySession?: boolean;
  hasBookedFreeConsultation?: boolean;
  hasBookedIntroOffer?: boolean;
  showFreeConsultationOffer?: boolean;
  onFreeConsultationBooked?: (options?: {
    email?: string;
    confirmationMessage?: string;
  }) => void;
  onMarkPaidSessionBooked?: () => void;
  onNavigateToTrainingOffers: (sectionHash?: string, filterCategory?: 'all' | OfferCategory) => void;
  onSaveClientGoalDiscovery: (submission: ClientGoalDiscoverySubmission) => void;
  onSignInRequest: () => void;
  onOpenRegisterModal?: () => void;
  onSignOut?: () => void;
  onBookRaundsSessions?: (
    items: RaundsHomepageBookingItem[],
    spotsPerSession: number,
    memberName: string
  ) => Promise<boolean>;
  onOpenWhatsAppModal?: () => void;
  onOpenGoalsQuestionnaire?: (initialGoalId?: string) => void;
  onOpenBookSlotChoiceModal?: () => void;
  onOpenIntroOfferModal?: () => void;
  openRaundsScheduleTrigger?: number;
  callBusinessHours?: CallBusinessHoursConfig;
  isDarkMode?: boolean;
  onOpenAdminSocialLinksManager?: () => void;
  onNavigateToMealPhotoAi?: () => void;
  onNavigateToMealTrackerPro?: () => void;
  onNavigateToFitnessTracker?: () => void;
  onOpenDataProtectionPolicy?: () => void;
  onNavigateToRunTracker?: () => void;
  onNavigateToCycleTracker?: () => void;
}

export const RAUNDS_STUDIO_LOCATION = '10 Park Rd, Raunds, Wellingborough NN9 6JL';
export const RAUNDS_GROUP_PRICE_PENCE = 600; // £6.00 per hour

interface WeeklyRaundsTemplate {
  templateId: string;
  dayIndex: number; // 0 = Monday ... 6 = Sunday
  dayName: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  shortDay: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  period: 'morning' | 'evening';
  startTime24: '06:30' | '09:30' | '10:30' | '19:00';
  timeLabel: '6:30am' | '9:30am' | '10:30am' | '7:00pm';
  timeRangeLabel: '6:30am – 7:30am' | '9:30am – 10:30am' | '10:30am – 11:30am' | '7:00pm – 8:00pm';
  workoutTitle: string;
  workoutFocusBadge: string;
  description: string;
  feedbackHighlight: string;
  category: OfferCategory;
  defaultBooked: number;
  maxCapacity: number;
  isFreestyleCustom?: boolean;
}

const RAUNDS_WEEKLY_SCHEDULE: WeeklyRaundsTemplate[] = [
  {
    templateId: 'raunds_mon_0630_legs',
    dayIndex: 0,
    dayName: 'Monday',
    shortDay: 'Mon',
    period: 'morning',
    startTime24: '06:30',
    timeLabel: '6:30am',
    timeRangeLabel: '6:30am – 7:30am',
    workoutTitle: 'Leg Work',
    workoutFocusBadge: 'Lower Body Strength & Conditioning',
    description:
      'Start the week strong with compound lower-body work: squats, lunges, posterior chain hinge patterns, and progressive leg strength.',
    feedbackHighlight: '1-to-1 trainer feedback on squat depth, knee tracking & bar bracing',
    category: 'strength',
    defaultBooked: 3,
    maxCapacity: 6,
  },
  {
    templateId: 'raunds_mon_1900_chest_arms',
    dayIndex: 0,
    dayName: 'Monday',
    shortDay: 'Mon',
    period: 'evening',
    startTime24: '19:00',
    timeLabel: '7:00pm',
    timeRangeLabel: '7:00pm – 8:00pm',
    workoutTitle: 'Chest & Arms',
    workoutFocusBadge: 'Upper Body Push, Chest & Arm Hypertrophy',
    description:
      'Structured bench & incline pressing paired with targeted biceps, triceps, and shoulder accessory supersets.',
    feedbackHighlight: '1-to-1 trainer feedback on pressing mechanics, elbow path & load selection',
    category: 'strength',
    defaultBooked: 3,
    maxCapacity: 6,
  },
  {
    templateId: 'raunds_tue_0630_aerobic',
    dayIndex: 1,
    dayName: 'Tuesday',
    shortDay: 'Tue',
    period: 'morning',
    startTime24: '06:30',
    timeLabel: '6:30am',
    timeRangeLabel: '6:30am – 7:30am',
    workoutTitle: 'Aerobic Exercise',
    workoutFocusBadge: 'Cardiovascular Engine & Stamina',
    description:
      'Guided aerobic conditioning intervals across Concept2 ergs, turf, and bodyweight engine blocks to boost heart-rate recovery and endurance.',
    feedbackHighlight: '1-to-1 trainer feedback on pacing splits, breathing cadence & work output',
    category: 'running_club',
    defaultBooked: 2,
    maxCapacity: 6,
  },
  {
    templateId: 'raunds_tue_1900_toning',
    dayIndex: 1,
    dayName: 'Tuesday',
    shortDay: 'Tue',
    period: 'evening',
    startTime24: '19:00',
    timeLabel: '7:00pm',
    timeRangeLabel: '7:00pm – 8:00pm',
    workoutTitle: 'Muscle Toning Exercise',
    workoutFocusBadge: 'Full-Body Lean Muscle Definition',
    description:
      'Controlled-tempo resistance circuits using dumbbells, kettlebells, and cables to sculpt lean muscle and elevate metabolic burn.',
    feedbackHighlight: '1-to-1 trainer feedback on time-under-tension, posture & muscle activation',
    category: 'nutrition_group',
    defaultBooked: 3,
    maxCapacity: 6,
  },
  {
    templateId: 'raunds_wed_0630_chest_arms',
    dayIndex: 2,
    dayName: 'Wednesday',
    shortDay: 'Wed',
    period: 'morning',
    startTime24: '06:30',
    timeLabel: '6:30am',
    timeRangeLabel: '6:30am – 7:30am',
    workoutTitle: 'Chest & Arms',
    workoutFocusBadge: 'Mid-Week Upper Body Strength & Arms',
    description:
      'Morning upper-body strength block focusing on chest pressing variations, tricep lockout power, and bicep volume.',
    feedbackHighlight: '1-to-1 trainer feedback on scapular stability, tempo & progressive overload',
    category: 'strength',
    defaultBooked: 3,
    maxCapacity: 6,
  },
  {
    templateId: 'raunds_wed_1900_legs',
    dayIndex: 2,
    dayName: 'Wednesday',
    shortDay: 'Wed',
    period: 'evening',
    startTime24: '19:00',
    timeLabel: '7:00pm',
    timeRangeLabel: '7:00pm – 8:00pm',
    workoutTitle: 'Leg Workout',
    workoutFocusBadge: 'Evening Lower Body Strength & Glutes/Hamstrings',
    description:
      'Mid-week evening lower-body session targeting quads, hamstrings, glutes, and single-leg stability under coached supervision.',
    feedbackHighlight: '1-to-1 trainer feedback on hip hinge mechanics, stance & safe progression',
    category: 'strength',
    defaultBooked: 4,
    maxCapacity: 6,
  },
  {
    templateId: 'raunds_thu_0630_freestyle',
    dayIndex: 3,
    dayName: 'Thursday',
    shortDay: 'Thu',
    period: 'morning',
    startTime24: '06:30',
    timeLabel: '6:30am',
    timeRangeLabel: '6:30am – 7:30am',
    workoutTitle: 'Freestyle Workout',
    workoutFocusBadge: 'Dependent on Individual Client Requirements',
    description:
      'Bespoke open-programme group hour tailored directly around each attending member’s individual client requirements, weak points, or target lifts.',
    feedbackHighlight: 'Dedicated 1-to-1 trainer feedback tailored to your personal exercise requests',
    category: 'strength',
    defaultBooked: 2,
    maxCapacity: 6,
    isFreestyleCustom: true,
  },
  {
    templateId: 'raunds_fri_0630_core_hyrox',
    dayIndex: 4,
    dayName: 'Friday',
    shortDay: 'Fri',
    period: 'morning',
    startTime24: '06:30',
    timeLabel: '6:30am',
    timeRangeLabel: '6:30am – 7:30am',
    workoutTitle: 'Core Exercise Workout & Hyrox',
    workoutFocusBadge: 'Core Stability + Functional Hyrox Conditioning',
    description:
      'Finish the working week with targeted abdominal & trunk stability work combined with high-energy Hyrox functional stations (SkiErg, Sleds, Wall Balls & Carries).',
    feedbackHighlight: '1-to-1 trainer feedback on core bracing, Hyrox station efficiency & transitions',
    category: 'duo',
    defaultBooked: 3,
    maxCapacity: 6,
  },
  {
    templateId: 'raunds_sat_1030_squad_pod',
    dayIndex: 5,
    dayName: 'Saturday',
    shortDay: 'Sat',
    period: 'morning',
    startTime24: '10:30',
    timeLabel: '10:30am',
    timeRangeLabel: '10:30am – 11:30am',
    workoutTitle: 'Saturday Squad Conditioning & Barbell Pod',
    workoutFocusBadge: 'Weekend Small-Group Strength & Engine Circuit',
    description:
      'Weekend coached small-group strength and metabolic conditioning block using barbells, kettlebells, sled turf, and team stations.',
    feedbackHighlight: '1-to-1 trainer feedback on compound lift technique & station pacing',
    category: 'strength',
    defaultBooked: 3,
    maxCapacity: 6,
  },
  {
    templateId: 'raunds_sun_0930_mobility_core',
    dayIndex: 6,
    dayName: 'Sunday',
    shortDay: 'Sun',
    period: 'morning',
    startTime24: '09:30',
    timeLabel: '9:30am',
    timeRangeLabel: '9:30am – 10:30am',
    workoutTitle: 'Sunday Mobility, Core & Recovery Session',
    workoutFocusBadge: 'Guided Joint Mobility, Core Bracing & Active Recovery',
    description:
      'Reset for the week ahead with coached hip/shoulder mobility, deep core stability drills, posture work, and low-impact aerobic flow.',
    feedbackHighlight: '1-to-1 trainer feedback on joint alignment, breathing & core control',
    category: 'nutrition_group',
    defaultBooked: 2,
    maxCapacity: 6,
  },
];

function getUpcomingWeekMonday(weekOffset: number): Date {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfFutureWeek = new Date(today);
  // Start strictly on tomorrow (today + 1) so only future dates are shown across the 7-day diary
  startOfFutureWeek.setDate(today.getDate() + 1 + Math.max(0, weekOffset) * 7);
  return startOfFutureWeek;
}

function formatIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatShortBritishDate(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return dateIso;
  return `${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}-${y}`;
}

function formatFullBritishDate(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return dateIso;
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  const weekday = dateObj.toLocaleDateString('en-GB', { weekday: 'short' });
  return `${weekday}, ${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}-${y}`;
}

export interface PtGoalOption {
  id: string;
  title: string;
  subtitle: string;
  mappedGoal: MemberGoal;
  mappedCategory: OfferCategory;
  recommendedProgram: string;
  weeklyBlueprint: string;
  expectedOutcome12Weeks: string;
}

export const PT_GOAL_OPTIONS: PtGoalOption[] = [
  {
    id: 'fat_loss_nutrition',
    title: 'Sustainable Fat Loss & Body Recomposition',
    subtitle: 'Drop stubborn body fat, tone up & dial in realistic daily calories and protein without crash dieting.',
    mappedGoal: 'Weight Loss & Nutrition',
    mappedCategory: 'nutrition_group',
    recommendedProgram: '1-on-1 Fat Loss Coaching + Macro & Accountability Pod',
    weeklyBlueprint: '2x 60-min resistance & metabolic studio sessions + personalised daily calorie/protein target & Friday check-in.',
    expectedOutcome12Weeks: 'Typical client outcome: -5kg to -9kg scale weight while preserving lean muscle and energy.',
  },
  {
    id: 'strength_muscle',
    title: 'Build Strength, Muscle Tone & Barbell Technique',
    subtitle: 'Master compound lifts (squat, deadlift, press) with progressive overload and hands-on form coaching.',
    mappedGoal: 'Strength Training',
    mappedCategory: 'strength',
    recommendedProgram: '1-on-1 or Small-Group Compound Strength Coaching',
    weeklyBlueprint: '2x–3x structured strength blocks tracking every set, rep, and barbell PB in your client logbook.',
    expectedOutcome12Weeks: 'Typical client outcome: +25% to +40% strength increase across primary lifts and visibly stronger posture.',
  },
  {
    id: 'duo_partner_pt',
    title: 'Train With a Partner, Friend or Spouse (Duo 2-on-1 PT)',
    subtitle: 'Share the coaching experience, split the session cost, and keep each other accountable every week.',
    mappedGoal: 'Duo Sessions',
    mappedCategory: 'duo',
    recommendedProgram: '2-on-1 Duo Partner Personal Training',
    weeklyBlueprint: 'Customised partner supersets tailored to each person’s individual strength level so both progress safely.',
    expectedOutcome12Weeks: 'Typical client outcome: 96% session attendance rate with shared milestones and zero gym intimidation.',
  },
  {
    id: 'running_endurance',
    title: 'Improve 5K / 10K Running Speed & Stamina',
    subtitle: 'Build an aerobic engine, stronger knees/hips, and faster pacing for race day or Saturday 5K runs.',
    mappedGoal: 'Running Club',
    mappedCategory: 'running_club',
    recommendedProgram: 'Running Conditioning PT + Tempo Track & Free Saturday 5K Squad',
    weeklyBlueprint: '1x strength-for-runners studio session + 1x coached interval track session + Saturday paced 5K.',
    expectedOutcome12Weeks: 'Typical client outcome: 2–4 minutes faster 5K time with stronger single-leg stability and zero shin splints.',
  },
  {
    id: 'confidence_mobility',
    title: 'Beginner Gym Confidence, Core Stability & Mobility',
    subtitle: 'Never stepped into a weight room or returning after a break/injury? Train in a calm, private studio.',
    mappedGoal: 'Strength Training',
    mappedCategory: 'strength',
    recommendedProgram: '1-on-1 Foundations & Movement Confidence PT',
    weeklyBlueprint: 'Step-by-step coaching on breathing, core bracing, joint mobility, and foundational dumbbell/kettlebell movements.',
    expectedOutcome12Weeks: 'Typical client outcome: Complete confidence with free weights, pain-free daily movement, and a sustainable routine.',
  },
];

const PT_SERVICES = [
  {
    index: '01',
    offerId: 'seed_offer_strength',
    type: 'Tuesdays · Barbell Foundations',
    title: 'Introduction to Barbell',
    priceHint: '£15 / session',
    maxPeopleLabel: 'Maximum of 5 people',
    summary:
      'Build rock-solid strength and complete confidence under the bar in a supportive, ego-free private studio (maximum of 5 people per session). Scheduled on Tuesdays at 11:00am across Squat, Bench Press, Deadlift, and Overhead Press.',
    highlights: [
      'Maximum of 5 people per session — slot shows as booked once 5 people reserve',
      'Step-by-step technique breakdown for Squat, Bench Press, Deadlift & Overhead Press',
      'Dedicated coaching (£15/session default, Admin adjustable) with safety spotting',
      'Core bracing, breathing mechanics, and joint mobility prep before every lifting block',
      'Scheduled every Tuesday at 11:00am in the morning (1 introduction class per day)',
    ],
    category: 'strength' as OfferCategory,
  },
  {
    index: '02',
    offerId: 'seed_offer_duo',
    type: 'Wednesdays · Full-Body Circuit Fitness',
    title: 'Introduction to Circuit Training',
    priceHint: '£15 / session',
    maxPeopleLabel: 'Maximum of 5 people',
    summary:
      'Build all-round cardiovascular fitness, muscular stamina, and full-body strength in a supportive, ego-free private studio (maximum of 5 people per session). Scheduled on Wednesdays at 11:00am across structured full-body circuit stations combining upper-body, lower-body, core, and erg intervals.',
    highlights: [
      'Maximum of 5 people per session — slot shows as booked once 5 people reserve',
      'Full-body circuit rotating across Kettlebell Swings, Dumbbell Presses, Goblet Squats, Rowing/Ski Ergs & Core Stations',
      'Work-to-rest intervals scaled to your current fitness level for fat loss, stamina & general conditioning (£15/session)',
      'Dedicated coaching on safe station transitions, posture bracing, and breathing mechanics between rounds',
      'Scheduled every Wednesday at 11:00am in the morning (1 introduction class per day)',
    ],
    category: 'duo' as OfferCategory,
  },
  {
    index: '03',
    offerId: 'seed_offer_nutrition',
    type: 'Thursdays · Upper-Body Strength & Conditioning',
    title: 'Introduction to Strength and Conditioning (Upper body)',
    priceHint: '£15 / session',
    maxPeopleLabel: 'Maximum of 5 people',
    summary:
      'Build rock-solid upper-body strength, posture stability, and pressing/pulling confidence in a supportive, ego-free private studio (maximum of 5 people per session). Scheduled on Thursdays at 11:00am across Chest Press, Overhead Press, Dumbbell/Cable Rows, Pull-Downs, and upper-body conditioning finishers.',
    highlights: [
      'Maximum of 5 people per session — slot shows as booked once 5 people reserve',
      'Step-by-step coaching across pressing, rowing, shoulder stability, arm accessories & core bracing',
      'Dedicated upper-body conditioning finishers (£15/session default, Admin adjustable) with tailored starting weights',
      'Joint-friendly posture setup, scapular control, and controlled tempo before every working set',
      'Scheduled every Thursday at 11:00am in the morning (1 introduction class per day)',
    ],
    category: 'nutrition_group' as OfferCategory,
  },
  {
    index: '04',
    offerId: 'seed_offer_runclub',
    type: 'Fridays · Lower-Body Strength & Conditioning',
    title: 'Introduction to Strength and Conditioning (Lower body)',
    priceHint: '£15 / session',
    maxPeopleLabel: 'Maximum of 5 people',
    summary:
      'Build rock-solid lower-body strength, hip power, and athletic leg stamina in a supportive, ego-free private studio (maximum of 5 people per session). Scheduled on Fridays at 11:00am across Squats, Deadlifts & RDLs, Split Squats, Glute Drive, and lower-body sled/erg conditioning.',
    highlights: [
      'Maximum of 5 people per session — slot shows as booked once 5 people reserve',
      'Step-by-step coaching across Squats, Hip Hinges, Lunges, Glute Bridges & posterior-chain strength',
      'Athletic lower-body conditioning finishers on the sled turf and ergs (£15/session default, Admin adjustable)',
      'Ankle, hip, and knee mobility prep plus safe core bracing mechanics matched to your ability',
      'Scheduled every Friday at 11:00am in the morning (1 introduction class per day)',
    ],
    category: 'running_club' as OfferCategory,
  },
];

const FAQ_ITEMS = [
  {
    question: 'Do I need to be fit before starting personal training?',
    answer:
      'Not at all. Over 60% of our clients start as complete beginners or after years away from exercise. Every movement is scaled to your current mobility, joint history, and fitness level from day one.',
  },
  {
    question: 'Where do sessions take place and what equipment do you have?',
    answer:
      'Sessions take place at the private JSC PT & Performance Studio (serving Wellingborough, Irchester, Rushden & Northamptonshire), equipped with competition power racks, calibrated barbells, dumbbells, sled turf, and Concept2 ergs—plus outdoor track/park sessions for running.',
  },
  {
    question: 'Am I locked into a long-term gym contract?',
    answer:
      'No. You can book individual sessions, Duo partner slots, or 3-week blocks directly through our live Training Offers & Booking Diary with complete price transparency.',
  },
  {
    question: 'How does the nutrition and calorie coaching work?',
    answer:
      'Every client gets access to our Client Fitness Hub where you can set your primary goal, log your daily meals, automatically calculate calories and macros (protein, carbs, fats), and track your body weight and waist trend over time.',
  },
];

const VISIT_GOAL_POPUP_KEY = 'collett_visit_goal_popup_shown_v1';
const VISIT_CALL_POPUP_KEY = 'collett_visit_call_popup_shown_v1';

let hasShownGoalPopupInMemory = false;
let hasShownCallPopupInMemory = false;

function hasGoalPopupOpenedThisVisit(): boolean {
  if (hasShownGoalPopupInMemory) return true;
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(VISIT_GOAL_POPUP_KEY) === '1';
  } catch {
    return hasShownGoalPopupInMemory;
  }
}

function markGoalPopupOpenedThisVisit(): void {
  hasShownGoalPopupInMemory = true;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(VISIT_GOAL_POPUP_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function hasCallPopupOpenedThisVisit(): boolean {
  if (hasShownCallPopupInMemory) return true;
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(VISIT_CALL_POPUP_KEY) === '1';
  } catch {
    return hasShownCallPopupInMemory;
  }
}

function markCallPopupOpenedThisVisit(): void {
  hasShownCallPopupInMemory = true;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(VISIT_CALL_POPUP_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export interface BookedConsultationSlotRecord {
  id: string;
  dateIso: string;
  startTime24: string;
  endTime24: string;
  labelAmPm: string;
  dayName: string;
  shortDate: string;
  clientName: string;
  goal: string;
  preferredWindow: string;
  notes?: string;
  bookedAtIso: string;
  bookedByRegisteredUser?: boolean;
  bookedByEmail?: string;
}

export const CONSULTATION_BOOKINGS_STORAGE_KEY = 'collett_booked_consultations_v1';
export const VISITOR_FREE_CONSULTATION_BOOKED_KEY =
  'jsc_visitor_free_30min_consultation_booked_v1';
export const FREE_CONSULTATION_BOOKED_EVENT = 'jsc-free-consultation-booked';

export function loadBookedConsultations(): BookedConsultationSlotRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CONSULTATION_BOOKINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function hasVisitorBookedFree30MinConsultation(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem(VISITOR_FREE_CONSULTATION_BOOKED_KEY) === 'true') {
      return true;
    }
    return loadBookedConsultations().some((record) => !record.bookedByRegisteredUser);
  } catch {
    return false;
  }
}

export function markVisitorFree30MinConsultationBooked(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VISITOR_FREE_CONSULTATION_BOOKED_KEY, 'true');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(FREE_CONSULTATION_BOOKED_EVENT));
}

export function clearVisitorFree30MinConsultationBooked(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(VISITOR_FREE_CONSULTATION_BOOKED_KEY);
    window.localStorage.removeItem(CONSULTATION_BOOKINGS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(FREE_CONSULTATION_BOOKED_EVENT));
}

function saveBookedConsultations(
  records: BookedConsultationSlotRecord[],
  isRegisteredUser = false
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSULTATION_BOOKINGS_STORAGE_KEY, JSON.stringify(records));
    if (records.length > 0 && !isRegisteredUser) {
      markVisitorFree30MinConsultationBooked();
    }
  } catch {
    // ignore storage errors
  }
}

function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '00:00').split(':');
  const h = parseInt(hStr || '0', 10);
  const m = parseInt(mStr || '0', 10);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

const CONSULT_HALF_HOUR_SLOTS: Array<{
  startTime24: string;
  endTime24: string;
  labelAmPm: string;
  windowCategory: 'early_morning' | 'daytime' | 'evening';
}> = [
  { startTime24: '06:00', endTime24: '06:30', labelAmPm: '6:00am – 6:30am', windowCategory: 'early_morning' },
  { startTime24: '06:30', endTime24: '07:00', labelAmPm: '6:30am – 7:00am', windowCategory: 'early_morning' },
  { startTime24: '07:00', endTime24: '07:30', labelAmPm: '7:00am – 7:30am', windowCategory: 'early_morning' },
  { startTime24: '07:30', endTime24: '08:00', labelAmPm: '7:30am – 8:00am', windowCategory: 'early_morning' },
  { startTime24: '08:00', endTime24: '08:30', labelAmPm: '8:00am – 8:30am', windowCategory: 'early_morning' },
  { startTime24: '08:30', endTime24: '09:00', labelAmPm: '8:30am – 9:00am', windowCategory: 'early_morning' },
  { startTime24: '09:00', endTime24: '09:30', labelAmPm: '9:00am – 9:30am', windowCategory: 'daytime' },
  { startTime24: '09:30', endTime24: '10:00', labelAmPm: '9:30am – 10:00am', windowCategory: 'daytime' },
  { startTime24: '10:00', endTime24: '10:30', labelAmPm: '10:00am – 10:30am', windowCategory: 'daytime' },
  { startTime24: '10:30', endTime24: '11:00', labelAmPm: '10:30am – 11:00am', windowCategory: 'daytime' },
  { startTime24: '11:00', endTime24: '11:30', labelAmPm: '11:00am – 11:30am', windowCategory: 'daytime' },
  { startTime24: '11:30', endTime24: '12:00', labelAmPm: '11:30am – 12:00pm', windowCategory: 'daytime' },
  { startTime24: '12:00', endTime24: '12:30', labelAmPm: '12:00pm – 12:30pm', windowCategory: 'daytime' },
  { startTime24: '12:30', endTime24: '13:00', labelAmPm: '12:30pm – 1:00pm', windowCategory: 'daytime' },
  { startTime24: '13:00', endTime24: '13:30', labelAmPm: '1:00pm – 1:30pm', windowCategory: 'daytime' },
  { startTime24: '13:30', endTime24: '14:00', labelAmPm: '1:30pm – 2:00pm', windowCategory: 'daytime' },
  { startTime24: '14:00', endTime24: '14:30', labelAmPm: '2:00pm – 2:30pm', windowCategory: 'daytime' },
  { startTime24: '14:30', endTime24: '15:00', labelAmPm: '2:30pm – 3:00pm', windowCategory: 'daytime' },
  { startTime24: '15:00', endTime24: '15:30', labelAmPm: '3:00pm – 3:30pm', windowCategory: 'daytime' },
  { startTime24: '15:30', endTime24: '16:00', labelAmPm: '3:30pm – 4:00pm', windowCategory: 'daytime' },
  { startTime24: '16:00', endTime24: '16:30', labelAmPm: '4:00pm – 4:30pm', windowCategory: 'daytime' },
  { startTime24: '16:30', endTime24: '17:00', labelAmPm: '4:30pm – 5:00pm', windowCategory: 'daytime' },
  { startTime24: '17:00', endTime24: '17:30', labelAmPm: '5:00pm – 5:30pm', windowCategory: 'evening' },
  { startTime24: '17:30', endTime24: '18:00', labelAmPm: '5:30pm – 6:00pm', windowCategory: 'evening' },
  { startTime24: '18:00', endTime24: '18:30', labelAmPm: '6:00pm – 6:30pm', windowCategory: 'evening' },
  { startTime24: '18:30', endTime24: '19:00', labelAmPm: '6:30pm – 7:00pm', windowCategory: 'evening' },
  { startTime24: '19:00', endTime24: '19:30', labelAmPm: '7:00pm – 7:30pm', windowCategory: 'evening' },
  { startTime24: '19:30', endTime24: '20:00', labelAmPm: '7:30pm – 8:00pm', windowCategory: 'evening' },
];

export const GeneralPtHomePage: React.FC<GeneralPtHomePageProps> = ({
  offers,
  bookings = [],
  isTrainerAdmin = false,
  isPureAdminOnly,
  isRegisteredClient = false,
  onBookOneToOneSlot,
  currentUserName,
  currentUserEmail,
  isSignedIn,
  isRecognisedRegisteredUser = true,
  recognisedUserEmailOrName,
  hasBookedPaidSession = false,
  hasBookedFreeConsultation = false,
  hasBookedIntroOffer = false,
  onFreeConsultationBooked,
  onMarkPaidSessionBooked,
  onNavigateToTrainingOffers,
  onSaveClientGoalDiscovery,
  onSignInRequest,
  onOpenRegisterModal,
  onSignOut,
  onBookRaundsSessions,
  onOpenWhatsAppModal,
  onOpenGoalsQuestionnaire,
  onOpenBookSlotChoiceModal,
  onOpenIntroOfferModal,
  openRaundsScheduleTrigger = 0,
  callBusinessHours = DEFAULT_CALL_BUSINESS_HOURS,
  isDarkMode = false,
  onOpenAdminSocialLinksManager,
  onNavigateToMealPhotoAi,
  onNavigateToMealTrackerPro,
  onNavigateToFitnessTracker,
  onOpenDataProtectionPolicy,
}) => {
  const [brandingConfig, setBrandingConfig] = useState(() => loadBrandingThemeConfig());
  const activeLogoUrl = resolveActiveBrandLogoUrl(isDarkMode, brandingConfig);
  const canBookTrainingSlot = Boolean(isRegisteredClient && !isTrainerAdmin);
  const shouldShowHomepageFreeConsultationSection =
    Boolean(isRegisteredClient) &&
    !(isPureAdminOnly ?? Boolean(isTrainerAdmin)) &&
    !hasBookedFreeConsultation;
  const readVisitorScannerTriesUsed = (): number => {
    if (typeof window === 'undefined') return 0;
    try {
      const raw = Number(window.localStorage.getItem('collett_free_ai_meal_tracker_tests_v2') || '0');
      return Number.isFinite(raw) ? Math.max(0, Math.min(3, raw)) : 0;
    } catch {
      return 0;
    }
  };
  const [visitorScannerTriesUsed, setVisitorScannerTriesUsed] = useState<number>(() =>
    readVisitorScannerTriesUsed()
  );
  const [visitorPlannerTriesUsed, setVisitorPlannerTriesUsed] = useState<number>(() =>
    readUniqueVisitorMealPlannerTries()
  );

  useEffect(() => {
    const syncVisitorTries = () => {
      setVisitorScannerTriesUsed(readVisitorScannerTriesUsed());
      setVisitorPlannerTriesUsed(readUniqueVisitorMealPlannerTries());
    };
    window.addEventListener('jsc-ai-meal-scanner-tries-updated', syncVisitorTries);
    window.addEventListener('jsc-ai-meal-tracker-access-reset', syncVisitorTries);
    window.addEventListener(FREE_MEAL_PLANNER_TRIES_UPDATED_EVENT, syncVisitorTries);
    window.addEventListener(FREE_MEAL_PLANNER_ACCESS_RESET_EVENT, syncVisitorTries);
    window.addEventListener('storage', syncVisitorTries);
    return () => {
      window.removeEventListener('jsc-ai-meal-scanner-tries-updated', syncVisitorTries);
      window.removeEventListener('jsc-ai-meal-tracker-access-reset', syncVisitorTries);
      window.removeEventListener(FREE_MEAL_PLANNER_TRIES_UPDATED_EVENT, syncVisitorTries);
      window.removeEventListener(FREE_MEAL_PLANNER_ACCESS_RESET_EVENT, syncVisitorTries);
      window.removeEventListener('storage', syncVisitorTries);
    };
  }, []);

  const visitorScannerTriesRemaining = Math.max(0, 3 - visitorScannerTriesUsed);
  const visitorPlannerTriesRemaining = Math.max(
    0,
    FREE_MEAL_PLANNER_MAX_TESTS - visitorPlannerTriesUsed
  );
  const [oneToOneAdminConfig, setOneToOneAdminConfig] = useState<OneToOneAdminConfigStore>(() =>
    loadOneToOneAdminConfig()
  );
  const [oneToOneHourlySchedule, setOneToOneHourlySchedule] = useState<OneToOneHourlyScheduleStore>(
    () => loadOneToOneHourlySchedule()
  );
  const [showOneToOneAdminPanel, setShowOneToOneAdminPanel] = useState<boolean>(false);
  const [bespokeScheduleItems, setBespokeScheduleItems] = useState<BespokeScheduleItem[]>(() =>
    loadBespokeSchedule()
  );

  useEffect(() => {
    const handleSync = () => {
      setOneToOneAdminConfig(loadOneToOneAdminConfig());
    };
    const handleHourlySync = () => {
      setOneToOneHourlySchedule(loadOneToOneHourlySchedule());
    };
    const handleBespokeSync = () => {
      setBespokeScheduleItems(loadBespokeSchedule());
    };
    const handleBrandingSync = () => {
      setBrandingConfig(loadBrandingThemeConfig());
    };
    window.addEventListener('collett-1to1-config-updated', handleSync);
    window.addEventListener(ONE_TO_ONE_HOURLY_SCHEDULE_UPDATED_EVENT, handleHourlySync);
    window.addEventListener(BESPOKE_SCHEDULE_UPDATED_EVENT, handleBespokeSync);
    window.addEventListener(BRANDING_THEME_UPDATED_EVENT, handleBrandingSync);
    window.addEventListener('storage', handleBespokeSync);
    return () => {
      window.removeEventListener('collett-1to1-config-updated', handleSync);
      window.removeEventListener(ONE_TO_ONE_HOURLY_SCHEDULE_UPDATED_EVENT, handleHourlySync);
      window.removeEventListener(BESPOKE_SCHEDULE_UPDATED_EVENT, handleBespokeSync);
      window.removeEventListener(BRANDING_THEME_UPDATED_EVENT, handleBrandingSync);
      window.removeEventListener('storage', handleBespokeSync);
    };
  }, []);

  // Live clock tick so business-hours check stays accurate in real time
  const [clockTick, setClockTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClockTick(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const callHoursStatus = useMemo(
    () => evaluateCallBusinessHours(callBusinessHours, new Date(clockTick)),
    [callBusinessHours, clockTick]
  );

  // Track once-per-visit popup display in sessionStorage (with in-memory fallback)
  const [hasTriggered15sPopup, setHasTriggered15sPopup] = useState<boolean>(() =>
    hasGoalPopupOpenedThisVisit()
  );
  const [showGoalPopup, setShowGoalPopup] = useState<boolean>(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(() =>
    hasGoalPopupOpenedThisVisit() ? 0 : 3
  );

  // Follow-up Call Overlay Popup State (overlays 2 seconds after the initial Goals Popup, once per visit)
  const [showCallPopup, setShowCallPopup] = useState<boolean>(false);
  const [hasTriggeredCallPopup, setHasTriggeredCallPopup] = useState<boolean>(() =>
    hasCallPopupOpenedThisVisit()
  );

  // Goal Discovery Form State inside the Popup (no option selected by default)
  const [selectedGoalIds, setSelectedGoalIds] = useState<string[]>([]);
  const [preferredFormat, setPreferredFormat] = useState<string>('');
  const [weeklySessions, setWeeklySessions] = useState<string>('');
  const [customGoalNote, setCustomGoalNote] = useState<string>('');
  const [clientNameInput, setClientNameInput] = useState<string>(currentUserName || '');
  const [goalSubmitted, setGoalSubmitted] = useState<boolean>(false);
  const [goalSelectionError, setGoalSelectionError] = useState<boolean>(false);
  const [showOriginalGoalsReview, setShowOriginalGoalsReview] = useState<boolean>(false);
  const savedOriginalGoals = useMemo(() => {
    try {
      const raw = localStorage.getItem('collett_client_goals_questionnaire_v2');
      const macroRaw = localStorage.getItem('collett_client_goal_macro_profile_v1');
      return {
        questionnaire: raw ? JSON.parse(raw) : null,
        macroProfile: macroRaw ? JSON.parse(macroRaw) : null,
      };
    } catch {
      return { questionnaire: null, macroProfile: null };
    }
  }, [showOriginalGoalsReview, isSignedIn, isRegisteredClient]);

  // Consultation Enquiry State on the Landing Page
  const [consultName, setConsultName] = useState<string>(() => {
    const shared = loadSharedClientContactInfo();
    return shared.fullName || (isRegisteredClient ? currentUserName || '' : '');
  });
  useEffect(() => {
    const shared = loadSharedClientContactInfo();
    if (!consultName.trim()) {
      if (shared.fullName) {
        setConsultName(shared.fullName);
      } else if (isRegisteredClient && currentUserName) {
        setConsultName(currentUserName);
      }
    }
  }, [isRegisteredClient, currentUserName, consultName]);
  const [consultGoal, setConsultGoal] = useState<string>('Lose Weight & Improve Nutrition');
  const [consultPreferredTime, setConsultPreferredTime] = useState<string>('Early Mornings (5am–9am)');
  const [consultMessage, setConsultMessage] = useState<string>('');
  const [consultSubmitted, setConsultSubmitted] = useState<boolean>(false);
  const [consultWeekOffset, setConsultWeekOffset] = useState<number>(0);
  const [consultDayIndex, setConsultDayIndex] = useState<number>(0);
  const [consultFilterByWindow, setConsultFilterByWindow] = useState<boolean>(false);
  const [bookedConsultations, setBookedConsultations] = useState<BookedConsultationSlotRecord[]>(
    () => loadBookedConsultations()
  );
  const [selectedConsultSpotKey, setSelectedConsultSpotKey] = useState<string>('');
  const [isConsultDiaryOpen, setIsConsultDiaryOpen] = useState<boolean>(false);
  const [consultSlotError, setConsultSlotError] = useState<boolean>(false);
  const [latestBookedConsultRecord, setLatestBookedConsultRecord] =
    useState<BookedConsultationSlotRecord | null>(null);

  // Popup state when a new visitor / unregistered user clicks the RED "Book" button on an "Introduction to..." session
  const [showVisitorConsultationRequiredModal, setShowVisitorConsultationRequiredModal] =
    useState<boolean>(false);
  const [visitorTargetIntroSessionTitle, setVisitorTargetIntroSessionTitle] = useState<string>(
    'Introduction to Barbell'
  );
  const [visitorTargetIntroScheduleHint, setVisitorTargetIntroScheduleHint] = useState<string>(
    'Tuesdays at 11:00am'
  );
  const [visitorConsultName, setVisitorConsultName] = useState<string>(
    () => loadSharedClientContactInfo().fullName
  );
  const [visitorConsultEmail, setVisitorConsultEmail] = useState<string>(
    () => loadSharedClientContactInfo().email
  );
  const [visitorConsultPhone, setVisitorConsultPhone] = useState<string>(
    () => loadSharedClientContactInfo().phone
  );
  const [visitorConsultDay, setVisitorConsultDay] = useState<string>('Next Available Weekday');
  const [visitorConsultTimeWindow, setVisitorConsultTimeWindow] = useState<string>(
    'Morning (9:00am – 12:00pm)'
  );
  const [visitorConsultFormat, setVisitorConsultFormat] = useState<string>(
    'In-Person at 10 Park Road Raunds NN9 6JL (30 Mins)'
  );
  const [visitorConsultNotes, setVisitorConsultNotes] = useState<string>('');
  const [visitorConsultConfirmedRef, setVisitorConsultConfirmedRef] = useState<string | null>(null);

  useEffect(() => {
    const syncContactFromStore = () => {
      const shared = loadSharedClientContactInfo();
      if (shared.fullName) {
        setConsultName((prev) => prev.trim() || shared.fullName);
        setVisitorConsultName((prev) => prev.trim() || shared.fullName);
      }
      if (shared.email) {
        setVisitorConsultEmail((prev) => prev.trim() || shared.email);
      }
      if (shared.phone) {
        setVisitorConsultPhone((prev) => prev.trim() || shared.phone);
      }
    };
    window.addEventListener(SHARED_CLIENT_CONTACT_UPDATED_EVENT, syncContactFromStore);
    window.addEventListener('storage', syncContactFromStore);
    return () => {
      window.removeEventListener(SHARED_CLIENT_CONTACT_UPDATED_EVENT, syncContactFromStore);
      window.removeEventListener('storage', syncContactFromStore);
    };
  }, []);

  const handleOpenVisitorConsultationRequiredPopup = (
    sessionTitle: string,
    scheduleHint = '11:00am Scheduled Session'
  ) => {
    const shared = loadSharedClientContactInfo();
    if (shared.fullName) {
      setVisitorConsultName(shared.fullName);
    } else if (isRegisteredClient && currentUserName && !visitorConsultName.trim()) {
      setVisitorConsultName(currentUserName);
    }
    if (shared.email) {
      setVisitorConsultEmail(shared.email);
    } else if (isRegisteredClient && currentUserEmail && !visitorConsultEmail.trim()) {
      setVisitorConsultEmail(currentUserEmail);
    }
    if (shared.phone) {
      setVisitorConsultPhone(shared.phone);
    }
    setVisitorTargetIntroSessionTitle(sessionTitle);
    setVisitorTargetIntroScheduleHint(scheduleHint);
    setVisitorConsultConfirmedRef(null);
    setShowVisitorConsultationRequiredModal(true);
  };

  // Core 4 Training Offers Summary Dropdown State
  const [expandedOfferSummaries, setExpandedOfferSummaries] = useState<Record<string, boolean>>({});

  const toggleOfferSummary = (offerId: string) => {
    setExpandedOfferSummaries((prev) => ({
      ...prev,
      [offerId]: !prev[offerId],
    }));
  };

  // =========================================================================
  // RAUNDS (£6/HR) WEEKLY PRE-ARRANGED GROUP TRAINING TIMETABLE & BOOKING STATE
  // =========================================================================
  const [isRaundsAvailabilityOpen, setIsRaundsAvailabilityOpen] = useState<boolean>(false);
  const [raundsDayFilter, setRaundsDayFilter] = useState<'all' | number>(0);
  const [raundsWeekOffset, setRaundsWeekOffset] = useState<number>(0);
  const [raundsTimeFilter, setRaundsTimeFilter] = useState<'all' | 'morning' | 'evening'>('all');
  const [selectedRaundsSlotIds, setSelectedRaundsSlotIds] = useState<string[]>([]);
  const [showRaundsBookingModal, setShowRaundsBookingModal] = useState<boolean>(false);
  const [raundsBookingMemberName, setRaundsBookingMemberName] = useState<string>(
    currentUserName || ''
  );
  const [raundsBookingPhone, setRaundsBookingPhone] = useState<string>('');
  const [raundsSpotsPerSession, setRaundsSpotsPerSession] = useState<number>(1);
  const [raundsFreestyleRequirement, setRaundsFreestyleRequirement] = useState<string>(
    'Barbell compound technique & progressive strength focus'
  );
  const [raundsTrainerFeedbackNote, setRaundsTrainerFeedbackNote] = useState<string>('');
  const [raundsCardNumber, setRaundsCardNumber] = useState<string>('4532 •••• •••• 8891');
  const [raundsCardExpiry, setRaundsCardExpiry] = useState<string>('09/28');
  const [raundsCardCvc, setRaundsCardCvc] = useState<string>('842');
  const [isSubmittingRaundsBooking, setIsSubmittingRaundsBooking] = useState<boolean>(false);
  const [confirmedRaundsBookings, setConfirmedRaundsBookings] = useState<
    Array<{
      bookingRef: string;
      slotId: string;
      workoutTitle: string;
      dayName: string;
      dateIso: string;
      timeRangeLabel: string;
      spots: number;
      totalPaidPence: number;
      memberName: string;
      spotStartTime24?: string;
      freestyleNote?: string;
    }>
  >([]);
  const [latestRaundsReceiptRef, setLatestRaundsReceiptRef] = useState<string | null>(null);
  const [raundsCalendarSyncState, setRaundsCalendarSyncState] = useState<{
    status: 'idle' | 'syncing' | 'synced' | 'error';
    htmlLink?: string;
    errorMessage?: string;
  }>({ status: 'idle' });

  useEffect(() => {
    if (currentUserName && !raundsBookingMemberName) {
      setRaundsBookingMemberName(currentUserName);
    }
  }, [currentUserName, raundsBookingMemberName]);

  useEffect(() => {
    if (openRaundsScheduleTrigger > 0) {
      setIsRaundsAvailabilityOpen(true);
      window.setTimeout(() => {
        const el = document.getElementById('raunds-weekly-schedule');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 80);
    }
  }, [openRaundsScheduleTrigger]);

  const activeWeekMonday = useMemo(
    () => getUpcomingWeekMonday(raundsWeekOffset),
    [raundsWeekOffset]
  );

  const raundsWeekDays = useMemo(() => {
    const days: Array<{
      dayIndex: number;
      dayName: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
      shortDay: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
      dateIso: string;
      shortDate: string;
    }> = [];
    const dayNames: Array<
      'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday'
    > = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const shortDays: Array<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'> = [
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ];
    for (let i = 0; i < 7; i++) {
      const d = new Date(activeWeekMonday);
      d.setDate(activeWeekMonday.getDate() + i);
      const actualWeekdayIdx = (d.getDay() + 6) % 7; // 0 = Monday ... 6 = Sunday
      const dateIso = formatIsoDate(d);
      days.push({
        dayIndex: actualWeekdayIdx,
        dayName: dayNames[actualWeekdayIdx],
        shortDay: shortDays[actualWeekdayIdx],
        dateIso,
        shortDate: formatShortBritishDate(dateIso),
      });
    }
    return days;
  }, [activeWeekMonday]);

  const materializedRaundsWeekSessions = useMemo(() => {
    return RAUNDS_WEEKLY_SCHEDULE.map((tmpl) => {
      const dayMeta =
        raundsWeekDays.find((d) => d.dayIndex === tmpl.dayIndex) || raundsWeekDays[0];
      const dateIso = dayMeta.dateIso;
      const slotId = `slot_raunds_${dateIso.replace(/-/g, '')}_${tmpl.startTime24.replace(':', '')}`;
      const matchingOffer =
        offers.find((o) => o.category === tmpl.category) || offers[0];
      const extraSpotsBooked = confirmedRaundsBookings
        .filter((b) => b.slotId === slotId)
        .reduce((sum, b) => sum + b.spots, 0);
      const bookedCount = Math.min(tmpl.maxCapacity, tmpl.defaultBooked + extraSpotsBooked);

      const diarySlot: DiarySlot = {
        id: slotId,
        offerId: matchingOffer?.id || 'offer_strength_pod',
        offerTitle: `Raunds £6 Group: ${tmpl.workoutTitle}`,
        category: tmpl.category,
        dateIso,
        startTime: tmpl.startTime24,
        durationMinutes: 60,
        pricePence: RAUNDS_GROUP_PRICE_PENCE,
        maxCapacity: tmpl.maxCapacity,
        bookedCount,
        location: RAUNDS_STUDIO_LOCATION,
        status: bookedCount >= tmpl.maxCapacity ? 'full' : 'open',
        authorId: 'collett_coach_default',
      };

      return {
        ...tmpl,
        slotId,
        dateIso,
        shortDate: dayMeta.shortDate,
        bookedCount,
        remainingSpots: Math.max(0, tmpl.maxCapacity - bookedCount),
        isBookedByMe: confirmedRaundsBookings.some((b) => b.slotId === slotId),
        diarySlot,
      };
    }).sort((a, b) =>
      `${a.dateIso}_${a.startTime24}`.localeCompare(`${b.dateIso}_${b.startTime24}`)
    );
  }, [raundsWeekDays, offers, confirmedRaundsBookings]);

  // All materialized sessions across weeks 0, 1, 2 so multi-week selections stay resolved
  const allThreeWeeksRaundsSessions = useMemo(() => {
    const list: Array<
      WeeklyRaundsTemplate & {
        slotId: string;
        dateIso: string;
        shortDate: string;
        bookedCount: number;
        remainingSpots: number;
        isBookedByMe: boolean;
        diarySlot: DiarySlot;
      }
    > = [];
    for (const wk of [0, 1, 2]) {
      const startOfWeek = getUpcomingWeekMonday(wk);
      const startWeekdayIdx = (startOfWeek.getDay() + 6) % 7;
      RAUNDS_WEEKLY_SCHEDULE.forEach((tmpl) => {
        const daysAhead = (tmpl.dayIndex - startWeekdayIdx + 7) % 7;
        const d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + daysAhead);
        const dateIso = formatIsoDate(d);
        const slotId = `slot_raunds_${dateIso.replace(/-/g, '')}_${tmpl.startTime24.replace(':', '')}`;
        const matchingOffer =
          offers.find((o) => o.category === tmpl.category) || offers[0];
        const extraSpotsBooked = confirmedRaundsBookings
          .filter((b) => b.slotId === slotId)
          .reduce((sum, b) => sum + b.spots, 0);
        const bookedCount = Math.min(tmpl.maxCapacity, tmpl.defaultBooked + extraSpotsBooked);
        const diarySlot: DiarySlot = {
          id: slotId,
          offerId: matchingOffer?.id || 'offer_strength_pod',
          offerTitle: `Raunds £6 Group: ${tmpl.workoutTitle}`,
          category: tmpl.category,
          dateIso,
          startTime: tmpl.startTime24,
          durationMinutes: 60,
          pricePence: RAUNDS_GROUP_PRICE_PENCE,
          maxCapacity: tmpl.maxCapacity,
          bookedCount,
          location: RAUNDS_STUDIO_LOCATION,
          status: bookedCount >= tmpl.maxCapacity ? 'full' : 'open',
          authorId: 'collett_coach_default',
        };
        list.push({
          ...tmpl,
          slotId,
          dateIso,
          shortDate: formatShortBritishDate(dateIso),
          bookedCount,
          remainingSpots: Math.max(0, tmpl.maxCapacity - bookedCount),
          isBookedByMe: confirmedRaundsBookings.some((b) => b.slotId === slotId),
          diarySlot,
        });
      });
    }
    return list;
  }, [offers, confirmedRaundsBookings]);

  // Unified Bespoke Schedule sessions (combines any 1-to-1 slots in Bespoke Schedule + any Raunds £6/hr slots)
  const unifiedBespokeModalSessions = useMemo(() => {
    const bySlotId = new Map<
      string,
      {
        slotId: string;
        workoutTitle: string;
        dayName: string;
        shortDate: string;
        dateIso: string;
        timeLabel: string;
        timeRangeLabel: string;
        startTime24: string;
        isFreestyleCustom?: boolean;
        diarySlot: DiarySlot;
      }
    >();

    // 1. Add items from shared Bespoke Schedule store (1-to-1 or Raunds)
    bespokeScheduleItems.forEach((item) => {
      const s = item.slot;
      const [y, m, d] = s.dateIso.split('-').map(Number);
      const dObj = new Date(y || 2026, (m || 1) - 1, d || 1);
      const dayName = dObj.toLocaleDateString('en-GB', { weekday: 'long' });
      const shortDate = formatShortBritishDate(s.dateIso);
      bySlotId.set(s.id, {
        slotId: s.id,
        workoutTitle: s.offerTitle,
        dayName,
        shortDate,
        dateIso: s.dateIso,
        timeLabel: s.startTime,
        timeRangeLabel: `${s.startTime} (${s.durationMinutes || 60} mins)`,
        startTime24: s.startTime,
        isFreestyleCustom: s.offerTitle.toLowerCase().includes('freestyle'),
        diarySlot: s,
      });
    });

    // 2. Also include any Raunds slots selected via selectedRaundsSlotIds
    allThreeWeeksRaundsSessions
      .filter((s) => selectedRaundsSlotIds.includes(s.slotId))
      .forEach((s) => {
        if (!bySlotId.has(s.slotId)) {
          bySlotId.set(s.slotId, {
            slotId: s.slotId,
            workoutTitle: s.workoutTitle,
            dayName: s.dayName,
            shortDate: s.shortDate,
            dateIso: s.dateIso,
            timeLabel: s.timeLabel,
            timeRangeLabel: s.timeRangeLabel,
            startTime24: s.startTime24,
            isFreestyleCustom: s.isFreestyleCustom,
            diarySlot: s.diarySlot,
          });
        }
      });

    return Array.from(bySlotId.values()).sort((a, b) =>
      `${a.dateIso}_${a.startTime24}`.localeCompare(`${b.dateIso}_${b.startTime24}`)
    );
  }, [bespokeScheduleItems, allThreeWeeksRaundsSessions, selectedRaundsSlotIds]);

  const selectedModalSessions = unifiedBespokeModalSessions;

  const handleToggleSelectRaundsSlot = (slotId: string) => {
    setLatestRaundsReceiptRef(null);
    const matchingRaunds = allThreeWeeksRaundsSessions.find((s) => s.slotId === slotId);
    if (matchingRaunds) {
      const { added } = toggleSlotInBespokeSchedule(matchingRaunds.diarySlot, {
        stationId: 'raunds_group_floor',
        stationLabel: RAUNDS_STUDIO_LOCATION,
      });
      setSelectedRaundsSlotIds((prev) =>
        added ? (prev.includes(slotId) ? prev : [...prev, slotId]) : prev.filter((id) => id !== slotId)
      );
      return;
    }
    setSelectedRaundsSlotIds((prev) =>
      prev.includes(slotId) ? prev.filter((id) => id !== slotId) : [...prev, slotId]
    );
  };

  // When a user clicks "Book" on a slot, add it to their Bespoke Schedule for Multi-Booking rather than immediately requiring payment
  const handleAddRaundsSlotToBespokeSchedule = (slotId: string) => {
    handleToggleSelectRaundsSlot(slotId);
  };

  const handleRemoveFromUnifiedBespokeSchedule = (slotId: string) => {
    removeSlotFromBespokeSchedule(slotId);
    setSelectedRaundsSlotIds((prev) => prev.filter((id) => id !== slotId));
  };

  const handleClearUnifiedBespokeSchedule = () => {
    clearBespokeSchedule();
    setSelectedRaundsSlotIds([]);
  };

  const handleConfirmRaundsBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedModalSessions.length === 0) return;

    setIsSubmittingRaundsBooking(true);
    const cleanMemberName = (raundsBookingMemberName.trim() || currentUserName || 'Club Member').slice(
      0,
      60
    );
    const receiptRef = `BSCH-${Date.now().toString().slice(-6)}`;

    try {
      if (onBookRaundsSessions && isSignedIn) {
        const payloadItems: RaundsHomepageBookingItem[] = selectedModalSessions.map((s) => ({
          slot: s.diarySlot,
          dayName: s.dayName,
          timeDisplay: s.timeLabel,
          individualRequirementNote: s.isFreestyleCustom
            ? raundsFreestyleRequirement
            : raundsTrainerFeedbackNote,
        }));
        await onBookRaundsSessions(payloadItems, raundsSpotsPerSession, cleanMemberName);
      }

      const newlyConfirmed = selectedModalSessions.map((s) => ({
        bookingRef: receiptRef,
        slotId: s.slotId,
        workoutTitle: s.workoutTitle,
        dayName: s.dayName,
        dateIso: s.dateIso,
        timeRangeLabel: s.timeRangeLabel,
        spotStartTime24: s.startTime24,
        spots: raundsSpotsPerSession,
        totalPaidPence: s.diarySlot.pricePence * raundsSpotsPerSession,
        memberName: cleanMemberName,
        freestyleNote: s.isFreestyleCustom
          ? raundsFreestyleRequirement.trim()
          : raundsTrainerFeedbackNote.trim() || undefined,
      }));

      setConfirmedRaundsBookings((prev) => [...newlyConfirmed, ...prev]);
      onMarkPaidSessionBooked?.();
      setRaundsCalendarSyncState({ status: 'idle' });
      setLatestRaundsReceiptRef(receiptRef);
      setSelectedRaundsSlotIds([]);
      clearBespokeSchedule();
    } finally {
      setIsSubmittingRaundsBooking(false);
    }
  };

  const handleSyncConfirmedRaundsToGoogleCalendar = async () => {
    const receiptBookings = confirmedRaundsBookings.filter(
      (b) => b.bookingRef === latestRaundsReceiptRef
    );
    if (receiptBookings.length === 0) return;

    setRaundsCalendarSyncState({ status: 'syncing' });
    try {
      const result = await syncSessionsToGoogleCalendarOneClick(
        receiptBookings.map((b) => ({
          bookingId: `${b.bookingRef}_${b.slotId}`,
          slotId: b.slotId,
          title: `Collett PT: Raunds £6 Group — ${b.workoutTitle}`,
          dateIso: b.dateIso,
          startTime:
            b.spotStartTime24 ||
            (b.timeRangeLabel.toLowerCase().includes('6:30') ? '06:30' : '19:00'),
          durationMinutes: 60,
          location: RAUNDS_STUDIO_LOCATION,
          description: [
            `JSC PT & Performance — £6/Hour Group Session`,
            `Workout: ${b.workoutTitle}`,
            `Member: ${b.memberName} (${b.spots} spot${b.spots > 1 ? 's' : ''})`,
            `Booking Ref: ${b.bookingRef}`,
            b.freestyleNote ? `Notes: ${b.freestyleNote}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        }))
      );
      setRaundsCalendarSyncState({
        status: 'synced',
        htmlLink: result.htmlLink,
      });
    } catch (err) {
      setRaundsCalendarSyncState({
        status: 'error',
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Unable to sync session to Google Calendar.',
      });
    }
  };

  const handleCancelLocalRaundsBooking = (slotId: string) => {
    setConfirmedRaundsBookings((prev) => prev.filter((b) => b.slotId !== slotId));
  };

  // Trigger the initial Goals Popup automatically after 3 seconds (3,000ms) — ONLY ONCE PER VISIT
  useEffect(() => {
    if (hasTriggered15sPopup || hasGoalPopupOpenedThisVisit()) return;

    const countdownInterval = window.setInterval(() => {
      setSecondsRemaining((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const popupTimer = window.setTimeout(() => {
      markGoalPopupOpenedThisVisit();
      setShowGoalPopup(true);
      setHasTriggered15sPopup(true);
      setSecondsRemaining(0);
    }, 3000);

    return () => {
      window.clearInterval(countdownInterval);
      window.clearTimeout(popupTimer);
    };
  }, [hasTriggered15sPopup]);

  // Overlay the Call Me Now popup 2 seconds after the initial Goals popup appears — ONLY ONCE PER VISIT
  useEffect(() => {
    if (!showGoalPopup || hasTriggeredCallPopup || hasCallPopupOpenedThisVisit()) return;

    const callOverlayTimer = window.setTimeout(() => {
      markCallPopupOpenedThisVisit();
      setShowCallPopup(true);
      setHasTriggeredCallPopup(true);
    }, 2000);

    return () => {
      window.clearTimeout(callOverlayTimer);
    };
  }, [showGoalPopup, hasTriggeredCallPopup]);

  // Allow Escape key to close the active popup (closes Call overlay first, then Goals popup)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showCallPopup) {
          setShowCallPopup(false);
        } else if (showGoalPopup) {
          setShowGoalPopup(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGoalPopup, showCallPopup]);

  const toggleGoalSelection = (id: string) => {
    setGoalSelectionError(false);
    setSelectedGoalIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const primarySelectedGoalObj: PtGoalOption =
    PT_GOAL_OPTIONS.find((g) => g.id === selectedGoalIds[0]) || PT_GOAL_OPTIONS[0];

  const handleGoalFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedGoalIds.length === 0) {
      setGoalSelectionError(true);
      return;
    }

    const selectedTitles = PT_GOAL_OPTIONS.filter((g) => selectedGoalIds.includes(g.id)).map(
      (g) => g.title
    );

    onSaveClientGoalDiscovery({
      primaryGoals: selectedTitles,
      primaryGoalId: primarySelectedGoalObj.id,
      mappedMemberGoal: primarySelectedGoalObj.mappedGoal,
      mappedOfferCategory: primarySelectedGoalObj.mappedCategory,
      preferredFormat: preferredFormat || 'Flexible / To Be Advised',
      weeklySessions: weeklySessions || 'Flexible Schedule',
      customGoalNote: customGoalNote.trim(),
      clientName: clientNameInput.trim() || currentUserName || 'Prospective Client',
    });

    setGoalSubmitted(true);
  };

  const handleOpenGoalPopupManually = () => {
    markGoalPopupOpenedThisVisit();
    setHasTriggered15sPopup(true);
    setSecondsRemaining(0);
    setSelectedGoalIds([]);
    setPreferredFormat('');
    setWeeklySessions('');
    setGoalSelectionError(false);
    setGoalSubmitted(false);
    setShowGoalPopup(true);
  };

  return (
    <div className="bg-white text-slate-900">
      {/* SECTION 1: General Personal Trainer Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-2 sm:pt-3 pb-10 sm:pb-14 border-b border-slate-200">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Column: High-Impact General PT Proposition */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold uppercase tracking-wider text-rose-700">
              <span>1-on-1 Personal Training</span>
              <span aria-hidden="true">·</span>
              <span>Fat Loss &amp; Nutrition</span>
              <span aria-hidden="true">·</span>
              <span>Strength &amp; Conditioning</span>
              <span aria-hidden="true">·</span>
              <span>2-on-1 Partner PT</span>
            </div>

            <h1
              className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 uppercase leading-[1.05]"
              style={{ textWrap: 'balance' }}
            >
              Personal Training Tailored To Your Body, Your Schedule &amp; Your Goals.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Skip the crowded commercial gym floor and generic workout apps. At{' '}
              <strong className="font-semibold text-slate-900">JSC PT &amp; Performance</strong>,
              you get structured 1-on-1 or partner coaching in a dedicated private studio, realistic
              calorie and protein targets you can stick to, and measurable progression every single
              week.
            </p>

            {/* Primary CTAs */}
            <div className="pt-1 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              {!isRegisteredClient ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenGoalsQuestionnaire) {
                      onOpenGoalsQuestionnaire();
                    } else {
                      handleOpenGoalPopupManually();
                    }
                  }}
                  className="animate-discreet-pulse px-6 py-3.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Target className="w-4 h-4" />
                  <span>What are Your Goals</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowOriginalGoalsReview((prev) => !prev)}
                  className="px-5 py-3.5 text-sm font-semibold text-slate-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Target className="w-4 h-4 text-rose-600" />
                  <span>
                    {showOriginalGoalsReview
                      ? 'Hide Original "What Are Your Goals" Section'
                      : 'Open Original "What Are Your Goals" Section'}
                  </span>
                </button>
              )}

              {canBookTrainingSlot && (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenBookSlotChoiceModal) {
                      onOpenBookSlotChoiceModal();
                    } else {
                      onNavigateToTrainingOffers('#diary', 'all');
                    }
                  }}
                  className="px-6 py-3.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Calendar className="w-4 h-4 text-rose-400" />
                  <span>Book Training Slot</span>
                </button>
              )}

              {shouldShowHomepageFreeConsultationSection && (
                <a
                  href="#free-consultation"
                  className="px-5 py-3.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors text-center shadow-xs"
                >
                  Book a 30 Minute Free Consultation
                </a>
              )}

              {callHoursStatus.isOpen ? (
                <a
                  href={`tel:${callBusinessHours.phoneNumberDial}`}
                  className="px-5 py-3.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Call Me Now · {callBusinessHours.phoneNumberDisplay}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title={callHoursStatus.statusDetail}
                  className="px-5 py-3.5 text-sm font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center justify-center gap-2 cursor-not-allowed select-none"
                >
                  <PhoneOff className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Call Me Now Switched Off ({callHoursStatus.todayWindowLabel})</span>
                </button>
              )}
            </div>

            {/* Expandable Original "What Are Your Goals" Review Panel for Logged-In Clients ONLY */}
            {isRegisteredClient && showOriginalGoalsReview && (
              <div className="mt-4 rounded-xl border-2 border-slate-900 bg-white p-5 shadow-md space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-rose-700 font-bold">
                      Saved Client Goal Record · Review Mode
                    </span>
                    <h3 className="text-base font-bold text-slate-900">
                      Your Original &ldquo;What Are Your Goals&rdquo; Section
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenGoalsQuestionnaire) {
                        onOpenGoalsQuestionnaire();
                      } else {
                        handleOpenGoalPopupManually();
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Open Full Questionnaire Sheet
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Primary Fitness Goals</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {savedOriginalGoals.questionnaire?.selectedGoalTitles?.join(', ') ||
                        savedOriginalGoals.macroProfile?.specificGoalLabel ||
                        'Lose Body Fat, Build Lean Strength & Improve Nutrition'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Specific Target &amp; Timeframe</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {savedOriginalGoals.questionnaire?.specificMilestone ||
                        savedOriginalGoals.macroProfile?.specificGoalStatement ||
                        'Drop body fat steadily while building compound barbell strength (2-Week Variable Calorie Review Cycle)'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Core Motivation (&ldquo;Why Now&rdquo;)</div>
                    <div className="font-semibold text-slate-800 mt-0.5">
                      {savedOriginalGoals.questionnaire?.motivationDrivers?.join(', ') ||
                        'Build sustainable energy, confidence, and measurable weekly progression'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Daily Macro &amp; Calorie Baseline</div>
                    <div className="font-mono font-bold text-emerald-800 mt-0.5">
                      {savedOriginalGoals.macroProfile
                        ? `${savedOriginalGoals.macroProfile.targetCaloriesKcal} kcal · ${savedOriginalGoals.macroProfile.targetProteinGrams}g P · ${savedOriginalGoals.macroProfile.targetCarbsGrams}g C · ${savedOriginalGoals.macroProfile.targetFatGrams}g F`
                        : '2,150 kcal · 170g Protein · 200g Carbs · 68g Fat'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Studio Visual + Quick Goal Selector Preview */}
          <div className="lg:col-span-5 flex flex-col bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-900 shrink-0">
              <HeroStudioVisual />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono uppercase tracking-wider font-semibold text-slate-800">
                  Direct Coaching Pathways
                </span>
                <span>Click a goal to match your plan</span>
              </div>

              <div className="space-y-2">
                {PT_GOAL_OPTIONS.slice(0, 4).map((goal) => (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={() => {
                      if (onOpenGoalsQuestionnaire) {
                        onOpenGoalsQuestionnaire(goal.id);
                      } else {
                        setSelectedGoalIds([goal.id]);
                        setGoalSubmitted(false);
                        setShowGoalPopup(true);
                        setHasTriggered15sPopup(true);
                      }
                    }}
                    className="w-full text-left p-3 rounded-lg bg-white border border-slate-200 hover:border-slate-900 transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                  >
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-rose-700 transition-colors">
                        {goal.title}
                      </p>
                      <p className="text-[11px] text-slate-500 line-clamp-1">{goal.subtitle}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            {canBookTrainingSlot && (
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>Already a Collett PT client?</span>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenBookSlotChoiceModal) {
                      onOpenBookSlotChoiceModal();
                    } else {
                      onNavigateToTrainingOffers('#diary', 'all');
                    }
                  }}
                  className="font-semibold text-rose-700 hover:underline cursor-pointer"
                >
                  Open Live Booking Diary →
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* What Is Included With Every Personal Training Client (Full Width) — Above New Introductory Offer Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-b border-slate-200">
        <div className="w-full bg-slate-50 border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 uppercase">
            What Is Included With Every Personal Training Client
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                title: 'Interactive Booking Diary',
                desc: 'Book, reschedule, or manage your group sessions online across our studio schedule at 10 Park Road Raunds NN9 6JL.',
              },
              {
                title: 'Full Client Fitness, Calorie & Macro Hub',
                desc: 'Upload your daily meal schedules, calculate calories & protein automatically, and track weight/waist progress.',
              },
              {
                title: 'Exercise Logbook & Progress Tracking',
                desc: 'Log your sets, reps, and weights for every major barbell and kettlebell movement.',
              },
              {
                title: 'Free Group and Member Meet Ups',
                desc: 'Keep your training 100% private or opt in to share workouts, message fellow members, and join our free group and member meet ups.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="p-4 bg-white rounded-lg border border-slate-200 flex items-start gap-3"
              >
                <ShieldCheck className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigateToTrainingOffers('#offers', 'all')}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Open Training Offers &amp; Club Hub
            </button>
            {isSignedIn ? (
              onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Sign Out ({currentUserName || 'Member'})
                </button>
              )
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onSignInRequest}
                  className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                >
                  {isRecognisedRegisteredUser
                    ? `Welcome Back${
                        recognisedUserEmailOrName ? ` (${recognisedUserEmailOrName})` : ''
                      } · Sign In/Register →`
                    : 'Sign In/Register →'}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 1B: Complimentary Visitor Preview — Try AI Meal Scanner, AI Meal Planner & Fitness Tracker Free */}
      {!isRegisteredClient &&
        !isTrainerAdmin &&
        (onNavigateToMealPhotoAi || onNavigateToMealTrackerPro || onNavigateToFitnessTracker) && (
          <section
            aria-label="Try AI Meal Scanner, AI Meal Planner and Fitness Tracker free"
            className="border-b border-slate-200 bg-slate-50/70"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6">
              <div className="w-full space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono uppercase tracking-wider font-semibold text-rose-700">
                    <span>Complimentary Visitor Preview</span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-slate-600">No Account Required</span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-slate-600">Try Before You Join</span>
                  </div>
                  <button
                    type="button"
                    onClick={onSignInRequest}
                    className="text-xs font-semibold text-slate-700 hover:text-rose-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Already ready? Sign in or join as a member</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
                <h2 className="w-full font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
                  Try the AI Meal Scanner, AI Meal Planner &amp; Fitness Tracker Free
                </h2>
                <p className="w-full text-sm text-slate-600 leading-relaxed">
                  New visitors can try both AI nutrition tools{' '}
                  <strong className="text-slate-900">up to 3 times each completely free</strong>{' '}
                  and explore the interactive{' '}
                  <strong className="text-slate-900">Fitness Tracker</strong> preview. When
                  you&apos;re ready for more, request a minimum of{' '}
                  <strong className="text-slate-900">7-Day Free Access</strong> or{' '}
                  <strong className="text-slate-900">join as a member</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {onNavigateToMealPhotoAi && (
                  <div className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                            <Camera className="w-4.5 h-4.5 text-rose-600" />
                          </div>
                          <div>
                            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                              Instant Plate &amp; Barcode Analysis
                            </div>
                            <h3 className="font-display text-lg font-bold text-slate-900 uppercase tracking-tight">
                              AI Meal Scanner
                            </h3>
                          </div>
                        </div>
                        <span className="text-xs font-mono font-semibold tabular-nums text-emerald-700 whitespace-nowrap shrink-0">
                          {visitorScannerTriesRemaining} of 3 free left
                        </span>
                      </div>

                      <p className="text-sm text-slate-600 leading-relaxed">
                        Photograph any meal or scan a UK food barcode to get instant calorie,
                        protein, carb, fat, sugar, and salt assumptions with UK traffic-light
                        ratings and editable portion weights.
                      </p>

                      {/* 3-segment allowance meter */}
                      <div className="grid grid-cols-3 gap-1.5 pt-1" aria-hidden="true">
                        {[0, 1, 2].map((idx) => (
                          <div
                            key={idx}
                            className={`h-1.5 rounded-full ${
                              idx < visitorScannerTriesUsed
                                ? 'bg-slate-900'
                                : 'bg-emerald-500/25 border border-emerald-500/40'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-500">
                        {visitorScannerTriesRemaining > 0
                          ? 'Start scanning straight away'
                          : '3 complimentary tries completed'}
                      </span>
                      <button
                        type="button"
                        onClick={onNavigateToMealPhotoAi}
                        className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>
                          {visitorScannerTriesRemaining > 0
                            ? 'Try AI Meal Scanner Free'
                            : 'Open AI Meal Scanner'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </div>
                )}

                {onNavigateToMealTrackerPro && (
                  <div className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                            <ChefHat className="w-4.5 h-4.5 text-amber-700" />
                          </div>
                          <div>
                            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                              14-Day Bespoke Plans &amp; UK Store Prices
                            </div>
                            <h3 className="font-display text-lg font-bold text-slate-900 uppercase tracking-tight">
                              AI Meal Planner
                            </h3>
                          </div>
                        </div>
                        <span className="text-xs font-mono font-semibold tabular-nums text-emerald-700 whitespace-nowrap shrink-0">
                          {visitorPlannerTriesRemaining} of {FREE_MEAL_PLANNER_MAX_TESTS} free left
                        </span>
                      </div>

                      <p className="text-sm text-slate-600 leading-relaxed">
                        Generate tailored 14-day meal plans matched to your goals, dietary
                        preferences, and weekly budget — complete with full recipes, shopping lists,
                        and local UK supermarket price comparisons.
                      </p>

                      {/* 3-segment allowance meter */}
                      <div className="grid grid-cols-3 gap-1.5 pt-1" aria-hidden="true">
                        {[0, 1, 2].map((idx) => (
                          <div
                            key={idx}
                            className={`h-1.5 rounded-full ${
                              idx < visitorPlannerTriesUsed
                                ? 'bg-slate-900'
                                : 'bg-emerald-500/25 border border-emerald-500/40'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-500">
                        {visitorPlannerTriesRemaining > 0
                          ? 'Build your first plan in seconds'
                          : '3 complimentary tries completed'}
                      </span>
                      <button
                        type="button"
                        onClick={onNavigateToMealTrackerPro}
                        className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>
                          {visitorPlannerTriesRemaining > 0
                            ? 'Try AI Meal Planner Free'
                            : 'Open AI Meal Planner'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </div>
                )}

                {onNavigateToFitnessTracker && (
                  <div className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                            <Dumbbell className="w-4.5 h-4.5 text-emerald-700" />
                          </div>
                          <div>
                            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                              7-Day Diary, Workouts &amp; Progress
                            </div>
                            <h3 className="font-display text-lg font-bold text-slate-900 uppercase tracking-tight">
                              Fitness Tracker
                            </h3>
                          </div>
                        </div>
                        <span className="text-xs font-mono font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                          Interactive Preview
                        </span>
                      </div>

                      <p className="text-sm text-slate-600 leading-relaxed">
                        Explore the 7-day training diary, workout templates, strength progression
                        heatmap, and run &amp; cycle hubs loaded with sample test data so you can
                        see how everything works before signing up.
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-500">
                        Live sample data preview
                      </span>
                      <button
                        type="button"
                        onClick={onNavigateToFitnessTracker}
                        className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Open Fitness Tracker</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

      {/* SECTION 2: Core 1-to-1 Personal Training Offers (4 Main Pillars + Live Diary Block Availability) */}
      <section
        id="pt-services"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-b border-slate-200"
      >
        {isTrainerAdmin && (
          <div className="flex justify-end mb-4">
            <button
              type="button"
              onClick={() => setShowOneToOneAdminPanel((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                showOneToOneAdminPanel
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
              }`}
            >
              <span>
                {showOneToOneAdminPanel
                  ? 'Hide Admin Availability & Cost Controls'
                  : 'Admin: Set Block Availability & Adjust Costs'}
              </span>
            </button>
          </div>
        )}

        {isTrainerAdmin && showOneToOneAdminPanel && (
          <div className="mb-8">
            <OneToOneAdminAvailabilityManager
              isTrainerAdmin={Boolean(isTrainerAdmin)}
              onSignInRequest={onSignInRequest}
            />
          </div>
        )}

        {/* Full-Width Free 30 Minute Personal Training Consultation — Shown until this user completes Book a Free 30 Minute Consultation */}
        {shouldShowHomepageFreeConsultationSection &&
          (() => {
            const consultMonday = getUpcomingWeekMonday(consultWeekOffset);
            const dayNamesFull: Array<
              'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday'
            > = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
            const shortDayLabels: Array<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'> = [
              'Mon',
              'Tue',
              'Wed',
              'Thu',
              'Fri',
              'Sat',
              'Sun',
            ];
            const dayKeys: DayOfWeekKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

            const evaluateConsultHalfHourSpot = (
              dayIdx: number,
              dateIso: string,
              slotDef: (typeof CONSULT_HALF_HOUR_SLOTS)[number]
            ): {
              spotKey: string;
              status: 'open' | 'booked' | 'prescheduled';
              conflictLabel?: string;
            } => {
              const spotKey = `${dateIso}_${slotDef.startTime24}`;
              const startMin = parseTimeToMinutes(slotDef.startTime24);
              const endMin = parseTimeToMinutes(slotDef.endTime24);
              const dayKey = dayKeys[dayIdx] || 'mon';
              const hourPrefix = `${slotDef.startTime24.slice(0, 2)}:00`;

              // 1. Check previously booked Free Consultation slots
              const existingConsult = bookedConsultations.find(
                (c) => c.dateIso === dateIso && c.startTime24 === slotDef.startTime24
              );
              if (existingConsult) {
                return {
                  spotKey,
                  status: 'booked',
                  conflictLabel: 'Previously Booked Consultation',
                };
              }

              // 2. Check prescheduled Raunds weekly group training sessions (60 mins)
              const raundsConflict = RAUNDS_WEEKLY_SCHEDULE.find((tmpl) => {
                if (tmpl.dayIndex !== dayIdx) return false;
                const rStart = parseTimeToMinutes(tmpl.startTime24);
                const rEnd = rStart + 60;
                return startMin < rEnd && endMin > rStart;
              });
              if (raundsConflict) {
                return {
                  spotKey,
                  status: 'prescheduled',
                  conflictLabel: `Prescheduled: ${raundsConflict.workoutTitle} (${raundsConflict.timeLabel})`,
                };
              }

              // 3. Check prescheduled Introduction to... classes (Tue-Fri 11:00am - 12:00pm)
              const introClassConflict = DEFAULT_FOUR_ONE_TO_ONE_OFFERS.find(
                (offer) =>
                  offer.signatureDayKey === dayKey && startMin < 12 * 60 && endMin > 11 * 60
              );
              if (introClassConflict) {
                return {
                  spotKey,
                  status: 'prescheduled',
                  conflictLabel: `Prescheduled: ${introClassConflict.title} (11:00am)`,
                };
              }

              // 4. Check live bookings from bookings prop
              const liveBookingConflict = bookings.find((b) => {
                if (b.status === 'cancelled' || b.dateIso !== dateIso) return false;
                const bStart = parseTimeToMinutes(b.startTime);
                const bEnd = bStart + 60;
                return startMin < bEnd && endMin > bStart;
              });
              if (liveBookingConflict) {
                return {
                  spotKey,
                  status: 'booked',
                  conflictLabel: `Booked: ${liveBookingConflict.offerTitle || 'PT Session'}`,
                };
              }

              // 5. Check bespokeScheduleItems & confirmedRaundsBookings
              const bespokeConflict = bespokeScheduleItems.find((item) => {
                if (item.slot.dateIso !== dateIso) return false;
                const sStart = parseTimeToMinutes(item.slot.startTime);
                const sEnd = sStart + (item.slot.durationMinutes || 60);
                return startMin < sEnd && endMin > sStart;
              });
              if (bespokeConflict) {
                return {
                  spotKey,
                  status: 'booked',
                  conflictLabel: `Booked in Diary: ${bespokeConflict.slot.offerTitle}`,
                };
              }

              const confirmedRaundsConflict = confirmedRaundsBookings.find((b) => {
                if (b.dateIso !== dateIso) return false;
                const bStart = parseTimeToMinutes(b.spotStartTime24 || '06:30');
                const bEnd = bStart + 60;
                return startMin < bEnd && endMin > bStart;
              });
              if (confirmedRaundsConflict) {
                return {
                  spotKey,
                  status: 'booked',
                  conflictLabel: `Booked: ${confirmedRaundsConflict.workoutTitle}`,
                };
              }

              // 6. Check Admin 1-to-1 Hourly Schedule for previously booked or closed hours
              const mainOfferDaySched =
                oneToOneHourlySchedule.scheduleByOfferId[MAIN_ONE_TO_ONE_OFFER_ID]?.[dayKey];
              if (mainOfferDaySched) {
                if (!mainOfferDaySched.enabled) {
                  return {
                    spotKey,
                    status: 'prescheduled',
                    conflictLabel: 'Studio Closed / Unavailable',
                  };
                }
                const hourStatus = mainOfferDaySched.slotsByHour?.[hourPrefix];
                if (hourStatus === 'booked') {
                  return {
                    spotKey,
                    status: 'booked',
                    conflictLabel: 'Previously Booked 1-to-1 PT Slot',
                  };
                }
                if (hourStatus === 'closed') {
                  return {
                    spotKey,
                    status: 'prescheduled',
                    conflictLabel: 'Prescheduled Studio Block',
                  };
                }
              }

              return {
                spotKey,
                status: 'open',
              };
            };

            const consultDays = Array.from({ length: 7 }, (_, i) => {
              const d = new Date(consultMonday);
              d.setDate(consultMonday.getDate() + i);
              const actualWeekdayIdx = (d.getDay() + 6) % 7; // 0 = Monday ... 6 = Sunday
              const dateIso = formatIsoDate(d);
              const shortDate = formatShortBritishDate(dateIso);
              const evaluatedSlots = CONSULT_HALF_HOUR_SLOTS.map((slotDef) => ({
                ...slotDef,
                ...evaluateConsultHalfHourSpot(actualWeekdayIdx, dateIso, slotDef),
              }));
              const openCount = evaluatedSlots.filter((s) => s.status === 'open').length;
              return {
                dayIndex: i,
                weekdayIndex: actualWeekdayIdx,
                dayName: dayNamesFull[actualWeekdayIdx],
                shortDay: shortDayLabels[actualWeekdayIdx],
                dateIso,
                shortDate,
                evaluatedSlots,
                openCount,
              };
            });

            const activeDayObj = consultDays[consultDayIndex] || consultDays[0];

            const matchesPreferredWindow = (
              slotDef: (typeof CONSULT_HALF_HOUR_SLOTS)[number]
            ): boolean => {
              if (!consultFilterByWindow) return true;
              if (consultPreferredTime.startsWith('Early Mornings')) {
                return slotDef.windowCategory === 'early_morning';
              }
              if (consultPreferredTime.startsWith('Daytime')) {
                return slotDef.windowCategory === 'daytime';
              }
              if (consultPreferredTime.startsWith('Evenings')) {
                return slotDef.windowCategory === 'evening';
              }
              return true;
            };

            const visibleDaySlots = activeDayObj.evaluatedSlots.filter(matchesPreferredWindow);

            // Build all open spots across weeks 0, 1, 2 so a user's selected spot stays resolved even if they browse other weeks
            const allThreeWeeksOpenSpots = [0, 1, 2].flatMap((wk) => {
              const wkStart = getUpcomingWeekMonday(wk);
              return Array.from({ length: 7 }, (_, i) => {
                const d = new Date(wkStart);
                d.setDate(wkStart.getDate() + i);
                const actualWeekdayIdx = (d.getDay() + 6) % 7;
                const dateIso = formatIsoDate(d);
                const shortDate = formatShortBritishDate(dateIso);
                return CONSULT_HALF_HOUR_SLOTS.map((slotDef) => ({
                  ...slotDef,
                  ...evaluateConsultHalfHourSpot(actualWeekdayIdx, dateIso, slotDef),
                  dayIndex: i,
                  weekdayIndex: actualWeekdayIdx,
                  dayName: dayNamesFull[actualWeekdayIdx],
                  shortDay: shortDayLabels[actualWeekdayIdx],
                  dateIso,
                  shortDate,
                })).filter((s) => s.status === 'open');
              }).flat();
            });

            // Do NOT pre-select a booking slot — wait until the user explicitly selects a slot
            const activeSelectedSpot = selectedConsultSpotKey
              ? allThreeWeeksOpenSpots.find((s) => s.spotKey === selectedConsultSpotKey) || null
              : null;

            return (
              <div id="free-consultation" className="mb-6 sm:mb-8">
                {/* Full-Width Free 30 Minute Consultation & Goal Assessment Card */}
                <div className="w-full border-2 border-slate-900 rounded-xl p-6 sm:p-8 bg-white space-y-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
                        Complimentary Studio Taster &amp; Audit · Live Booking Diary Integrated
                      </p>
                      <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase">
                        Book Your Free 30 Minute Personal Training Consultation
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600">
                        Meet Jake Collett at the studio, discuss your goals, review your nutrition,
                        and select an open 30 minute consultation spot from the live booking diary
                        with zero obligation.
                      </p>
                    </div>

                    {!consultSubmitted &&
                      (activeSelectedSpot ? (
                        <div className="shrink-0 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center gap-2.5">
                          <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
                          <div className="text-xs">
                            <span className="block font-mono uppercase tracking-wider text-[10px] text-emerald-800 font-bold">
                              Selected Diary Consultation Spot
                            </span>
                            <span className="font-bold text-slate-900">
                              {activeSelectedSpot.dayName} {activeSelectedSpot.shortDate} ·{' '}
                              {activeSelectedSpot.labelAmPm}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="shrink-0 px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-300 flex items-center gap-2.5">
                          <Calendar className="w-4 h-4 text-slate-600 shrink-0" />
                          <div className="text-xs">
                            <span className="block font-mono uppercase tracking-wider text-[10px] text-slate-500 font-bold">
                              Diary Consultation Spot
                            </span>
                            <span className="font-semibold text-slate-700">
                              No slot selected yet — choose an open spot below
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>

                  {consultSubmitted ? (
                    <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-4">
                      <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                        <Check className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span>
                          Free 30 Minute Consultation Confirmed for {consultName || 'You'}!
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                        We have reserved your 30 minute studio consultation on{' '}
                        <strong className="font-semibold">
                          {latestBookedConsultRecord
                            ? `${latestBookedConsultRecord.dayName} ${latestBookedConsultRecord.shortDate} (${latestBookedConsultRecord.labelAmPm})`
                            : activeSelectedSpot
                              ? `${activeSelectedSpot.dayName} ${activeSelectedSpot.shortDate} (${activeSelectedSpot.labelAmPm})`
                              : consultPreferredTime}
                        </strong>{' '}
                        and logged your primary goal (
                        <strong className="font-semibold">{consultGoal}</strong>) and preferred
                        training window (
                        <strong className="font-semibold">{consultPreferredTime}</strong>). This
                        slot is now marked as booked in the studio diary.
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {canBookTrainingSlot && (
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenBookSlotChoiceModal) {
                                onOpenBookSlotChoiceModal();
                              } else {
                                onNavigateToTrainingOffers('#diary', 'all');
                              }
                            }}
                            className="px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                          >
                            Open Live Booking Diary →
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedConsultSpotKey('');
                            setConsultSlotError(false);
                            setConsultSubmitted(false);
                          }}
                          className="text-xs font-semibold text-emerald-800 underline cursor-pointer"
                        >
                          Book Another Spot / Edit Enquiry
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!activeSelectedSpot) {
                          setIsConsultDiaryOpen(true);
                          setConsultSlotError(true);
                          return;
                        }
                        setConsultSlotError(false);
                        const newRecord: BookedConsultationSlotRecord = {
                          id: `consult_${Date.now()}`,
                          dateIso: activeSelectedSpot.dateIso,
                          startTime24: activeSelectedSpot.startTime24,
                          endTime24: activeSelectedSpot.endTime24,
                          labelAmPm: activeSelectedSpot.labelAmPm,
                          dayName: activeSelectedSpot.dayName,
                          shortDate: activeSelectedSpot.shortDate,
                          clientName: consultName.trim() || 'Guest Visitor',
                          goal: consultGoal,
                          preferredWindow: consultPreferredTime,
                          notes: consultMessage.trim() || undefined,
                          bookedAtIso: new Date().toISOString(),
                          bookedByRegisteredUser: Boolean(isRegisteredClient),
                          bookedByEmail: currentUserEmail || undefined,
                        };
                        const nextRecords = [newRecord, ...bookedConsultations];
                        setBookedConsultations(nextRecords);
                        saveBookedConsultations(nextRecords, Boolean(isRegisteredClient));
                        if (consultName.trim()) {
                          saveSharedClientContactInfo({
                            fullName: consultName.trim(),
                            email: currentUserEmail || undefined,
                            source: 'consultation',
                          });
                        }
                        onFreeConsultationBooked?.({
                          email: currentUserEmail || undefined,
                          confirmationMessage: `Your 30 Minute Free Consultation request for ${newRecord.clientName} (${newRecord.dayName} ${newRecord.shortDate} · ${newRecord.labelAmPm}) has been received! The actual day and time will be confirmed in the next 24 hours once Admin books your session in the calendar.`,
                        });
                        setLatestBookedConsultRecord(newRecord);

                        appendAdminPotentialUserAlert({
                          id: newRecord.id,
                          submittedAtIso: newRecord.bookedAtIso,
                          alertType: 'free_consultation',
                          clientName: newRecord.clientName,
                          clientEmail: currentUserEmail || 'Booked via Homepage Consultation Diary',
                          clientPhone: 'Not provided',
                          localTown: RAUNDS_STUDIO_LOCATION,
                          ageBracket: 'Homepage 30-Min Consultation',
                          physiologyContext: `${newRecord.dayName} ${newRecord.shortDate} @ ${newRecord.labelAmPm}`,
                          primaryGoals: [consultGoal],
                          specificMilestone: `Diary Spot: ${newRecord.dayName} ${newRecord.shortDate} (${newRecord.labelAmPm})`,
                          timeframeCommitment: 'Free 30 Minute Consultation',
                          preferredFormat: 'In-Person Studio Consultation (30 Mins)',
                          weeklySessions: `${newRecord.dayName} (${newRecord.shortDate})`,
                          preferredTimeWindows: [consultPreferredTime, newRecord.labelAmPm],
                          startReadiness: `Confirmed Diary Spot: ${formatShortBritishDate(newRecord.dateIso)} ${newRecord.startTime24}`,
                          customGoalNote:
                            consultMessage.trim() ||
                            `Booked 30-Min Consultation Spot on ${newRecord.dayName} ${newRecord.shortDate} (${newRecord.labelAmPm})`,
                          suggestedDailyCalories: 2000,
                          suggestedDailyProteinGrams: 150,
                          status: 'unread',
                        });
                        setConsultSubmitted(true);
                      }}
                      className="space-y-5"
                    >
                      {/* ROW 1: Your Name, Primary Personal Training Goal, and Preferred Training Window on 1 line */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Your Name
                          </label>
                          <input
                            type="text"
                            required
                            value={consultName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setConsultName(val);
                              if (val.length > 0) {
                                setIsConsultDiaryOpen(true);
                              }
                            }}
                            placeholder="e.g. Alex Taylor"
                            className="w-full h-11 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Primary Personal Training Goal
                          </label>
                          <select
                            value={consultGoal}
                            onMouseDown={() => setIsConsultDiaryOpen(true)}
                            onClick={() => setIsConsultDiaryOpen(true)}
                            onFocus={() => setIsConsultDiaryOpen(true)}
                            onChange={(e) => {
                              setConsultGoal(e.target.value);
                              setIsConsultDiaryOpen(true);
                            }}
                            className="w-full h-11 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                          >
                            <option value="Lose Weight & Improve Nutrition">
                              Lose Weight &amp; Improve Nutrition
                            </option>
                            <option value="Build Strength & Muscle Tone">
                              Build Strength &amp; Muscle Tone
                            </option>
                            <option value="2-on-1 Partner / Duo Personal Training">
                              2-on-1 Partner / Duo Personal Training
                            </option>
                            <option value="Improve 5K / 10K Running & Stamina">
                              Improve 5K / 10K Running &amp; Stamina
                            </option>
                            <option value="Build Gym Confidence & Mobility">
                              Build Gym Confidence &amp; Mobility
                            </option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Preferred Training Window
                          </label>
                          <select
                            value={consultPreferredTime}
                            onMouseDown={() => setIsConsultDiaryOpen(true)}
                            onClick={() => setIsConsultDiaryOpen(true)}
                            onFocus={() => setIsConsultDiaryOpen(true)}
                            onChange={(e) => {
                              const nextWindow = e.target.value;
                              setConsultPreferredTime(nextWindow);
                              setIsConsultDiaryOpen(true);
                              if (nextWindow === 'Weekends') {
                                const firstWeekendTab = consultDays.find(
                                  (cd) => cd.weekdayIndex === 5 || cd.weekdayIndex === 6
                                );
                                if (firstWeekendTab) {
                                  setConsultDayIndex(firstWeekendTab.dayIndex);
                                }
                              }
                            }}
                            className="w-full h-11 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
                          >
                            <option value="Early Mornings (5am–9am)">
                              Early Mornings (5am–9am)
                            </option>
                            <option value="Daytime (9am–4pm)">Daytime (9am–4pm)</option>
                            <option value="Evenings (5pm–8pm)">Evenings (5pm–8pm)</option>
                            <option value="Weekends">Weekends</option>
                          </select>
                        </div>
                      </div>

                      {/* COLLAPSIBLE DROPDOWN: LIVE BOOKING DIARY SPOT SELECTOR FOR 30-MIN CONSULTATION */}
                      <div
                        className={`rounded-xl bg-slate-50 border overflow-hidden ${
                          consultSlotError && !activeSelectedSpot
                            ? 'border-rose-500 ring-2 ring-rose-500/20'
                            : 'border-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setIsConsultDiaryOpen((prev) => !prev)}
                          aria-expanded={isConsultDiaryOpen}
                          className="w-full px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
                        >
                          <div>
                            <span className="text-[11px] font-mono uppercase tracking-wider text-rose-700 font-bold block">
                              Live Studio Diary · Conflict-Checked Against Booked Slots &amp;
                              Prescheduled Sessions
                            </span>
                            <h4 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase">
                              Select Your 30 Minute Consultation Spot From the Booking Diary
                            </h4>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            {activeSelectedSpot ? (
                              <span className="px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-semibold">
                                {activeSelectedSpot.shortDay} {activeSelectedSpot.shortDate} ·{' '}
                                {activeSelectedSpot.labelAmPm}
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-900 border border-amber-300 text-xs font-semibold">
                                No Spot Selected Yet
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold">
                              <span>{isConsultDiaryOpen ? 'Hide Diary' : 'Select Spot'}</span>
                              {isConsultDiaryOpen ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </span>
                          </div>
                        </button>

                        {isConsultDiaryOpen && (
                          <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-3 border-t border-slate-200 space-y-3.5">
                            {consultSlotError && !activeSelectedSpot && (
                              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                                Please select an available 30 minute consultation spot below before
                                confirming your booking.
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs text-slate-600">
                                Pick any open 30 minute consultation spot below. Booked PT slots and
                                prescheduled classes are automatically locked.
                              </p>

                              <div className="flex flex-wrap items-center gap-2">
                                <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
                                  {[
                                    { offset: 0, label: 'Next 7 Days' },
                                    { offset: 1, label: 'Next Week' },
                                    { offset: 2, label: 'In 2 Weeks' },
                                  ].map((wk) => (
                                    <button
                                      key={wk.offset}
                                      type="button"
                                      onClick={() => setConsultWeekOffset(wk.offset)}
                                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                                        consultWeekOffset === wk.offset
                                          ? 'bg-slate-900 text-white'
                                          : 'text-slate-600 hover:text-slate-900'
                                      }`}
                                    >
                                      {wk.label}
                                    </button>
                                  ))}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setConsultFilterByWindow((prev) => !prev)}
                                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                                    consultFilterByWindow
                                      ? 'bg-rose-600 text-white border-rose-600'
                                      : 'bg-white text-slate-700 border-slate-300 hover:border-slate-900'
                                  }`}
                                >
                                  {consultFilterByWindow
                                    ? `Filtering: ${consultPreferredTime} (Show All)`
                                    : 'Filter by Preferred Window'}
                                </button>
                              </div>
                            </div>

                            {/* 7-Day Selector Tabs */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                              {consultDays.map((d) => {
                                const isSelectedDay = d.dayIndex === activeDayObj.dayIndex;
                                return (
                                  <button
                                    key={d.dateIso}
                                    type="button"
                                    onClick={() => setConsultDayIndex(d.dayIndex)}
                                    className={`px-3 py-2 rounded-lg border text-left transition-all cursor-pointer ${
                                      isSelectedDay
                                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                        : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-xs font-bold uppercase">
                                        {d.shortDay}
                                      </span>
                                      <span
                                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                                          isSelectedDay
                                            ? 'bg-emerald-500/20 text-emerald-300'
                                            : 'bg-emerald-50 text-emerald-700'
                                        }`}
                                      >
                                        {d.openCount} open
                                      </span>
                                    </div>
                                    <span
                                      className={`block text-[11px] mt-0.5 ${
                                        isSelectedDay ? 'text-slate-300' : 'text-slate-500'
                                      }`}
                                    >
                                      {d.shortDate}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            {/* Legend */}
                            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pt-0.5">
                              <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                                <strong className="text-slate-800">Selected Spot</strong>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-400 inline-block" />
                                <span>Available 30-Min Spot</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                                <span>Prescheduled Training Session (Unavailable)</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
                                <span>Previously Booked Slot (Unavailable)</span>
                              </span>
                            </div>

                            {/* 30 Minute Slots Grid for Selected Day */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2 max-h-64 overflow-y-auto pr-1">
                              {visibleDaySlots.map((slot) => {
                                const isSelected = activeSelectedSpot?.spotKey === slot.spotKey;
                                if (slot.status === 'open') {
                                  return (
                                    <button
                                      key={slot.spotKey}
                                      type="button"
                                      onClick={() => {
                                        setSelectedConsultSpotKey(slot.spotKey);
                                        setConsultSlotError(false);
                                      }}
                                      className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-600/30 shadow-xs'
                                          : 'bg-white text-slate-900 border-slate-200 hover:border-slate-900'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-mono text-xs font-bold">
                                          {slot.startTime24}
                                        </span>
                                        <span
                                          className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded font-semibold ${
                                            isSelected
                                              ? 'bg-white/20 text-white'
                                              : 'bg-emerald-50 text-emerald-700'
                                          }`}
                                        >
                                          {isSelected ? 'Selected ✓' : 'Open'}
                                        </span>
                                      </div>
                                      <p
                                        className={`text-[11px] mt-1 truncate ${
                                          isSelected
                                            ? 'text-emerald-50 font-medium'
                                            : 'text-slate-500'
                                        }`}
                                      >
                                        {slot.labelAmPm}
                                      </p>
                                    </button>
                                  );
                                }

                                const isPrescheduled = slot.status === 'prescheduled';
                                return (
                                  <div
                                    key={slot.spotKey}
                                    title={slot.conflictLabel}
                                    className={`p-2.5 rounded-lg border text-left opacity-75 cursor-not-allowed ${
                                      isPrescheduled
                                        ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                                        : 'bg-rose-50/70 border-rose-200 text-rose-950'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-mono text-xs font-bold line-through">
                                        {slot.startTime24}
                                      </span>
                                      <span
                                        className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded font-bold ${
                                          isPrescheduled
                                            ? 'bg-amber-200/80 text-amber-900'
                                            : 'bg-rose-200/80 text-rose-900'
                                        }`}
                                      >
                                        {isPrescheduled ? 'Session' : 'Booked'}
                                      </span>
                                    </div>
                                    <p className="text-[10px] mt-1 font-medium leading-tight line-clamp-2">
                                      {slot.conflictLabel || slot.labelAmPm}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* ROW 3: Optional Trainer Note Box + Book Free Consultation + Skip to Training Offers on the SAME line */}
                      <div className="pt-1 flex flex-col lg:flex-row lg:items-end gap-3">
                        <div className="flex-1 min-w-0">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Anything specific you want your Personal Trainer to know? (Optional)
                          </label>
                          <input
                            type="text"
                            value={consultMessage}
                            onChange={(e) => setConsultMessage(e.target.value)}
                            placeholder="e.g. Looking to drop 8kg before summer, or returning after lower-back stiffness..."
                            className="w-full h-11 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                          />
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                          <button
                            type="submit"
                            className="h-11 px-6 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Book Free Consultation
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigateToTrainingOffers('#offers', 'all')}
                            className="h-11 px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Skip to Training Offers ({offers.length})
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            );
          })()}

        {/* New Introductory Offer Banner — Shown ONLY to new visitors and clients who haven't claimed the £100 offer or booked paid training sessions */}
        {!isTrainerAdmin &&
          !hasBookedIntroOffer &&
          !hasBookedPaidSession &&
          confirmedRaundsBookings.length === 0 && (
            <div className="mb-6 sm:mb-8 bg-slate-950 text-white rounded-2xl p-4 sm:p-6 border-2 border-amber-400/90 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                    New Introductory Offer · £100
                  </span>
                  <span className="text-xs font-mono text-amber-300 font-semibold">
                    Free 30 Min Consultation + 4 Hours 1-1 Personal Training (£100 Total)
                  </span>
                </div>
                <h3 className="font-display text-lg sm:text-2xl font-extrabold uppercase tracking-tight text-white">
                  Free 30 Min Consultation and 4 hours 1-1 Personal Training for £100
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 max-w-3xl">
                  Available exclusively for new visitors and clients who haven&apos;t booked any paid
                  training sessions to date. Schedule your Free 30 Minute Consultation and four
                  1-Hour 1-1 Personal Training slots into the diary and pay in full (£100) or with a
                  deposit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (onOpenIntroOfferModal) {
                    onOpenIntroOfferModal();
                  } else {
                    onNavigateToTrainingOffers('#diary', 'all');
                  }
                }}
                className="px-5 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm shrink-0 cursor-pointer transition-colors shadow-sm"
              >
                Book Free 30 Min Consultation + 4 Hours 1-1 PT (£100) →
              </button>
            </div>
          )}

        {/* Heading before the Barbell Introduction to... section */}
        <div className="mb-6 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
                Small-Group Studio Coaching · Maximum of 5 People Per Session
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight mt-1">
                Fitness Classes
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-mono font-semibold self-start sm:self-auto">
              <Users className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span>Maximum of 5 people per class · Marks as Booked at 5/5</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 sm:gap-x-8 gap-y-6 sm:gap-y-8 items-start">
          {PT_SERVICES.map((service) => {
            const adminOfferCfg =
              oneToOneAdminConfig.offersById[service.offerId] ||
              DEFAULT_FOUR_ONE_TO_ONE_OFFERS.find((o) => o.offerId === service.offerId);
            const livePricePence = adminOfferCfg ? adminOfferCfg.pricePence : 1500;
            const liveBlockCostPence = adminOfferCfg ? adminOfferCfg.fourWeekBlockPricePence : 5400;
            const liveDuration = adminOfferCfg ? adminOfferCfg.durationMinutes : 60;
            const liveTitle = adminOfferCfg ? adminOfferCfg.title : service.title;
            const liveSummary = adminOfferCfg ? adminOfferCfg.description : service.summary;
            const liveMaxPeople = adminOfferCfg?.maxParticipants || 5;
            const isSummaryExpanded = Boolean(expandedOfferSummaries[service.offerId]);

            return (
              <div
                key={service.index}
                className="border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-4 bg-white hover:border-slate-300 transition-colors shadow-xs"
              >
                {/* Upper Offer Header + Collapsible Offer Summary */}
                <div className="flex flex-col space-y-3">
                  {/* Stock Visual Illustration for each of the 4 sections */}
                  <OfferCategoryIllustration
                    category={service.category}
                    pricePence={livePricePence}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
                    <span className="font-mono font-semibold text-slate-900">
                      {service.type}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded tabular-nums">
                        £{(livePricePence / 100).toFixed(2)} / hr ({liveDuration}m)
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded tabular-nums">
                        4-Wk Pack: £{(liveBlockCostPence / 100).toFixed(0)}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-emerald-700 shrink-0" />
                        <span>Maximum of {liveMaxPeople} people</span>
                      </span>
                    </div>
                  </div>

                  {/* Offer Title with Dropdown Button Next to It */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <h3
                      onClick={() => toggleOfferSummary(service.offerId)}
                      className="font-display text-xl sm:text-2xl font-bold text-slate-900 uppercase cursor-pointer hover:text-rose-700 transition-colors"
                    >
                      {liveTitle}
                    </h3>

                    <button
                      type="button"
                      onClick={() => toggleOfferSummary(service.offerId)}
                      aria-expanded={isSummaryExpanded}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        isSummaryExpanded
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                      }`}
                    >
                      <span>{isSummaryExpanded ? 'Hide Summary' : 'Summary'}</span>
                      {isSummaryExpanded ? (
                        <ChevronUp className="w-4 h-4 text-rose-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-600 shrink-0" />
                      )}
                    </button>
                  </div>

                  {/* Always-visible capacity notice inside each individual Introduction to... box */}
                  <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                      <Users className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Maximum of {liveMaxPeople} people per session</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      Shows as Booked when {liveMaxPeople} people book
                    </span>
                  </div>

                  {/* Dropdown Revealed Training Offer Summary */}
                  {isSummaryExpanded && (
                    <div className="space-y-3 pt-2 border-t border-slate-100">
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {liveSummary}
                      </p>

                      <ul className="space-y-2 pt-2 border-t border-slate-100">
                        {service.highlights.map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700"
                          >
                            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Diary Availability by Training Day (Client Booking System hidden for Admin) */}
                {!isTrainerAdmin && (
                  <div className="w-full">
                    <OneToOneOfferDiaryAvailabilityPanel
                      offerId={service.offerId}
                      category={service.category}
                      bookings={bookings}
                      isTrainerAdmin={isTrainerAdmin}
                      canBookSlot={canBookTrainingSlot}
                      defaultExpanded={false}
                      onBookSlot={(slot: DiarySlot) => {
                        if (onBookOneToOneSlot) {
                          onBookOneToOneSlot(slot);
                        }
                      }}
                      onVisitorBookRequiresConsultation={(sessionTitle, dayLabel, timeLabel) => {
                        handleOpenVisitorConsultationRequiredPopup(
                          sessionTitle,
                          `${dayLabel} at ${timeLabel}`
                        );
                      }}
                      onOpenMultiBookingPay={() => {
                        setLatestRaundsReceiptRef(null);
                        setShowRaundsBookingModal(true);
                      }}
                      onOpenFullDiaryForOffer={(cat) => onNavigateToTrainingOffers('#diary', cat)}
                    />
                  </div>
                )}

                {/* Card Footer */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 w-full">
                  {canBookTrainingSlot ? (
                    <button
                      type="button"
                      onClick={() => onNavigateToTrainingOffers('#offers', service.category)}
                      className="px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Book {liveTitle}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : !isTrainerAdmin ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenVisitorConsultationRequiredPopup(
                          liveTitle,
                          `${service.type.split('·')[0].trim()} at 11:00am`
                        )
                      }
                      className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Calendar className="w-4 h-4 text-white shrink-0" />
                      <span>Book</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenGoalsQuestionnaire) {
                        onOpenGoalsQuestionnaire();
                      } else {
                        handleOpenGoalPopupManually();
                      }
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                  >
                    Check if this suits my goal
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bespoke Multi-Booking Schedule Bar for 1-to-1 & Group Slots */}
        {canBookTrainingSlot && selectedModalSessions.length > 0 && (
          <div className="mt-8 bg-slate-900 text-white rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-lg border border-slate-700">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-rose-400 font-semibold">
                <span>Your Bespoke Schedule · Pay in Multi-Booking</span>
              </div>
              <p className="text-sm sm:text-base font-bold text-white">
                {selectedModalSessions.length}{' '}
                {selectedModalSessions.length === 1 ? 'Session' : 'Sessions'} in Your Bespoke
                Schedule · Total:{' '}
                <span className="font-mono text-emerald-400">
                  £
                  {(
                    selectedModalSessions.reduce((acc, s) => acc + s.diarySlot.pricePence, 0) / 100
                  ).toFixed(2)}
                </span>
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedModalSessions.map((s) => (
                  <span
                    key={s.slotId}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700 text-xs font-mono text-slate-200"
                  >
                    <span>
                      {s.dayName.slice(0, 3)} {s.shortDate} · {s.timeLabel} — {s.workoutTitle} (£
                      {(s.diarySlot.pricePence / 100).toFixed(0)})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFromUnifiedBespokeSchedule(s.slotId)}
                      className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="Remove from Bespoke Schedule"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleClearUnifiedBespokeSchedule}
                className="px-3.5 py-2.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 rounded-lg cursor-pointer"
              >
                Clear Schedule
              </button>
              <button
                type="button"
                onClick={() => onNavigateToTrainingOffers('#diary', 'all')}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg cursor-pointer"
              >
                Open in Multi-Booking Diary
              </button>
              <button
                type="button"
                onClick={() => {
                  setLatestRaundsReceiptRef(null);
                  setShowRaundsBookingModal(true);
                }}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg inline-flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <span>
                  Pay for Bespoke Schedule ({selectedModalSessions.length}{' '}
                  {selectedModalSessions.length === 1 ? 'Session' : 'Sessions'})
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* RAUNDS WEEKLY PRE-ARRANGED GROUP TRAINING TIMETABLE (£6/HR)           */}
      {/* Positioned directly below 01 · Personal Training Services             */}
      {/* and above 02 · The Collett Coaching Methodology                       */}
      {/* ===================================================================== */}
      <section
        id="raunds-weekly-schedule"
        className="bg-slate-50 border-b border-slate-200 py-12 sm:py-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          {/* Top Header & Clear Location / £6 Member Rate Callout */}
          <div className="bg-white border-2 border-slate-900 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-200 pb-6">
              <div className="space-y-2.5 max-w-3xl">
                <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs font-mono uppercase tracking-wider font-semibold">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>10 Park Rd, Raunds, Wellingborough NN9 6JL · Fixed Weekly Schedule</span>
                </div>

                <h2 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
                  Pre-Arranged Weekly Group Training — Only £6 Per Hour With 1-to-1 Trainer Feedback
                </h2>

                <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                  At{' '}
                  <strong className="font-semibold text-slate-900">
                    10 Park Rd, Raunds, Wellingborough NN9 6JL
                  </strong>
                  , our pre-arranged group training timetable runs every Monday to Friday. All
                  scheduled sessions below are available to members for{' '}
                  <strong className="font-semibold text-rose-700">only £6 per hour</strong> and
                  include hands-on{' '}
                  <strong className="font-semibold text-slate-900">
                    1-to-1 trainer feedback
                  </strong>{' '}
                  in every workout. Select any session below to book directly from this homepage.
                </p>
              </div>

              {/* Price & Value Box */}
              <div className="bg-slate-900 text-white rounded-xl p-5 sm:p-6 shrink-0 lg:w-80 space-y-3">
                <div className="flex items-baseline justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-rose-400 font-semibold">
                      Member Group Rate
                    </p>
                    <p className="font-mono text-3xl sm:text-4xl font-bold text-white tabular-nums mt-0.5">
                      £6.00
                      <span className="text-sm font-normal text-slate-300"> / hour</span>
                    </p>
                  </div>
                  <span className="px-2.5 py-1 text-[11px] font-mono font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-md">
                    60 Mins
                  </span>
                </div>

                <ul className="space-y-1.5 text-xs text-slate-200">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Includes 1-to-1 trainer feedback &amp; form coaching</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Location: 10 Park Rd, Raunds, Wellingborough NN9 6JL</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Book single £6 sessions or build your weekly block</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* 7-Day Group Booking Calendar Strip */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-rose-600 shrink-0" />
                  <p className="text-xs font-mono uppercase tracking-wider text-slate-800 font-bold">
                    Weekly Group Training Timetable · Maximum 6 People Per Session
                  </p>
                </div>

                {/* Week Switcher */}
                <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 self-start">
                  {[
                    { offset: 0, label: 'This Week' },
                    { offset: 1, label: 'Next Week' },
                    { offset: 2, label: 'In 2 Weeks' },
                  ].map((wk) => {
                    const isActive = raundsWeekOffset === wk.offset;
                    return (
                      <button
                        key={wk.offset}
                        type="button"
                        onClick={() => {
                          setRaundsWeekOffset(wk.offset);
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {wk.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 7-Column Day Selector Strip (Mon–Sun) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {raundsWeekDays.map((dayObj) => {
                  const daySessionsAll = materializedRaundsWeekSessions.filter(
                    (s) => s.dayIndex === dayObj.dayIndex
                  );
                  const openCount = daySessionsAll.filter((s) => s.remainingSpots > 0).length;
                  const pickedCount = daySessionsAll.filter(
                    (s) =>
                      selectedRaundsSlotIds.includes(s.slotId) ||
                      bespokeScheduleItems.some((item) => item.slot.id === s.slotId)
                  ).length;
                  const isDaySelected =
                    canBookTrainingSlot &&
                    isRaundsAvailabilityOpen &&
                    raundsDayFilter === dayObj.dayIndex;

                  return (
                    <button
                      key={dayObj.dateIso}
                      type="button"
                      onClick={() => {
                        if (!canBookTrainingSlot) return;
                        if (isRaundsAvailabilityOpen && raundsDayFilter === dayObj.dayIndex) {
                          setIsRaundsAvailabilityOpen(false);
                        } else {
                          setRaundsDayFilter(dayObj.dayIndex);
                          setIsRaundsAvailabilityOpen(true);
                        }
                      }}
                      className={`p-2.5 rounded-xl border-2 text-left transition-all flex flex-col justify-between gap-1.5 ${
                        canBookTrainingSlot ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        isDaySelected
                          ? 'timeslot-card-picked bg-slate-900 text-white border-slate-900 shadow-sm'
                          : pickedCount > 0
                            ? 'timeslot-card-open bg-rose-50/90 text-slate-900 border-rose-400 hover:border-rose-600'
                            : 'timeslot-card-open bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="space-y-0.5 w-full">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-display font-bold uppercase">
                            {dayObj.shortDay}
                          </span>
                          {pickedCount > 0 ? (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                isDaySelected
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-rose-600 text-white'
                              }`}
                            >
                              {pickedCount} Picked
                            </span>
                          ) : (
                            <span
                              className={`text-[10px] font-mono ${
                                isDaySelected ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              {dayObj.shortDate}
                            </span>
                          )}
                        </div>
                        <div
                          className={`text-[10px] font-mono ${
                            isDaySelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {dayObj.dayName} · {dayObj.shortDate}
                        </div>
                        <div
                          className={`text-[10px] leading-snug line-clamp-2 pt-0.5 ${
                            isDaySelected ? 'text-slate-200' : 'text-slate-700'
                          }`}
                        >
                          {daySessionsAll
                            .map((s) => `${s.timeLabel} ${s.workoutTitle}`)
                            .join(' · ')}
                        </div>
                      </div>

                      <div className="pt-1 border-t border-current/10 flex items-center justify-between w-full">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold ${
                            openCount > 0
                              ? isDaySelected
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : 'bg-emerald-50 text-emerald-800'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {openCount} {openCount === 1 ? 'session' : 'sessions'} (max 6)
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold ${
                            isDaySelected ? 'text-rose-400' : 'text-rose-700'
                          }`}
                        >
                          £6/hr
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Collapsible Group Booking Sessions View (Only shown when a Registered user clicks a day) */}
          {canBookTrainingSlot && isRaundsAvailabilityOpen && (
            <div className="space-y-6">
              {/* Day-by-Day Interactive Timetable & Direct Homepage Booking Grid */}
              <div
                className={`grid grid-cols-1 gap-4 ${
                  raundsDayFilter === 'all'
                    ? 'md:grid-cols-2 lg:grid-cols-4'
                    : 'w-full'
                }`}
              >
                {raundsWeekDays
                  .filter((day) => raundsDayFilter === 'all' || day.dayIndex === raundsDayFilter)
                  .map((day) => {
                    const daySessions = materializedRaundsWeekSessions.filter(
                      (s) =>
                        s.dayIndex === day.dayIndex &&
                        (raundsTimeFilter === 'all' || s.period === raundsTimeFilter)
                    );

              return (
                <div
                  key={day.dateIso}
                  className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden shadow-2xs"
                >
                  {/* Day Column Header */}
                  <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b border-slate-800">
                    <div>
                      <h3 className="font-display text-base font-bold uppercase tracking-wide text-white">
                        {day.dayName}
                      </h3>
                      <p className="text-[11px] font-mono text-slate-300">{day.shortDate}</p>
                    </div>
                    <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-rose-600 text-white rounded">
                      £6 / hr
                    </span>
                  </div>

                  {/* Sessions Inside This Day */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3.5">
                    <div
                      className={
                        raundsDayFilter === 'all'
                          ? 'space-y-3.5'
                          : 'grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch'
                      }
                    >
                      {daySessions.map((session) => {
                        const isSelected = selectedRaundsSlotIds.includes(session.slotId);
                        const isMorning = session.period === 'morning';

                        return (
                          <div
                            key={session.slotId}
                            className={`rounded-xl border-2 p-3.5 transition-all flex flex-col justify-between space-y-3 ${
                              session.isBookedByMe
                                ? 'timeslot-card-picked bg-emerald-50/70 border-emerald-400'
                                : isSelected
                                  ? 'timeslot-card-picked bg-rose-50/60 border-rose-500 ring-1 ring-rose-500'
                                  : 'timeslot-card-open bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="space-y-2">
                              {/* Time Badge + Price */}
                              <div className="flex items-center justify-between gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                                    isMorning
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-indigo-100 text-indigo-900'
                                  }`}
                                >
                                  <Clock className="w-3 h-3" />
                                  {session.timeLabel}
                                </span>

                                <span className="font-mono text-xs font-bold text-rose-700 tabular-nums">
                                  £6.00 / hr
                                </span>
                              </div>

                              {/* Workout Title & Focus Badge */}
                              <div>
                                <h4 className="font-display text-base font-bold text-slate-900 uppercase leading-snug">
                                  {session.workoutTitle}
                                </h4>
                                <p className="text-[11px] font-semibold text-rose-700 mt-0.5">
                                  {session.workoutFocusBadge}
                                </p>
                              </div>

                              {/* Concise Description */}
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {session.description}
                              </p>

                              {/* 1-to-1 Trainer Feedback & Location Pill */}
                              <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
                                <div className="flex items-start gap-1.5 text-emerald-800 font-medium">
                                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>{session.feedbackHighlight}</span>
                                </div>
                                <div className="flex items-center justify-between text-slate-500 pt-1">
                                  <span className="truncate">10 Park Rd, Raunds NN9 6JL</span>
                                  <span className="font-mono font-semibold text-slate-700 shrink-0 ml-1">
                                    {session.remainingSpots} spots left
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Action Buttons: Add to Bespoke Schedule for Multi-Booking (Registered Users Only) */}
                            {canBookTrainingSlot && (
                              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                {session.isBookedByMe ? (
                                  <div className="space-y-1.5">
                                    <div className="w-full py-2 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5">
                                      <Check className="w-4 h-4" />
                                      <span>Booked (£6/hr Confirmed)</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleCancelLocalRaundsBooking(session.slotId)}
                                      className="w-full py-1 text-[11px] font-semibold text-slate-500 hover:text-rose-700 underline cursor-pointer"
                                    >
                                      Cancel this slot
                                    </button>
                                  </div>
                                ) : (
                                  (() => {
                                    const inBespoke =
                                      isSelected ||
                                      bespokeScheduleItems.some((i) => i.slot.id === session.slotId);
                                    return (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleAddRaundsSlotToBespokeSchedule(session.slotId)
                                        }
                                        className={`w-full py-2.5 px-3 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                                          inBespoke
                                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                                        }`}
                                      >
                                        {inBespoke ? (
                                          <>
                                            <Check className="w-3.5 h-3.5" />
                                            <span>✓ In Bespoke Schedule ({session.timeLabel})</span>
                                          </>
                                        ) : (
                                          <>
                                            <Calendar className="w-3.5 h-3.5 text-rose-400" />
                                            <span>Book {session.timeLabel} (£6)</span>
                                          </>
                                        )}
                                      </button>
                                    );
                                  })()
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Clear note on Thursday & Friday evenings when viewing Evening or All times */}
                      {raundsTimeFilter !== 'morning' && (day.dayIndex === 3 || day.dayIndex === 4) && (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-500 space-y-1">
                          <div className="font-mono text-[11px] font-semibold text-slate-600">
                            7:00pm Evening Slot
                          </div>
                          <p>
                            No pre-arranged £6 group class on {day.dayName} at 7:00pm (Morning{' '}
                            <strong className="text-slate-700">6:30am</strong> session runs as
                            scheduled; evening reserved for private 1-to-1 PT).
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
              </div>
            </div>
          )}

          {/* Multi-Session Bespoke Schedule Bar */}
          {canBookTrainingSlot && selectedModalSessions.length > 0 && (
            <div className="bg-slate-900 text-white rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg border border-slate-700">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-rose-400 font-semibold">
                  <span>Your Bespoke Schedule · Multi-Booking Checkout</span>
                </div>
                <p className="text-sm sm:text-base font-bold text-white">
                  {selectedModalSessions.length}{' '}
                  {selectedModalSessions.length === 1 ? 'Session' : 'Sessions'} in Bespoke Schedule
                  · Total:{' '}
                  <span className="font-mono text-emerald-400">
                    £
                    {(
                      selectedModalSessions.reduce((acc, s) => acc + s.diarySlot.pricePence, 0) / 100
                    ).toFixed(2)}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleClearUnifiedBespokeSchedule}
                  className="px-3.5 py-2.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 rounded-lg cursor-pointer"
                >
                  Clear Schedule
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLatestRaundsReceiptRef(null);
                    setShowRaundsBookingModal(true);
                  }}
                  className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg inline-flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <span>
                    Pay for Bespoke Schedule ({selectedModalSessions.length}{' '}
                    {selectedModalSessions.length === 1 ? 'Session' : 'Sessions'} · £
                    {(
                      selectedModalSessions.reduce((acc, s) => acc + s.diarySlot.pricePence, 0) / 100
                    ).toFixed(2)}
                    )
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Confirmed Homepage Bookings Summary Ledger */}
          {confirmedRaundsBookings.length > 0 && (
            <div className="bg-emerald-950 text-white rounded-xl p-5 sm:p-6 border border-emerald-700 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-800/80 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center">
                    <Check className="w-4 h-4 text-emerald-300" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold uppercase text-white">
                      Your Confirmed £6/hr Raunds Group Bookings ({confirmedRaundsBookings.length})
                    </h3>
                    <p className="text-xs text-emerald-200">
                      Location: 10 Park Rd, Raunds, Wellingborough NN9 6JL · 1-to-1 trainer feedback
                      included
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs text-emerald-300">
                  Total Reserved: £
                  {(
                    confirmedRaundsBookings.reduce((acc, b) => acc + b.totalPaidPence, 0) / 100
                  ).toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {confirmedRaundsBookings.map((bk, idx) => (
                  <div
                    key={`${bk.slotId}_${idx}`}
                    className="p-3.5 rounded-lg bg-emerald-900/60 border border-emerald-700/80 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[11px] text-emerald-300">
                        <span>REF: {bk.bookingRef}</span>
                        <span>£{(bk.totalPaidPence / 100).toFixed(2)} Paid</span>
                      </div>
                      <p className="font-bold text-sm text-white">
                        {bk.dayName} · {bk.workoutTitle}
                      </p>
                      <p className="text-emerald-100 font-mono text-[11px]">
                        {formatFullBritishDate(bk.dateIso)} · {bk.timeRangeLabel}
                      </p>
                      {bk.freestyleNote && (
                        <p className="text-[11px] text-emerald-200 italic pt-1 border-t border-emerald-800/60">
                          1-to-1 Focus: &ldquo;{bk.freestyleNote}&rdquo;
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-emerald-800/60 text-[11px]">
                      <span className="text-emerald-200">
                        {bk.memberName} ({bk.spots} {bk.spots === 1 ? 'spot' : 'spots'})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCancelLocalRaundsBooking(bk.slotId)}
                        className="text-rose-300 hover:text-white underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3: The 3-Step Personal Training Method */}
      <section className="bg-slate-900 text-white py-12 sm:py-16 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-rose-400 font-semibold">
                02 · The Collett Coaching Methodology
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-tight mt-1">
                How We Turn Goals Into Permanent Habits
              </h2>
            </div>
            <p className="text-sm text-slate-300 max-w-md">
              No random workouts just to make you tired. Every session follows a structured,
              measurable progression plan.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-rose-400">
                <span>STEP 01 · DAY 1</span>
                <span>30–45 MINS</span>
              </div>
              <h3 className="font-display text-xl font-bold uppercase text-white">
                Movement, Lifestyle &amp; Goal Audit
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                We start by mapping your training history, work schedule, any past joint niggles,
                and your exact 12-week target. We assess your baseline posture and movement patterns
                in a relaxed, zero-pressure session.
              </p>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-rose-400">
                <span>STEP 02 · WEEKS 1–4</span>
                <span>BESPOKE PLAN</span>
              </div>
              <h3 className="font-display text-xl font-bold uppercase text-white">
                Tailored Studio Coaching &amp; Nutrition Setup
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                You receive your custom training programme and realistic daily calorie &amp; protein
                targets. Every rep in the studio is coached for safe technique, and your meals and
                lifts are tracked in your personal Client Hub.
              </p>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-rose-400">
                <span>STEP 03 · WEEKS 5–12+</span>
                <span>MEASURED RESULTS</span>
              </div>
              <h3 className="font-display text-xl font-bold uppercase text-white">
                Progressive Overload &amp; Accountability
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                We review your strength numbers, body measurements, and energy weekly. As you get
                stronger and leaner, we adjust your weights and macros so you never hit a frustrating
                plateau.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Google Cloud Data Security Assurance */}
      <GoogleCloudSecurityAssurance
        variant="section"
        onOpenDataProtectionPolicy={onOpenDataProtectionPolicy}
      />

      {/* Official Business Social Media Directory Strip */}
      <section
        id="connect-with-jsc-socials"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12"
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-rose-700 font-semibold">
                Official Business Channels · Daily Workouts, Client PBs &amp; Recipes
              </p>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 uppercase">
                Connect With JSC PT &amp; Performance on Instagram, Facebook &amp; Socials
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {isTrainerAdmin && onOpenAdminSocialLinksManager && (
                <button
                  type="button"
                  onClick={onOpenAdminSocialLinksManager}
                  className="px-3.5 py-2.5 text-xs font-bold text-amber-300 bg-slate-900 hover:bg-slate-800 border border-amber-400/50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>Admin: Manage Social Links</span>
                </button>
              )}
              {!(isSignedIn || isRegisteredClient) ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenGoalsQuestionnaire) {
                      onOpenGoalsQuestionnaire();
                    } else {
                      handleOpenGoalPopupManually();
                    }
                  }}
                  className="animate-discreet-pulse px-4 py-2.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>What are Your Goals</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowOriginalGoalsReview(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Target className="w-3.5 h-3.5 text-rose-600" />
                  <span>Review Original &ldquo;What Are Your Goals&rdquo; Section</span>
                </button>
              )}
            </div>
          </div>
          <BusinessSocialLinksBar variant="cards" />
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 15-SECOND CLIENT GOALS POPUP MODAL                                    */}
      {/* Asks the potential client what their goals are from a personal trainer */}
      {/* ===================================================================== */}
      {showGoalPopup && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pt-goal-popup-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowGoalPopup(false);
            }
          }}
        >
          <div className="bg-white border-2 border-slate-900 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl my-auto">
            {/* Sticky Modal Header */}
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <Target className="w-5 h-5 text-rose-400 shrink-0" />
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-rose-400 font-semibold">
                    JSC PT &amp; Performance · 60-Second Goal Finder
                  </p>
                  <h2
                    id="pt-goal-popup-title"
                    className="font-display text-lg sm:text-xl font-bold uppercase tracking-tight text-white"
                  >
                    What Are Your Goals From a Personal Trainer?
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGoalPopup(false)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label="Close personal trainer goals popup"
              >
                <span>Close</span>
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
              <div className="flex justify-center border-b border-slate-100 pb-3">
                <img
                  src={activeLogoUrl}
                  alt="JSC PT & Performance"
                  className="h-36 sm:h-44 md:h-56 lg:h-64 xl:h-72 w-auto object-contain rounded-xl bg-transparent mx-auto block"
                />
              </div>
              {!goalSubmitted ? (
                <form id="pt-goal-discovery-form" onSubmit={handleGoalFormSubmit} className="space-y-5">
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Tell us what you want to achieve over the next 12 weeks. Select one or more
                    goals below and we will match you with the right coaching format, weekly
                    schedule, and nutrition plan.
                  </p>

                  {/* Step 1: Select Primary Goals */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-mono uppercase tracking-wider font-semibold text-slate-800">
                        1. Select Your Personal Training Goal(s)
                      </label>
                      {selectedGoalIds.length > 0 && (
                        <span className="text-xs font-medium text-rose-700">
                          {selectedGoalIds.length} selected
                        </span>
                      )}
                    </div>
                    {goalSelectionError && (
                      <p className="text-xs font-semibold text-rose-600">
                        Please select at least one personal training goal below to continue.
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-2.5">
                      {PT_GOAL_OPTIONS.map((option) => {
                        const isSelected = selectedGoalIds.includes(option.id);
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => toggleGoalSelection(option.id)}
                            className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                              isSelected
                                ? 'border-rose-600 bg-rose-50/70 ring-1 ring-rose-600'
                                : 'border-slate-200 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <p className="text-xs sm:text-sm font-bold text-slate-900">
                                {option.title}
                              </p>
                              <p className="text-xs text-slate-600 leading-relaxed">
                                {option.subtitle}
                              </p>
                            </div>
                            <div
                              className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 border ${
                                isSelected
                                  ? 'bg-rose-600 border-rose-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3.5 h-3.5" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Coaching Format & Weekly Commitment */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div>
                      <label className="block text-xs font-mono uppercase tracking-wider font-semibold text-slate-800 mb-1.5">
                        2. Preferred Coaching Style
                      </label>
                      <select
                        value={preferredFormat}
                        onChange={(e) => setPreferredFormat(e.target.value)}
                        className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white font-medium text-slate-900 focus:outline-none focus:border-slate-900"
                      >
                        <option value="">Select coaching style...</option>
                        <option value="1-on-1 Private PT">1-on-1 Private Personal Training</option>
                        <option value="2-on-1 Duo Partner PT">
                          2-on-1 Duo Partner PT (With a Mate/Partner)
                        </option>
                        <option value="Small-Group Coaching Pod">
                          Small-Group Coaching Pod (Up to 6)
                        </option>
                        <option value="Not Sure Yet — Advise Me">
                          Not Sure Yet — Recommend Best Option
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-mono uppercase tracking-wider font-semibold text-slate-800 mb-1.5">
                        3. Sessions Per Week
                      </label>
                      <select
                        value={weeklySessions}
                        onChange={(e) => setWeeklySessions(e.target.value)}
                        className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white font-medium text-slate-900 focus:outline-none focus:border-slate-900"
                      >
                        <option value="">Select sessions per week...</option>
                        <option value="1x per week">1 Session / Week + Home Plan</option>
                        <option value="2x per week">2 Sessions / Week (Most Popular)</option>
                        <option value="3x+ per week">3+ Sessions / Week (Accelerated)</option>
                      </select>
                    </div>
                  </div>

                  {/* Step 3: Optional Name & Custom Target */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Your First Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={clientNameInput}
                        onChange={(e) => setClientNameInput(e.target.value)}
                        placeholder="e.g. Sam"
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Specific 12-Week Target (Optional)
                      </label>
                      <input
                        type="text"
                        value={customGoalNote}
                        onChange={(e) => setCustomGoalNote(e.target.value)}
                        placeholder="e.g. Drop 6kg, hit 100kg deadlift, sub-25m 5K"
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>
                </form>
              ) : (
                /* Tailored Recommendation View after submitting goals */
                <div className="space-y-5">
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                    <Check className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-xs font-mono uppercase tracking-wider text-emerald-800 font-semibold">
                        Personalised Coaching Match Ready
                      </p>
                      <p className="text-sm font-bold text-slate-900">
                        Recommended Pathway: {primarySelectedGoalObj.recommendedProgram}
                      </p>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-b border-slate-200 pb-2.5">
                      <span>
                        Format:{' '}
                        <strong className="text-slate-900">
                          {preferredFormat || 'Flexible / To Be Advised'}
                        </strong>
                      </span>
                      <span>·</span>
                      <span>
                        Frequency:{' '}
                        <strong className="text-slate-900">
                          {weeklySessions || 'Flexible Schedule'}
                        </strong>
                      </span>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-mono uppercase text-slate-500 font-semibold">
                        Your Suggested Weekly Blueprint
                      </p>
                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                        {primarySelectedGoalObj.weeklyBlueprint}
                      </p>
                    </div>

                    <div className="space-y-1 pt-2 border-t border-slate-200">
                      <p className="text-xs font-mono uppercase text-rose-700 font-semibold">
                        12-Week Projected Outcome
                      </p>
                      <p className="text-xs sm:text-sm text-slate-700">
                        {primarySelectedGoalObj.expectedOutcome12Weeks}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    {canBookTrainingSlot && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowGoalPopup(false);
                          onNavigateToTrainingOffers(
                            '#offers',
                            primarySelectedGoalObj.mappedCategory
                          );
                        }}
                        className="flex-1 py-3 px-5 text-xs sm:text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>View Matching Training Offers &amp; Book Slot</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowGoalPopup(false);
                        onNavigateToTrainingOffers('#fitness-hub', 'all');
                      }}
                      className="py-3 px-4 text-xs sm:text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      Open Client Goal &amp; Macro Tracker
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Modal Footer */}
            {!goalSubmitted && (
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowGoalPopup(false)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Maybe later — continue browsing
                </button>

                <button
                  type="submit"
                  form="pt-goal-discovery-form"
                  className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>See My Personal Training Plan</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* FOLLOW-UP OVERLAY POPUP: CALL ME NOW TO DISCUSS FITNESS GOALS          */}
      {/* Overlays 2 seconds after the initial Goals Popup                      */}
      {/* ===================================================================== */}
      {showCallPopup && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pt-call-overlay-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowCallPopup(false);
            }
          }}
        >
          <div className="bg-white border-2 border-slate-900 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl my-auto">
            {/* Header */}
            <div className="bg-rose-600 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                  <Phone className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-rose-100 font-semibold">
                    Direct Coach Line · Speak With Coach Collett
                  </p>
                  <h3
                    id="pt-call-overlay-title"
                    className="font-display text-lg sm:text-xl font-bold uppercase tracking-tight text-white"
                  >
                    Want to Discuss Your Fitness Goals?
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowCallPopup(false)}
                className="p-1.5 text-rose-100 hover:text-white bg-rose-700/60 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label="Close call popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex justify-center border-b border-slate-100 pb-3">
                <img
                  src={activeLogoUrl}
                  alt="JSC PT & Performance"
                  className="h-32 sm:h-40 md:h-48 lg:h-56 w-auto object-contain rounded-xl bg-transparent mx-auto block"
                />
              </div>
              <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed">
                Want to Discuss your Fitness Goals?{' '}
                {callHoursStatus.isOpen ? (
                  <>
                    Call me now on{' '}
                    <a
                      href={`tel:${callBusinessHours.phoneNumberDial}`}
                      className="font-mono font-bold text-rose-600 hover:underline tabular-nums"
                    >
                      {callBusinessHours.phoneNumberDisplay}
                    </a>
                    .
                  </>
                ) : (
                  <>
                    Direct phone line (
                    <span className="font-mono font-bold text-slate-500 tabular-nums">
                      {callBusinessHours.phoneNumberDisplay}
                    </span>
                    ) is currently switched off outside of business hours.
                  </>
                )}{' '}
                Mon to Fri {callHoursStatus.weekdaySummaryLabel}, Sat{' '}
                {callHoursStatus.saturdaySummaryLabel}, Sunday {callHoursStatus.sundaySummaryLabel}.
              </p>

              {/* Hours & Direct Number Card */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
                  <span className="font-mono uppercase text-slate-500 font-semibold">
                    Direct Phone ({callHoursStatus.isOpen ? 'Line Open' : 'Switched Off'})
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {callBusinessHours.phoneNumberDisplay}
                  </span>
                </div>
                <div className="space-y-1 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">Mon to Fri</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {callHoursStatus.weekdaySummaryLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">Sat</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {callHoursStatus.saturdaySummaryLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">Sunday</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {callHoursStatus.sundaySummaryLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5">
                {callHoursStatus.isOpen ? (
                  <a
                    href={`tel:${callBusinessHours.phoneNumberDial}`}
                    className="w-full py-3.5 px-5 text-sm font-bold uppercase tracking-wide text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Call Me Now · {callBusinessHours.phoneNumberDisplay}</span>
                  </a>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled
                      className="w-full py-3.5 px-5 text-sm font-bold uppercase tracking-wide text-slate-400 bg-slate-200 border border-slate-300 rounded-xl flex items-center justify-center gap-2 cursor-not-allowed select-none"
                    >
                      <PhoneOff className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Call Me Now Switched Off (Outside Business Hours)</span>
                    </button>
                    <p className="text-[11px] text-center text-slate-500 font-mono">
                      {callHoursStatus.statusDetail}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowCallPopup(false)}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Back to Goal Finder
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* HOMEPAGE DIRECT BOOKING MODAL FOR RAUNDS £6/HR WEEKLY GROUP SESSIONS  */}
      {/* ===================================================================== */}
      {showRaundsBookingModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="raunds-group-booking-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowRaundsBookingModal(false);
            }
          }}
        >
          <div className="bg-white border-2 border-slate-900 rounded-2xl max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl my-auto">
            {/* Modal Header */}
            <div className="shrink-0 bg-slate-900 text-white px-4 sm:px-6 py-4 flex items-start justify-between gap-4 border-b border-slate-800">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-rose-400 font-semibold">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>10 Park Rd, Raunds, Wellingborough NN9 6JL</span>
                </div>
                <h3
                  id="raunds-group-booking-modal-title"
                  className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-white"
                >
                  Book £6/Hour Weekly Group Training
                </h3>
                <p className="text-xs text-slate-300">
                  Pre-arranged 60-minute group training with 1-to-1 trainer feedback included
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowRaundsBookingModal(false)}
                className="p-2 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label="Close booking modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="shrink-0 px-4 sm:px-6 pt-3 pb-2 flex justify-center border-b border-slate-100 bg-white">
              <img
                src={activeLogoUrl}
                alt="JSC PT & Performance"
                className="h-28 sm:h-36 md:h-48 lg:h-56 w-auto object-contain rounded-xl bg-transparent mx-auto block"
              />
            </div>

            {latestRaundsReceiptRef ? (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-mono uppercase tracking-wider text-emerald-800 font-bold">
                      Thank You For Your Booking! · Ref {latestRaundsReceiptRef}
                    </p>
                    <h4 className="font-display text-lg font-bold uppercase text-slate-900">
                      Thank you for your booking! Your £6/Hour Raunds Group Session Is Locked In!
                    </h4>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      A booking confirmation email has been sent to you from JSC PT &amp; Performance. We look forward to seeing you at{' '}
                      <strong className="text-slate-900">
                        10 Park Rd, Raunds, Wellingborough NN9 6JL
                      </strong>
                      .
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-blue-600" />
                      <span>Add Session to Your Personal Google Calendar</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Add your new session(s) directly to your personal Google Calendar with one
                      click.
                    </p>
                  </div>

                  {raundsCalendarSyncState.status === 'synced' ? (
                    <div className="p-3 rounded-lg bg-emerald-100/80 border border-emerald-300 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                        <Check className="w-4 h-4 text-emerald-700" />
                        <span>Synced to Google Calendar!</span>
                      </span>
                      {raundsCalendarSyncState.htmlLink && (
                        <a
                          href={raundsCalendarSyncState.htmlLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900 underline"
                        >
                          <span>Open in Google Calendar</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={raundsCalendarSyncState.status === 'syncing'}
                      onClick={() => void handleSyncConfirmedRaundsToGoogleCalendar()}
                      className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>
                        {raundsCalendarSyncState.status === 'syncing'
                          ? 'Syncing to Google Calendar...'
                          : 'Sync to Google Calendar'}
                      </span>
                    </button>
                  )}

                  {raundsCalendarSyncState.status === 'error' &&
                    raundsCalendarSyncState.errorMessage && (
                      <p className="text-xs text-rose-600 font-medium">
                        {raundsCalendarSyncState.errorMessage}
                      </p>
                    )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setLatestRaundsReceiptRef(null);
                      setRaundsCalendarSyncState({ status: 'idle' });
                      setShowRaundsBookingModal(false);
                    }}
                    className="px-5 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Done &amp; Return to Timetable
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmRaundsBookingSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {/* Selected Sessions Summary */}
                <div className="space-y-2">
                  <label className="block text-xs font-mono uppercase tracking-wider text-slate-500 font-semibold">
                    1. Your Bespoke Schedule ({selectedModalSessions.length}{' '}
                    {selectedModalSessions.length === 1 ? 'Session' : 'Sessions'})
                  </label>
                  {selectedModalSessions.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <span className="text-slate-600 font-medium">
                        No sessions left in this payment. Select a session on the booking system to add it again.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowRaundsBookingModal(false)}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer shrink-0"
                      >
                        Return to Booking System
                      </button>
                    </div>
                  ) : (
                    <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                      {selectedModalSessions.map((s) => (
                        <div
                          key={s.slotId}
                          className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {s.dayName} ({s.shortDate}) @ {s.timeLabel} — {s.workoutTitle}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {s.timeRangeLabel} · {s.diarySlot.location || RAUNDS_STUDIO_LOCATION}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-bold text-rose-700">
                              £{(s.diarySlot.pricePence / 100).toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveFromUnifiedBespokeSchedule(s.slotId)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Remove booking"
                              aria-label={`Remove ${s.workoutTitle} on ${s.shortDate} at ${s.timeLabel}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Thursday 6:30am Freestyle Individual Client Requirements Input */}
                {selectedModalSessions.some((s) => s.isFreestyleCustom) && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                    <label className="block text-xs font-bold text-amber-950">
                      Thursday 6:30am Freestyle Workout — Your Individual Client Requirements:
                    </label>
                    <input
                      type="text"
                      required
                      value={raundsFreestyleRequirement}
                      onChange={(e) => setRaundsFreestyleRequirement(e.target.value)}
                      placeholder="e.g., Squat & deadlift technique, upper-body strength, or mobility focus..."
                      className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg text-slate-900"
                    />
                    <p className="text-[11px] text-amber-800">
                      Thursday 6:30am is tailored around each member&apos;s individual requirements
                      with 1-to-1 trainer feedback.
                    </p>
                  </div>
                )}

                {/* Member Details & Spots */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Member Name
                    </label>
                    <input
                      type="text"
                      required
                      value={raundsBookingMemberName}
                      onChange={(e) => setRaundsBookingMemberName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile Number
                    </label>
                    <input
                      type="tel"
                      value={raundsBookingPhone}
                      onChange={(e) => setRaundsBookingPhone(e.target.value)}
                      placeholder="e.g., 07700 900000"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Spots per Session
                    </label>
                    <select
                      value={raundsSpotsPerSession}
                      onChange={(e) => setRaundsSpotsPerSession(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-semibold"
                    >
                      <option value={1}>1 Spot</option>
                      <option value={2}>2 Spots</option>
                      <option value={3}>3 Spots</option>
                    </select>
                  </div>
                </div>

                {/* Optional 1-to-1 Trainer Feedback Note */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    1-to-1 Trainer Feedback Note / Focus (Optional)
                  </label>
                  <input
                    type="text"
                    value={raundsTrainerFeedbackNote}
                    onChange={(e) => setRaundsTrainerFeedbackNote(e.target.value)}
                    placeholder="Any specific technique cue, lift, or joint niggle you want 1-to-1 feedback on?"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>

                {/* Card Checkout Fields */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-slate-700" />
                      <span>Bespoke Schedule Multi-Booking Checkout</span>
                    </span>
                    <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      <span>Encrypted</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-12 sm:col-span-7">
                      <label className="block text-[11px] text-slate-500 mb-1">Card Number</label>
                      <input
                        type="text"
                        required
                        value={raundsCardNumber}
                        onChange={(e) => setRaundsCardNumber(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="col-span-7 sm:col-span-3">
                      <label className="block text-[11px] text-slate-500 mb-1">Expiry</label>
                      <input
                        type="text"
                        required
                        value={raundsCardExpiry}
                        onChange={(e) => setRaundsCardExpiry(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">CVC</label>
                      <input
                        type="text"
                        required
                        maxLength={4}
                        value={raundsCardCvc}
                        onChange={(e) => setRaundsCardCvc(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Footer Total & Submit */}
                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {selectedModalSessions.length}{' '}
                      {selectedModalSessions.length === 1 ? 'session' : 'sessions'} ×{' '}
                      {raundsSpotsPerSession} {raundsSpotsPerSession === 1 ? 'spot' : 'spots'}
                    </p>
                    <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      £
                      {(
                        (selectedModalSessions.reduce(
                          (acc, s) => acc + s.diarySlot.pricePence,
                          0
                        ) *
                          raundsSpotsPerSession) /
                        100
                      ).toFixed(2)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRaundsBookingModal(false)}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      Keep Adding Slots
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingRaundsBooking || selectedModalSessions.length === 0}
                      className={`px-5 py-2.5 text-xs sm:text-sm font-bold text-white rounded-lg transition-colors shadow-xs ${
                        isSubmittingRaundsBooking || selectedModalSessions.length === 0
                          ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                          : 'bg-rose-600 hover:bg-rose-700 cursor-pointer'
                      }`}
                    >
                      {isSubmittingRaundsBooking
                        ? 'Booking...'
                        : `Pay £${(
                            (selectedModalSessions.reduce(
                              (acc, s) => acc + s.diarySlot.pricePence,
                              0
                            ) *
                              raundsSpotsPerSession) /
                            100
                          ).toFixed(2)} & Confirm Multi-Booking`}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VISITOR / UNREGISTERED USER POPUP WHEN CLICKING RED "BOOK" BUTTON      */}
      {/* ON AN INDIVIDUAL "INTRODUCTION TO..." SESSION                         */}
      {/* ===================================================================== */}
      {showVisitorConsultationRequiredModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="visitor-consultation-required-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowVisitorConsultationRequiredModal(false);
            }
          }}
        >
          <div className="bg-white border-2 border-red-600 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-auto">
            {/* Top Red Header Bar */}
            <div className="bg-red-600 text-white px-5 py-4 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-extrabold text-red-100">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>New Visitor Requirement · Step 1 Before Booking Training Sessions</span>
                </div>
                <h2
                  id="visitor-consultation-required-title"
                  className="font-display text-lg sm:text-2xl font-bold uppercase tracking-tight text-white"
                >
                  Free 30 Minute Consultation Required Before Booking Training Sessions
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowVisitorConsultationRequiredModal(false)}
                className="px-2.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Close</span>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5 max-h-[82dvh] overflow-y-auto">
              {/* Explanation Banner */}
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-1.5">
                <p className="text-xs sm:text-sm font-bold text-red-950">
                  You selected:{' '}
                  <span className="underline">{visitorTargetIntroSessionTitle}</span> (
                  {visitorTargetIntroScheduleHint})
                </p>
                <p className="text-xs sm:text-sm text-red-900 leading-relaxed">
                  New visitors and unregistered users need to book a{' '}
                  <strong>Free 30 Minute Consultation</strong> before being allowed to book Training
                  Sessions. Use the form below to book your complimentary 30 minute consultation
                  directly inside this window:
                </p>
              </div>

              {visitorConsultConfirmedRef ? (
                <div className="p-5 rounded-xl bg-emerald-50 border-2 border-emerald-500 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-emerald-800">
                        Thank You For Your Booking! · Ref: {visitorConsultConfirmedRef}
                      </span>
                      <h3 className="font-display text-lg sm:text-xl font-bold uppercase text-slate-900">
                        Thank you for your booking! Your Free 30 Minute Consultation Is Confirmed!
                      </h3>
                      <p className="text-xs sm:text-sm text-emerald-950 leading-relaxed">
                        Thank you for your request, <strong>{visitorConsultName}</strong>! We have received your Free 30 Minute Consultation request for{' '}
                        <strong>{visitorTargetIntroSessionTitle}</strong> ({visitorConsultDay} ·{' '}
                        {visitorConsultTimeWindow}) and sent a copy to{' '}
                        <strong>{visitorConsultEmail}</strong>.{' '}
                        <strong className="text-emerald-950">
                          The actual day and time will be confirmed in the next 24 hours
                        </strong>{' '}
                        once Admin books your session into the calendar.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-white p-3.5 rounded-lg border border-emerald-200">
                    <div>
                      <span className="text-slate-500 block">Studio Location</span>
                      <strong className="text-slate-900">10 Park Road Raunds NN9 6JL</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Direct Coach Contact</span>
                      <strong className="text-slate-900 font-mono">07425 252 351</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowVisitorConsultationRequiredModal(false)}
                      className="px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!visitorConsultName.trim() || !visitorConsultPhone.trim()) return;
                    saveSharedClientContactInfo({
                      fullName: visitorConsultName.trim(),
                      email: visitorConsultEmail.trim(),
                      phone: visitorConsultPhone.trim(),
                      source: 'consultation',
                    });
                    const refCode = `CONSULT-${Date.now().toString().slice(-6)}`;
                    setVisitorConsultConfirmedRef(refCode);
                    if (onFreeConsultationBooked) {
                      onFreeConsultationBooked({ email: visitorConsultEmail.trim() });
                    } else {
                      markVisitorFree30MinConsultationBooked();
                    }

                    void sendBookingConfirmationEmail({
                      bookingReference: refCode,
                      clientName: visitorConsultName.trim(),
                      clientEmail: visitorConsultEmail.trim() || 'client@jscptperformance.co.uk',
                      clientPhone: visitorConsultPhone.trim(),
                      sessionTitle: `Free 30-Min Consultation (${visitorTargetIntroSessionTitle})`,
                      sessionCategory: 'Free 30 Minute Consultation',
                      sessionDatesAndTimes: [`${visitorConsultDay} · ${visitorConsultTimeWindow}`],
                      location: '10 Park Road Raunds NN9 6JL',
                      spotsBooked: 1,
                      amountPaidGbp: 0,
                      paymentReference: refCode,
                      paymentStatus: 'Confirmed (Complimentary)',
                    });

                    appendAdminPotentialUserAlert({
                      id: `lead_consult_${Date.now()}`,
                      submittedAtIso: new Date().toISOString(),
                      alertType: 'free_consultation',
                      clientName: visitorConsultName.trim(),
                      clientEmail: visitorConsultEmail.trim() || 'Not provided',
                      clientPhone: visitorConsultPhone.trim(),
                      localTown: '10 Park Road Raunds NN9 6JL',
                      ageBracket: 'Consultation Booking',
                      physiologyContext: visitorConsultFormat,
                      primaryGoals: [
                        `Free 30-Min Consultation for ${visitorTargetIntroSessionTitle}`,
                      ],
                      specificMilestone: `Wanted to book: ${visitorTargetIntroSessionTitle} (${visitorTargetIntroScheduleHint})`,
                      timeframeCommitment: 'Free 30 Minute Consultation',
                      preferredFormat: visitorConsultFormat,
                      weeklySessions: visitorConsultDay,
                      preferredTimeWindows: [visitorConsultTimeWindow],
                      startReadiness: `Consultation Ref ${refCode}`,
                      customGoalNote:
                        visitorConsultNotes.trim() ||
                        `Booked Free 30-Min Consultation before booking ${visitorTargetIntroSessionTitle}`,
                      suggestedDailyCalories: 2000,
                      suggestedDailyProteinGrams: 150,
                      status: 'unread',
                    });
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Your Full Name <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={visitorConsultName}
                        onChange={(e) => setVisitorConsultName(e.target.value)}
                        onBlur={() => {
                          if (visitorConsultName.trim()) {
                            saveSharedClientContactInfo({
                              fullName: visitorConsultName.trim(),
                              source: 'consultation',
                            });
                          }
                        }}
                        placeholder="e.g. Sarah Jenkins"
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Email Address <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={visitorConsultEmail}
                        onChange={(e) => setVisitorConsultEmail(e.target.value)}
                        onBlur={() => {
                          if (visitorConsultEmail.trim()) {
                            saveSharedClientContactInfo({
                              email: visitorConsultEmail.trim(),
                              source: 'consultation',
                            });
                          }
                        }}
                        placeholder="e.g. sarah@email.com"
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Mobile / WhatsApp <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={visitorConsultPhone}
                        onChange={(e) => setVisitorConsultPhone(e.target.value)}
                        onBlur={() => {
                          if (visitorConsultPhone.trim()) {
                            saveSharedClientContactInfo({
                              phone: visitorConsultPhone.trim(),
                              source: 'consultation',
                            });
                          }
                        }}
                        placeholder="e.g. 07425 252 351"
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Preferred Day for Free 30-Min Consultation
                      </label>
                      <select
                        value={visitorConsultDay}
                        onChange={(e) => setVisitorConsultDay(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      >
                        <option value="Next Available Weekday">Next Available Weekday</option>
                        <option value="Monday">Monday</option>
                        <option value="Tuesday">Tuesday</option>
                        <option value="Wednesday">Wednesday</option>
                        <option value="Thursday">Thursday</option>
                        <option value="Friday">Friday</option>
                        <option value="Saturday Morning">Saturday Morning</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Preferred Time Window
                      </label>
                      <select
                        value={visitorConsultTimeWindow}
                        onChange={(e) => setVisitorConsultTimeWindow(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                      >
                        <option value="Morning (9:00am – 12:00pm)">
                          Morning (9:00am – 12:00pm)
                        </option>
                        <option value="Early Afternoon (12:00pm – 3:00pm)">
                          Early Afternoon (12:00pm – 3:00pm)
                        </option>
                        <option value="Late Afternoon (3:00pm – 6:00pm)">
                          Late Afternoon (3:00pm – 6:00pm)
                        </option>
                        <option value="Evening (6:00pm – 8:00pm)">Evening (6:00pm – 8:00pm)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Consultation Format
                    </label>
                    <select
                      value={visitorConsultFormat}
                      onChange={(e) => setVisitorConsultFormat(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                    >
                      <option value="In-Person at 10 Park Road Raunds NN9 6JL (30 Mins)">
                        In-Person Studio Consultation · 10 Park Road Raunds NN9 6JL (30 Mins)
                      </option>
                      <option value="Phone / WhatsApp Video Consultation (30 Mins)">
                        Phone / WhatsApp Video Consultation (30 Mins)
                      </option>
                    </select>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[11px] font-mono text-slate-500">
                      100% Free · Zero Obligation · 10 Park Road Raunds NN9 6JL
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowVisitorConsultationRequiredModal(false)}
                        className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer shadow-xs"
                      >
                        <Calendar className="w-4 h-4 shrink-0" />
                        <span>Book Free 30 Minute Consultation</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
