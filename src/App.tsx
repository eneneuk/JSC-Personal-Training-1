import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  Award,
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  Dumbbell,
  ExternalLink,
  Flag,
  Heart,
  Lock,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  Phone,
  PhoneOff,
  Plus,
  PoundSterling,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Timer,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  DEVELOPER_ADMIN_EMAIL,
  adminDeleteUserAccount,
  auth,
  commitWithOfflineResilience,
  db,
  DetectedEmailAuthAction,
  detectAuthEmailActionFromUrl,
  EMAIL_AUTH_STATE_EVENT,
  getActiveUserAccessTier,
  getActiveVerifiedEmailSessionUser,
  getDefaultFreeLandingUser,
  handleFirestoreError,
  isAdminDeletedUser,
  isDeletedLegacyUser,
  isFirestoreOfflineError,
  isProtectedAdminAccount,
  loadLocalEmailAccounts,
  logOutUser,
  OFFLINE_CACHE_KEYS,
  OperationType,
  purgeNonCoreUsersAndDataOnce,
  readOfflineCache,
  restoreServerEmailSession,
  upgradeActiveUserToPaidTier,
  UserAccessTier,
  writeOfflineCache,
} from './firebase';
import { fetchActivityWeather } from './utils/weatherClient';
import {
  AchievementBadge,
  BadgeCode,
  BLUEPRINT_CONSTRAINTS,
  Booking,
  BookingType,
  CommonExerciseName,
  CommunityMessage,
  CycleLogEntry,
  DiarySlot,
  FitnessProgressEntry,
  ForumCategory,
  ForumPost,
  ForumReply,
  FreeEventRsvp,
  MealScheduleEntry,
  MemberGoal,
  MemberProfile,
  MessageChannel,
  OfferCategory,
  ParkrunPaceGroup,
  RunLogEntry,
  sanitizeId,
  SessionFootageClip,
  SessionFormat,
  SocialHighlightType,
  SocialMediaHighlight,
  SocialPlatform,
  TeamSquadName,
  TrainingOffer,
  WorkoutLog,
} from './types';
import {
  BADGE_CATALOG,
  COMMON_EXERCISES,
  formatLocalIsoDate,
  FREE_CLUB_EVENTS,
  generateCalendarWeeks,
  getMergedCalendarSlotsForWeeks,
  getNextSaturdayDateIso,
  IRCHESTER_PARKRUN_URL,
  SEED_ACHIEVEMENTS,
  SEED_FORUM_POSTS,
  SEED_MEAL_SCHEDULES,
  SEED_OFFERS,
  SEED_PARKRUN_RSVPS,
  SEED_PROGRESS_CHECKINS,
  SEED_SLOTS,
  SEED_SOCIAL_HIGHLIGHTS,
  SEED_WORKOUT_LOGS,
} from './data/seedData';
import {
  buildPrepopulatedMemberProfiles,
  PREPOPULATED_TEST_BOOKINGS,
  PREPOPULATED_TEST_MEALS,
  PREPOPULATED_TEST_WORKOUTS,
} from './data/adminTestUsersSeed';
import {
  BookingSystem3Page,
  BookingSystemMode,
  ExpressCheckoutPayload,
} from './components/BookingSystem3Page';
import { ClientFitnessHub } from './components/ClientFitnessHub';
import {
  getConsistencyStreakStorageStatus,
  STREAK_UNLOCKED_META_STORAGE_KEY,
  STREAK_VERIFIED_DAYS_STORAGE_KEY,
} from './components/ConsistencyStreakBadgePanel';
import { HeroStudioVisual, OfferCategoryIllustration } from './components/EditorialIllustrations';
import {
  GoogleCalendarSyncPanel,
  syncSessionsToGoogleCalendarOneClick,
} from './components/GoogleCalendarSyncPanel';
import {
  ClientGoalDiscoverySubmission,
  FREE_CONSULTATION_BOOKED_EVENT,
  GeneralPtHomePage,
  hasVisitorBookedFree30MinConsultation,
  markVisitorFree30MinConsultationBooked,
  PT_GOAL_OPTIONS,
} from './components/GeneralPtHomePage';
import {
  ADMIN_CALENDAR_CONSULTATIONS_UPDATED_EVENT,
  AdminCalendarConsultationBooking,
  fetchAllAdminBookedConsultationsFromServer,
  fetchCurrentUserConsultationCalendarStatus,
  findMatchingAdminBookedConsultation,
  loadAdminBookedConsultationsLocal,
  recordAdminBookedConsultationOnServer,
} from './utils/consultationCalendarSync';
import {
  AdminNewPotentialUserAlert,
  appendAdminPotentialUserAlert,
  BusinessSocialLinksBar,
  ClientGoalsQuestionnaireModal,
  COLLETT_ADMIN_POTENTIAL_USER_ALERT_EVENT,
  COLLETT_ADMIN_POTENTIAL_USER_ALERTS_KEY,
  loadAdminPotentialUserAlerts,
} from './components/ClientGoalsQuestionnaireModal';
import { BasicMacroGoalQuestionnaireModal } from './components/BasicMacroGoalQuestionnaireModal';
import { AiMealTrackerProPage } from './components/AiMealTrackerProPage';
import {
  AcceptCookiesPopupBanner,
  LegalPageKey,
  LegalPolicyPageView,
  markRegisteredAndAcceptedTerms,
  recordCookieConsentFor14Days,
  shouldShowAcceptCookiesPopup,
} from './components/LegalAndCookiesManager';
import {
  activateFreshTestDataForNewlyRegisteredUser,
  applyPersonalizedFt2WeeklyScheduleFromQuestionnaire,
  applySelectedWorkoutGoalAssumedCalories,
  clearTestAiMealDataForUser,
  getLastCompletedQuestionnaireInfo,
  getWorkoutGoalOptionByType,
  hasRegisteredUserCompletedQuestionnaire,
  hasRegisteredUserRunAiMealPlanner,
  hasUserCompletedQuestionnaire,
  mapMemberGoalToPrimaryGoalType,
  markUserQuestionnaireCompleted,
  reinstateTestAiMealDataForUser,
  resetAllUserFitnessTrackerDataToBlank,
  syncUnifiedDailyMacroTargets,
  triggerMacroGoalQuestionnaire,
  USER_AI_MEAL_PLANNER_RAN_EVENT,
  USER_AI_MEAL_PLANNER_RAN_STORAGE_KEY,
  USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY,
  USER_QUESTIONNAIRE_UPDATED_EVENT,
} from './utils/clientGoalMacroProfile';
import { MealPhotoAiTracker } from './components/MealPhotoAiTracker';
import { MobileFitnessHubQuickSheet } from './components/MobileFitnessHubQuickSheet';
import { SavedAlternativeHomepage } from './components/SavedAlternativeHomepage';
import {
  readAllSavedWorkoutTemplates,
  saveExerciseAsWorkoutTemplate,
  WorkoutTemplate,
} from './components/WorkoutTemplatesPanel';
import {
  mergeCloudAndLocalWorkoutTemplates,
  registerCloudWorkoutTemplateIds,
} from './utils/workoutTemplatesSync';
import {
  mergeCloudAndLocalRunLogs,
  normalizeRunLogForPersistence,
  readStoredRunLogs,
  syncDeleteRunLogFromCloud,
  syncRenameRunLogInCloud,
  syncSaveRunLogToCloud,
  syncUpdateRunFootageInCloud,
  writeActiveRunSession,
  writeStoredRunLogs,
} from './utils/runLogsSync';
import {
  mergeCloudAndLocalCycleLogs,
  normalizeCycleLogForPersistence,
  readStoredCycleLogs,
  syncDeleteCycleLogFromCloud,
  syncSaveCycleLogToCloud,
  syncUpdateCycleFootageInCloud,
  syncUpdateCycleLogInCloud,
  writeActiveCycleSession,
  writeStoredCycleLogs,
} from './utils/cycleLogsSync';
import {
  deleteFootageBlobsForClips,
  normalizeSessionFootageClips,
} from './utils/sessionFootageStorage';
import {
  CallBusinessHoursConfig,
  DEFAULT_CALL_BUSINESS_HOURS,
  evaluateCallBusinessHours,
  loadCallBusinessHoursConfig,
  saveCallBusinessHoursConfig,
} from './utils/callBusinessHours';
import {
  addSlotToBespokeSchedule,
  BESPOKE_SCHEDULE_UPDATED_EVENT,
  loadBespokeSchedule,
  loadOneToOneAdminConfig,
  mergeOffersWithOneToOneAdminConfig,
  saveOneToOneAdminConfig,
} from './utils/oneToOneAvailability';
import {
  OneToOneAdminAvailabilityManager,
  OneToOneOfferDiaryAvailabilityPanel,
} from './components/OneToOneOfferDiaryAvailabilityPanel';
import { AuthModalInitialMode, UserAuthModal } from './components/UserAuthModal';
import {
  GuidedBookingFlowModal,
  GuidedBookingStep,
  PaymentMethodChoice,
} from './components/GuidedBookingFlowModal';
import { AdminVisitorAnalyticsPanel } from './components/AdminVisitorAnalyticsPanel';
import { AdminKeywordPlannerPanel } from './components/AdminKeywordPlannerPanel';
import { AdminSevenDayDiaryOverview } from './components/AdminSevenDayDiaryOverview';
import { AdminFooterSocialLinksManager } from './components/AdminFooterSocialLinksManager';
import { AdminBrandingThemePanel } from './components/AdminBrandingThemePanel';
import { AdminAccountsPanel } from './components/AdminAccountsPanel';
import {
  applyBrandingThemeToDocument,
  BRANDING_THEME_UPDATED_EVENT,
  BrandingThemeConfig,
  loadBrandingThemeConfig,
  resolveActiveBrandLogoUrl,
} from './utils/brandingThemeConfig';
import { AdminGmailAndCalendarConsole } from './components/AdminGmailAndCalendarConsole';
import { sendBookingConfirmationEmail } from './utils/bookingConfirmationEmail';
import {
  getRegisteredUserCookieInfo,
  REGISTERED_COOKIE_EVENT,
  RegisteredUserCookieInfo,
} from './utils/registeredUserCookie';
import {
  AnalyticsEventCategory,
  recordAnalyticsInteraction,
  recordVisitorPageDwellTick,
  resolveVisitorPublicIp,
} from './utils/visitorAnalytics';
import { FitnessTracker2Page } from './components/FitnessTracker2Page';
import { ClaimFree14DayAccessPopupModal } from './components/ClaimFree14DayAccessPopupModal';
import { MealTrackerProAccessPopupModal } from './components/MealTrackerProAccessPopupModal';
import { GoogleCloudSecurityAssurance } from './components/GoogleCloudSecurityAssurance';
import {
  ensureStandardSignup7DayTrialRecord,
  evaluateUserFitnessTracker2Access,
  FT2_ACCESS_UPDATED_EVENT,
} from './utils/fitnessTracker2Access';
import {
  loadSharedClientContactInfo,
  saveSharedClientContactInfo,
} from './utils/sharedClientContactInfo';
import {
  applyGoalAssumedWorkoutScheduleToStore,
  ClearedTestDataBackupSnapshot,
  ClientProfilePage,
  getMostRecentSundayIso,
  loadAllClientComprehensiveProfiles,
  parseWeeklySessionsToCount,
} from './components/ClientProfilePage';
import { AdminRoutineExercisesCatalogManager } from './components/ClientWorkoutRoutinePlannerTab';
import { AdminAutomatedPopupsManager } from './components/AdminAutomatedPopupsManager';
import { AdminWorkoutMasterPanel } from './components/AdminWorkoutMasterPanel';
import {
  AdminBadgesManager,
  CUSTOM_BADGES_UPDATED_EVENT,
  CustomBadgeDefinition,
  evaluateBadgeParameterForUser,
  getMergedBadgeCatalog,
  loadCustomAdminBadges,
  PARAMETER_TYPE_METADATA,
} from './components/AdminBadgesManager';
import { AdminUserAccessManager } from './components/AdminClientWorkoutsAndAccessPanels';
import {
  IntroductorySixSessionOfferModal,
  IntroSixSessionBookingSubmission,
} from './components/IntroductorySixSessionOfferModal';
import {
  AUTOMATED_POPUP_CONFIG_UPDATED_EVENT,
  AutomatedPopupGlobalConfig,
  AutomatedPopupId,
  canAutoTriggerPopup,
  loadAutomatedPopupConfig,
  PopupTargetPage,
  recordPopupImpression,
} from './utils/automatedPopupSettings';
import {
  fetchIntroOfferRedeemedStatusFromServer,
  isIntroOfferRedeemedLocally,
  loadIntroOfferRedeemedMapLocal,
  markIntroOfferRedeemedLocally,
  recordIntroOfferRedeemedOnServer,
} from './utils/introOfferStatus';

import {
  formatDateDdMmYyyy,
  formatDateTimeDdMmYyyy,
} from './utils/dateFormat';
import { UkDateInput } from './components/UkDateInput';

function formatGBP(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

function formatDateReadable(dateIso: string): string {
  return formatDateDdMmYyyy(dateIso);
}

const CATEGORY_LABELS: Record<OfferCategory, string> = {
  strength: 'Introduction to Barbell',
  duo: 'Introduction to Circuit Training',
  nutrition_group: 'Introduction to Strength and Conditioning (Upper body)',
  running_club: 'Introduction to Strength and Conditioning (Lower body)',
};

const COLLETT_LOGO_URL =
  '/assets/aistudio/JSC_Personal_Training_White_9852d599.png';
const COLLETT_DARK_LOGO_URL =
  '/assets/aistudio/JSC_Personal_Training_Black_1e5fa38c.png';

// Saved Alternative Homepage toggle — set to true to reinstate the Alternative Homepage anytime
export const ENABLE_SAVED_ALTERNATIVE_HOMEPAGE = false;

const WHATSAPP_SQUAD_GROUPS = [
  {
    id: 'main_club',
    title: 'Collett PT Main Community Group',
    subtitle: 'Daily studio updates, session availability, PB shoutouts & member chat',
    inviteUrl: 'https://chat.whatsapp.com/CollettPersonalTrainingClub',
  },
  {
    id: 'raunds_group',
    title: '10 Park Rd Raunds (£6/hr Group Squad)',
    subtitle: '6:30am & 7:00pm Mon–Fri workout announcements, station prep & lift partners',
    inviteUrl: 'https://chat.whatsapp.com/CollettRaunds6PoundSquad',
  },
  {
    id: 'parkrun_saturday',
    title: 'Saturday Irchester parkrun 5K Pacer Group',
    subtitle: '08:40 Saturday cafe start-line meetups, pace groups & post-run coffee',
    inviteUrl: 'https://chat.whatsapp.com/CollettIrchesterParkrunSquad',
  },
  {
    id: 'nutrition_macros',
    title: 'Weight Loss, Recipes & Macro Accountability Pod',
    subtitle: 'High-protein meal ideas, AI plate checks & weekly check-in support',
    inviteUrl: 'https://chat.whatsapp.com/CollettNutritionMacroPod',
  },
] as const;

const VISIT_PARKRUN_POPUP_KEY = 'collett_visit_parkrun_scroll_popup_v2';
let hasShownParkrunPopupInMemory = false;

function hasParkrunPopupOpenedThisVisit(): boolean {
  if (hasShownParkrunPopupInMemory) return true;
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(VISIT_PARKRUN_POPUP_KEY) === '1';
  } catch {
    return hasShownParkrunPopupInMemory;
  }
}

function markParkrunPopupOpenedThisVisit(): void {
  hasShownParkrunPopupInMemory = true;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(VISIT_PARKRUN_POPUP_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function normalizeOneToOneOffersTo25PerHour(rawOffers: TrainingOffer[]): TrainingOffer[] {
  return mergeOffersWithOneToOneAdminConfig(rawOffers);
}

export default function App() {
  // Ensure legacy deleted users and their cached data are purged once before state hydration
  purgeNonCoreUsersAndDataOnce();

  // Auth & Role State
  const [currentUser, setCurrentUser] = useState<User | null>(() =>
    getActiveVerifiedEmailSessionUser()
  );
  const [authReady, setAuthReady] = useState(false);
  const [isCustomAdminDoc, setIsCustomAdminDoc] = useState(false);
  const [showUserAuthModal, setShowUserAuthModal] = useState<boolean>(false);
  const [authModalInitialMode, setAuthModalInitialMode] =
    useState<AuthModalInitialMode>('signin');
  const [pendingEmailAuthAction, setPendingEmailAuthAction] =
    useState<DetectedEmailAuthAction | null>(null);
  const [cookieAuthInfo, setCookieAuthInfo] = useState<RegisteredUserCookieInfo>(() =>
    getRegisteredUserCookieInfo()
  );

  // Detect incoming email verification / password-reset links from system emails
  useEffect(() => {
    const detected = detectAuthEmailActionFromUrl();
    if (!detected) return;
    setPendingEmailAuthAction(detected);
    if (detected.type === 'complete_registration') {
      setAuthModalInitialMode('complete_registration');
      setShowUserAuthModal(true);
    } else if (detected.type === 'reset_password') {
      setAuthModalInitialMode('reset_password');
      setShowUserAuthModal(true);
    } else {
      setAuthModalInitialMode('signin');
      setShowUserAuthModal(true);
    }
  }, []);

  // Firestore Collections State (Hydrated from Persistent Local Cache for Studio Offline Access)
  const [offers, setOffers] = useState<TrainingOffer[]>(() =>
    normalizeOneToOneOffersTo25PerHour(
      readOfflineCache<TrainingOffer[]>(OFFLINE_CACHE_KEYS.OFFERS, SEED_OFFERS)
    )
  );
  const [slots, setSlots] = useState<DiarySlot[]>(() =>
    readOfflineCache<DiarySlot[]>(OFFLINE_CACHE_KEYS.SLOTS, SEED_SLOTS)
  );
  const [members, setMembers] = useState<MemberProfile[]>(() => {
    const cached = readOfflineCache<MemberProfile[]>(
      OFFLINE_CACHE_KEYS.MEMBERS,
      buildPrepopulatedMemberProfiles()
    );
    const byUid = new Map<string, MemberProfile>();
    for (const p of buildPrepopulatedMemberProfiles()) {
      if (!isAdminDeletedUser(p.uid, p.email)) byUid.set(p.uid, p);
    }
    for (const c of cached) {
      if (!isAdminDeletedUser(c.uid, c.email)) byUid.set(c.uid, c);
    }
    return Array.from(byUid.values());
  });
  const [bookings, setBookings] = useState<Booking[]>(() => {
    const cached = readOfflineCache<Booking[]>(
      OFFLINE_CACHE_KEYS.BOOKINGS,
      PREPOPULATED_TEST_BOOKINGS
    );
    const byId = new Map<string, Booking>();
    for (const b of PREPOPULATED_TEST_BOOKINGS) byId.set(b.id, b);
    for (const c of cached) byId.set(c.id, c);
    return Array.from(byId.values());
  });
  const [channelMessages, setChannelMessages] = useState<CommunityMessage[]>([]);
  const [sentDirectMessages, setSentDirectMessages] = useState<CommunityMessage[]>([]);
  const [receivedDirectMessages, setReceivedDirectMessages] = useState<CommunityMessage[]>([]);
  const [forumPosts, setForumPosts] = useState<ForumPost[]>(SEED_FORUM_POSTS);
  const [forumReplies, setForumReplies] = useState<ForumReply[]>([]);
  const [achievements, setAchievements] = useState<AchievementBadge[]>(() => {
    const cached = readOfflineCache<AchievementBadge[]>(
      'collett_local_achievements_v1',
      SEED_ACHIEVEMENTS
    );
    const byId = new Map<string, AchievementBadge>();
    for (const s of SEED_ACHIEVEMENTS) byId.set(s.id, s);
    for (const c of cached) byId.set(c.id, c);
    return Array.from(byId.values());
  });
  const [streakBadgeSyncTick, setStreakBadgeSyncTick] = useState<number>(0);
  const [socialHighlights, setSocialHighlights] =
    useState<SocialMediaHighlight[]>(SEED_SOCIAL_HIGHLIGHTS);
  const [freeEventRsvps, setFreeEventRsvps] = useState<FreeEventRsvp[]>(SEED_PARKRUN_RSVPS);
  const [loadingData, setLoadingData] = useState(false);

  // Studio Offline Persistence & Connectivity State
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [isUsingOfflineCache, setIsUsingOfflineCache] = useState<boolean>(false);
  const [hasPendingOfflineSync, setHasPendingOfflineSync] = useState<boolean>(false);

  // 5-Second Irchester Park Run Popup & Free Event Attendance Declaration State (Only once per visit)
  const [showParkrunPopup, setShowParkrunPopup] = useState<boolean>(false);
  const [hasTriggeredParkrunPopup, setHasTriggeredParkrunPopup] = useState<boolean>(() =>
    hasParkrunPopupOpenedThisVisit()
  );
  const [showFitnessHubQuickSheet, setShowFitnessHubQuickSheet] = useState<boolean>(false);
  const [selectedFreeEventId, setSelectedFreeEventId] = useState<string>(
    FREE_CLUB_EVENTS[0].eventId
  );
  const [selectedSaturdayDateIso, setSelectedSaturdayDateIso] = useState<string>(() =>
    getNextSaturdayDateIso(0)
  );
  const [selectedPaceGroup, setSelectedPaceGroup] =
    useState<ParkrunPaceGroup>('25m-28m Social Pace');
  const [bringingMateToParkrun, setBringingMateToParkrun] = useState<string>(
    'Running with the Collett PT Squad'
  );
  const [isSubmittingParkrunRsvp, setIsSubmittingParkrunRsvp] = useState<boolean>(false);

  // WhatsApp Community Group Modal State
  const [showWhatsAppModal, setShowWhatsAppModal] = useState<boolean>(false);
  const [selectedWhatsAppGroupId, setSelectedWhatsAppGroupId] = useState<string>(
    WHATSAPP_SQUAD_GROUPS[0].id
  );
  const [whatsAppMemberName, setWhatsAppMemberName] = useState<string>('');
  const [whatsAppPhone, setWhatsAppPhone] = useState<string>('');
  const [whatsAppJoinedConfirm, setWhatsAppJoinedConfirm] = useState<boolean>(false);
  const [whatsAppCopied, setWhatsAppCopied] = useState<boolean>(false);

  // Progressive Client & Goals Questionnaire Modal State
  const [showGoalsQuestionnaireModal, setShowGoalsQuestionnaireModal] = useState<boolean>(false);
  const [questionnaireInitialGoalId, setQuestionnaireInitialGoalId] = useState<
    string | undefined
  >(undefined);

  // Trainer Admin Call Business Hours State (controls "Call Me Now" button availability)
  const [callBusinessHours, setCallBusinessHours] = useState<CallBusinessHoursConfig>(() =>
    loadCallBusinessHoursConfig()
  );
  const [callHoursSavedNotice, setCallHoursSavedNotice] = useState<boolean>(false);

  const handleUpdateCallBusinessHours = (nextConfig: CallBusinessHoursConfig) => {
    setCallBusinessHours(nextConfig);
    saveCallBusinessHoursConfig(nextConfig);
  };

  const adminCallHoursEval = useMemo(
    () => evaluateCallBusinessHours(callBusinessHours),
    [callBusinessHours]
  );

  type AppPageKey =
    | 'home'
    | 'training-offers'
    | 'admin-accounts'
    | 'meal-photo-ai'
    | 'meal-tracker-pro'
    | 'fitness-tracker'
    | 'client-profile'
    | 'workout-schedule'
    | LegalPageKey;

  const resolvePageFromUrl = (): AppPageKey => {
    if (typeof window === 'undefined') return 'home';
    const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const hash = window.location.hash.toLowerCase();
    if (path === '/terms-and-conditions' || hash === '#terms-and-conditions') {
      return 'terms-and-conditions';
    }
    if (path === '/data-protection' || path === '/privacy-policy' || hash === '#data-protection') {
      return 'data-protection';
    }
    if (path === '/cookies-policy' || hash === '#cookies-policy') {
      return 'cookies-policy';
    }
    if (path === '/ai-meal-scanner' || hash === '#meal-photo-ai') {
      return 'meal-photo-ai';
    }
    if (path === '/ai-meal-planner' || hash === '#meal-tracker-pro') {
      return 'meal-tracker-pro';
    }
    if (path === '/fitness-tracker' || hash === '#fitness-tracker') {
      return 'fitness-tracker';
    }
    return 'home';
  };

  // UI Navigation & Filters — Initialise from path/hash so direct links & crawlers render the right page
  const [activePage, setActivePage] = useState<AppPageKey>(() => resolvePageFromUrl());
  const [forceOpenWeeklyPromptTrigger, setForceOpenWeeklyPromptTrigger] = useState<number>(0);
  const [dismissedSundayBannerIso, setDismissedSundayBannerIso] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [calendarSyncBookingId, setCalendarSyncBookingId] = useState<string | null>(null);
  const [currentTimeMs, setCurrentTimeMs] = useState<number>(() => Date.now());
  const fallbackSessionTargetMsRef = React.useRef<number>(Date.now() + 115 * 60 * 1000);
  const [bespokeScheduleVersion, setBespokeScheduleVersion] = useState<number>(0);
  const [dismissedTwoHourAlertIds, setDismissedTwoHourAlertIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('collett_dismissed_2hr_alerts_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [previewTwoHourAlert, setPreviewTwoHourAlert] = useState<boolean>(true);
  const [browserNotificationPermission, setBrowserNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [offerFilter, setOfferFilter] = useState<'all' | OfferCategory>('all');
  const [diaryCategoryFilter, setDiaryCategoryFilter] = useState<'all' | OfferCategory>('all');
  const [diaryDateFilter, setDiaryDateFilter] = useState<string>('all');
  const [showBookSlotChoiceModal, setShowBookSlotChoiceModal] = useState<boolean>(false);
  const [bookSlotModalInitialStep, setBookSlotModalInitialStep] =
    useState<GuidedBookingStep>('choice');
  const [diaryBookingSystemMode, setDiaryBookingSystemMode] =
    useState<BookingSystemMode>('1to1');
  const [openRaundsScheduleTrigger, setOpenRaundsScheduleTrigger] = useState<number>(0);
  // Calendar Diary State: Default 0 shows Future Weeks only (no past dates)
  const [calendarStartWeekOffset, setCalendarStartWeekOffset] = useState<number>(0);
  const [selectedCalendarDateIso, setSelectedCalendarDateIso] = useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return formatLocalIsoDate(tomorrow);
  });
  const [communityTab, setCommunityTab] = useState<'direct_messages' | 'forum' | 'channels'>(
    'forum'
  );
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [free7DayAccessWelcomeNotice, setFree7DayAccessWelcomeNotice] = useState<{
    displayName: string;
    email: string;
    expiresAtMs: number;
    daysRemaining: number;
    isFreshSignup: boolean;
  } | null>(null);

  // Booking & Secure Payment Modal State
  const [selectedSlotForBooking, setSelectedSlotForBooking] = useState<DiarySlot | null>(null);
  const [bookingType, setBookingType] = useState<BookingType>('individual');
  const [spotsToBook, setSpotsToBook] = useState<number>(1);
  const [selectedMateId, setSelectedMateId] = useState<string>('none');
  const [customMateName, setCustomMateName] = useState<string>('');
  const [cardholderName, setCardholderName] = useState<string>('');
  const [cardNumber, setCardNumber] = useState<string>('4532 •••• •••• 8841');
  const [cardExpiry, setCardExpiry] = useState<string>('08/29');
  const [cardCvc, setCardCvc] = useState<string>('842');
  const [sendMateInviteInChat, setSendMateInviteInChat] = useState<boolean>(true);
  const [shareBookingWithSquad, setShareBookingWithSquad] = useState<boolean>(true);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState<boolean>(false);
  const [confirmedModalBooking, setConfirmedModalBooking] = useState<{
    booking: Booking;
    slot: DiarySlot;
  } | null>(null);
  const [modalCalendarSyncState, setModalCalendarSyncState] = useState<{
    status: 'idle' | 'syncing' | 'synced' | 'error';
    htmlLink?: string;
    errorMessage?: string;
  }>({ status: 'idle' });

  // Direct Messaging & Client Search State
  const [memberSearchQuery, setMemberSearchQuery] = useState<string>('');
  const [memberGoalFilter, setMemberGoalFilter] = useState<'all' | MemberGoal>('all');
  const [memberSortBy, setMemberSortBy] = useState<'sessions_completed' | 'recent_activity'>(
    'sessions_completed'
  );
  const [selectedDmPartnerUid, setSelectedDmPartnerUid] = useState<string>('');
  const [dmText, setDmText] = useState<string>('');
  const [dmLinkedSlotId, setDmLinkedSlotId] = useState<string>('none');
  const [favoriteOfferId, setFavoriteOfferId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem('collett_favorite_offer_id_v1') || '';
    } catch {
      return '';
    }
  });
  const dmInputRef = React.useRef<HTMLInputElement | null>(null);

  // Club Channels State
  const [activeChannel, setActiveChannel] = useState<Exclude<MessageChannel, 'direct'>>('general');
  const [channelMessageText, setChannelMessageText] = useState<string>('');
  const [linkedSlotIdForMsg, setLinkedSlotIdForMsg] = useState<string>('none');

  // Community Forum & Informal Meetups State
  const [forumCategoryFilter, setForumCategoryFilter] = useState<'all' | ForumCategory>('all');
  const [newForumTitle, setNewForumTitle] = useState<string>('');
  const [newForumCategory, setNewForumCategory] = useState<ForumCategory>('Informal Meetup');
  const [newForumBody, setNewForumBody] = useState<string>('');
  const [newForumMeetupLocation, setNewForumMeetupLocation] = useState<string>('');
  const [newForumMeetupDate, setNewForumMeetupDate] = useState<string>('');
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [replyDraftByPostId, setReplyDraftByPostId] = useState<Record<string, string>>({});

  // Profile, Social Consent & Achievement Badges State
  const [editingProfile, setEditingProfile] = useState<boolean>(true);
  const [profileDisplayName, setProfileDisplayName] = useState<string>('');
  const [profileGoal, setProfileGoal] = useState<MemberGoal>('Strength Training');
  const [profileBio, setProfileBio] = useState<string>('');
  const [profileSocialConsent, setProfileSocialConsent] = useState<boolean>(false);
  const [profileSocialPlatform, setProfileSocialPlatform] = useState<SocialPlatform>('Instagram');
  const [profileSocialHandle, setProfileSocialHandle] = useState<string>('');

  // Track whether the registered user has cleared or overwritten the sample test data
  const TEST_DATA_CLEARED_STORAGE_KEY = 'collett_test_data_cleared_or_overwritten_v1';
  const [hasClearedTestData, setHasClearedTestData] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(TEST_DATA_CLEARED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  // User Profile: Daily Exercise Logger (Sets, Reps, Weights) + Meal Schedules & Progress Check-Ins State
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>(() => {
    const alreadyCleared =
      typeof window !== 'undefined' &&
      window.localStorage.getItem(TEST_DATA_CLEARED_STORAGE_KEY) === '1';
    if (alreadyCleared) {
      return readOfflineCache<WorkoutLog[]>(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, []);
    }
    const cached = readOfflineCache<WorkoutLog[]>(
      OFFLINE_CACHE_KEYS.WORKOUT_LOGS,
      [...PREPOPULATED_TEST_WORKOUTS, ...SEED_WORKOUT_LOGS]
    );
    const byId = new Map<string, WorkoutLog>();
    for (const w of PREPOPULATED_TEST_WORKOUTS) byId.set(w.id, w);
    for (const w of SEED_WORKOUT_LOGS) byId.set(w.id, w);
    for (const c of cached) byId.set(c.id, c);
    return Array.from(byId.values());
  });
  const [mealSchedules, setMealSchedules] = useState<MealScheduleEntry[]>(() => {
    const alreadyCleared =
      typeof window !== 'undefined' &&
      window.localStorage.getItem(TEST_DATA_CLEARED_STORAGE_KEY) === '1';
    if (alreadyCleared) {
      return readOfflineCache<MealScheduleEntry[]>(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, []);
    }
    const cached = readOfflineCache<MealScheduleEntry[]>(
      OFFLINE_CACHE_KEYS.MEAL_SCHEDULES,
      [...PREPOPULATED_TEST_MEALS, ...SEED_MEAL_SCHEDULES]
    );
    const byId = new Map<string, MealScheduleEntry>();
    for (const m of PREPOPULATED_TEST_MEALS) byId.set(m.id, m);
    for (const m of SEED_MEAL_SCHEDULES) byId.set(m.id, m);
    for (const c of cached) byId.set(c.id, c);
    return Array.from(byId.values());
  });
  const [focusedClientLogUid, setFocusedClientLogUid] = useState<string | null>(null);
  const [progressCheckins, setProgressCheckins] = useState<FitnessProgressEntry[]>(() => {
    const alreadyCleared =
      typeof window !== 'undefined' &&
      window.localStorage.getItem(TEST_DATA_CLEARED_STORAGE_KEY) === '1';
    return readOfflineCache<FitnessProgressEntry[]>(
      OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS,
      alreadyCleared ? [] : SEED_PROGRESS_CHECKINS
    );
  });

  const [runLogs, setRunLogs] = useState<RunLogEntry[]>(() => readStoredRunLogs());
  const [cycleLogs, setCycleLogs] = useState<CycleLogEntry[]>(() => readStoredCycleLogs());
  const [fitnessTrackerInitialView, setFitnessTrackerInitialView] = useState<
    'diary' | 'templates' | 'nutrient' | 'runs' | 'aerobic' | 'cycling_tracker' | 'cycling_analytics'
  >('diary');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Reset all Free AI Meal Scanner uses to 0 so everyone can try it 3 times again
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const resetEpochKey = 'jsc_free_ai_meal_global_reset_2026_11_08_v2';
      window.localStorage.removeItem('collett_free_ai_meal_tracker_tests_v1');
      window.localStorage.removeItem('jsc_unique_visitor_ai_meal_tries_map_v1');
      if (typeof document !== 'undefined') {
        document.cookie =
          'jsc_unique_visitor_ai_meal_tries_v1=0; max-age=0; path=/; SameSite=Lax';
      }
      if (window.localStorage.getItem(resetEpochKey) !== 'reset_applied') {
        window.localStorage.setItem('collett_free_ai_meal_tracker_tests_v2', '0');
        window.localStorage.setItem('jsc_unique_visitor_ai_meal_tries_map_v2', JSON.stringify({}));
        if (typeof document !== 'undefined') {
          document.cookie =
            'jsc_unique_visitor_ai_meal_tries_v2=0; max-age=31536000; path=/; SameSite=Lax';
        }
        window.localStorage.setItem(resetEpochKey, 'reset_applied');
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const CLEARED_TEST_DATA_7DAY_BACKUP_KEY = 'collett_cleared_test_data_7day_backup_v1';
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  const [clearedTestDataBackup, setClearedTestDataBackup] =
    useState<ClearedTestDataBackupSnapshot | null>(() => {
      if (typeof window === 'undefined') return null;
      try {
        const raw = window.localStorage.getItem(CLEARED_TEST_DATA_7DAY_BACKUP_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as ClearedTestDataBackupSnapshot;
        if (!parsed || typeof parsed.expiresAtMs !== 'number') return null;
        if (Date.now() >= parsed.expiresAtMs) {
          window.localStorage.removeItem(CLEARED_TEST_DATA_7DAY_BACKUP_KEY);
          return null;
        }
        return parsed;
      } catch {
        return null;
      }
    });

  const [showConfirmClearTestDataModal, setShowConfirmClearTestDataModal] =
    useState<boolean>(false);

  const executeClearOrOverwriteTestData = (
    reason: 'manual_button' | 'profile_completed',
    baselineEntry?: Omit<FitnessProgressEntry, 'id' | 'createdAt'>
  ) => {
    // Save a 7-day restorable backup snapshot before clearing so the user can reinstate within 7 days
    const nowMs = Date.now();
    const backupSnapshot: ClearedTestDataBackupSnapshot = {
      clearedAtIso: new Date(nowMs).toISOString(),
      clearedAtMs: nowMs,
      expiresAtMs: nowMs + SEVEN_DAYS_MS,
      workoutLogs: [...workoutLogs],
      mealSchedules: [...mealSchedules],
      progressCheckins: [...progressCheckins],
      bookings: [...bookings],
    };
    setClearedTestDataBackup(backupSnapshot);
    try {
      window.localStorage.setItem(
        CLEARED_TEST_DATA_7DAY_BACKUP_KEY,
        JSON.stringify(backupSnapshot)
      );
    } catch {
      // ignore storage quota errors
    }

    if (reason === 'manual_button') {
      // Complete blank-slate wipe across Fitness Tracker, Your Profile, and AI Meal Scanner
      setWorkoutLogs([]);
      writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, []);

      setMealSchedules([]);
      writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, []);

      setProgressCheckins([]);
      writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, []);

      if (!isTrainerAdmin) {
        setBookings([]);
        writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, []);
      }

      setRunLogs(writeStoredRunLogs([]));
      writeActiveRunSession(null);

      setCycleLogs(writeStoredCycleLogs([]));
      writeActiveCycleSession(null);

      const targetMemberUid = currentUser?.uid || 'collett_personal_user';
      setMembers((prev) => {
        const next = prev.map((m) =>
          m.uid === targetMemberUid || (!currentUser?.uid && prev[0]?.uid === m.uid)
            ? {
                ...m,
                bio: 'Unknown',
                coachPersonalNote: 'Unknown',
                specificGoalTarget: 'Unknown',
                latestPbSummary: 'Unknown',
                sessionsCompleted: 0,
                challengesCompleted: 0,
                personalBestsCount: 0,
                currentWeightKg: 0,
                targetWeightKg: 0,
                targetDailyCalories: 0,
                targetProteinGrams: 0,
                targetCarbsGrams: 0,
                targetFatGrams: 0,
              }
            : m
        );
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
        return next;
      });
      setProfileBio('Unknown');
      setHasRegisteredRunMealPlanner(false);

      resetAllUserFitnessTrackerDataToBlank(currentUser?.uid);
      setHasCompletedQuestionnaire(false);
    } else {
      const testWorkoutIds = new Set<string>([
        ...PREPOPULATED_TEST_WORKOUTS.map((w) => w.id),
        ...SEED_WORKOUT_LOGS.map((w) => w.id),
      ]);
      const testMealIds = new Set<string>([
        ...PREPOPULATED_TEST_MEALS.map((m) => m.id),
        ...SEED_MEAL_SCHEDULES.map((m) => m.id),
      ]);
      const testProgressIds = new Set<string>(SEED_PROGRESS_CHECKINS.map((p) => p.id));

      setWorkoutLogs((prev) => {
        const next = prev.filter(
          (w) =>
            !testWorkoutIds.has(w.id) &&
            !w.id.startsWith('seed_') &&
            !w.id.startsWith('test_')
        );
        writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
        return next;
      });

      setMealSchedules((prev) => {
        const next = prev.filter(
          (m) =>
            !testMealIds.has(m.id) &&
            !m.id.startsWith('seed_') &&
            !m.id.startsWith('test_')
        );
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, next);
        return next;
      });

      setProgressCheckins((prev) => {
        const filtered = prev.filter(
          (p) =>
            !testProgressIds.has(p.id) &&
            !p.id.startsWith('seed_') &&
            !p.id.startsWith('test_')
        );
        const next = baselineEntry
          ? [
              {
                ...baselineEntry,
                id: `prg_baseline_${Date.now()}`,
              },
              ...filtered,
            ]
          : filtered;
        writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, next);
        return next;
      });

      clearTestAiMealDataForUser(currentUser?.uid);
    }

    setHasClearedTestData(true);
    try {
      window.localStorage.setItem(TEST_DATA_CLEARED_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }

    setStatusBanner({
      type: 'success',
      message:
        reason === 'profile_completed'
          ? 'Client Profile saved! All sample test data (including AI Meal Scanner test data) has been overwritten with your personal baseline and goals (you can reinstate the cleared data for 7 days from your Client Profile).'
          : 'All test data — including Fitness Tracker, Your Profile (reset to 0 / Unknown), and all previously recorded AI Meal Scanner meals — has been completely removed. Complete your Questionnaire and log your own sessions to build your personalised data.',
    });
  };

  const handleClearOrOverwriteTestData = (
    reason: 'manual_button' | 'profile_completed',
    baselineEntry?: Omit<FitnessProgressEntry, 'id' | 'createdAt'>
  ) => {
    if (reason === 'manual_button') {
      setShowConfirmClearTestDataModal(true);
      return;
    }
    executeClearOrOverwriteTestData(reason, baselineEntry);
  };

  const handleReinstateClearedTestData = () => {
    if (!clearedTestDataBackup || Date.now() >= clearedTestDataBackup.expiresAtMs) {
      setStatusBanner({
        type: 'info',
        message: 'The 7-day reinstate window for cleared test data has expired.',
      });
      return;
    }

    setWorkoutLogs((prev) => {
      const byId = new Map<string, WorkoutLog>();
      for (const w of clearedTestDataBackup.workoutLogs) byId.set(w.id, w);
      for (const w of prev) byId.set(w.id, w);
      const next = Array.from(byId.values());
      writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
      return next;
    });

    setMealSchedules((prev) => {
      const byId = new Map<string, MealScheduleEntry>();
      for (const m of clearedTestDataBackup.mealSchedules) byId.set(m.id, m);
      for (const m of prev) byId.set(m.id, m);
      const next = Array.from(byId.values());
      writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, next);
      return next;
    });

    setProgressCheckins((prev) => {
      const byId = new Map<string, FitnessProgressEntry>();
      for (const p of clearedTestDataBackup.progressCheckins) byId.set(p.id, p);
      for (const p of prev) byId.set(p.id, p);
      const next = Array.from(byId.values());
      writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, next);
      return next;
    });

    if (
      Array.isArray(clearedTestDataBackup.bookings) &&
      clearedTestDataBackup.bookings.length > 0
    ) {
      setBookings((prev) => {
        const byId = new Map<string, Booking>();
        for (const b of clearedTestDataBackup.bookings) byId.set(b.id, b);
        for (const b of prev) byId.set(b.id, b);
        const next = Array.from(byId.values());
        writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
        return next;
      });
    }

    reinstateTestAiMealDataForUser(currentUser?.uid);
    setHasClearedTestData(false);
    setClearedTestDataBackup(null);
    try {
      window.localStorage.removeItem(TEST_DATA_CLEARED_STORAGE_KEY);
      window.localStorage.removeItem(CLEARED_TEST_DATA_7DAY_BACKUP_KEY);
    } catch {
      // ignore storage errors
    }

    setStatusBanner({
      type: 'success',
      message:
        'Cleared data reinstated! All previous workouts, AI Meal Scanner entries, and statistics have been restored within your 7-day recovery window.',
    });
  };

  const ensureAllCurrentTestDataForNewRegistration = (registeredUid?: string | null) => {
    activateFreshTestDataForNewlyRegisteredUser(registeredUid);
    setHasClearedTestData(false);
    setHasCompletedQuestionnaire(false);
    setHasRegisteredRunMealPlanner(false);
    try {
      window.localStorage.removeItem(TEST_DATA_CLEARED_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setWorkoutLogs((prev) => {
      const byId = new Map<string, WorkoutLog>();
      for (const w of PREPOPULATED_TEST_WORKOUTS) byId.set(w.id, w);
      for (const w of SEED_WORKOUT_LOGS) byId.set(w.id, w);
      for (const w of prev) byId.set(w.id, w);
      const next = Array.from(byId.values());
      writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
      return next;
    });
    setMealSchedules((prev) => {
      const byId = new Map<string, MealScheduleEntry>();
      for (const m of PREPOPULATED_TEST_MEALS) byId.set(m.id, m);
      for (const m of SEED_MEAL_SCHEDULES) byId.set(m.id, m);
      for (const m of prev) byId.set(m.id, m);
      const next = Array.from(byId.values());
      writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, next);
      return next;
    });
    setProgressCheckins((prev) => {
      const byId = new Map<string, FitnessProgressEntry>();
      for (const p of SEED_PROGRESS_CHECKINS) byId.set(p.id, p);
      for (const p of prev) byId.set(p.id, p);
      const next = Array.from(byId.values());
      writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, next);
      return next;
    });
  };

  const handleImportClientDataToApp = (payload: {
    mode: 'overwrite' | 'merge';
    targetClientUid: string;
    members?: MemberProfile[];
    offers?: TrainingOffer[];
    slots?: DiarySlot[];
    mealSchedules: MealScheduleEntry[];
    workoutLogs: WorkoutLog[];
    progressCheckins: FitnessProgressEntry[];
    bookings: Booking[];
    achievements?: AchievementBadge[];
    forumPosts?: ForumPost[];
    forumReplies?: ForumReply[];
    socialHighlights?: SocialMediaHighlight[];
    freeEventRsvps?: FreeEventRsvp[];
    memberProfile?: Partial<MemberProfile>;
    localStorageSnapshot?: Record<string, string>;
  }) => {
    const { mode } = payload;

    if (payload.localStorageSnapshot && typeof window !== 'undefined') {
      try {
        for (const [k, v] of Object.entries(payload.localStorageSnapshot)) {
          if (typeof v !== 'string') continue;
          if (mode === 'overwrite' || window.localStorage.getItem(k) === null) {
            window.localStorage.setItem(k, v);
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    if (Array.isArray(payload.members) && payload.members.length > 0) {
      setMembers((prev) => {
        if (mode === 'overwrite') {
          const next = payload.members!;
          writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
          return next;
        }
        const byUid = new Map<string, MemberProfile>();
        for (const m of prev) byUid.set(m.uid, m);
        for (const m of payload.members!) byUid.set(m.uid, m);
        const next = Array.from(byUid.values());
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
        return next;
      });
    }

    if (Array.isArray(payload.offers) && payload.offers.length > 0) {
      setOffers((prev) => {
        if (mode === 'overwrite') {
          const next = payload.offers!;
          writeOfflineCache(OFFLINE_CACHE_KEYS.OFFERS, next);
          return next;
        }
        const byId = new Map<string, TrainingOffer>();
        for (const o of prev) byId.set(o.id, o);
        for (const o of payload.offers!) byId.set(o.id, o);
        const next = Array.from(byId.values());
        writeOfflineCache(OFFLINE_CACHE_KEYS.OFFERS, next);
        return next;
      });
    }

    if (Array.isArray(payload.slots) && payload.slots.length > 0) {
      setSlots((prev) => {
        if (mode === 'overwrite') {
          const next = payload.slots!;
          writeOfflineCache(OFFLINE_CACHE_KEYS.SLOTS, next);
          return next;
        }
        const byId = new Map<string, DiarySlot>();
        for (const s of prev) byId.set(s.id, s);
        for (const s of payload.slots!) byId.set(s.id, s);
        const next = Array.from(byId.values());
        writeOfflineCache(OFFLINE_CACHE_KEYS.SLOTS, next);
        return next;
      });
    }

    setMealSchedules((prev) => {
      if (mode === 'overwrite') {
        const next = payload.mealSchedules;
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, next);
        return next;
      }
      const byId = new Map<string, MealScheduleEntry>();
      for (const m of prev) byId.set(m.id, m);
      for (const m of payload.mealSchedules) byId.set(m.id, m);
      const next = Array.from(byId.values());
      writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, next);
      return next;
    });

    setWorkoutLogs((prev) => {
      if (mode === 'overwrite') {
        const next = payload.workoutLogs;
        writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
        return next;
      }
      const byId = new Map<string, WorkoutLog>();
      for (const w of prev) byId.set(w.id, w);
      for (const w of payload.workoutLogs) byId.set(w.id, w);
      const next = Array.from(byId.values());
      writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
      return next;
    });

    setProgressCheckins((prev) => {
      if (mode === 'overwrite') {
        const next = payload.progressCheckins;
        writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, next);
        return next;
      }
      const byId = new Map<string, FitnessProgressEntry>();
      for (const p of prev) byId.set(p.id, p);
      for (const p of payload.progressCheckins) byId.set(p.id, p);
      const next = Array.from(byId.values());
      writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, next);
      return next;
    });

    if (Array.isArray(payload.bookings)) {
      setBookings((prev) => {
        if (mode === 'overwrite') {
          const next = payload.bookings;
          writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
          return next;
        }
        const byId = new Map<string, Booking>();
        for (const b of prev) byId.set(b.id, b);
        for (const b of payload.bookings) byId.set(b.id, b);
        const next = Array.from(byId.values());
        writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
        return next;
      });
    }

    if (Array.isArray(payload.achievements) && payload.achievements.length > 0) {
      setAchievements((prev) => {
        if (mode === 'overwrite') {
          const next = payload.achievements!;
          writeOfflineCache('collett_local_achievements_v1', next);
          return next;
        }
        const byId = new Map<string, AchievementBadge>();
        for (const a of prev) byId.set(a.id, a);
        for (const a of payload.achievements!) byId.set(a.id, a);
        const next = Array.from(byId.values());
        writeOfflineCache('collett_local_achievements_v1', next);
        return next;
      });
    }

    if (Array.isArray(payload.forumPosts) && payload.forumPosts.length > 0) {
      setForumPosts((prev) => {
        if (mode === 'overwrite') return payload.forumPosts!;
        const byId = new Map<string, ForumPost>();
        for (const f of prev) byId.set(f.id, f);
        for (const f of payload.forumPosts!) byId.set(f.id, f);
        return Array.from(byId.values());
      });
    }

    if (Array.isArray(payload.forumReplies) && payload.forumReplies.length > 0) {
      setForumReplies((prev) => {
        if (mode === 'overwrite') return payload.forumReplies!;
        const byId = new Map<string, ForumReply>();
        for (const r of prev) byId.set(r.id, r);
        for (const r of payload.forumReplies!) byId.set(r.id, r);
        return Array.from(byId.values());
      });
    }

    if (Array.isArray(payload.socialHighlights) && payload.socialHighlights.length > 0) {
      setSocialHighlights((prev) => {
        if (mode === 'overwrite') return payload.socialHighlights!;
        const byId = new Map<string, SocialMediaHighlight>();
        for (const s of prev) byId.set(s.id, s);
        for (const s of payload.socialHighlights!) byId.set(s.id, s);
        return Array.from(byId.values());
      });
    }

    if (Array.isArray(payload.freeEventRsvps) && payload.freeEventRsvps.length > 0) {
      setFreeEventRsvps((prev) => {
        if (mode === 'overwrite') return payload.freeEventRsvps!;
        const byId = new Map<string, FreeEventRsvp>();
        for (const r of prev) byId.set(r.id, r);
        for (const r of payload.freeEventRsvps!) byId.set(r.id, r);
        return Array.from(byId.values());
      });
    }
  };

  // ===========================================================================
  // ADMIN-ONLY FULL SYSTEM DATA EXPORT & IMPORT (OVERWRITE ALL OR MERGE DATA)
  // ===========================================================================
  const [showAdminSystemImportModal, setShowAdminSystemImportModal] = useState<boolean>(false);
  const [adminImportFileName, setAdminImportFileName] = useState<string>('');
  const [adminImportError, setAdminImportError] = useState<string | null>(null);
  const [adminImportStrategy, setAdminImportStrategy] = useState<'overwrite' | 'merge'>('overwrite');
  const [adminImportParsedPayload, setAdminImportParsedPayload] = useState<{
    exportedAtIso: string;
    counts: {
      members: number;
      clientProfiles: number;
      offers: number;
      slots: number;
      bookings: number;
      workouts: number;
      meals: number;
      checkins: number;
      localStorageKeys: number;
    };
    data: {
      members: MemberProfile[];
      allClientProfiles?: Record<string, unknown>;
      offers: TrainingOffer[];
      slots: DiarySlot[];
      bookings: Booking[];
      workoutLogs: WorkoutLog[];
      mealSchedules: MealScheduleEntry[];
      progressCheckins: FitnessProgressEntry[];
      achievements: AchievementBadge[];
      forumPosts: ForumPost[];
      forumReplies: ForumReply[];
      socialHighlights: SocialMediaHighlight[];
      freeEventRsvps: FreeEventRsvp[];
      localStorageSnapshot: Record<string, string>;
    };
  } | null>(null);

  const handleAdminExportAllSystemData = () => {
    const localStorageSnapshot: Record<string, string> = {};
    let parsedClientProfiles: Record<string, unknown> = {};
    if (typeof window !== 'undefined') {
      try {
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const key = window.localStorage.key(i);
          if (key) {
            const val = window.localStorage.getItem(key);
            if (val !== null) {
              localStorageSnapshot[key] = val;
            }
          }
        }
        const rawProfiles = window.localStorage.getItem('collett_comprehensive_client_profiles_v1');
        if (rawProfiles) {
          parsedClientProfiles = JSON.parse(rawProfiles);
        }
      } catch {
        // ignore storage errors
      }
    }

    const todayIso = formatLocalIsoDate(new Date());
    const backupPayload = {
      schemaVersion: 'jsc_full_system_data_backup_v2',
      exportedAtIso: new Date().toISOString(),
      exportedByAdminEmail: currentUser?.email || ADMIN_EMAIL,
      exportedClientUid: 'all_system_data',
      exportedClientName: 'JSC PT Full System Data Backup',
      counts: {
        members: members.length,
        clientProfiles: Object.keys(parsedClientProfiles).length || members.length,
        offers: offers.length,
        slots: slots.length,
        bookings: bookings.length,
        previousWorkouts: workoutLogs.length,
        meals: mealSchedules.length,
        statisticsCheckIns: progressCheckins.length,
        achievements: achievements.length,
        forumPosts: forumPosts.length,
        localStorageKeys: Object.keys(localStorageSnapshot).length,
      },
      data: {
        members,
        allClientProfiles: parsedClientProfiles,
        offers,
        slots,
        bookings,
        workoutLogs,
        mealSchedules,
        progressCheckins,
        achievements,
        forumPosts,
        forumReplies,
        socialHighlights,
        freeEventRsvps,
        localStorageSnapshot,
      },
    };

    const jsonString = JSON.stringify(backupPayload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `jsc-pt-full-system-backup-${formatDateDdMmYyyy(todayIso)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);

    setStatusBanner({
      type: 'success',
      message: `Admin Full System Backup Exported (${formatDateDdMmYyyy(todayIso)}): ${members.length} Members, ${bookings.length} Bookings, ${workoutLogs.length} Workouts, ${mealSchedules.length} Meals, ${progressCheckins.length} Check-Ins, ${offers.length} Offers, ${slots.length} Diary Slots, and ${Object.keys(localStorageSnapshot).length} System Settings saved!`,
    });
  };

  const handleAdminImportFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAdminImportFileName(file.name);
    setAdminImportError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const rawText = String(event.target?.result || '');
        const parsed = JSON.parse(rawText);
        if (!parsed || typeof parsed !== 'object') {
          setAdminImportError('Invalid JSON file. Please select a valid JSC PT system backup file.');
          setAdminImportParsedPayload(null);
          return;
        }
        const dataNode = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        const impMembers: MemberProfile[] = Array.isArray(dataNode.members) ? dataNode.members : [];
        const impProfiles: Record<string, unknown> | undefined =
          dataNode.allClientProfiles && typeof dataNode.allClientProfiles === 'object'
            ? dataNode.allClientProfiles
            : undefined;
        const impOffers: TrainingOffer[] = Array.isArray(dataNode.offers) ? dataNode.offers : [];
        const impSlots: DiarySlot[] = Array.isArray(dataNode.slots) ? dataNode.slots : [];
        const impBookings: Booking[] = Array.isArray(dataNode.bookings) ? dataNode.bookings : [];
        const impWorkouts: WorkoutLog[] = Array.isArray(dataNode.workoutLogs)
          ? dataNode.workoutLogs
          : [];
        const impMeals: MealScheduleEntry[] = Array.isArray(dataNode.mealSchedules)
          ? dataNode.mealSchedules
          : [];
        const impCheckins: FitnessProgressEntry[] = Array.isArray(dataNode.progressCheckins)
          ? dataNode.progressCheckins
          : [];
        const impAchievements: AchievementBadge[] = Array.isArray(dataNode.achievements)
          ? dataNode.achievements
          : [];
        const impForumPosts: ForumPost[] = Array.isArray(dataNode.forumPosts)
          ? dataNode.forumPosts
          : [];
        const impForumReplies: ForumReply[] = Array.isArray(dataNode.forumReplies)
          ? dataNode.forumReplies
          : [];
        const impHighlights: SocialMediaHighlight[] = Array.isArray(dataNode.socialHighlights)
          ? dataNode.socialHighlights
          : [];
        const impRsvps: FreeEventRsvp[] = Array.isArray(dataNode.freeEventRsvps)
          ? dataNode.freeEventRsvps
          : [];
        const impLocalStorage: Record<string, string> =
          dataNode.localStorageSnapshot && typeof dataNode.localStorageSnapshot === 'object'
            ? dataNode.localStorageSnapshot
            : {};

        setAdminImportParsedPayload({
          exportedAtIso: parsed.exportedAtIso || new Date().toISOString(),
          counts: {
            members: impMembers.length,
            clientProfiles: impProfiles ? Object.keys(impProfiles).length : impMembers.length,
            offers: impOffers.length,
            slots: impSlots.length,
            bookings: impBookings.length,
            workouts: impWorkouts.length,
            meals: impMeals.length,
            checkins: impCheckins.length,
            localStorageKeys: Object.keys(impLocalStorage).length,
          },
          data: {
            members: impMembers,
            allClientProfiles: impProfiles,
            offers: impOffers,
            slots: impSlots,
            bookings: impBookings,
            workoutLogs: impWorkouts,
            mealSchedules: impMeals,
            progressCheckins: impCheckins,
            achievements: impAchievements,
            forumPosts: impForumPosts,
            forumReplies: impForumReplies,
            socialHighlights: impHighlights,
            freeEventRsvps: impRsvps,
            localStorageSnapshot: impLocalStorage,
          },
        });
      } catch {
        setAdminImportError('Could not parse JSON backup file. Please choose a valid .json backup file.');
        setAdminImportParsedPayload(null);
      }
    };
    reader.readAsText(file);
  };

  const handleAdminConfirmSystemImport = () => {
    if (!adminImportParsedPayload) return;
    const { data } = adminImportParsedPayload;

    // Restore allClientProfiles in localStorage
    if (data.allClientProfiles && typeof window !== 'undefined') {
      try {
        if (adminImportStrategy === 'overwrite') {
          window.localStorage.setItem(
            'collett_comprehensive_client_profiles_v1',
            JSON.stringify(data.allClientProfiles)
          );
        } else {
          const existingRaw = window.localStorage.getItem(
            'collett_comprehensive_client_profiles_v1'
          );
          const existingMap = existingRaw ? JSON.parse(existingRaw) : {};
          const mergedMap = { ...existingMap, ...data.allClientProfiles };
          window.localStorage.setItem(
            'collett_comprehensive_client_profiles_v1',
            JSON.stringify(mergedMap)
          );
        }
      } catch {
        // ignore storage errors
      }
    }

    handleImportClientDataToApp({
      mode: adminImportStrategy,
      targetClientUid: 'all_system_data',
      members: data.members,
      offers: data.offers,
      slots: data.slots,
      bookings: data.bookings,
      workoutLogs: data.workoutLogs,
      mealSchedules: data.mealSchedules,
      progressCheckins: data.progressCheckins,
      achievements: data.achievements,
      forumPosts: data.forumPosts,
      forumReplies: data.forumReplies,
      socialHighlights: data.socialHighlights,
      freeEventRsvps: data.freeEventRsvps,
      localStorageSnapshot: data.localStorageSnapshot,
    });

    setShowAdminSystemImportModal(false);
    setAdminImportParsedPayload(null);
    setAdminImportFileName('');
    setStatusBanner({
      type: 'success',
      message: `Admin Full System Import Complete (${
        adminImportStrategy === 'overwrite' ? 'Overwrote All Data' : 'Merged Data'
      }): Restored ${data.members.length} Members, ${data.bookings.length} Bookings, ${
        data.workoutLogs.length
      } Workouts, ${data.mealSchedules.length} Meals, ${
        data.progressCheckins.length
      } Check-Ins, and ${Object.keys(data.localStorageSnapshot).length} System Settings!`,
    });
  };

  const handleRecordRoutineDayWorkoutLogs = async (payload: {
    day: string;
    dateIso: string;
    focusTitle: string;
    note: string;
    exercises: Array<{
      title: string;
      mappedCommonExercise: CommonExerciseName;
      sets: number;
      reps: number;
      weightKg: number;
      notes: string;
    }>;
  }) => {
    const validDateIso = payload.dateIso || new Date().toISOString().slice(0, 10);
    const activeUid = currentUser?.uid || 'client_personal_log';
    const activeName = (
      profileDisplayName ||
      currentUser?.displayName ||
      currentUser?.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const createdEntries: WorkoutLog[] = payload.exercises.map((item, idx) => {
      const safeSets = Math.max(1, Math.min(20, Math.round(Number(item.sets) || 3)));
      const safeReps = Math.max(1, Math.min(100, Math.round(Number(item.reps) || 10)));
      const safeWeight = Math.max(0, Math.min(500, Math.round((Number(item.weightKg) || 0) * 2) / 2));
      const totalVol = Math.round(safeSets * safeReps * safeWeight);
      const logId = sanitizeId(
        `wlog_routine_${activeUid.slice(0, 8)}_${validDateIso.replace(/-/g, '')}_${idx}_${Date.now()
          .toString()
          .slice(-5)}`
      );
      return {
        id: logId,
        userId: activeUid,
        userName: activeName,
        exerciseName: item.mappedCommonExercise || 'Barbell Back Squat',
        dateIso: validDateIso,
        sets: safeSets,
        reps: safeReps,
        weightKg: safeWeight,
        totalVolumeKg: totalVol,
        notes: (
          `${item.title}: ${item.notes || payload.note || `${payload.day} Planned Routine (${payload.focusTitle})`}`
        )
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
        sharedToSocialFeed: false,
        visibility: 'community',
      };
    });

    if (createdEntries.length === 0) return;

    setWorkoutLogs((prev) => {
      const next = [...createdEntries, ...prev];
      writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
      return next;
    });

    if (auth.currentUser) {
      try {
        const batch = writeBatch(db);
        for (const entry of createdEntries) {
          batch.set(doc(db, 'workoutLogs', entry.id), {
            userId: auth.currentUser.uid,
            userName: entry.userName,
            exerciseName: entry.exerciseName,
            dateIso: entry.dateIso,
            sets: entry.sets,
            reps: entry.reps,
            weightKg: entry.weightKg,
            totalVolumeKg: entry.totalVolumeKg,
            notes: entry.notes,
            sharedToSocialFeed: false,
            visibility: 'community',
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch {
        // Offline cache already updated
      }
    }

    setStatusBanner({
      type: 'success',
      message: `Saved & recorded ${payload.day}'s routine (${createdEntries.length} exercise${createdEntries.length === 1 ? '' : 's'}) for ${formatDateDdMmYyyy(validDateIso)} into your Workout Log history!`,
    });
  };
  const [workoutExercise, setWorkoutExercise] =
    useState<CommonExerciseName>('Barbell Back Squat');
  const [workoutDateIso, setWorkoutDateIso] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [workoutSets, setWorkoutSets] = useState<string>('4');
  const [workoutReps, setWorkoutReps] = useState<string>('8');
  const [workoutWeightKg, setWorkoutWeightKg] = useState<string>('100');
  const [workoutNotes, setWorkoutNotes] = useState<string>(
    'RPE 8 · Full depth controlled reps with squad spotter'
  );
  const [workoutShareToFeed, setWorkoutShareToFeed] = useState<boolean>(true);
  const [isSubmittingWorkoutLog, setIsSubmittingWorkoutLog] = useState<boolean>(false);
  const [selectedWorkoutLogIds, setSelectedWorkoutLogIds] = useState<string[]>([]);
  const [savedWorkoutTemplates, setSavedWorkoutTemplates] = useState<WorkoutTemplate[]>(() =>
    readAllSavedWorkoutTemplates()
  );
  const [activeProfileLoadedTemplateId, setActiveProfileLoadedTemplateId] = useState<string>(
    'tpl_collett_lower_strength'
  );
  const [profileTemplateSavedNotice, setProfileTemplateSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const syncTemplates = () => {
      setSavedWorkoutTemplates(readAllSavedWorkoutTemplates());
    };
    window.addEventListener('collett-workout-templates-updated', syncTemplates);
    window.addEventListener('storage', syncTemplates);
    return () => {
      window.removeEventListener('collett-workout-templates-updated', syncTemplates);
      window.removeEventListener('storage', syncTemplates);
    };
  }, []);

  // Achievement Badge & PB Logger State + Admin Custom Badges State
  const [selectedBadgeCodeToClaim, setSelectedBadgeCodeToClaim] =
    useState<BadgeCode>('heavy_lifter_pb');
  const [badgeCustomDetail, setBadgeCustomDetail] = useState<string>(
    '140kg Trap-Bar Deadlift PB (5 Reps)'
  );
  const [customAdminBadges, setCustomAdminBadges] = useState<CustomBadgeDefinition[]>(() =>
    loadCustomAdminBadges()
  );
  const [showSocialBadgesAdminDrawer, setShowSocialBadgesAdminDrawer] = useState<boolean>(true);
  const mergedBadgeCatalog = useMemo(
    () => getMergedBadgeCatalog(customAdminBadges),
    [customAdminBadges]
  );

  // Social Media Highlights & Trainer Multi-Network Publisher State
  const [socialHighlightType, setSocialHighlightType] =
    useState<SocialHighlightType>('Workout Highlight');
  const [socialCaption, setSocialCaption] = useState<string>('');
  const [socialWorkoutOrMealTag, setSocialWorkoutOrMealTag] = useState<string>('');
  const [adminNetworksSelected, setAdminNetworksSelected] = useState<{
    Instagram: boolean;
    TikTok: boolean;
    Strava: boolean;
    X: boolean;
  }>({
    Instagram: true,
    TikTok: true,
    Strava: true,
    X: true,
  });

  // Trainer Admin Console State
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  const [editOfferTitle, setEditOfferTitle] = useState<string>('');
  const [editOfferPriceGBP, setEditOfferPriceGBP] = useState<string>('');
  const [editOfferDuration, setEditOfferDuration] = useState<string>('');
  const [editOfferMaxPart, setEditOfferMaxPart] = useState<string>('');
  const [editOfferDescription, setEditOfferDescription] = useState<string>('');
  const [editOfferFormat, setEditOfferFormat] = useState<SessionFormat>('Small Group (Up to 8)');

  // New Offer Form State (Admin)
  const [newOfferTitle, setNewOfferTitle] = useState<string>('');
  const [newOfferCategory, setNewOfferCategory] = useState<OfferCategory>('strength');
  const [newOfferPriceGBP, setNewOfferPriceGBP] = useState<string>('25.00');
  const [newOfferDuration, setNewOfferDuration] = useState<string>('60');
  const [newOfferMaxPart, setNewOfferMaxPart] = useState<string>('1');
  const [newOfferFormat, setNewOfferFormat] = useState<SessionFormat>('1-on-1');
  const [newOfferDescription, setNewOfferDescription] = useState<string>('');

  // New Diary Availability Form State (Admin)
  const [newSlotOfferId, setNewSlotOfferId] = useState<string>('seed_offer_strength');
  const [newSlotDateIso, setNewSlotDateIso] = useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [newSlotStartTime, setNewSlotStartTime] = useState<string>('10:00');
  const [newSlotLocation, setNewSlotLocation] = useState<string>('Collett Studio — Main Floor');
  const [newSlotPriceGBP, setNewSlotPriceGBP] = useState<string>('');
  const [newSlotCapacity, setNewSlotCapacity] = useState<string>('');

  const userAccessTier = useMemo<UserAccessTier>(() => {
    if (!currentUser || !currentUser.emailVerified) return 'free';
    if (
      currentUser.email?.toLowerCase() === DEVELOPER_ADMIN_EMAIL.toLowerCase() ||
      currentUser.uid === 'collett_developer_admin_uid'
    ) {
      return 'developer';
    }
    if (
      currentUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
      isCustomAdminDoc
    ) {
      return 'admin';
    }
    const storedTier = getActiveUserAccessTier(currentUser);
    if (
      storedTier === 'developer' ||
      storedTier === 'admin' ||
      storedTier === 'paid' ||
      storedTier === 'paying_user'
    ) {
      return storedTier;
    }
    const hasPaidBooking = bookings.some(
      (b) =>
        b.status === 'confirmed' &&
        b.amountPaidPence > 0 &&
        (b.userId === currentUser.uid || b.partnerId === currentUser.uid)
    );
    return hasPaidBooking ? 'paid' : 'free';
  }, [currentUser, isCustomAdminDoc, bookings]);

  const isDeveloperUser = useMemo(() => {
    if (!currentUser || !currentUser.emailVerified) return false;
    return (
      userAccessTier === 'developer' ||
      currentUser.uid === 'collett_developer_admin_uid' ||
      currentUser.email?.toLowerCase() === DEVELOPER_ADMIN_EMAIL.toLowerCase()
    );
  }, [currentUser, userAccessTier]);

  const isTrainerAdmin = useMemo(() => {
    if (!currentUser || !currentUser.emailVerified) return false;
    return (
      userAccessTier === 'developer' ||
      userAccessTier === 'admin' ||
      currentUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
      currentUser.email?.toLowerCase() === DEVELOPER_ADMIN_EMAIL.toLowerCase() ||
      isCustomAdminDoc
    );
  }, [currentUser, userAccessTier, isCustomAdminDoc]);

  // Admin Dual-Role Toggle: By default, Admin opens in Admin-Only Mode (not a personal fitness/meal client).
  const ADMIN_ALSO_CLIENT_STORAGE_KEY = 'collett_admin_also_client_user_v1';
  const [isAdminAlsoClientUser, setIsAdminAlsoClientUser] = useState<boolean>(false);

  const handleToggleAdminAlsoClientUser = (nextValue: boolean) => {
    setIsAdminAlsoClientUser(nextValue);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(ADMIN_ALSO_CLIENT_STORAGE_KEY, nextValue ? 'true' : 'false');
      } catch {
        // ignore storage errors
      }
    }
    if (!nextValue && !isDeveloperUser) {
      setActivePage('training-offers');
      setActiveAnalyticsSectionKey('admin');
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '#admin');
      }
    }
    setStatusBanner(null);
  };

  const isPureAdminOnly = isTrainerAdmin && !isDeveloperUser && !isAdminAlsoClientUser;

  const [adminConsoleTab, setAdminConsoleTab] = useState<
    | 'diary_7day_overview'
    | 'gmail_calendar_sync'
    | 'workout_master'
    | 'user_access'
    | 'schedule_pricing'
    | 'call_social'
    | 'badges_manager'
    | 'automated_popups'
    | 'visitor_analytics'
    | 'keyword_planner'
  >('diary_7day_overview');
  const [selectedAdminClientUid, setSelectedAdminClientUid] = useState<string>('');
  const [activeAnalyticsSectionKey, setActiveAnalyticsSectionKey] = useState<string>('home');

  // Track Questionnaire completion and AI Meal Planner runs per user
  const [hasCompletedQuestionnaire, setHasCompletedQuestionnaire] = useState<boolean>(() =>
    hasUserCompletedQuestionnaire(currentUser?.uid)
  );
  const [hasRegisteredRunMealPlanner, setHasRegisteredRunMealPlanner] = useState<boolean>(() =>
    hasRegisteredUserRunAiMealPlanner(currentUser?.uid)
  );
  const [reopenGoalsQuestionnaireSaved, setReopenGoalsQuestionnaireSaved] =
    useState<boolean>(false);
  const [showFloatingQuestionnaireReminder, setShowFloatingQuestionnaireReminder] =
    useState<boolean>(false);
  const [questionnaireReminderSnoozed, setQuestionnaireReminderSnoozed] =
    useState<boolean>(false);

  useEffect(() => {
    const done = hasUserCompletedQuestionnaire(currentUser?.uid);
    setHasCompletedQuestionnaire(done);
    setHasRegisteredRunMealPlanner(hasRegisteredUserRunAiMealPlanner(currentUser?.uid));
    if (done) {
      setShowFloatingQuestionnaireReminder(false);
      setQuestionnaireReminderSnoozed(false);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncCompletion = () => {
      const done = hasUserCompletedQuestionnaire(currentUser?.uid);
      setHasCompletedQuestionnaire(done);
      setHasRegisteredRunMealPlanner(hasRegisteredUserRunAiMealPlanner(currentUser?.uid));
      if (done) {
        setShowFloatingQuestionnaireReminder(false);
        setQuestionnaireReminderSnoozed(false);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === USER_QUESTIONNAIRE_COMPLETED_STORAGE_KEY ||
        e.key === USER_AI_MEAL_PLANNER_RAN_STORAGE_KEY ||
        e.key === 'collett_client_goal_macro_profile_v1' ||
        e.key === 'collett_client_comprehensive_profiles_v1' ||
        (e.key && e.key.startsWith('jsc_ai_meal_tracker_pro_state_v1_'))
      ) {
        syncCompletion();
      }
    };
    const handleOpenDiscoveryEvent = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ reopenSaved?: boolean }>;
      setReopenGoalsQuestionnaireSaved(Boolean(customEvt?.detail?.reopenSaved));
      setShowFloatingQuestionnaireReminder(false);
      setShowGoalsQuestionnaireModal(true);
    };
    window.addEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncCompletion);
    window.addEventListener(USER_AI_MEAL_PLANNER_RAN_EVENT, syncCompletion);
    window.addEventListener('collett-goal-macro-profile-updated', syncCompletion);
    window.addEventListener('jsc-weekly-statistics-updated', syncCompletion);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('collett-open-goals-discovery-modal', handleOpenDiscoveryEvent);
    return () => {
      window.removeEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncCompletion);
      window.removeEventListener(USER_AI_MEAL_PLANNER_RAN_EVENT, syncCompletion);
      window.removeEventListener('collett-goal-macro-profile-updated', syncCompletion);
      window.removeEventListener('jsc-weekly-statistics-updated', syncCompletion);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('collett-open-goals-discovery-modal', handleOpenDiscoveryEvent);
    };
  }, [currentUser?.uid]);

  // Trigger floating Questionnaire reminder on initial arrival and whenever user navigates between pages/sections
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isTrainerAdmin || hasCompletedQuestionnaire || hasUserCompletedQuestionnaire(currentUser?.uid)) {
      setShowFloatingQuestionnaireReminder(false);
      return;
    }
    setQuestionnaireReminderSnoozed(false);
    const delayMs = activePage === 'home' && activeAnalyticsSectionKey === 'home' ? 2500 : 900;
    const timer = window.setTimeout(() => {
      if (!hasUserCompletedQuestionnaire(currentUser?.uid)) {
        setShowFloatingQuestionnaireReminder(true);
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [isTrainerAdmin, hasCompletedQuestionnaire, activePage, activeAnalyticsSectionKey, currentUser?.uid]);

  // If the user snoozes the floating reminder without completing their Questionnaire, keep reminding them every 45 seconds
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (
      isTrainerAdmin ||
      hasCompletedQuestionnaire ||
      hasUserCompletedQuestionnaire(currentUser?.uid) ||
      !questionnaireReminderSnoozed
    ) {
      return;
    }
    const recurTimer = window.setTimeout(() => {
      if (!hasUserCompletedQuestionnaire(currentUser?.uid)) {
        setQuestionnaireReminderSnoozed(false);
        setShowFloatingQuestionnaireReminder(true);
      }
    }, 45000);
    return () => window.clearTimeout(recurTimer);
  }, [isTrainerAdmin, hasCompletedQuestionnaire, questionnaireReminderSnoozed, currentUser?.uid]);

  // Admin users never use the client Booking System; Pure Admin-Only Mode removes Home, Basic AI Meal Scanner, and all personal client pages, opening directly on the Admin Console.
  const wasTrainerAdminRef = useRef<boolean>(isTrainerAdmin);
  useEffect(() => {
    if (!isTrainerAdmin) {
      if (wasTrainerAdminRef.current || activeAnalyticsSectionKey === 'admin') {
        wasTrainerAdminRef.current = false;
        setActivePage('home');
        setActiveAnalyticsSectionKey('home');
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', '#home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
      return;
    }
    const justBecameAdmin = !wasTrainerAdminRef.current;
    wasTrainerAdminRef.current = true;
    if (
      !isDeveloperUser &&
      !isAdminAlsoClientUser &&
      activePage === 'training-offers' &&
      (activeAnalyticsSectionKey === 'diary' || activeAnalyticsSectionKey === 'training-offers')
    ) {
      setActiveAnalyticsSectionKey('admin');
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '#admin');
      }
      return;
    }
    if (!isPureAdminOnly) return;
    setShowFitnessHubQuickSheet(false);
    if (
      (!justBecameAdmin && activePage === 'home') ||
      activePage === 'admin-accounts' ||
      activePage === 'terms-and-conditions' ||
      activePage === 'data-protection' ||
      activePage === 'cookies-policy' ||
      activePage === 'meal-photo-ai' ||
      activePage === 'meal-tracker-pro' ||
      activePage === 'fitness-tracker' ||
      activePage === 'client-profile'
    ) {
      return;
    }
    if (activePage !== 'training-offers' || activeAnalyticsSectionKey !== 'admin') {
      setActivePage('training-offers');
      setActiveAnalyticsSectionKey('admin');
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '#admin');
      }
    }
  }, [isTrainerAdmin, isPureAdminOnly, activePage, activeAnalyticsSectionKey]);
  const [diaryTopResetTrigger, setDiaryTopResetTrigger] = useState<number>(0);
  const [showSecondaryDiaryTools, setShowSecondaryDiaryTools] = useState<boolean>(false);
  const [showDiaryFreeAssessmentDrawer, setShowDiaryFreeAssessmentDrawer] =
    useState<boolean>(false);
  const [diaryConsultName, setDiaryConsultName] = useState<string>('');
  const [diaryConsultGoal, setDiaryConsultGoal] = useState<string>(
    'Lose Weight & Improve Nutrition'
  );
  const [diaryConsultPreferredTime, setDiaryConsultPreferredTime] =
    useState<string>('Evenings (5pm–8pm)');
  const [diaryConsultSubmitted, setDiaryConsultSubmitted] = useState<boolean>(false);

  // Track 14-Day Access updates & Registered Client status
  const [ft2AccessTick, setFt2AccessTick] = useState<number>(0);
  const [cookieConsentTick, setCookieConsentTick] = useState<number>(0);
  useEffect(() => {
    const onAccessUpdate = () => setFt2AccessTick((v) => v + 1);
    window.addEventListener(FT2_ACCESS_UPDATED_EVENT, onAccessUpdate);
    return () => window.removeEventListener(FT2_ACCESS_UPDATED_EVENT, onAccessUpdate);
  }, []);

  const isRegisteredClient = useMemo<boolean>(() => {
    if (
      !currentUser ||
      currentUser.uid === 'collett_free_user_uid' ||
      !currentUser.email ||
      currentUser.email.toLowerCase() === 'free.user@collettpt.co.uk'
    ) {
      return false;
    }
    return true;
  }, [currentUser, userAccessTier, ft2AccessTick]);

  useEffect(() => {
    if (
      !isRegisteredClient &&
      (activePage === 'client-profile' || activePage === 'workout-schedule')
    ) {
      setActivePage('home');
      setActiveAnalyticsSectionKey('home');
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '#home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, [isRegisteredClient, activePage]);

  // Claim Free 14-Day Access Popup State
  const [showClaim14DayAccessPopup, setShowClaim14DayAccessPopup] = useState<boolean>(false);
  const [showMealTrackerProAccessModal, setShowMealTrackerProAccessModal] =
    useState<boolean>(false);

  // Introductory Offer (Free 30 Min Consultation + 4 Hours 1-1 PT for £100) Popup & Redemption State
  const [showIntroSixSessionOfferPopup, setShowIntroSixSessionOfferPopup] =
    useState<boolean>(false);
  const [introOfferRedeemedByKey, setIntroOfferRedeemedByKey] = useState<Record<string, boolean>>(
    () => loadIntroOfferRedeemedMapLocal()
  );
  const [serverIntroOfferRedeemed, setServerIntroOfferRedeemed] = useState<boolean>(false);

  // Visitor & Client Free 30 Minute Consultation State & Booking Modal
  const FREE_CONSULTATION_UIDS_STORAGE_KEY = 'collett_free_consultation_booked_uids_v1';
  const [hasVisitorBookedFreeConsultation, setHasVisitorBookedFreeConsultation] =
    useState<boolean>(() => hasVisitorBookedFree30MinConsultation());
  const [bookedConsultationByUid, setBookedConsultationByUid] = useState<Record<string, boolean>>(
    () => {
      if (typeof window === 'undefined') return {};
      try {
        const raw = window.localStorage.getItem(FREE_CONSULTATION_UIDS_STORAGE_KEY);
        return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
      } catch {
        return {};
      }
    }
  );
  const [showBookingPageFreeConsultModal, setShowBookingPageFreeConsultModal] =
    useState<boolean>(false);
  const [bookingConsultTargetOption, setBookingConsultTargetOption] = useState<string | null>(
    null
  );
  const [bookingConsultName, setBookingConsultName] = useState<string>('');
  const [bookingConsultEmail, setBookingConsultEmail] = useState<string>('');
  const [bookingConsultPhone, setBookingConsultPhone] = useState<string>('');
  const [bookingConsultDay, setBookingConsultDay] = useState<string>('Tuesday');
  const [bookingConsultTimeWindow, setBookingConsultTimeWindow] = useState<string>(
    'Evening (17:00 – 20:00)'
  );
  const [bookingConsultGoal, setBookingConsultGoal] = useState<string>(
    'General Fitness & Conditioning'
  );
  const [bookingConsultNotes, setBookingConsultNotes] = useState<string>('');
  const [bookingConsultConfirmedRef, setBookingConsultConfirmedRef] = useState<string | null>(
    null
  );

  const markCurrentUserFreeConsultationBooked = (options?: {
    email?: string;
    confirmationMessage?: string;
  }) => {
    const normalizedExtraEmail = options?.email?.trim().toLowerCase() || '';
    const validExtraEmail =
      normalizedExtraEmail &&
      normalizedExtraEmail !== 'not provided' &&
      normalizedExtraEmail !== 'client@jscptperformance.co.uk' &&
      !normalizedExtraEmail.includes('booked via')
        ? normalizedExtraEmail
        : '';

    if (isRegisteredClient && currentUser?.uid) {
      const uid = currentUser.uid;
      const normalizedUserEmail = currentUser.email?.trim().toLowerCase() || '';
      setBookedConsultationByUid((prev) => {
        const next: Record<string, boolean> = { ...prev, [uid]: true };
        if (normalizedUserEmail) {
          next[normalizedUserEmail] = true;
        }
        if (validExtraEmail) {
          next[validExtraEmail] = true;
        }
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(FREE_CONSULTATION_UIDS_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          window.dispatchEvent(new CustomEvent(FREE_CONSULTATION_BOOKED_EVENT));
        }
        return next;
      });
    } else {
      if (validExtraEmail) {
        setBookedConsultationByUid((prev) => {
          const next: Record<string, boolean> = { ...prev, [validExtraEmail]: true };
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.setItem(FREE_CONSULTATION_UIDS_STORAGE_KEY, JSON.stringify(next));
            } catch {
              // ignore storage errors
            }
          }
          return next;
        });
      }
      markVisitorFree30MinConsultationBooked();
      setHasVisitorBookedFreeConsultation(true);
    }

    if (options?.confirmationMessage) {
      setStatusBanner({
        type: 'success',
        message: options.confirmationMessage,
      });
    }
  };

  const openFree30MinConsultationModal = (attemptedOptionTitle: string | null = null) => {
    const sharedContact = loadSharedClientContactInfo();
    const resolvedAccountName =
      isRegisteredClient && currentUser
        ? profileDisplayName ||
          currentUser.displayName ||
          currentUser.email?.split('@')[0] ||
          ''
        : '';
    const resolvedAccountEmail =
      isRegisteredClient && currentUser?.email ? currentUser.email : '';

    if (sharedContact.fullName) {
      setBookingConsultName(sharedContact.fullName);
    } else if (resolvedAccountName && !bookingConsultName.trim()) {
      setBookingConsultName(resolvedAccountName);
    }
    if (sharedContact.email) {
      setBookingConsultEmail(sharedContact.email);
    } else if (resolvedAccountEmail && !bookingConsultEmail.trim()) {
      setBookingConsultEmail(resolvedAccountEmail);
    }
    if (sharedContact.phone) {
      setBookingConsultPhone(sharedContact.phone);
    }
    setBookingConsultTargetOption(attemptedOptionTitle);
    setBookingConsultConfirmedRef(null);
    setShowBookingPageFreeConsultModal(true);
  };

  const [adminBookedConsultations, setAdminBookedConsultations] = useState<
    AdminCalendarConsultationBooking[]
  >(() => loadAdminBookedConsultationsLocal());
  const [serverMatchedAdminConsultBooking, setServerMatchedAdminConsultBooking] =
    useState<AdminCalendarConsultationBooking | null>(null);
  const [activeCalendarBookAlertId, setActiveCalendarBookAlertId] = useState<string | null>(null);
  const [alertCalendarDateIso, setAlertCalendarDateIso] = useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return formatLocalIsoDate(tomorrow);
  });
  const [alertCalendarStartTime, setAlertCalendarStartTime] = useState<string>('10:00');
  const [alertCalendarLocation, setAlertCalendarLocation] = useState<string>(
    '10 Park Road, Raunds, Wellingborough NN9 6JL'
  );
  const [alertCalendarSaving, setAlertCalendarSaving] = useState<boolean>(false);

  useEffect(() => {
    const syncConsultBookedState = () => {
      setHasVisitorBookedFreeConsultation(hasVisitorBookedFree30MinConsultation());
      setAdminBookedConsultations(loadAdminBookedConsultationsLocal());
      if (typeof window !== 'undefined') {
        try {
          const raw = window.localStorage.getItem(FREE_CONSULTATION_UIDS_STORAGE_KEY);
          if (raw) {
            setBookedConsultationByUid(JSON.parse(raw) as Record<string, boolean>);
          }
        } catch {
          // ignore storage errors
        }
      }
    };
    window.addEventListener(FREE_CONSULTATION_BOOKED_EVENT, syncConsultBookedState);
    window.addEventListener(ADMIN_CALENDAR_CONSULTATIONS_UPDATED_EVENT, syncConsultBookedState);
    window.addEventListener('storage', syncConsultBookedState);
    return () => {
      window.removeEventListener(FREE_CONSULTATION_BOOKED_EVENT, syncConsultBookedState);
      window.removeEventListener(
        ADMIN_CALENDAR_CONSULTATIONS_UPDATED_EVENT,
        syncConsultBookedState
      );
      window.removeEventListener('storage', syncConsultBookedState);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const syncServerCalendarStatus = async () => {
      if (isTrainerAdmin) {
        const allServerRecords = await fetchAllAdminBookedConsultationsFromServer();
        if (!cancelled && allServerRecords) {
          setAdminBookedConsultations(allServerRecords);
        }
      }
      const matched = await fetchCurrentUserConsultationCalendarStatus({
        uid: currentUser?.uid,
        email: currentUser?.email,
        clientName: profileDisplayName || currentUser?.displayName,
        isRegisteredClient,
      });
      if (!cancelled) {
        setServerMatchedAdminConsultBooking(matched);
      }
    };
    void syncServerCalendarStatus();
    return () => {
      cancelled = true;
    };
  }, [
    isTrainerAdmin,
    isRegisteredClient,
    currentUser?.uid,
    currentUser?.email,
    currentUser?.displayName,
    profileDisplayName,
    hasVisitorBookedFreeConsultation,
    bookedConsultationByUid,
  ]);

  // Track per-user and per-visitor the date (YYYY-MM-DD) they first booked a paid training session
  const PAID_BOOKING_COMPLETED_UIDS_STORAGE_KEY = 'collett_completed_paid_booking_uids_v3';
  const PAID_BOOKING_DATES_STORAGE_KEY = 'collett_paid_booking_first_date_v4';
  const [paidBookedByUid, setPaidBookedByUid] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      window.localStorage.removeItem('collett_has_booked_paid_session_forever_v1');
      window.localStorage.removeItem('collett_paid_session_booked_uids_v2');
      const raw = window.localStorage.getItem(PAID_BOOKING_COMPLETED_UIDS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const [paidBookingDatesByKey, setPaidBookingDatesByKey] = useState<Record<string, string>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(PAID_BOOKING_DATES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });

  const markPaidSessionBookedForever = (extraEmail?: string) => {
    const todayDateIso = formatLocalIsoDate(new Date());
    const activeUid = currentUser?.uid;
    const activeEmail = currentUser?.email?.trim().toLowerCase();
    const cleanedExtraEmail =
      extraEmail &&
      extraEmail.trim().toLowerCase() !== 'not provided' &&
      extraEmail.trim().toLowerCase() !== 'client@jscptperformance.co.uk' &&
      !extraEmail.trim().toLowerCase().includes('booked via')
        ? extraEmail.trim().toLowerCase()
        : '';

    setPaidBookingDatesByKey((prev) => {
      const next = { ...prev };
      if (activeUid && isRegisteredClient) {
        if (!next[activeUid]) next[activeUid] = todayDateIso;
      } else {
        if (!next['visitor_browser']) next['visitor_browser'] = todayDateIso;
      }
      if (activeEmail && isRegisteredClient) {
        if (!next[activeEmail]) next[activeEmail] = todayDateIso;
      }
      if (cleanedExtraEmail && !next[cleanedExtraEmail]) {
        next[cleanedExtraEmail] = todayDateIso;
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(PAID_BOOKING_DATES_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });

    const keyToMark = isRegisteredClient && activeUid ? activeUid : 'visitor_browser';
    setPaidBookedByUid((prev) => {
      const next: Record<string, boolean> = { ...prev, [keyToMark]: true };
      if (cleanedExtraEmail) {
        next[cleanedExtraEmail] = true;
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            PAID_BOOKING_COMPLETED_UIDS_STORAGE_KEY,
            JSON.stringify(next)
          );
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
  };

  const markCurrentUserIntroOfferBooked = (options?: {
    email?: string;
    clientName?: string;
    paymentChoice?: 'full' | 'deposit';
  }) => {
    setIntroOfferRedeemedByKey((prev) =>
      markIntroOfferRedeemedLocally(prev, {
        uid: currentUser?.uid,
        email: currentUser?.email,
        extraEmail: options?.email,
        isRegisteredClient,
      })
    );
    setServerIntroOfferRedeemed(true);
    void recordIntroOfferRedeemedOnServer({
      clientUid: isRegisteredClient ? currentUser?.uid : undefined,
      clientEmail: options?.email || (isRegisteredClient ? currentUser?.email || undefined : undefined),
      clientName: options?.clientName || profileDisplayName || currentUser?.displayName || undefined,
      paymentChoice: options?.paymentChoice || 'full',
    });
  };

  useEffect(() => {
    let cancelled = false;
    setServerIntroOfferRedeemed(false);
    void fetchIntroOfferRedeemedStatusFromServer({
      uid: currentUser?.uid,
      email: currentUser?.email,
      isRegisteredClient,
    }).then((redeemed) => {
      if (!cancelled && redeemed) {
        setServerIntroOfferRedeemed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isRegisteredClient, currentUser?.uid, currentUser?.email]);

  const handleTogglePaidBookedForUid = (targetUid: string, nextBooked: boolean) => {
    if (!targetUid) return;
    const todayDateIso = formatLocalIsoDate(new Date());
    setPaidBookingDatesByKey((prev) => {
      const next = { ...prev };
      if (nextBooked) {
        next[targetUid] = next[targetUid] || todayDateIso;
      } else {
        delete next[targetUid];
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(PAID_BOOKING_DATES_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
    setPaidBookedByUid((prev) => {
      const next = { ...prev };
      if (nextBooked) {
        next[targetUid] = true;
      } else {
        delete next[targetUid];
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            PAID_BOOKING_COMPLETED_UIDS_STORAGE_KEY,
            JSON.stringify(next)
          );
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
  };

  // Evaluate whether the current visitor or client has booked any paid training sessions to date.
  // Once a user books any paid session, hide the New Introductory Offer banner from the date they make the booking and keep it hidden from then on in.
  const hasUserBookedPaidSession = useMemo<boolean>(() => {
    const todayDateIso = formatLocalIsoDate(new Date());
    const activeUid = currentUser?.uid || '';
    const activeEmail = currentUser?.email?.trim().toLowerCase() || '';

    if (!isRegisteredClient) {
      const visitorBookedDate = paidBookingDatesByKey['visitor_browser'];
      if (visitorBookedDate && todayDateIso >= visitorBookedDate) {
        return true;
      }
      if (paidBookedByUid['visitor_browser']) {
        return true;
      }
      return bookings.some(
        (b) =>
          b.status === 'confirmed' &&
          (b.amountPaidPence ?? 0) > 0 &&
          (b.id.startsWith('bk_intro_') ||
            b.id.startsWith('bk_intro6_') ||
            b.id.startsWith('bk_guided_') ||
            b.id.startsWith('bk3_')) &&
          (b.userId === 'guest_intro_package_client' ||
            b.userId === 'free_user_client' ||
            b.userId === 'collett_free_user_uid')
      );
    }

    if (activeUid && paidBookedByUid[activeUid]) {
      return true;
    }
    if (activeEmail && paidBookedByUid[activeEmail]) {
      return true;
    }
    const recordedUidDate = activeUid ? paidBookingDatesByKey[activeUid] : undefined;
    if (recordedUidDate && todayDateIso >= recordedUidDate) {
      return true;
    }
    const recordedEmailDate = activeEmail ? paidBookingDatesByKey[activeEmail] : undefined;
    if (recordedEmailDate && todayDateIso >= recordedEmailDate) {
      return true;
    }

    // Also check if this registered client has any confirmed paid booking in the bookings list
    const hasConfirmedPaidBookingInRecords = bookings.some((b) => {
      if (b.status !== 'confirmed' || (b.amountPaidPence ?? 0) <= 0) return false;
      if (activeUid && (b.userId === activeUid || b.partnerId === activeUid)) {
        return true;
      }
      return false;
    });

    return hasConfirmedPaidBookingInRecords;
  }, [isRegisteredClient, currentUser, paidBookedByUid, paidBookingDatesByKey, bookings]);

  // Evaluate whether the current visitor or client has already taken advantage of the £100 Intro Offer
  // (Free 30 Min Consultation + 4 Hours 1-1 PT). Once redeemed, permanently remove this offer from their journey.
  const hasCurrentUserBookedIntroOffer = useMemo<boolean>(() => {
    if (serverIntroOfferRedeemed) return true;
    if (
      isIntroOfferRedeemedLocally(introOfferRedeemedByKey, {
        uid: currentUser?.uid,
        email: currentUser?.email,
        isRegisteredClient,
      })
    ) {
      return true;
    }

    const activeUid = currentUser?.uid || '';
    return bookings.some((b) => {
      if (b.status !== 'confirmed') return false;
      const isIntroOfferRecord =
        b.id.startsWith('bk_intro_') ||
        b.id.startsWith('bk_intro6_') ||
        (b.partnerName || '').toLowerCase().includes('intro offer:');
      if (!isIntroOfferRecord) return false;
      if (isRegisteredClient) {
        return Boolean(activeUid && (b.userId === activeUid || b.partnerId === activeUid));
      }
      return (
        b.userId === 'guest_intro_package_client' ||
        b.userId === 'free_user_client' ||
        b.userId === 'collett_free_user_uid'
      );
    });
  }, [
    serverIntroOfferRedeemed,
    introOfferRedeemedByKey,
    currentUser?.uid,
    currentUser?.email,
    isRegisteredClient,
    bookings,
  ]);

  // Evaluate whether the current client or visitor has booked ANY training session (paid or complimentary).
  // Used to show "Book a 30 Minute Free Consultation" to all new users & clients with 0 booked sessions,
  // and immediately stop showing it once the client books any session.
  const hasClientBookedAnySession = useMemo<boolean>(() => {
    if (hasUserBookedPaidSession) return true;
    const activeUid = currentUser?.uid || '';
    if (!isRegisteredClient) {
      return bookings.some(
        (b) =>
          b.status === 'confirmed' &&
          (b.userId === 'free_user_client' || b.userId === 'collett_free_user_uid')
      );
    }
    if (!activeUid) return false;
    return bookings.some(
      (b) => b.status === 'confirmed' && (b.userId === activeUid || b.partnerId === activeUid)
    );
  }, [hasUserBookedPaidSession, isRegisteredClient, currentUser, bookings]);

  const hasCurrentUserBookedFreeConsultation = useMemo<boolean>(() => {
    if (isRegisteredClient && currentUser?.uid) {
      const normalizedEmail = currentUser.email?.trim().toLowerCase() || '';
      return Boolean(
        bookedConsultationByUid[currentUser.uid] ||
          (normalizedEmail && bookedConsultationByUid[normalizedEmail])
      );
    }
    return hasVisitorBookedFreeConsultation;
  }, [isRegisteredClient, currentUser, bookedConsultationByUid, hasVisitorBookedFreeConsultation]);

  const currentUserAdminBookedConsultation = useMemo<AdminCalendarConsultationBooking | null>(() => {
    const matchedLocal = findMatchingAdminBookedConsultation(adminBookedConsultations, {
      uid: currentUser?.uid,
      email: currentUser?.email,
      clientName: profileDisplayName || currentUser?.displayName,
      isRegisteredClient,
    });
    if (matchedLocal) return matchedLocal;
    if (serverMatchedAdminConsultBooking) return serverMatchedAdminConsultBooking;

    // Also check if Admin recorded a confirmed consultation directly in the bookings calendar
    const activeUid = isRegisteredClient ? currentUser?.uid || '' : '';
    const activeName = (profileDisplayName || currentUser?.displayName || '').trim().toLowerCase();
    const matchedDiaryBooking = bookings.find((b) => {
      if (b.status !== 'confirmed') return false;
      const isAdminBookedConsult =
        b.id.startsWith('bk_admin_consult_') ||
        (b.id.startsWith('bk_admin_') && b.offerTitle.toLowerCase().includes('consultation'));
      if (!isAdminBookedConsult) return false;
      if (activeUid && (b.userId === activeUid || b.partnerId === activeUid)) return true;
      if (activeName && b.userName.trim().toLowerCase() === activeName) return true;
      return false;
    });
    if (matchedDiaryBooking) {
      return {
        id: matchedDiaryBooking.id,
        clientUid: matchedDiaryBooking.userId,
        clientName: matchedDiaryBooking.userName,
        dateIso: matchedDiaryBooking.dateIso,
        startTime: matchedDiaryBooking.startTime,
        location: '10 Park Road, Raunds, Wellingborough NN9 6JL',
        bookedAtIso: new Date().toISOString(),
      };
    }
    return null;
  }, [
    adminBookedConsultations,
    serverMatchedAdminConsultBooking,
    bookings,
    currentUser?.uid,
    currentUser?.email,
    currentUser?.displayName,
    profileDisplayName,
    isRegisteredClient,
  ]);

  const hasAdminBookedCurrentUserConsultationInCalendar = Boolean(
    currentUserAdminBookedConsultation
  );

  // Keep the "Your 30 Minute Free Consultation Is Confirmed" notice showing until Admin books the session in the calendar
  // (or if the client already locked in their consultation date via the £100 Introductory Offer)
  const shouldShowPendingConsultationConfirmationNotice =
    !isPureAdminOnly &&
    hasCurrentUserBookedFreeConsultation &&
    !hasCurrentUserBookedIntroOffer &&
    !hasAdminBookedCurrentUserConsultationInCalendar;

  const shouldShowFree30MinConsultation =
    !isPureAdminOnly && !hasClientBookedAnySession && !hasCurrentUserBookedIntroOffer;

  const handleAdminBookConsultationInCalendar = async (payload: {
    clientName: string;
    clientEmail?: string;
    clientUid?: string;
    dateIso: string;
    startTime: string;
    location?: string;
    notes?: string;
    alertId?: string;
  }) => {
    const cleanName = payload.clientName.trim() || 'Client';
    const cleanEmail = (payload.clientEmail || '').trim();
    const normalizedEmail = cleanEmail.toLowerCase();

    const matchedMember = members.find((m) => {
      if (payload.clientUid && (m.uid === payload.clientUid || m.id === payload.clientUid)) {
        return true;
      }
      const mEmail =
        'email' in m ? String((m as { email?: string }).email || '').trim().toLowerCase() : '';
      if (normalizedEmail && mEmail && mEmail === normalizedEmail) return true;
      if (m.displayName && m.displayName.trim().toLowerCase() === cleanName.toLowerCase()) {
        return true;
      }
      return false;
    });

    const resolvedUid = payload.clientUid || matchedMember?.uid || matchedMember?.id || undefined;
    const resolvedLocation =
      (payload.location || '').trim() || '10 Park Road, Raunds, Wellingborough NN9 6JL';

    // 1. Add the consultation directly into the studio calendar bookings list
    const bookingId = `bk_admin_consult_${Date.now()}`;
    const newCalendarBooking: Booking = {
      id: bookingId,
      slotId: `slot_admin_consult_${Date.now()}`,
      offerTitle: 'Free 30 Minute Personal Training Consultation',
      dateIso: payload.dateIso,
      startTime: payload.startTime,
      userId: resolvedUid || `visitor_consult_${Date.now()}`,
      userName: cleanName,
      bookingType: 'individual',
      spotsBooked: 1,
      partnerId: 'none',
      partnerName: payload.notes?.trim() || 'Confirmed by Admin in Studio Calendar',
      amountPaidPence: 0,
      paymentRef: `CONSULT-CAL-${Date.now().toString().slice(-5)}`,
      status: 'confirmed',
      sharedWithCommunity: false,
      visibility: 'community',
    };

    setBookings((prev) => {
      const next = [newCalendarBooking, ...prev];
      writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
      return next;
    });

    // 2. Persist calendar confirmation locally and on the server so the client's 24-hour pending notice clears
    const savedRecord = await recordAdminBookedConsultationOnServer({
      clientUid: resolvedUid,
      clientEmail: cleanEmail || undefined,
      clientName: cleanName,
      dateIso: payload.dateIso,
      startTime: payload.startTime,
      location: resolvedLocation,
      notes: payload.notes,
      alertId: payload.alertId,
      bookedByAdminEmail: currentUser?.email || ADMIN_EMAIL,
    });
    setAdminBookedConsultations(loadAdminBookedConsultationsLocal());

    // 3. Mark associated lead alert as reviewed if triggered from Lead Alerts
    if (payload.alertId) {
      setAdminPotentialUserAlerts((prev) => {
        const updated = prev.map((a) =>
          a.id === payload.alertId ? { ...a, status: 'reviewed' as const } : a
        );
        persistPotentialUserAlerts(updated);
        return updated;
      });
      setActiveCalendarBookAlertId(null);
    }

    // 4. Email confirmation with the actual confirmed day & time if client email is valid
    if (
      cleanEmail &&
      cleanEmail.includes('@') &&
      !normalizedEmail.includes('not provided') &&
      !normalizedEmail.includes('booked via')
    ) {
      void sendBookingConfirmationEmail({
        bookingReference: newCalendarBooking.paymentRef,
        clientName: cleanName,
        clientEmail: cleanEmail,
        sessionTitle: 'Free 30 Minute Personal Training Consultation (Calendar Confirmed)',
        sessionCategory: 'Free 30 Minute Consultation',
        sessionDatesAndTimes: [
          `${formatDateDdMmYyyy(payload.dateIso)} · ${payload.startTime} (30 Mins)`,
        ],
        location: resolvedLocation,
        spotsBooked: 1,
        amountPaidGbp: 0,
        paymentReference: newCalendarBooking.paymentRef,
        paymentStatus: 'Confirmed in Studio Calendar (Complimentary)',
      });
    }

    setStatusBanner({
      type: 'success',
      message: `Booked ${cleanName}'s Free 30 Minute Consultation in the calendar for ${formatDateDdMmYyyy(savedRecord.dateIso)} at ${savedRecord.startTime}. Their pending 24-hour confirmation notice has now been cleared.`,
    });
  };

  // Evaluate whether the current user has booked any sessions within 24 hours of registering (or at all)
  const { hasBookedWithin24HoursOfRegistration, registeredHoursAgo } = useMemo(() => {
    if (hasUserBookedPaidSession) {
      return {
        hasBookedWithin24HoursOfRegistration: true,
        registeredHoursAgo: 0,
      };
    }
    const activeUid = currentUser?.uid || '';
    const hasPersonalBooking = bookings.some((b) => {
      if (b.status !== 'confirmed') return false;
      if (!isRegisteredClient || !activeUid) return false;
      return b.userId === activeUid || b.partnerId === activeUid;
    });

    if (!isRegisteredClient || !currentUser) {
      return {
        hasBookedWithin24HoursOfRegistration: hasPersonalBooking,
        registeredHoursAgo: null,
      };
    }

    let createdMs = 0;
    if (currentUser.metadata?.creationTime) {
      const parsed = Date.parse(currentUser.metadata.creationTime);
      if (!Number.isNaN(parsed)) createdMs = parsed;
    }
    if (!createdMs && currentUser.email) {
      const accounts = loadLocalEmailAccounts();
      const matched = accounts.find(
        (a) => a.email.toLowerCase() === currentUser.email?.toLowerCase()
      );
      if (matched?.createdAt) {
        createdMs = matched.createdAt;
      }
    }

    const hoursSinceReg =
      createdMs > 0 ? Math.max(0, (Date.now() - createdMs) / (1000 * 60 * 60)) : 2;

    return {
      hasBookedWithin24HoursOfRegistration: hasPersonalBooking,
      registeredHoursAgo: Math.round(hoursSinceReg * 10) / 10,
    };
  }, [bookings, currentUser, isRegisteredClient, hasUserBookedPaidSession]);

  // Brief Sample Test Data Preview Popup State (Fitness Tracker page only, non-signed-in users only)
  const [showTestDataFlashPopup, setShowTestDataFlashPopup] = useState<boolean>(false);
  const [isManualTestDataFlashPreview, setIsManualTestDataFlashPreview] = useState<boolean>(false);
  const [trackerVisitFlashTick, setTrackerVisitFlashTick] = useState<number>(0);
  const testDataFlashAutoCloseTimerRef = useRef<number | null>(null);

  // Custom Admin Studio Announcement Popup State
  const [showCustomAdminAnnouncementPopup, setShowCustomAdminAnnouncementPopup] =
    useState<boolean>(false);
  const [activeCustomPopupRuleId, setActiveCustomPopupRuleId] =
    useState<AutomatedPopupId>('custom_admin_announcement');
  const [showFatBastardPreviewModal, setShowFatBastardPreviewModal] = useState<boolean>(false);

  // Admin Automated Popup Configuration State (synced across tabs & Admin edits)
  const [automatedPopupConfig, setAutomatedPopupConfig] = useState<AutomatedPopupGlobalConfig>(() =>
    loadAutomatedPopupConfig()
  );

  useEffect(() => {
    const syncPopupConfig = () => {
      const next = loadAutomatedPopupConfig();
      setAutomatedPopupConfig((prev) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next
      );
    };
    window.addEventListener(AUTOMATED_POPUP_CONFIG_UPDATED_EVENT, syncPopupConfig);
    window.addEventListener('storage', syncPopupConfig);
    return () => {
      window.removeEventListener(AUTOMATED_POPUP_CONFIG_UPDATED_EVENT, syncPopupConfig);
      window.removeEventListener('storage', syncPopupConfig);
    };
  }, []);

  const currentPopupTargetPage = useMemo<PopupTargetPage>(() => {
    if (activePage === 'home') return 'home';
    if (activePage === 'meal-photo-ai') return 'meal-photo-ai';
    if (activePage === 'meal-tracker-pro') return 'meal-tracker-pro';
    if (activePage === 'fitness-tracker') return 'fitness-tracker';
    if (activePage === 'client-profile') return 'client-profile';
    if (activePage === 'workout-schedule') return 'workout-schedule';
    if (activeAnalyticsSectionKey === 'fitness-hub') return 'fitness-hub';
    if (activeAnalyticsSectionKey === 'social-badges') return 'social-badges';
    return 'diary';
  }, [activePage, activeAnalyticsSectionKey]);

  const currentPopupPageDisplayLabel = useMemo<string>(() => {
    switch (currentPopupTargetPage) {
      case 'home':
        return 'Home Page';
      case 'meal-photo-ai':
        return 'AI Meal Scanner';
      case 'meal-tracker-pro':
        return 'AI Meal Planner';
      case 'fitness-tracker':
      case 'fitness-tracker-2':
        return 'Fitness Tracker';
      case 'fitness-hub':
        return 'Fitness Tracker';
      case 'client-profile':
        return 'Client Profile';
      case 'workout-schedule':
        return 'Workout Schedule';
      case 'social-badges':
        return 'Social & Badges';
      default:
        return 'Booking Diary';
    }
  }, [currentPopupTargetPage]);

  const openPopupById = (popupId: AutomatedPopupId, isManualPreview = false) => {
    // Never show popups to Admin users unless they explicitly select to view/change it in the Admin Panel
    if (isTrainerAdmin && !isManualPreview) {
      return;
    }

    const rule = automatedPopupConfig.rules[popupId];
    if (!isManualPreview) {
      recordPopupImpression(popupId);
    }

    const scheduleAutoClose = (closeFn: () => void) => {
      if (rule && rule.autoCloseSeconds > 0) {
        window.setTimeout(() => {
          closeFn();
        }, rule.autoCloseSeconds * 1000);
      }
    };

    switch (popupId) {
      case 'intro_6_session_package_offer':
        if (!isManualPreview && hasCurrentUserBookedIntroOffer) {
          break;
        }
        setShowIntroSixSessionOfferPopup(true);
        scheduleAutoClose(() => setShowIntroSixSessionOfferPopup(false));
        break;
      case 'claim_14_day_access':
        setShowClaim14DayAccessPopup(true);
        scheduleAutoClose(() => setShowClaim14DayAccessPopup(false));
        break;
      case 'test_data_flash':
        if (
          !isManualPreview &&
          (isRegisteredClient ||
            isTrainerAdmin ||
            activePage !== 'fitness-tracker' ||
            currentPopupTargetPage !== 'fitness-tracker')
        ) {
          setShowTestDataFlashPopup(false);
          setIsManualTestDataFlashPreview(false);
          break;
        }
        if (testDataFlashAutoCloseTimerRef.current !== null) {
          window.clearTimeout(testDataFlashAutoCloseTimerRef.current);
          testDataFlashAutoCloseTimerRef.current = null;
        }
        setIsManualTestDataFlashPreview(Boolean(isManualPreview));
        setShowTestDataFlashPopup(true);
        if (rule && rule.autoCloseSeconds > 0) {
          testDataFlashAutoCloseTimerRef.current = window.setTimeout(() => {
            setShowTestDataFlashPopup(false);
            setIsManualTestDataFlashPreview(false);
            testDataFlashAutoCloseTimerRef.current = null;
          }, rule.autoCloseSeconds * 1000);
        } else if (isManualPreview) {
          testDataFlashAutoCloseTimerRef.current = window.setTimeout(() => {
            setShowTestDataFlashPopup(false);
            setIsManualTestDataFlashPreview(false);
            testDataFlashAutoCloseTimerRef.current = null;
          }, 5000);
        }
        break;
      case 'irchester_parkrun_promo':
        setShowParkrunPopup(true);
        scheduleAutoClose(() => setShowParkrunPopup(false));
        break;
      case 'basic_macro_goal_questionnaire':
        if (
          !isManualPreview &&
          (hasCompletedQuestionnaire || hasUserCompletedQuestionnaire(currentUser?.uid))
        ) {
          break;
        }
        triggerMacroGoalQuestionnaire({
          triggerSource: 'manual',
          forceOpen: true,
          clientName:
            profileDisplayName ||
            currentUser?.displayName ||
            currentUser?.email?.split('@')[0] ||
            'Member',
        });
        break;
      case 'weekly_sunday_checkin':
        setActivePage('client-profile');
        setForceOpenWeeklyPromptTrigger((prev) => prev + 1);
        break;
      case 'goals_discovery_questionnaire':
        if (
          !isManualPreview &&
          (hasCompletedQuestionnaire || hasUserCompletedQuestionnaire(currentUser?.uid))
        ) {
          break;
        }
        setShowGoalsQuestionnaireModal(true);
        scheduleAutoClose(() => setShowGoalsQuestionnaireModal(false));
        break;
      case 'whatsapp_community_invite':
        setWhatsAppJoinedConfirm(false);
        setShowWhatsAppModal(true);
        scheduleAutoClose(() => setShowWhatsAppModal(false));
        break;
      case 'fat_bastard_meal_alert':
        setShowFatBastardPreviewModal(true);
        scheduleAutoClose(() => setShowFatBastardPreviewModal(false));
        break;
      case 'custom_admin_announcement':
      default:
        setActiveCustomPopupRuleId(popupId);
        setShowCustomAdminAnnouncementPopup(true);
        scheduleAutoClose(() => setShowCustomAdminAnnouncementPopup(false));
        break;
    }
  };

  // Unified Automated Popup Orchestrator (Evaluates Admin Rules for Time-on-Page, Scroll Depth & Exit Intent)
  useEffect(() => {
    if (isTrainerAdmin || !automatedPopupConfig.masterEnabled) {
      setShowTestDataFlashPopup(false);
      setIsManualTestDataFlashPreview(false);
      return;
    }

    if (
      isRegisteredClient ||
      activePage !== 'fitness-tracker' ||
      currentPopupTargetPage !== 'fitness-tracker'
    ) {
      if (testDataFlashAutoCloseTimerRef.current !== null) {
        window.clearTimeout(testDataFlashAutoCloseTimerRef.current);
        testDataFlashAutoCloseTimerRef.current = null;
      }
      setShowTestDataFlashPopup(false);
      setIsManualTestDataFlashPreview(false);
    }

    const timerIds: number[] = [];
    const scrollListeners: (() => void)[] = [];
    const exitListeners: ((e: MouseEvent) => void)[] = [];

    const builtInIds: AutomatedPopupId[] = [
      'intro_6_session_package_offer',
      'test_data_flash',
      'claim_14_day_access',
      'irchester_parkrun_promo',
      'basic_macro_goal_questionnaire',
      'goals_discovery_questionnaire',
      'whatsapp_community_invite',
      'fat_bastard_meal_alert',
      'custom_admin_announcement',
    ];
    const customIds = Object.keys(automatedPopupConfig.rules).filter(
      (id) => !builtInIds.includes(id) && id !== 'weekly_sunday_checkin'
    );
    const allIds: AutomatedPopupId[] = [...customIds, ...builtInIds];

    allIds.forEach((popupId) => {
      if (popupId === 'intro_6_session_package_offer' && hasCurrentUserBookedIntroOffer) {
        return;
      }

      if (
        (popupId === 'goals_discovery_questionnaire' ||
          popupId === 'basic_macro_goal_questionnaire') &&
        (hasCompletedQuestionnaire || hasUserCompletedQuestionnaire(currentUser?.uid))
      ) {
        return;
      }

      if (
        popupId === 'claim_14_day_access' &&
        currentPopupTargetPage === 'meal-photo-ai' &&
        !isRegisteredClient
      ) {
        return;
      }

      const registeredCompletedQuestionnaire =
        isRegisteredClient &&
        (hasCompletedQuestionnaire || hasRegisteredUserCompletedQuestionnaire(currentUser?.uid));
      const registeredRanMealPlanner =
        isRegisteredClient &&
        (hasRegisteredRunMealPlanner || hasRegisteredUserRunAiMealPlanner(currentUser?.uid));

      const check = canAutoTriggerPopup(automatedPopupConfig, popupId, {
        effectivePageKey: currentPopupTargetPage,
        isRegisteredClient,
        isRecognisedByCookie: cookieAuthInfo.isRecognisedByCookie,
        userAccessTier,
        isTrainerAdmin,
        hasBookedWithin24Hours: hasBookedWithin24HoursOfRegistration,
        hasBookedIntroOffer: hasCurrentUserBookedIntroOffer,
        hasClearedTestData,
        hasRegisteredCompletedQuestionnaire: registeredCompletedQuestionnaire,
        hasRegisteredRunMealPlanner: registeredRanMealPlanner,
        expectedTriggerTypes: ['time_on_page', 'scroll_depth', 'exit_intent'],
      });

      if (!check.allowed) {
        if (popupId === 'test_data_flash') {
          setShowTestDataFlashPopup(false);
        }
        return;
      }

      const { rule } = check;
      const delayMs = Math.max(0, (rule.delaySeconds || 0) * 1000);

      if (rule.triggerType === 'time_on_page') {
        const tid = window.setTimeout(() => {
          const recheck = canAutoTriggerPopup(loadAutomatedPopupConfig(), popupId, {
            effectivePageKey: currentPopupTargetPage,
            isRegisteredClient,
            isRecognisedByCookie: cookieAuthInfo.isRecognisedByCookie,
            userAccessTier,
            isTrainerAdmin,
            hasBookedWithin24Hours: hasBookedWithin24HoursOfRegistration,
            hasBookedIntroOffer: hasCurrentUserBookedIntroOffer,
            hasClearedTestData,
            hasRegisteredCompletedQuestionnaire:
              isRegisteredClient &&
              (hasCompletedQuestionnaire ||
                hasRegisteredUserCompletedQuestionnaire(currentUser?.uid)),
            hasRegisteredRunMealPlanner:
              isRegisteredClient &&
              (hasRegisteredRunMealPlanner ||
                hasRegisteredUserRunAiMealPlanner(currentUser?.uid)),
            expectedTriggerTypes: ['time_on_page'],
          });
          if (recheck.allowed) {
            openPopupById(popupId, false);
          }
        }, delayMs);
        timerIds.push(tid);
      } else if (rule.triggerType === 'scroll_depth') {
        let triggeredOnThisPageView = false;
        const onScroll = () => {
          if (triggeredOnThisPageView) return;
          if (window.scrollY >= (rule.scrollThresholdPx || 80)) {
            triggeredOnThisPageView = true;
            const tid = window.setTimeout(() => {
              const recheck = canAutoTriggerPopup(loadAutomatedPopupConfig(), popupId, {
                effectivePageKey: currentPopupTargetPage,
                isRegisteredClient,
                isRecognisedByCookie: cookieAuthInfo.isRecognisedByCookie,
                userAccessTier,
                isTrainerAdmin,
                hasBookedWithin24Hours: hasBookedWithin24HoursOfRegistration,
                hasBookedIntroOffer: hasCurrentUserBookedIntroOffer,
                hasClearedTestData,
                hasRegisteredCompletedQuestionnaire:
                  isRegisteredClient &&
                  (hasCompletedQuestionnaire ||
                    hasRegisteredUserCompletedQuestionnaire(currentUser?.uid)),
                hasRegisteredRunMealPlanner:
                  isRegisteredClient &&
                  (hasRegisteredRunMealPlanner ||
                    hasRegisteredUserRunAiMealPlanner(currentUser?.uid)),
                expectedTriggerTypes: ['scroll_depth'],
              });
              if (recheck.allowed) {
                openPopupById(popupId, false);
              }
            }, delayMs);
            timerIds.push(tid);
          }
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        scrollListeners.push(onScroll);
      } else if (rule.triggerType === 'exit_intent') {
        let triggeredExitOnView = false;
        const onMouseLeave = (e: MouseEvent) => {
          if (triggeredExitOnView) return;
          if (e.clientY <= 12) {
            triggeredExitOnView = true;
            const tid = window.setTimeout(() => {
              const recheck = canAutoTriggerPopup(loadAutomatedPopupConfig(), popupId, {
                effectivePageKey: currentPopupTargetPage,
                isRegisteredClient,
                isRecognisedByCookie: cookieAuthInfo.isRecognisedByCookie,
                userAccessTier,
                isTrainerAdmin,
                hasBookedWithin24Hours: hasBookedWithin24HoursOfRegistration,
                hasBookedIntroOffer: hasCurrentUserBookedIntroOffer,
                hasClearedTestData,
                hasRegisteredCompletedQuestionnaire:
                  isRegisteredClient &&
                  (hasCompletedQuestionnaire ||
                    hasRegisteredUserCompletedQuestionnaire(currentUser?.uid)),
                hasRegisteredRunMealPlanner:
                  isRegisteredClient &&
                  (hasRegisteredRunMealPlanner ||
                    hasRegisteredUserRunAiMealPlanner(currentUser?.uid)),
                expectedTriggerTypes: ['exit_intent'],
              });
              if (recheck.allowed) {
                openPopupById(popupId, false);
              }
            }, delayMs);
            timerIds.push(tid);
          }
        };
        document.addEventListener('mouseout', onMouseLeave);
        exitListeners.push(onMouseLeave);
      }
    });

    return () => {
      timerIds.forEach((tid) => window.clearTimeout(tid));
      scrollListeners.forEach((fn) => window.removeEventListener('scroll', fn));
      exitListeners.forEach((fn) => document.removeEventListener('mouseout', fn));
    };
  }, [
    automatedPopupConfig,
    activePage,
    currentPopupTargetPage,
    isRegisteredClient,
    cookieAuthInfo.isRecognisedByCookie,
    userAccessTier,
    isTrainerAdmin,
    hasBookedWithin24HoursOfRegistration,
    hasCurrentUserBookedIntroOffer,
    hasClearedTestData,
    hasCompletedQuestionnaire,
    hasRegisteredRunMealPlanner,
    currentUser?.uid,
    trackerVisitFlashTick,
  ]);

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('jsc_theme_mode_v1') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }
    try {
      window.localStorage.setItem('jsc_theme_mode_v1', isDarkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage quota errors
    }
  }, [isDarkMode]);

  const [brandingThemeConfig, setBrandingThemeConfig] = useState<BrandingThemeConfig>(() =>
    loadBrandingThemeConfig()
  );

  useEffect(() => {
    const syncBranding = () => {
      const next = loadBrandingThemeConfig();
      setBrandingThemeConfig(next);
      applyBrandingThemeToDocument(next);
    };
    applyBrandingThemeToDocument(brandingThemeConfig);
    window.addEventListener(BRANDING_THEME_UPDATED_EVENT, syncBranding);
    window.addEventListener('storage', syncBranding);
    return () => {
      window.removeEventListener(BRANDING_THEME_UPDATED_EVENT, syncBranding);
      window.removeEventListener('storage', syncBranding);
    };
  }, [isDarkMode, brandingThemeConfig]);

  const activeLogoUrl = resolveActiveBrandLogoUrl(isDarkMode, brandingThemeConfig);

  // Resolve visitor public IP address and record initial session entry
  useEffect(() => {
    void resolveVisitorPublicIp();
  }, []);

  // Track 1-second page dwell time, scroll depth, and active user identity (Google Analytics style)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const computeScrollDepthPct = (): number => {
      const docEl = document.documentElement;
      const scrollTop = window.scrollY || docEl.scrollTop || 0;
      const viewportHeight = window.innerHeight || docEl.clientHeight || 800;
      const totalHeight = Math.max(docEl.scrollHeight || 1, viewportHeight);
      if (totalHeight <= viewportHeight) return 100;
      return Math.min(100, Math.max(10, Math.round(((scrollTop + viewportHeight) / totalHeight) * 100)));
    };

    const resolveEffectivePageKey = (): string => {
      if (activePage === 'home') return 'home';
      if (activePage === 'meal-photo-ai') return 'meal-photo-ai';
      if (activePage === 'meal-tracker-pro') return 'meal-tracker-pro';
      if (activePage === 'fitness-tracker') return 'fitness-tracker';
      if (activePage === 'client-profile') return 'client-profile';
      if (activePage === 'workout-schedule') return 'workout-schedule';
      return activeAnalyticsSectionKey || 'training-offers';
    };

    const effectiveTier = !currentUser ? 'guest' : userAccessTier;
    const effectiveLabel = currentUser
      ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0] || 'Authenticated Member'
      : 'Anonymous Site Visitor';
    const effectiveEmail = currentUser?.email || 'anonymous@visitor.session';

    const tick = () => {
      if (document.visibilityState === 'hidden') return;
      recordVisitorPageDwellTick({
        pageKey: resolveEffectivePageKey(),
        secondsDelta: 1,
        scrollDepthPct: computeScrollDepthPct(),
        visitorName: effectiveLabel,
        visitorEmail: effectiveEmail,
        accessTier: effectiveTier,
      });
    };

    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [activePage, activeAnalyticsSectionKey, currentUser, profileDisplayName, userAccessTier]);

  // Automatically log meaningful UI button/CTA clicks across the application for Admin Visitor Analytics
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactiveEl = target.closest('button, a') as HTMLElement | null;
      if (!interactiveEl) return;

      const rawLabel = (
        interactiveEl.getAttribute('aria-label') ||
        interactiveEl.textContent ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim();

      if (!rawLabel || rawLabel.length < 2 || rawLabel.length > 95) return;
      // Avoid logging clicks on the analytics refresh button itself to keep logs clean
      if (rawLabel.includes('Log Test Event') || rawLabel.includes('Export CSV')) return;

      const effectivePageKey =
        activePage === 'home'
          ? 'home'
          : activePage === 'meal-photo-ai'
            ? 'meal-photo-ai'
            : activePage === 'meal-tracker-pro'
              ? 'meal-tracker-pro'
              : activePage === 'fitness-tracker'
              ? 'fitness-tracker'
              : activePage === 'client-profile'
                ? 'client-profile'
                : activePage === 'workout-schedule'
                  ? 'workout-schedule'
                  : activeAnalyticsSectionKey || 'training-offers';

      const lower = rawLabel.toLowerCase();
      let category: AnalyticsEventCategory = 'click_interaction';
      let markAddedToBespoke = false;
      let markConvertedBooking = false;

      if (lower.includes('pay ') || lower.includes('complete ') || lower.includes('confirm ')) {
        category = 'booking_checkout';
        markConvertedBooking = true;
      } else if (
        lower.includes('bespoke schedule') ||
        lower.includes('book ') ||
        lower.includes('multi-booking')
      ) {
        category = 'bespoke_schedule';
        markAddedToBespoke = true;
      } else if (
        lower.includes('availability') ||
        lower.includes('diary') ||
        lower.includes('show training days')
      ) {
        category = 'diary_availability';
      } else if (
        lower.includes('sign in') ||
        lower.includes('register') ||
        lower.includes('prepopulate') ||
        lower.includes('sign out')
      ) {
        category = 'auth_tier';
      } else if (
        lower.includes('meal') ||
        lower.includes('workout') ||
        lower.includes('macro') ||
        lower.includes('template')
      ) {
        category = 'fitness_meal_ai';
      }

      recordAnalyticsInteraction({
        pageKey: effectivePageKey,
        category,
        actionTitle: `Clicked "${rawLabel.slice(0, 64)}"`,
        actionDetail: `Interactive ${interactiveEl.tagName.toLowerCase()} action on ${effectivePageKey} view`,
        visitorName: currentUser
          ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
          : undefined,
        visitorEmail: currentUser?.email || undefined,
        accessTier: !currentUser ? 'guest' : userAccessTier,
        markAddedToBespoke,
        markConvertedBooking,
      });
    };

    document.addEventListener('click', handleGlobalClick, { capture: true });
    return () => document.removeEventListener('click', handleGlobalClick, { capture: true });
  }, [activePage, activeAnalyticsSectionKey, currentUser, profileDisplayName, userAccessTier]);

  useEffect(() => {
    setActivePage('home');
    if (typeof window !== 'undefined') {
      if (window.location.hash && window.location.hash !== '#home') {
        window.history.replaceState(null, '', '#home');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // Allow closing popups via Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowParkrunPopup(false);
        setSelectedSlotForBooking(null);
        setShowBookSlotChoiceModal(false);
        setShowCustomAdminAnnouncementPopup(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Keep offers synced whenever Admin updates 1-to-1 training block availability or hourly costs
  useEffect(() => {
    const handleSyncOneToOneConfig = () => {
      setOffers((prev) => mergeOffersWithOneToOneAdminConfig(prev));
    };
    window.addEventListener('collett-1to1-config-updated', handleSyncOneToOneConfig);
    return () => window.removeEventListener('collett-1to1-config-updated', handleSyncOneToOneConfig);
  }, []);

  // Monitor browser cookies (`document.cookie`) so clearing cookies immediately re-shows
  // 'Book Free Intro Consultation' and its section even if the app knows they're probably a registered user
  useEffect(() => {
    const syncCookieState = () => {
      const next = getRegisteredUserCookieInfo();
      setCookieAuthInfo((prev) => {
        if (
          prev.isRecognisedByCookie === next.isRecognisedByCookie &&
          prev.email === next.email &&
          prev.displayName === next.displayName
        ) {
          return prev;
        }
        return next;
      });
    };

    syncCookieState();
    const interval = window.setInterval(syncCookieState, 1000);
    window.addEventListener(REGISTERED_COOKIE_EVENT, syncCookieState);
    window.addEventListener('focus', syncCookieState);
    document.addEventListener('visibilitychange', syncCookieState);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener(REGISTERED_COOKIE_EVENT, syncCookieState);
      window.removeEventListener('focus', syncCookieState);
      document.removeEventListener('visibilitychange', syncCookieState);
    };
  }, []);

  // 1. Auth Listener & Initial Member/Seed Bootstrap
  useEffect(() => {
    const syncLocalEmailAuth = () => {
      if (!auth.currentUser) {
        const localVerified = getActiveVerifiedEmailSessionUser();
        setCurrentUser(localVerified);
        if (localVerified) {
          if (localVerified.emailVerified && localVerified.email && getActiveUserAccessTier(localVerified) === 'free') {
            ensureStandardSignup7DayTrialRecord({
              uid: localVerified.uid,
              email: localVerified.email,
              displayName: localVerified.displayName || localVerified.email.split('@')[0] || 'Member',
            });
          }
          const allSeedMembers = buildPrepopulatedMemberProfiles();
          const matchedProfile = allSeedMembers.find(
            (m) =>
              m.uid === localVerified.uid ||
              (localVerified.email && m.email?.toLowerCase() === localVerified.email.toLowerCase())
          );
          setProfileDisplayName(
            matchedProfile?.displayName || localVerified.displayName || 'Club Member'
          );
          if (matchedProfile?.goal) {
            setProfileGoal(matchedProfile.goal);
          }
          if (matchedProfile?.bio !== undefined) {
            setProfileBio(matchedProfile.bio);
          }
        }
      }
    };
    window.addEventListener(EMAIL_AUTH_STATE_EVENT, syncLocalEmailAuth);
    window.addEventListener('storage', syncLocalEmailAuth);
    void restoreServerEmailSession();

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      const effectiveUser =
        firebaseUser && firebaseUser.emailVerified
          ? firebaseUser
          : getActiveVerifiedEmailSessionUser();
      setCurrentUser(effectiveUser);
      setAuthReady(true);

      if (
        effectiveUser &&
        effectiveUser.emailVerified &&
        effectiveUser.email &&
        getActiveUserAccessTier(effectiveUser) === 'free'
      ) {
        ensureStandardSignup7DayTrialRecord({
          uid: effectiveUser.uid,
          email: effectiveUser.email,
          displayName: effectiveUser.displayName || effectiveUser.email.split('@')[0] || 'Member',
        });
      }

      const user = effectiveUser;
      // If signed in via local dummy test credentials without a live Firebase Auth token,
      // hydrate profile state locally without issuing unauthenticated Firestore reads/writes.
      if (user && (!firebaseUser || !firebaseUser.emailVerified)) {
        setIsCustomAdminDoc(false);
        const cachedMembers = readOfflineCache<MemberProfile[]>(
          OFFLINE_CACHE_KEYS.MEMBERS,
          buildPrepopulatedMemberProfiles()
        );
        const matchedProfile =
          cachedMembers.find(
            (m) =>
              m.uid === user.uid ||
              (user.email && m.email?.toLowerCase() === user.email.toLowerCase())
          ) ||
          buildPrepopulatedMemberProfiles().find(
            (m) =>
              m.uid === user.uid ||
              (user.email && m.email?.toLowerCase() === user.email.toLowerCase())
          );
        const fallbackName = (user.displayName || user.email?.split('@')[0] || 'Club Member')
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);
        const defaultHandle = `@${(user.email?.split('@')[0] || 'collett_member')
          .replace(/[^a-zA-Z0-9_]/g, '')
          .slice(0, 24)}`;
        setProfileDisplayName(matchedProfile?.displayName || fallbackName || 'Club Member');
        setProfileGoal((matchedProfile?.goal as MemberGoal) || 'Strength Training');
        setProfileBio(
          matchedProfile?.bio ??
            'Training with the Collett PT crew — always keen for duo or group sessions!'
        );
        setProfileSocialConsent(Boolean(matchedProfile?.socialConsentGranted ?? true));
        setProfileSocialPlatform(
          (matchedProfile?.socialPlatform as SocialPlatform) || 'Instagram'
        );
        setProfileSocialHandle(matchedProfile?.socialHandle || defaultHandle);
        return;
      }

      if (firebaseUser && firebaseUser.emailVerified && user) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          setIsCustomAdminDoc(adminSnap.exists());
        } catch {
          setIsCustomAdminDoc(false);
        }

        // Ensure MemberProfile exists in /members/{uid}
        const memberDocRef = doc(db, 'members', user.uid);
        const fallbackName = (user.displayName || user.email?.split('@')[0] || 'Club Member')
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);
        const defaultHandle = `@${(user.email?.split('@')[0] || 'collett_member')
          .replace(/[^a-zA-Z0-9_]/g, '')
          .slice(0, 24)}`;

        try {
          const memberSnap = await getDoc(memberDocRef);
          if (!memberSnap.exists()) {
            await setDoc(memberDocRef, {
              uid: user.uid,
              displayName: fallbackName || 'Club Member',
              goal: 'Strength Training',
              bio: 'Training with the Collett PT crew — always keen for duo or group sessions!',
              sessionsCompleted: 1,
              challengesCompleted: 1,
              personalBestsCount: 1,
              latestPbSummary: 'First Collett Studio Strength Check-In',
              socialConsentGranted: true,
              socialPlatform: 'Instagram',
              socialHandle: defaultHandle,
              teamName: 'Iron Barbell Squad',
              specificGoalTarget:
                'Build compound strength, hit 3 squad sessions/week & maintain daily protein target',
              targetDailyCalories: 2300,
              targetProteinGrams: 165,
              targetCarbsGrams: 230,
              targetFatGrams: 70,
              currentWeightKg: 78,
              targetWeightKg: 74,
              shareBookingsWithCommunity: true,
              allowDirectMessages: true,
              shareMealsWithCommunity: true,
              shareProgressWithCommunity: true,
              visibility: 'community',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setProfileDisplayName(fallbackName || 'Club Member');
            setProfileGoal('Strength Training');
            setProfileBio(
              'Training with the Collett PT crew — always keen for duo or group sessions!'
            );
            setProfileSocialConsent(true);
            setProfileSocialPlatform('Instagram');
            setProfileSocialHandle(defaultHandle);
          } else {
            const data = memberSnap.data();
            const validTeams: TeamSquadName[] = [
              'Iron Barbell Squad',
              'Riverside Tempo Crew',
              'Fat-Loss & Macro Titans',
              'Duo Accountability Chargers',
            ];
            if (data.teamName && !validTeams.includes(data.teamName as TeamSquadName)) {
              await updateDoc(memberDocRef, {
                teamName: 'Iron Barbell Squad',
                updatedAt: serverTimestamp(),
              });
            }
            setProfileDisplayName(data.displayName || fallbackName);
            setProfileGoal((data.goal as MemberGoal) || 'Strength Training');
            setProfileBio(data.bio || '');
            setProfileSocialConsent(Boolean(data.socialConsentGranted));
            setProfileSocialPlatform((data.socialPlatform as SocialPlatform) || 'Instagram');
            setProfileSocialHandle(data.socialHandle || defaultHandle);
          }
        } catch (error) {
          if (isFirestoreOfflineError(error)) {
            setIsUsingOfflineCache(true);
            const cachedMembers = readOfflineCache<MemberProfile[]>(OFFLINE_CACHE_KEYS.MEMBERS, []);
            const cachedMe = cachedMembers.find((m) => m.uid === user.uid);
            if (cachedMe) {
              setProfileDisplayName(cachedMe.displayName || fallbackName);
              setProfileGoal((cachedMe.goal as MemberGoal) || 'Strength Training');
              setProfileBio(cachedMe.bio || '');
              setProfileSocialConsent(Boolean(cachedMe.socialConsentGranted));
              setProfileSocialPlatform((cachedMe.socialPlatform as SocialPlatform) || 'Instagram');
              setProfileSocialHandle(cachedMe.socialHandle || defaultHandle);
            } else {
              setProfileDisplayName(fallbackName || 'Club Member');
            }
          } else {
            handleFirestoreError(error, OperationType.WRITE, `members/${user.uid}`);
          }
        }

        // Ensure canonical seed offers, diary slots, forum posts, and social highlights exist
        try {
          for (const seedOffer of SEED_OFFERS) {
            const offerRef = doc(db, 'offers', seedOffer.id);
            const offerSnap = await getDoc(offerRef);
            if (!offerSnap.exists()) {
              await setDoc(offerRef, {
                title: seedOffer.title.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX),
                category: seedOffer.category,
                description: seedOffer.description.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_DESC_MAX),
                pricePence: seedOffer.pricePence,
                durationMinutes: seedOffer.durationMinutes,
                maxParticipants: seedOffer.maxParticipants,
                sessionFormat: seedOffer.sessionFormat,
                active: true,
                authorId: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }

          for (const seedSlot of SEED_SLOTS) {
            const slotRef = doc(db, 'slots', seedSlot.id);
            const slotSnap = await getDoc(slotRef);
            if (!slotSnap.exists()) {
              await setDoc(slotRef, {
                offerId: seedSlot.offerId,
                offerTitle: seedSlot.offerTitle.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX),
                category: seedSlot.category,
                dateIso: seedSlot.dateIso,
                startTime: seedSlot.startTime,
                durationMinutes: seedSlot.durationMinutes,
                pricePence: seedSlot.pricePence,
                maxCapacity: seedSlot.maxCapacity,
                bookedCount: seedSlot.bookedCount,
                location: seedSlot.location.slice(0, BLUEPRINT_CONSTRAINTS.LOCATION_MAX),
                status: seedSlot.status,
                authorId: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }

          for (const seedPost of SEED_FORUM_POSTS) {
            const postRef = doc(db, 'forumPosts', seedPost.id);
            const postSnap = await getDoc(postRef);
            if (!postSnap.exists()) {
              await setDoc(postRef, {
                authorId: user.uid,
                authorName: seedPost.authorName,
                category: seedPost.category,
                title: seedPost.title,
                body: seedPost.body,
                meetupLocation: seedPost.meetupLocation,
                meetupDateIso: seedPost.meetupDateIso,
                rsvpCount: seedPost.rsvpCount,
                replyCount: 0,
                visibility: 'community',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }

          for (const seedSocial of SEED_SOCIAL_HIGHLIGHTS) {
            const socialRef = doc(db, 'socialPosts', seedSocial.id);
            const socialSnap = await getDoc(socialRef);
            if (!socialSnap.exists()) {
              await setDoc(socialRef, {
                authorId: user.uid,
                authorName: seedSocial.authorName,
                sourcePlatform: seedSocial.sourcePlatform,
                socialHandle: seedSocial.socialHandle,
                highlightType: seedSocial.highlightType,
                caption: seedSocial.caption,
                workoutOrMealTag: seedSocial.workoutOrMealTag,
                syndicatedNetworks: seedSocial.syndicatedNetworks,
                userConsentVerified: true,
                likesCount: seedSocial.likesCount,
                visibility: 'community',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }

          // Ensure user has their first check-in badge
          const firstBadgeId = sanitizeId(`seed_badge_${user.uid.slice(0, 12)}`);
          const badgeRef = doc(db, 'achievements', firstBadgeId);
          const badgeSnap = await getDoc(badgeRef);
          if (!badgeSnap.exists()) {
            await setDoc(badgeRef, {
              userId: user.uid,
              userName: fallbackName || 'Club Member',
              badgeCode: 'first_session',
              badgeTitle: 'First Rack Check-In',
              category: 'session_milestone',
              detail: 'Joined the JSC PT & Performance Community',
              visibility: 'community',
              createdAt: serverTimestamp(),
            });
          }

          // Ensure initial Saturday Irchester parkrun squad RSVP seed exists
          for (const seedRsvp of SEED_PARKRUN_RSVPS) {
            const rsvpRef = doc(db, 'freeEventRsvps', seedRsvp.id);
            const rsvpSnap = await getDoc(rsvpRef);
            if (!rsvpSnap.exists()) {
              await setDoc(rsvpRef, {
                eventId: seedRsvp.eventId,
                eventTitle: seedRsvp.eventTitle,
                saturdayDateIso: seedRsvp.saturdayDateIso,
                userId: user.uid,
                userName: seedRsvp.userName,
                paceGroup: seedRsvp.paceGroup,
                bringingMateName: seedRsvp.bringingMateName,
                visibility: 'community',
                createdAt: serverTimestamp(),
              });
            }
          }

          // Ensure initial workout log seed exists
          for (const seedWorkout of SEED_WORKOUT_LOGS) {
            const workoutRef = doc(db, 'workoutLogs', seedWorkout.id);
            const workoutSnap = await getDoc(workoutRef);
            if (!workoutSnap.exists()) {
              await setDoc(workoutRef, {
                userId: user.uid,
                userName: seedWorkout.userName,
                dateIso: seedWorkout.dateIso,
                exerciseName: seedWorkout.exerciseName,
                sets: seedWorkout.sets,
                reps: seedWorkout.reps,
                weightKg: seedWorkout.weightKg,
                totalVolumeKg: seedWorkout.totalVolumeKg,
                notes: seedWorkout.notes,
                sharedToSocialFeed: seedWorkout.sharedToSocialFeed,
                visibility: 'community',
                createdAt: serverTimestamp(),
              });
            }
          }

          // Ensure initial meal schedule seed exists
          for (const seedMeal of SEED_MEAL_SCHEDULES) {
            const mealRef = doc(db, 'mealSchedules', seedMeal.id);
            const mealSnap = await getDoc(mealRef);
            if (!mealSnap.exists()) {
              await setDoc(mealRef, {
                userId: user.uid,
                userName: seedMeal.userName,
                teamName: seedMeal.teamName,
                dateIso: seedMeal.dateIso,
                mealSlot: seedMeal.mealSlot,
                scheduleTitle: seedMeal.scheduleTitle,
                itemsSummary: seedMeal.itemsSummary,
                caloriesKcal: seedMeal.caloriesKcal,
                proteinGrams: seedMeal.proteinGrams,
                carbsGrams: seedMeal.carbsGrams,
                fatGrams: seedMeal.fatGrams,
                fibreGrams: seedMeal.fibreGrams,
                waterLitres: seedMeal.waterLitres,
                sharedWithTeam: seedMeal.sharedWithTeam,
                visibility: 'community',
                createdAt: serverTimestamp(),
              });
            }
          }

          // Ensure initial progress check-ins seed exists
          for (const seedProgress of SEED_PROGRESS_CHECKINS) {
            const progRef = doc(db, 'progressCheckins', seedProgress.id);
            const progSnap = await getDoc(progRef);
            if (!progSnap.exists()) {
              await setDoc(progRef, {
                userId: user.uid,
                userName: seedProgress.userName,
                teamName: seedProgress.teamName,
                dateIso: seedProgress.dateIso,
                bodyweightKg: seedProgress.bodyweightKg,
                benchmarkLiftKg: seedProgress.benchmarkLiftKg,
                fiveKmTimeSeconds: seedProgress.fiveKmTimeSeconds,
                weeklySessionsCount: seedProgress.weeklySessionsCount,
                readinessScore: seedProgress.readinessScore,
                note: seedProgress.note,
                sharedWithTeam: seedProgress.sharedWithTeam,
                visibility: 'community',
                createdAt: serverTimestamp(),
              });
            }
          }
        } catch (error) {
          console.warn('Seed initialization note:', error);
        }
      } else {
        setIsCustomAdminDoc(false);
      }
    });

    return () => {
      window.removeEventListener(EMAIL_AUTH_STATE_EVENT, syncLocalEmailAuth);
      window.removeEventListener('storage', syncLocalEmailAuth);
      unsubAuth();
    };
  }, []);

  // 1B. Browser Online / Offline Connectivity Listener for Studio Resilience
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setIsOfflineMode(false);
    };
    const handleOffline = () => {
      setIsOfflineMode(true);
      setIsUsingOfflineCache(true);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 2. Public Real-Time Listeners (with Persistent Local Cache & Offline Snapshot Support):
  // Offers, Diary Slots, Social Highlights, Free Events, Workout Logs, Meal Schedules, Progress Check-Ins
  useEffect(() => {
    const offersQuery = query(collection(db, 'offers'), where('active', '==', true));
    const unsubOffers = onSnapshot(
      offersQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const loaded: TrainingOffer[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TrainingOffer, 'id'>),
        }));
        if (loaded.length > 0) {
          const normalized = normalizeOneToOneOffersTo25PerHour(loaded);
          setOffers(normalized);
          writeOfflineCache(OFFLINE_CACHE_KEYS.OFFERS, normalized);
        } else if (!snapshot.metadata.fromCache) {
          setOffers(SEED_OFFERS);
        }
        setLoadingData(false);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) {
          setIsUsingOfflineCache(true);
          setLoadingData(false);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'offers');
      }
    );

    const slotsQuery = query(collection(db, 'slots'), where('status', 'in', ['open', 'full']));
    const unsubSlots = onSnapshot(
      slotsQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const loaded: DiarySlot[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DiarySlot, 'id'>),
        }));
        if (snapshot.metadata.fromCache) {
          setIsUsingOfflineCache(true);
        }
        if (snapshot.metadata.hasPendingWrites) {
          setHasPendingOfflineSync(true);
        }
        const baseList =
          loaded.length > 0
            ? loaded
            : readOfflineCache<DiarySlot[]>(OFFLINE_CACHE_KEYS.SLOTS, SEED_SLOTS);
        const sorted = baseList.slice().sort((a, b) => {
          const cmpDate = a.dateIso.localeCompare(b.dateIso);
          return cmpDate !== 0 ? cmpDate : a.startTime.localeCompare(b.startTime);
        });
        setSlots(sorted);
        if (loaded.length > 0) {
          writeOfflineCache(OFFLINE_CACHE_KEYS.SLOTS, sorted);
        }
      },
      (error) => {
        if (isFirestoreOfflineError(error)) {
          setIsUsingOfflineCache(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'slots');
      }
    );

    const socialQuery = query(
      collection(db, 'socialPosts'),
      where('visibility', '==', 'community')
    );
    const unsubSocial = onSnapshot(
      socialQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const loaded: SocialMediaHighlight[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SocialMediaHighlight, 'id'>),
        }));
        const sorted = (loaded.length > 0 ? loaded : SEED_SOCIAL_HIGHLIGHTS)
          .slice()
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setSocialHighlights(sorted);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'socialPosts');
      }
    );

    const freeEventsQuery = query(
      collection(db, 'freeEventRsvps'),
      where('visibility', '==', 'community')
    );
    const unsubFreeEvents = onSnapshot(
      freeEventsQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const loaded: FreeEventRsvp[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FreeEventRsvp, 'id'>),
        }));
        const sorted = (loaded.length > 0 ? loaded : SEED_PARKRUN_RSVPS)
          .slice()
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setFreeEventRsvps(sorted);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'freeEventRsvps');
      }
    );

    const readClearedTestDataGate = () => {
      if (typeof window === 'undefined') {
        return { isCleared: false, clearedAtMs: 0 };
      }
      try {
        const isCleared =
          window.localStorage.getItem(TEST_DATA_CLEARED_STORAGE_KEY) === '1';
        if (!isCleared) return { isCleared: false, clearedAtMs: 0 };
        const rawBackup = window.localStorage.getItem(CLEARED_TEST_DATA_7DAY_BACKUP_KEY);
        const parsedBackup = rawBackup ? JSON.parse(rawBackup) : null;
        const clearedAtMs =
          typeof parsedBackup?.clearedAtMs === 'number' ? parsedBackup.clearedAtMs : 0;
        return { isCleared: true, clearedAtMs };
      } catch {
        return { isCleared: false, clearedAtMs: 0 };
      }
    };

    const isNonSeedUserEntryAfterClear = (
      item: { id: string; userId?: string; createdAt?: { toMillis?: () => number } | null },
      clearedAtMs: number
    ) => {
      const id = String(item.id || '').toLowerCase();
      if (
        id.startsWith('seed_') ||
        id.startsWith('test_') ||
        id.startsWith('demo_') ||
        id.startsWith('prepop_')
      ) {
        return false;
      }
      const activeUid = auth.currentUser?.uid;
      const belongsToUser =
        (activeUid && item.userId === activeUid) || item.userId === 'client_personal_log';
      if (!belongsToUser) return false;
      if (clearedAtMs > 0) {
        const createdMs = item.createdAt?.toMillis?.() ?? 0;
        if (createdMs > 0 && createdMs < clearedAtMs) {
          return false;
        }
      }
      return true;
    };

    const workoutLogsQuery = query(
      collection(db, 'workoutLogs'),
      where('visibility', '==', 'community')
    );
    const unsubWorkoutLogs = onSnapshot(
      workoutLogsQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const { isCleared, clearedAtMs } = readClearedTestDataGate();
        const loaded: WorkoutLog[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WorkoutLog, 'id'>),
          }))
          .filter((item) => !isDeletedLegacyUser(item.userId, undefined, item.userName));
        if (snapshot.metadata.fromCache) {
          setIsUsingOfflineCache(true);
        }
        if (snapshot.metadata.hasPendingWrites) {
          setHasPendingOfflineSync(true);
        }
        if (isCleared) {
          const cachedCleared = readOfflineCache<WorkoutLog[]>(
            OFFLINE_CACHE_KEYS.WORKOUT_LOGS,
            []
          ).filter((item) => !isDeletedLegacyUser(item.userId, undefined, item.userName));
          const freshRemote = loaded.filter((item) =>
            isNonSeedUserEntryAfterClear(item, clearedAtMs)
          );
          const mergedMap = new Map<string, WorkoutLog>();
          cachedCleared.forEach((c) => mergedMap.set(c.id, c));
          freshRemote.forEach((r) => mergedMap.set(r.id, r));
          const sortedCleared = Array.from(mergedMap.values()).sort(
            (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
          setWorkoutLogs(sortedCleared);
          writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, sortedCleared);
          return;
        }
        const baseList =
          loaded.length > 0
            ? loaded
            : readOfflineCache<WorkoutLog[]>(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, SEED_WORKOUT_LOGS).filter(
                (item) => !isDeletedLegacyUser(item.userId, undefined, item.userName)
              );
        const sorted = baseList
          .slice()
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setWorkoutLogs(sorted);
        if (loaded.length > 0) {
          writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, sorted);
        }
      },
      (error) => {
        if (isFirestoreOfflineError(error)) {
          setIsUsingOfflineCache(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'workoutLogs');
      }
    );

    const mealSchedulesQuery = query(
      collection(db, 'mealSchedules'),
      where('visibility', '==', 'community')
    );
    const unsubMealSchedules = onSnapshot(
      mealSchedulesQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const { isCleared, clearedAtMs } = readClearedTestDataGate();
        const loaded: MealScheduleEntry[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MealScheduleEntry, 'id'>),
          }))
          .filter((item) => !isDeletedLegacyUser(item.userId, undefined, item.userName));
        if (snapshot.metadata.fromCache) {
          setIsUsingOfflineCache(true);
        }
        if (isCleared) {
          const cachedCleared = readOfflineCache<MealScheduleEntry[]>(
            OFFLINE_CACHE_KEYS.MEAL_SCHEDULES,
            []
          ).filter((item) => !isDeletedLegacyUser(item.userId, undefined, item.userName));
          const freshRemote = loaded.filter((item) =>
            isNonSeedUserEntryAfterClear(item, clearedAtMs)
          );
          const mergedMap = new Map<string, MealScheduleEntry>();
          cachedCleared.forEach((c) => mergedMap.set(c.id, c));
          freshRemote.forEach((r) => mergedMap.set(r.id, r));
          const sortedCleared = Array.from(mergedMap.values()).sort((a, b) => {
            const cmpDate = b.dateIso.localeCompare(a.dateIso);
            if (cmpDate !== 0) return cmpDate;
            return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
          });
          setMealSchedules(sortedCleared);
          writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, sortedCleared);
          return;
        }
        const cachedList = readOfflineCache<MealScheduleEntry[]>(
          OFFLINE_CACHE_KEYS.MEAL_SCHEDULES,
          SEED_MEAL_SCHEDULES
        ).filter((item) => !isDeletedLegacyUser(item.userId, undefined, item.userName));
        const cachedById = new Map(cachedList.map((item) => [item.id, item]));
        const mergedFromFirestore = loaded.map((item) => {
          const cached = cachedById.get(item.id);
          return cached
            ? {
                ...item,
                sharedWithMemberIds: cached.sharedWithMemberIds ?? item.sharedWithMemberIds,
                sharedWithMemberNames:
                  cached.sharedWithMemberNames ?? item.sharedWithMemberNames,
                sugarGrams: cached.sugarGrams ?? item.sugarGrams,
                saltGrams: cached.saltGrams ?? item.saltGrams,
                photoDataUrl: cached.photoDataUrl ?? item.photoDataUrl,
              }
            : item;
        });
        const firestoreIds = new Set(loaded.map((i) => i.id));
        const localOnlyPersonalEntries = cachedList.filter(
          (c) => !firestoreIds.has(c.id) && (c.userId === 'client_personal_log' || c.id.startsWith('meal_'))
        );
        const baseList =
          loaded.length > 0
            ? [...localOnlyPersonalEntries, ...mergedFromFirestore]
            : cachedList;
        const sorted = baseList
          .slice()
          .sort((a, b) => {
            const cmpDate = b.dateIso.localeCompare(a.dateIso);
            if (cmpDate !== 0) return cmpDate;
            return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
          });
        setMealSchedules(sorted);
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, sorted);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) {
          setIsUsingOfflineCache(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'mealSchedules');
      }
    );

    const progressCheckinsQuery = query(
      collection(db, 'progressCheckins'),
      where('visibility', '==', 'community')
    );
    const unsubProgressCheckins = onSnapshot(
      progressCheckinsQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const { isCleared, clearedAtMs } = readClearedTestDataGate();
        const loaded: FitnessProgressEntry[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FitnessProgressEntry, 'id'>),
          }))
          .filter((item) => !isDeletedLegacyUser(item.userId, undefined, item.userName));
        if (snapshot.metadata.fromCache) {
          setIsUsingOfflineCache(true);
        }
        if (snapshot.metadata.hasPendingWrites) {
          setHasPendingOfflineSync(true);
        } else if (!isOfflineMode) {
          setHasPendingOfflineSync(false);
        }
        if (isCleared) {
          const cachedCleared = readOfflineCache<FitnessProgressEntry[]>(
            OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS,
            []
          ).filter((item) => !isDeletedLegacyUser(item.userId, undefined, item.userName));
          const freshRemote = loaded.filter((item) =>
            isNonSeedUserEntryAfterClear(item, clearedAtMs)
          );
          const mergedMap = new Map<string, FitnessProgressEntry>();
          cachedCleared.forEach((c) => mergedMap.set(c.id, c));
          freshRemote.forEach((r) => mergedMap.set(r.id, r));
          const sortedCleared = Array.from(mergedMap.values()).sort((a, b) => {
            const cmpDate = a.dateIso.localeCompare(b.dateIso);
            if (cmpDate !== 0) return cmpDate;
            return (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0);
          });
          setProgressCheckins(sortedCleared);
          writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, sortedCleared);
          return;
        }
        const cachedList = readOfflineCache<FitnessProgressEntry[]>(
          OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS,
          SEED_PROGRESS_CHECKINS
        ).filter((item) => !isDeletedLegacyUser(item.userId, undefined, item.userName));
        const seedById = new Map(SEED_PROGRESS_CHECKINS.map((s) => [s.id, s]));
        const cachedById = new Map(cachedList.map((c) => [c.id, c]));

        const mergedFromFirestore = loaded.map((item) => {
          const cached = cachedById.get(item.id) || seedById.get(item.id);
          return cached
            ? {
                ...item,
                proteinGrams: cached.proteinGrams ?? item.proteinGrams,
                carbsGrams: cached.carbsGrams ?? item.carbsGrams,
                fatGrams: cached.fatGrams ?? item.fatGrams,
                totalMacrosGrams: cached.totalMacrosGrams ?? item.totalMacrosGrams,
                caloriesKcal: cached.caloriesKcal ?? item.caloriesKcal,
              }
            : item;
        });

        const presentIds = new Set(mergedFromFirestore.map((i) => i.id));
        const localOrSeedExtras = [
          ...cachedList.filter((c) => !presentIds.has(c.id)),
          ...SEED_PROGRESS_CHECKINS.filter(
            (s) => !presentIds.has(s.id) && !cachedById.has(s.id)
          ),
        ];

        const baseList =
          loaded.length > 0
            ? [...localOrSeedExtras, ...mergedFromFirestore]
            : localOrSeedExtras.length > 0
              ? localOrSeedExtras
              : SEED_PROGRESS_CHECKINS;

        const sorted = baseList
          .slice()
          .sort((a, b) => {
            const cmpDate = a.dateIso.localeCompare(b.dateIso);
            if (cmpDate !== 0) return cmpDate;
            return (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0);
          });
        setProgressCheckins(sorted);
        writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, sorted);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) {
          setIsUsingOfflineCache(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'progressCheckins');
      }
    );

    return () => {
      unsubOffers();
      unsubSlots();
      unsubSocial();
      unsubFreeEvents();
      unsubWorkoutLogs();
      unsubMealSchedules();
      unsubProgressCheckins();
    };
  }, [isOfflineMode]);

  // 3. Authenticated Community Listeners: Members, Bookings, Messages, Forum, Achievements
  useEffect(() => {
    if (!authReady || !currentUser || !auth.currentUser) {
      const cachedMembers = readOfflineCache<MemberProfile[]>(
        OFFLINE_CACHE_KEYS.MEMBERS,
        buildPrepopulatedMemberProfiles()
      );
      const memMap = new Map<string, MemberProfile>();
      for (const p of buildPrepopulatedMemberProfiles()) {
        if (!isAdminDeletedUser(p.uid, p.email)) memMap.set(p.uid, p);
      }
      for (const c of cachedMembers) {
        if (!isAdminDeletedUser(c.uid, c.email)) memMap.set(c.uid, c);
      }
      setMembers(Array.from(memMap.values()));

      const cachedBookings = readOfflineCache<Booking[]>(
        OFFLINE_CACHE_KEYS.BOOKINGS,
        PREPOPULATED_TEST_BOOKINGS
      );
      const bkMap = new Map<string, Booking>();
      for (const b of PREPOPULATED_TEST_BOOKINGS) bkMap.set(b.id, b);
      for (const c of cachedBookings) bkMap.set(c.id, c);
      setBookings(Array.from(bkMap.values()));
      setChannelMessages([]);
      setSentDirectMessages([]);
      setReceivedDirectMessages([]);
      setForumPosts(SEED_FORUM_POSTS);
      setForumReplies([]);
      setAchievements(SEED_ACHIEVEMENTS);
      return;
    }

    const membersQuery = query(collection(db, 'members'), where('visibility', '==', 'community'));
    const unsubMembers = onSnapshot(
      membersQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const list: MemberProfile[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MemberProfile, 'id'>),
          }))
          .filter((item) => !isDeletedLegacyUser(item.uid, item.email, item.displayName));
        const memMap = new Map<string, MemberProfile>();
        for (const p of buildPrepopulatedMemberProfiles()) {
          if (!isAdminDeletedUser(p.uid, p.email)) memMap.set(p.uid, p);
        }
        for (const item of list) {
          if (!isAdminDeletedUser(item.uid, item.email)) memMap.set(item.uid, item);
        }
        const merged = Array.from(memMap.values());
        setMembers(merged);
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, merged);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) {
          setIsUsingOfflineCache(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'members');
      }
    );

    const bookingsQuery = query(
      collection(db, 'bookings'),
      where('visibility', '==', 'community')
    );
    const unsubBookings = onSnapshot(
      bookingsQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const list: Booking[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Booking, 'id'>),
          }))
          .filter((item) => !isDeletedLegacyUser(item.userId, undefined, item.userName));
        if (snapshot.metadata.fromCache) {
          setIsUsingOfflineCache(true);
        }
        if (snapshot.metadata.hasPendingWrites) {
          setHasPendingOfflineSync(true);
        }
        const bkMap = new Map<string, Booking>();
        for (const b of PREPOPULATED_TEST_BOOKINGS) bkMap.set(b.id, b);
        for (const item of list) bkMap.set(item.id, item);
        const merged = Array.from(bkMap.values());
        setBookings(merged);
        writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, merged);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) {
          setIsUsingOfflineCache(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'bookings');
      }
    );

    const publicChannelsQuery = query(
      collection(db, 'messages'),
      where('channel', 'in', ['general', 'running_club', 'duo_finder', 'nutrition'])
    );
    const unsubPublicMsgs = onSnapshot(
      publicChannelsQuery,
      (snapshot) => {
        const list: CommunityMessage[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityMessage, 'id'>),
        }));
        setChannelMessages(list);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'messages');
      }
    );

    const sentDmQuery = query(
      collection(db, 'messages'),
      where('senderId', '==', currentUser.uid)
    );
    const unsubSentDm = onSnapshot(
      sentDmQuery,
      (snapshot) => {
        const list: CommunityMessage[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityMessage, 'id'>),
        }));
        setSentDirectMessages(list.filter((m) => m.channel === 'direct'));
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'messages');
      }
    );

    const receivedDmQuery = query(
      collection(db, 'messages'),
      where('recipientId', '==', currentUser.uid)
    );
    const unsubReceivedDm = onSnapshot(
      receivedDmQuery,
      (snapshot) => {
        const list: CommunityMessage[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityMessage, 'id'>),
        }));
        setReceivedDirectMessages(list.filter((m) => m.channel === 'direct'));
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'messages');
      }
    );

    const forumPostsQuery = query(
      collection(db, 'forumPosts'),
      where('visibility', '==', 'community')
    );
    const unsubForumPosts = onSnapshot(
      forumPostsQuery,
      (snapshot) => {
        const list: ForumPost[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ForumPost, 'id'>),
          }))
          .filter((item) => !isDeletedLegacyUser(item.authorId, undefined, item.authorName));
        const sorted = (list.length > 0 ? list : SEED_FORUM_POSTS)
          .slice()
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setForumPosts(sorted);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'forumPosts');
      }
    );

    const forumRepliesQuery = query(
      collection(db, 'forumReplies'),
      where('visibility', '==', 'community')
    );
    const unsubForumReplies = onSnapshot(
      forumRepliesQuery,
      (snapshot) => {
        const list: ForumReply[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ForumReply, 'id'>),
        }));
        const sorted = list
          .slice()
          .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
        setForumReplies(sorted);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'forumReplies');
      }
    );

    const achievementsQuery = query(
      collection(db, 'achievements'),
      where('visibility', '==', 'community')
    );
    const unsubAchievements = onSnapshot(
      achievementsQuery,
      (snapshot) => {
        const list: AchievementBadge[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AchievementBadge, 'id'>),
        }));
        const cachedLocal = readOfflineCache<AchievementBadge[]>(
          'collett_local_achievements_v1',
          SEED_ACHIEVEMENTS
        );
        const mergedMap = new Map<string, AchievementBadge>();
        for (const seedItem of SEED_ACHIEVEMENTS) mergedMap.set(seedItem.id, seedItem);
        for (const localItem of cachedLocal) mergedMap.set(localItem.id, localItem);
        for (const remoteItem of list) mergedMap.set(remoteItem.id, remoteItem);
        const mergedList = Array.from(mergedMap.values());
        setAchievements(mergedList);
        writeOfflineCache('collett_local_achievements_v1', mergedList);
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'achievements');
      }
    );

    const workoutTemplatesQuery = query(
      collection(db, 'workoutTemplates'),
      where('userId', '==', currentUser.uid)
    );
    const unsubWorkoutTemplates = onSnapshot(
      workoutTemplatesQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const loaded: WorkoutTemplate[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WorkoutTemplate, 'id'>),
          isCustom: true,
        }));
        registerCloudWorkoutTemplateIds(loaded.map((t) => t.id));
        if (loaded.length > 0) {
          mergeCloudAndLocalWorkoutTemplates(loaded);
          setSavedWorkoutTemplates(readAllSavedWorkoutTemplates());
        }
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'workoutTemplates');
      }
    );

    const runLogsQuery = query(
      collection(db, 'runLogs'),
      where('userId', '==', currentUser.uid)
    );
    const unsubRunLogs = onSnapshot(
      runLogsQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const loaded: RunLogEntry[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RunLogEntry, 'id'>),
        }));
        if (loaded.length > 0) {
          setRunLogs(mergeCloudAndLocalRunLogs(loaded, currentUser.uid));
        }
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'runLogs');
      }
    );

    const cycleLogsQuery = query(
      collection(db, 'cycleLogs'),
      where('userId', '==', currentUser.uid)
    );
    const unsubCycleLogs = onSnapshot(
      cycleLogsQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        const loaded: CycleLogEntry[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CycleLogEntry, 'id'>),
        }));
        if (loaded.length > 0) {
          setCycleLogs(mergeCloudAndLocalCycleLogs(loaded, currentUser.uid));
        }
      },
      (error) => {
        if (isFirestoreOfflineError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'cycleLogs');
      }
    );

    return () => {
      unsubMembers();
      unsubBookings();
      unsubPublicMsgs();
      unsubSentDm();
      unsubReceivedDm();
      unsubForumPosts();
      unsubForumReplies();
      unsubAchievements();
      unsubWorkoutTemplates();
      unsubRunLogs();
      unsubCycleLogs();
    };
  }, [authReady, currentUser]);

  // Listen to Consistency Streak updates from Fitness Tracker & localStorage changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStreakUpdated = (evt: Event) => {
      const customEvt = evt as CustomEvent<{
        verifiedCount?: number;
        isBadgeUnlocked?: boolean;
        reset?: boolean;
      }>;
      setStreakBadgeSyncTick((prev) => prev + 1);

      const activeUid = currentUser?.uid || 'client_personal_log';
      const activeName = (
        profileDisplayName ||
        currentUser?.displayName ||
        currentUser?.email?.split('@')[0] ||
        'Club Member'
      )
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

      if (customEvt.detail?.reset) {
        setAchievements((prev) => {
          const filtered = prev.filter(
            (b) =>
              !(
                (b.userId === activeUid || b.userId === 'client_personal_log') &&
                b.badgeCode === 'consistency_streak'
              )
          );
          writeOfflineCache('collett_local_achievements_v1', filtered);
          return filtered;
        });
        return;
      }

      const streakStatus = getConsistencyStreakStorageStatus();
      if (customEvt.detail?.isBadgeUnlocked || streakStatus.isUnlocked) {
        const streakBadge: AchievementBadge = {
          id: sanitizeId(`badge_consistency_streak_${activeUid.slice(0, 10)}`),
          userId: activeUid,
          userName: activeName,
          badgeCode: 'consistency_streak',
          badgeTitle: 'Consistency Streak',
          category: 'challenge_completed',
          detail: `7/7 Days Verified (${
            streakStatus.unlockedDateLabel || 'Unlocked in Fitness Tracker'
          }) · 100% Macro Adherence`,
          visibility: 'community',
        };
        setAchievements((prev) => {
          const withoutOld = prev.filter(
            (b) =>
              !(
                b.userId === activeUid &&
                b.badgeCode === 'consistency_streak'
              )
          );
          const next = [streakBadge, ...withoutOld];
          writeOfflineCache('collett_local_achievements_v1', next);
          return next;
        });
      }
    };

    const handleMacroOrStorageRefresh = () => {
      setCustomAdminBadges(loadCustomAdminBadges());
      setStreakBadgeSyncTick((prev) => prev + 1);
    };

    window.addEventListener('collett-streak-updated', handleStreakUpdated);
    window.addEventListener('collett-macro-targets-updated', handleMacroOrStorageRefresh);
    window.addEventListener(CUSTOM_BADGES_UPDATED_EVENT, handleMacroOrStorageRefresh);
    window.addEventListener('storage', handleMacroOrStorageRefresh);
    return () => {
      window.removeEventListener('collett-streak-updated', handleStreakUpdated);
      window.removeEventListener('collett-macro-targets-updated', handleMacroOrStorageRefresh);
      window.removeEventListener(CUSTOM_BADGES_UPDATED_EVENT, handleMacroOrStorageRefresh);
      window.removeEventListener('storage', handleMacroOrStorageRefresh);
    };
  }, [currentUser, profileDisplayName]);

  // Derived Filtered Lists & Lookups — Auto-evaluates all 9 BADGE_CATALOG milestones in real time
  const badgesByUserId = useMemo(() => {
    const map: Record<string, AchievementBadge[]> = {};
    const addBadgeIfMissing = (uid: string, badge: AchievementBadge) => {
      if (!uid) return;
      if (!map[uid]) map[uid] = [];
      const existingIdx = map[uid].findIndex((b) => b.badgeCode === badge.badgeCode);
      if (existingIdx === -1) {
        map[uid].push(badge);
      }
    };

    // 1. Seed & explicitly stored/claimed badges
    achievements.forEach((b) => {
      addBadgeIfMissing(b.userId, b);
    });

    // 2. Check Consistency Streak storage status from Fitness Tracker
    const streakStatus = getConsistencyStreakStorageStatus();
    const activeUid = currentUser?.uid || 'client_personal_log';
    const activeDisplayName = (
      profileDisplayName ||
      currentUser?.displayName ||
      currentUser?.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    // Build candidate user profiles to evaluate (all club members + active user)
    const candidateUsersMap = new Map<
      string,
      { uid: string; displayName: string; member?: MemberProfile }
    >();
    members.forEach((m) => {
      candidateUsersMap.set(m.uid, {
        uid: m.uid,
        displayName: m.displayName || 'Club Member',
        member: m,
      });
    });
    if (!candidateUsersMap.has(activeUid)) {
      candidateUsersMap.set(activeUid, {
        uid: activeUid,
        displayName: activeDisplayName,
        member: members.find((m) => m.uid === activeUid),
      });
    }
    if (!candidateUsersMap.has('client_personal_log')) {
      candidateUsersMap.set('client_personal_log', {
        uid: 'client_personal_log',
        displayName: activeDisplayName,
        member: members.find((m) => m.uid === activeUid),
      });
    }

    candidateUsersMap.forEach(({ uid, displayName, member }) => {
      const isCurrentActiveUser =
        uid === activeUid || uid === 'client_personal_log';
      const nameLower = displayName.trim().toLowerCase();

      const userConfirmedBookings = bookings.filter(
        (bk) =>
          bk.status === 'confirmed' &&
          (bk.userId === uid ||
            bk.partnerId === uid ||
            (nameLower.length > 1 && bk.userName.toLowerCase() === nameLower))
      );

      const userWorkouts = workoutLogs.filter(
        (w) =>
          w.userId === uid ||
          (isCurrentActiveUser && w.userId === 'client_personal_log') ||
          (nameLower.length > 1 && w.userName.toLowerCase() === nameLower)
      );

      const userMeals = mealSchedules.filter(
        (m) =>
          m.userId === uid ||
          (isCurrentActiveUser && m.userId === 'client_personal_log') ||
          (nameLower.length > 1 && m.userName.toLowerCase() === nameLower)
      );

      const userCheckins = progressCheckins.filter(
        (c) =>
          c.userId === uid ||
          (isCurrentActiveUser && c.userId === 'client_personal_log') ||
          (nameLower.length > 1 && c.userName.toLowerCase() === nameLower)
      );

      const userParkrunRsvps = freeEventRsvps.filter(
        (r) =>
          r.userId === uid ||
          (nameLower.length > 1 && r.userName.toLowerCase() === nameLower)
      );

      const userForumPosts = forumPosts.filter(
        (fp) =>
          fp.authorId === uid ||
          (nameLower.length > 1 && fp.authorName.toLowerCase() === nameLower)
      );

      const totalCompletedSessions = Math.max(
        member?.sessionsCompleted || 0,
        userConfirmedBookings.length + userWorkouts.length
      );

      // Badge 1: First Rack Check-In (first_session)
      if (
        totalCompletedSessions >= 1 ||
        userConfirmedBookings.length >= 1 ||
        userWorkouts.length >= 1 ||
        userCheckins.length >= 1
      ) {
        addBadgeIfMissing(uid, {
          id: `auto_first_session_${uid}`,
          userId: uid,
          userName: displayName,
          badgeCode: 'first_session',
          badgeTitle: 'First Rack Check-In',
          category: 'session_milestone',
          detail:
            userConfirmedBookings[0]
              ? `Completed First Session · ${userConfirmedBookings[0].offerTitle}`
              : userWorkouts[0]
                ? `Logged First Workout · ${userWorkouts[0].exerciseName}`
                : 'Completed First Studio Session',
          visibility: 'community',
        });
      }

      // Badge 2: 5-Session Consistency Squad (five_club)
      if (totalCompletedSessions >= 5) {
        addBadgeIfMissing(uid, {
          id: `auto_five_club_${uid}`,
          userId: uid,
          userName: displayName,
          badgeCode: 'five_club',
          badgeTitle: '5-Session Consistency Squad',
          category: 'session_milestone',
          detail: `${totalCompletedSessions} Training Sessions Completed`,
          visibility: 'community',
        });
      }

      // Badge 3: 10-Session Iron Regular (ten_club)
      if (totalCompletedSessions >= 10) {
        addBadgeIfMissing(uid, {
          id: `auto_ten_club_${uid}`,
          userId: uid,
          userName: displayName,
          badgeCode: 'ten_club',
          badgeTitle: '10-Session Iron Regular',
          category: 'session_milestone',
          detail: `${totalCompletedSessions} Studio Sessions Completed`,
          visibility: 'community',
        });
      }

      // Badge 4: Locked-In Duo Partner (duo_partner)
      const duoBooking = userConfirmedBookings.find(
        (bk) =>
          bk.bookingType === 'duo' ||
          bk.bookingType === 'group' ||
          bk.spotsBooked >= 2 ||
          (bk.partnerId && bk.partnerId !== 'none')
      );
      if (
        duoBooking ||
        (member?.goal === 'Duo Sessions' && totalCompletedSessions >= 2)
      ) {
        addBadgeIfMissing(uid, {
          id: `auto_duo_partner_${uid}`,
          userId: uid,
          userName: displayName,
          badgeCode: 'duo_partner',
          badgeTitle: 'Locked-In Duo Partner',
          category: 'session_milestone',
          detail: duoBooking
            ? `Duo/Squad Session with ${duoBooking.partnerName || 'Training Partner'}`
            : 'Completed Shared Duo Training Block',
          visibility: 'community',
        });
      }

      // Badge 5: Irchester parkrun & Run Club Pacer (run_club_pacer)
      const runWorkout = userWorkouts.find((w) =>
        w.exerciseName.toLowerCase().includes('5k') ||
        w.exerciseName.toLowerCase().includes('run')
      );
      const runBooking = userConfirmedBookings.find((bk) =>
        /run|parkrun|conditioning/i.test(bk.offerTitle)
      );
      if (
        userParkrunRsvps.length > 0 ||
        Boolean(runWorkout) ||
        Boolean(runBooking) ||
        member?.goal === 'Running Club'
      ) {
        addBadgeIfMissing(uid, {
          id: `auto_run_club_pacer_${uid}`,
          userId: uid,
          userName: displayName,
          badgeCode: 'run_club_pacer',
          badgeTitle: 'Irchester parkrun & Run Club Pacer',
          category: 'challenge_completed',
          detail: userParkrunRsvps[0]
            ? `Saturday Irchester parkrun · ${userParkrunRsvps[0].paceGroup}`
            : runWorkout
              ? `Logged ${runWorkout.exerciseName} (${formatDateDdMmYyyy(runWorkout.dateIso)})`
              : 'Saturday Irchester parkrun 5K Finisher',
          visibility: 'community',
        });
      }

      // Badge 6: 7-Day Protein & Macro Streak (macro_streak)
      const distinctMealDays = new Set(userMeals.map((m) => m.dateIso)).size;
      if (
        (isCurrentActiveUser &&
          (streakStatus.isUnlocked || streakStatus.verifiedDaysCount >= 7)) ||
        distinctMealDays >= 7 ||
        (member?.challengesCompleted || 0) >= 2
      ) {
        addBadgeIfMissing(uid, {
          id: `auto_macro_streak_${uid}`,
          userId: uid,
          userName: displayName,
          badgeCode: 'macro_streak',
          badgeTitle: '7-Day Protein & Macro Streak',
          category: 'challenge_completed',
          detail:
            isCurrentActiveUser && streakStatus.isUnlocked
              ? `7/7 Macro Days Verified in Fitness Tracker (${
                  streakStatus.unlockedDateLabel || 'Active'
                })`
              : `${Math.max(7, distinctMealDays)} Days of Macro Targets Logged`,
          visibility: 'community',
        });
      }

      // Badge 7: Consistency Streak (consistency_streak)
      if (
        isCurrentActiveUser &&
        (streakStatus.isUnlocked || streakStatus.verifiedDaysCount >= 7)
      ) {
        const streakDetail = `7/7 Days Verified in Fitness Tracker (${
          streakStatus.unlockedDateLabel || 'Unlocked'
        }) · 100% Macro Adherence`;
        const existingIdx = (map[uid] || []).findIndex(
          (b) => b.badgeCode === 'consistency_streak'
        );
        const badgeObj: AchievementBadge = {
          id: `auto_consistency_streak_${uid}`,
          userId: uid,
          userName: displayName,
          badgeCode: 'consistency_streak',
          badgeTitle: 'Consistency Streak',
          category: 'challenge_completed',
          detail: streakDetail,
          visibility: 'community',
        };
        if (existingIdx >= 0) {
          map[uid][existingIdx] = badgeObj;
        } else {
          addBadgeIfMissing(uid, badgeObj);
        }
      }

      // Badge 8: Compound Lift / Cardio PB (heavy_lifter_pb)
      const topWorkout = userWorkouts
        .slice()
        .sort((a, b) => b.weightKg - a.weightKg || b.totalVolumeKg - a.totalVolumeKg)[0];
      const topCheckin = userCheckins
        .slice()
        .sort((a, b) => b.benchmarkLiftKg - a.benchmarkLiftKg)[0];
      if (
        topWorkout ||
        (topCheckin && topCheckin.benchmarkLiftKg > 0) ||
        (member?.personalBestsCount || 0) >= 1 ||
        Boolean(member?.latestPbSummary)
      ) {
        const pbDetail = topWorkout
          ? `${topWorkout.exerciseName}: ${topWorkout.sets}×${topWorkout.reps} @ ${topWorkout.weightKg}kg`
          : topCheckin && topCheckin.benchmarkLiftKg > 0
            ? `Benchmark Lift PB: ${topCheckin.benchmarkLiftKg}kg (${topCheckin.bodyweightKg}kg BW)`
            : member?.latestPbSummary || 'New Personal Best Logged';
        addBadgeIfMissing(uid, {
          id: `auto_heavy_lifter_pb_${uid}`,
          userId: uid,
          userName: displayName,
          badgeCode: 'heavy_lifter_pb',
          badgeTitle: 'Compound Lift / Cardio PB',
          category: 'personal_best',
          detail: pbDetail.slice(0, BLUEPRINT_CONSTRAINTS.BADGE_DETAIL_MAX),
          visibility: 'community',
        });
      }

      // Badge 9: Community Meetup Organizer (meetup_host)
      if (userForumPosts.length > 0) {
        addBadgeIfMissing(uid, {
          id: `auto_meetup_host_${uid}`,
          userId: uid,
          userName: displayName,
          badgeCode: 'meetup_host',
          badgeTitle: 'Community Meetup Organizer',
          category: 'challenge_completed',
          detail: `Hosted "${userForumPosts[0].title.slice(0, 48)}"`,
          visibility: 'community',
        });
      }

      // Evaluate all Admin-created custom badges and custom parameter overrides
      customAdminBadges.forEach((customBadge) => {
        if (!customBadge.active) return;
        const evalRes = evaluateBadgeParameterForUser(customBadge, {
          uid,
          userName: displayName,
          member,
          userBookings: userConfirmedBookings,
          userWorkouts,
          userMeals,
          userCheckins,
          userParkruns: userParkrunRsvps,
          userForumPosts,
          verifiedStreakDaysCount: isCurrentActiveUser ? streakStatus.verifiedDaysCount : 0,
          isStreakUnlocked: isCurrentActiveUser ? streakStatus.isUnlocked : false,
        });

        // If built-in badge has custom Admin parameters override and didn't meet the new threshold, remove auto-earned unless explicitly claimed in achievements
        if (customBadge.isBuiltInOverride && !evalRes.unlocked) {
          const explicitlyClaimed = achievements.some(
            (a) => a.userId === uid && a.badgeCode === customBadge.code
          );
          if (!explicitlyClaimed && map[uid]) {
            map[uid] = map[uid].filter((b) => b.badgeCode !== customBadge.code);
          }
          return;
        }

        if (evalRes.unlocked) {
          addBadgeIfMissing(uid, {
            id: `auto_custom_${customBadge.code}_${uid}`,
            userId: uid,
            userName: displayName,
            badgeCode: customBadge.code,
            badgeTitle: customBadge.title,
            category: customBadge.category,
            detail: (evalRes.earnedDetail || customBadge.defaultDetail).slice(
              0,
              BLUEPRINT_CONSTRAINTS.BADGE_DETAIL_MAX
            ),
            visibility: 'community',
          });
        }
      });
    });

    // Ensure currentUser.uid and 'client_personal_log' share the same resolved badge list
    if (currentUser?.uid && map['client_personal_log']) {
      map['client_personal_log'].forEach((b) =>
        addBadgeIfMissing(currentUser.uid, { ...b, userId: currentUser.uid })
      );
    }
    if (currentUser?.uid && map[currentUser.uid]) {
      map[currentUser.uid].forEach((b) =>
        addBadgeIfMissing('client_personal_log', { ...b, userId: 'client_personal_log' })
      );
    }

    return map;
  }, [
    achievements,
    customAdminBadges,
    streakBadgeSyncTick,
    currentUser,
    profileDisplayName,
    members,
    bookings,
    workoutLogs,
    mealSchedules,
    progressCheckins,
    freeEventRsvps,
    forumPosts,
  ]);

  const memberRecentActivityByUid = useMemo(() => {
    const map: Record<
      string,
      {
        timestampMs: number;
        activityLabel: string;
        dateIso: string;
      }
    > = {};

    const parseIsoMs = (dateIso?: string): number => {
      if (!dateIso) return 0;
      const parsed = Date.parse(`${dateIso}T12:00:00`);
      return Number.isNaN(parsed) ? 0 : parsed;
    };

    const todayMs = Date.now();

    members.forEach((m, idx) => {
      let bestMs = m.updatedAt?.toMillis?.() ?? m.createdAt?.toMillis?.() ?? 0;
      let bestLabel = m.latestPbSummary
        ? `Updated PB · ${m.latestPbSummary}`
        : `Active in ${m.goal}`;
      let bestDateIso = '';

      // 1. Check workout logs
      workoutLogs.forEach((w) => {
        if (
          w.userId === m.uid ||
          w.userName.toLowerCase() === m.displayName.toLowerCase()
        ) {
          const ts = Math.max(w.createdAt?.toMillis?.() ?? 0, parseIsoMs(w.dateIso));
          if (ts >= bestMs) {
            bestMs = ts;
            bestDateIso = w.dateIso;
            bestLabel = `Logged ${w.exerciseName} (${w.sets}×${w.reps} @ ${w.weightKg}kg)`;
          }
        }
      });

      // 2. Check meal schedules
      mealSchedules.forEach((meal) => {
        if (
          meal.userId === m.uid ||
          meal.userName.toLowerCase() === m.displayName.toLowerCase()
        ) {
          const ts = Math.max(meal.createdAt?.toMillis?.() ?? 0, parseIsoMs(meal.dateIso));
          if (ts >= bestMs) {
            bestMs = ts;
            bestDateIso = meal.dateIso;
            bestLabel = `Logged ${meal.mealSlot}: ${meal.scheduleTitle} (${meal.caloriesKcal} kcal)`;
          }
        }
      });

      // 3. Check progress check-ins
      progressCheckins.forEach((chk) => {
        if (
          chk.userId === m.uid ||
          chk.userName.toLowerCase() === m.displayName.toLowerCase()
        ) {
          const ts = Math.max(chk.createdAt?.toMillis?.() ?? 0, parseIsoMs(chk.dateIso));
          if (ts >= bestMs) {
            bestMs = ts;
            bestDateIso = chk.dateIso;
            bestLabel = `Check-in: ${chk.bodyweightKg}kg BW · ${chk.readinessScore}/10 readiness`;
          }
        }
      });

      // 4. Check confirmed bookings
      bookings.forEach((bk) => {
        if (
          bk.status === 'confirmed' &&
          (bk.userId === m.uid ||
            bk.partnerId === m.uid ||
            bk.userName.toLowerCase() === m.displayName.toLowerCase())
        ) {
          const ts = Math.max(
            bk.updatedAt?.toMillis?.() ?? 0,
            bk.createdAt?.toMillis?.() ?? 0,
            parseIsoMs(bk.dateIso)
          );
          if (ts >= bestMs) {
            bestMs = ts;
            bestDateIso = bk.dateIso;
            bestLabel = `Booked ${bk.offerTitle} (${formatDateDdMmYyyy(bk.dateIso)})`;
          }
        }
      });

      // 5. Check forum posts
      forumPosts.forEach((fp) => {
        if (
          fp.authorId === m.uid ||
          fp.authorName.toLowerCase() === m.displayName.toLowerCase()
        ) {
          const ts = Math.max(
            fp.updatedAt?.toMillis?.() ?? 0,
            fp.createdAt?.toMillis?.() ?? 0
          );
          if (ts >= bestMs && ts > 0) {
            bestMs = ts;
            bestLabel = `Posted in Forum: "${fp.title}"`;
          }
        }
      });

      // 6. Check messages
      [...channelMessages, ...sentDirectMessages, ...receivedDirectMessages].forEach((msg) => {
        if (msg.senderId === m.uid) {
          const ts = msg.createdAt?.toMillis?.() ?? 0;
          if (ts >= bestMs && ts > 0) {
            bestMs = ts;
            bestLabel =
              msg.channel === 'direct'
                ? 'Sent a direct message'
                : `Posted in #${msg.channel} channel`;
          }
        }
      });

      // Fallback deterministic recent timestamp for seed profiles without explicit Firestore timestamps
      if (bestMs === 0) {
        const fallbackHoursAgo = ((idx * 7 + (m.sessionsCompleted % 5)) % 48) + 1;
        bestMs = todayMs - fallbackHoursAgo * 3600 * 1000;
        const fallbackDate = new Date(bestMs).toISOString().slice(0, 10);
        bestDateIso = fallbackDate;
        bestLabel = m.latestPbSummary
          ? `Studio PB: ${m.latestPbSummary}`
          : `Completed ${m.goal} session`;
      } else if (!bestDateIso) {
        bestDateIso = new Date(bestMs).toISOString().slice(0, 10);
      }

      map[m.uid] = {
        timestampMs: bestMs,
        activityLabel: bestLabel,
        dateIso: bestDateIso,
      };
    });

    return map;
  }, [
    members,
    workoutLogs,
    mealSchedules,
    progressCheckins,
    bookings,
    forumPosts,
    channelMessages,
    sentDirectMessages,
    receivedDirectMessages,
  ]);

  const searchedMembers = useMemo(() => {
    const q = memberSearchQuery.trim().toLowerCase();
    const filtered = members.filter((m) => {
      if (memberGoalFilter !== 'all' && m.goal !== memberGoalFilter) return false;
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.goal.toLowerCase().includes(q) ||
        m.bio.toLowerCase().includes(q) ||
        (m.socialHandle || '').toLowerCase().includes(q) ||
        (m.latestPbSummary || '').toLowerCase().includes(q)
      );
    });

    return filtered.slice().sort((a, b) => {
      if (memberSortBy === 'recent_activity') {
        const aRecent = memberRecentActivityByUid[a.uid]?.timestampMs ?? 0;
        const bRecent = memberRecentActivityByUid[b.uid]?.timestampMs ?? 0;
        if (bRecent !== aRecent) return bRecent - aRecent;
        return (b.sessionsCompleted || 0) - (a.sessionsCompleted || 0);
      }
      // Default: 'sessions_completed'
      const sessionDiff = (b.sessionsCompleted || 0) - (a.sessionsCompleted || 0);
      if (sessionDiff !== 0) return sessionDiff;
      const aRecent = memberRecentActivityByUid[a.uid]?.timestampMs ?? 0;
      const bRecent = memberRecentActivityByUid[b.uid]?.timestampMs ?? 0;
      return bRecent - aRecent;
    });
  }, [
    members,
    memberSearchQuery,
    memberGoalFilter,
    memberSortBy,
    memberRecentActivityByUid,
  ]);

  const activeDmPartner = useMemo(() => {
    if (!selectedDmPartnerUid) {
      return members.find((m) => m.uid !== currentUser?.uid) || members[0] || null;
    }
    return members.find((m) => m.uid === selectedDmPartnerUid) || null;
  }, [members, selectedDmPartnerUid, currentUser]);

  const activeDmConversation = useMemo(() => {
    const mergedMap = new Map<string, CommunityMessage>();
    sentDirectMessages.forEach((m) => mergedMap.set(m.id, m));
    receivedDirectMessages.forEach((m) => mergedMap.set(m.id, m));
    const allDms = Array.from(mergedMap.values());

    if (!activeDmPartner) {
      return allDms.sort(
        (a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0)
      );
    }

    return allDms
      .filter(
        (m) =>
          (m.senderId === currentUser?.uid && m.recipientId === activeDmPartner.uid) ||
          (m.senderId === activeDmPartner.uid && m.recipientId === currentUser?.uid) ||
          (activeDmPartner.uid === currentUser?.uid && m.senderId === currentUser?.uid)
      )
      .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
  }, [sentDirectMessages, receivedDirectMessages, activeDmPartner, currentUser]);

  const filteredOffers = useMemo(() => {
    if (offerFilter === 'all') return offers;
    return offers.filter((o) => o.category === offerFilter);
  }, [offers, offerFilter]);

  const favoriteTrainingOffer = useMemo<TrainingOffer | null>(() => {
    if (offers.length === 0) return null;
    if (favoriteOfferId) {
      const explicitMatch = offers.find((o) => o.id === favoriteOfferId);
      if (explicitMatch) return explicitMatch;
    }
    const goalCategoryMap: Record<MemberGoal, OfferCategory> = {
      'Strength Training': 'strength',
      'Duo Sessions': 'duo',
      'Weight Loss & Nutrition': 'nutrition_group',
      'Running Club': 'running_club',
    };
    const preferredCategory = goalCategoryMap[profileGoal] || 'strength';
    return offers.find((o) => o.category === preferredCategory) || offers[0];
  }, [offers, favoriteOfferId, profileGoal]);

  const handleSetFavoriteOffer = (offerId: string) => {
    setFavoriteOfferId(offerId);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('collett_favorite_offer_id_v1', offerId);
      } catch {
        // ignore storage errors
      }
    }
  };

  const handleInsertInstantFavoriteOfferInvite = (overrideOfferId?: string) => {
    const targetOffer =
      (overrideOfferId ? offers.find((o) => o.id === overrideOfferId) : null) ||
      favoriteTrainingOffer ||
      offers[0];
    if (!targetOffer) return;

    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://collett-pt.app';
    const offerUrl = `${origin}/#offers?offer=${encodeURIComponent(targetOffer.id)}`;
    const partnerFirstName = activeDmPartner?.displayName
      ? activeDmPartner.displayName.split(' ')[0]
      : 'mate';
    const inviteSnippet = `Hey ${partnerFirstName}! Join me for my favourite training offer — ${
      targetOffer.title
    } (${formatGBP(targetOffer.pricePence)} · ${targetOffer.durationMinutes} min): ${offerUrl}`;

    setDmText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed || trimmed.includes('#offers?offer=')) {
        return inviteSnippet.slice(0, BLUEPRINT_CONSTRAINTS.MESSAGE_TEXT_MAX);
      }
      return `${trimmed} — ${ targetOffer.title }: ${offerUrl}`.slice(
        0,
        BLUEPRINT_CONSTRAINTS.MESSAGE_TEXT_MAX
      );
    });

    // If no slot is attached yet, pre-select the next open diary slot for this favorite offer
    if (dmLinkedSlotId === 'none') {
      const matchingSlot = slots.find(
        (s) =>
          (s.offerId === targetOffer.id || s.category === targetOffer.category) &&
          s.maxCapacity - s.bookedCount > 0
      );
      if (matchingSlot) {
        setDmLinkedSlotId(matchingSlot.id);
      }
    }

    window.setTimeout(() => {
      dmInputRef.current?.focus();
    }, 20);
  };

  const calendarWeeks = useMemo(
    () => generateCalendarWeeks(calendarStartWeekOffset, 5),
    [calendarStartWeekOffset]
  );

  const calendarSlots = useMemo(
    () => getMergedCalendarSlotsForWeeks(calendarWeeks, slots, offers),
    [calendarWeeks, slots, offers]
  );

  const availableDates = useMemo(() => {
    const set = new Set<string>();
    calendarSlots.forEach((s) => set.add(s.dateIso));
    return Array.from(set).sort();
  }, [calendarSlots]);

  const filteredSlots = useMemo(() => {
    return calendarSlots.filter((slot) => {
      if (diaryCategoryFilter !== 'all' && slot.category !== diaryCategoryFilter) return false;
      if (diaryDateFilter !== 'all' && slot.dateIso !== diaryDateFilter) return false;
      return true;
    });
  }, [calendarSlots, diaryCategoryFilter, diaryDateFilter]);

  const calendarSlotsByDateIso = useMemo(() => {
    const map: Record<string, DiarySlot[]> = {};
    calendarSlots.forEach((slot) => {
      if (diaryCategoryFilter !== 'all' && slot.category !== diaryCategoryFilter) return;
      if (!map[slot.dateIso]) map[slot.dateIso] = [];
      map[slot.dateIso].push(slot);
    });
    return map;
  }, [calendarSlots, diaryCategoryFilter]);

  const selectedDaySlots = useMemo(() => {
    return calendarSlotsByDateIso[selectedCalendarDateIso] || [];
  }, [calendarSlotsByDateIso, selectedCalendarDateIso]);

  const bookingsBySlotId = useMemo(() => {
    const memberByUid: Record<string, MemberProfile> = {};
    members.forEach((m) => {
      memberByUid[m.uid] = m;
    });
    const map: Record<string, Booking[]> = {};
    bookings
      .filter((b) => b.status === 'confirmed')
      .forEach((b) => {
        const isMyBooking = Boolean(currentUser && b.userId === currentUser.uid);
        const ownerAllowsSharing = memberByUid[b.userId]?.shareBookingsWithCommunity !== false;
        const bookingAllowsSharing = b.sharedWithCommunity !== false;
        if (!isMyBooking && (!ownerAllowsSharing || !bookingAllowsSharing)) {
          return;
        }
        if (!map[b.slotId]) map[b.slotId] = [];
        map[b.slotId].push(b);
      });
    return map;
  }, [bookings, members, currentUser]);

  const visibleChannelMessages = useMemo(() => {
    return channelMessages
      .filter((m) => m.channel === activeChannel)
      .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
  }, [activeChannel, channelMessages]);

  const filteredForumPosts = useMemo(() => {
    if (forumCategoryFilter === 'all') return forumPosts;
    return forumPosts.filter((p) => p.category === forumCategoryFilter);
  }, [forumPosts, forumCategoryFilter]);

  const repliesByPostId = useMemo(() => {
    const map: Record<string, ForumReply[]> = {};
    forumReplies.forEach((r) => {
      if (!map[r.postId]) map[r.postId] = [];
      map[r.postId].push(r);
    });
    return map;
  }, [forumReplies]);

  // Page Navigation Helpers (URL path & hash sync for Direct Links, Back/Forward, and Search Crawlers)
  useEffect(() => {
    const syncRouteFromLocation = () => {
      const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
      const hash = window.location.hash.toLowerCase();

      if (path === '/terms-and-conditions' || hash === '#terms-and-conditions') {
        setActivePage('terms-and-conditions');
      } else if (
        path === '/data-protection' ||
        path === '/privacy-policy' ||
        hash === '#data-protection'
      ) {
        setActivePage('data-protection');
      } else if (path === '/cookies-policy' || hash === '#cookies-policy') {
        setActivePage('cookies-policy');
      } else if (path === '/ai-meal-scanner' || hash === '#meal-photo-ai') {
        setActivePage('meal-photo-ai');
      } else if (path === '/ai-meal-planner' || hash === '#meal-tracker-pro') {
        setActivePage('meal-tracker-pro');
      } else if (hash === '#home' || (path === '' && !hash)) {
        setActivePage('home');
      } else if (
        isPureAdminOnly &&
        [
          '#client-profile',
          '#workout-schedule',
          '#fitness-tracker',
          '#fitness-tracker-2',
          '#fitness-hub',
          '#social-badges',
          '#community',
        ].includes(hash)
      ) {
        setActivePage('training-offers');
        setActiveAnalyticsSectionKey('admin');
      } else if (hash === '#accounts' && isTrainerAdmin) {
        setActivePage('admin-accounts');
        setActiveAnalyticsSectionKey('accounts');
      } else if (hash === '#client-profile') {
        setActivePage('client-profile');
      } else if (hash === '#workout-schedule') {
        setActivePage('workout-schedule');
      } else if (hash === '#admin' && !isTrainerAdmin) {
        setActivePage('home');
      } else if (
        [
          '#training-offers',
          '#offers',
          '#diary',
          '#booking-system-3',
          '#fitness-hub',
          '#free-parkrun',
          '#community',
          '#social-badges',
          '#admin',
        ].includes(hash)
      ) {
        setActivePage('training-offers');
      }
    };
    window.addEventListener('hashchange', syncRouteFromLocation);
    window.addEventListener('popstate', syncRouteFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncRouteFromLocation);
      window.removeEventListener('popstate', syncRouteFromLocation);
    };
  }, [isTrainerAdmin, isPureAdminOnly, isRegisteredClient]);

  // Dynamically synchronize document title, description, OG/Twitter meta & canonical URL per page for Google Search
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const seoByPage: Record<string, { title: string; description: string; path?: string }> = {
      home: {
        title: 'JSC PT & Performance | Personal Training Raunds & Rushden',
        description:
          'Private 1-on-1 & small-group personal training in Raunds & Rushden, Northamptonshire. Coaching, £6/hr fitness classes, AI meal scanner & custom nutrition plans.',
        path: '/',
      },
      'meal-photo-ai': {
        title: 'AI Meal Scanner & Calorie Tracker | JSC PT & Performance',
        description:
          'Photograph any plate or snack for instant calorie, protein, carb, sugar & salt analysis powered by JSC PT & Performance AI Meal Scanner.',
        path: '/ai-meal-scanner',
      },
      'meal-tracker-pro': {
        title: 'AI Meal Planner & UK Supermarket Shopping Lists | JSC PT & Performance',
        description:
          'Generate bespoke 7 & 14-day macro-calibrated meal plans with UK supermarket price comparisons and zero-waste shopping lists.',
        path: '/ai-meal-planner',
      },
      'terms-and-conditions': {
        title: 'Terms & Conditions | JSC PT & Performance',
        description:
          'Terms and Conditions governing personal training bookings, coaching memberships, and digital nutrition tools at JSC PT & Performance (jscpersonaltraining.co.uk).',
        path: '/terms-and-conditions',
      },
      'data-protection': {
        title: 'Data Protection Policy (UK GDPR) | JSC PT & Performance',
        description:
          'UK GDPR Data Protection and Privacy Policy explaining how JSC PT & Performance collects, protects, and manages client and visitor personal data.',
        path: '/data-protection',
      },
      'cookies-policy': {
        title: 'Cookies Policy | JSC PT & Performance',
        description:
          'Cookies and browser storage policy for JSC PT & Performance detailing essential authentication, preferences, and PECR compliance.',
        path: '/cookies-policy',
      },
    };
    const meta = seoByPage[activePage] || {
      title: 'JSC PT & Performance | Personal Training & Coaching Diary',
      description:
        'Book 1-on-1 personal training, £6/hr group squads, and track fitness & nutrition in Raunds and Rushden with JSC PT & Performance.',
    };
    document.title = meta.title;

    const canonicalUrl = `${window.location.origin}${meta.path || window.location.pathname}`;
    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };
    upsertMeta('name', 'description', meta.description);
    upsertMeta('property', 'og:title', meta.title);
    upsertMeta('property', 'og:description', meta.description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('name', 'twitter:title', meta.title);
    upsertMeta('name', 'twitter:description', meta.description);

    let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.rel = 'canonical';
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = canonicalUrl;
  }, [activePage]);

  // Tick every 1 second for the real-time countdown timer in the header banner
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setCurrentTimeMs(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Re-evaluate header countdown immediately when Bespoke Schedule changes
  useEffect(() => {
    const onBespokeUpdate = () => setBespokeScheduleVersion((v) => v + 1);
    window.addEventListener(BESPOKE_SCHEDULE_UPDATED_EVENT, onBespokeUpdate);
    window.addEventListener('storage', onBespokeUpdate);
    return () => {
      window.removeEventListener(BESPOKE_SCHEDULE_UPDATED_EVENT, onBespokeUpdate);
      window.removeEventListener('storage', onBespokeUpdate);
    };
  }, []);

  const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

  // Evaluate booked sessions for the current user (confirmed bookings + bespoke schedule)
  const upcomingUserSessionReminders = useMemo(() => {
    const activeUserNameLower = (
      profileDisplayName ||
      currentUser?.displayName ||
      ''
    )
      .trim()
      .toLowerCase();

    // 1. Confirmed bookings belonging to the signed-in user (or all confirmed bookings on this client)
    const userConfirmed = bookings.filter((b) => {
      if (b.status !== 'confirmed') return false;
      if (currentUser) {
        return (
          b.userId === currentUser.uid ||
          b.partnerId === currentUser.uid ||
          (activeUserNameLower.length > 1 && b.userName.toLowerCase() === activeUserNameLower)
        );
      }
      return true;
    });

    // 2. Also include any upcoming slots in the user's Bespoke Schedule if they haven't completed checkout yet
    const bespokeItems = loadBespokeSchedule();
    const bespokeAsBookings: Booking[] = bespokeItems.map((item) => ({
      id: `bespoke_${item.slot.id}`,
      slotId: item.slot.id,
      offerTitle: item.slot.offerTitle,
      dateIso: item.slot.dateIso,
      startTime: item.slot.startTime,
      userId: currentUser?.uid || 'guest',
      userName: profileDisplayName || currentUser?.displayName || 'Club Member',
      bookingType: 'individual',
      spotsBooked: 1,
      partnerId: 'none',
      partnerName: 'Bespoke Schedule Slot',
      amountPaidPence: item.slot.pricePence,
      paymentRef: 'BESPOKE-SCHEDULE',
      status: 'confirmed',
      visibility: 'community',
    }));

    const combinedCandidateBookings =
      userConfirmed.length > 0 ? userConfirmed : [...bookings.filter((b) => b.status === 'confirmed'), ...bespokeAsBookings];

    const parsedList = combinedCandidateBookings
      .map((booking) => {
        const startMs = Date.parse(`${booking.dateIso}T${booking.startTime}:00`);
        const diffMs = Number.isNaN(startMs) ? -1 : startMs - currentTimeMs;
        const minutesUntilStart = Math.max(1, Math.ceil(diffMs / 60000));
        return {
          booking,
          startMs,
          diffMs,
          minutesUntilStart,
        };
      })
      .filter((item) => item.diffMs > 0)
      .sort((a, b) => a.startMs - b.startMs);

    const withinTwoHours = parsedList.filter(
      (item) =>
        item.diffMs <= TWO_HOURS_MS && !dismissedTwoHourAlertIds.includes(item.booking.id)
    );

    return {
      withinTwoHours,
      nextUpcoming: parsedList[0] || null,
    };
  }, [
    bookings,
    currentUser,
    profileDisplayName,
    currentTimeMs,
    dismissedTwoHourAlertIds,
    TWO_HOURS_MS,
    bespokeScheduleVersion,
  ]);

  const activeHeaderTwoHourAlert = useMemo(() => {
    const buildCountdownParts = (diffMs: number) => {
      const totalSeconds = Math.max(0, Math.floor(diffMs / 1000));
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      const pad = (n: number) => String(n).padStart(2, '0');
      const formattedClock =
        days > 0
          ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
          : `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
      return {
        totalSeconds,
        days,
        hours,
        minutes,
        seconds,
        padDays: pad(days),
        padHours: pad(hours),
        padMinutes: pad(minutes),
        padSeconds: pad(seconds),
        formattedClock,
      };
    };

    if (upcomingUserSessionReminders.withinTwoHours.length > 0) {
      const target = upcomingUserSessionReminders.withinTwoHours[0];
      return {
        ...target,
        countdown: buildCountdownParts(target.diffMs),
        isPreview: false,
      };
    }

    if (
      upcomingUserSessionReminders.nextUpcoming &&
      !dismissedTwoHourAlertIds.includes(upcomingUserSessionReminders.nextUpcoming.booking.id)
    ) {
      const target = upcomingUserSessionReminders.nextUpcoming;
      return {
        ...target,
        countdown: buildCountdownParts(target.diffMs),
        isPreview: false,
      };
    }

    if (previewTwoHourAlert) {
      if (upcomingUserSessionReminders.nextUpcoming) {
        const target = upcomingUserSessionReminders.nextUpcoming;
        return {
          booking: target.booking,
          startMs: target.startMs,
          diffMs: target.diffMs,
          minutesUntilStart: target.minutesUntilStart,
          countdown: buildCountdownParts(target.diffMs),
          isPreview: true,
        };
      }
      // Fallback live countdown session anchored to fallbackSessionTargetMsRef so seconds tick down smoothly
      if (fallbackSessionTargetMsRef.current <= currentTimeMs) {
        fallbackSessionTargetMsRef.current = currentTimeMs + 115 * 60 * 1000;
      }
      const fallbackSlot = slots[0];
      const previewTime = new Date(fallbackSessionTargetMsRef.current);
      const hh = String(previewTime.getHours()).padStart(2, '0');
      const mm = String(previewTime.getMinutes()).padStart(2, '0');
      const diffMs = Math.max(1000, fallbackSessionTargetMsRef.current - currentTimeMs);
      const previewBooking: Booking = {
        id: 'preview_2hr_booking',
        slotId: fallbackSlot?.id || 'seed_slot_1',
        offerTitle: fallbackSlot?.offerTitle || 'Introduction to Barbell',
        dateIso: formatLocalIsoDate(previewTime),
        startTime: `${hh}:${mm}`,
        userId: currentUser?.uid || 'guest',
        userName: profileDisplayName || currentUser?.displayName || 'Club Member',
        bookingType: 'individual',
        spotsBooked: 1,
        partnerId: 'none',
        partnerName: 'Solo / Open Squad',
        amountPaidPence: 1500,
        paymentRef: 'NEXT-SESSION',
        status: 'confirmed',
        visibility: 'community',
      };
      return {
        booking: previewBooking,
        startMs: previewTime.getTime(),
        diffMs,
        minutesUntilStart: Math.max(1, Math.ceil(diffMs / 60000)),
        countdown: buildCountdownParts(diffMs),
        isPreview: true,
      };
    }
    return null;
  }, [
    upcomingUserSessionReminders,
    dismissedTwoHourAlertIds,
    previewTwoHourAlert,
    slots,
    currentTimeMs,
    currentUser,
    profileDisplayName,
  ]);

  const triggerLocalBrowserSessionNotification = (
    booking: Booking,
    minutesUntilStart: number,
    force = false
  ) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const storageKey = 'collett_2hr_browser_notified_v1';
    let notifiedIds: string[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      notifiedIds = raw ? JSON.parse(raw) : [];
    } catch {
      notifiedIds = [];
    }

    if (!force && notifiedIds.includes(booking.id)) return;

    const hrs = Math.floor(minutesUntilStart / 60);
    const mins = minutesUntilStart % 60;
    const countdownLabel =
      hrs > 0 ? `${hrs}h ${mins}m` : `${minutesUntilStart} minute${minutesUntilStart === 1 ? '' : 's'}`;

    try {
      new Notification(`Upcoming Collett PT Session in ${countdownLabel}`, {
        body: `${booking.offerTitle} starts at ${booking.startTime} (${formatDateReadable(
          booking.dateIso
        )}). Hydrate and get ready for the studio!`,
        icon: resolveActiveBrandLogoUrl(false, brandingThemeConfig) || COLLETT_LOGO_URL,
        tag: `collett-2hr-${booking.id}`,
      });
      if (!force && booking.id !== 'preview_2hr_booking') {
        const nextIds = [...notifiedIds, booking.id];
        localStorage.setItem(storageKey, JSON.stringify(nextIds));
      }
    } catch {
      // Ignore notification errors in restricted iframe contexts
    }
  };

  // Automatically dispatch local browser notification when a booked session enters the 2-hour window
  useEffect(() => {
    if (
      activeHeaderTwoHourAlert &&
      !activeHeaderTwoHourAlert.isPreview &&
      browserNotificationPermission === 'granted'
    ) {
      triggerLocalBrowserSessionNotification(
        activeHeaderTwoHourAlert.booking,
        activeHeaderTwoHourAlert.minutesUntilStart,
        false
      );
    }
  }, [activeHeaderTwoHourAlert, browserNotificationPermission]);

  const handleRequestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setStatusBanner({
        type: 'info',
        message:
          'Browser notifications are not supported in this window — the 2-hour visual header banner alert will still trigger automatically!',
      });
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setBrowserNotificationPermission(perm);
      if (perm === 'granted' && activeHeaderTwoHourAlert) {
        triggerLocalBrowserSessionNotification(
          activeHeaderTwoHourAlert.booking,
          activeHeaderTwoHourAlert.minutesUntilStart,
          true
        );
      }
    } catch {
      // Fallback to header banner alert
    }
  };

  const handleDismissTwoHourAlert = (bookingId: string) => {
    if (bookingId === 'preview_2hr_booking' || previewTwoHourAlert) {
      setPreviewTwoHourAlert(false);
      return;
    }
    setDismissedTwoHourAlertIds((prev) => {
      const next = [...prev, bookingId];
      try {
        sessionStorage.setItem('collett_dismissed_2hr_alerts_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const scrollToSectionBelowHeader = (targetId: string) => {
    if (typeof window === 'undefined') return;
    if (targetId === 'home') {
      setActivePage('home');
      setActiveAnalyticsSectionKey('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetId === 'diary' || targetId === 'offers' || targetId === 'training-offers') {
      setActivePage('training-offers');
      setActiveAnalyticsSectionKey('diary');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetId === 'fitness-hub' || targetId === 'workout-templates-section') {
      setActivePage('training-offers');
      setActiveAnalyticsSectionKey('fitness-hub');
      if (targetId === 'fitness-hub') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (targetId === 'community') {
      setActivePage('training-offers');
      setActiveAnalyticsSectionKey('community');
      setCommunityTab('forum');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetId === 'social-badges') {
      setActivePage('training-offers');
      setActiveAnalyticsSectionKey('social-badges');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetId === 'admin') {
      setActivePage('training-offers');
      setActiveAnalyticsSectionKey('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setTimeout(() => {
      const el = document.getElementById(targetId);
      if (!el) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const isDesktopSticky = window.innerWidth >= 768;
      const headerEl = document.getElementById('site-sticky-header');
      const headerHeight =
        isDesktopSticky && headerEl ? headerEl.getBoundingClientRect().height : 0;
      const elementTop = el.getBoundingClientRect().top + window.scrollY;
      const offsetTop = Math.max(0, elementTop - headerHeight - 16);
      window.scrollTo({ top: offsetTop, behavior: 'smooth' });
    }, 60);
  };

  // Continuously sync CSS --site-header-offset with the rendered sticky header height on desktop
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const headerEl = document.getElementById('site-sticky-header');
    if (!headerEl) return;

    const updateHeaderOffset = () => {
      if (window.innerWidth < 768) {
        document.documentElement.style.setProperty('--site-header-offset', '16px');
        return;
      }
      const h = Math.ceil(headerEl.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--site-header-offset', `${h + 16}px`);
      }
    };

    updateHeaderOffset();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateHeaderOffset) : null;
    observer?.observe(headerEl);
    window.addEventListener('resize', updateHeaderOffset);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateHeaderOffset);
    };
  }, [mobileMenuOpen, activePage]);

  const navigateToHome = () => {
    setActivePage('home');
    setActiveAnalyticsSectionKey('home');
    setMobileMenuOpen(false);
    recordAnalyticsInteraction({
      pageKey: 'home',
      category: 'page_view',
      actionTitle: 'Navigated to Homepage',
      actionDetail: 'Opened Collett PT Homepage & £6/hr Raunds Group Schedule',
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToLegalPage = (page: LegalPageKey) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', `/${page}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToMealPhotoAiPage = () => {
    setActivePage('meal-photo-ai');
    setActiveAnalyticsSectionKey('meal-photo-ai');
    setMobileMenuOpen(false);
    setShowFitnessHubQuickSheet(false);
    recordAnalyticsInteraction({
      pageKey: 'meal-photo-ai',
      category: 'page_view',
      actionTitle: 'Opened AI Meal Scanner',
      actionDetail: 'Navigated to AI Meal Photo & Macro Estimation page',
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/ai-meal-scanner');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openMealTrackerProPageDirectly = () => {
    setActivePage('meal-tracker-pro');
    setActiveAnalyticsSectionKey('meal-tracker-pro');
    setMobileMenuOpen(false);
    setShowFitnessHubQuickSheet(false);
    recordAnalyticsInteraction({
      pageKey: 'meal-tracker-pro',
      category: 'page_view',
      actionTitle: 'Opened AI Meal Planner',
      actionDetail: 'Navigated to 14-Day Budgeted Meal Planner, Recipes & Local Supermarket Price Finder',
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/ai-meal-planner');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToMealTrackerProPage = () => {
    openMealTrackerProPageDirectly();
  };

  const navigateToFitnessTrackerPage = (_allowAdminClientInspect?: boolean | React.MouseEvent) => {
    setFitnessTrackerInitialView('diary');
    setActivePage('fitness-tracker');
    setActiveAnalyticsSectionKey('fitness-tracker');
    setTrackerVisitFlashTick((prev) => prev + 1);
    setMobileMenuOpen(false);
    setShowFitnessHubQuickSheet(false);
    recordAnalyticsInteraction({
      pageKey: 'fitness-tracker',
      category: 'page_view',
      actionTitle: 'Opened Fitness Tracker',
      actionDetail: 'Navigated to Fitness Tracker (Paid Clients & 14-Day Admin Trial Access)',
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#fitness-tracker');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToRunTrackerPage = () => {
    setFitnessTrackerInitialView('runs');
    setActivePage('fitness-tracker');
    setActiveAnalyticsSectionKey('fitness-tracker');
    setTrackerVisitFlashTick((prev) => prev + 1);
    setMobileMenuOpen(false);
    setShowFitnessHubQuickSheet(false);
    recordAnalyticsInteraction({
      pageKey: 'fitness-tracker',
      category: 'page_view',
      actionTitle: 'Opened GPS Run Tracker',
      actionDetail: 'Navigated directly to GPS Run Tracker & Route Improvement Map',
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#fitness-tracker');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToCycleTrackerPage = () => {
    setFitnessTrackerInitialView('cycling_tracker');
    setActivePage('fitness-tracker');
    setActiveAnalyticsSectionKey('fitness-tracker');
    setTrackerVisitFlashTick((prev) => prev + 1);
    setMobileMenuOpen(false);
    setShowFitnessHubQuickSheet(false);
    recordAnalyticsInteraction({
      pageKey: 'fitness-tracker',
      category: 'page_view',
      actionTitle: 'Opened GPS Cycle Tracker',
      actionDetail: 'Navigated directly to GPS Cycle Tracker & Bike Aero Modeling',
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#fitness-tracker');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSaveRunLog = async (entry: RunLogEntry, alsoLogWorkoutDiary: boolean) => {
    let enrichedEntry = entry;
    if (!enrichedEntry.weather) {
      const fetchedWeather = await fetchActivityWeather(
        enrichedEntry.startLat || 52.2785,
        enrichedEntry.startLng || -0.598,
        enrichedEntry.startedAtIso
      );
      enrichedEntry = { ...enrichedEntry, weather: fetchedWeather };
    }
    const clean = normalizeRunLogForPersistence(
      enrichedEntry,
      currentUser?.uid || 'collett_member',
      profileDisplayName || currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Club Runner'
    );
    setRunLogs((prev) => writeStoredRunLogs([clean, ...prev.filter((r) => r.id !== clean.id)]));
    await syncSaveRunLogToCloud(clean);

    if (alsoLogWorkoutDiary) {
      const distKm = (clean.distanceMeters / 1000).toFixed(2);
      const workoutId = sanitizeId(
        `wrk_run_${(currentUser?.uid || 'usr').slice(0, 8)}_${Date.now()}`
      );
      const diaryLog: WorkoutLog = {
        id: workoutId,
        userId: clean.userId,
        userName: clean.userName,
        dateIso: clean.dateIso,
        exerciseName: '5K Tempo Treadmill / Track Run',
        sets: Math.max(1, clean.splits.length || 1),
        reps: 1,
        weightKg: clean.bodyweightKgUsed,
        totalVolumeKg: Math.round(clean.distanceMeters),
        notes: `${clean.routeName} · ${distKm} km · ${clean.avgSpeedKmh.toFixed(1)} km/h · ${clean.caloriesBurned} kcal`.slice(
          0,
          BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX
        ),
        sharedToSocialFeed: false,
        visibility: 'community',
      };
      if (currentUser && auth.currentUser) {
        try {
          const { id: _id, ...payload } = diaryLog;
          await commitWithOfflineResilience(
            setDoc(doc(db, 'workoutLogs', workoutId), {
              ...payload,
              createdAt: serverTimestamp(),
            })
          );
        } catch (error) {
          if (!isFirestoreOfflineError(error)) {
            handleFirestoreError(error, OperationType.WRITE, `workoutLogs/${workoutId}`);
          }
        }
      }
      setWorkoutLogs((prev) => {
        const next = [diaryLog, ...prev.filter((w) => w.id !== workoutId)];
        writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
        return next;
      });
    }
  };

  const handleDeleteRunLog = async (runId: string) => {
    const targetRun = runLogs.find((r) => r.id === runId);
    setRunLogs((prev) => writeStoredRunLogs(prev.filter((r) => r.id !== runId)));

    if (targetRun?.footageClips?.length) {
      await deleteFootageBlobsForClips(targetRun.footageClips);
    }

    if (targetRun) {
      const linkedWorkoutIds = workoutLogs
        .filter((w) => {
          if (!w.id.startsWith('wrk_run_')) return false;
          if (w.userId !== targetRun.userId) return false;
          if (w.dateIso !== targetRun.dateIso) return false;
          if (w.exerciseName !== '5K Tempo Treadmill / Track Run') return false;
          const matchesRoute = !targetRun.routeName || w.notes.includes(targetRun.routeName);
          const matchesDistance = Math.abs(w.totalVolumeKg - Math.round(targetRun.distanceMeters)) <= 5;
          return matchesRoute && matchesDistance;
        })
        .map((w) => w.id);

      if (linkedWorkoutIds.length > 0) {
        const linkedSet = new Set(linkedWorkoutIds);
        setWorkoutLogs((prev) => {
          const next = prev.filter((w) => !linkedSet.has(w.id));
          writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
          return next;
        });

        if (currentUser && auth.currentUser) {
          for (const wid of linkedWorkoutIds) {
            try {
              await commitWithOfflineResilience(deleteDoc(doc(db, 'workoutLogs', wid)));
            } catch (error) {
              if (!isFirestoreOfflineError(error)) {
                handleFirestoreError(error, OperationType.DELETE, `workoutLogs/${wid}`);
              }
            }
          }
        }
      }
    }

    await syncDeleteRunLogFromCloud(runId);
  };

  const handleRenameRunLog = async (
    runId: string,
    nextRouteName: string,
    nextNotes?: string
  ) => {
    const cleanName = nextRouteName
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
    if (!cleanName) return;
    setRunLogs((prev) =>
      writeStoredRunLogs(
        prev.map((r) =>
          r.id === runId
            ? {
                ...r,
                routeName: cleanName,
                ...(typeof nextNotes === 'string'
                  ? { notes: nextNotes.trim().slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX) }
                  : {}),
              }
            : r
        )
      )
    );
    await syncRenameRunLogInCloud(runId, cleanName, nextNotes);
  };

  const handleSaveCycleLog = async (entry: CycleLogEntry) => {
    let enrichedEntry = entry;
    if (!enrichedEntry.weather) {
      const fetchedWeather = await fetchActivityWeather(
        enrichedEntry.startLat || 52.482,
        enrichedEntry.startLng || -0.471,
        enrichedEntry.startedAtIso
      );
      enrichedEntry = { ...enrichedEntry, weather: fetchedWeather };
    }
    const clean = normalizeCycleLogForPersistence(
      enrichedEntry,
      currentUser?.uid || 'collett_member',
      profileDisplayName || currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Club Cyclist'
    );
    setCycleLogs((prev) => writeStoredCycleLogs([clean, ...prev.filter((c) => c.id !== clean.id)]));
    await syncSaveCycleLogToCloud(clean);
  };

  const handleDeleteCycleLog = async (cycleId: string) => {
    const targetCycle = cycleLogs.find((c) => c.id === cycleId);
    setCycleLogs((prev) => writeStoredCycleLogs(prev.filter((c) => c.id !== cycleId)));
    if (targetCycle?.footageClips?.length) {
      await deleteFootageBlobsForClips(targetCycle.footageClips);
    }
    await syncDeleteCycleLogFromCloud(cycleId);
  };

  const handleRenameCycleLog = async (
    cycleId: string,
    nextRouteName: string,
    nextNotes?: string
  ) => {
    const cleanName = nextRouteName
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.RUN_ROUTE_NAME_MAX);
    if (!cleanName) return;
    setCycleLogs((prev) =>
      writeStoredCycleLogs(
        prev.map((c) =>
          c.id === cycleId
            ? {
                ...c,
                routeName: cleanName,
                ...(typeof nextNotes === 'string'
                  ? { notes: nextNotes.trim().slice(0, BLUEPRINT_CONSTRAINTS.RUN_NOTES_MAX) }
                  : {}),
              }
            : c
        )
      )
    );
    await syncUpdateCycleLogInCloud(cycleId, {
      routeName: cleanName,
      ...(typeof nextNotes === 'string' ? { notes: nextNotes } : {}),
    });
  };

  const handleUpdateRunFootage = async (
    runId: string,
    footageClips: SessionFootageClip[]
  ) => {
    const cleanClips = normalizeSessionFootageClips(footageClips);
    const prevRun = runLogs.find((r) => r.id === runId);
    const keepIds = new Set(cleanClips.map((c) => c.id));
    const removedClips = (prevRun?.footageClips || []).filter((c) => !keepIds.has(c.id));
    setRunLogs((prev) =>
      writeStoredRunLogs(
        prev.map((r) =>
          r.id === runId ? { ...r, footageClips: cleanClips } : r
        )
      )
    );
    if (removedClips.length > 0) {
      await deleteFootageBlobsForClips(removedClips);
    }
    await syncUpdateRunFootageInCloud(runId, cleanClips);
  };

  const handleUpdateCycleFootage = async (
    cycleId: string,
    footageClips: SessionFootageClip[]
  ) => {
    const cleanClips = normalizeSessionFootageClips(footageClips);
    const prevCycle = cycleLogs.find((c) => c.id === cycleId);
    const keepIds = new Set(cleanClips.map((c) => c.id));
    const removedClips = (prevCycle?.footageClips || []).filter((c) => !keepIds.has(c.id));
    setCycleLogs((prev) =>
      writeStoredCycleLogs(
        prev.map((c) =>
          c.id === cycleId ? { ...c, footageClips: cleanClips } : c
        )
      )
    );
    if (removedClips.length > 0) {
      await deleteFootageBlobsForClips(removedClips);
    }
    await syncUpdateCycleFootageInCloud(cycleId, cleanClips);
  };

  const navigateToClientProfilePage = (
    openWeeklyCheckInPrompt = false,
    allowAdminClientInspect = false
  ) => {
    if (isPureAdminOnly && allowAdminClientInspect !== true && !selectedAdminClientUid) {
      navigateToLandingSection('#admin');
      return;
    }
    setActivePage('client-profile');
    setActiveAnalyticsSectionKey('client-profile');
    setMobileMenuOpen(false);
    setShowFitnessHubQuickSheet(false);
    if (openWeeklyCheckInPrompt) {
      setForceOpenWeeklyPromptTrigger((prev) => prev + 1);
    }
    recordAnalyticsInteraction({
      pageKey: 'client-profile',
      category: 'page_view',
      actionTitle: 'Opened Client Profile & Benchmark Tracker',
      actionDetail: 'Navigated to Client Profile, Original Goals & Weekly Sunday Check-In page',
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#client-profile');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToWorkoutSchedulePage = () => {
    if (isPureAdminOnly) {
      navigateToLandingSection('#admin');
      return;
    }
    setActivePage('workout-schedule');
    setActiveAnalyticsSectionKey('workout-schedule');
    setMobileMenuOpen(false);
    setShowFitnessHubQuickSheet(false);
    recordAnalyticsInteraction({
      pageKey: 'workout-schedule',
      category: 'page_view',
      actionTitle: 'Opened Workout Schedule Page',
      actionDetail: 'Navigated to Daily & Weekly Drag-and-Drop Workout Routine Planner page',
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#workout-schedule');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToAccountsPage = () => {
    setActivePage('admin-accounts');
    setActiveAnalyticsSectionKey('accounts');
    setMobileMenuOpen(false);
    setShowFitnessHubQuickSheet(false);
    recordAnalyticsInteraction({
      pageKey: 'admin-accounts',
      category: 'page_view',
      actionTitle: 'Opened Admin Accounts & Income Ledger',
      actionDetail: 'Viewed all payments, bookings & £12.99/mo Paid Access income streams',
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#accounts');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToLandingSection = (
    sectionHash: string,
    filterCategory?: 'all' | OfferCategory
  ) => {
    if (sectionHash === '#meal-photo-ai') {
      navigateToMealPhotoAiPage();
      return;
    }
    if (sectionHash === '#meal-tracker-pro') {
      navigateToMealTrackerProPage();
      return;
    }
    if (sectionHash === '#fitness-tracker' || sectionHash === '#fitness-tracker-2') {
      navigateToFitnessTrackerPage();
      return;
    }
    if (sectionHash === '#client-profile') {
      navigateToClientProfilePage();
      return;
    }
    if (sectionHash === '#workout-schedule') {
      navigateToWorkoutSchedulePage();
      return;
    }
    if (sectionHash === '#accounts') {
      navigateToAccountsPage();
      return;
    }
    if (sectionHash === '#free-parkrun') {
      setMobileMenuOpen(false);
      setShowParkrunPopup(true);
      return;
    }
    setActivePage('training-offers');
    setMobileMenuOpen(false);
    const cleanTarget = sectionHash.replace('#', '');
    const rawMappedKey: string =
      cleanTarget === 'diary' || cleanTarget === 'offers' || cleanTarget === 'training-offers'
        ? 'diary'
        : cleanTarget === 'fitness-hub' || cleanTarget === 'workout-templates-section'
          ? 'fitness-hub'
          : cleanTarget === 'community'
            ? 'community'
            : cleanTarget === 'social-badges'
              ? 'social-badges'
              : cleanTarget === 'admin'
                ? 'admin'
                : 'diary';
    const mappedAnalyticsKey: string =
      (isTrainerAdmin && !isDeveloperUser && !isAdminAlsoClientUser && rawMappedKey === 'diary') ||
      (isPureAdminOnly &&
        (rawMappedKey === 'fitness-hub' ||
          rawMappedKey === 'community' ||
          rawMappedKey === 'social-badges'))
        ? 'admin'
        : rawMappedKey;
    setActiveAnalyticsSectionKey(mappedAnalyticsKey);
    if (mappedAnalyticsKey === 'diary') {
      setShowBookSlotChoiceModal(false);
      setDiaryTopResetTrigger((prev) => prev + 1);
    }
    if (mappedAnalyticsKey === 'community') {
      setCommunityTab('forum');
    }
    recordAnalyticsInteraction({
      pageKey: mappedAnalyticsKey,
      category: 'page_view',
      actionTitle: `Viewed Page: #${cleanTarget || 'diary'}`,
      actionDetail: filterCategory
        ? `Filtered by category: ${filterCategory}`
        : `Opened dedicated #${mappedAnalyticsKey} page`,
      visitorName: currentUser
        ? profileDisplayName || currentUser.displayName || currentUser.email?.split('@')[0]
        : undefined,
      visitorEmail: currentUser?.email || undefined,
      accessTier: !currentUser ? 'guest' : userAccessTier,
    });
    if (filterCategory) {
      setOfferFilter(filterCategory);
      setDiaryCategoryFilter(filterCategory);
    }
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', sectionHash);
      if (cleanTarget === 'workout-templates-section') {
        setTimeout(() => {
          scrollToSectionBelowHeader('workout-templates-section');
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const [adminPotentialUserAlerts, setAdminPotentialUserAlerts] = useState<
    AdminNewPotentialUserAlert[]
  >(() => loadAdminPotentialUserAlerts());

  useEffect(() => {
    const syncAlerts = () => setAdminPotentialUserAlerts(loadAdminPotentialUserAlerts());
    window.addEventListener(COLLETT_ADMIN_POTENTIAL_USER_ALERT_EVENT, syncAlerts);
    window.addEventListener('storage', syncAlerts);
    return () => {
      window.removeEventListener(COLLETT_ADMIN_POTENTIAL_USER_ALERT_EVENT, syncAlerts);
      window.removeEventListener('storage', syncAlerts);
    };
  }, []);

  const [isPotentialLeadsDropdownOpen, setIsPotentialLeadsDropdownOpen] =
    useState<boolean>(false);
  const [selectedPotentialAlertIds, setSelectedPotentialAlertIds] = useState<string[]>([]);
  const [showArchivedPotentialAlerts, setShowArchivedPotentialAlerts] = useState<boolean>(false);
  const [activeEmailDraftAlertId, setActiveEmailDraftAlertId] = useState<string | null>(null);
  const [emailDraftSubject, setEmailDraftSubject] = useState<string>('');
  const [emailDraftBody, setEmailDraftBody] = useState<string>('');
  const [copiedEmailDraftAlertId, setCopiedEmailDraftAlertId] = useState<string | null>(null);

  const persistPotentialUserAlerts = (updated: AdminNewPotentialUserAlert[]) => {
    try {
      window.localStorage.setItem(
        COLLETT_ADMIN_POTENTIAL_USER_ALERTS_KEY,
        JSON.stringify(updated)
      );
    } catch {
      // ignore storage errors
    }
  };

  const handleMarkPotentialUserAlertReviewed = (alertId: string) => {
    setAdminPotentialUserAlerts((prev) => {
      const updated = prev.map((a) =>
        a.id === alertId ? { ...a, status: 'reviewed' as const } : a
      );
      persistPotentialUserAlerts(updated);
      return updated;
    });
  };

  const handleToggleSelectPotentialAlert = (alertId: string) => {
    setSelectedPotentialAlertIds((prev) =>
      prev.includes(alertId) ? prev.filter((id) => id !== alertId) : [...prev, alertId]
    );
  };

  const handleArchiveMultiplePotentialAlerts = (targetIds: string[]) => {
    if (targetIds.length === 0) return;
    const idSet = new Set(targetIds);
    setAdminPotentialUserAlerts((prev) => {
      const updated = prev.map((a) =>
        idSet.has(a.id) ? { ...a, status: 'archived' as const } : a
      );
      persistPotentialUserAlerts(updated);
      return updated;
    });
    setSelectedPotentialAlertIds((prev) => prev.filter((id) => !idSet.has(id)));
    setStatusBanner({
      type: 'success',
      message: `Archived ${targetIds.length} potential user lead alert${targetIds.length === 1 ? '' : 's'}.`,
    });
  };

  const handleRestorePotentialUserAlert = (alertId: string) => {
    setAdminPotentialUserAlerts((prev) => {
      const updated = prev.map((a) =>
        a.id === alertId ? { ...a, status: 'reviewed' as const } : a
      );
      persistPotentialUserAlerts(updated);
      return updated;
    });
    setSelectedPotentialAlertIds((prev) => prev.filter((id) => id !== alertId));
  };

  const buildEmailDraftForAlert = (alert: AdminNewPotentialUserAlert) => {
    const firstName = alert.clientName.split(' ')[0] || alert.clientName;
    const isConsult = alert.alertType === 'free_consultation';
    const subject = isConsult
      ? `Your Free 30 Minute Personal Training Consultation — Jake Collett PT (Raunds)`
      : `Your Personal Training Goals Plan (${alert.primaryGoals[0] || 'Custom Programme'}) — Jake Collett PT`;
    const body = [
      `Hi ${firstName},`,
      ``,
      `Thanks for getting in touch${alert.localTown ? ` from ${alert.localTown}` : ''}! I've just reviewed your ${
        isConsult ? 'Free 30 Minute Consultation request' : '"What Are Your Goals" questionnaire'
      }.`,
      ``,
      `Here is a quick summary of what you shared:`,
      `• Primary Goals: ${alert.primaryGoals.join(', ')}`,
      alert.specificMilestone ? `• Key Milestone: ${alert.specificMilestone}` : null,
      alert.preferredFormat ? `• Preferred Format: ${alert.preferredFormat} (${alert.weeklySessions || 'Flexible'})` : null,
      alert.suggestedDailyCalories
        ? `• Initial Nutrition Guide: ~${alert.suggestedDailyCalories} kcal/day & ${alert.suggestedDailyProteinGrams}g protein`
        : null,
      alert.customGoalNote ? `• Your Notes: "${alert.customGoalNote}"` : null,
      ``,
      `I would love to get you booked in at the private studio (10 Park Rd, Raunds NN9 6JL) this week to map out your first 12 weeks.`,
      `Let me know which day/time suits you best, or reply directly to this email or on 07595 895065.`,
      ``,
      `Best regards,`,
      `Jake Collett`,
      `Personal Trainer · 10 Park Rd, Raunds NN9 6JL`,
    ]
      .filter((line) => line !== null)
      .join('\n');
    return { subject, body };
  };

  const handleInitiateEmailDraftForAlert = (alert: AdminNewPotentialUserAlert) => {
    if (activeEmailDraftAlertId === alert.id) {
      setActiveEmailDraftAlertId(null);
      return;
    }
    const { subject, body } = buildEmailDraftForAlert(alert);
    setActiveEmailDraftAlertId(alert.id);
    setEmailDraftSubject(subject);
    setEmailDraftBody(body);
  };

  const handleExportPotentialLeadsToCsv = (leadsToExport: AdminNewPotentialUserAlert[]) => {
    if (leadsToExport.length === 0) return;
    const escapeCsvCell = (val: string | number | undefined | null) => {
      const str = String(val ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Alert ID',
      'Submitted At (ISO)',
      'Alert Type',
      'Status',
      'Client Name',
      'Email',
      'Phone',
      'Local Town',
      'Age Bracket',
      'Primary Goals',
      'Specific Milestone',
      'Timeframe Commitment',
      'Preferred Format',
      'Weekly Sessions',
      'Preferred Time Windows',
      'Start Readiness',
      'Suggested Daily Calories (kcal)',
      'Suggested Daily Protein (g)',
      'Custom Notes / Details',
    ];

    const rows = leadsToExport.map((a) => [
      a.id,
      a.submittedAtIso,
      a.alertType === 'free_consultation' ? 'Free 30-Min Consultation' : 'Goals Questionnaire',
      a.status,
      a.clientName,
      a.clientEmail,
      a.clientPhone,
      a.localTown,
      a.ageBracket,
      a.primaryGoals.join(' | '),
      a.specificMilestone,
      a.timeframeCommitment,
      a.preferredFormat,
      a.weeklySessions,
      (a.preferredTimeWindows || []).join(' | '),
      a.startReadiness,
      a.suggestedDailyCalories,
      a.suggestedDailyProteinGrams,
      a.customGoalNote,
    ]);

    const csvContent = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.setAttribute('download', `raunds-pt-potential-leads-${dateStamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setStatusBanner({
      type: 'success',
      message: `Exported ${leadsToExport.length} potential lead${leadsToExport.length === 1 ? '' : 's'} to CSV (raunds-pt-potential-leads-${dateStamp}.csv).`,
    });
  };

  const handleSaveClientGoalDiscovery = (submission: ClientGoalDiscoverySubmission) => {
    const workoutGoalType = mapMemberGoalToPrimaryGoalType(
      submission.primaryGoalId || submission.mappedMemberGoal
    );
    const workoutGoalOption = getWorkoutGoalOptionByType(workoutGoalType);
    markUserQuestionnaireCompleted(currentUser?.uid, 'goals_discovery_questionnaire', {
      workoutGoalType,
      workoutGoalLabel: workoutGoalOption.label,
    });
    setHasCompletedQuestionnaire(true);
    setShowFloatingQuestionnaireReminder(false);
    setQuestionnaireReminderSnoozed(false);
    setProfileGoal(submission.mappedMemberGoal);
    setOfferFilter(submission.mappedOfferCategory);
    setDiaryCategoryFilter(submission.mappedOfferCategory);
    if (submission.clientName && isRegisteredClient && !profileDisplayName) {
      setProfileDisplayName(submission.clientName);
    }
    if (submission.customGoalNote && isRegisteredClient) {
      setProfileBio(
        `12-Week Target: ${submission.customGoalNote} (${submission.preferredFormat}, ${submission.weeklySessions})`
      );
    }

    const weeklySessionsCount =
      submission.weeklySessionsCount ||
      parseWeeklySessionsToCount(
        submission.weeklySessions,
        workoutGoalType === 'build_muscle' || workoutGoalType === 'athletic_endurance' ? 4 : 3
      );
    const assumedTargets = applySelectedWorkoutGoalAssumedCalories(workoutGoalType, {
      userId: currentUser?.uid,
      weeklyWorkoutTarget: weeklySessionsCount,
      currentWeightKg: submission.currentWeightKg,
      targetWeightKg: submission.targetWeightKg,
      overrideCaloriesKcal: submission.suggestedDailyCalories,
      source: 'goals_discovery_questionnaire',
    });
    applyGoalAssumedWorkoutScheduleToStore({
      uid: currentUser?.uid || 'collett_personal_user',
      secondaryUids: ['collett_personal_user', 'client_personal_log'],
      displayName:
        submission.clientName || profileDisplayName || currentUser?.displayName || undefined,
      email: submission.clientEmail || currentUser?.email || undefined,
      phone: submission.clientContact || undefined,
      ageBracket: submission.ageBracket,
      occupationActivity: submission.occupationActivity,
      dailyStepsEstimate: submission.dailyStepsEstimate,
      motivationDrivers: submission.motivationDrivers,
      ifNothingChanges: submission.ifNothingChanges,
      pastObstacles: submission.pastObstacles,
      parqSelections: submission.parqSelections,
      parqMedicalNotes: submission.parqMedicalNotes,
      jointSelections: submission.jointSelections,
      injuryDetailNote: submission.injuryDetailNote,
      postureSelections: submission.postureSelections,
      barbellConfidence: submission.barbellConfidence,
      dietaryPreference: submission.dietaryPreference,
      eatingPattern: submission.eatingPattern,
      preferredTimeWindows: submission.preferredTimeWindows,
      completedFullGoalsQuestionnaire: true,
      memberGoal: submission.mappedMemberGoal,
      selectedGoals: submission.selectedGoals,
      sex: submission.sex,
      heightCm: submission.heightCm,
      workoutGoalType,
      weeklySessionsCount,
      targetDailyCalories: assumedTargets.caloriesKcal,
      targetProteinGrams: assumedTargets.proteinGrams,
      targetCarbsGrams: assumedTargets.carbsGrams,
      targetFatGrams: assumedTargets.fatGrams,
      currentWeightKg: submission.currentWeightKg,
      targetWeightKg: submission.targetWeightKg,
      specific12WeekTarget: submission.customGoalNote,
      source: 'goals_discovery_questionnaire',
      markBaselineSuggested: true,
    });

    applyPersonalizedFt2WeeklyScheduleFromQuestionnaire({
      workoutGoalType,
      weeklySessionsCount,
    });

    if (submission.currentWeightKg && submission.currentWeightKg > 0) {
      const todayIso = formatLocalIsoDate(new Date());
      const questionnaireBaselineCheckin: FitnessProgressEntry = {
        id: `prg_questionnaire_${Date.now()}`,
        userId: currentUser?.uid || 'client_personal_log',
        userName:
          submission.clientName ||
          profileDisplayName ||
          currentUser?.displayName ||
          'Club Member',
        teamName:
          workoutGoalType === 'lose_weight'
            ? 'Fat-Loss & Macro Titans'
            : workoutGoalType === 'athletic_endurance'
              ? 'Riverside Tempo Crew'
              : 'Iron Barbell Squad',
        dateIso: todayIso,
        bodyweightKg: submission.currentWeightKg,
        benchmarkLiftKg: 0,
        fiveKmTimeSeconds: 0,
        weeklySessionsCount,
        readinessScore: 8,
        caloriesKcal: assumedTargets.caloriesKcal,
        proteinGrams: assumedTargets.proteinGrams,
        carbsGrams: assumedTargets.carbsGrams,
        fatGrams: assumedTargets.fatGrams,
        totalMacrosGrams:
          assumedTargets.proteinGrams +
          assumedTargets.carbsGrams +
          assumedTargets.fatGrams,
        note: `Questionnaire starting baseline (${submission.currentWeightKg}kg · ${assumedTargets.caloriesKcal} kcal target)`,
        sharedWithTeam: false,
        visibility: 'community',
      };
      setProgressCheckins((prev) => {
        const next = [questionnaireBaselineCheckin, ...prev];
        writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, next);
        return next;
      });
    }

    const activeUidForMemberUpdate = currentUser?.uid || 'collett_personal_user';
    setMembers((prev) => {
      const next = prev.map((m) =>
        m.uid === activeUidForMemberUpdate || (!currentUser?.uid && prev[0]?.uid === m.uid)
          ? {
              ...m,
              goal: submission.mappedMemberGoal,
              currentWeightKg: submission.currentWeightKg ?? m.currentWeightKg,
              targetWeightKg: submission.targetWeightKg ?? m.targetWeightKg,
              targetDailyCalories: assumedTargets.caloriesKcal,
              targetProteinGrams: assumedTargets.proteinGrams,
              targetCarbsGrams: assumedTargets.carbsGrams,
              targetFatGrams: assumedTargets.fatGrams,
              specificGoalTarget:
                submission.customGoalNote?.trim() ||
                (submission.primaryGoals.length > 0
                  ? submission.primaryGoals.join(' · ')
                  : m.specificGoalTarget),
            }
          : m
      );
      writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
      return next;
    });

    setAdminPotentialUserAlerts(loadAdminPotentialUserAlerts());
    setStatusBanner({
      type: 'success',
      message: isRegisteredClient
        ? `Personal Training Goal Profile saved (${submission.primaryGoals.join(
            ' · '
          )}) — assumed ${assumedTargets.caloriesKcal} kcal/day, matched to ${submission.mappedMemberGoal}, and generated your ${weeklySessionsCount}-day workout schedule & Suggested Baseline Workout.`
        : `Thank you ${submission.clientName}! Your Questionnaire is saved — your daily target (${assumedTargets.caloriesKcal} kcal/day), weekly workout schedule & Suggested Baseline Workout are now ready, and Coach Collett has been notified.`,
    });
  };

  const handleReopenLastCompletedQuestionnaire = (preferredSource?: string | null) => {
    const resolvedUserId =
      isTrainerAdmin && selectedAdminClientUid ? selectedAdminClientUid : currentUser?.uid;
    const latestInfo = getLastCompletedQuestionnaireInfo(resolvedUserId);
    const src = preferredSource || latestInfo.source || 'goals_discovery_questionnaire';

    if (src === 'macro_goal_questionnaire') {
      triggerMacroGoalQuestionnaire({
        triggerSource: 'manual',
        forceOpen: true,
        clientName:
          profileDisplayName ||
          currentUser?.displayName ||
          currentUser?.email?.split('@')[0] ||
          '',
      });
      return;
    }

    if (src === 'client_profile_questionnaire') {
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('collett_open_profile_tab', 'questionnaire');
      }
      navigateToClientProfilePage(false, true);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          window.dispatchEvent(new CustomEvent('collett-open-client-profile-questionnaire'));
        }, 60);
      }
      return;
    }

    if (src === 'meal_tracker_pro_questionnaire') {
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('collett_reopen_pro_questionnaire', '1');
      }
      navigateToMealTrackerProPage();
      return;
    }

    setReopenGoalsQuestionnaireSaved(true);
    setShowFloatingQuestionnaireReminder(false);
    setShowGoalsQuestionnaireModal(true);
  };

  // Handlers
  const handleOpenAuthModal = (mode: AuthModalInitialMode = 'signin') => {
    setAuthModalInitialMode(mode);
    setShowUserAuthModal(true);
  };

  const handleSignIn = () => {
    handleOpenAuthModal('signin');
  };

  const handleSignOutUser = async () => {
    await logOutUser();
    const defaultFreeUser = getDefaultFreeLandingUser();
    setCurrentUser(defaultFreeUser);
    setProfileDisplayName(defaultFreeUser.displayName || 'Free User');
    setCookieAuthInfo(getRegisteredUserCookieInfo());
    setActivePage('home');
    setActiveAnalyticsSectionKey('home');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setStatusBanner({
      type: 'info',
      message:
        'You have signed out and returned to the default Free User view. Click Sign In anytime to log in with your credentials.',
    });
  };

  const handleOpenBookingModal = (slot: DiarySlot, preferredMode?: BookingType) => {
    if (!currentUser) {
      handleSignIn();
      return;
    }
    const remaining = Math.max(0, slot.maxCapacity - slot.bookedCount);
    if (remaining <= 0) {
      setStatusBanner({
        type: 'info',
        message: 'This session slot is currently full. Message the crew or pick another slot.',
      });
      return;
    }
    const mode =
      preferredMode || (slot.category === 'duo' && remaining >= 2 ? 'duo' : 'individual');
    const myProfile = members.find((m) => m.uid === currentUser.uid);
    setConfirmedModalBooking(null);
    setModalCalendarSyncState({ status: 'idle' });
    setSelectedSlotForBooking(slot);
    setBookingType(mode);
    setSpotsToBook(
      mode === 'duo' ? Math.min(2, remaining) : mode === 'group' ? Math.min(3, remaining) : 1
    );
    setShareBookingWithSquad(myProfile?.shareBookingsWithCommunity !== false);
    const rawCardName = (profileDisplayName || currentUser.displayName || '').trim();
    const safeCardName =
      !rawCardName ||
      rawCardName === 'Coach Craig Collett (Trainer Admin)' ||
      rawCardName === 'Coach Craig Collett' ||
      rawCardName === 'Jake Collett (Admin)' ||
      rawCardName === 'Jake Collett' ||
      rawCardName === 'Free User'
        ? ''
        : rawCardName;
    setCardholderName(safeCardName);
  };

  const handleCloseBookingModal = () => {
    setSelectedSlotForBooking(null);
    setConfirmedModalBooking(null);
    setModalCalendarSyncState({ status: 'idle' });
  };

  const handleOneClickSyncModalToGoogleCalendar = async () => {
    const activeSlot = confirmedModalBooking?.slot || selectedSlotForBooking;
    if (!activeSlot) return;
    const activeBooking = confirmedModalBooking?.booking;

    setModalCalendarSyncState({ status: 'syncing' });
    try {
      const result = await syncSessionsToGoogleCalendarOneClick([
        {
          bookingId: activeBooking?.id || `slot_${activeSlot.id}_${Date.now()}`,
          slotId: activeSlot.id,
          title: `JSC PT & Performance: ${activeSlot.offerTitle}`,
          dateIso: activeSlot.dateIso,
          startTime: activeSlot.startTime,
          durationMinutes: activeSlot.durationMinutes || 60,
          location: activeSlot.location,
          description: [
            `JSC PT & Performance Session (${(activeBooking?.bookingType || bookingType).toUpperCase()})`,
            'Coach: Jake Collett',
            `Member: ${activeBooking?.userName || cardholderName || currentUser?.displayName || 'Club Member'}`,
            `Spots Reserved: ${activeBooking?.spotsBooked || spotsToBook}`,
            activeBooking?.paymentRef ? `Booking Ref: ${activeBooking.paymentRef.toUpperCase()}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ]);
      setModalCalendarSyncState({
        status: 'synced',
        htmlLink: result.htmlLink,
      });
      setStatusBanner({
        type: 'success',
        message: `Synced "${activeSlot.offerTitle}" (${formatDateReadable(activeSlot.dateIso)} at ${activeSlot.startTime}) to your Google Calendar!`,
      });
    } catch (err) {
      setModalCalendarSyncState({
        status: 'error',
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Unable to sync session to Google Calendar.',
      });
    }
  };

  const handleCompleteBookingAndPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !selectedSlotForBooking) return;

    const remainingSpots = selectedSlotForBooking.maxCapacity - selectedSlotForBooking.bookedCount;
    const spots = Math.min(Math.max(1, spotsToBook), Math.min(5, remainingSpots));

    if (spots <= 0) {
      setStatusBanner({ type: 'error', message: 'Not enough open spots remaining in this slot.' });
      return;
    }

    setIsSubmittingBooking(true);
    const bookingId = sanitizeId(`bk_${currentUser.uid.slice(0, 10)}_${Date.now()}`);
    const paymentRef = sanitizeId(`pay_collett_${Date.now()}`);

    const selectedMateProfile = members.find((m) => m.uid === selectedMateId);
    const resolvedPartnerId =
      bookingType === 'individual'
        ? 'none'
        : selectedMateProfile
          ? sanitizeId(selectedMateProfile.uid)
          : 'mate_invite';
    const resolvedPartnerName =
      bookingType === 'individual'
        ? 'Solo / Open Squad'
        : (
            selectedMateProfile?.displayName ||
            customMateName.trim() ||
            'Training Mate'
          ).slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const unitPricePence = selectedSlotForBooking.pricePence;
    const rawTotal =
      selectedSlotForBooking.category === 'duo' && spots === 2
        ? unitPricePence
        : unitPricePence * spots;
    const finalAmountPence = Math.max(500, Math.min(400000, Math.round(rawTotal)));

    const newBookedCount = selectedSlotForBooking.bookedCount + spots;
    const newSlotStatus =
      newBookedCount >= selectedSlotForBooking.maxCapacity ? 'full' : 'open';

    const userNameClean = (
      profileDisplayName ||
      currentUser.displayName ||
      currentUser.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    try {
      let syncedImmediately = false;
      if (auth.currentUser) {
        const slotRef = doc(db, 'slots', selectedSlotForBooking.id);
        const slotSnap = await getDoc(slotRef);

        let preBatchBookedCount = selectedSlotForBooking.bookedCount;
        if (!slotSnap.exists()) {
          // Materialize recurring calendar diary slot in Firestore before booking batch
          const offerRef = doc(db, 'offers', selectedSlotForBooking.offerId);
          const offerSnap = await getDoc(offerRef);
          if (!offerSnap.exists()) {
            const matchingOffer =
              offers.find((o) => o.id === selectedSlotForBooking.offerId) ||
              SEED_OFFERS.find((o) => o.id === selectedSlotForBooking.offerId);
            if (matchingOffer) {
              const { id: _offerId, ...offerFields } = matchingOffer;
              await setDoc(offerRef, {
                ...offerFields,
                authorId: currentUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
          await setDoc(slotRef, {
            offerId: selectedSlotForBooking.offerId,
            offerTitle: selectedSlotForBooking.offerTitle.slice(
              0,
              BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX
            ),
            category: selectedSlotForBooking.category,
            dateIso: selectedSlotForBooking.dateIso,
            startTime: selectedSlotForBooking.startTime,
            durationMinutes: selectedSlotForBooking.durationMinutes,
            location: selectedSlotForBooking.location.slice(0, BLUEPRINT_CONSTRAINTS.LOCATION_MAX),
            pricePence: selectedSlotForBooking.pricePence,
            maxCapacity: selectedSlotForBooking.maxCapacity,
            bookedCount: 0,
            status: 'open',
            authorId: currentUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          preBatchBookedCount = 0;
        } else {
          const snapData = slotSnap.data();
          if (typeof snapData?.bookedCount === 'number') {
            preBatchBookedCount = snapData.bookedCount;
          }
        }

        const verifiedNewBookedCount = preBatchBookedCount + spots;
        const verifiedNewSlotStatus =
          verifiedNewBookedCount >= selectedSlotForBooking.maxCapacity ? 'full' : 'open';

        const batch = writeBatch(db);

        const bookingRef = doc(db, 'bookings', bookingId);
        batch.set(bookingRef, {
          slotId: sanitizeId(selectedSlotForBooking.id),
          offerTitle: selectedSlotForBooking.offerTitle.slice(
            0,
            BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX
          ),
          dateIso: selectedSlotForBooking.dateIso,
          startTime: selectedSlotForBooking.startTime,
          userId: currentUser.uid,
          userName: userNameClean,
          bookingType,
          spotsBooked: spots,
          partnerId: resolvedPartnerId,
          partnerName: resolvedPartnerName,
          amountPaidPence: finalAmountPence,
          paymentRef,
          status: 'confirmed',
          sharedWithCommunity: shareBookingWithSquad,
          visibility: 'community',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.update(slotRef, {
          bookedCount: verifiedNewBookedCount,
          status: verifiedNewSlotStatus,
          updatedAt: serverTimestamp(),
        });

        // Increment user's sessionsCompleted and award Duo Partner badge if booking Duo/Group
        const myProfile = members.find((m) => m.uid === currentUser.uid);
        const nextSessions = (myProfile?.sessionsCompleted || 1) + 1;
        batch.update(doc(db, 'members', currentUser.uid), {
          sessionsCompleted: nextSessions,
          updatedAt: serverTimestamp(),
        });

        if (bookingType !== 'individual') {
          const duoBadgeId = sanitizeId(`badge_duo_${currentUser.uid.slice(0, 10)}_${Date.now()}`);
          batch.set(doc(db, 'achievements', duoBadgeId), {
            userId: currentUser.uid,
            userName: userNameClean,
            badgeCode: 'duo_partner',
            badgeTitle: 'Locked-In Duo Partner',
            category: 'duo_accountability',
            detail: `Booked ${selectedSlotForBooking.offerTitle} with ${resolvedPartnerName}`.slice(
              0,
              BLUEPRINT_CONSTRAINTS.BADGE_DETAIL_MAX
            ),
            visibility: 'community',
            createdAt: serverTimestamp(),
          });
        }

        if (sendMateInviteInChat) {
          const msgId = sanitizeId(`msg_${currentUser.uid.slice(0, 8)}_${Date.now()}`);
          const msgRef = doc(db, 'messages', msgId);
          const slotSummary = `${selectedSlotForBooking.offerTitle} · ${formatDateReadable(
            selectedSlotForBooking.dateIso
          )} @ ${selectedSlotForBooking.startTime}`.slice(
            0,
            BLUEPRINT_CONSTRAINTS.LINKED_SLOT_LABEL_MAX
          );
          const chatAnnouncement =
            bookingType === 'individual'
              ? `Just locked in my spot for ${selectedSlotForBooking.offerTitle} on ${formatDateReadable(
                  selectedSlotForBooking.dateIso
                )} at ${selectedSlotForBooking.startTime}. Who else is in this squad?`
              : `Booked a ${bookingType.toUpperCase()} session (${spots} spots) with ${resolvedPartnerName} for ${
                  selectedSlotForBooking.offerTitle
                } on ${formatDateReadable(selectedSlotForBooking.dateIso)} at ${
                  selectedSlotForBooking.startTime
                }! See you on the floor.`;

          batch.set(msgRef, {
            senderId: currentUser.uid,
            senderName: userNameClean,
            recipientId: selectedMateProfile ? sanitizeId(selectedMateProfile.uid) : 'all',
            recipientName: selectedMateProfile
              ? selectedMateProfile.displayName.slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX)
              : 'Club Community',
            channel: selectedMateProfile ? 'direct' : bookingType === 'duo' ? 'duo_finder' : 'general',
            text: chatAnnouncement.slice(0, BLUEPRINT_CONSTRAINTS.MESSAGE_TEXT_MAX),
            linkedSlotId: sanitizeId(selectedSlotForBooking.id),
            linkedSlotLabel: slotSummary,
            createdAt: serverTimestamp(),
          });
        }

        const commitRes = await commitWithOfflineResilience(batch.commit());
        syncedImmediately = commitRes.syncedImmediately;
      }

      const optimisticBooking: Booking = {
        id: bookingId,
        slotId: sanitizeId(selectedSlotForBooking.id),
        offerTitle: selectedSlotForBooking.offerTitle.slice(
          0,
          BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX
        ),
        dateIso: selectedSlotForBooking.dateIso,
        startTime: selectedSlotForBooking.startTime,
        userId: currentUser.uid,
        userName: userNameClean,
        bookingType,
        spotsBooked: spots,
        partnerId: resolvedPartnerId,
        partnerName: resolvedPartnerName,
        amountPaidPence: finalAmountPence,
        paymentRef,
        status: 'confirmed',
        sharedWithCommunity: shareBookingWithSquad,
        visibility: 'community',
      };

      setBookings((prev) => {
        const next = [optimisticBooking, ...prev.filter((b) => b.id !== bookingId)];
        writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
        return next;
      });
      if (!syncedImmediately) {
        setHasPendingOfflineSync(true);
      }

      setConfirmedModalBooking({
        booking: optimisticBooking,
        slot: selectedSlotForBooking,
      });
      upgradeActiveUserToPaidTier(currentUser);
      if (finalAmountPence > 0) {
        markPaidSessionBookedForever();
      }
      setCustomMateName('');
      const clientEmailForReceipt =
        currentUser.email && !currentUser.email.toLowerCase().includes(ADMIN_EMAIL.toLowerCase())
          ? currentUser.email
          : 'client@jscptperformance.co.uk';
      void sendBookingConfirmationEmail({
        bookingReference: paymentRef.toUpperCase(),
        clientName: profileDisplayName || currentUser.displayName || 'Member',
        clientEmail: clientEmailForReceipt,
        sessionTitle: selectedSlotForBooking.offerTitle,
        sessionCategory: selectedSlotForBooking.category,
        sessionDatesAndTimes: [
          `${formatDateDdMmYyyy(selectedSlotForBooking.dateIso)} · ${selectedSlotForBooking.startTime}`,
        ],
        location: selectedSlotForBooking.location,
        spotsBooked: spots,
        amountPaidGbp: Number((finalAmountPence / 100).toFixed(2)),
        paymentReference: paymentRef.toUpperCase(),
        paymentStatus: 'Paid & Confirmed',
      });
      setStatusBanner({
        type: 'success',
        message: `Thank you for your booking! Confirmation email sent (${paymentRef.toUpperCase()}) — ${spots} spot(s) reserved for ${
          selectedSlotForBooking.offerTitle
        }${syncedImmediately ? '.' : ' (saved to offline studio cache — will sync automatically).'}`,
      });
    } catch (error) {
      setIsSubmittingBooking(false);
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
      }
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const handleCancelBooking = async (booking: Booking) => {
    if (!currentUser) return;
    try {
      await commitWithOfflineResilience(
        updateDoc(doc(db, 'bookings', booking.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        })
      );
      setBookings((prev) => {
        const next = prev.map((b) =>
          b.id === booking.id ? { ...b, status: 'cancelled' as const } : b
        );
        writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
        return next;
      });
      setStatusBanner({
        type: 'info',
        message: `Cancelled booking for ${booking.offerTitle}.`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
      }
    }
  };

  const handleRescheduleBooking = async (
    booking: Booking,
    newDateIso: string,
    newStartTime: string,
    newSlot?: DiarySlot
  ): Promise<boolean> => {
    const [y, m, d] = (booking.dateIso || '').split('-').map(Number);
    const [hh, mm] = (booking.startTime || '06:00').split(':').map(Number);
    const scheduledMs = new Date(y || 2026, (m || 1) - 1, d || 1, hh || 6, mm || 0, 0, 0).getTime();
    const hoursUntilStart = (scheduledMs - Date.now()) / (1000 * 60 * 60);

    if (hoursUntilStart < 24) {
      setStatusBanner({
        type: 'info',
        message: `Bookings can only be changed up to 24 hours before the scheduled time (${formatDateDdMmYyyy(booking.dateIso)} at ${booking.startTime}).`,
      });
      return false;
    }

    const nextSlotId = newSlot
      ? sanitizeId(newSlot.id)
      : sanitizeId(
          `pt_1to1_hr_pt_1to1_main_${newDateIso.replace(/-/g, '')}_${newStartTime.replace(':', '')}`
        );

    try {
      if (auth.currentUser) {
        await commitWithOfflineResilience(
          updateDoc(doc(db, 'bookings', booking.id), {
            slotId: nextSlotId,
            dateIso: newDateIso,
            startTime: newStartTime,
            updatedAt: serverTimestamp(),
          })
        );
      }
      setBookings((prev) => {
        const next = prev.map((b) =>
          b.id === booking.id
            ? {
                ...b,
                slotId: nextSlotId,
                dateIso: newDateIso,
                startTime: newStartTime,
              }
            : b
        );
        writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
        return next;
      });
      setStatusBanner({
        type: 'success',
        message: `Rescheduled "${booking.offerTitle}" to ${formatDateReadable(
          newDateIso
        )} at ${newStartTime} (changed >24h before scheduled session).`,
      });
      return true;
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
      }
      return false;
    }
  };

  const handleToggleBookingShareStatus = async (booking: Booking, nextShared: boolean) => {
    if (!currentUser) return;
    try {
      await commitWithOfflineResilience(
        updateDoc(doc(db, 'bookings', booking.id), {
          sharedWithCommunity: nextShared,
          updatedAt: serverTimestamp(),
        })
      );
      setBookings((prev) => {
        const next = prev.map((b) =>
          b.id === booking.id ? { ...b, sharedWithCommunity: nextShared } : b
        );
        writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
        return next;
      });
      setStatusBanner({
        type: 'success',
        message: nextShared
          ? `Shared booking for "${booking.offerTitle}" with teammates on the diary roster.`
          : `Set booking for "${booking.offerTitle}" to Private (hidden from other users).`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
      }
    }
  };

  const handleExpressBatchCheckout = async (
    payload: ExpressCheckoutPayload
  ): Promise<boolean> => {
    if (!currentUser || payload.items.length === 0) return false;

    const discountRate =
      payload.packTier === 'pack_10'
        ? 0.15
        : payload.packTier === 'pack_5' || payload.items.length >= 3
          ? 0.1
          : 0;

    const selectedMateProfile = members.find((m) => m.uid === payload.selectedMateUid);
    const resolvedPartnerId =
      payload.bookingType === 'individual'
        ? 'none'
        : selectedMateProfile
          ? sanitizeId(selectedMateProfile.uid)
          : 'mate_invite';
    const resolvedPartnerName =
      payload.bookingType === 'individual'
        ? 'Solo / Open Squad'
        : (
            selectedMateProfile?.displayName ||
            payload.customMateName.trim() ||
            'Training Mate'
          ).slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const userNameClean = (
      profileDisplayName ||
      currentUser.displayName ||
      currentUser.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    try {
      const batchTimestamp = Date.now();
      const paymentRef = sanitizeId(`pay_exp_${batchTimestamp}`);
      const optimisticBatchBookings: Booking[] = [];

      // 1. Ensure all slots exist in Firestore before committing the batch when Firebase Auth is live
      const preBatchCounts: Record<string, number> = {};
      if (auth.currentUser) {
        for (const item of payload.items) {
          const slot = item.slot;
          const slotRef = doc(db, 'slots', slot.id);
          const slotSnap = await getDoc(slotRef);
          if (!slotSnap.exists()) {
            const offerRef = doc(db, 'offers', slot.offerId);
            const offerSnap = await getDoc(offerRef);
            if (!offerSnap.exists()) {
              const matchingOffer =
                offers.find((o) => o.id === slot.offerId) ||
                SEED_OFFERS.find((o) => o.id === slot.offerId);
              if (matchingOffer) {
                const { id: _offerId, ...offerFields } = matchingOffer;
                await setDoc(offerRef, {
                  ...offerFields,
                  authorId: currentUser.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            }
            await setDoc(slotRef, {
              offerId: slot.offerId,
              offerTitle: slot.offerTitle.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX),
              category: slot.category,
              dateIso: slot.dateIso,
              startTime: slot.startTime,
              durationMinutes: slot.durationMinutes,
              location: slot.location.slice(0, BLUEPRINT_CONSTRAINTS.LOCATION_MAX),
              pricePence: slot.pricePence,
              maxCapacity: slot.maxCapacity,
              bookedCount: 0,
              status: 'open',
              authorId: currentUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            preBatchCounts[slot.id] = 0;
          } else {
            const snapData = slotSnap.data();
            preBatchCounts[slot.id] =
              typeof snapData?.bookedCount === 'number' ? snapData.bookedCount : slot.bookedCount;
          }
        }
      }

      const batch = writeBatch(db);

      for (let i = 0; i < payload.items.length; i++) {
        const item = payload.items[i];
        const slot = item.slot;
        const currentBooked = preBatchCounts[slot.id] ?? slot.bookedCount;
        const remaining = Math.max(1, slot.maxCapacity - currentBooked);
        const spots = Math.min(Math.max(1, payload.spotsPerSlot), Math.min(4, remaining));

        const rawLine =
          slot.category === 'duo' && spots === 2 ? slot.pricePence : slot.pricePence * spots;
        const discountedLine = Math.round(rawLine * (1 - discountRate));
        const finalAmountPence = Math.max(500, Math.min(400000, discountedLine));

        const bookingId = sanitizeId(
          `bk3_${currentUser.uid.slice(0, 8)}_${batchTimestamp}_${i}`
        );
        const bookingRef = doc(db, 'bookings', bookingId);

        const bookingRecord: Booking = {
          id: bookingId,
          slotId: sanitizeId(slot.id),
          offerTitle: slot.offerTitle.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX),
          dateIso: slot.dateIso,
          startTime: slot.startTime,
          userId: currentUser.uid,
          userName: userNameClean,
          bookingType: payload.bookingType,
          spotsBooked: spots,
          partnerId: resolvedPartnerId,
          partnerName: resolvedPartnerName,
          amountPaidPence: finalAmountPence,
          paymentRef,
          status: 'confirmed',
          sharedWithCommunity: payload.shareWithCommunity,
          visibility: 'community',
        };
        optimisticBatchBookings.push(bookingRecord);

        batch.set(bookingRef, {
          slotId: bookingRecord.slotId,
          offerTitle: bookingRecord.offerTitle,
          dateIso: bookingRecord.dateIso,
          startTime: bookingRecord.startTime,
          userId: bookingRecord.userId,
          userName: bookingRecord.userName,
          bookingType: bookingRecord.bookingType,
          spotsBooked: bookingRecord.spotsBooked,
          partnerId: bookingRecord.partnerId,
          partnerName: bookingRecord.partnerName,
          amountPaidPence: bookingRecord.amountPaidPence,
          paymentRef: bookingRecord.paymentRef,
          status: 'confirmed',
          sharedWithCommunity: bookingRecord.sharedWithCommunity,
          visibility: 'community',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const nextBooked = currentBooked + spots;
        const nextStatus = nextBooked >= slot.maxCapacity ? 'full' : 'open';
        batch.update(doc(db, 'slots', slot.id), {
          bookedCount: nextBooked,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }

      // Increment sessionsCompleted
      const myProfile = members.find((m) => m.uid === currentUser.uid);
      const nextSessions = (myProfile?.sessionsCompleted || 1) + payload.items.length;
      batch.update(doc(db, 'members', currentUser.uid), {
        sessionsCompleted: nextSessions,
        updatedAt: serverTimestamp(),
      });

      if (payload.sendMateInviteMessage) {
        const firstSlot = payload.items[0].slot;
        const msgId = sanitizeId(`msg_exp_${currentUser.uid.slice(0, 8)}_${batchTimestamp}`);
        const slotSummary = `${firstSlot.offerTitle} · ${formatDateReadable(
          firstSlot.dateIso
        )} @ ${firstSlot.startTime}`.slice(0, BLUEPRINT_CONSTRAINTS.LINKED_SLOT_LABEL_MAX);
        const summaryText =
          payload.items.length === 1
            ? `Locked in ${firstSlot.offerTitle} on ${formatDateReadable(
                firstSlot.dateIso
              )} at ${firstSlot.startTime} via Express Booking!`
            : `Locked in a ${payload.items.length}-session training block starting ${formatDateReadable(
                firstSlot.dateIso
              )} at ${firstSlot.startTime}!`;

        batch.set(doc(db, 'messages', msgId), {
          senderId: currentUser.uid,
          senderName: userNameClean,
          recipientId: selectedMateProfile ? sanitizeId(selectedMateProfile.uid) : 'all',
          recipientName: selectedMateProfile
            ? selectedMateProfile.displayName.slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX)
            : 'Club Community',
          channel: selectedMateProfile
            ? 'direct'
            : payload.bookingType === 'duo'
              ? 'duo_finder'
              : 'general',
          text: summaryText.slice(0, BLUEPRINT_CONSTRAINTS.MESSAGE_TEXT_MAX),
          linkedSlotId: sanitizeId(firstSlot.id),
          linkedSlotLabel: slotSummary,
          createdAt: serverTimestamp(),
        });
      }

      await commitWithOfflineResilience(batch.commit());
      if (optimisticBatchBookings.length > 0) {
        setBookings((prev) => {
          const newIds = new Set(optimisticBatchBookings.map((b) => b.id));
          const next = [...optimisticBatchBookings, ...prev.filter((b) => !newIds.has(b.id))];
          writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
          return next;
        });
      }
      upgradeActiveUserToPaidTier(currentUser);
      markPaidSessionBookedForever();

      const batchClientEmail =
        currentUser.email && !currentUser.email.toLowerCase().includes(ADMIN_EMAIL.toLowerCase())
          ? currentUser.email
          : 'client@jscptperformance.co.uk';
      void sendBookingConfirmationEmail({
        bookingReference: paymentRef.toUpperCase(),
        clientName: userNameClean,
        clientEmail: batchClientEmail,
        sessionTitle: payload.items[0]?.slot.offerTitle || 'Personal Training Session',
        sessionDatesAndTimes: payload.items.map(
          (it) => `${formatDateDdMmYyyy(it.slot.dateIso)} · ${it.slot.startTime} (${it.slot.offerTitle})`
        ),
        location:
          payload.items[0]?.slot.location ||
          'Private Gym Studio — Keystone House, Boundary Road, Rushden NN10 0BW',
        spotsBooked: payload.spotsPerSlot || 1,
        amountPaidGbp: Number(
          (
            optimisticBatchBookings.reduce((sum, b) => sum + (b.amountPaidPence || 0), 0) / 100
          ).toFixed(2)
        ),
        paymentReference: paymentRef.toUpperCase(),
        paymentStatus: 'Paid & Confirmed',
      });

      setStatusBanner({
        type: 'success',
        message: `Thank you for your booking! Confirmation email sent (${paymentRef.toUpperCase()}) — ${payload.items.length} session(s) reserved!`,
      });
      return true;
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.WRITE, 'bookings/express_batch');
      }
      return false;
    }
  };

  const handleSaveClientProfileAndPrivacy = async (settings: {
    displayName: string;
    goal: MemberGoal;
    bio: string;
    teamName: TeamSquadName;
    specificGoalTarget: string;
    targetDailyCalories: number;
    targetProteinGrams: number;
    targetCarbsGrams: number;
    targetFatGrams: number;
    currentWeightKg: number;
    targetWeightKg: number;
    shareBookingsWithCommunity: boolean;
    allowDirectMessages: boolean;
    shareMealsWithCommunity: boolean;
    shareProgressWithCommunity: boolean;
    socialConsentGranted: boolean;
    socialPlatform: SocialPlatform;
    socialHandle: string;
  }) => {
    if (!currentUser) return;
    const cleanName = settings.displayName
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);
    if (!cleanName) return;

    const cleanHandle = settings.socialHandle
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.SOCIAL_HANDLE_MAX);

    try {
      const validTeams: TeamSquadName[] = [
        'Iron Barbell Squad',
        'Riverside Tempo Crew',
        'Fat-Loss & Macro Titans',
        'Duo Accountability Chargers',
      ];
      const safeTeamName: TeamSquadName = validTeams.includes(settings.teamName)
        ? settings.teamName
        : 'Iron Barbell Squad';

      const profileFields = {
        displayName: cleanName,
        goal: settings.goal,
        bio: settings.bio.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIO_MAX),
        teamName: safeTeamName,
        specificGoalTarget: settings.specificGoalTarget
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.GOAL_TARGET_MAX),
        targetDailyCalories: Math.max(
          800,
          Math.min(8000, Math.round(settings.targetDailyCalories))
        ),
        targetProteinGrams: Math.max(
          20,
          Math.min(500, Math.round(settings.targetProteinGrams))
        ),
        targetCarbsGrams: Math.max(20, Math.min(1000, Math.round(settings.targetCarbsGrams))),
        targetFatGrams: Math.max(10, Math.min(400, Math.round(settings.targetFatGrams))),
        currentWeightKg: Math.max(30, Math.min(300, Math.round(settings.currentWeightKg))),
        targetWeightKg: Math.max(30, Math.min(300, Math.round(settings.targetWeightKg))),
        shareBookingsWithCommunity: Boolean(settings.shareBookingsWithCommunity),
        allowDirectMessages: Boolean(settings.allowDirectMessages),
        shareMealsWithCommunity: Boolean(settings.shareMealsWithCommunity),
        shareProgressWithCommunity: Boolean(settings.shareProgressWithCommunity),
        socialConsentGranted: Boolean(settings.socialConsentGranted),
        socialPlatform: settings.socialPlatform,
        socialHandle: cleanHandle,
        updatedAt: serverTimestamp(),
      };

      if (auth.currentUser) {
        const memberDocRef = doc(db, 'members', currentUser.uid);
        const existingSnap = await getDoc(memberDocRef);
        await commitWithOfflineResilience(
          existingSnap.exists()
            ? updateDoc(memberDocRef, profileFields)
            : setDoc(memberDocRef, {
                uid: currentUser.uid,
                sessionsCompleted: 1,
                challengesCompleted: 1,
                personalBestsCount: 1,
                latestPbSummary: 'First Collett Studio Strength Check-In',
                visibility: 'community',
                createdAt: serverTimestamp(),
                ...profileFields,
              })
        );
      }

      setMembers((prev) => {
        const existing = prev.find((m) => m.uid === currentUser.uid);
        const updatedRecord: MemberProfile = {
          ...(existing || {
            id: currentUser.uid,
            uid: currentUser.uid,
            sessionsCompleted: 1,
            challengesCompleted: 1,
            personalBestsCount: 1,
            latestPbSummary: 'First Collett Studio Strength Check-In',
            visibility: 'community',
          }),
          displayName: cleanName,
          goal: settings.goal,
          bio: settings.bio.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIO_MAX),
          teamName: safeTeamName,
          specificGoalTarget: settings.specificGoalTarget
            .trim()
            .slice(0, BLUEPRINT_CONSTRAINTS.GOAL_TARGET_MAX),
          targetDailyCalories: profileFields.targetDailyCalories,
          targetProteinGrams: profileFields.targetProteinGrams,
          targetCarbsGrams: profileFields.targetCarbsGrams,
          targetFatGrams: profileFields.targetFatGrams,
          currentWeightKg: profileFields.currentWeightKg,
          targetWeightKg: profileFields.targetWeightKg,
          shareBookingsWithCommunity: profileFields.shareBookingsWithCommunity,
          allowDirectMessages: profileFields.allowDirectMessages,
          shareMealsWithCommunity: profileFields.shareMealsWithCommunity,
          shareProgressWithCommunity: profileFields.shareProgressWithCommunity,
          socialConsentGranted: profileFields.socialConsentGranted,
          socialPlatform: profileFields.socialPlatform,
          socialHandle: profileFields.socialHandle,
        };
        const next = [updatedRecord, ...prev.filter((m) => m.uid !== currentUser.uid)];
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
        return next;
      });

      setProfileDisplayName(cleanName);
      setProfileGoal(settings.goal);
      setProfileBio(settings.bio.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIO_MAX));
      setProfileSocialConsent(Boolean(settings.socialConsentGranted));
      setProfileSocialPlatform(settings.socialPlatform);
      setProfileSocialHandle(cleanHandle);

      setStatusBanner({
        type: 'success',
        message: `Saved your fitness & macro goals, ${settings.teamName} team squad membership, and sharing/messaging privacy controls.`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `members/${currentUser.uid}`);
      }
    }
  };

  const handleCreateMealSchedule = async (
    entry: Omit<MealScheduleEntry, 'id' | 'createdAt'> & { id?: string }
  ) => {
    const effectiveUserId = currentUser?.uid || entry.userId || 'client_personal_log';
    const effectiveUserName = (
      entry.userName ||
      profileDisplayName ||
      currentUser?.displayName ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);
    const mealId = entry.id
      ? sanitizeId(entry.id)
      : sanitizeId(`meal_${effectiveUserId.slice(0, 8)}_${Date.now()}`);

    try {
      const mealRecord: MealScheduleEntry = {
        id: mealId,
        userId: effectiveUserId,
        userName: effectiveUserName,
        teamName: entry.teamName || 'Fat-Loss & Macro Titans',
        dateIso: BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(entry.dateIso)
          ? entry.dateIso
          : new Date().toISOString().slice(0, 10),
        mealSlot: entry.mealSlot,
        scheduleTitle:
          entry.scheduleTitle.trim().slice(0, BLUEPRINT_CONSTRAINTS.MEAL_TITLE_MAX) ||
          'Personal Logged Meal',
        itemsSummary:
          entry.itemsSummary.trim().slice(0, BLUEPRINT_CONSTRAINTS.MEAL_ITEMS_MAX) ||
          'Logged to Personal & Individual Client Log',
        caloriesKcal: Math.max(0, Math.min(10000, Math.round(entry.caloriesKcal))),
        proteinGrams: Math.max(0, Math.min(600, Math.round(entry.proteinGrams))),
        carbsGrams: Math.max(0, Math.min(1200, Math.round(entry.carbsGrams))),
        fatGrams: Math.max(0, Math.min(500, Math.round(entry.fatGrams))),
        fibreGrams: Math.max(0, Math.min(200, Math.round(entry.fibreGrams))),
        waterLitres: Math.max(0, Math.min(15, Math.round(entry.waterLitres))),
        sharedWithTeam: Boolean(entry.sharedWithTeam),
        visibility: 'community',
        sharedWithMemberIds: entry.sharedWithMemberIds ?? [],
        sharedWithMemberNames: entry.sharedWithMemberNames ?? [],
        sugarGrams: entry.sugarGrams,
        saltGrams: entry.saltGrams,
        photoDataUrl: entry.photoDataUrl,
      };

      // Always record immediately in Personal Log & Individual Client Log state + offline storage
      setMealSchedules((prev) => {
        const next = [mealRecord, ...prev.filter((m) => m.id !== mealId)];
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, next);
        return next;
      });

      let syncedImmediately = true;
      if (currentUser) {
        // Strict blueprint-whitelisted payload for Firestore mealSchedules collection
        const strictFirestoreMealPayload = {
          userId: currentUser.uid,
          userName: mealRecord.userName,
          teamName: mealRecord.teamName,
          dateIso: mealRecord.dateIso,
          mealSlot: mealRecord.mealSlot,
          scheduleTitle: mealRecord.scheduleTitle,
          itemsSummary: mealRecord.itemsSummary,
          caloriesKcal: mealRecord.caloriesKcal,
          proteinGrams: mealRecord.proteinGrams,
          carbsGrams: mealRecord.carbsGrams,
          fatGrams: mealRecord.fatGrams,
          fibreGrams: mealRecord.fibreGrams,
          waterLitres: mealRecord.waterLitres,
          sharedWithTeam: mealRecord.sharedWithTeam,
          visibility: 'community' as const,
          createdAt: serverTimestamp(),
        };

        const syncRes = await commitWithOfflineResilience(
          setDoc(doc(db, 'mealSchedules', mealId), strictFirestoreMealPayload)
        );
        syncedImmediately = syncRes.syncedImmediately;
        if (!syncedImmediately) {
          setHasPendingOfflineSync(true);
        }
      }

      const sharedRecipientsNote =
        mealRecord.sharedWithMemberNames && mealRecord.sharedWithMemberNames.length > 0
          ? ` and shared with ${mealRecord.sharedWithMemberNames.join(', ')}`
          : '';

      setStatusBanner({
        type: 'success',
        message: `Saved "${mealRecord.scheduleTitle}" (${mealRecord.caloriesKcal.toLocaleString()} kcal · ${mealRecord.proteinGrams}g P · ${mealRecord.carbsGrams}g C · ${mealRecord.fatGrams}g F) to your Personal Log & Individual Client Log${sharedRecipientsNote}${
          syncedImmediately ? '!' : ' (saved to offline studio cache — will sync automatically)!'
        }`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.CREATE, `mealSchedules/${mealId}`);
      }
    }
  };

  const handleShareMealWithNetwork = async (
    mealEntry: {
      id: string;
      dateIso: string;
      mealSlot: string;
      mealTitle: string;
      totals: {
        caloriesKcal: number;
        proteinGrams: number;
        carbsGrams: number;
        fatGrams: number;
        sugarGrams: number;
        saltGrams: number;
      };
    },
    recipientMembers: MemberProfile[],
    shareWithSquad: boolean
  ) => {
    const senderUid = currentUser?.uid || 'client_personal_log';
    const senderName = (
      profileDisplayName ||
      currentUser?.displayName ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    // Send a direct shared meal entry into each chosen network member's message/log thread
    if (recipientMembers.length > 0) {
      const newDirectMessages: CommunityMessage[] = [];
      for (const recipient of recipientMembers) {
        const msgId = sanitizeId(`msg_meal_${Date.now()}_${recipient.uid.slice(0, 6)}`);
        const textBody = `[Shared Meal Log · ${formatDateDdMmYyyy(mealEntry.dateIso)} · ${mealEntry.mealSlot}] "${mealEntry.mealTitle}" — ${mealEntry.totals.caloriesKcal} kcal (${mealEntry.totals.proteinGrams}g P · ${mealEntry.totals.carbsGrams}g C · ${mealEntry.totals.fatGrams}g F · ${mealEntry.totals.sugarGrams}g sugar · ${mealEntry.totals.saltGrams}g salt). Recorded in Personal & Shared Network Log.`.slice(
          0,
          BLUEPRINT_CONSTRAINTS.MESSAGE_TEXT_MAX
        );
        const msgRecord: CommunityMessage = {
          id: msgId,
          channel: 'direct',
          senderId: senderUid,
          senderName,
          recipientId: recipient.uid,
          recipientName: recipient.displayName.slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX),
          text: textBody,
          linkedSlotId: 'none',
          linkedSlotLabel: '',
        };
        newDirectMessages.push(msgRecord);

        if (currentUser) {
          try {
            const { id: _id, ...firestoreMsg } = msgRecord;
            await commitWithOfflineResilience(
              setDoc(doc(db, 'messages', msgId), {
                ...firestoreMsg,
                createdAt: serverTimestamp(),
              })
            );
          } catch {
            // ignore offline message write error
          }
        }
      }

      if (newDirectMessages.length > 0) {
        setSentDirectMessages((prev) => [...prev, ...newDirectMessages]);
      }
    }

    // If shared with squad/network, also add a Meal Highlight card to socialHighlights
    if (shareWithSquad || recipientMembers.length > 0) {
      const postId = sanitizeId(`social_meal_${Date.now()}`);
      const recipientLabel =
        recipientMembers.length > 0
          ? `Shared with ${recipientMembers.map((r) => r.displayName).join(', ')}`
          : 'Shared with Training Squad';
      const socialEntry: SocialMediaHighlight = {
        id: postId,
        authorId: senderUid,
        authorName: senderName,
        sourcePlatform: profileSocialPlatform === 'none' ? 'Instagram' : profileSocialPlatform,
        socialHandle: profileSocialHandle || '@collett_member',
        highlightType: 'Nutrition & Meal Prep',
        caption: `Logged "${mealEntry.mealTitle}" (${mealEntry.totals.caloriesKcal} kcal · ${mealEntry.totals.proteinGrams}g protein · ${mealEntry.totals.sugarGrams}g sugar · ${mealEntry.totals.saltGrams}g salt) to Personal Log · ${recipientLabel}.`.slice(
          0,
          BLUEPRINT_CONSTRAINTS.SOCIAL_CAPTION_MAX
        ),
        workoutOrMealTag: `${mealEntry.mealSlot} · ${mealEntry.totals.caloriesKcal} kcal`.slice(
          0,
          BLUEPRINT_CONSTRAINTS.SOCIAL_TAG_MAX
        ),
        syndicatedNetworks: 'In-App Personal & Network Log',
        userConsentVerified: true,
        likesCount: 1,
        visibility: 'community',
      };
      setSocialHighlights((prev) => [socialEntry, ...prev]);
    }
  };

  const handleDeleteMealSchedule = async (mealId: string) => {
    setMealSchedules((prev) => {
      const next = prev.filter((m) => m.id !== mealId);
      writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, next);
      return next;
    });
    if (currentUser) {
      try {
        await commitWithOfflineResilience(deleteDoc(doc(db, 'mealSchedules', mealId)));
      } catch (error) {
        if (!isFirestoreOfflineError(error)) {
          handleFirestoreError(error, OperationType.DELETE, `mealSchedules/${mealId}`);
        }
      }
    }
    setStatusBanner({
      type: 'info',
      message: 'Removed meal entry from your Personal Log.',
    });
  };

  const handleCreateProgressCheckin = async (
    entry: Omit<FitnessProgressEntry, 'id' | 'createdAt'>
  ) => {
    const effectiveUid = currentUser?.uid || 'client_personal_log';
    const checkinId = sanitizeId(`prog_${effectiveUid.slice(0, 8)}_${Date.now()}`);
    const pGrams =
      typeof entry.proteinGrams === 'number' && entry.proteinGrams > 0
        ? Math.round(entry.proteinGrams)
        : undefined;
    const cGrams =
      typeof entry.carbsGrams === 'number' && entry.carbsGrams > 0
        ? Math.round(entry.carbsGrams)
        : undefined;
    const fGrams =
      typeof entry.fatGrams === 'number' && entry.fatGrams > 0
        ? Math.round(entry.fatGrams)
        : undefined;
    const computedTotalMacros =
      typeof entry.totalMacrosGrams === 'number' && entry.totalMacrosGrams > 0
        ? Math.round(entry.totalMacrosGrams)
        : pGrams !== undefined || cGrams !== undefined || fGrams !== undefined
          ? (pGrams || 0) + (cGrams || 0) + (fGrams || 0)
          : undefined;
    const computedKcal =
      typeof entry.caloriesKcal === 'number' && entry.caloriesKcal > 0
        ? Math.round(entry.caloriesKcal)
        : pGrams !== undefined || cGrams !== undefined || fGrams !== undefined
          ? (pGrams || 0) * 4 + (cGrams || 0) * 4 + (fGrams || 0) * 9
          : undefined;

    const checkinRecord: FitnessProgressEntry = {
      id: checkinId,
      userId: effectiveUid,
      userName: (entry.userName || 'Club Member').slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX),
      teamName: entry.teamName,
      dateIso: BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(entry.dateIso)
        ? entry.dateIso
        : new Date().toISOString().slice(0, 10),
      bodyweightKg: Math.max(30, Math.min(300, Math.round(entry.bodyweightKg))),
      benchmarkLiftKg: Math.max(0, Math.min(500, Math.round(entry.benchmarkLiftKg))),
      fiveKmTimeSeconds: Math.max(600, Math.min(5400, Math.round(entry.fiveKmTimeSeconds))),
      weeklySessionsCount: Math.max(0, Math.min(21, Math.round(entry.weeklySessionsCount))),
      readinessScore: Math.max(1, Math.min(10, Math.round(entry.readinessScore))),
      note: entry.note.trim().slice(0, BLUEPRINT_CONSTRAINTS.PROGRESS_NOTE_MAX),
      sharedWithTeam: Boolean(entry.sharedWithTeam),
      visibility: 'community',
      ...(pGrams !== undefined ? { proteinGrams: pGrams } : {}),
      ...(cGrams !== undefined ? { carbsGrams: cGrams } : {}),
      ...(fGrams !== undefined ? { fatGrams: fGrams } : {}),
      ...(computedTotalMacros !== undefined ? { totalMacrosGrams: computedTotalMacros } : {}),
      ...(computedKcal !== undefined ? { caloriesKcal: computedKcal } : {}),
    };

    try {
      setProgressCheckins((prev) => {
        const next = [...prev.filter((p) => p.id !== checkinId), checkinRecord].sort((a, b) =>
          a.dateIso.localeCompare(b.dateIso)
        );
        writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, next);
        return next;
      });

      let syncedImmediately = true;
      if (currentUser) {
        const batch = writeBatch(db);
        const strictFirestoreCheckinPayload = {
          userId: currentUser.uid,
          userName: checkinRecord.userName,
          teamName: checkinRecord.teamName,
          dateIso: checkinRecord.dateIso,
          bodyweightKg: checkinRecord.bodyweightKg,
          benchmarkLiftKg: checkinRecord.benchmarkLiftKg,
          fiveKmTimeSeconds: checkinRecord.fiveKmTimeSeconds,
          weeklySessionsCount: checkinRecord.weeklySessionsCount,
          readinessScore: checkinRecord.readinessScore,
          note: checkinRecord.note,
          sharedWithTeam: checkinRecord.sharedWithTeam,
          visibility: 'community' as const,
          createdAt: serverTimestamp(),
        };
        batch.set(doc(db, 'progressCheckins', checkinId), strictFirestoreCheckinPayload);

        const pbSummary = `Benchmark Lift: ${entry.benchmarkLiftKg}kg · ${entry.bodyweightKg}kg BW`.slice(
          0,
          BLUEPRINT_CONSTRAINTS.PB_SUMMARY_MAX
        );
        setMembers((prev) => {
          const next = prev.map((m) =>
            m.uid === currentUser.uid
              ? {
                  ...m,
                  currentWeightKg: checkinRecord.bodyweightKg,
                  personalBestsCount: Math.max(1, (m.personalBestsCount || 0) + 1),
                  latestPbSummary: pbSummary,
                }
              : m
          );
          writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
          return next;
        });

        batch.set(
          doc(db, 'members', currentUser.uid),
          {
            currentWeightKg: checkinRecord.bodyweightKg,
            latestPbSummary: pbSummary,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        const syncRes = await commitWithOfflineResilience(batch.commit());
        syncedImmediately = syncRes.syncedImmediately;
        if (!syncedImmediately) {
          setHasPendingOfflineSync(true);
        }
      }

      const macroNote = computedTotalMacros ? ` · ${computedTotalMacros}g Total Macros` : '';
      setStatusBanner({
        type: 'success',
        message: `Logged progress check-in (${entry.bodyweightKg} kg BW · ${entry.benchmarkLiftKg} kg Benchmark Lift${macroNote})${
          syncedImmediately ? '!' : ' — saved to studio offline cache & queued for sync!'
        }`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.CREATE, `progressCheckins/${checkinId}`);
      }
    }
  };

  const handleStartDirectMessageWithMember = (memberUid: string) => {
    const targetMember = members.find((m) => m.uid === memberUid);
    if (
      targetMember &&
      targetMember.uid !== currentUser?.uid &&
      targetMember.allowDirectMessages === false
    ) {
      setStatusBanner({
        type: 'info',
        message: `${targetMember.displayName} has disabled incoming Direct Messages in their privacy settings.`,
      });
      return;
    }
    setSelectedDmPartnerUid(memberUid);
    setCommunityTab('direct_messages');
    const communityEl = document.getElementById('community');
    communityEl?.scrollIntoView({ behavior: 'smooth' });
  };

  // Direct Messaging Handler
  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      handleSignIn();
      return;
    }
    if (!activeDmPartner) return;

    if (
      activeDmPartner.uid !== currentUser.uid &&
      activeDmPartner.allowDirectMessages === false
    ) {
      setStatusBanner({
        type: 'info',
        message: `${activeDmPartner.displayName} has chosen to disable incoming Direct Messages in their privacy settings.`,
      });
      return;
    }

    const cleanText = dmText.trim().slice(0, BLUEPRINT_CONSTRAINTS.MESSAGE_TEXT_MAX);
    if (!cleanText) return;

    const senderNameClean = (
      profileDisplayName ||
      currentUser.displayName ||
      currentUser.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const linkedSlot =
      calendarSlots.find((s) => s.id === dmLinkedSlotId) ||
      slots.find((s) => s.id === dmLinkedSlotId);
    const linkedId = linkedSlot ? sanitizeId(linkedSlot.id) : 'none';
    const linkedLabel = linkedSlot
      ? `${linkedSlot.offerTitle} · ${formatDateReadable(linkedSlot.dateIso)} @ ${
          linkedSlot.startTime
        }`.slice(0, BLUEPRINT_CONSTRAINTS.LINKED_SLOT_LABEL_MAX)
      : '';

    const msgId = sanitizeId(`dm_${currentUser.uid.slice(0, 8)}_${Date.now()}`);
    const newMsgRecord: CommunityMessage = {
      id: msgId,
      senderId: currentUser.uid,
      senderName: senderNameClean,
      recipientId: sanitizeId(activeDmPartner.uid),
      recipientName: activeDmPartner.displayName.slice(
        0,
        BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX
      ),
      channel: 'direct',
      text: cleanText,
      linkedSlotId: linkedId,
      linkedSlotLabel: linkedLabel,
    };
    try {
      setSentDirectMessages((prev) => [...prev, newMsgRecord]);
      setDmText('');
      setDmLinkedSlotId('none');
      await commitWithOfflineResilience(
        setDoc(doc(db, 'messages', msgId), {
          senderId: newMsgRecord.senderId,
          senderName: newMsgRecord.senderName,
          recipientId: newMsgRecord.recipientId,
          recipientName: newMsgRecord.recipientName,
          channel: 'direct',
          text: newMsgRecord.text,
          linkedSlotId: newMsgRecord.linkedSlotId,
          linkedSlotLabel: newMsgRecord.linkedSlotLabel,
          createdAt: serverTimestamp(),
        })
      );
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.CREATE, `messages/${msgId}`);
      }
    }
  };

  // Public Club Channel Message Handler
  const handleSendChannelMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      handleSignIn();
      return;
    }
    const cleanText = channelMessageText.trim().slice(0, BLUEPRINT_CONSTRAINTS.MESSAGE_TEXT_MAX);
    if (!cleanText) return;

    const senderNameClean = (
      profileDisplayName ||
      currentUser.displayName ||
      currentUser.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const linkedSlot =
      calendarSlots.find((s) => s.id === linkedSlotIdForMsg) ||
      slots.find((s) => s.id === linkedSlotIdForMsg);
    const linkedId = linkedSlot ? sanitizeId(linkedSlot.id) : 'none';
    const linkedLabel = linkedSlot
      ? `${linkedSlot.offerTitle} · ${formatDateReadable(linkedSlot.dateIso)} @ ${
          linkedSlot.startTime
        }`.slice(0, BLUEPRINT_CONSTRAINTS.LINKED_SLOT_LABEL_MAX)
      : '';

    const msgId = sanitizeId(`msg_${currentUser.uid.slice(0, 8)}_${Date.now()}`);
    const newMsgRecord: CommunityMessage = {
      id: msgId,
      senderId: currentUser.uid,
      senderName: senderNameClean,
      recipientId: 'all',
      recipientName: `Channel #${activeChannel}`,
      channel: activeChannel,
      text: cleanText,
      linkedSlotId: linkedId,
      linkedSlotLabel: linkedLabel,
    };
    try {
      setChannelMessages((prev) => [...prev, newMsgRecord]);
      setChannelMessageText('');
      setLinkedSlotIdForMsg('none');
      await commitWithOfflineResilience(
        setDoc(doc(db, 'messages', msgId), {
          senderId: newMsgRecord.senderId,
          senderName: newMsgRecord.senderName,
          recipientId: newMsgRecord.recipientId,
          recipientName: newMsgRecord.recipientName,
          channel: newMsgRecord.channel,
          text: newMsgRecord.text,
          linkedSlotId: newMsgRecord.linkedSlotId,
          linkedSlotLabel: newMsgRecord.linkedSlotLabel,
          createdAt: serverTimestamp(),
        })
      );
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.CREATE, `messages/${msgId}`);
      }
    }
  };

  // Community Forum Handlers: Create Post / Meetup, RSVP, and Reply
  const handleCreateForumPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      handleSignIn();
      return;
    }

    const cleanTitle = newForumTitle.trim().slice(0, BLUEPRINT_CONSTRAINTS.FORUM_TITLE_MAX);
    const cleanBody = newForumBody.trim().slice(0, BLUEPRINT_CONSTRAINTS.FORUM_BODY_MAX);
    if (cleanTitle.length < 2 || cleanBody.length < 2) {
      setStatusBanner({
        type: 'error',
        message: 'Forum post title and message body must each be at least 2 characters.',
      });
      return;
    }

    const authorNameClean = (
      profileDisplayName ||
      currentUser.displayName ||
      currentUser.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const postId = sanitizeId(`post_${currentUser.uid.slice(0, 8)}_${Date.now()}`);
    const cleanLocation = newForumMeetupLocation
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.LOCATION_MAX);
    const cleanDateLabel = (newForumMeetupDate.trim() || 'Flexible / Open')
      .slice(0, 40);

    try {
      const optimisticPost: ForumPost = {
        id: postId,
        authorId: currentUser.uid,
        authorName: authorNameClean,
        category: newForumCategory,
        title: cleanTitle,
        body: cleanBody,
        meetupLocation: cleanLocation,
        meetupDateIso: cleanDateLabel,
        rsvpCount: 1,
        replyCount: 0,
        visibility: 'community',
      };
      setForumPosts((prev) => [optimisticPost, ...prev.filter((p) => p.id !== postId)]);

      const batch = writeBatch(db);
      batch.set(doc(db, 'forumPosts', postId), {
        authorId: currentUser.uid,
        authorName: authorNameClean,
        category: newForumCategory,
        title: cleanTitle,
        body: cleanBody,
        meetupLocation: cleanLocation,
        meetupDateIso: cleanDateLabel,
        rsvpCount: 1,
        replyCount: 0,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (newForumCategory === 'Informal Meetup') {
        const badgeId = sanitizeId(`badge_meetup_${currentUser.uid.slice(0, 8)}_${Date.now()}`);
        const newBadge: AchievementBadge = {
          id: badgeId,
          userId: currentUser.uid,
          userName: authorNameClean,
          badgeCode: 'meetup_host',
          badgeTitle: 'Community Meetup Organizer',
          category: 'duo_accountability',
          detail: `Organized Meetup: ${cleanTitle}`.slice(0, BLUEPRINT_CONSTRAINTS.BADGE_DETAIL_MAX),
          visibility: 'community',
        };
        setAchievements((prev) => {
          const next = [newBadge, ...prev.filter((b) => b.id !== badgeId)];
          writeOfflineCache('collett_local_achievements_v1', next);
          return next;
        });
        batch.set(doc(db, 'achievements', badgeId), {
          userId: currentUser.uid,
          userName: authorNameClean,
          badgeCode: 'meetup_host',
          badgeTitle: 'Community Meetup Organizer',
          category: 'duo_accountability',
          detail: `Organized Meetup: ${cleanTitle}`.slice(0, BLUEPRINT_CONSTRAINTS.BADGE_DETAIL_MAX),
          visibility: 'community',
          createdAt: serverTimestamp(),
        });
      }

      await commitWithOfflineResilience(batch.commit());
      setNewForumTitle('');
      setNewForumBody('');
      setNewForumMeetupLocation('');
      setNewForumMeetupDate('');
      setStatusBanner({
        type: 'success',
        message:
          newForumCategory === 'Informal Meetup'
            ? 'Informal meetup published to the Community Forum + earned the Community Meetup Organizer badge!'
            : 'Discussion thread published to the Community Forum!',
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.CREATE, `forumPosts/${postId}`);
      }
    }
  };

  const handleRsvpForumPost = async (post: ForumPost) => {
    if (!currentUser) {
      handleSignIn();
      return;
    }
    try {
      setForumPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, rsvpCount: p.rsvpCount + 1 } : p))
      );
      await commitWithOfflineResilience(
        updateDoc(doc(db, 'forumPosts', post.id), {
          rsvpCount: post.rsvpCount + 1,
          updatedAt: serverTimestamp(),
        })
      );
      setStatusBanner({
        type: 'success',
        message: `You joined "${post.title}"! (${post.rsvpCount + 1} mates attending)`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `forumPosts/${post.id}`);
      }
    }
  };

  const handleAddForumReply = async (post: ForumPost, e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      handleSignIn();
      return;
    }
    const rawDraft = replyDraftByPostId[post.id] || '';
    const cleanBody = rawDraft.trim().slice(0, BLUEPRINT_CONSTRAINTS.FORUM_REPLY_MAX);
    if (!cleanBody) return;

    const authorNameClean = (
      profileDisplayName ||
      currentUser.displayName ||
      currentUser.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const replyId = sanitizeId(`reply_${currentUser.uid.slice(0, 8)}_${Date.now()}`);
    try {
      const optimisticReply: ForumReply = {
        id: replyId,
        postId: sanitizeId(post.id),
        authorId: currentUser.uid,
        authorName: authorNameClean,
        body: cleanBody,
        visibility: 'community',
      };
      setForumReplies((prev) => [...prev, optimisticReply]);
      setForumPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, replyCount: p.replyCount + 1 } : p))
      );
      setReplyDraftByPostId((prev) => ({ ...prev, [post.id]: '' }));

      const batch = writeBatch(db);
      batch.set(doc(db, 'forumReplies', replyId), {
        postId: sanitizeId(post.id),
        authorId: currentUser.uid,
        authorName: authorNameClean,
        body: cleanBody,
        visibility: 'community',
        createdAt: serverTimestamp(),
      });

      batch.update(doc(db, 'forumPosts', post.id), {
        replyCount: post.replyCount + 1,
        updatedAt: serverTimestamp(),
      });

      await commitWithOfflineResilience(batch.commit());
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `forumReplies/${replyId}`);
      }
    }
  };

  // Profile & Social Consent Handler
  const handleUpdateMemberProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const cleanName = profileDisplayName
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);
    if (!cleanName) return;

    const cleanHandle = profileSocialHandle
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.SOCIAL_HANDLE_MAX);

    try {
      const updatePayload = {
        displayName: cleanName,
        goal: profileGoal,
        bio: profileBio.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIO_MAX),
        socialConsentGranted: profileSocialConsent,
        socialPlatform: profileSocialPlatform,
        socialHandle: cleanHandle,
        updatedAt: serverTimestamp(),
      };

      if (auth.currentUser) {
        const memberDocRef = doc(db, 'members', currentUser.uid);
        const existingSnap = await getDoc(memberDocRef);
        await commitWithOfflineResilience(
          existingSnap.exists()
            ? updateDoc(memberDocRef, updatePayload)
            : setDoc(memberDocRef, {
                uid: currentUser.uid,
                teamName: 'Iron Barbell Squad',
                sessionsCompleted: 1,
                challengesCompleted: 1,
                personalBestsCount: 1,
                latestPbSummary: 'First Collett Studio Strength Check-In',
                visibility: 'community',
                createdAt: serverTimestamp(),
                ...updatePayload,
              })
        );
      }
      setEditingProfile(false);
      setStatusBanner({
        type: 'success',
        message: 'Updated your community profile and social media integration permissions.',
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `members/${currentUser.uid}`);
      }
    }
  };

  // Direct Admin Award Badge to Any Client Handler
  const handleAdminAwardBadgeToMember = async (
    targetUserId: string,
    targetUserName: string,
    badge: CustomBadgeDefinition,
    customDetail: string
  ) => {
    const cleanDetail = (customDetail.trim() || badge.defaultDetail).slice(
      0,
      BLUEPRINT_CONSTRAINTS.BADGE_DETAIL_MAX
    );
    const badgeId = sanitizeId(
      `badge_${badge.code}_${targetUserId.slice(0, 8)}_${Date.now()}`
    );
    const newBadge: AchievementBadge = {
      id: badgeId,
      userId: targetUserId,
      userName: targetUserName.slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX),
      badgeCode: badge.code,
      badgeTitle: badge.title.slice(0, BLUEPRINT_CONSTRAINTS.BADGE_TITLE_MAX),
      category: badge.category,
      detail: cleanDetail,
      visibility: 'community',
    };

    setAchievements((prev) => {
      const withoutDuplicate = prev.filter(
        (b) => !(b.userId === targetUserId && b.badgeCode === badge.code)
      );
      const next = [newBadge, ...withoutDuplicate];
      writeOfflineCache('collett_local_achievements_v1', next);
      return next;
    });

    if (auth.currentUser) {
      try {
        await commitWithOfflineResilience(
          setDoc(doc(db, 'achievements', badgeId), {
            userId: newBadge.userId,
            userName: newBadge.userName,
            badgeCode: newBadge.badgeCode,
            badgeTitle: newBadge.badgeTitle,
            category: newBadge.category,
            detail: newBadge.detail,
            visibility: 'community',
            createdAt: serverTimestamp(),
          })
        );
      } catch {
        // Offline cache already updated
      }
    }
  };

  // Claim Achievement Badge / Log Personal Best Handler
  const handleClaimBadgeOrLogPb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      handleSignIn();
      return;
    }

    const catalogItem =
      mergedBadgeCatalog.find((b) => b.code === selectedBadgeCodeToClaim) ||
      mergedBadgeCatalog[0] ||
      BADGE_CATALOG[0];
    const cleanDetail = (badgeCustomDetail.trim() || catalogItem.defaultDetail).slice(
      0,
      BLUEPRINT_CONSTRAINTS.BADGE_DETAIL_MAX
    );
    if (cleanDetail.length < 2) return;

    const userNameClean = (
      profileDisplayName ||
      currentUser.displayName ||
      currentUser.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const badgeId = sanitizeId(
      `badge_${catalogItem.code}_${currentUser.uid.slice(0, 8)}_${Date.now()}`
    );
    const myExisting = members.find((m) => m.uid === currentUser.uid);

    try {
      const newBadge: AchievementBadge = {
        id: badgeId,
        userId: currentUser.uid,
        userName: userNameClean,
        badgeCode: catalogItem.code,
        badgeTitle: catalogItem.title.slice(0, BLUEPRINT_CONSTRAINTS.BADGE_TITLE_MAX),
        category: catalogItem.category,
        detail: cleanDetail,
        visibility: 'community',
      };

      setAchievements((prev) => {
        const withoutDuplicateCode = prev.filter(
          (b) => !(b.userId === currentUser.uid && b.badgeCode === catalogItem.code)
        );
        const next = [newBadge, ...withoutDuplicateCode];
        writeOfflineCache('collett_local_achievements_v1', next);
        return next;
      });

      // If claiming Consistency Streak or 7-Day Macro Streak, sync with Fitness Tracker streak storage
      if (
        (catalogItem.code === 'consistency_streak' || catalogItem.code === 'macro_streak') &&
        typeof window !== 'undefined'
      ) {
        try {
          const nowLabel = formatDateDdMmYyyy(new Date());
          const last7Isos: string[] = [];
          const base = new Date();
          for (let i = 6; i >= 0; i--) {
            const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            last7Isos.push(`${yyyy}-${mm}-${dd}`);
          }
          window.localStorage.setItem(
            STREAK_VERIFIED_DAYS_STORAGE_KEY,
            JSON.stringify(last7Isos)
          );
          window.localStorage.setItem(STREAK_UNLOCKED_META_STORAGE_KEY, nowLabel);
          window.dispatchEvent(
            new CustomEvent('collett-streak-updated', {
              detail: { verifiedCount: 7, isBadgeUnlocked: true },
            })
          );
        } catch {
          // ignore storage quota errors
        }
      }

      // Immediately update local members state so profile cards reflect the new milestone
      setMembers((prev) => {
        const next = prev.map((m) => {
          if (m.uid !== currentUser.uid) return m;
          return {
            ...m,
            personalBestsCount:
              catalogItem.category === 'personal_best'
                ? (m.personalBestsCount || 0) + 1
                : m.personalBestsCount,
            latestPbSummary:
              catalogItem.category === 'personal_best'
                ? cleanDetail.slice(0, BLUEPRINT_CONSTRAINTS.PB_SUMMARY_MAX)
                : m.latestPbSummary,
            challengesCompleted:
              catalogItem.category === 'challenge_completed'
                ? (m.challengesCompleted || 0) + 1
                : m.challengesCompleted,
            sessionsCompleted:
              catalogItem.category === 'session_milestone'
                ? (m.sessionsCompleted || 1) + 1
                : m.sessionsCompleted,
          };
        });
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
        return next;
      });

      if (auth.currentUser) {
        const batch = writeBatch(db);
        batch.set(doc(db, 'achievements', badgeId), {
          userId: currentUser.uid,
          userName: userNameClean,
          badgeCode: catalogItem.code,
          badgeTitle: catalogItem.title.slice(0, BLUEPRINT_CONSTRAINTS.BADGE_TITLE_MAX),
          category: catalogItem.category,
          detail: cleanDetail,
          visibility: 'community',
          createdAt: serverTimestamp(),
        });

        const memberUpdates: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (catalogItem.category === 'personal_best') {
          memberUpdates.personalBestsCount = (myExisting?.personalBestsCount || 0) + 1;
          memberUpdates.latestPbSummary = cleanDetail.slice(
            0,
            BLUEPRINT_CONSTRAINTS.PB_SUMMARY_MAX
          );
        } else if (catalogItem.category === 'challenge_completed') {
          memberUpdates.challengesCompleted = (myExisting?.challengesCompleted || 0) + 1;
        } else if (catalogItem.category === 'session_milestone') {
          memberUpdates.sessionsCompleted = (myExisting?.sessionsCompleted || 1) + 1;
        }

        batch.set(doc(db, 'members', currentUser.uid), memberUpdates, { merge: true });
        await commitWithOfflineResilience(batch.commit());
      }

      setStatusBanner({
        type: 'success',
        message: `Badge unlocked on your profile: "${catalogItem.title}" (${cleanDetail})!`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `achievements/${badgeId}`);
      }
    }
  };

  // Social Media Highlight & Admin Cross-Platform Publisher Handler
  const handlePublishSocialHighlight = async (e: React.FormEvent, asAdminBroadcast: boolean) => {
    e.preventDefault();
    if (!currentUser) {
      handleSignIn();
      return;
    }

    const myProfile = members.find((m) => m.uid === currentUser.uid);

    if (!asAdminBroadcast && !myProfile?.socialConsentGranted && !profileSocialConsent) {
      setStatusBanner({
        type: 'error',
        message:
          'Please enable Social Media Integration Consent first so the app has your permission to highlight your workouts and meals.',
      });
      return;
    }

    const cleanCaption = socialCaption.trim().slice(0, BLUEPRINT_CONSTRAINTS.SOCIAL_CAPTION_MAX);
    const cleanTag = (
      socialWorkoutOrMealTag.trim() ||
      (asAdminBroadcast ? 'Collett Studio Official Update' : 'Collett Club Member Session')
    ).slice(0, BLUEPRINT_CONSTRAINTS.SOCIAL_TAG_MAX);

    if (cleanCaption.length < 2) {
      setStatusBanner({
        type: 'error',
        message: 'Please enter a workout, meal, or broadcast caption (min 2 characters).',
      });
      return;
    }

    const selectedNets = Object.entries(adminNetworksSelected)
      .filter(([, checked]) => checked)
      .map(([net]) => net);
    const syndicatedStr = asAdminBroadcast
      ? (selectedNets.length > 0 ? selectedNets.join(' · ') : 'Instagram · TikTok · Strava · X').slice(
          0,
          120
        )
      : `Synced from ${myProfile?.socialPlatform || profileSocialPlatform || 'Instagram'} (Member Opt-In)`;

    const authorNameClean = asAdminBroadcast
      ? 'Coach Collett (Official)'
      : (
          profileDisplayName ||
          currentUser.displayName ||
          currentUser.email?.split('@')[0] ||
          'Club Member'
        )
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const handleClean = (
      asAdminBroadcast
        ? '@collett_pt_club'
        : myProfile?.socialHandle || profileSocialHandle || '@collett_member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.SOCIAL_HANDLE_MAX);

    const socialPostId = sanitizeId(`soc_${currentUser.uid.slice(0, 8)}_${Date.now()}`);

    try {
      const optimisticSocial: SocialMediaHighlight = {
        id: socialPostId,
        authorId: currentUser.uid,
        authorName: authorNameClean,
        sourcePlatform: asAdminBroadcast
          ? 'All Official Channels'
          : myProfile?.socialPlatform && myProfile.socialPlatform !== 'none'
            ? myProfile.socialPlatform
            : 'Instagram',
        socialHandle: handleClean || '@collett_member',
        highlightType: asAdminBroadcast ? 'Trainer Broadcast' : socialHighlightType,
        caption: cleanCaption,
        workoutOrMealTag: cleanTag,
        syndicatedNetworks: syndicatedStr,
        userConsentVerified: true,
        likesCount: 1,
        visibility: 'community',
      };
      setSocialHighlights((prev) => [optimisticSocial, ...prev]);

      // Ensure consent is persisted in Firestore before creating a member highlight
      if (auth.currentUser && !asAdminBroadcast && !myProfile?.socialConsentGranted) {
        await commitWithOfflineResilience(
          updateDoc(doc(db, 'members', currentUser.uid), {
            socialConsentGranted: true,
            socialPlatform:
              profileSocialPlatform === 'none' ? 'Instagram' : profileSocialPlatform,
            socialHandle: handleClean || '@collett_member',
            updatedAt: serverTimestamp(),
          })
        );
      }

      await commitWithOfflineResilience(
        setDoc(doc(db, 'socialPosts', socialPostId), {
          authorId: currentUser.uid,
          authorName: authorNameClean,
          sourcePlatform: optimisticSocial.sourcePlatform,
          socialHandle: handleClean || '@collett_member',
          highlightType: optimisticSocial.highlightType,
          caption: cleanCaption,
          workoutOrMealTag: cleanTag,
          syndicatedNetworks: syndicatedStr,
          userConsentVerified: true,
          likesCount: 1,
          visibility: 'community',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      setSocialCaption('');
      setSocialWorkoutOrMealTag('');
      setStatusBanner({
        type: 'success',
        message: asAdminBroadcast
          ? `Broadcast published across ${syndicatedStr} and pinned to the in-app Social Feed!`
          : 'Your opted-in workout/meal highlight is now live in the Community Social Feed!',
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.CREATE, `socialPosts/${socialPostId}`);
      }
    }
  };

  const handleLikeSocialHighlight = async (item: SocialMediaHighlight) => {
    if (!currentUser) {
      handleSignIn();
      return;
    }
    try {
      setSocialHighlights((prev) =>
        prev.map((s) => (s.id === item.id ? { ...s, likesCount: s.likesCount + 1 } : s))
      );
      await commitWithOfflineResilience(
        updateDoc(doc(db, 'socialPosts', item.id), {
          likesCount: item.likesCount + 1,
          updatedAt: serverTimestamp(),
        })
      );
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `socialPosts/${item.id}`);
      }
    }
  };

  const handleDeleteSocialHighlight = async (item: SocialMediaHighlight) => {
    if (!currentUser) return;
    try {
      setSocialHighlights((prev) => prev.filter((s) => s.id !== item.id));
      await commitWithOfflineResilience(deleteDoc(doc(db, 'socialPosts', item.id)));
      setStatusBanner({
        type: 'info',
        message: 'Removed social highlight from the feed.',
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.DELETE, `socialPosts/${item.id}`);
      }
    }
  };

  // Saturday Irchester Park Run & Free Client Events Attendance Declaration Handler
  const handleDeclareFreeEventAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      handleSignIn();
      return;
    }

    const eventMeta =
      FREE_CLUB_EVENTS.find((ev) => ev.eventId === selectedFreeEventId) || FREE_CLUB_EVENTS[0];
    const saturdayClean = BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(selectedSaturdayDateIso)
      ? selectedSaturdayDateIso
      : getNextSaturdayDateIso(0);

    const userNameClean = (
      profileDisplayName ||
      currentUser.displayName ||
      currentUser.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const mateClean = (bringingMateToParkrun.trim() || 'Running with the Collett PT Squad').slice(
      0,
      BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX
    );

    const rsvpDocId = sanitizeId(
      `rsvp_${eventMeta.eventId}_${saturdayClean.replace(/-/g, '')}_${currentUser.uid.slice(0, 10)}`
    );

    setIsSubmittingParkrunRsvp(true);
    try {
      const optimisticRsvp: FreeEventRsvp = {
        id: rsvpDocId,
        eventId: eventMeta.eventId,
        eventTitle: eventMeta.eventTitle.slice(0, 120),
        saturdayDateIso: saturdayClean,
        userId: currentUser.uid,
        userName: userNameClean,
        paceGroup: selectedPaceGroup,
        bringingMateName: mateClean,
        visibility: 'community',
      };
      setFreeEventRsvps((prev) => [optimisticRsvp, ...prev.filter((r) => r.id !== rsvpDocId)]);

      const batch = writeBatch(db);
      batch.set(doc(db, 'freeEventRsvps', rsvpDocId), {
        eventId: eventMeta.eventId,
        eventTitle: eventMeta.eventTitle.slice(0, 120),
        saturdayDateIso: saturdayClean,
        userId: currentUser.uid,
        userName: userNameClean,
        paceGroup: selectedPaceGroup,
        bringingMateName: mateClean,
        visibility: 'community',
        createdAt: serverTimestamp(),
      });

      // Automatically award the Irchester parkrun & Run Club Pacer badge on their profile if not yet earned
      const alreadyHasParkrunBadge = achievements.some(
        (b) => b.userId === currentUser.uid && b.badgeCode === 'run_club_pacer'
      );
      if (!alreadyHasParkrunBadge) {
        const parkrunBadgeId = sanitizeId(`badge_parkrun_${currentUser.uid.slice(0, 10)}`);
        batch.set(doc(db, 'achievements', parkrunBadgeId), {
          userId: currentUser.uid,
          userName: userNameClean,
          badgeCode: 'run_club_pacer',
          badgeTitle: 'Irchester parkrun & Run Club Pacer',
          category: 'challenge_completed',
          detail: `Declared Attendance: ${eventMeta.eventTitle} (${saturdayClean})`,
          visibility: 'community',
          createdAt: serverTimestamp(),
        });
      }

      await commitWithOfflineResilience(batch.commit());
      setShowParkrunPopup(false);
      setStatusBanner({
        type: 'success',
        message: `You're on the squad list for "${eventMeta.eventTitle}" on ${formatDateReadable(
          saturdayClean
        )} (${selectedPaceGroup})!`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `freeEventRsvps/${rsvpDocId}`);
      }
    } finally {
      setIsSubmittingParkrunRsvp(false);
    }
  };

  const handleRemoveFreeEventRsvp = async (rsvp: FreeEventRsvp) => {
    if (!currentUser) return;
    try {
      setFreeEventRsvps((prev) => prev.filter((r) => r.id !== rsvp.id));
      await commitWithOfflineResilience(deleteDoc(doc(db, 'freeEventRsvps', rsvp.id)));
      setStatusBanner({
        type: 'info',
        message: `Removed your attendance declaration for ${formatDateReadable(
          rsvp.saturdayDateIso
        )}.`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.DELETE, `freeEventRsvps/${rsvp.id}`);
      }
    }
  };

  // User Profile: Log Daily Sets, Reps & Weights Handler + Recent Workout Card in Social Feed
  const handleLogDailyExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      handleSignIn();
      return;
    }

    const setsNum = Math.max(1, Math.min(20, parseInt(workoutSets || '4', 10) || 4));
    const repsNum = Math.max(1, Math.min(100, parseInt(workoutReps || '8', 10) || 8));
    const weightNum = Math.max(0, Math.min(500, Math.round(parseFloat(workoutWeightKg || '0') || 0)));
    const totalVolumeKg = Math.min(500000, setsNum * repsNum * weightNum);

    const dateClean = BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(workoutDateIso)
      ? workoutDateIso
      : new Date().toISOString().slice(0, 10);

    const userNameClean = (
      profileDisplayName ||
      currentUser.displayName ||
      currentUser.email?.split('@')[0] ||
      'Club Member'
    )
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

    const cleanNotes = workoutNotes.trim().slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);
    const workoutId = sanitizeId(`wrk_${currentUser.uid.slice(0, 8)}_${Date.now()}`);

    setIsSubmittingWorkoutLog(true);
    try {
      const batch = writeBatch(db);

      batch.set(doc(db, 'workoutLogs', workoutId), {
        userId: currentUser.uid,
        userName: userNameClean,
        dateIso: dateClean,
        exerciseName: workoutExercise,
        sets: setsNum,
        reps: repsNum,
        weightKg: weightNum,
        totalVolumeKg,
        notes: cleanNotes,
        sharedToSocialFeed: workoutShareToFeed,
        visibility: 'community',
        createdAt: serverTimestamp(),
      });

      // Update member profile latest workout / PB summary
      const summaryStr = `${workoutExercise}: ${setsNum}×${repsNum} @ ${weightNum}kg (${totalVolumeKg.toLocaleString()}kg Vol)`.slice(
        0,
        BLUEPRINT_CONSTRAINTS.PB_SUMMARY_MAX
      );
      setMembers((prev) => {
        const next = prev.map((m) =>
          m.uid === currentUser.uid
            ? {
                ...m,
                sessionsCompleted: (m.sessionsCompleted || 0) + 1,
                personalBestsCount: Math.max(1, (m.personalBestsCount || 0) + 1),
                latestPbSummary: summaryStr,
              }
            : m
        );
        writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
        return next;
      });
      batch.set(
        doc(db, 'members', currentUser.uid),
        {
          latestPbSummary: summaryStr,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Also publish a 'Recent Workout' card directly into the Social Feed when enabled
      if (workoutShareToFeed) {
        const myProfile = members.find((m) => m.uid === currentUser.uid);
        const handleClean = (
          myProfile?.socialHandle ||
          profileSocialHandle ||
          '@collett_member'
        )
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.SOCIAL_HANDLE_MAX);

        const socialWorkoutPostId = sanitizeId(
          `soc_wrk_${currentUser.uid.slice(0, 8)}_${Date.now()}`
        );
        const workoutTag = `${workoutExercise} · ${setsNum} Sets × ${repsNum} Reps @ ${weightNum} kg · ${totalVolumeKg.toLocaleString()} kg Vol`.slice(
          0,
          BLUEPRINT_CONSTRAINTS.SOCIAL_TAG_MAX
        );
        const captionStr = `Logged Daily Exercise in User Profile: ${workoutExercise} — ${setsNum} Sets × ${repsNum} Reps @ ${weightNum} kg (${totalVolumeKg.toLocaleString()} kg Total Volume).${
          cleanNotes ? ` Notes: ${cleanNotes}` : ''
        }`.slice(0, BLUEPRINT_CONSTRAINTS.SOCIAL_CAPTION_MAX);

        batch.set(doc(db, 'socialPosts', socialWorkoutPostId), {
          authorId: currentUser.uid,
          authorName: userNameClean,
          sourcePlatform: 'In-App Workout Log',
          socialHandle: handleClean || '@collett_member',
          highlightType: 'Recent Workout',
          caption: captionStr,
          workoutOrMealTag: workoutTag,
          syndicatedNetworks: 'In-App Profile Workout Log · Recent Workout Card',
          userConsentVerified: true,
          likesCount: 1,
          visibility: 'community',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const { syncedImmediately } = await commitWithOfflineResilience(batch.commit());
      const newLogRecord: WorkoutLog = {
        id: workoutId,
        userId: currentUser.uid,
        userName: userNameClean,
        dateIso: dateClean,
        exerciseName: workoutExercise,
        sets: setsNum,
        reps: repsNum,
        weightKg: weightNum,
        totalVolumeKg,
        notes: cleanNotes,
        sharedToSocialFeed: workoutShareToFeed,
        visibility: 'community',
      };
      setWorkoutLogs((prev) => {
        const next = [newLogRecord, ...prev.filter((w) => w.id !== workoutId)];
        writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
        return next;
      });
      if (!syncedImmediately) {
        setHasPendingOfflineSync(true);
      }
      setStatusBanner({
        type: 'success',
        message: `Logged ${workoutExercise} (${setsNum} sets × ${repsNum} reps @ ${weightNum} kg = ${totalVolumeKg.toLocaleString()} kg total volume)${
          workoutShareToFeed ? " and posted a 'Recent Workout' card to the Social Feed" : ''
        }${syncedImmediately ? '!' : ' (saved to offline studio cache — will sync automatically)!'}`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.WRITE, `workoutLogs/${workoutId}`);
      }
    } finally {
      setIsSubmittingWorkoutLog(false);
    }
  };

  // User Profile: Save current Exercise Log form fields as a reusable Workout Template in the Fitness Hub
  const handleSaveProfileExerciseAsTemplate = () => {
    const setsNum = Math.max(1, Math.min(20, parseInt(workoutSets || '4', 10) || 4));
    const repsNum = Math.max(1, Math.min(100, parseInt(workoutReps || '8', 10) || 8));
    const weightNum = Math.max(
      0,
      Math.min(500, Math.round(parseFloat(workoutWeightKg || '0') || 0))
    );
    const cleanNotes = workoutNotes.trim().slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);

    const savedTemplate = saveExerciseAsWorkoutTemplate({
      exerciseName: workoutExercise,
      sets: setsNum,
      reps: repsNum,
      weightKg: weightNum,
      notes: cleanNotes,
      focusCategory: profileGoal || 'Strength Training',
    });

    setSavedWorkoutTemplates(readAllSavedWorkoutTemplates());
    setActiveProfileLoadedTemplateId(savedTemplate.id);
    const message = `Saved "${savedTemplate.name}" (${setsNum} sets × ${repsNum} reps @ ${weightNum} kg) as a reusable Workout Template in the Fitness Hub!`;
    setProfileTemplateSavedNotice(message);
    setStatusBanner({
      type: 'success',
      message,
    });
  };

  const handleAdminLogWorkoutForClient = async (entry: {
    userId: string;
    userName: string;
    dateIso: string;
    exerciseName: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }) => {
    const setsNum = Math.max(1, Math.min(20, Math.round(entry.sets)));
    const repsNum = Math.max(1, Math.min(100, Math.round(entry.reps)));
    const weightNum = Math.max(0, Math.min(500, Math.round(entry.weightKg)));
    const totalVolumeKg = Math.min(500000, setsNum * repsNum * weightNum);
    const dateClean = BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(entry.dateIso)
      ? entry.dateIso
      : new Date().toISOString().slice(0, 10);
    const userNameClean = (entry.userName || 'Club Member')
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);
    const cleanNotes = (entry.notes || 'Assigned by Coach Collett')
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);
    const workoutId = sanitizeId(
      `wrk_${entry.userId.slice(0, 8)}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`
    );

    const newLogRecord: WorkoutLog = {
      id: workoutId,
      userId: entry.userId,
      userName: userNameClean,
      dateIso: dateClean,
      exerciseName: entry.exerciseName as CommonExerciseName,
      sets: setsNum,
      reps: repsNum,
      weightKg: weightNum,
      totalVolumeKg,
      notes: cleanNotes,
      sharedToSocialFeed: false,
      visibility: 'community',
    };

    setWorkoutLogs((prev) => {
      const next = [newLogRecord, ...prev.filter((w) => w.id !== workoutId)];
      writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
      return next;
    });

    const summaryStr = `${entry.exerciseName}: ${setsNum}×${repsNum} @ ${weightNum}kg (${totalVolumeKg.toLocaleString()}kg Vol)`.slice(
      0,
      BLUEPRINT_CONSTRAINTS.PB_SUMMARY_MAX
    );
    setMembers((prev) => {
      const next = prev.map((m) =>
        m.uid === entry.userId
          ? {
              ...m,
              sessionsCompleted: (m.sessionsCompleted || 0) + 1,
              latestPbSummary: summaryStr,
            }
          : m
      );
      writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
      return next;
    });

    if (auth.currentUser) {
      try {
        await commitWithOfflineResilience(
          setDoc(doc(db, 'workoutLogs', workoutId), {
            userId: newLogRecord.userId,
            userName: newLogRecord.userName,
            dateIso: newLogRecord.dateIso,
            exerciseName: newLogRecord.exerciseName,
            sets: newLogRecord.sets,
            reps: newLogRecord.reps,
            weightKg: newLogRecord.weightKg,
            totalVolumeKg: newLogRecord.totalVolumeKg,
            notes: newLogRecord.notes,
            sharedToSocialFeed: false,
            visibility: 'community',
            createdAt: serverTimestamp(),
          })
        );
      } catch {
        // Offline cache already updated
      }
    }
  };

  const handleDeleteWorkoutLog = async (log: WorkoutLog) => {
    if (!currentUser) return;
    try {
      await commitWithOfflineResilience(deleteDoc(doc(db, 'workoutLogs', log.id)));
      setWorkoutLogs((prev) => {
        const next = prev.filter((w) => w.id !== log.id);
        writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
        return next;
      });
      setSelectedWorkoutLogIds((prev) => prev.filter((id) => id !== log.id));
      setStatusBanner({
        type: 'info',
        message: `Removed ${log.exerciseName} log from workout history.`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.DELETE, `workoutLogs/${log.id}`);
      }
    }
  };

  const handleAdminDeleteUser = async (target: {
    uid: string;
    email: string;
    displayName: string;
    accessTier?: UserAccessTier;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!isTrainerAdmin) {
      return { ok: false, error: 'Only Admin users can delete user accounts.' };
    }
    if (isProtectedAdminAccount(target.uid, target.email, target.accessTier)) {
      return { ok: false, error: 'Protected Admin accounts cannot be deleted.' };
    }

    const result = await adminDeleteUserAccount(target);
    if (!result.ok) {
      return result;
    }

    const cleanUid = target.uid.trim();
    const cleanEmail = target.email.trim().toLowerCase();

    setMembers((prev) => {
      const next = prev.filter(
        (m) =>
          m.uid !== cleanUid &&
          m.id !== cleanUid &&
          (!cleanEmail || (m.email || '').trim().toLowerCase() !== cleanEmail)
      );
      writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
      return next;
    });

    if (selectedAdminClientUid === cleanUid) {
      setSelectedAdminClientUid('');
    }

    // Delete Firestore /members/{uid} document when signed in as verified Firebase admin
    if (auth.currentUser && /^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
      try {
        await commitWithOfflineResilience(deleteDoc(doc(db, 'members', cleanUid)));
      } catch (error) {
        if (!isFirestoreOfflineError(error)) {
          handleFirestoreError(error, OperationType.DELETE, `members/${cleanUid}`);
        }
      }
    }

    setStatusBanner({
      type: 'info',
      message: `Deleted user ${target.displayName} (${target.email}) from the platform.`,
    });
    return { ok: true };
  };

  const handleToggleSelectWorkoutLog = (logId: string) => {
    setSelectedWorkoutLogIds((prev) =>
      prev.includes(logId) ? prev.filter((id) => id !== logId) : [...prev, logId]
    );
  };

  const handleDeleteSelectedWorkoutLogs = async () => {
    if (!currentUser) return;
    const userLogIds = new Set(
      workoutLogs.filter((w) => w.userId === currentUser.uid).map((w) => w.id)
    );
    const idsToDelete = selectedWorkoutLogIds.filter((id) => userLogIds.has(id));
    if (idsToDelete.length === 0) return;

    try {
      const batch = writeBatch(db);
      for (const id of idsToDelete) {
        batch.delete(doc(db, 'workoutLogs', id));
      }
      await commitWithOfflineResilience(batch.commit());
      const deleteSet = new Set(idsToDelete);
      setWorkoutLogs((prev) => {
        const next = prev.filter((w) => !deleteSet.has(w.id));
        writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
        return next;
      });
      setSelectedWorkoutLogIds((prev) => prev.filter((id) => !deleteSet.has(id)));
      setStatusBanner({
        type: 'info',
        message: `Removed ${idsToDelete.length} selected workout log${idsToDelete.length === 1 ? '' : 's'} from your workout history.`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.DELETE, 'workoutLogs/batch');
      }
    }
  };

  // Admin Handlers: Update Offer Price / Details
  const startEditingOffer = (offer: TrainingOffer) => {
    setEditingOfferId(offer.id);
    setEditOfferTitle(offer.title);
    setEditOfferPriceGBP((offer.pricePence / 100).toFixed(2));
    setEditOfferDuration(String(offer.durationMinutes));
    setEditOfferMaxPart(String(offer.maxParticipants));
    setEditOfferDescription(offer.description);
    setEditOfferFormat(offer.sessionFormat);
  };

  const handleSaveOfferChanges = async (offer: TrainingOffer) => {
    if (!currentUser) return;
    const parsedPricePence = Math.max(
      500,
      Math.min(100000, Math.round(parseFloat(editOfferPriceGBP || '0') * 100))
    );
    const parsedDuration = Math.max(15, Math.min(240, parseInt(editOfferDuration || '60', 10)));
    const parsedMax = Math.max(1, Math.min(50, parseInt(editOfferMaxPart || '8', 10)));
    const cleanTitle = editOfferTitle
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX);
    const cleanDesc = editOfferDescription
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.OFFER_DESC_MAX);

    if (
      cleanTitle.length < BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MIN ||
      cleanDesc.length < BLUEPRINT_CONSTRAINTS.OFFER_DESC_MIN
    ) {
      setStatusBanner({
        type: 'error',
        message: 'Please provide a valid title (2+ chars) and description (5+ chars).',
      });
      return;
    }

    try {
      const store = loadOneToOneAdminConfig();
      if (store.offersById[offer.id]) {
        saveOneToOneAdminConfig({
          ...store,
          offersById: {
            ...store.offersById,
            [offer.id]: {
              ...store.offersById[offer.id],
              title: cleanTitle,
              description: cleanDesc,
              pricePence: parsedPricePence,
              durationMinutes: parsedDuration,
            },
          },
        });
      }
      setOffers((prev) => {
        const next = prev.map((o) =>
          o.id === offer.id
            ? {
                ...o,
                title: cleanTitle,
                description: cleanDesc,
                pricePence: parsedPricePence,
                durationMinutes: parsedDuration,
                maxParticipants: parsedMax,
                sessionFormat: editOfferFormat,
                active: true,
              }
            : o
        );
        writeOfflineCache(OFFLINE_CACHE_KEYS.OFFERS, next);
        return next;
      });
      await commitWithOfflineResilience(
        updateDoc(doc(db, 'offers', offer.id), {
          title: cleanTitle,
          category: offer.category,
          description: cleanDesc,
          pricePence: parsedPricePence,
          durationMinutes: parsedDuration,
          maxParticipants: parsedMax,
          sessionFormat: editOfferFormat,
          active: true,
          updatedAt: serverTimestamp(),
        })
      );
      setEditingOfferId(null);
      setStatusBanner({
        type: 'success',
        message: `Updated pricing & offer settings for "${cleanTitle}" (${formatGBP(
          parsedPricePence
        )}).`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.UPDATE, `offers/${offer.id}`);
      }
    }
  };

  const handleCreateNewOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    const cleanTitle = newOfferTitle.trim().slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX);
    const cleanDesc = newOfferDescription.trim().slice(0, BLUEPRINT_CONSTRAINTS.OFFER_DESC_MAX);
    if (cleanTitle.length < 2 || cleanDesc.length < 5) {
      setStatusBanner({
        type: 'error',
        message: 'Offer title (min 2 chars) and description (min 5 chars) are required.',
      });
      return;
    }

    const pricePence = Math.max(
      500,
      Math.min(100000, Math.round(parseFloat(newOfferPriceGBP || '35') * 100))
    );
    const durationMinutes = Math.max(15, Math.min(240, parseInt(newOfferDuration || '60', 10)));
    const maxParticipants = Math.max(1, Math.min(50, parseInt(newOfferMaxPart || '8', 10)));
    const offerId = sanitizeId(`offer_${Date.now()}`);

    try {
      const newOfferRecord: TrainingOffer = {
        id: offerId,
        title: cleanTitle,
        category: newOfferCategory,
        description: cleanDesc,
        pricePence,
        durationMinutes,
        maxParticipants,
        sessionFormat: newOfferFormat,
        active: true,
        authorId: currentUser.uid,
      };
      setOffers((prev) => {
        const next = [newOfferRecord, ...prev];
        writeOfflineCache(OFFLINE_CACHE_KEYS.OFFERS, next);
        return next;
      });
      await commitWithOfflineResilience(
        setDoc(doc(db, 'offers', offerId), {
          title: cleanTitle,
          category: newOfferCategory,
          description: cleanDesc,
          pricePence,
          durationMinutes,
          maxParticipants,
          sessionFormat: newOfferFormat,
          active: true,
          authorId: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      setNewOfferTitle('');
      setNewOfferDescription('');
      setStatusBanner({
        type: 'success',
        message: `Published new training offer: "${cleanTitle}" at ${formatGBP(pricePence)}.`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.CREATE, `offers/${offerId}`);
      }
    }
  };

  const handleAddDiarySlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    const targetOffer = offers.find((o) => o.id === newSlotOfferId) || offers[0];
    if (!targetOffer) return;

    if (!BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(newSlotDateIso)) {
      setStatusBanner({ type: 'error', message: 'Date must be in DD-MM-YYYY format.' });
      return;
    }
    if (!BLUEPRINT_CONSTRAINTS.TIME_24H_PATTERN.test(newSlotStartTime)) {
      setStatusBanner({ type: 'error', message: 'Start time must be in 24h HH:MM format.' });
      return;
    }

    const pricePence = newSlotPriceGBP
      ? Math.max(500, Math.min(100000, Math.round(parseFloat(newSlotPriceGBP) * 100)))
      : targetOffer.pricePence;
    const maxCapacity = newSlotCapacity
      ? Math.max(1, Math.min(50, parseInt(newSlotCapacity, 10)))
      : targetOffer.maxParticipants;
    const cleanLocation = newSlotLocation
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.LOCATION_MAX);

    const slotId = sanitizeId(`slot_${newSlotDateIso.replace(/-/g, '')}_${Date.now()}`);

    try {
      const newSlotRecord: DiarySlot = {
        id: slotId,
        offerId: sanitizeId(targetOffer.id),
        offerTitle: targetOffer.title.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX),
        category: targetOffer.category,
        dateIso: newSlotDateIso,
        startTime: newSlotStartTime,
        durationMinutes: targetOffer.durationMinutes,
        pricePence,
        maxCapacity,
        bookedCount: 0,
        location: cleanLocation.length >= 2 ? cleanLocation : 'Collett Studio',
        status: 'open',
        authorId: currentUser.uid,
      };
      setSlots((prev) => {
        const next = [...prev, newSlotRecord].sort((a, b) => {
          const cmpDate = a.dateIso.localeCompare(b.dateIso);
          return cmpDate !== 0 ? cmpDate : a.startTime.localeCompare(b.startTime);
        });
        writeOfflineCache(OFFLINE_CACHE_KEYS.SLOTS, next);
        return next;
      });
      await commitWithOfflineResilience(
        setDoc(doc(db, 'slots', slotId), {
          offerId: sanitizeId(targetOffer.id),
          offerTitle: targetOffer.title.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX),
          category: targetOffer.category,
          dateIso: newSlotDateIso,
          startTime: newSlotStartTime,
          durationMinutes: targetOffer.durationMinutes,
          pricePence,
          maxCapacity,
          bookedCount: 0,
          location: cleanLocation.length >= 2 ? cleanLocation : 'Collett Studio',
          status: 'open',
          authorId: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      setStatusBanner({
        type: 'success',
        message: `Added diary slot: ${targetOffer.title} on ${formatDateReadable(
          newSlotDateIso
        )} at ${newSlotStartTime}.`,
      });
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        handleFirestoreError(error, OperationType.CREATE, `slots/${slotId}`);
      }
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col pb-20 md:pb-0">
      {/* Responsive Top Bar: Left Logo, Centered Single-Line Nav, Right Theme & Auth Controls */}
      <header
        id="site-sticky-header"
        className="relative md:sticky md:top-[var(--dev-viewport-bar-height,0px)] z-40 bg-white/95 backdrop-blur-md border-b-2 border-amber-400/80 shadow-xs px-2.5 sm:px-5 lg:px-6 py-1.5 md:py-2"
      >
        <div className="max-w-[1440px] mx-auto flex flex-nowrap items-center justify-between gap-2 sm:gap-3 lg:gap-5 min-w-0">
          {/* Zone 1 (Left): Brand Logo — Responsive across Mobile, Tablet & Desktop */}
          <a
            href={isPureAdminOnly ? '#admin' : '#home'}
            onClick={(e) => {
              e.preventDefault();
              if (isPureAdminOnly) {
                navigateToLandingSection('#admin');
              } else {
                navigateToHome();
              }
            }}
            className="flex items-center shrink-0"
            aria-label="JSC PT & Performance"
          >
            <img
              src={activeLogoUrl}
              alt="JSC PT & Performance"
              className="h-14 sm:h-16 md:h-20 lg:h-24 xl:h-28 2xl:h-32 w-auto max-w-[130px] sm:max-w-[155px] md:max-w-[180px] lg:max-w-[220px] xl:max-w-[260px] 2xl:max-w-[300px] object-contain rounded-lg bg-transparent block shrink-0 transition-all duration-200"
            />
          </a>

          {/* Zone 2 (Centre): Desktop & Tablet Single-Line Navigation (Dropdown Menu Used on Mobile) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex flex-1 min-w-0 flex-nowrap items-center overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div className="flex flex-nowrap items-center gap-0.5 md:gap-1.5 lg:gap-2.5 mx-auto px-1 text-xs lg:text-sm font-medium text-slate-600 whitespace-nowrap">
              {!isPureAdminOnly && (
                <>
                  <button
                    type="button"
                    onClick={navigateToHome}
                    aria-current={activePage === 'home' ? 'page' : undefined}
                    className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activePage === 'home'
                        ? 'top-nav-link-active'
                        : 'text-slate-700 font-semibold hover:text-slate-900 hover:underline underline-offset-4'
                    }`}
                  >
                    Home
                  </button>
                  {(!isTrainerAdmin || isDeveloperUser || isAdminAlsoClientUser) && (
                    <a
                      href="#diary"
                      onClick={(e) => {
                        e.preventDefault();
                        navigateToLandingSection('#diary');
                      }}
                      aria-current={
                        activePage === 'training-offers' &&
                        (activeAnalyticsSectionKey === 'diary' ||
                          activeAnalyticsSectionKey === 'training-offers')
                          ? 'page'
                          : undefined
                      }
                      className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activePage === 'training-offers' &&
                        (activeAnalyticsSectionKey === 'diary' ||
                          activeAnalyticsSectionKey === 'training-offers')
                          ? 'top-nav-link-active'
                          : 'text-slate-700 font-semibold hover:text-slate-900 hover:underline underline-offset-4'
                      }`}
                    >
                      Booking Diary
                    </a>
                  )}
                  {!isTrainerAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={navigateToMealPhotoAiPage}
                        aria-current={activePage === 'meal-photo-ai' ? 'page' : undefined}
                        className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activePage === 'meal-photo-ai'
                            ? 'top-nav-link-active'
                            : 'text-rose-700 font-semibold hover:text-rose-800 hover:underline underline-offset-4'
                        }`}
                      >
                        AI Meal Scanner
                      </button>
                      <button
                        type="button"
                        onClick={navigateToMealTrackerProPage}
                        aria-current={activePage === 'meal-tracker-pro' ? 'page' : undefined}
                        className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                          activePage === 'meal-tracker-pro'
                            ? 'top-nav-link-active'
                            : 'text-amber-800 font-bold hover:text-amber-950 hover:underline underline-offset-4'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>AI Meal Planner</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={navigateToFitnessTrackerPage}
                    aria-current={
                      activePage === 'fitness-tracker' && fitnessTrackerInitialView !== 'runs'
                        ? 'page'
                        : undefined
                    }
                    className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                      activePage === 'fitness-tracker' && fitnessTrackerInitialView !== 'runs'
                        ? 'top-nav-link-active'
                        : 'text-emerald-700 font-semibold hover:text-emerald-800 hover:underline underline-offset-4'
                    }`}
                  >
                    <span>Fitness Tracker</span>
                  </button>
                  <button
                    type="button"
                    onClick={navigateToRunTrackerPage}
                    aria-current={
                      activePage === 'fitness-tracker' && fitnessTrackerInitialView === 'runs'
                        ? 'page'
                        : undefined
                    }
                    className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer md:hidden ${
                      activePage === 'fitness-tracker' && fitnessTrackerInitialView === 'runs'
                        ? 'top-nav-link-active'
                        : 'text-sky-900 font-semibold hover:text-sky-950 hover:underline underline-offset-4'
                    }`}
                  >
                    Run Tracker
                  </button>
                  {isRegisteredClient && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigateToClientProfilePage(false)}
                        aria-current={activePage === 'client-profile' ? 'page' : undefined}
                        className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                          activePage === 'client-profile'
                            ? 'top-nav-link-active'
                            : 'text-indigo-700 font-semibold hover:text-indigo-800 hover:underline underline-offset-4'
                        }`}
                      >
                        <span>Your Profile</span>
                      </button>
                      <button
                        type="button"
                        onClick={navigateToWorkoutSchedulePage}
                        aria-current={activePage === 'workout-schedule' ? 'page' : undefined}
                        className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                          activePage === 'workout-schedule'
                            ? 'top-nav-link-active'
                            : 'text-emerald-700 font-semibold hover:text-emerald-800 hover:underline underline-offset-4'
                        }`}
                      >
                        <span>Workout Schedule</span>
                      </button>
                    </>
                  )}
                </>
              )}
              {isTrainerAdmin && (
                <>
                  {(isDeveloperUser || isAdminAlsoClientUser || isTrainerAdmin) && (
                    <a
                      href="#admin"
                      onClick={(e) => {
                        e.preventDefault();
                        setAdminConsoleTab('diary_7day_overview');
                        navigateToLandingSection('#admin');
                      }}
                      aria-current={
                        activePage === 'training-offers' &&
                        activeAnalyticsSectionKey === 'admin'
                          ? 'page'
                          : undefined
                      }
                      className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activePage === 'training-offers' &&
                        activeAnalyticsSectionKey === 'admin'
                          ? 'top-nav-link-active'
                          : 'text-indigo-700 font-semibold hover:text-indigo-800 hover:underline underline-offset-4'
                      }`}
                      title="Open the Trainer Admin & Developer Console"
                    >
                      Admin Console
                    </a>
                  )}
                  <a
                    href="#accounts"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToAccountsPage();
                    }}
                    aria-current={activePage === 'admin-accounts' ? 'page' : undefined}
                    className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                      activePage === 'admin-accounts'
                        ? 'top-nav-link-active'
                        : 'text-emerald-700 font-semibold hover:text-emerald-800 hover:underline underline-offset-4'
                    }`}
                    title="Open Accounts & Income Ledger (All Payments, Bookings & Paid Access Income)"
                  >
                    <PoundSterling className="w-3.5 h-3.5 shrink-0" />
                    <span>Accounts</span>
                  </a>
                  <a
                    href="#meal-photo-ai"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToMealPhotoAiPage();
                    }}
                    aria-current={activePage === 'meal-photo-ai' ? 'page' : undefined}
                    className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activePage === 'meal-photo-ai'
                        ? 'top-nav-link-active'
                        : 'text-rose-700 font-semibold hover:text-rose-800 hover:underline underline-offset-4'
                    }`}
                    title="Open the AI Meal Scanner"
                  >
                    AI Meal Scanner
                  </a>
                  <a
                    href="#meal-tracker-pro"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToMealTrackerProPage();
                    }}
                    aria-current={activePage === 'meal-tracker-pro' ? 'page' : undefined}
                    className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                      activePage === 'meal-tracker-pro'
                        ? 'top-nav-link-active'
                        : 'text-amber-800 font-bold hover:text-amber-950 hover:underline underline-offset-4'
                    }`}
                    title="Open AI Meal Planner (14-Day Meal, Recipe & Budget Planner)"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>AI Meal Planner</span>
                  </a>
                  {isPureAdminOnly && (
                    <a
                      href="#fitness-tracker"
                      onClick={(e) => {
                        e.preventDefault();
                        navigateToFitnessTrackerPage(true);
                      }}
                      aria-current={activePage === 'fitness-tracker' ? 'page' : undefined}
                      className={`px-2 sm:px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activePage === 'fitness-tracker'
                          ? 'top-nav-link-active'
                          : 'text-emerald-700 font-semibold hover:text-emerald-800 hover:underline underline-offset-4'
                      }`}
                      title="Open the Fitness Tracker"
                    >
                      Fitness Tracker
                    </a>
                  )}
                </>
              )}
            </div>
          </nav>

          {/* Zone 3 (Right): Theme & Auth Buttons Pinned Right on All Devices (Zero Line Wrapping) */}
          <div className="flex flex-nowrap items-center justify-end gap-1 sm:gap-1.5 shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={() => setIsDarkMode((prev) => !prev)}
              aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-pressed={isDarkMode}
              title={
                isDarkMode
                  ? 'Currently Dark Mode — Click for Light Mode'
                  : 'Currently Light Mode — Click for Dark Mode'
              }
              className={`p-1.5 sm:px-2.5 sm:py-1.5 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 shadow-xs ${
                isDarkMode
                  ? 'bg-amber-400 text-slate-950 border-amber-300 hover:bg-amber-300'
                  : 'bg-slate-900 text-white border-slate-800 hover:bg-slate-800'
              }`}
            >
              {isDarkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                  <span className="hidden lg:inline">Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="hidden lg:inline">Dark Mode</span>
                </>
              )}
            </button>

            {isRegisteredClient && currentUser ? (
              <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 shrink-0 whitespace-nowrap">
                <button
                  type="button"
                  onClick={handleSignOutUser}
                  className="px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 shrink-0 whitespace-nowrap">
                <span
                  className="hidden xl:inline-flex px-2.5 py-1.5 text-xs font-semibold text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-lg items-center gap-1.5 whitespace-nowrap shrink-0"
                  title="You are browsing as a Free User by default"
                >
                  <span>Free User</span>
                  <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase bg-emerald-200 text-emerald-950">
                    Free Access
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenAuthModal('signin')}
                  className="px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center"
                  title="Sign In to your account"
                >
                  Sign In
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="p-1.5 text-slate-700 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer shrink-0 md:hidden"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Desktop/Tablet Admin Utility Sub-Strip (Shown cleanly below main bar only for trainer admins) */}
        {isRegisteredClient && currentUser && isTrainerAdmin && (
          <div className="max-w-7xl mx-auto hidden md:flex flex-nowrap items-center justify-end gap-1.5 pt-1 mt-1 border-t border-slate-100 overflow-x-auto whitespace-nowrap">
            {isRegisteredClient && currentUser && isTrainerAdmin && !isDeveloperUser && (
              <button
                type="button"
                onClick={() => handleToggleAdminAlsoClientUser(!isAdminAlsoClientUser)}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 border ${
                  isAdminAlsoClientUser
                    ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                    : 'bg-amber-100 text-amber-950 border-amber-300 hover:bg-amber-200'
                }`}
                title="Toggle whether your Admin account also acts as a Registered Client User"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAdminAlsoClientUser
                    ? 'Admin + Client User Mode (Switch to Admin-Only)'
                    : 'Admin-Only Mode · Click to Also Set Yourself as Client User'}
                </span>
              </button>
            )}
            {isRegisteredClient && currentUser && isTrainerAdmin && (
              <button
                type="button"
                onClick={() => handleOpenAuthModal('signin')}
                className="px-2.5 py-1 text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
                title="Click to open account sign in or sign out"
              >
                <span className="max-w-[160px] sm:max-w-none truncate">
                  Jake Collett
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase text-white ${
                    isDeveloperUser ? 'bg-indigo-600' : 'bg-rose-600'
                  }`}
                >
                  {isDeveloperUser
                    ? 'Full App Access'
                    : isAdminAlsoClientUser
                      ? 'Admin + Client'
                      : 'Admin Only'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Collapsible Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <nav className="md:hidden mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 gap-1.5 pb-2">
            {!isPureAdminOnly && (
              <>
                <button
                  type="button"
                  onClick={navigateToHome}
                  aria-current={activePage === 'home' ? 'page' : undefined}
                  className={`px-3 py-2.5 text-sm font-bold text-left rounded-lg cursor-pointer ${
                    activePage === 'home'
                      ? 'top-nav-link-active'
                      : 'text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  Home (General Personal Trainer Website)
                </button>
                {(!isTrainerAdmin || isDeveloperUser || isAdminAlsoClientUser) && (
                  <a
                    href="#diary"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToLandingSection('#diary');
                    }}
                    aria-current={
                      activePage === 'training-offers' &&
                      (activeAnalyticsSectionKey === 'diary' ||
                        activeAnalyticsSectionKey === 'training-offers')
                        ? 'page'
                        : undefined
                    }
                    className={`px-3 py-2.5 text-sm font-semibold rounded-lg ${
                      activePage === 'training-offers' &&
                      (activeAnalyticsSectionKey === 'diary' ||
                        activeAnalyticsSectionKey === 'training-offers')
                        ? 'top-nav-link-active'
                        : 'text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    Booking Diary (Express Studio Scheduler)
                  </a>
                )}
                <button
                  type="button"
                  onClick={navigateToMealPhotoAiPage}
                  aria-current={activePage === 'meal-photo-ai' ? 'page' : undefined}
                  className={`px-3 py-2.5 text-sm font-bold text-left rounded-lg cursor-pointer ${
                    activePage === 'meal-photo-ai'
                      ? 'top-nav-link-active'
                      : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
                  }`}
                >
                  AI Meal Scanner (Upload Plate &amp; Sync Assumptions to Fitness Hub)
                </button>
                <button
                  type="button"
                  onClick={navigateToMealTrackerProPage}
                  aria-current={activePage === 'meal-tracker-pro' ? 'page' : undefined}
                  className={`px-3 py-2.5 text-sm font-bold text-left rounded-lg cursor-pointer ${
                    activePage === 'meal-tracker-pro'
                      ? 'top-nav-link-active'
                      : 'text-amber-950 bg-amber-100 hover:bg-amber-200'
                  }`}
                >
                  AI Meal Planner (14-Day Budgeted Meal Planner, Recipes &amp; Local Prices)
                </button>
                <button
                  type="button"
                  onClick={navigateToFitnessTrackerPage}
                  aria-current={
                    activePage === 'fitness-tracker' && fitnessTrackerInitialView !== 'runs'
                      ? 'page'
                      : undefined
                  }
                  className={`px-3 py-2.5 text-sm font-bold text-left rounded-lg cursor-pointer ${
                    activePage === 'fitness-tracker' && fitnessTrackerInitialView !== 'runs'
                      ? 'top-nav-link-active'
                      : 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100'
                  }`}
                >
                  Fitness Tracker (Paid Clients &amp; Free 1-Week Trial)
                </button>
                <button
                  type="button"
                  onClick={navigateToRunTrackerPage}
                  aria-current={
                    activePage === 'fitness-tracker' && fitnessTrackerInitialView === 'runs'
                      ? 'page'
                      : undefined
                  }
                  className={`px-3 py-2.5 text-sm font-bold text-left rounded-lg cursor-pointer ${
                    activePage === 'fitness-tracker' && fitnessTrackerInitialView === 'runs'
                      ? 'top-nav-link-active'
                      : 'text-sky-950 bg-sky-50 hover:bg-sky-100'
                  }`}
                >
                  GPS Run Tracker (Live Speed, Calories &amp; Geo Route Gains)
                </button>
                {isRegisteredClient && (
                  <>
                    <button
                      type="button"
                      onClick={() => navigateToClientProfilePage(false)}
                      aria-current={activePage === 'client-profile' ? 'page' : undefined}
                      className={`px-3 py-2.5 text-sm font-bold text-left rounded-lg cursor-pointer ${
                        activePage === 'client-profile'
                          ? 'top-nav-link-active'
                          : 'text-indigo-900 bg-indigo-50 hover:bg-indigo-100'
                      }`}
                    >
                      Your Profile (Original Goals &amp; Benchmarks)
                    </button>
                    <button
                      type="button"
                      onClick={navigateToWorkoutSchedulePage}
                      aria-current={activePage === 'workout-schedule' ? 'page' : undefined}
                      className={`px-3 py-2.5 text-sm font-bold text-left rounded-lg cursor-pointer ${
                        activePage === 'workout-schedule'
                          ? 'top-nav-link-active'
                          : 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100'
                      }`}
                    >
                      Workout Schedule (Daily &amp; Weekly Drag-and-Drop Routine Planner)
                    </button>
                  </>
                )}
              </>
            )}
            {isTrainerAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAdminConsoleTab('diary_7day_overview');
                    navigateToLandingSection('#admin');
                  }}
                  aria-current={
                    activePage === 'training-offers' && activeAnalyticsSectionKey === 'admin'
                      ? 'page'
                      : undefined
                  }
                  className={`px-3 py-2.5 text-sm font-bold text-left rounded-lg cursor-pointer ${
                    activePage === 'training-offers' && activeAnalyticsSectionKey === 'admin'
                      ? 'top-nav-link-active'
                      : 'text-indigo-800 bg-indigo-50 hover:bg-indigo-100'
                  }`}
                >
                  Admin Console
                </button>
                <button
                  type="button"
                  onClick={navigateToAccountsPage}
                  aria-current={activePage === 'admin-accounts' ? 'page' : undefined}
                  className={`px-3 py-2.5 text-sm font-bold text-left rounded-lg cursor-pointer ${
                    activePage === 'admin-accounts'
                      ? 'top-nav-link-active'
                      : 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100'
                  }`}
                >
                  Accounts (Payments, Bookings &amp; Paid Access Income)
                </button>
                <a
                  href="#meal-photo-ai"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToMealPhotoAiPage();
                  }}
                  aria-current={activePage === 'meal-photo-ai' ? 'page' : undefined}
                  className={`px-3 py-2.5 text-sm font-bold rounded-lg ${
                    activePage === 'meal-photo-ai'
                      ? 'top-nav-link-active'
                      : 'text-rose-700 bg-rose-50 hover:bg-rose-100'
                  }`}
                >
                  06B · AI Meal Scanner
                </a>
                <a
                  href="#meal-tracker-pro"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToMealTrackerProPage();
                  }}
                  aria-current={activePage === 'meal-tracker-pro' ? 'page' : undefined}
                  className={`px-3 py-2.5 text-sm font-bold rounded-lg ${
                    activePage === 'meal-tracker-pro'
                      ? 'top-nav-link-active'
                      : 'text-amber-950 bg-amber-100 hover:bg-amber-200'
                  }`}
                >
                  06C · AI Meal Planner (14-Day Meal, Recipe &amp; Store Price Planner)
                </a>
                {isPureAdminOnly && (
                  <a
                    href="#fitness-tracker"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToFitnessTrackerPage(true);
                    }}
                    aria-current={activePage === 'fitness-tracker' ? 'page' : undefined}
                    className={`px-3 py-2.5 text-sm font-bold rounded-lg ${
                      activePage === 'fitness-tracker'
                        ? 'top-nav-link-active'
                        : 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100'
                    }`}
                  >
                    Fitness Tracker (Diary, Workouts, Run &amp; Cycle Hub)
                  </a>
                )}
              </>
            )}
            <div className="pt-2 mt-1 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowParkrunPopup(true);
                }}
                className="flex-1 py-2.5 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg text-center cursor-pointer"
              >
                Open Free Saturday Parkrun Sign-Up
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleOpenAuthModal('signin');
                }}
                className="py-2.5 px-3 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer"
              >
                Sign In/Register
              </button>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOutUser();
                  }}
                  className="py-2.5 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Sign Out ({profileDisplayName || currentUser.displayName || currentUser.email})
                </button>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* Google Maps Demo Quota Fallback Banner (Case A) */}
      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 flex items-center justify-between gap-4 bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-950"
        >
          <span>
            Map quota limit reached for this preview. Core app features remain available — retry
            later or configure your own Maps API key.
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-medium"
            >
              Learn more
            </a>
            <button
              type="button"
              onClick={() => setGmpQuotaExceeded(false)}
              className="font-semibold hover:text-amber-800 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Studio Offline Persistence Banner when connection drops in the studio */}
      {isOfflineMode && (
        <div className="bg-amber-950 text-amber-100 px-4 sm:px-6 py-2.5 border-b border-amber-800">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong className="text-white">Offline Studio Mode Active:</strong> Viewing your
                cached training diary, progress check-ins, and workout logs via Firestore offline
                persistence. New logs &amp; bookings are saved locally and sync automatically when
                connection returns.
              </span>
            </div>
            <span className="font-mono text-[11px] text-amber-300 shrink-0">
              {slots.length} Diary Slots · {workoutLogs.length} Workout Logs ·{' '}
              {progressCheckins.length} Progress Entries Cached
            </span>
          </div>
        </div>
      )}

      {/* Notification Banner */}
      {statusBanner &&
        (/free 7-day access|7 days of free access|7-day free access/i.test(statusBanner.message) ||
          !/signed in|member login|admin login|admin-only mode|admin \+ client user mode/i.test(
            statusBanner.message
          )) && (
        <div className="bg-slate-900 text-white px-4 sm:px-6 py-3 border-b-2 border-amber-500">
          <div className="max-w-7xl mx-auto flex items-start sm:items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-start sm:items-center gap-2">
              <Check className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>{statusBanner.message}</span>
            </div>
            <button
              onClick={() => setStatusBanner(null)}
              className="text-xs text-amber-300 hover:text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Book a 30 Minute Free Consultation Banner — Keeps showing the 24-hour day/time confirmation notice until Admin books the session in the calendar */}
      {(shouldShowPendingConsultationConfirmationNotice ||
        (shouldShowFree30MinConsultation && !hasCurrentUserBookedFreeConsultation)) && (
        <div
          role="region"
          aria-label="Book a 30 Minute Free Consultation"
          className={`px-4 sm:px-6 py-2.5 border-b-2 ${
            shouldShowPendingConsultationConfirmationNotice
              ? 'bg-emerald-950 border-emerald-400 text-white'
              : 'bg-indigo-950 border-indigo-400 text-white'
          }`}
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm">
            {shouldShowPendingConsultationConfirmationNotice ? (
              <>
                <div className="flex items-start sm:items-center gap-2.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    <strong className="font-extrabold text-white">
                      Your 30 Minute Free Consultation Is Confirmed:
                    </strong>{' '}
                    Coach Jake Collett has received your request.{' '}
                    <strong className="font-bold text-amber-300">
                      The actual day and time will be confirmed in the next 24 hours
                    </strong>{' '}
                    once Admin books your session into the calendar.
                  </span>
                </div>
                {!hasClientBookedAnySession && (
                  <button
                    type="button"
                    onClick={() => navigateToLandingSection('#diary')}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold uppercase tracking-wide cursor-pointer shadow-2xs transition-colors whitespace-nowrap shrink-0"
                  >
                    Book Your First Session →
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="flex items-start sm:items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-amber-300 shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    <strong className="font-extrabold text-amber-300 uppercase tracking-wide mr-1.5">
                      Free 30 Minute Consultation:
                    </strong>
                    {isRegisteredClient
                      ? 'Haven’t booked your first session yet? Book a 30 minute free consultation with Jake Collett to map out your goals and training plan.'
                      : 'New to JSC Personal Training? Book a 30 minute free consultation with Jake Collett at the studio or online — zero obligation.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openFree30MinConsultationModal(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold uppercase tracking-wide cursor-pointer shadow-2xs transition-colors whitespace-nowrap shrink-0"
                >
                  Book a 30 Minute Free Consultation →
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Persistent Questionnaire Completion Reminder Banner (Shown until Questionnaire is completed) */}
      {!isTrainerAdmin &&
        !hasCompletedQuestionnaire &&
        !hasUserCompletedQuestionnaire(currentUser?.uid) && (
        <div
          role="region"
          aria-label="Questionnaire completion reminder"
          className="bg-amber-50 border-b-2 border-amber-400 px-4 sm:px-6 py-2.5 text-slate-900"
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm">
            <div className="flex items-start sm:items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong className="font-extrabold text-slate-950">
                  Action Needed — Complete Your Questionnaire:
                </strong>{' '}
                Tell us your training goals, calorie &amp; macro targets so we can personalise your Fitness Tracker &amp; coaching plan.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowFloatingQuestionnaireReminder(false);
                  setShowGoalsQuestionnaireModal(true);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-amber-300 text-xs font-extrabold uppercase tracking-wide cursor-pointer shadow-2xs transition-colors"
              >
                Complete Questionnaire →
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFloatingQuestionnaireReminder(false);
                  triggerMacroGoalQuestionnaire({
                    triggerSource: 'manual',
                    forceOpen: true,
                    clientName:
                      profileDisplayName ||
                      currentUser?.displayName ||
                      currentUser?.email?.split('@')[0] ||
                      'Member',
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-400 text-slate-900 text-xs font-bold cursor-pointer transition-colors"
              >
                Macro Questionnaire
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ongoing Offer for Registered Users Still Viewing Sample Test Data to Delete All Test Data & Use Personal Data Only */}
      {isRegisteredClient &&
        !isTrainerAdmin &&
        !hasClearedTestData &&
        currentPopupTargetPage !== 'home' &&
        currentPopupTargetPage !== 'diary' && (
          <div
            role="region"
            aria-label="Sample test data active notice"
            className="bg-slate-900 border-b border-amber-400/50 px-4 sm:px-6 py-2.5 text-white"
          >
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="flex items-start sm:items-center gap-2.5">
                <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-mono uppercase tracking-wider font-extrabold whitespace-nowrap shrink-0 mt-0.5 sm:mt-0">
                  Sample Test Data Active
                </span>
                <span className="text-slate-200 leading-snug">
                  You are still viewing pre-loaded sample test data alongside your account on{' '}
                  <strong className="text-white">{currentPopupPageDisplayLabel}</strong>. Ready to
                  use only your personal workouts, meals &amp; progress moving forwards?
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleClearOrOverwriteTestData('manual_button')}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete All Test Data &amp; Use Personal Data Only</span>
              </button>
            </div>
          </div>
        )}

      <main id="top" className="flex-1 overflow-x-clip">
        {activePage === 'terms-and-conditions' ||
        activePage === 'data-protection' ||
        activePage === 'cookies-policy' ? (
          <LegalPolicyPageView
            activeLegalPage={activePage}
            onSelectLegalPage={navigateToLegalPage}
            onBackToHome={
              isPureAdminOnly ? () => navigateToLandingSection('#admin') : navigateToHome
            }
          />
        ) : activePage === 'home' ? (
          <GeneralPtHomePage
            offers={offers}
            bookings={bookings}
            isTrainerAdmin={isTrainerAdmin}
            isPureAdminOnly={isPureAdminOnly}
            isRegisteredClient={isRegisteredClient}
            onBookOneToOneSlot={(slot) => {
              addSlotToBespokeSchedule(slot);
              setStatusBanner({
                type: 'success',
                message: `Added ${slot.offerTitle} (${formatDateDdMmYyyy(slot.dateIso)} at ${slot.startTime}) to your Bespoke Schedule — pay for all your selected sessions together in Multi-Booking.`,
              });
            }}
            currentUserName={
              isRegisteredClient
                ? profileDisplayName ||
                  currentUser?.displayName ||
                  currentUser?.email?.split('@')[0] ||
                  ''
                : ''
            }
            currentUserEmail={isRegisteredClient ? currentUser?.email || '' : ''}
            isSignedIn={isRegisteredClient}
            isRecognisedRegisteredUser={cookieAuthInfo.isRecognisedByCookie}
            recognisedUserEmailOrName={cookieAuthInfo.displayName || cookieAuthInfo.email}
            hasBookedPaidSession={hasUserBookedPaidSession}
            hasBookedAnySession={hasClientBookedAnySession}
            hasBookedFreeConsultation={hasCurrentUserBookedFreeConsultation}
            hasBookedIntroOffer={hasCurrentUserBookedIntroOffer}
            showFreeConsultationOffer={shouldShowFree30MinConsultation}
            onFreeConsultationBooked={markCurrentUserFreeConsultationBooked}
            onMarkPaidSessionBooked={markPaidSessionBookedForever}
            onNavigateToTrainingOffers={(sectionHash = '#training-offers', filterCategory) =>
              navigateToLandingSection(sectionHash, filterCategory)
            }
            onSaveClientGoalDiscovery={handleSaveClientGoalDiscovery}
            onSignInRequest={() => handleOpenAuthModal('signin')}
            onOpenRegisterModal={() => handleOpenAuthModal('register')}
            onSignOut={handleSignOutUser}
            onBookRaundsSessions={async (items, spotsPerSession) => {
              return handleExpressBatchCheckout({
                items: items.map((item) => ({
                  slot: item.slot,
                  stationId: 'raunds_group_floor',
                  stationLabel: '10 Park Rd, Raunds · 1-to-1 Feedback',
                  focusGoal: item.individualRequirementNote || '1-to-1 Trainer Feedback Group Session',
                })),
                bookingType: spotsPerSession === 2 ? 'duo' : spotsPerSession >= 3 ? 'group' : 'individual',
                spotsPerSlot: spotsPerSession,
                selectedMateUid: 'none',
                customMateName: '',
                packTier: 'drop_in',
                splitPaymentWithMate: false,
                shareWithCommunity: true,
                sendMateInviteMessage: false,
              });
            }}
            onOpenWhatsAppModal={() => {
              setWhatsAppJoinedConfirm(false);
              setShowWhatsAppModal(true);
            }}
            onOpenGoalsQuestionnaire={(goalId) => {
              setQuestionnaireInitialGoalId(goalId);
              setShowGoalsQuestionnaireModal(true);
            }}
            onOpenBookSlotChoiceModal={() => {
              setBookSlotModalInitialStep('choice');
              setShowBookSlotChoiceModal(true);
            }}
            onOpenIntroOfferModal={() => {
              if (!isTrainerAdmin && hasCurrentUserBookedIntroOffer) return;
              setShowIntroSixSessionOfferPopup(true);
            }}
            openRaundsScheduleTrigger={openRaundsScheduleTrigger}
            callBusinessHours={callBusinessHours}
            isDarkMode={isDarkMode}
            onOpenAdminSocialLinksManager={() => {
              setAdminConsoleTab('call_social');
              navigateToLandingSection('#admin');
              window.setTimeout(() => {
                document
                  .getElementById('admin-homepage-social-links-manager')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 120);
            }}
            onNavigateToMealPhotoAi={navigateToMealPhotoAiPage}
            onNavigateToMealTrackerPro={navigateToMealTrackerProPage}
            onNavigateToFitnessTracker={navigateToFitnessTrackerPage}
            onOpenDataProtectionPolicy={() => navigateToLegalPage('data-protection')}
            onNavigateToRunTracker={navigateToRunTrackerPage}
            onNavigateToCycleTracker={navigateToCycleTrackerPage}
          />
        ) : activePage === 'meal-photo-ai' ? (
          <>
            {isTrainerAdmin && selectedAdminClientUid && (
              <div className="bg-slate-950 border-b border-amber-500/40 px-4 py-2.5">
                <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-amber-300 font-bold">
                    <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black uppercase tracking-wider">
                      Admin Client View
                    </span>
                    <span>
                      Inspecting AI Meal Scanner for:{' '}
                      <strong className="text-white">
                        {members.find((m) => m.uid === selectedAdminClientUid)?.displayName ||
                          selectedAdminClientUid}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminConsoleTab('user_access');
                      navigateToLandingSection('#admin');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition-all cursor-pointer"
                  >
                    ← Return to Selected Client in Admin Console
                  </button>
                </div>
              </div>
            )}
            <MealPhotoAiTracker
              currentUserId={
                isTrainerAdmin && selectedAdminClientUid
                  ? selectedAdminClientUid
                  : currentUser?.uid || 'client_personal_log'
              }
              currentUserName={
                isTrainerAdmin && selectedAdminClientUid
                  ? members.find((m) => m.uid === selectedAdminClientUid)?.displayName ||
                    'Paying Client'
                  : profileDisplayName || currentUser?.displayName || 'Club Member'
              }
              currentTeamName={
                members.find(
                  (m) =>
                    m.uid ===
                    (isTrainerAdmin && selectedAdminClientUid
                      ? selectedAdminClientUid
                      : currentUser?.uid)
                )?.teamName || 'Fat-Loss & Macro Titans'
              }
              isSignedIn={Boolean(currentUser)}
            currentUser={currentUser}
            userAccessTier={userAccessTier}
            isRecognisedByCookie={cookieAuthInfo.isRecognisedByCookie}
            recognisedUserEmail={cookieAuthInfo.email}
            recognisedUserName={cookieAuthInfo.displayName}
            clientGoal={profileGoal}
            members={members}
            personalMealSchedules={mealSchedules}
            workoutLogs={workoutLogs}
            bookings={bookings}
            onDeletePersonalMealSchedule={handleDeleteMealSchedule}
            onSyncMealToFirestore={handleCreateMealSchedule}
            onShareMealWithNetwork={handleShareMealWithNetwork}
            onBackToHome={
              isPureAdminOnly ? () => navigateToLandingSection('#admin') : navigateToHome
            }
            onNavigateToFitnessHubFoodTracker={() => navigateToLandingSection('#fitness-hub')}
            onNavigateToFitnessTracker2={navigateToFitnessTrackerPage}
            onOpenAuthModal={(mode) => handleOpenAuthModal(mode)}
            onAuthSuccess={(user, message, overrideTier) => {
              setCurrentUser(user);
              setProfileDisplayName(
                user.displayName || user.email?.split('@')[0] || 'Club Member'
              );
              setCookieAuthInfo(getRegisteredUserCookieInfo());
              if (/confirm|register|verified|created/i.test(message)) {
                ensureAllCurrentTestDataForNewRegistration(user.uid);
              }
              if (overrideTier === 'admin' || getActiveUserAccessTier(user) === 'admin') {
                setStatusBanner(null);
              } else {
                setStatusBanner({ type: 'success', message });
              }
            }}
            onOpenIndividualClientLog={(targetUid) => {
              setFocusedClientLogUid(targetUid || 'personal');
              navigateToLandingSection('#fitness-hub');
            }}
            basicAdminPreviewMode={false}
            onEnableAdminClientMode={() => handleToggleAdminAlsoClientUser(true)}
            onNavigateToAdminConsole={() => navigateToLandingSection('#admin')}
            onOpenMealTrackerPro={navigateToMealTrackerProPage}
            onReopenLastQuestionnaire={handleReopenLastCompletedQuestionnaire}
            onClearAllTestData={() => executeClearOrOverwriteTestData('manual_button')}
          />
          </>
        ) : activePage === 'meal-tracker-pro' ? (
          <AiMealTrackerProPage
            currentUserId={
              isTrainerAdmin && selectedAdminClientUid
                ? selectedAdminClientUid
                : currentUser?.uid || 'client_personal_log'
            }
            currentUserName={
              isTrainerAdmin && selectedAdminClientUid
                ? members.find((m) => m.uid === selectedAdminClientUid)?.displayName ||
                  'Paying Client'
                : profileDisplayName || currentUser?.displayName || 'Club Member'
            }
            currentTeamName={
              members.find(
                (m) =>
                  m.uid ===
                  (isTrainerAdmin && selectedAdminClientUid
                    ? selectedAdminClientUid
                    : currentUser?.uid)
              )?.teamName || 'Fat-Loss & Macro Titans'
            }
            isSignedIn={isRegisteredClient}
            isRegisteredClient={isRegisteredClient}
            currentUserEmail={currentUser?.email || cookieAuthInfo.email}
            userAccessTier={userAccessTier}
            clientGoal={profileGoal}
            onNavigateToBasicMealTracker={navigateToMealPhotoAiPage}
            onNavigateToFitnessHub={navigateToFitnessTrackerPage}
            onOpenAuthModal={(mode) => handleOpenAuthModal(mode)}
            onOpenAccessUpgradeModal={() => setShowMealTrackerProAccessModal(true)}
            onSyncMealToFirestore={handleCreateMealSchedule}
          />
        ) : activePage === 'fitness-tracker' ? (
          <>
            {isTrainerAdmin && selectedAdminClientUid && (
              <div className="bg-slate-950 border-b border-amber-500/40 px-4 py-2.5">
                <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-amber-300 font-bold">
                    <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black uppercase tracking-wider">
                      Admin Client View
                    </span>
                    <span>
                      Inspecting Fitness Tracker for:{' '}
                      <strong className="text-white">
                        {members.find((m) => m.uid === selectedAdminClientUid)?.displayName ||
                          selectedAdminClientUid}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminConsoleTab('user_access');
                      navigateToLandingSection('#admin');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition-all cursor-pointer"
                  >
                    ← Return to Selected Client in Admin Console
                  </button>
                </div>
              </div>
            )}
            <FitnessTracker2Page
              currentUser={currentUser}
            userAccessTier={userAccessTier}
            isRecognisedByCookie={cookieAuthInfo.isRecognisedByCookie}
            recognisedUserEmail={cookieAuthInfo.email}
            recognisedUserName={cookieAuthInfo.displayName}
            members={members}
            bookings={
              hasClearedTestData && !hasCompletedQuestionnaire
                ? []
                : hasClearedTestData
                  ? bookings.filter(
                      (b) =>
                        !b.id.startsWith('seed_') &&
                        !b.id.startsWith('bk_seed_') &&
                        (!currentUser?.uid || b.userId === currentUser.uid)
                    )
                  : bookings
            }
            slots={slots}
            offers={offers}
            onBookDiarySlot={(slot) => handleOpenBookingModal(slot)}
            workoutLogs={workoutLogs}
            mealSchedules={mealSchedules}
            progressCheckins={progressCheckins}
            onLogExercise={async ({ exerciseName, dateIso, sets, reps, weightKg, notes }) => {
              const safeSets = Math.max(1, Math.min(20, Math.round(Number(sets) || 1)));
              const safeReps = Math.max(1, Math.min(100, Math.round(Number(reps) || 1)));
              const safeWeightKg = Math.max(0, Math.min(500, Math.round(Number(weightKg) || 0)));
              const totalVolumeKg = Math.min(500000, safeSets * safeReps * safeWeightKg);
              const dateClean = BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(dateIso)
                ? dateIso
                : new Date().toISOString().slice(0, 10);
              const userNameClean = (
                profileDisplayName ||
                currentUser?.displayName ||
                currentUser?.email?.split('@')[0] ||
                'Club Member'
              )
                .trim()
                .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);
              const cleanNotes = notes.trim().slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);
              const uniqueSuffix = Math.random().toString(36).slice(2, 7);
              const workoutId = sanitizeId(
                `wrk_${(currentUser?.uid || 'guest').slice(0, 8)}_${Date.now()}_${uniqueSuffix}`
              );

              const newLogRecord: WorkoutLog = {
                id: workoutId,
                userId: currentUser?.uid || 'collett_trainer',
                userName: userNameClean,
                dateIso: dateClean,
                exerciseName,
                sets: safeSets,
                reps: safeReps,
                weightKg: safeWeightKg,
                totalVolumeKg,
                notes: cleanNotes,
                sharedToSocialFeed: false,
                visibility: 'community',
              };

              if (currentUser && auth.currentUser) {
                try {
                  const { id: _id, ...firestorePayload } = newLogRecord;
                  await commitWithOfflineResilience(
                    setDoc(doc(db, 'workoutLogs', workoutId), {
                      ...firestorePayload,
                      createdAt: serverTimestamp(),
                    })
                  );
                } catch (error) {
                  if (!isFirestoreOfflineError(error)) {
                    handleFirestoreError(error, OperationType.WRITE, `workoutLogs/${workoutId}`);
                  }
                }
              }

              setWorkoutLogs((prev) => {
                const next = [newLogRecord, ...prev.filter((w) => w.id !== workoutId)];
                writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
                return next;
              });
            }}
            onDeleteExercise={(workoutId) => {
              setWorkoutLogs((prev) => {
                const next = prev.filter((w) => w.id !== workoutId);
                writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
                return next;
              });
            }}
            onCreateMealSchedule={handleCreateMealSchedule}
            onDeleteMealSchedule={handleDeleteMealSchedule}
            onOpenAuthModal={(mode) => handleOpenAuthModal(mode)}
            onAuthSuccess={(user, message, tier) => {
              setCurrentUser(user);
              setProfileDisplayName(
                user.displayName || user.email?.split('@')[0] || 'Club Member'
              );
              setCookieAuthInfo(getRegisteredUserCookieInfo());
              if (/confirm|register|verified|created/i.test(message)) {
                ensureAllCurrentTestDataForNewRegistration(user.uid);
              }
              if (tier === 'admin' || getActiveUserAccessTier(user) === 'admin') {
                setStatusBanner(null);
              } else {
                setStatusBanner({ type: 'success', message });
              }
            }}
            onNavigateToAdminConsole={() => {
              setAdminConsoleTab('user_access');
              navigateToLandingSection('#admin');
            }}
            onNavigateToBookingDiary={
              !isTrainerAdmin ? () => navigateToLandingSection('#diary') : undefined
            }
            onOpenAiMealTrackerPreview={navigateToMealPhotoAiPage}
            onOpenClaim14DayAccessPopup={() => setShowClaim14DayAccessPopup(true)}
            isRegisteredClient={isRegisteredClient}
            hasClearedTestData={hasClearedTestData}
            hasCompletedQuestionnaire={hasCompletedQuestionnaire}
            onOpenQuestionnaire={() => {
              setShowFloatingQuestionnaireReminder(false);
              setShowGoalsQuestionnaireModal(true);
            }}
            onClearAllTestData={() => handleClearOrOverwriteTestData('manual_button')}
            onNavigateToClientProfile={() => navigateToClientProfilePage(false)}
            runLogs={runLogs}
            onSaveRunLog={handleSaveRunLog}
            onRenameRunLog={handleRenameRunLog}
            onDeleteRunLog={handleDeleteRunLog}
            onUpdateRunFootage={handleUpdateRunFootage}
            cycleLogs={cycleLogs}
            onSaveCycleLog={handleSaveCycleLog}
            onRenameCycleLog={handleRenameCycleLog}
            onDeleteCycleLog={handleDeleteCycleLog}
            onUpdateCycleFootage={handleUpdateCycleFootage}
            initialViewMode={fitnessTrackerInitialView}
          />
          </>
        ) : activePage === 'client-profile' || activePage === 'workout-schedule' ? (
          <>
            {activePage === 'client-profile' && isTrainerAdmin && selectedAdminClientUid && (
              <div className="bg-slate-950 border-b border-amber-500/40 px-4 py-2.5">
                <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-amber-300 font-bold">
                    <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black uppercase tracking-wider">
                      Admin Client View
                    </span>
                    <span>
                      Inspecting Goal Questionnaire &amp; Benchmark Profile for:{' '}
                      <strong className="text-white">
                        {members.find((m) => m.uid === selectedAdminClientUid)?.displayName ||
                          selectedAdminClientUid}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminConsoleTab('user_access');
                      navigateToLandingSection('#admin');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition-all cursor-pointer"
                  >
                    ← Return to Selected Client in Admin Console
                  </button>
                </div>
              </div>
            )}
            <ClientProfilePage
              key={
                activePage === 'workout-schedule'
                  ? `workout-schedule_${currentUser?.uid || 'self'}`
                  : `client-profile_${selectedAdminClientUid || 'default'}`
              }
              standaloneSchedulePageMode={activePage === 'workout-schedule'}
              initialSelectedClientUid={
                activePage === 'workout-schedule' ? undefined : selectedAdminClientUid || undefined
              }
              onNavigateToClientProfileQuestionnaire={() => {
                if (typeof window !== 'undefined') {
                  try {
                    window.sessionStorage.setItem('collett_scroll_to_intake_questionnaire', '1');
                  } catch {
                    // ignore storage errors
                  }
                }
                navigateToClientProfilePage(false, true);
              }}
              currentUser={currentUser}
            userAccessTier={userAccessTier}
            isTrainerAdmin={isTrainerAdmin}
            isRegisteredClient={isRegisteredClient}
            members={members}
            progressCheckins={progressCheckins}
            workoutLogs={workoutLogs}
            mealSchedules={mealSchedules}
            bookings={
              hasClearedTestData && !hasCompletedQuestionnaire
                ? []
                : hasClearedTestData
                  ? bookings.filter(
                      (b) =>
                        !b.id.startsWith('seed_') &&
                        !b.id.startsWith('bk_seed_') &&
                        (!currentUser?.uid || b.userId === currentUser.uid)
                    )
                  : bookings
            }
            forceOpenWeeklyPromptTrigger={forceOpenWeeklyPromptTrigger}
            onSaveProgressCheckinToApp={handleCreateProgressCheckin}
            onUpdateMemberBaselineInApp={(uid, updates) => {
              setMembers((prev) => {
                const next = prev.map((m) => (m.uid === uid ? { ...m, ...updates } : m));
                writeOfflineCache(OFFLINE_CACHE_KEYS.MEMBERS, next);
                return next;
              });
            }}
            onNavigateToBookingDiary={
              !isTrainerAdmin ? () => navigateToLandingSection('#diary') : undefined
            }
            onNavigateToFitnessTracker={() => navigateToLandingSection('#fitness-hub')}
            onOpenQuestionnaire={() => {
              setReopenGoalsQuestionnaireSaved(
                hasCompletedQuestionnaire || hasUserCompletedQuestionnaire(currentUser?.uid)
              );
              setShowFloatingQuestionnaireReminder(false);
              setShowGoalsQuestionnaireModal(true);
            }}
            onOpenAuthModal={(mode) => handleOpenAuthModal(mode)}
            hasClearedTestData={hasClearedTestData}
            onClearOrOverwriteTestData={handleClearOrOverwriteTestData}
            clearedTestDataBackup={clearedTestDataBackup}
            onReinstateClearedTestData={handleReinstateClearedTestData}
            onImportClientDataToApp={handleImportClientDataToApp}
            onRecordDayWorkoutRoutine={handleRecordRoutineDayWorkoutLogs}
            runLogs={runLogs}
            cycleLogs={cycleLogs}
            onUpdateRunFootage={handleUpdateRunFootage}
            onUpdateCycleFootage={handleUpdateCycleFootage}
            onDeleteRunLog={handleDeleteRunLog}
            onDeleteCycleLog={handleDeleteCycleLog}
          />
          </>
        ) : isTrainerAdmin && activePage === 'admin-accounts' ? (
          <AdminAccountsPanel
            bookings={bookings}
            members={members}
            adminEmail={currentUser?.email || ADMIN_EMAIL}
            onNavigateToAdminTab={(tab) => {
              setAdminConsoleTab(tab);
              navigateToLandingSection('#admin');
            }}
            onStatusNotice={(message) => setStatusBanner({ type: 'success', message })}
          />
        ) : (
          <>
            {/* Dedicated Booking Diary Page — Shows Book Training Slot popup at the top of the page with the 3 options at the top and the selected option rendered below */}
            {(!isTrainerAdmin || isDeveloperUser || isAdminAlsoClientUser) &&
              (activeAnalyticsSectionKey === 'diary' ||
                activeAnalyticsSectionKey === 'training-offers') && (
              <section id="diary" className="border-b border-slate-200 bg-slate-100/70">
                <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6">
                  {/* 1. Free 30 Minute Consultation Banner — Keeps showing the 24-hour day/time confirmation notice until Admin books the session in the calendar */}
                  {!isRegisteredClient &&
                    (shouldShowPendingConsultationConfirmationNotice ||
                      (shouldShowFree30MinConsultation && !hasVisitorBookedFreeConsultation)) && (
                    shouldShowPendingConsultationConfirmationNotice ? (
                      <div className="bg-emerald-950 text-white rounded-2xl p-4 sm:p-5 border-2 border-emerald-400/90 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                              <Check className="w-3.5 h-3.5" />
                              Free 30 Minute Consultation Requested
                            </span>
                            <span className="text-xs font-mono text-amber-300 font-semibold">
                              Day &amp; Time Confirmed Within 24 Hours · Training Options Unlocked
                            </span>
                          </div>
                          <h3 className="font-display text-base sm:text-lg font-extrabold uppercase tracking-tight text-white">
                            Your 30 Minute Free Consultation Is Confirmed — Class &amp; Session Selection Is Now Unlocked
                          </h3>
                          <p className="text-xs sm:text-sm text-emerald-100/90 max-w-3xl leading-relaxed">
                            Coach Jake Collett has received your complimentary 30 minute consultation
                            request.{' '}
                            <strong className="text-amber-300 font-bold">
                              The actual day and time will be confirmed in the next 24 hours
                            </strong>{' '}
                            once Admin has booked your session into the studio calendar. This notice
                            will remain visible until your consultation is booked into the calendar.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenAuthModal('signin')}
                            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-bold text-xs cursor-pointer transition-colors"
                          >
                            Member Log In
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white rounded-2xl p-4 sm:p-6 border-2 border-amber-500 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                              <Lock className="w-3.5 h-3.5" />
                              Mandatory Requirement · Free 30 Minute Consultation
                            </span>
                            <span className="text-xs font-mono text-amber-800 font-semibold">
                              Required Before Individual PT Bookings
                            </span>
                          </div>
                          <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-slate-950">
                            Individual Personal Training Sessions Require a Free 30 Minute Consultation First
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-700 max-w-3xl leading-relaxed">
                            You <strong className="text-slate-950 font-bold">cannot book any individual Personal Training sessions unless you book the Free 30 Minute Consultation</strong>. The{' '}
                            <strong className="text-slate-950 font-bold">
                              Free 30 Minute Consultation must be completed to assess your client requirements and goals
                            </strong>
                            . Class and session selection in{' '}
                            <span className="font-semibold text-slate-900">
                              Book Training Slot · Choose your Training Options
                            </span>{' '}
                            below remains locked until your Free 30 Minute Consultation is booked
                            (or log in if you have already completed yours).
                          </p>
                        </div>
                        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openFree30MinConsultationModal(null)}
                            className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs sm:text-sm cursor-pointer transition-colors shadow-sm text-center"
                          >
                            Book a 30 Minute Free Consultation →
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenAuthModal('signin')}
                            className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs sm:text-sm cursor-pointer transition-colors text-center"
                          >
                            Log In
                          </button>
                        </div>
                      </div>
                    )
                  )}

                  {/* Registered Clients: Complimentary 30 Minute Free Consultation Offer & Persistent 24-Hour Confirmation Notice until Admin books it in the calendar */}
                  {isRegisteredClient &&
                    (shouldShowPendingConsultationConfirmationNotice ||
                      (shouldShowFree30MinConsultation && !hasCurrentUserBookedFreeConsultation)) && (
                    shouldShowPendingConsultationConfirmationNotice ? (
                      <div className="bg-emerald-950 text-white rounded-2xl p-4 sm:p-5 border-2 border-emerald-400/90 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                              <Check className="w-3.5 h-3.5" />
                              30 Minute Free Consultation Requested
                            </span>
                            <span className="text-xs font-mono text-amber-300 font-semibold">
                              Actual Day &amp; Time Confirmed Within 24 Hours
                            </span>
                          </div>
                          <h3 className="font-display text-base sm:text-lg font-extrabold uppercase tracking-tight text-white">
                            Your 30 Minute Free Consultation Is Confirmed
                          </h3>
                          <p className="text-xs sm:text-sm text-emerald-100/90 max-w-3xl leading-relaxed">
                            Coach Jake Collett has received your complimentary 30 minute consultation
                            request.{' '}
                            <strong className="text-amber-300 font-bold">
                              The actual day and time will be confirmed in the next 24 hours
                            </strong>{' '}
                            once Admin books your session into the calendar. This confirmation will
                            stay visible here until your consultation has been booked into the
                            calendar.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white rounded-2xl p-4 sm:p-6 border-2 border-indigo-600 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-mono uppercase tracking-wider font-extrabold">
                              <Calendar className="w-3.5 h-3.5" />
                              Complimentary · 30 Minute Free Consultation
                            </span>
                            <span className="text-xs font-mono text-indigo-800 font-semibold">
                              For Clients Who Haven&apos;t Booked A Session Yet
                            </span>
                          </div>
                          <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-slate-950">
                            Book a 30 Minute Free Consultation Before Your First Session
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-700 max-w-3xl leading-relaxed">
                            You haven&apos;t booked any training sessions yet. Claim your{' '}
                            <strong className="text-slate-950 font-bold">
                              Free 30 Minute Personal Training Consultation
                            </strong>{' '}
                            with Jake Collett (in-studio at 10 Park Road, Raunds or online) to assess
                            your goals, training background, and ideal weekly plan — zero obligation.
                          </p>
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openFree30MinConsultationModal(null)}
                            className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs sm:text-sm cursor-pointer transition-colors shadow-sm text-center whitespace-nowrap"
                          >
                            Book a 30 Minute Free Consultation →
                          </button>
                        </div>
                      </div>
                    )
                  )}

                  {/* 2. Unlogged-in Visitors: Introductory Offer Callout Banner directly BELOW the Consultation Requirement Notice */}
                  {!isRegisteredClient &&
                    !showIntroSixSessionOfferPopup &&
                    !hasCurrentUserBookedIntroOffer &&
                    !hasUserBookedPaidSession &&
                    !isTrainerAdmin && (
                      <div className="bg-slate-950 text-white rounded-2xl p-4 sm:p-5 border-2 border-amber-400/90 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                              New Introductory Offer · £100
                            </span>
                            <span className="text-xs font-mono text-amber-300 font-semibold">
                              Free 30 Min Consultation + 4 Hours 1-1 Personal Training (£100 Total)
                            </span>
                          </div>
                          <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-white">
                            Free 30 Min Consultation and 4 hours 1-1 Personal Training for £100
                          </h3>
                          <p className="text-xs text-slate-300 max-w-3xl">
                            Available exclusively for new visitors and clients who haven&apos;t
                            booked any paid training sessions to date. Schedule your Free 30 Minute
                            Consultation and four 1-Hour 1-1 Personal Training slots into the diary
                            and pay in full (£100) or with a deposit.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowIntroSixSessionOfferPopup(true)}
                          className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm shrink-0 cursor-pointer transition-colors shadow-sm"
                        >
                          Book Free 30 Min Consultation + 4 Hours 1-1 PT (£100) →
                        </button>
                      </div>
                    )}

                  {/* 3. Book Training Slot · Choose your Training Options — Shown to ALL visitors & members; class selection locked for unlogged-in users until Free 30 Minute Consultation is booked */}
                  <GuidedBookingFlowModal
                    isOpen={true}
                    displayMode="inline"
                    initialStep="choice"
                    resetToChoiceTrigger={diaryTopResetTrigger}
                    onClose={() => setDiaryTopResetTrigger((prev) => prev + 1)}
                    offers={offers}
                    slots={slots}
                    bookings={bookings}
                    bookingsBySlotId={bookingsBySlotId}
                    currentUserUid={currentUser?.uid}
                    currentUserName={
                      profileDisplayName ||
                      currentUser?.displayName ||
                      currentUser?.email?.split('@')[0] ||
                      undefined
                    }
                    selectionLockedUntilConsultation={
                      !isRegisteredClient && !hasVisitorBookedFreeConsultation
                    }
                    onRequestBookFreeConsultation={(attemptedOptionTitle) => {
                      openFree30MinConsultationModal(attemptedOptionTitle || null);
                    }}
                    onRequestSignIn={() => handleOpenAuthModal('signin')}
                    onRescheduleBooking={handleRescheduleBooking}
                    onConfirmGuidedBooking={async (guidedPayload) => {
                      const batchTimestamp = Date.now();
                      const paymentTag =
                        guidedPayload.paymentMethod === 'card_full'
                          ? 'card100'
                          : `cashday_dep${guidedPayload.depositPercentage}pct`;
                      const paymentRef = sanitizeId(`pay_${paymentTag}_${batchTimestamp}`);
                      const effectiveUid = currentUser?.uid || 'free_user_client';
                      const effectiveUserName = (
                        guidedPayload.clientName ||
                        profileDisplayName ||
                        currentUser?.displayName ||
                        'Club Member'
                      )
                        .trim()
                        .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

                      if (currentUser && isRegisteredClient) {
                        await handleExpressBatchCheckout(guidedPayload);
                      } else {
                        const perSessionCardPence = Math.max(
                          100,
                          Math.round(
                            guidedPayload.cardChargedNowPence /
                              Math.max(1, guidedPayload.items.length)
                          )
                        );
                        const newLocalBookings: Booking[] = guidedPayload.items.map(
                          (item, idx) => ({
                            id: sanitizeId(`bk_guided_${batchTimestamp}_${idx}`),
                            slotId: sanitizeId(item.slot.id),
                            offerTitle: item.slot.offerTitle.slice(
                              0,
                              BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX
                            ),
                            dateIso: item.slot.dateIso,
                            startTime: item.slot.startTime,
                            userId: effectiveUid,
                            userName: effectiveUserName,
                            bookingType: guidedPayload.bookingType,
                            spotsBooked: guidedPayload.spotsPerSlot,
                            partnerId: 'none',
                            partnerName:
                              guidedPayload.paymentMethod === 'cash_on_day'
                                ? `Cash on Day (£${(
                                    guidedPayload.cashDueOnDayPence / 100
                                  ).toFixed(2)} due)`
                                : 'Paid in Full via Card',
                            amountPaidPence: perSessionCardPence,
                            paymentRef,
                            status: 'confirmed',
                            sharedWithCommunity: true,
                            visibility: 'community',
                          })
                        );

                        setBookings((prev) => {
                          const next = [...newLocalBookings, ...prev];
                          writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
                          return next;
                        });
                      }

                      const cashNote =
                        guidedPayload.paymentMethod === 'cash_on_day'
                          ? ` (${guidedPayload.depositPercentage}% card deposit £${(
                              guidedPayload.cardChargedNowPence / 100
                            ).toFixed(2)} paid now · £${(
                              guidedPayload.cashDueOnDayPence / 100
                            ).toFixed(2)} cash due on the day)`
                          : ` (£${(guidedPayload.cardChargedNowPence / 100).toFixed(
                              2
                            )} paid in full by card)`;

                      markPaidSessionBookedForever();
                      void sendBookingConfirmationEmail({
                        bookingReference: paymentRef.toUpperCase(),
                        clientName: effectiveUserName,
                        clientEmail:
                          currentUser?.email &&
                          !currentUser.email.toLowerCase().includes(ADMIN_EMAIL.toLowerCase())
                            ? currentUser.email
                            : 'client@jscptperformance.co.uk',
                        sessionTitle:
                          guidedPayload.items[0]?.slot.offerTitle || 'Training Session',
                        sessionDatesAndTimes: guidedPayload.items.map(
                          (it) =>
                            `${formatDateDdMmYyyy(it.slot.dateIso)} · ${it.slot.startTime} (${it.slot.offerTitle})`
                        ),
                        location:
                          guidedPayload.items[0]?.slot.location ||
                          'Private Gym Studio — Keystone House, Boundary Road, Rushden NN10 0BW',
                        spotsBooked: guidedPayload.spotsPerSlot || 1,
                        amountPaidGbp: Number(
                          ((guidedPayload.cardChargedNowPence || 0) / 100).toFixed(2)
                        ),
                        paymentReference: paymentRef.toUpperCase(),
                        paymentStatus:
                          guidedPayload.paymentMethod === 'cash_on_day'
                            ? 'Deposit Paid · Cash on Day'
                            : 'Paid in Full',
                      });
                      setStatusBanner({
                        type: 'success',
                        message: `Thank you for your booking! Confirmation email sent — ${guidedPayload.items.length} session(s) confirmed for ${effectiveUserName}${cashNote}!`,
                      });
                      return true;
                    }}
                  />

                  {/* Optional Collapsible Drawer for My Confirmed Schedule & Google Calendar Sync (Registered Users Only) */}
                  {isRegisteredClient && (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                      <button
                        type="button"
                        onClick={() => setShowSecondaryDiaryTools((prev) => !prev)}
                        className="w-full px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-800 transition-colors"
                      >
                        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider font-bold text-slate-200">
                          <Calendar className="w-4 h-4 text-indigo-400 shrink-0" />
                          <span>
                            Live Schedule, My Confirmed Schedule &amp; Google Calendar Sync
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-[11px] font-mono text-indigo-300 font-semibold">
                          {showSecondaryDiaryTools ? 'Hide Tools ▲' : 'Open Tools ▼'}
                        </span>
                      </button>

                      {showSecondaryDiaryTools && (
                        <div className="p-4 sm:p-6 space-y-8 border-t border-slate-200">
                          <BookingSystem3Page
                            slots={slots}
                            offers={offers}
                            bookings={bookings}
                            bookingsBySlotId={bookingsBySlotId}
                            members={members}
                            currentUserUid={currentUser?.uid}
                            currentUserName={
                              profileDisplayName ||
                              currentUser?.displayName ||
                              currentUser?.email?.split('@')[0] ||
                              undefined
                            }
                            initialCategoryFilter={diaryCategoryFilter}
                            initialSystemMode={diaryBookingSystemMode}
                            onSystemModeChange={setDiaryBookingSystemMode}
                            onOpenSessionTypeChoiceModal={() => {
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            onJumpToHomepageRaundsGroupSchedule={() => {
                              setActivePage('home');
                              setOpenRaundsScheduleTrigger((prev) => prev + 1);
                            }}
                            onExpressBatchCheckout={handleExpressBatchCheckout}
                            onOpenClassicModal={(slot, preferredMode) =>
                              handleOpenBookingModal(slot, preferredMode)
                            }
                            onCancelBooking={handleCancelBooking}
                            onRescheduleBooking={handleRescheduleBooking}
                            onToggleBookingPrivacy={(booking) =>
                              handleToggleBookingShareStatus(
                                booking,
                                booking.sharedWithCommunity === false
                              )
                            }
                            onSignInRequest={handleSignIn}
                            onSyncBookingToGoogleCalendar={(bookingId) => {
                              setCalendarSyncBookingId(bookingId);
                              scrollToSectionBelowHeader('google-calendar-sync-hub');
                            }}
                          />
                          <GoogleCalendarSyncPanel
                            currentUser={currentUser}
                            bookings={bookings}
                            slots={slots}
                            externalSyncRequestBookingId={calendarSyncBookingId}
                            onClearExternalSyncRequest={() => setCalendarSyncBookingId(null)}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Logged-in Clients who haven't claimed the £100 offer or booked paid training sessions yet: Introductory Offer Banner */}
                  {isRegisteredClient &&
                    !showIntroSixSessionOfferPopup &&
                    !hasCurrentUserBookedIntroOffer &&
                    !hasUserBookedPaidSession &&
                    !isTrainerAdmin && (
                      <div className="bg-slate-950 text-white rounded-2xl p-4 sm:p-5 border-2 border-amber-400/90 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                              New Introductory Offer · £100
                            </span>
                            <span className="text-xs font-mono text-amber-300 font-semibold">
                              Free 30 Min Consultation + 4 Hours 1-1 Personal Training (£100 Total)
                            </span>
                          </div>
                          <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-white">
                            Free 30 Min Consultation and 4 hours 1-1 Personal Training for £100
                          </h3>
                          <p className="text-xs text-slate-300 max-w-3xl">
                            Available exclusively for new visitors and clients who haven&apos;t
                            booked any paid training sessions to date. Schedule your Free 30 Minute
                            Consultation and four 1-Hour 1-1 Personal Training slots into the diary
                            and pay in full (£100) or with a deposit.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowIntroSixSessionOfferPopup(true)}
                          className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm shrink-0 cursor-pointer transition-colors shadow-sm"
                        >
                          Book Free 30 Min Consultation + 4 Hours 1-1 PT (£100) →
                        </button>
                      </div>
                    )}
                </div>
              </section>
            )}

            {/* Legacy Fitness Tracker 1 section removed (Fitness Tracker 2 is kept) */}
            {!isPureAdminOnly && activeAnalyticsSectionKey === ('disabled-fitness-hub' as string) && (
              <>
                <ClientFitnessHub
          currentUser={currentUser}
          members={members}
          bookings={bookings}
          workoutLogs={workoutLogs}
          mealSchedules={mealSchedules}
          progressCheckins={progressCheckins}
          onSignIn={handleSignIn}
          onSaveClientProfileAndPrivacy={handleSaveClientProfileAndPrivacy}
          onToggleBookingShareStatus={handleToggleBookingShareStatus}
          onCreateMealSchedule={handleCreateMealSchedule}
          onDeleteMealSchedule={handleDeleteMealSchedule}
          onCreateProgressCheckin={handleCreateProgressCheckin}
          onStartDirectMessageWithMember={handleStartDirectMessageWithMember}
          onQuickLogExercise={async ({ exerciseName, dateIso, sets, reps, weightKg, notes }) => {
            const totalVolumeKg = Math.min(500000, sets * reps * weightKg);
            const dateClean = BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(dateIso)
              ? dateIso
              : new Date().toISOString().slice(0, 10);
            const userNameClean = (
              profileDisplayName ||
              currentUser?.displayName ||
              currentUser?.email?.split('@')[0] ||
              'Club Member'
            )
              .trim()
              .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);
            const cleanNotes = notes.trim().slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);
            const workoutId = sanitizeId(
              `wrk_${(currentUser?.uid || 'guest').slice(0, 8)}_${Date.now()}`
            );

            const newLogRecord: WorkoutLog = {
              id: workoutId,
              userId: currentUser?.uid || 'collett_trainer',
              userName: userNameClean,
              dateIso: dateClean,
              exerciseName,
              sets,
              reps,
              weightKg,
              totalVolumeKg,
              notes: cleanNotes,
              sharedToSocialFeed: false,
              visibility: 'community',
            };

            if (currentUser) {
              try {
                const { id: _id, ...firestorePayload } = newLogRecord;
                await commitWithOfflineResilience(
                  setDoc(doc(db, 'workoutLogs', workoutId), {
                    ...firestorePayload,
                    createdAt: serverTimestamp(),
                  })
                );
              } catch (error) {
                if (!isFirestoreOfflineError(error)) {
                  handleFirestoreError(error, OperationType.WRITE, `workoutLogs/${workoutId}`);
                }
              }
            }

            setWorkoutLogs((prev) => {
              const next = [newLogRecord, ...prev.filter((w) => w.id !== workoutId)];
              writeOfflineCache(OFFLINE_CACHE_KEYS.WORKOUT_LOGS, next);
              return next;
            });
            setStatusBanner({
              type: 'success',
              message: `Added ${exerciseName} (${sets} sets × ${reps} reps × ${weightKg} kg = ${totalVolumeKg.toLocaleString()} kg) to your 30-Day Exercise Volume Chart!`,
            });
          }}
          onLoadTemplateIntoProfileLogger={({
            exerciseName,
            dateIso,
            sets,
            reps,
            weightKg,
            notes,
          }) => {
            setWorkoutExercise(exerciseName);
            setWorkoutSets(String(sets));
            setWorkoutReps(String(reps));
            setWorkoutWeightKg(String(weightKg));
            if (dateIso) setWorkoutDateIso(dateIso);
            if (notes) setWorkoutNotes(notes);
          }}
          isOfflineMode={isOfflineMode}
          isUsingOfflineCache={isUsingOfflineCache}
          hasPendingOfflineSync={hasPendingOfflineSync}
          focusedClientLogUid={focusedClientLogUid}
          isRegisteredClient={isRegisteredClient}
          hasClearedTestData={hasClearedTestData}
          onClearAllTestData={() => handleClearOrOverwriteTestData('manual_button')}
          onNavigateToClientProfile={() => navigateToClientProfilePage(false)}
          onOpenRegisterModal={() => handleOpenAuthModal('register')}
        />

        {/* Daily Strength & Conditioning Log + Recent Logged Exercises (Part of Dedicated Fitness Tracker Page) */}
        {currentUser && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 border-b border-slate-200">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 5 Columns: Member Profile & Social Permission Editor */}
              <form
                onSubmit={handleUpdateMemberProfile}
                    className="lg:col-span-5 border border-slate-200 rounded-xl p-4 sm:p-6 bg-slate-50 space-y-4"
                  >
                    <div className="border-b border-slate-200 pb-3">
                      <div className="text-xs font-semibold text-slate-500">User Profile</div>
                      <h3 className="text-base font-bold text-slate-900 mt-0.5">
                        Community Identity &amp; Social Consent
                      </h3>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Display Name
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX}
                          value={profileDisplayName}
                          onChange={(e) => setProfileDisplayName(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Primary Training Track
                        </label>
                        <select
                          value={profileGoal}
                          onChange={(e) => setProfileGoal(e.target.value as MemberGoal)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                        >
                          <option value="Strength Training">Strength Training</option>
                          <option value="Duo Sessions">Duo Sessions</option>
                          <option value="Weight Loss & Nutrition">Weight Loss &amp; Nutrition</option>
                          <option value="Running Club">Running Club</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Partner Availability / Bio
                        </label>
                        <input
                          type="text"
                          maxLength={BLUEPRINT_CONSTRAINTS.BIO_MAX}
                          value={profileBio}
                          onChange={(e) => setProfileBio(e.target.value)}
                          placeholder="e.g., Mornings 07:00 or Thursday Run Club!"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-slate-200">
                      <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={profileSocialConsent}
                          onChange={(e) => setProfileSocialConsent(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300"
                        />
                        <span>
                          <strong className="text-slate-900 block">
                            Grant Social Media Highlight Permission
                          </strong>
                          Allow the app to integrate my connected social posts to highlight workouts
                          and meals.
                        </span>
                      </label>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Social Platform
                          </label>
                          <select
                            value={profileSocialPlatform}
                            onChange={(e) =>
                              setProfileSocialPlatform(e.target.value as SocialPlatform)
                            }
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                          >
                            <option value="Instagram">Instagram</option>
                            <option value="Strava">Strava</option>
                            <option value="TikTok">TikTok</option>
                            <option value="X">X</option>
                            <option value="none">None</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Social Handle
                          </label>
                          <input
                            type="text"
                            maxLength={BLUEPRINT_CONSTRAINTS.SOCIAL_HANDLE_MAX}
                            value={profileSocialHandle}
                            onChange={(e) => setProfileSocialHandle(e.target.value)}
                            placeholder="@your_handle"
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                      >
                        Save Profile &amp; Permissions
                      </button>
                    </div>
                  </form>

                  {/* Right 7 Columns: New User Profile Section — Log Daily Sets, Reps & Weights for Common Exercises */}
                  <div className="lg:col-span-7 border border-slate-200 rounded-xl p-4 sm:p-6 bg-white space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                          <Dumbbell className="w-3.5 h-3.5" />
                          <span>User Profile · Daily Strength &amp; Conditioning Log</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mt-0.5">
                          Log Daily Sets, Reps &amp; Weights for Common Exercises
                        </h3>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        Live Volume:{' '}
                        {(
                          Math.max(1, parseInt(workoutSets || '0', 10) || 0) *
                          Math.max(1, parseInt(workoutReps || '0', 10) || 0) *
                          Math.max(0, Math.round(parseFloat(workoutWeightKg || '0') || 0))
                        ).toLocaleString()}{' '}
                        kg
                      </span>
                    </div>

                    {/* 1-Click Reusable Workout Templates Quick-Loader Bar */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            Workout Templates · 1-Click Load into Daily Logger
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Select any saved or studio template to populate exercises with one click
                          </div>
                        </div>
                        <a
                          href="#workout-templates-section"
                          onClick={(e) => {
                            e.preventDefault();
                            navigateToLandingSection('#workout-templates-section');
                          }}
                          className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline"
                        >
                          Manage / Save Templates in Fitness Hub →
                        </a>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {savedWorkoutTemplates.map((tpl) => {
                          const isLoaded = activeProfileLoadedTemplateId === tpl.id;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => {
                                setActiveProfileLoadedTemplateId(tpl.id);
                                const firstEx = tpl.exercises[0];
                                if (firstEx) {
                                  setWorkoutExercise(firstEx.exerciseName);
                                  setWorkoutSets(String(firstEx.sets));
                                  setWorkoutReps(String(firstEx.reps));
                                  setWorkoutWeightKg(String(firstEx.weightKg));
                                  setWorkoutNotes(
                                    firstEx.notes || `Template: ${tpl.name}`
                                  );
                                }
                              }}
                              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                                isLoaded
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {tpl.name} ({tpl.exercises.length})
                            </button>
                          );
                        })}
                      </div>

                      {(() => {
                        const activeTpl = savedWorkoutTemplates.find(
                          (t) => t.id === activeProfileLoadedTemplateId
                        );
                        if (!activeTpl || activeTpl.exercises.length === 0) return null;
                        return (
                          <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-mono text-slate-500 mr-1">
                              Template exercises:
                            </span>
                            {activeTpl.exercises.map((ex, idx) => {
                              const isCurrentEx =
                                workoutExercise === ex.exerciseName &&
                                workoutSets === String(ex.sets) &&
                                workoutReps === String(ex.reps);
                              return (
                                <button
                                  key={ex.id || idx}
                                  type="button"
                                  onClick={() => {
                                    setWorkoutExercise(ex.exerciseName);
                                    setWorkoutSets(String(ex.sets));
                                    setWorkoutReps(String(ex.reps));
                                    setWorkoutWeightKg(String(ex.weightKg));
                                    setWorkoutNotes(
                                      ex.notes || `Template: ${activeTpl.name}`
                                    );
                                  }}
                                  className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors cursor-pointer ${
                                    isCurrentEx
                                      ? 'bg-rose-600 text-white border-rose-600 font-semibold'
                                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                                  }`}
                                >
                                  {idx + 1}. {ex.exerciseName} ({ex.sets}×{ex.reps} @ {ex.weightKg}kg)
                                </button>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>

                    <form onSubmit={handleLogDailyExercise} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-7">
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Common Exercise
                          </label>
                          <select
                            value={workoutExercise}
                            onChange={(e) =>
                              setWorkoutExercise(e.target.value as CommonExerciseName)
                            }
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                          >
                            {COMMON_EXERCISES.map((ex) => (
                              <option key={ex} value={ex}>
                                {ex}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-5">
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Workout Date
                          </label>
                          <UkDateInput
                            required
                            value={workoutDateIso}
                            onChange={(e) => setWorkoutDateIso(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Sets (1–20)
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="20"
                            required
                            value={workoutSets}
                            onChange={(e) => setWorkoutSets(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Reps / Set (1–100)
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="100"
                            required
                            value={workoutReps}
                            onChange={(e) => setWorkoutReps(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Weight (kg)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="500"
                            required
                            value={workoutWeightKg}
                            onChange={(e) => setWorkoutWeightKg(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Session Note / Spotter Mate (Optional)
                        </label>
                        <input
                          type="text"
                          maxLength={BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX}
                          value={workoutNotes}
                          onChange={(e) => setWorkoutNotes(e.target.value)}
                          placeholder="e.g., Felt strong on set 4 · Spotted by Sam"
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={workoutShareToFeed}
                            onChange={(e) => setWorkoutShareToFeed(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          <span>
                            Display a <strong className="text-slate-900">&lsquo;Recent Workout&rsquo;</strong>{' '}
                            card in the Social Feed
                          </span>
                        </label>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={handleSaveProfileExerciseAsTemplate}
                            className="px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Save as Template</span>
                          </button>

                          <button
                            type="submit"
                            disabled={isSubmittingWorkoutLog}
                            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {isSubmittingWorkoutLog
                              ? 'Logging Exercise...'
                              : 'Log Exercise & Post Recent Workout Card'}
                          </button>
                        </div>
                      </div>

                      {profileTemplateSavedNotice && (
                        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-medium">
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>{profileTemplateSavedNotice}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <a
                              href="#workout-templates-section"
                              onClick={(e) => {
                                e.preventDefault();
                                navigateToLandingSection('#workout-templates-section');
                              }}
                              className="font-semibold text-emerald-800 hover:underline"
                            >
                              View in Fitness Hub →
                            </a>
                            <button
                              type="button"
                              onClick={() => setProfileTemplateSavedNotice(null)}
                              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
                              aria-label="Dismiss template saved notice"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </form>

                    {/* Member's Logged Daily Exercises History */}
                    <div className="pt-3 border-t border-slate-200 space-y-2">
                      {(() => {
                        const userWorkoutLogs = workoutLogs.filter(
                          (w) => w.userId === currentUser.uid
                        );
                        const selectedUserLogIds = selectedWorkoutLogIds.filter((id) =>
                          userWorkoutLogs.some((w) => w.id === id)
                        );
                        const allUserLogsSelected =
                          userWorkoutLogs.length > 0 &&
                          selectedUserLogIds.length === userWorkoutLogs.length;

                        return (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2">
                                {userWorkoutLogs.length > 0 && (
                                  <input
                                    type="checkbox"
                                    aria-label="Select all logged exercises"
                                    checked={allUserLogsSelected}
                                    onChange={() => {
                                      if (allUserLogsSelected) {
                                        setSelectedWorkoutLogIds((prev) =>
                                          prev.filter(
                                            (id) => !userWorkoutLogs.some((w) => w.id === id)
                                          )
                                        );
                                      } else {
                                        const allIds = userWorkoutLogs.map((w) => w.id);
                                        setSelectedWorkoutLogIds((prev) =>
                                          Array.from(new Set([...prev, ...allIds]))
                                        );
                                      }
                                    }}
                                    className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                                  />
                                )}
                                <span className="font-semibold text-slate-900">
                                  Your Recent Logged Exercises ({userWorkoutLogs.length})
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  disabled={selectedUserLogIds.length === 0}
                                  onClick={handleDeleteSelectedWorkoutLogs}
                                  className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                                    selectedUserLogIds.length > 0
                                      ? 'bg-rose-600 text-white hover:bg-rose-700 cursor-pointer'
                                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                  }`}
                                >
                                  Delete Selected
                                  {selectedUserLogIds.length > 0
                                    ? ` (${selectedUserLogIds.length})`
                                    : ''}
                                </button>
                                <a
                                  href="#social-badges"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    navigateToLandingSection('#social-badges');
                                  }}
                                  className="text-rose-600 hover:underline font-medium"
                                >
                                  View Recent Workout Cards in Social Feed →
                                </a>
                              </div>
                            </div>

                            {userWorkoutLogs.length === 0 ? (
                              <p className="text-xs text-slate-500">
                                No exercises logged yet today. Log your sets, reps, and weight above
                                to track volume and publish a Recent Workout card!
                              </p>
                            ) : (
                              <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                                {userWorkoutLogs.map((log) => {
                                  const isSelected = selectedWorkoutLogIds.includes(log.id);
                                  return (
                                    <div
                                      key={log.id}
                                      className={`py-2 flex items-center justify-between gap-3 text-xs transition-colors ${
                                        isSelected ? 'bg-rose-50/60 px-1.5 rounded' : ''
                                      }`}
                                    >
                                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={isSelected}
                                          onChange={() => handleToggleSelectWorkoutLog(log.id)}
                                          aria-label={`Select ${log.exerciseName} on ${formatDateDdMmYyyy(log.dateIso)}`}
                                          className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer shrink-0"
                                        />
                                        <div className="truncate">
                                          <span className="font-semibold text-slate-900">
                                            {log.exerciseName}
                                          </span>{' '}
                                          <span className="font-mono tabular-nums text-slate-700">
                                            · {log.sets} sets × {log.reps} reps @ {log.weightKg} kg
                                            ({log.totalVolumeKg.toLocaleString()} kg Vol)
                                          </span>
                                          <span className="text-slate-400">
                                            {' '}
                                            · {formatDateReadable(log.dateIso)}
                                          </span>
                                        </div>
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteWorkoutLog(log)}
                                        className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                      >
                                        Delete
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    {/* Personal & Shared Meal Log in Individual User Profile */}
                    <div className="pt-4 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">
                          Personal &amp; Shared Meal Log
                        </span>
                        <a
                          href="#meal-photo-ai"
                          onClick={(e) => {
                            e.preventDefault();
                            navigateToMealPhotoAiPage();
                          }}
                          className="text-rose-600 hover:underline font-medium"
                        >
                          Log / Share Meal Photo →
                        </a>
                      </div>

                      {mealSchedules.filter(
                        (m) =>
                          m.userId === currentUser.uid ||
                          m.userId === 'client_personal_log' ||
                          (m.sharedWithMemberIds &&
                            m.sharedWithMemberIds.includes(currentUser.uid))
                      ).length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No meals recorded yet. Click &ldquo;Save Meal to Personal Log&rdquo; in
                          the AI Meal Scanner or Fitness Hub above!
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 max-h-44 overflow-y-auto">
                          {mealSchedules
                            .filter(
                              (m) =>
                                m.userId === currentUser.uid ||
                                m.userId === 'client_personal_log' ||
                                (m.sharedWithMemberIds &&
                                  m.sharedWithMemberIds.includes(currentUser.uid))
                            )
                            .map((meal) => (
                              <div
                                key={meal.id}
                                className="py-2 flex items-start justify-between gap-3 text-xs"
                              >
                                <div>
                                  <span className="font-semibold text-slate-900">
                                    {meal.scheduleTitle}
                                  </span>{' '}
                                  <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                                    · {meal.caloriesKcal} kcal ({meal.proteinGrams}g P ·{' '}
                                    {meal.carbsGrams}g C · {meal.fatGrams}g F)
                                  </span>
                                  <span className="text-slate-400">
                                    {' '}
                                    · {meal.mealSlot} · {formatDateReadable(meal.dateIso)}
                                  </span>
                                  {meal.sharedWithMemberNames &&
                                    meal.sharedWithMemberNames.length > 0 && (
                                      <div className="text-[11px] text-rose-700 font-medium mt-0.5">
                                        Shared with network: {meal.sharedWithMemberNames.join(', ')}
                                      </div>
                                    )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMealSchedule(meal.id)}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                >
                                  Delete
                                </button>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
          </section>
        )}
              </>
            )}

            {/* Dedicated Forum Page — Disabled for now */}
            {false && activeAnalyticsSectionKey === 'community' && (
              <section
                id="community"
                className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 border-b border-slate-200"
              >
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
                  <div>
                    <p className="text-xs font-medium text-slate-500 mb-1">
                      Organize Informal Meetups, Weekend Park Runs &amp; Training Discussions
                    </p>
                    <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
                      Community Forum &amp; Informal Meetups
                    </h2>
                  </div>

                  {/* Forum Topic Filter Dropdown & Active Count */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="forum-header-topic-filter"
                        className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                      >
                        Filter Topic:
                      </label>
                      <select
                        id="forum-header-topic-filter"
                        aria-label="Filter Forum topics"
                        value={forumCategoryFilter}
                        onChange={(e) =>
                          setForumCategoryFilter(e.target.value as 'all' | ForumCategory)
                        }
                        className="px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 cursor-pointer"
                      >
                        <option value="all">All Topics ({forumPosts.length})</option>
                        <option value="Informal Meetup">
                          Informal Meetups (
                          {forumPosts.filter((p) => p.category === 'Informal Meetup').length})
                        </option>
                        <option value="Training Discussion">
                          Training Discussions (
                          {forumPosts.filter((p) => p.category === 'Training Discussion').length})
                        </option>
                        <option value="Meal & Macro Prep">
                          Meal Prep (
                          {forumPosts.filter((p) => p.category === 'Meal & Macro Prep').length})
                        </option>
                      </select>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-500">
                      Showing {filteredForumPosts.length} of {forumPosts.length} threads
                    </div>
                  </div>
                </div>

                {!currentUser ? (
                  <div className="border border-slate-200 rounded-xl p-5 sm:p-10 bg-slate-50 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-6">
                    <div className="space-y-2 max-w-xl">
                      <h3 className="text-lg font-bold text-slate-900">
                        Sign in to join informal forum meetups and post training discussions
                      </h3>
                      <p className="text-sm text-slate-600">
                        The Community Forum is open to JSC PT &amp; Performance members.
                      </p>
                    </div>
                    <button
                      onClick={handleSignIn}
                      className="px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Sign In
                    </button>
                  </div>
                ) : (
                  <div className="space-y-8">
                    {/* Community Forum & Informal Meetups */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* Left 5 Columns: Create Forum Post or Organize Informal Meetup */}
                  <form
                    onSubmit={handleCreateForumPost}
                    className="lg:col-span-5 border border-slate-200 rounded-xl p-4 sm:p-6 bg-white space-y-4"
                  >
                    <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                      <Plus className="w-4 h-4 text-slate-900" />
                      <h3 className="text-base font-bold text-slate-900">
                        Create Forum Post or Informal Meetup
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500">
                      Organize weekend park runs, recovery walks, coffee catch-ups outside scheduled
                      studio sessions, or start a training &amp; nutrition thread.
                    </p>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Topic Category
                      </label>
                      <select
                        value={newForumCategory}
                        onChange={(e) => setNewForumCategory(e.target.value as ForumCategory)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="Informal Meetup">
                          Informal Meetup (Outside Scheduled Sessions)
                        </option>
                        <option value="Training Discussion">Training Discussion</option>
                        <option value="Meal & Macro Prep">Meal &amp; Macro Prep</option>
                        <option value="Race & Pacing Crew">Race &amp; Pacing Crew</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Post Headline
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={BLUEPRINT_CONSTRAINTS.FORUM_TITLE_MAX}
                        placeholder="e.g., Saturday 09:00 Battersea Park 5K & Post-Run Coffee"
                        value={newForumTitle}
                        onChange={(e) => setNewForumTitle(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Meetup Location (Optional)
                        </label>
                        <input
                          type="text"
                          maxLength={BLUEPRINT_CONSTRAINTS.LOCATION_MAX}
                          placeholder="e.g., South Pier Coffee Kiosk"
                          value={newForumMeetupLocation}
                          onChange={(e) => setNewForumMeetupLocation(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Meetup Day &amp; Time
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          placeholder="e.g., Sunday @ 09:30"
                          value={newForumMeetupDate}
                          onChange={(e) => setNewForumMeetupDate(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Details &amp; Plan
                      </label>
                      <textarea
                        rows={3}
                        required
                        maxLength={BLUEPRINT_CONSTRAINTS.FORUM_BODY_MAX}
                        placeholder="Share the pace, meeting spot, or question for the Collett PT community..."
                        value={newForumBody}
                        onChange={(e) => setNewForumBody(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Publish to Community Forum
                    </button>
                  </form>

                  {/* Right 7 Columns: Forum Threads, Meetup RSVPs & Replies */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="p-3.5 border border-slate-200 rounded-xl bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <label
                          htmlFor="forum-category-filter-dropdown"
                          className="text-xs font-bold text-slate-800 whitespace-nowrap"
                        >
                          Topic View:
                        </label>
                        <select
                          id="forum-category-filter-dropdown"
                          aria-label="Toggle Forum view between Informal Meetups, Training Discussions, Meal Prep, and All Topics"
                          value={forumCategoryFilter}
                          onChange={(e) =>
                            setForumCategoryFilter(e.target.value as 'all' | ForumCategory)
                          }
                          className="px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 cursor-pointer"
                        >
                          <option value="all">All Topics</option>
                          <option value="Informal Meetup">Informal Meetups</option>
                          <option value="Training Discussion">Training Discussions</option>
                          <option value="Meal & Macro Prep">Meal Prep</option>
                        </select>
                        {forumCategoryFilter !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setForumCategoryFilter('all')}
                            className="px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:text-rose-800 hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Reset
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                        {(
                          [
                            { id: 'all', label: 'All Topics' },
                            { id: 'Informal Meetup', label: 'Informal Meetups' },
                            { id: 'Training Discussion', label: 'Training Discussions' },
                            { id: 'Meal & Macro Prep', label: 'Meal Prep' },
                          ] as const
                        ).map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setForumCategoryFilter(cat.id)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              forumCategoryFilter === cat.id
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredForumPosts.length === 0 ? (
                      <div className="border border-slate-200 rounded-xl p-8 bg-white text-center space-y-2">
                        <p className="text-sm font-semibold text-slate-900">
                          No forum threads found in this category yet.
                        </p>
                        <p className="text-xs text-slate-500">
                          Switch the filter dropdown to &ldquo;All Topics&rdquo; or publish a new thread on the left.
                        </p>
                        <button
                          type="button"
                          onClick={() => setForumCategoryFilter('all')}
                          className="mt-2 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                        >
                          Show All Topics
                        </button>
                      </div>
                    ) : null}

                    {filteredForumPosts.map((post) => {
                      const postReplies = repliesByPostId[post.id] || [];
                      const isExpanded = expandedPostId === post.id;

                      return (
                        <article
                          key={post.id}
                          className="border border-slate-200 rounded-xl p-4 sm:p-6 bg-white space-y-3"
                        >
                          {/* Unboxed Metadata */}
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-rose-600">{post.category}</span>
                            <span aria-hidden="true">·</span>
                            <span>Posted by {post.authorName}</span>
                            {post.meetupLocation && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                                  <MapPin className="w-3 h-3" />
                                  {post.meetupLocation} ({formatDateDdMmYyyy(post.meetupDateIso)})
                                </span>
                              </>
                            )}
                          </div>

                          <h4 className="text-lg font-bold text-slate-900">{post.title}</h4>
                          <p className="text-sm text-slate-600 leading-relaxed">{post.body}</p>

                          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <button
                                onClick={() => handleRsvpForumPost(post)}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer font-mono tabular-nums"
                              >
                                {post.category === 'Informal Meetup'
                                  ? `Join Meetup (${post.rsvpCount} In)`
                                  : `Endorse (${post.rsvpCount})`}
                              </button>
                              <button
                                onClick={() =>
                                  setExpandedPostId(isExpanded ? null : post.id)
                                }
                                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer font-mono tabular-nums"
                              >
                                {isExpanded
                                  ? 'Hide Replies'
                                  : `Replies (${postReplies.length || post.replyCount})`}
                              </button>
                            </div>
                          </div>

                          {/* Threaded Replies */}
                          {isExpanded && (
                            <div className="pt-4 mt-3 border-t border-slate-200 space-y-3 bg-slate-50 p-4 rounded-lg">
                              {postReplies.length === 0 ? (
                                <p className="text-xs text-slate-500">
                                  No replies yet. Add a reply below to coordinate with the crew!
                                </p>
                              ) : (
                                <div className="space-y-2.5">
                                  {postReplies.map((reply) => (
                                    <div
                                      key={reply.id}
                                      className="p-3 bg-white border border-slate-200 rounded-lg text-xs"
                                    >
                                      <div className="font-semibold text-slate-900 mb-1">
                                        {reply.authorName}
                                      </div>
                                      <p className="text-slate-700 leading-relaxed">{reply.body}</p>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <form
                                onSubmit={(e) => handleAddForumReply(post, e)}
                                className="flex items-center gap-2 pt-2"
                              >
                                <input
                                  type="text"
                                  required
                                  maxLength={BLUEPRINT_CONSTRAINTS.FORUM_REPLY_MAX}
                                  value={replyDraftByPostId[post.id] || ''}
                                  onChange={(e) =>
                                    setReplyDraftByPostId((prev) => ({
                                      ...prev,
                                      [post.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Write a reply..."
                                  className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                                />
                                <button
                                  type="submit"
                                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Reply
                                </button>
                              </form>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Social & Badges Section removed */}
        {!isPureAdminOnly && activeAnalyticsSectionKey === ('disabled-social-badges' as string) && (
        <section
          id="social-badges"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 border-b border-slate-200 space-y-10"
        >
          {/* Admin Badge Studio Drawer directly on the Social & Badges Page when signed in as Admin */}
          {isTrainerAdmin && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900 text-white border border-slate-800">
                <div className="flex items-center gap-2.5">
                  <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xs font-mono uppercase tracking-wider text-amber-300 font-bold">
                      Trainer Admin Mode Active
                    </div>
                    <div className="text-sm font-bold">
                      Create New Badges &amp; Set Achievement Parameters for Clients
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSocialBadgesAdminDrawer((prev) => !prev)}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer transition-colors"
                >
                  {showSocialBadgesAdminDrawer
                    ? 'Hide Admin Badge Creator'
                    : 'Open Admin Badge Creator & Parameters'}
                </button>
              </div>

              {showSocialBadgesAdminDrawer && (
                <AdminBadgesManager
                  members={members}
                  bookings={bookings}
                  workoutLogs={workoutLogs}
                  mealSchedules={mealSchedules}
                  progressCheckins={progressCheckins}
                  freeEventRsvps={freeEventRsvps}
                  forumPosts={forumPosts}
                  achievements={achievements}
                  onAdminAwardBadgeToMember={handleAdminAwardBadgeToMember}
                  onStatusNotice={(message) => setStatusBanner({ type: 'success', message })}
                  compactMode
                />
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left 6 Columns: Client Achievement Badges & Personal Best Tracker */}
            <div className="lg:col-span-6 space-y-6">
              {(() => {
                const activeBadgeUid = currentUser?.uid || 'client_personal_log';
                const myEarnedBadgesList = badgesByUserId[activeBadgeUid] || [];
                const streakStatus = getConsistencyStreakStorageStatus();
                const earnedCount = mergedBadgeCatalog.filter((b) =>
                  myEarnedBadgesList.some((eb) => eb.badgeCode === b.code)
                ).length;

                return (
                  <>
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                          <Trophy className="w-3.5 h-3.5 text-amber-600" />
                          <span>Milestones Displayed on Every Member Profile</span>
                        </div>
                        <span className="text-xs font-mono font-bold text-slate-900">
                          {earnedCount} / {mergedBadgeCatalog.length} BADGES EARNED
                        </span>
                      </div>
                      <h2 className="font-display text-3xl font-bold text-slate-900 uppercase tracking-tight">
                        Achievement Badges &amp; Personal Bests
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Earn badges for completing club challenges, hitting session attendance
                        streaks, and logging Personal Bests. Earned badges update automatically from
                        your Fitness Tracker and appear on your client profile card.
                      </p>
                    </div>

                    {/* Badge Catalog Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {mergedBadgeCatalog.map((badge) => {
                        const myEarnedBadge = myEarnedBadgesList.find(
                          (b) => b.badgeCode === badge.code
                        );
                        const myEarned = Boolean(myEarnedBadge);
                        const isStreakBadge =
                          badge.code === 'consistency_streak' ||
                          badge.code === 'macro_streak' ||
                          badge.parameterType === 'macro_streak_days';
                        const isCustomCreated = !BADGE_CATALOG.some((b) => b.code === badge.code);
                        const paramMeta = PARAMETER_TYPE_METADATA[badge.parameterType];

                        return (
                          <div
                            key={badge.code}
                            className={`p-4 rounded-xl border transition-colors flex flex-col justify-between ${
                              myEarned
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-900 border-slate-200'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <Award
                                    className={`w-4 h-4 shrink-0 ${
                                      myEarned ? 'text-amber-400' : 'text-slate-400'
                                    }`}
                                  />
                                  <span className="text-sm font-bold truncate">{badge.title}</span>
                                </div>
                                <span
                                  className={`text-xs font-mono font-semibold shrink-0 ${
                                    myEarned ? 'text-amber-400' : 'text-slate-400'
                                  }`}
                                >
                                  {myEarned ? 'EARNED' : 'LOCKED'}
                                </span>
                              </div>
                              <p
                                className={`text-xs mt-1.5 ${
                                  myEarned ? 'text-slate-300' : 'text-slate-500'
                                }`}
                              >
                                {badge.criteria}
                              </p>

                              {/* Parameter Pill Summary */}
                              {(isCustomCreated || badge.isBuiltInOverride) &&
                                badge.parameterType !== 'manual_claim_only' && (
                                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold ${
                                        myEarned
                                          ? 'bg-slate-800 text-amber-300 border border-slate-700'
                                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                                      }`}
                                    >
                                      Target: &ge; {badge.targetValue} {paramMeta?.unitLabel || ''}
                                      {badge.exerciseFilter && badge.exerciseFilter !== 'all'
                                        ? ` (${badge.exerciseFilter})`
                                        : ''}
                                      {badge.timeWindowDays > 0
                                        ? ` · ${badge.timeWindowDays}d window`
                                        : ''}
                                    </span>
                                  </div>
                                )}
                            </div>

                            <div className="mt-2.5 pt-2 border-t border-slate-200/20 flex flex-wrap items-center justify-between gap-2">
                              {myEarned && myEarnedBadge?.detail ? (
                                <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                                  <Check className="w-3 h-3 shrink-0" />
                                  <span>{myEarnedBadge.detail}</span>
                                </span>
                              ) : isStreakBadge ? (
                                <span className="text-[11px] font-mono text-slate-500">
                                  Fitness Tracker: {streakStatus.verifiedDaysCount}/
                                  {badge.targetValue || 7} days verified
                                </span>
                              ) : (
                                <span className="text-[11px] font-mono text-slate-400">
                                  Complete milestone or log below to unlock
                                </span>
                              )}

                              {isStreakBadge && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigateToLandingSection('#fitness-hub');
                                    setTimeout(() => {
                                      const el = document.getElementById(
                                        'consistency-streak-badge-panel'
                                      );
                                      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                    }, 120);
                                  }}
                                  className={`text-[11px] font-semibold underline cursor-pointer ${
                                    myEarned
                                      ? 'text-amber-300 hover:text-amber-200'
                                      : 'text-rose-600 hover:text-rose-700'
                                  }`}
                                >
                                  Manage in Fitness Tracker →
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}

              {/* Log a Personal Best / Claim Completed Challenge Badge */}
              <form
                onSubmit={handleClaimBadgeOrLogPb}
                className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  Log a Personal Best or Completed Club Challenge
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Select Achievement Milestone
                    </label>
                    <select
                      value={selectedBadgeCodeToClaim}
                      onChange={(e) => {
                        const code = e.target.value as BadgeCode;
                        setSelectedBadgeCodeToClaim(code);
                        const found = mergedBadgeCatalog.find((b) => b.code === code);
                        if (found) setBadgeCustomDetail(found.defaultDetail);
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      {mergedBadgeCatalog.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Your Lift, Run Time, or Challenge Result
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={BLUEPRINT_CONSTRAINTS.BADGE_DETAIL_MAX}
                      value={badgeCustomDetail}
                      onChange={(e) => setBadgeCustomDetail(e.target.value)}
                      placeholder="e.g., 145kg Deadlift PB · 21:20 5K Run"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Award Badge to My Profile
                </button>
              </form>
            </div>

            {/* Right 6 Columns: Subscribed Member Social Highlights & Permission Feed */}
            <div className="lg:col-span-6 space-y-6">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-1">
                  <Share2 className="w-3.5 h-3.5 text-rose-600" />
                  <span>Permission-Based Member Social Integration &amp; Trainer Broadcasts</span>
                </div>
                <h2 className="font-display text-3xl font-bold text-slate-900 uppercase tracking-tight">
                  Workouts, Meals &amp; Social Feed
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Subscribed members who grant social permission can sync and highlight their
                  workouts, high-protein meals, and PBs directly inside the club feed.
                </p>

                <div className="mt-3 pt-3 border-t border-slate-200 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Follow Our Official Business Pages (Instagram, Facebook, TikTok, YouTube &amp; Strava):
                  </p>
                  <BusinessSocialLinksBar variant="footer" />
                </div>
              </div>

              {/* Member Opt-In Social Highlight Composer */}
              {currentUser && (
                <form
                  onSubmit={(e) => handlePublishSocialHighlight(e, false)}
                  className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      Share Workout or Meal Highlight From Your Connected Social
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={profileSocialConsent}
                        onChange={(e) => setProfileSocialConsent(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Permission Granted</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={profileSocialPlatform}
                      onChange={(e) =>
                        setProfileSocialPlatform(e.target.value as SocialPlatform)
                      }
                      className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="Instagram">Instagram</option>
                      <option value="Strava">Strava</option>
                      <option value="TikTok">TikTok</option>
                      <option value="X">X</option>
                    </select>

                    <select
                      value={socialHighlightType}
                      onChange={(e) =>
                        setSocialHighlightType(e.target.value as SocialHighlightType)
                      }
                      className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="Workout Highlight">Workout Highlight</option>
                      <option value="Recent Workout">Recent Workout</option>
                      <option value="Nutrition & Meal Prep">Nutrition &amp; Meal Prep</option>
                      <option value="Personal Best">Personal Best</option>
                    </select>

                    <input
                      type="text"
                      maxLength={BLUEPRINT_CONSTRAINTS.SOCIAL_HANDLE_MAX}
                      value={profileSocialHandle}
                      onChange={(e) => setProfileSocialHandle(e.target.value)}
                      placeholder="@your_handle"
                      className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>

                  <input
                    type="text"
                    maxLength={BLUEPRINT_CONSTRAINTS.SOCIAL_TAG_MAX}
                    value={socialWorkoutOrMealTag}
                    onChange={(e) => setSocialWorkoutOrMealTag(e.target.value)}
                    placeholder="Workout or Meal Specs (e.g., 48g Protein Salmon Rice Bowl · 520 kcal)"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={BLUEPRINT_CONSTRAINTS.SOCIAL_CAPTION_MAX}
                      value={socialCaption}
                      onChange={(e) => setSocialCaption(e.target.value)}
                      placeholder="Caption your workout or meal prep for the squad..."
                      className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Highlight in App
                    </button>
                  </div>
                </form>
              )}

              {/* Featured 'Recent Workout' Cards Logged via User Profiles */}
              {workoutLogs.filter((w) => w.sharedToSocialFeed).length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      <Dumbbell className="w-3.5 h-3.5 text-rose-600" />
                      Recent Workout Cards (Logged in User Profiles)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigateToLandingSection('#fitness-hub');
                      }}
                      className="text-rose-600 hover:underline font-medium cursor-pointer"
                    >
                      + Log Sets, Reps &amp; Weight
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {workoutLogs
                      .filter((w) => w.sharedToSocialFeed)
                      .slice(0, 4)
                      .map((workout) => (
                        <article
                          key={workout.id}
                          className="border border-slate-900/15 rounded-xl p-4 bg-slate-50/80 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-bold text-slate-900">{workout.userName}</span>
                              <span aria-hidden="true"> · </span>
                              <span className="font-semibold text-rose-600">Recent Workout</span>
                              <span aria-hidden="true"> · </span>
                              <span className="text-slate-500">
                                {formatDateReadable(workout.dateIso)}
                              </span>
                            </div>
                            <span className="font-mono text-xs text-slate-500">
                              User Profile Exercise Log
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 pb-1.5 border-y border-slate-200/80 text-xs">
                            <div className="col-span-2">
                              <div className="text-slate-500">Exercise</div>
                              <div className="font-bold text-slate-900">
                                {workout.exerciseName}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-500">Sets × Reps</div>
                              <div className="font-mono font-bold text-slate-900 tabular-nums">
                                {workout.sets} × {workout.reps}
                              </div>
                            </div>
                            <div className="sm:text-right">
                              <div className="text-slate-500">Load / Volume</div>
                              <div className="font-mono font-bold text-slate-900 tabular-nums">
                                {workout.weightKg}kg ({workout.totalVolumeKg.toLocaleString()}kg)
                              </div>
                            </div>
                          </div>

                          {workout.notes && (
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {workout.notes}
                            </p>
                          )}
                        </article>
                      ))}
                  </div>
                </div>
              )}

              {/* Live Social Highlights Stream */}
              <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
                {socialHighlights.map((item) => {
                  const canRemove =
                    currentUser && (item.authorId === currentUser.uid || isTrainerAdmin);

                  return (
                    <article
                      key={item.id}
                      className="border border-slate-200 rounded-xl p-5 bg-white space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <div>
                          <span className="font-bold text-slate-900">{item.authorName}</span> ·{' '}
                          <span className="font-mono">{item.socialHandle}</span> ·{' '}
                          <span className="text-rose-600 font-medium">{item.highlightType}</span>
                        </div>
                        <span className="text-slate-400">{item.syndicatedNetworks}</span>
                      </div>

                      <p className="text-sm text-slate-800 leading-relaxed">{item.caption}</p>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                        <span className="font-mono text-slate-600">{item.workoutOrMealTag}</span>

                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            onClick={() => handleLikeSocialHighlight(item)}
                            className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 hover:text-rose-600 cursor-pointer"
                          >
                            <Heart className="w-3.5 h-3.5" />
                            <span>{item.likesCount}</span>
                          </button>
                          {canRemove && (
                            <button
                              onClick={() => handleDeleteSocialHighlight(item)}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
        )}

        {/* Section 6: Dedicated Trainer Admin Console Page — Strictly Visible ONLY to Admin Users */}
        {isTrainerAdmin && activeAnalyticsSectionKey === 'admin' && (
        <section id="admin" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-1">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>
                  Coach Collett Management Portal · Organized Into Dedicated Single-Section Tabs
                </span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
                Admin Console
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleAdminExportAllSystemData}
                title="Export all application data, client profiles, bookings, workouts, meals, statistics, offers, diary slots, and system settings before any application updates"
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 border border-amber-400/40 text-xs font-bold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
              >
                <Download className="w-4 h-4 text-amber-400" />
                <span>Export All System Data</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAdminImportError(null);
                  setShowAdminSystemImportModal(true);
                }}
                title="Import a full system JSON backup file with the option to overwrite all data or merge data"
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border-2 border-slate-900 text-xs font-bold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
              >
                <Upload className="w-4 h-4 text-emerald-600" />
                <span>Import System Data (Overwrite / Merge)</span>
              </button>

              <div className="text-xs text-slate-600 pl-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <ShieldCheck className="w-4 h-4" />
                  Verified Trainer Admin Active ({currentUser?.email})
                </span>
              </div>
            </div>
          </div>

          {/* Admin-Only Full System Data Import Modal (Overwrite All Data or Merge Data) */}
          {showAdminSystemImportModal && (
            <div
              className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="admin-system-import-modal-title"
            >
              <div className="bg-white border-2 border-slate-900 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-auto">
                <div className="bg-slate-900 text-white px-5 py-4 flex items-start justify-between gap-4 border-b border-amber-400/30">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-mono text-amber-400 uppercase tracking-wider font-bold">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Admin System Backup &amp; Pre-Update Restore</span>
                    </div>
                    <h3
                      id="admin-system-import-modal-title"
                      className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight"
                    >
                      Import All System Data (Overwrite All or Merge)
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Select an exported <code className="text-amber-300">.json</code> system backup
                      file to restore all clients, profiles, bookings, diaries, workouts, meals,
                      statistics, and system settings. Choose whether to{' '}
                      <strong>import and overwrite all data</strong> or{' '}
                      <strong>import and merge data</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAdminSystemImportModal(false);
                      setAdminImportError(null);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                    aria-label="Close Admin System Import modal"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 sm:p-6 space-y-5">
                  <div className="space-y-2">
                    <label
                      htmlFor="admin-system-import-file-input"
                      className="block text-xs font-mono uppercase tracking-wider font-bold text-slate-700"
                    >
                      1. Select Exported System Backup (.json) File
                    </label>
                    <input
                      id="admin-system-import-file-input"
                      type="file"
                      accept=".json,application/json"
                      onChange={handleAdminImportFileSelected}
                      className="w-full text-xs text-slate-700 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-amber-400 hover:file:bg-slate-800 file:cursor-pointer border border-slate-300 rounded-xl p-2 bg-slate-50"
                    />
                    {adminImportFileName && (
                      <p className="text-xs text-slate-600 font-mono">
                        Selected file:{' '}
                        <strong className="text-slate-900">{adminImportFileName}</strong>
                      </p>
                    )}
                    {adminImportError && (
                      <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 font-medium">
                        {adminImportError}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-mono uppercase tracking-wider font-bold text-slate-700">
                      2. Choose Import Mode (Overwrite All Data vs. Merge Data)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setAdminImportStrategy('overwrite')}
                        className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                          adminImportStrategy === 'overwrite'
                            ? 'border-rose-600 bg-rose-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                            Import &amp; Overwrite All Data
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                              adminImportStrategy === 'overwrite'
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            Full Overwrite
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Replaces all current application data, client profiles, bookings, workouts,
                          meals, check-ins, offers, diary slots, and settings with the backup file.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminImportStrategy('merge')}
                        className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                          adminImportStrategy === 'merge'
                            ? 'border-indigo-600 bg-indigo-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                            Import &amp; Merge Data
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                              adminImportStrategy === 'merge'
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            Safe Merge
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Merges all backup records (clients, bookings, workouts, meals, statistics,
                          and settings) into existing application data without losing new records.
                        </p>
                      </button>
                    </div>
                  </div>

                  {adminImportParsedPayload && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-emerald-950">
                          System Backup Verified &amp; Ready to Restore
                        </div>
                        <span className="text-[11px] font-mono text-emerald-800">
                          Exported {formatDateDdMmYyyy(adminImportParsedPayload.exportedAtIso)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                        <div className="rounded-lg bg-white border border-emerald-200 p-2">
                          <div className="text-[10px] font-mono uppercase text-slate-500">
                            Members / Profiles
                          </div>
                          <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                            {adminImportParsedPayload.counts.members} /{' '}
                            {adminImportParsedPayload.counts.clientProfiles}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white border border-emerald-200 p-2">
                          <div className="text-[10px] font-mono uppercase text-slate-500">
                            Bookings &amp; Slots
                          </div>
                          <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                            {adminImportParsedPayload.counts.bookings} /{' '}
                            {adminImportParsedPayload.counts.slots}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white border border-emerald-200 p-2">
                          <div className="text-[10px] font-mono uppercase text-slate-500">
                            Workouts &amp; Meals
                          </div>
                          <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                            {adminImportParsedPayload.counts.workouts} /{' '}
                            {adminImportParsedPayload.counts.meals}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white border border-emerald-200 p-2">
                          <div className="text-[10px] font-mono uppercase text-slate-500">
                            Check-Ins &amp; Keys
                          </div>
                          <div className="text-sm font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                            {adminImportParsedPayload.counts.checkins} /{' '}
                            {adminImportParsedPayload.counts.localStorageKeys}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAdminSystemImportModal(false);
                        setAdminImportError(null);
                      }}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!adminImportParsedPayload}
                      onClick={handleAdminConfirmSystemImport}
                      className={`px-5 py-2.5 rounded-xl text-white text-xs font-bold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer transition-colors ${
                        !adminImportParsedPayload
                          ? 'bg-slate-300 cursor-not-allowed'
                          : adminImportStrategy === 'overwrite'
                            ? 'bg-rose-600 hover:bg-rose-700'
                            : 'bg-indigo-600 hover:bg-indigo-500'
                      }`}
                    >
                      <Upload className="w-4 h-4" />
                      <span>
                        {adminImportStrategy === 'overwrite'
                          ? 'Import & Overwrite All Data'
                          : 'Import & Merge Data'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* New Potential User Questionnaire & Consultation Alerts Panel for Admin (Dropdown Closed by Default, Slowly Pulses When Unattended Leads Exist) */}
          {(() => {
            const activeLeads = adminPotentialUserAlerts.filter((a) => a.status !== 'archived');
            const archivedLeads = adminPotentialUserAlerts.filter((a) => a.status === 'archived');
            const unreadLeadsCount = activeLeads.filter((a) => a.status === 'unread').length;
            const hasUnattendedNewLeads = unreadLeadsCount > 0;
            const displayedLeads = (showArchivedPotentialAlerts ? archivedLeads : activeLeads).slice(
              0,
              12
            );
            const displayedLeadIds = displayedLeads.map((a) => a.id);
            const allDisplayedSelected =
              displayedLeadIds.length > 0 &&
              displayedLeadIds.every((id) => selectedPotentialAlertIds.includes(id));

            return (
              <div
                id="admin-potential-user-alerts-panel"
                className={`mb-6 rounded-2xl border-2 p-4 sm:p-5 transition-all ${
                  hasUnattendedNewLeads
                    ? 'border-rose-500 bg-rose-50/80 animate-slow-lead-alert-pulse'
                    : 'border-slate-300 bg-slate-50 shadow-xs'
                }`}
              >
                {/* Collapsible Dropdown Header */}
                <button
                  type="button"
                  onClick={() => setIsPotentialLeadsDropdownOpen((prev) => !prev)}
                  aria-expanded={isPotentialLeadsDropdownOpen}
                  className="w-full text-left flex flex-col lg:flex-row lg:items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="inline-flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider font-extrabold text-rose-700">
                      <Bell className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        Admin Lead Alerts · New Potential Users ({unreadLeadsCount} Unread /{' '}
                        {activeLeads.length} Active
                        {archivedLeads.length > 0 ? ` / ${archivedLeads.length} Archived` : ''})
                      </span>
                      {hasUnattendedNewLeads && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-mono font-bold uppercase tracking-wider">
                          ● {unreadLeadsCount} New Unattended Lead{unreadLeadsCount === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 uppercase">
                      Newly Completed Visitor &ldquo;What Are Your Goals&rdquo; Questionnaires &amp;
                      Consultations
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                        hasUnattendedNewLeads
                          ? 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700 shadow-xs'
                          : 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                      }`}
                    >
                      <span>
                        {isPotentialLeadsDropdownOpen
                          ? 'Hide Leads Dropdown ▲'
                          : hasUnattendedNewLeads
                            ? `Open ${unreadLeadsCount} Unattended Lead${
                                unreadLeadsCount === 1 ? '' : 's'
                              } ▼`
                            : `Open Leads (${activeLeads.length}) ▼`}
                      </span>
                    </span>
                  </div>
                </button>

                {isPotentialLeadsDropdownOpen && (
                  <div className="mt-4 pt-4 border-t border-rose-200/80 space-y-4">
                    {/* Bulk Archive, Filter & CSV Export Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 font-medium">
                        Select leads below to batch-archive, export to CSV, or initiate a follow-up
                        email draft:
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {!showArchivedPotentialAlerts && displayedLeads.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (allDisplayedSelected) {
                                  setSelectedPotentialAlertIds((prev) =>
                                    prev.filter((id) => !displayedLeadIds.includes(id))
                                  );
                                } else {
                                  setSelectedPotentialAlertIds((prev) =>
                                    Array.from(new Set([...prev, ...displayedLeadIds]))
                                  );
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              {allDisplayedSelected ? 'Deselect All' : 'Select All'}
                            </button>

                            {selectedPotentialAlertIds.length > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleArchiveMultiplePotentialAlerts(selectedPotentialAlertIds)
                                }
                                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                                title="Quickly archive all selected lead alerts at once"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Archive Selected ({selectedPotentialAlertIds.length})</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleArchiveMultiplePotentialAlerts(activeLeads.map((a) => a.id))
                                }
                                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                                title="Quickly archive all active alerts at once"
                              >
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Archive All Active ({activeLeads.length})</span>
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            handleExportPotentialLeadsToCsv(
                              selectedPotentialAlertIds.length > 0
                                ? adminPotentialUserAlerts.filter((a) =>
                                    selectedPotentialAlertIds.includes(a.id)
                                  )
                                : adminPotentialUserAlerts
                            )
                          }
                          disabled={adminPotentialUserAlerts.length === 0}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                          title="Export potential leads to a downloadable CSV spreadsheet"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>
                            {selectedPotentialAlertIds.length > 0
                              ? `Export Selected to CSV (${selectedPotentialAlertIds.length})`
                              : `Export Leads to CSV (${adminPotentialUserAlerts.length})`}
                          </span>
                        </button>

                        {archivedLeads.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowArchivedPotentialAlerts((prev) => !prev);
                              setSelectedPotentialAlertIds([]);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                              showArchivedPotentialAlerts
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {showArchivedPotentialAlerts
                              ? `Viewing Archived (${archivedLeads.length}) · Show Active`
                              : `View Archived (${archivedLeads.length})`}
                          </button>
                        )}
                      </div>
                    </div>

                    {displayedLeads.length === 0 ? (
                      <p className="text-xs sm:text-sm text-slate-600">
                        {showArchivedPotentialAlerts
                          ? 'No archived lead alerts yet.'
                          : 'No active visitor questionnaires or consultation alerts right now. Whenever a visitor completes the "What Are Your Goals" questionnaire or books a Free 30 Minute Consultation, their details appear here immediately.'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {displayedLeads.map((alert) => {
                      const isSelected = selectedPotentialAlertIds.includes(alert.id);
                      const isDraftOpen = activeEmailDraftAlertId === alert.id;
                      const defaultDraft = buildEmailDraftForAlert(alert);
                      const mailtoHref = `mailto:${encodeURIComponent(
                        alert.clientEmail || ''
                      )}?subject=${encodeURIComponent(
                        isDraftOpen ? emailDraftSubject : defaultDraft.subject
                      )}&body=${encodeURIComponent(
                        isDraftOpen ? emailDraftBody : defaultDraft.body
                      )}`;

                      return (
                        <div
                          key={alert.id}
                          id={`admin-potential-user-alert-${alert.id}`}
                          className={`p-4 rounded-xl border flex flex-col justify-between gap-2.5 text-xs transition-all ${
                            isSelected
                              ? 'bg-rose-50/90 border-2 border-rose-600 ring-2 ring-rose-500/20 shadow-xs'
                              : alert.status === 'unread'
                                ? 'bg-white border-2 border-rose-500 shadow-xs'
                                : 'bg-white/85 border-slate-200'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleToggleSelectPotentialAlert(alert.id)}
                                  className="w-3.5 h-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                                  aria-label={`Select alert for ${alert.clientName}`}
                                />
                                <span
                                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                                    alert.status === 'unread'
                                      ? 'bg-rose-600 text-white'
                                      : alert.status === 'archived'
                                        ? 'bg-slate-700 text-white'
                                        : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {alert.status === 'unread'
                                    ? '● New Potential User Alert'
                                    : alert.status === 'archived'
                                      ? 'Archived'
                                      : 'Reviewed'}
                                </span>
                              </label>
                              <span className="font-mono text-[11px] text-slate-500">
                                {formatDateTimeDdMmYyyy(alert.submittedAtIso)}
                              </span>
                            </div>

                            <div className="text-sm font-bold text-slate-900">
                              {alert.clientName}{' '}
                              <span className="text-xs font-normal text-slate-600">
                                ({alert.localTown})
                              </span>
                            </div>

                            <div className="font-mono text-[11px] text-rose-800 font-semibold break-all">
                              Email: {alert.clientEmail} · Phone: {alert.clientPhone}
                            </div>

                            <div className="text-slate-800">
                              <strong>Goals:</strong> {alert.primaryGoals.join(', ')}
                            </div>

                            <div className="text-slate-600">
                              <strong>Details:</strong> {alert.customGoalNote}
                            </div>
                          </div>

                          {/* Card Footer Actions: Book in Calendar (Consultations), Email Draft, Mark Reviewed, Archive/Restore */}
                          {(() => {
                            const matchedCalendarBooking =
                              adminBookedConsultations.find(
                                (cb) =>
                                  cb.alertId === alert.id ||
                                  (alert.clientEmail &&
                                    cb.clientEmail &&
                                    cb.clientEmail.toLowerCase() ===
                                      alert.clientEmail.trim().toLowerCase())
                              ) || null;
                            const isCalBookerOpen = activeCalendarBookAlertId === alert.id;

                            return (
                              <>
                                {matchedCalendarBooking && (
                                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-[11px] font-semibold text-emerald-900 flex items-center gap-1.5">
                                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>
                                      Booked in Calendar:{' '}
                                      {formatDateDdMmYyyy(matchedCalendarBooking.dateIso)} at{' '}
                                      {matchedCalendarBooking.startTime}
                                    </span>
                                  </div>
                                )}

                                <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {alert.alertType === 'free_consultation' &&
                                      !matchedCalendarBooking && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveCalendarBookAlertId(
                                              isCalBookerOpen ? null : alert.id
                                            );
                                          }}
                                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                                            isCalBookerOpen
                                              ? 'bg-indigo-800 text-white'
                                              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                          }`}
                                          title="Book this client's Free 30 Minute Consultation in the studio calendar and clear their 24-hour pending banner"
                                        >
                                          <Calendar className="w-3 h-3" />
                                          <span>
                                            {isCalBookerOpen
                                              ? 'Close Calendar Booker'
                                              : 'Book in Calendar'}
                                          </span>
                                        </button>
                                      )}

                                    <button
                                      type="button"
                                      onClick={() => handleInitiateEmailDraftForAlert(alert)}
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                                        isDraftOpen
                                          ? 'bg-rose-700 text-white'
                                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                      }`}
                                      title="Open personalized email draft composer for this lead"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>
                                        {isDraftOpen ? 'Close Email Draft' : 'Email Draft'}
                                      </span>
                                    </button>

                                    <a
                                      href={mailtoHref}
                                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold transition-colors inline-flex items-center gap-1"
                                      title={`Launch default email app to ${alert.clientEmail}`}
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      <span>Open Mail App</span>
                                    </a>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {alert.status === 'unread' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleMarkPotentialUserAlertReviewed(alert.id)
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        Mark Reviewed
                                      </button>
                                    )}

                                    {alert.status !== 'archived' ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleArchiveMultiplePotentialAlerts([alert.id])
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-rose-100 text-slate-700 hover:text-rose-800 text-[11px] font-semibold transition-colors cursor-pointer"
                                      >
                                        Archive
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleRestorePotentialUserAlert(alert.id)}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[11px] font-semibold transition-colors cursor-pointer"
                                      >
                                        Restore
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isCalBookerOpen && (
                                  <form
                                    onSubmit={async (e) => {
                                      e.preventDefault();
                                      if (!alertCalendarDateIso || !alertCalendarStartTime) return;
                                      setAlertCalendarSaving(true);
                                      try {
                                        await handleAdminBookConsultationInCalendar({
                                          clientName: alert.clientName,
                                          clientEmail: alert.clientEmail,
                                          dateIso: alertCalendarDateIso,
                                          startTime: alertCalendarStartTime,
                                          location: alertCalendarLocation,
                                          notes: alert.customGoalNote,
                                          alertId: alert.id,
                                        });
                                      } finally {
                                        setAlertCalendarSaving(false);
                                      }
                                    }}
                                    className="mt-2 p-3 rounded-xl bg-indigo-50 border border-indigo-300 space-y-2.5"
                                  >
                                    <div className="text-[11px] font-mono font-bold uppercase text-indigo-900">
                                      Book {alert.clientName}&apos;s Consultation in Calendar
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                      <div>
                                        <label className="block text-[10px] font-bold uppercase text-slate-700 mb-0.5">
                                          Date
                                        </label>
                                        <UkDateInput
                                          value={alertCalendarDateIso}
                                          onChange={(e) => {
                                            if (e.target.value)
                                              setAlertCalendarDateIso(e.target.value);
                                          }}
                                          aria-label="Consultation date"
                                          className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold uppercase text-slate-700 mb-0.5">
                                          Time
                                        </label>
                                        <input
                                          type="time"
                                          required
                                          value={alertCalendarStartTime}
                                          onChange={(e) =>
                                            setAlertCalendarStartTime(e.target.value)
                                          }
                                          className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slate-900"
                                        />
                                      </div>
                                    </div>
                                    <div>
                                      <label className="block text-[10px] font-bold uppercase text-slate-700 mb-0.5">
                                        Location
                                      </label>
                                      <input
                                        type="text"
                                        value={alertCalendarLocation}
                                        onChange={(e) =>
                                          setAlertCalendarLocation(e.target.value)
                                        }
                                        className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
                                      />
                                    </div>
                                    <div className="flex justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setActiveCalendarBookAlertId(null)}
                                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="submit"
                                        disabled={alertCalendarSaving}
                                        className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                                      >
                                        {alertCalendarSaving
                                          ? 'Booking...'
                                          : 'Confirm & Book in Calendar'}
                                      </button>
                                    </div>
                                  </form>
                                )}
                              </>
                            );
                          })()}

                          {/* Expandable Direct Email Draft Composer */}
                          {isDraftOpen && (
                            <div className="mt-2 p-3 rounded-xl bg-slate-900 text-white space-y-2.5 border border-slate-800">
                              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-emerald-300">
                                <span>To: {alert.clientName} &lt;{alert.clientEmail}&gt;</span>
                                <span className="uppercase">Direct Lead Follow-Up Draft</span>
                              </div>

                              <div className="space-y-1">
                                <label className="block text-[10px] font-mono uppercase text-slate-400">
                                  Subject Line
                                </label>
                                <input
                                  type="text"
                                  value={emailDraftSubject}
                                  onChange={(e) => setEmailDraftSubject(e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs focus:outline-none focus:border-emerald-400"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="block text-[10px] font-mono uppercase text-slate-400">
                                  Email Message Body
                                </label>
                                <textarea
                                  rows={6}
                                  value={emailDraftBody}
                                  onChange={(e) => setEmailDraftBody(e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs leading-relaxed focus:outline-none focus:border-emerald-400"
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (alert.status === 'unread') {
                                        handleMarkPotentialUserAlertReviewed(alert.id);
                                      }
                                      setAdminConsoleTab('gmail_calendar_sync');
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Mail className="w-3.5 h-3.5" />
                                    <span>Open in Admin Email Hub (admin@jscpersonaltraining.co.uk)</span>
                                  </button>
                                  <a
                                    href={mailtoHref}
                                    onClick={() => {
                                      if (alert.status === 'unread') {
                                        handleMarkPotentialUserAlertReviewed(alert.id);
                                      }
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                    <span>Send via Email Client (mailto:)</span>
                                  </a>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    const fullText = `To: ${alert.clientEmail}\nSubject: ${emailDraftSubject}\n\n${emailDraftBody}`;
                                    navigator.clipboard?.writeText(fullText);
                                    setCopiedEmailDraftAlertId(alert.id);
                                    window.setTimeout(() => {
                                      setCopiedEmailDraftAlertId((curr) =>
                                        curr === alert.id ? null : curr
                                      );
                                    }, 2500);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  {copiedEmailDraftAlertId === alert.id
                                    ? '✓ Copied Email Draft'
                                    : 'Copy Subject & Body'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Dedicated Single-Section Admin Tab Bar */}
          <div className="mb-8 p-2 bg-slate-900 rounded-2xl border border-slate-800 shadow-sm">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-nowrap lg:items-stretch gap-1.5 lg:gap-1">
              <button
                type="button"
                onClick={() => setAdminConsoleTab('diary_7day_overview')}
                className={`px-3 lg:px-2.5 xl:px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 lg:flex-auto whitespace-nowrap cursor-pointer ${
                  adminConsoleTab === 'diary_7day_overview'
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Diary</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminConsoleTab('gmail_calendar_sync')}
                className={`px-3 lg:px-2.5 xl:px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 lg:flex-auto whitespace-nowrap cursor-pointer ${
                  adminConsoleTab === 'gmail_calendar_sync'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Email</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminConsoleTab('workout_master')}
                className={`px-3 lg:px-2.5 xl:px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 lg:flex-auto whitespace-nowrap cursor-pointer ${
                  adminConsoleTab === 'workout_master'
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Workout Master</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedAdminClientUid('');
                  setAdminConsoleTab('user_access');
                }}
                className={`px-3 lg:px-2.5 xl:px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 lg:flex-auto whitespace-nowrap cursor-pointer ${
                  adminConsoleTab === 'user_access'
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Users</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminConsoleTab('schedule_pricing')}
                className={`px-3 lg:px-2.5 xl:px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 lg:flex-auto whitespace-nowrap cursor-pointer ${
                  adminConsoleTab === 'schedule_pricing'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Costs &amp; Schedule</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminConsoleTab('call_social')}
                className={`px-3 lg:px-2.5 xl:px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 lg:flex-auto whitespace-nowrap cursor-pointer ${
                  adminConsoleTab === 'call_social'
                    ? 'bg-indigo-500 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Palette className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Branding</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminConsoleTab('automated_popups')}
                className={`px-3 lg:px-2.5 xl:px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 lg:flex-auto whitespace-nowrap cursor-pointer ${
                  adminConsoleTab === 'automated_popups'
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Bell className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Popups</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminConsoleTab('visitor_analytics')}
                className={`px-3 lg:px-2.5 xl:px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 lg:flex-auto whitespace-nowrap cursor-pointer ${
                  adminConsoleTab === 'visitor_analytics'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">IP Log</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminConsoleTab('keyword_planner')}
                className={`px-3 lg:px-2.5 xl:px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 lg:flex-auto whitespace-nowrap cursor-pointer ${
                  adminConsoleTab === 'keyword_planner'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Keywords (20mi)</span>
              </button>
            </div>
          </div>

          {/* TAB 0 (DEFAULT ON ADMIN LOGIN): 7-DAY DIARY & BOOKINGS OVERVIEW */}
          {adminConsoleTab === 'diary_7day_overview' && (
            <AdminSevenDayDiaryOverview
              todayIso={formatLocalIsoDate(new Date())}
              members={members}
              slots={slots}
              bookings={bookings}
              progressCheckins={progressCheckins}
              workoutLogs={workoutLogs}
              onNavigateToClientProfile={(memberUid) => {
                if (memberUid) {
                  setSelectedAdminClientUid(memberUid);
                }
                setAdminConsoleTab('user_access');
              }}
              onAdminBookConsultationInCalendar={handleAdminBookConsultationInCalendar}
            />
          )}

          {/* TAB 0B: TRAINER ADMIN GMAIL INBOX/SEND & GOOGLE CALENDAR SYNC */}
          {adminConsoleTab === 'gmail_calendar_sync' && (
            <AdminGmailAndCalendarConsole
              currentUser={currentUser}
              members={members}
              bookings={bookings}
              slots={slots}
              onGoogleSignedIn={(u) => {
                setCurrentUser(u);
                setProfileDisplayName('Jake Collett');
              }}
            />
          )}

          {/* TAB 2: USER ACCESS, TIERS, WORKOUTS, STATS, QUESTIONNAIRES & 14-DAY TRIALS */}
          {adminConsoleTab === 'user_access' && (
            <AdminUserAccessManager
              members={members}
              bookings={bookings}
              workoutLogs={workoutLogs}
              mealSchedules={mealSchedules}
              progressCheckins={progressCheckins}
              runLogs={runLogs}
              cycleLogs={cycleLogs}
              paidBookedByUid={paidBookedByUid}
              onTogglePaidBookedForUid={handleTogglePaidBookedForUid}
              selectedUserUid={selectedAdminClientUid}
              onSelectUserUid={setSelectedAdminClientUid}
              onAdminLogWorkoutForClient={handleAdminLogWorkoutForClient}
              onDeleteWorkoutLog={handleDeleteWorkoutLog}
              onAdminDeleteUser={handleAdminDeleteUser}
              onOpenClientAiMealTracker={(clientUid) => {
                setSelectedAdminClientUid(clientUid);
                navigateToMealPhotoAiPage();
              }}
              onOpenClientFitnessTracker={(clientUid) => {
                setSelectedAdminClientUid(clientUid);
                navigateToFitnessTrackerPage(true);
              }}
              onOpenClientProfilePage={(clientUid) => {
                setSelectedAdminClientUid(clientUid);
                navigateToClientProfilePage(false, true);
              }}
              adminEmail={currentUser?.email || ADMIN_EMAIL}
              isAdminAlsoClientUser={isAdminAlsoClientUser}
              onToggleAdminAlsoClientUser={handleToggleAdminAlsoClientUser}
            />
          )}

          {/* TAB 3: STUDIO PRICING, 1-TO-1 AVAILABILITY & DIARY SLOTS */}
          {adminConsoleTab === 'schedule_pricing' && (
            <div className="space-y-8">
              <OneToOneAdminAvailabilityManager
                isTrainerAdmin={isTrainerAdmin}
                onSignInRequest={handleSignIn}
                onPersistOfferToFirestore={() => {
                  setOffers((prev) => mergeOffersWithOneToOneAdminConfig(prev));
                  setStatusBanner({
                    type: 'success',
                    message:
                      'Updated 1-to-1 Training Block Availability & Hourly Costs across all 4 offers!',
                  });
                }}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left 7 Columns: Edit Existing Offers & Prices + Create New Offer */}
                <div className="lg:col-span-7 space-y-8">
                  <div className="border border-slate-200 rounded-xl p-6 bg-white space-y-4">
                    <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
                      Manage Training Offers &amp; Session Prices
                    </h3>
                    <div className="divide-y divide-slate-200">
                      {offers.map((offer) => {
                        const isEditing = editingOfferId === offer.id;
                        return (
                          <div key={offer.id} className="py-4 first:pt-0 last:pb-0">
                            {!isEditing ? (
                              <div className="flex items-center justify-between gap-4">
                                <div>
                                  <div className="text-sm font-bold text-slate-900">
                                    {offer.title}
                                  </div>
                                  <div className="text-xs text-slate-500 mt-0.5">
                                    {CATEGORY_LABELS[offer.category]} · {offer.sessionFormat} ·{' '}
                                    <span className="font-mono tabular-nums">
                                      {offer.durationMinutes}m
                                    </span>{' '}
                                    · Max{' '}
                                    <span className="font-mono tabular-nums">
                                      {offer.maxParticipants}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                                    {formatGBP(offer.pricePence)}
                                  </span>
                                  <button
                                    onClick={() => startEditingOffer(offer)}
                                    className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                                  >
                                    Edit Price / Offer
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      Offer Title
                                    </label>
                                    <input
                                      type="text"
                                      value={editOfferTitle}
                                      onChange={(e) => setEditOfferTitle(e.target.value)}
                                      className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      Price (£ GBP)
                                    </label>
                                    <input
                                      type="number"
                                      step="0.50"
                                      min="5"
                                      max="1000"
                                      value={editOfferPriceGBP}
                                      onChange={(e) => setEditOfferPriceGBP(e.target.value)}
                                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      Duration (Minutes)
                                    </label>
                                    <input
                                      type="number"
                                      min="15"
                                      max="240"
                                      value={editOfferDuration}
                                      onChange={(e) => setEditOfferDuration(e.target.value)}
                                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      Max Participants
                                    </label>
                                    <input
                                      type="number"
                                      min="1"
                                      max="50"
                                      value={editOfferMaxPart}
                                      onChange={(e) => setEditOfferMaxPart(e.target.value)}
                                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Description
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={editOfferDescription}
                                    onChange={(e) => setEditOfferDescription(e.target.value)}
                                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md"
                                  />
                                </div>
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingOfferId(null)}
                                    className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveOfferChanges(offer)}
                                    className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
                                  >
                                    Save Offer Changes
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Create New Training Offer */}
                  <form
                    onSubmit={handleCreateNewOffer}
                    className="border border-slate-200 rounded-xl p-6 bg-white space-y-4"
                  >
                    <div className="flex items-center gap-2">
                      <Plus className="w-4 h-4 text-slate-900" />
                      <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
                        Publish New Training Offer
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Offer Title
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g., Saturday Hypertrophy Squad"
                          value={newOfferTitle}
                          onChange={(e) => setNewOfferTitle(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Category
                        </label>
                        <select
                          value={newOfferCategory}
                          onChange={(e) => setNewOfferCategory(e.target.value as OfferCategory)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        >
                          <option value="strength">Strength Training</option>
                          <option value="duo">Duo Sessions</option>
                          <option value="nutrition_group">Weight Loss &amp; Nutrition Group</option>
                          <option value="running_club">Running Club</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Price (£ GBP)
                        </label>
                        <input
                          type="number"
                          step="0.50"
                          min="5"
                          max="1000"
                          required
                          value={newOfferPriceGBP}
                          onChange={(e) => setNewOfferPriceGBP(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Session Format
                        </label>
                        <select
                          value={newOfferFormat}
                          onChange={(e) => setNewOfferFormat(e.target.value as SessionFormat)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                        >
                          <option value="1-on-1">1-on-1</option>
                          <option value="Duo (2 Mates)">Duo (2 Mates)</option>
                          <option value="Small Group (Up to 8)">Small Group (Up to 8)</option>
                          <option value="Run Club (Up to 16)">Run Club (Up to 16)</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Offer Description
                      </label>
                      <textarea
                        rows={2}
                        required
                        placeholder="Describe the session structure, equipment, and squad format..."
                        value={newOfferDescription}
                        onChange={(e) => setNewOfferDescription(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                      Create Training Offer
                    </button>
                  </form>
                </div>

                {/* Right 5 Columns: Enter Diary Availability */}
                <form
                  onSubmit={handleAddDiarySlot}
                  className="lg:col-span-5 border border-slate-200 rounded-xl p-6 bg-white space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-slate-900" />
                    <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
                      Enter Diary Availability Slot
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    Publish a new time slot into the interactive diary so clients and their mates
                    can book and pay.
                  </p>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Select Training Offer
                    </label>
                    <select
                      value={newSlotOfferId}
                      onChange={(e) => setNewSlotOfferId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    >
                      {offers.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.title} ({formatGBP(o.pricePence)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Date (DD-MM-YYYY)
                      </label>
                      <UkDateInput
                        required
                        value={newSlotDateIso}
                        onChange={(e) => setNewSlotDateIso(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Start Time (24h)
                      </label>
                      <input
                        type="time"
                        required
                        value={newSlotStartTime}
                        onChange={(e) => setNewSlotStartTime(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Studio Zone or Run Club Meeting Point
                    </label>
                    <input
                      type="text"
                      required
                      value={newSlotLocation}
                      onChange={(e) => setNewSlotLocation(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Custom Price £ (Optional)
                      </label>
                      <input
                        type="number"
                        step="0.50"
                        placeholder="Default offer price"
                        value={newSlotPriceGBP}
                        onChange={(e) => setNewSlotPriceGBP(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Max Capacity (Optional)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        placeholder="Default capacity"
                        value={newSlotCapacity}
                        onChange={(e) => setNewSlotCapacity(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
                  >
                    Publish Slot to Client Diary
                  </button>
                </form>
              </div>

              {/* Trainer Call Business Hours & "Call Me Now" Button Control Panel (Moved to Costs & Schedule) */}
              <div className="border border-slate-200 rounded-xl p-4 sm:p-6 bg-white shadow-xs space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-rose-700 mb-1">
                      <Phone className="w-3.5 h-3.5" />
                      <span>Trainer Call Availability &amp; Business Hours Configuration</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">
                        Controls &ldquo;Call Me Now&rdquo; Button Across the App
                      </span>
                    </div>
                    <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
                      Hours of Business for Taking Calls (&ldquo;Call Me Now&rdquo; Auto-Switch)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Configure the hours of business when you are available to take client phone
                      calls. When local time is outside these hours (or switched off below), the
                      &ldquo;Call Me Now&rdquo; button automatically switches off.
                    </p>
                  </div>

                  {/* Live Call Button Status Badge */}
                  <div
                    className={`px-4 py-2.5 rounded-xl border flex items-center gap-2.5 shrink-0 ${
                      adminCallHoursEval.isOpen
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-slate-100 border-slate-300 text-slate-700'
                    }`}
                  >
                    {adminCallHoursEval.isOpen ? (
                      <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <PhoneOff className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <div className="text-xs">
                      <div className="font-bold">
                        {adminCallHoursEval.isOpen
                          ? 'Call Me Now Button: ACTIVE (Within Hours)'
                          : 'Call Me Now Button: SWITCHED OFF'}
                      </div>
                      <div className="text-[11px] font-mono opacity-80">
                        {adminCallHoursEval.statusDetail}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mode Selector & Master Switch */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-7 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700 mr-1">
                      Call Availability Mode:
                    </span>
                    {(
                      [
                        {
                          id: 'always_on',
                          label: 'Anytime (24/7 Default)',
                        },
                        {
                          id: 'scheduled',
                          label: 'Follow Business Hours Schedule',
                        },
                        {
                          id: 'always_off',
                          label: 'Switch Off Call Button Now (Outside Hours / Busy)',
                        },
                      ] as const
                    ).map((mode) => {
                      const isSelected =
                        callBusinessHours.acceptingCallsEnabled &&
                        callBusinessHours.scheduleMode === mode.id;
                      const isOffSelected =
                        mode.id === 'always_off' &&
                        (!callBusinessHours.acceptingCallsEnabled ||
                          callBusinessHours.scheduleMode === 'always_off');
                      const active = mode.id === 'always_off' ? isOffSelected : isSelected;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            if (mode.id === 'always_off') {
                              handleUpdateCallBusinessHours({
                                ...callBusinessHours,
                                acceptingCallsEnabled: false,
                                scheduleMode: 'always_off',
                              });
                            } else {
                              handleUpdateCallBusinessHours({
                                ...callBusinessHours,
                                acceptingCallsEnabled: true,
                                scheduleMode: mode.id,
                              });
                            }
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="md:col-span-5 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleUpdateCallBusinessHours(DEFAULT_CALL_BUSINESS_HOURS);
                        setCallHoursSavedNotice(true);
                        setTimeout(() => setCallHoursSavedNotice(false), 2000);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Default (Anytime)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        saveCallBusinessHoursConfig(callBusinessHours);
                        setCallHoursSavedNotice(true);
                        setTimeout(() => setCallHoursSavedNotice(false), 2500);
                      }}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {callHoursSavedNotice ? 'Call Hours Saved!' : 'Save Business Hours'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Day-by-Day Start & End Time Editors */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  {/* Monday - Friday */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-700" />
                        <span className="text-xs font-bold text-slate-900">Monday – Friday</span>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={callBusinessHours.weekdayEnabled}
                          onChange={(e) =>
                            handleUpdateCallBusinessHours({
                              ...callBusinessHours,
                              weekdayEnabled: e.target.checked,
                            })
                          }
                          className="rounded border-slate-300"
                        />
                        <span>Taking Calls</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Open From</label>
                        <input
                          type="time"
                          disabled={!callBusinessHours.weekdayEnabled}
                          value={callBusinessHours.weekdayStart}
                          onChange={(e) =>
                            handleUpdateCallBusinessHours({
                              ...callBusinessHours,
                              weekdayStart: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg disabled:opacity-50 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Close At</label>
                        <input
                          type="time"
                          disabled={!callBusinessHours.weekdayEnabled}
                          value={callBusinessHours.weekdayEnd}
                          onChange={(e) =>
                            handleUpdateCallBusinessHours({
                              ...callBusinessHours,
                              weekdayEnd: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg disabled:opacity-50 tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Saturday */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-700" />
                        <span className="text-xs font-bold text-slate-900">Saturday</span>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={callBusinessHours.saturdayEnabled}
                          onChange={(e) =>
                            handleUpdateCallBusinessHours({
                              ...callBusinessHours,
                              saturdayEnabled: e.target.checked,
                            })
                          }
                          className="rounded border-slate-300"
                        />
                        <span>Taking Calls</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Open From</label>
                        <input
                          type="time"
                          disabled={!callBusinessHours.saturdayEnabled}
                          value={callBusinessHours.saturdayStart}
                          onChange={(e) =>
                            handleUpdateCallBusinessHours({
                              ...callBusinessHours,
                              saturdayStart: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg disabled:opacity-50 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Close At</label>
                        <input
                          type="time"
                          disabled={!callBusinessHours.saturdayEnabled}
                          value={callBusinessHours.saturdayEnd}
                          onChange={(e) =>
                            handleUpdateCallBusinessHours({
                              ...callBusinessHours,
                              saturdayEnd: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg disabled:opacity-50 tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Sunday */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-700" />
                        <span className="text-xs font-bold text-slate-900">Sunday</span>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={callBusinessHours.sundayEnabled}
                          onChange={(e) =>
                            handleUpdateCallBusinessHours({
                              ...callBusinessHours,
                              sundayEnabled: e.target.checked,
                            })
                          }
                          className="rounded border-slate-300"
                        />
                        <span>Taking Calls</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Open From</label>
                        <input
                          type="time"
                          disabled={!callBusinessHours.sundayEnabled}
                          value={callBusinessHours.sundayStart}
                          onChange={(e) =>
                            handleUpdateCallBusinessHours({
                              ...callBusinessHours,
                              sundayStart: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg disabled:opacity-50 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Close At</label>
                        <input
                          type="time"
                          disabled={!callBusinessHours.sundayEnabled}
                          value={callBusinessHours.sundayEnd}
                          onChange={(e) =>
                            handleUpdateCallBusinessHours({
                              ...callBusinessHours,
                              sundayEnd: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg disabled:opacity-50 tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: BRANDING (LOGO, COLOURS, THEME, FONTS & SOCIAL MEDIA CHANNELS) */}
          {adminConsoleTab === 'call_social' && (
            <div className="space-y-8">
              {/* Branding Studio: Custom Logo Upload, Colours, Themes & Typography */}
              <AdminBrandingThemePanel
                onStatusNotice={(message) => setStatusBanner({ type: 'success', message })}
              />

              {/* Admin Homepage Social Media Profile Links Manager ("Connect With JSC PT & Performance on Instagram, Facebook & Socials") */}
              <AdminFooterSocialLinksManager
                onStatusNotice={(message) => setStatusBanner({ type: 'success', message })}
              />

              {/* Admin Multi-Network Social Media Publisher */}
              <form
                onSubmit={(e) => handlePublishSocialHighlight(e, true)}
                className="border border-slate-200 rounded-xl p-6 bg-white shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-rose-600" />
                    <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
                      Post to All Official Social Media Channels &amp; In-App Feed
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    {(['Instagram', 'TikTok', 'Strava', 'X'] as const).map((net) => (
                      <label key={net} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={adminNetworksSelected[net]}
                          onChange={(e) =>
                            setAdminNetworksSelected((prev) => ({
                              ...prev,
                              [net]: e.target.checked,
                            }))
                          }
                          className="rounded border-slate-300"
                        />
                        <span className="font-medium">{net}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <input
                      type="text"
                      required
                      maxLength={BLUEPRINT_CONSTRAINTS.SOCIAL_CAPTION_MAX}
                      value={socialCaption}
                      onChange={(e) => setSocialCaption(e.target.value)}
                      placeholder="Write trainer announcement, squad spotlight, or nutrition tip to syndicate across all social channels..."
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={BLUEPRINT_CONSTRAINTS.SOCIAL_TAG_MAX}
                      value={socialWorkoutOrMealTag}
                      onChange={(e) => setSocialWorkoutOrMealTag(e.target.value)}
                      placeholder="Tag (e.g., Squad PB Week)"
                      className="flex-1 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Post to All Socials
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}


          {/* TAB 6: ADMIN AUTOMATED POPUPS CONTROL CENTER */}
          {adminConsoleTab === 'automated_popups' && (
            <AdminAutomatedPopupsManager
              adminEmail={currentUser?.email || ADMIN_EMAIL}
              onPreviewPopup={(popupId) => openPopupById(popupId, true)}
              onStatusNotice={(message) => setStatusBanner({ type: 'success', message })}
            />
          )}

          {/* TAB 7: VISITOR ANALYTICS & IP LOGS */}
          {adminConsoleTab === 'visitor_analytics' && (
            <AdminVisitorAnalyticsPanel
              currentUserEmail={currentUser?.email || ADMIN_EMAIL}
              currentUserName={
                profileDisplayName || currentUser?.displayName || 'Jake Collett'
              }
              currentAccessTier={userAccessTier}
              members={members}
              bookings={bookings}
              mealSchedules={mealSchedules}
              workoutLogs={workoutLogs}
              onAdminRecordBooking={(newBooking) => {
                setBookings((prev) => {
                  const next = [newBooking, ...prev];
                  writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
                  return next;
                });
                if (newBooking.offerTitle.toLowerCase().includes('consultation')) {
                  void recordAdminBookedConsultationOnServer({
                    clientUid: newBooking.userId,
                    clientName: newBooking.userName,
                    dateIso: newBooking.dateIso,
                    startTime: newBooking.startTime,
                    bookedByAdminEmail: currentUser?.email || ADMIN_EMAIL,
                  }).then(() => {
                    setAdminBookedConsultations(loadAdminBookedConsultationsLocal());
                  });
                }
              }}
              onAdminUploadMeal={(newMeal) => {
                setMealSchedules((prev) => {
                  const next = [newMeal, ...prev];
                  writeOfflineCache(OFFLINE_CACHE_KEYS.MEAL_SCHEDULES, next);
                  return next;
                });
              }}
            />
          )}

          {/* TAB 8: GOOGLE KEYWORD PLANNER SUMMARY — RAUNDS & 20-MILE RADIUS */}
          {adminConsoleTab === 'keyword_planner' && <AdminKeywordPlannerPanel />}

          {/* TAB 9: WORKOUT MASTER — AI BIOMETRICS, MULTI-GOAL RULES, EXERCISES & SUGGESTED ROUTINES */}
          {adminConsoleTab === 'workout_master' && (
            <AdminWorkoutMasterPanel
              members={members}
              onShowStatus={(msg) => setStatusBanner({ type: 'success', message: msg })}
            />
          )}
        </section>
        )}

            {/* Official Business Social Media Directory Strip at the bottom of the page */}
            <section
              id="connect-with-jsc-socials-bottom"
              className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 border-t border-slate-200"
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
                    {isTrainerAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdminConsoleTab('call_social');
                          navigateToLandingSection('#admin');
                          window.setTimeout(() => {
                            document
                              .getElementById('admin-homepage-social-links-manager')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 120);
                        }}
                        className="px-3.5 py-2.5 text-xs font-bold text-amber-300 bg-slate-900 hover:bg-slate-800 border border-amber-400/50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>Admin: Manage Social Links</span>
                      </button>
                    )}
                    {!isRegisteredClient && (
                      <button
                        type="button"
                        onClick={() => setShowGoalsQuestionnaireModal(true)}
                        className="animate-discreet-pulse px-4 py-2.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Target className="w-3.5 h-3.5" />
                        <span>What are Your Goals</span>
                      </button>
                    )}
                  </div>
                </div>
                <BusinessSocialLinksBar variant="cards" />
              </div>
            </section>
          </>
        )}
      </main>

      {/* Secure Payment & Group/Duo Booking Confirmation Modal */}
      {selectedSlotForBooking && (
        <div
          onClick={handleCloseBookingModal}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-amber-500/80 rounded-xl max-w-lg w-full max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="shrink-0 flex items-start justify-between gap-4 border-b-2 border-amber-500 px-4 sm:px-6 py-3.5 bg-slate-900 text-white">
              <div>
                <div className="text-xs text-amber-300 font-mono tabular-nums font-semibold">
                  {formatDateReadable(selectedSlotForBooking.dateIso)} ·{' '}
                  {selectedSlotForBooking.startTime} · {selectedSlotForBooking.durationMinutes} min
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white mt-0.5">
                  {selectedSlotForBooking.offerTitle}
                </h3>
                <p className="text-xs text-amber-200/90">{selectedSlotForBooking.location}</p>
              </div>
              <button
                type="button"
                onClick={handleCloseBookingModal}
                className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 border border-amber-300 hover:bg-amber-300 rounded-lg inline-flex items-center gap-1 cursor-pointer shrink-0"
                aria-label="Close booking modal"
              >
                <span>Close</span>
                <X className="w-4 h-4" />
              </button>
            </div>

            {confirmedModalBooking ? (
              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
                <div className="flex justify-center">
                  <img
                    src={activeLogoUrl}
                    alt="JSC PT & Performance"
                    className="h-32 sm:h-40 md:h-48 lg:h-56 w-auto object-contain rounded-xl bg-transparent mx-auto block"
                  />
                </div>

                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-800 font-bold">
                      Thank You For Your Booking! · Ref {confirmedModalBooking.booking.paymentRef.toUpperCase()}
                    </div>
                    <h4 className="text-base font-bold text-slate-900">
                      Thank you for your booking! {confirmedModalBooking.slot.offerTitle} Is Locked In!
                    </h4>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      A booking confirmation email has been sent to you from JSC PT &amp; Performance.{' '}
                      {confirmedModalBooking.booking.spotsBooked}{' '}
                      {confirmedModalBooking.booking.spotsBooked === 1 ? 'spot' : 'spots'} reserved
                      for{' '}
                      <strong className="text-slate-900">
                        {formatDateReadable(confirmedModalBooking.slot.dateIso)} at{' '}
                        {confirmedModalBooking.slot.startTime}
                      </strong>{' '}
                      ({confirmedModalBooking.slot.location}).
                    </p>
                  </div>
                </div>

                {/* 1-Click Sync to Google Calendar Card inside Booking Confirmation Modal */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-blue-600" />
                        <span>Add Session to Your Personal Calendar</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Sync this session directly to your Google Calendar with automatic 2-hour &amp;
                        30-minute reminders.
                      </p>
                    </div>
                  </div>

                  {modalCalendarSyncState.status === 'synced' ? (
                    <div className="p-3 rounded-lg bg-emerald-100/80 border border-emerald-300 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                        <Check className="w-4 h-4 text-emerald-700" />
                        <span>Synced to Google Calendar!</span>
                      </span>
                      {modalCalendarSyncState.htmlLink && (
                        <a
                          href={modalCalendarSyncState.htmlLink}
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
                      disabled={modalCalendarSyncState.status === 'syncing'}
                      onClick={() => void handleOneClickSyncModalToGoogleCalendar()}
                      className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>
                        {modalCalendarSyncState.status === 'syncing'
                          ? 'Syncing to Google Calendar...'
                          : 'Sync to Google Calendar'}
                      </span>
                    </button>
                  )}

                  {modalCalendarSyncState.status === 'error' &&
                    modalCalendarSyncState.errorMessage && (
                      <p className="text-xs text-rose-600 font-medium">
                        {modalCalendarSyncState.errorMessage}
                      </p>
                    )}
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500">Amount Paid</div>
                    <div className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                      {formatGBP(confirmedModalBooking.booking.amountPaidPence)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseBookingModal}
                    className="px-5 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleCompleteBookingAndPayment}
                className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4"
              >
                <div className="flex justify-center">
                  <img
                    src={activeLogoUrl}
                    alt="JSC PT & Performance"
                    className="h-36 sm:h-44 md:h-56 lg:h-64 w-auto object-contain rounded-xl bg-transparent mx-auto block"
                  />
                </div>

                {/* Selected Booking Item with Quick Bin Remove */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                      Selected Booking
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {selectedSlotForBooking.offerTitle}
                    </div>
                    <div className="text-[11px] font-mono text-slate-600">
                      {formatDateReadable(selectedSlotForBooking.dateIso)} ·{' '}
                      {selectedSlotForBooking.startTime} · {selectedSlotForBooking.location}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {formatGBP(
                        selectedSlotForBooking.category === 'duo' && spotsToBook === 2
                          ? selectedSlotForBooking.pricePence
                          : selectedSlotForBooking.pricePence * spotsToBook
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={handleCloseBookingModal}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Remove booking"
                      aria-label="Remove booking"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    1. Select Booking Type
                  </label>
                  <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'individual', label: 'Solo (1 Spot)', spots: 1 },
                        { id: 'duo', label: 'Duo + Mate (2)', spots: 2 },
                        { id: 'group', label: 'Group Squad (3)', spots: 3 },
                      ] as const
                    ).map((opt) => {
                      const remaining =
                        selectedSlotForBooking.maxCapacity - selectedSlotForBooking.bookedCount;
                      const disabled = opt.spots > remaining;
                      return (
                        <button
                          type="button"
                          key={opt.id}
                          disabled={disabled}
                          onClick={() => {
                            setBookingType(opt.id);
                            setSpotsToBook(opt.spots);
                          }}
                          className={`py-2 px-2 sm:px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            bookingType === opt.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : disabled
                                ? 'text-slate-300 cursor-not-allowed'
                                : 'text-slate-600 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {bookingType !== 'individual' && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      <UserCheck className="w-4 h-4 text-rose-600" />
                      <span>Tag Your Training Mate(s) for This Session</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          Choose from Club Directory
                        </label>
                        <select
                          value={selectedMateId}
                          onChange={(e) => setSelectedMateId(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                        >
                          <option value="none">Select a club member...</option>
                          {members
                            .filter((m) => m.uid !== currentUser?.uid)
                            .map((m) => (
                              <option key={m.uid} value={m.uid}>
                                {m.displayName} ({m.goal})
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          Or Enter Mate&apos;s Name
                        </label>
                        <input
                          type="text"
                          placeholder="e.g., Sam & Jordan"
                          value={customMateName}
                          onChange={(e) => setCustomMateName(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-slate-700" />
                      2. Secure Payment Gateway
                    </span>
                    <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      256-Bit Encrypted Checkout
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Cardholder Name</label>
                    <input
                      type="text"
                      required
                      value={cardholderName}
                      onChange={(e) => setCardholderName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-12 sm:col-span-7">
                      <label className="block text-xs text-slate-600 mb-1">Card Number</label>
                      <input
                        type="text"
                        required
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="col-span-7 sm:col-span-3">
                      <label className="block text-xs text-slate-600 mb-1">Expiry</label>
                      <input
                        type="text"
                        required
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-2">
                      <label className="block text-xs text-slate-600 mb-1">CVC</label>
                      <input
                        type="text"
                        required
                        maxLength={4}
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-600 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareBookingWithSquad}
                      onChange={(e) => setShareBookingWithSquad(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>
                      Share this session booking with other users on the squad diary roster
                    </span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-600 pt-0.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendMateInviteInChat}
                      onChange={(e) => setSendMateInviteInChat(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>
                      Send session invite to your tagged mate or the Club Community feed
                    </span>
                  </label>
                </div>

                {/* Direct 1-Click Sync to Google Calendar Option inside Modal */}
                <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">Personal Calendar Sync:</span>{' '}
                    Add this session to your Google Calendar with one click.
                  </div>
                  {modalCalendarSyncState.status === 'synced' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
                      <Check className="w-3.5 h-3.5" />
                      <span>Added to Google Calendar</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={modalCalendarSyncState.status === 'syncing'}
                      onClick={() => void handleOneClickSyncModalToGoogleCalendar()}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>
                        {modalCalendarSyncState.status === 'syncing'
                          ? 'Syncing...'
                          : 'Sync to Google Calendar'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-500">
                      Total Due ({spotsToBook} {spotsToBook === 1 ? 'Spot' : 'Spots'})
                    </div>
                    <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      {formatGBP(
                        selectedSlotForBooking.category === 'duo' && spotsToBook === 2
                          ? selectedSlotForBooking.pricePence
                          : selectedSlotForBooking.pricePence * spotsToBook
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCloseBookingModal}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingBooking}
                      className="px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      {isSubmittingBooking ? 'Processing...' : 'Pay & Confirm Booking'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 5-Second Automatic Irchester Park Run Free Program Promotional Popup Modal */}
      {showParkrunPopup && (
        <div
          onClick={() => setShowParkrunPopup(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="irchester-parkrun-popup-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-amber-500/80 rounded-xl max-w-xl w-full max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Always-Visible Pinned Top Close Bar (Works in both Portrait & Landscape) */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-slate-900 text-white border-b-2 border-amber-500">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 truncate">
                <Timer className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                <span className="truncate">Free Every Saturday · Irchester Country parkrun</span>
              </div>
              <button
                type="button"
                onClick={() => setShowParkrunPopup(false)}
                className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 border border-amber-300 hover:bg-amber-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs"
                aria-label="Close Irchester Park Run popup"
              >
                <span>Close</span>
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
              <div className="space-y-2 flex flex-col items-center text-center">
                <img
                  src={activeLogoUrl}
                  alt="JSC PT & Performance"
                  className="h-36 sm:h-44 md:h-56 lg:h-64 xl:h-72 w-auto object-contain rounded-xl bg-transparent mx-auto block"
                />
                <h3
                  id="irchester-parkrun-popup-title"
                  className="font-display text-xl sm:text-2xl font-bold text-slate-900 uppercase tracking-tight"
                >
                  Come Along and Meet the Community at No Cost This Saturday!
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Come train with our community for{' '}
                  <strong className="font-semibold text-slate-900">£0.00</strong> by attending the{' '}
                  <strong className="font-semibold text-slate-900">
                    Irchester Park Run every Saturday morning
                  </strong>{' '}
                  (08:40 warm-up meet @ Cafe Start, 09:00 5K start). Open to newcomers and all
                  Collett Personal Trainer clients!
                </p>
              </div>

              {/* Direct Link to Official Irchester Country parkrun Event */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900">
                    Official Event Details &amp; Course Map
                  </div>
                  <div className="text-xs text-slate-500">
                    Irchester Country Park, Gipsy Lane, Wellingborough NN29 7DL
                  </div>
                </div>
                <a
                  href={IRCHESTER_PARKRUN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <span>View Irchester parkrun Event Page</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* In-Popup Attendance Declaration Form for Free Client Events */}
              <form
                id="parkrun-popup-form"
                onSubmit={handleDeclareFreeEventAttendance}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Declare Your Attendance in the App (Free Events for All Collett PT Clients)
                  </label>
                  <select
                    value={selectedFreeEventId}
                    onChange={(e) => setSelectedFreeEventId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    {FREE_CLUB_EVENTS.map((ev) => (
                      <option key={ev.eventId} value={ev.eventId}>
                        {ev.eventTitle} ({ev.timeLabel})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Saturday Date</label>
                    <select
                      value={selectedSaturdayDateIso}
                      onChange={(e) => setSelectedSaturdayDateIso(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
                    >
                      {[0, 1, 2, 3].map((wk) => {
                        const iso = getNextSaturdayDateIso(wk);
                        return (
                          <option key={iso} value={iso}>
                            {formatDateReadable(iso)}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-600 mb-1">
                      Pace / Walk Group
                    </label>
                    <select
                      value={selectedPaceGroup}
                      onChange={(e) => setSelectedPaceGroup(e.target.value as ParkrunPaceGroup)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="Sub-22m Tempo Crew">Sub-22m Tempo Crew</option>
                      <option value="25m-28m Social Pace">25m-28m Social Pace</option>
                      <option value="30m+ Run/Walk & Talk">30m+ Run/Walk &amp; Talk</option>
                      <option value="First-Timer Welcome Squad">First-Timer Welcome Squad</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    Bringing a Mate or Note for the Squad
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX}
                    value={bringingMateToParkrun}
                    onChange={(e) => setBringingMateToParkrun(e.target.value)}
                    placeholder="e.g., Running with the Collett PT Squad!"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </form>
            </div>

            {/* Always-Visible Pinned Bottom Action Bar */}
            <div className="shrink-0 px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="hidden sm:inline text-xs text-slate-500">
                {freeEventRsvps.length} member(s) declared for Saturday
              </span>
              <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setShowParkrunPopup(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Close Popup
                </button>
                <button
                  type="submit"
                  form="parkrun-popup-form"
                  disabled={isSubmittingParkrunRsvp}
                  className="flex-1 sm:flex-initial px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer text-center"
                >
                  {currentUser
                    ? isSubmittingParkrunRsvp
                      ? 'Saving...'
                      : 'Sign Up & Declare Free Attendance'
                    : 'Sign In/Register & Declare Attendance'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Join Our WhatsApp Group Modal */}
      {showWhatsAppModal && (
        <div
          onClick={() => setShowWhatsAppModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="whatsapp-group-modal-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-amber-500/80 rounded-2xl max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-slate-900 text-white border-b-2 border-amber-500">
              <div className="flex items-center gap-2.5">
                <svg
                  className="w-5 h-5 fill-amber-400 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824zm-3.423-14.416c-6.627 0-12 5.373-12 12 0 2.125.556 4.119 1.529 5.849l-1.529 5.584 5.715-1.499c1.679.898 3.595 1.409 5.629 1.409 6.627 0 12-5.373 12-12s-5.373-12-12.344-11.343z" />
                </svg>
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300 font-semibold">
                    JSC PT &amp; Performance · Official Squad Chat
                  </div>
                  <h3
                    id="whatsapp-group-modal-title"
                    className="font-display text-lg sm:text-xl font-bold uppercase tracking-tight text-white"
                  >
                    Join Our WhatsApp Group
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg inline-flex items-center gap-1 cursor-pointer shrink-0"
                aria-label="Close WhatsApp Group modal"
              >
                <span>Close</span>
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              <div className="flex justify-center">
                <img
                  src={activeLogoUrl}
                  alt="JSC PT & Performance"
                  className="h-36 sm:h-44 md:h-56 lg:h-64 xl:h-72 w-auto object-contain rounded-xl bg-transparent mx-auto block"
                />
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed text-center sm:text-left">
                Connect with Coach Collett and fellow training members on WhatsApp for daily studio
                session updates, last-minute Duo partner spots, Saturday Irchester parkrun
                coordination, and nutrition support.
              </p>

              {/* Step 1: Select Squad Group */}
              <div className="space-y-2">
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-700 font-bold">
                  1. Choose Your WhatsApp Group Channel
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {WHATSAPP_SQUAD_GROUPS.map((grp) => {
                    const isSelected = selectedWhatsAppGroupId === grp.id;
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => {
                          setSelectedWhatsAppGroupId(grp.id);
                          setWhatsAppCopied(false);
                        }}
                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                          isSelected
                            ? 'border-[#25D366] bg-emerald-50/60 ring-1 ring-[#25D366]'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div>
                          <div className="text-xs sm:text-sm font-bold text-slate-900">
                            {grp.title}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">{grp.subtitle}</div>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                            isSelected
                              ? 'bg-[#25D366] border-[#25D366] text-white'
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

              {/* Direct Instant Join Links */}
              {(() => {
                const activeGroup =
                  WHATSAPP_SQUAD_GROUPS.find((g) => g.id === selectedWhatsAppGroupId) ||
                  WHATSAPP_SQUAD_GROUPS[0];
                const waDirectUrl = `https://wa.me/447425252351?text=${encodeURIComponent(
                  `Hi Coach Collett! Please add me to the "${activeGroup.title}" WhatsApp group.${
                    whatsAppMemberName.trim() ? ` My name is ${whatsAppMemberName.trim()}.` : ''
                  }`
                )}`;

                return (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Instant WhatsApp Group Access
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {activeGroup.inviteUrl}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (navigator.clipboard) {
                            navigator.clipboard.writeText(activeGroup.inviteUrl);
                            setWhatsAppCopied(true);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
                      >
                        {whatsAppCopied ? '✓ Invite Link Copied' : 'Copy Group Link'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <a
                        href={activeGroup.inviteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-4 text-xs font-bold text-white bg-[#25D366] hover:bg-[#1da851] rounded-lg inline-flex items-center justify-center gap-1.5 text-center transition-colors"
                      >
                        <span>Open WhatsApp Group Invite</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      <a
                        href={waDirectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-4 text-xs font-bold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg inline-flex items-center justify-center gap-1.5 text-center transition-colors"
                      >
                        <span>Message Coach on WhatsApp</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  </div>
                );
              })()}

              {/* Optional In-App Mobile Number Registration for Automatic Group Invite */}
              {whatsAppJoinedConfirm ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-900">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      You&apos;re registered for the{' '}
                      {
                        (
                          WHATSAPP_SQUAD_GROUPS.find((g) => g.id === selectedWhatsAppGroupId) ||
                          WHATSAPP_SQUAD_GROUPS[0]
                        ).title
                      }
                      !
                    </span>
                  </div>
                  <p className="text-xs text-emerald-800">
                    Use the green <strong>Open WhatsApp Group Invite</strong> button above to launch
                    WhatsApp directly, or Coach Collett will send your invite link to{' '}
                    <span className="font-mono font-semibold">
                      {whatsAppPhone || 'your number'}
                    </span>
                    .
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setWhatsAppJoinedConfirm(true);
                    const activeGroup =
                      WHATSAPP_SQUAD_GROUPS.find((g) => g.id === selectedWhatsAppGroupId) ||
                      WHATSAPP_SQUAD_GROUPS[0];
                    setStatusBanner({
                      type: 'success',
                      message: `Registered ${
                        whatsAppMemberName.trim() || profileDisplayName || 'you'
                      } for the "${activeGroup.title}" WhatsApp group!`,
                    });
                  }}
                  className="space-y-3 pt-2 border-t border-slate-200"
                >
                  <div className="text-xs font-bold text-slate-800">
                    2. Or Enter Your Mobile Number for a Direct SMS / WhatsApp Invite
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">Your Name</label>
                      <input
                        type="text"
                        required
                        value={whatsAppMemberName || profileDisplayName}
                        onChange={(e) => setWhatsAppMemberName(e.target.value)}
                        placeholder="e.g., Sam Carter"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">
                        UK Mobile Number (WhatsApp)
                      </label>
                      <input
                        type="tel"
                        required
                        value={whatsAppPhone}
                        onChange={(e) => setWhatsAppPhone(e.target.value)}
                        placeholder="e.g., 07700 900123"
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Request Instant WhatsApp Group Add
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Progressive-Reveal Client & Goals Questionnaire Modal */}
      <ClientGoalsQuestionnaireModal
        isOpen={showGoalsQuestionnaireModal}
        onClose={() => {
          setShowGoalsQuestionnaireModal(false);
          setReopenGoalsQuestionnaireSaved(false);
        }}
        initialClientName={
          isRegisteredClient ? profileDisplayName || currentUser?.displayName || '' : ''
        }
        initialGoalId={questionnaireInitialGoalId}
        isRegisteredClient={isRegisteredClient}
        reopenSavedMode={reopenGoalsQuestionnaireSaved}
        isDarkMode={isDarkMode}
        onSaveClientGoalDiscovery={handleSaveClientGoalDiscovery}
        onNavigateToTrainingOffers={(sectionHash = '#training-offers', filterCategory) => {
          setShowGoalsQuestionnaireModal(false);
          setReopenGoalsQuestionnaireSaved(false);
          navigateToLandingSection(sectionHash, filterCategory);
        }}
        onOpenWhatsAppModal={() => {
          setShowGoalsQuestionnaireModal(false);
          setReopenGoalsQuestionnaireSaved(false);
          setWhatsAppJoinedConfirm(false);
          setShowWhatsAppModal(true);
        }}
      />

      {/* Clean Quiet Footer */}
      <footer className="border-t border-slate-200 py-8 px-4 sm:px-6 bg-white">
        <div className="max-w-7xl mx-auto space-y-6">
          <GoogleCloudSecurityAssurance
            variant="footer"
            onOpenDataProtectionPolicy={() => navigateToLegalPage('data-protection')}
          />
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 text-center sm:text-left">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <img
                src={activeLogoUrl}
                alt="JSC PT & Performance"
                className="h-32 sm:h-40 md:h-52 lg:h-64 xl:h-72 w-auto object-contain rounded-xl bg-transparent"
              />
              <div className="space-y-2.5">
                <p>© {new Date().getFullYear()} JSC PT &amp; Performance</p>
              </div>
            </div>
            <div className="flex flex-col items-center sm:items-end gap-3.5">
              {/* Join our WhatsApp Group button placed above the footer menu links */}
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setWhatsAppJoinedConfirm(false);
                    setShowWhatsAppModal(true);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#25D366] hover:bg-[#1da851] rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>Join our WhatsApp Group</span>
                </button>
              </div>

              {/* Footer Menu Links (Always keeps all main pages visible and highlights the active page) */}
              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={navigateToHome}
                  aria-current={activePage === 'home' ? 'page' : undefined}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    activePage === 'home'
                      ? 'top-nav-link-active'
                      : 'hover:text-slate-900 font-semibold'
                  }`}
                >
                  Home
                </button>
                {!isTrainerAdmin && (
                  <a
                    href="#diary"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToLandingSection('#diary');
                    }}
                    aria-current={
                      activePage === 'training-offers' &&
                      (activeAnalyticsSectionKey === 'diary' ||
                        activeAnalyticsSectionKey === 'training-offers')
                        ? 'page'
                        : undefined
                    }
                    className={`px-2 py-1 rounded-md ${
                      activePage === 'training-offers' &&
                      (activeAnalyticsSectionKey === 'diary' ||
                        activeAnalyticsSectionKey === 'training-offers')
                        ? 'top-nav-link-active'
                        : 'hover:text-slate-900'
                    }`}
                  >
                    Diary
                  </a>
                )}
                {!isPureAdminOnly && (
                  <>
                    <button
                      type="button"
                      onClick={navigateToMealPhotoAiPage}
                      aria-current={activePage === 'meal-photo-ai' ? 'page' : undefined}
                      className={`px-2 py-1 rounded-md cursor-pointer ${
                        activePage === 'meal-photo-ai'
                          ? 'top-nav-link-active'
                          : 'hover:text-slate-900'
                      }`}
                    >
                      AI Meal Scanner
                    </button>
                    <button
                      type="button"
                      onClick={navigateToMealTrackerProPage}
                      aria-current={activePage === 'meal-tracker-pro' ? 'page' : undefined}
                      className={`px-2 py-1 rounded-md cursor-pointer font-semibold ${
                        activePage === 'meal-tracker-pro'
                          ? 'top-nav-link-active'
                          : 'text-amber-800 hover:text-slate-900'
                      }`}
                    >
                      AI Meal Planner
                    </button>
                    <button
                      type="button"
                      onClick={navigateToFitnessTrackerPage}
                      aria-current={activePage === 'fitness-tracker' ? 'page' : undefined}
                      className={`px-2 py-1 rounded-md cursor-pointer ${
                        activePage === 'fitness-tracker'
                          ? 'top-nav-link-active'
                          : 'hover:text-slate-900'
                      }`}
                    >
                      Fitness Tracker
                    </button>
                  </>
                )}
                <a
                  href="/terms-and-conditions"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToLegalPage('terms-and-conditions');
                  }}
                  aria-current={activePage === 'terms-and-conditions' ? 'page' : undefined}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    activePage === 'terms-and-conditions'
                      ? 'top-nav-link-active'
                      : 'hover:text-slate-900'
                  }`}
                >
                  Terms &amp; Conditions
                </a>
                <a
                  href="/data-protection"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToLegalPage('data-protection');
                  }}
                  aria-current={activePage === 'data-protection' ? 'page' : undefined}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    activePage === 'data-protection'
                      ? 'top-nav-link-active'
                      : 'hover:text-slate-900'
                  }`}
                >
                  Data Protection Policy
                </a>
                <a
                  href="/cookies-policy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToLegalPage('cookies-policy');
                  }}
                  aria-current={activePage === 'cookies-policy' ? 'page' : undefined}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    activePage === 'cookies-policy'
                      ? 'top-nav-link-active'
                      : 'hover:text-slate-900'
                  }`}
                >
                  Cookies Policy
                </a>
                {isTrainerAdmin && (
                  <>
                    <a
                      href="#admin"
                      onClick={(e) => {
                        e.preventDefault();
                        setAdminConsoleTab('diary_7day_overview');
                        navigateToLandingSection('#admin');
                      }}
                      className={`px-2 py-1 rounded-md font-semibold ${
                        activePage === 'training-offers' &&
                        activeAnalyticsSectionKey === 'admin' &&
                        adminConsoleTab !== 'visitor_analytics' &&
                        adminConsoleTab !== 'keyword_planner'
                          ? 'top-nav-link-active'
                          : 'hover:text-slate-900 text-rose-700'
                      }`}
                    >
                      Trainer Admin
                    </a>
                    <a
                      href="#accounts"
                      onClick={(e) => {
                        e.preventDefault();
                        navigateToAccountsPage();
                      }}
                      className={`px-2 py-1 rounded-md font-semibold ${
                        activePage === 'admin-accounts'
                          ? 'top-nav-link-active'
                          : 'hover:text-slate-900 text-emerald-700'
                      }`}
                    >
                      Accounts
                    </a>
                    <a
                      href="#meal-photo-ai"
                      onClick={(e) => {
                        e.preventDefault();
                        navigateToMealPhotoAiPage();
                      }}
                      className={`px-2 py-1 rounded-md font-semibold ${
                        activePage === 'meal-photo-ai'
                          ? 'top-nav-link-active'
                          : 'hover:text-slate-900 text-rose-700'
                      }`}
                    >
                      AI Meal Scanner
                    </a>
                    {isPureAdminOnly && (
                      <a
                        href="#fitness-tracker"
                        onClick={(e) => {
                          e.preventDefault();
                          navigateToFitnessTrackerPage(true);
                        }}
                        className={`px-2 py-1 rounded-md font-semibold ${
                          activePage === 'fitness-tracker'
                            ? 'top-nav-link-active'
                            : 'hover:text-slate-900 text-emerald-700'
                        }`}
                      >
                        Fitness Tracker
                      </a>
                    )}
                    <a
                      href="#admin"
                      onClick={(e) => {
                        e.preventDefault();
                        setAdminConsoleTab('visitor_analytics');
                        navigateToLandingSection('#admin');
                      }}
                      className={`px-2 py-1 rounded-md font-semibold ${
                        activePage === 'training-offers' &&
                        activeAnalyticsSectionKey === 'admin' &&
                        adminConsoleTab === 'visitor_analytics'
                          ? 'top-nav-link-active'
                          : 'hover:text-slate-900 text-emerald-700'
                      }`}
                    >
                      Visitor Analytics
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* 14-Day Visitor Cookie Consent Banner (Shown every 14 days until user registers and accepts Terms & Conditions) */}
      <AcceptCookiesPopupBanner
        isOpen={
          cookieConsentTick >= 0 &&
          shouldShowAcceptCookiesPopup({
            isRegisteredClient,
            isRecognisedByCookie: cookieAuthInfo.isRecognisedByCookie,
            isTrainerAdmin,
          })
        }
        onAcceptCookies={() => {
          recordCookieConsentFor14Days();
          setCookieConsentTick((v) => v + 1);
        }}
        onOpenLegalPage={(page) => navigateToLegalPage(page)}
        onOpenRegisterModal={() => handleOpenAuthModal('register')}
      />

      {/* Guided Book Training Slot Popup Workflow:
          Step 1: "What Would You Like To Book?" (1-to-1 Session, Group Booking, Both)
          Step 2A: 1-to-1 Session Popup (4 Main Offerings, 2-Week Dropdown Diary + Scroll Forward, 5 & 10 Session Discounts, Card Now or Cash on Day with Min 20% Card Deposit)
          Step 2B: Group Booking Popup (2-Week Scheduled Group Dropdown Diary + Scroll Forward, Volume Discounts, Card Now or Cash on Day with Min 20% Card Deposit) */}
      <GuidedBookingFlowModal
        isOpen={showBookSlotChoiceModal && isRegisteredClient && !isTrainerAdmin}
        initialStep={bookSlotModalInitialStep}
        onClose={() => setShowBookSlotChoiceModal(false)}
        offers={offers}
        slots={slots}
        bookings={bookings}
        bookingsBySlotId={bookingsBySlotId}
        currentUserUid={currentUser?.uid}
        currentUserName={
          profileDisplayName ||
          currentUser?.displayName ||
          currentUser?.email?.split('@')[0] ||
          undefined
        }
        onSelectBothOption={() => {
          setShowBookSlotChoiceModal(false);
          setDiaryBookingSystemMode('both');
          setDiaryCategoryFilter('all');
          navigateToLandingSection('#diary', 'all');
        }}
        onRescheduleBooking={handleRescheduleBooking}
        onConfirmGuidedBooking={async (guidedPayload) => {
          const batchTimestamp = Date.now();
          const paymentTag =
            guidedPayload.paymentMethod === 'card_full'
              ? 'card100'
              : `cashday_dep${guidedPayload.depositPercentage}pct`;
          const paymentRef = sanitizeId(`pay_${paymentTag}_${batchTimestamp}`);
          const effectiveUid = currentUser?.uid || 'free_user_client';
          const effectiveUserName = (
            guidedPayload.clientName ||
            profileDisplayName ||
            currentUser?.displayName ||
            'Club Member'
          )
            .trim()
            .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

          // If signed in, also run Firestore persistence via handleExpressBatchCheckout
          if (currentUser) {
            await handleExpressBatchCheckout(guidedPayload);
          } else {
            // Free user / guest booking persistence in local state & offline cache
            const perSessionCardPence = Math.max(
              100,
              Math.round(guidedPayload.cardChargedNowPence / Math.max(1, guidedPayload.items.length))
            );
            const newLocalBookings: Booking[] = guidedPayload.items.map((item, idx) => ({
              id: sanitizeId(`bk_guided_${batchTimestamp}_${idx}`),
              slotId: sanitizeId(item.slot.id),
              offerTitle: item.slot.offerTitle.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX),
              dateIso: item.slot.dateIso,
              startTime: item.slot.startTime,
              userId: effectiveUid,
              userName: effectiveUserName,
              bookingType: guidedPayload.bookingType,
              spotsBooked: guidedPayload.spotsPerSlot,
              partnerId: 'none',
              partnerName:
                guidedPayload.paymentMethod === 'cash_on_day'
                  ? `Cash on Day (£${(guidedPayload.cashDueOnDayPence / 100).toFixed(2)} due)`
                  : 'Paid in Full via Card',
              amountPaidPence: perSessionCardPence,
              paymentRef,
              status: 'confirmed',
              sharedWithCommunity: true,
              visibility: 'community',
            }));

            setBookings((prev) => {
              const next = [...newLocalBookings, ...prev];
              writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
              return next;
            });
          }

          const cashNote =
            guidedPayload.paymentMethod === 'cash_on_day'
              ? ` (${guidedPayload.depositPercentage}% card deposit £${(
                  guidedPayload.cardChargedNowPence / 100
                ).toFixed(2)} paid now · £${(guidedPayload.cashDueOnDayPence / 100).toFixed(
                  2
                )} cash due on the day)`
              : ` (£${(guidedPayload.cardChargedNowPence / 100).toFixed(2)} paid in full by card)`;

          markPaidSessionBookedForever();
          void sendBookingConfirmationEmail({
            bookingReference: paymentRef.toUpperCase(),
            clientName: effectiveUserName,
            clientEmail:
              currentUser?.email && !currentUser.email.toLowerCase().includes(ADMIN_EMAIL.toLowerCase())
                ? currentUser.email
                : 'client@jscptperformance.co.uk',
            sessionTitle: guidedPayload.items[0]?.slot.offerTitle || 'Training Session',
            sessionDatesAndTimes: guidedPayload.items.map(
              (it) => `${formatDateDdMmYyyy(it.slot.dateIso)} · ${it.slot.startTime} (${it.slot.offerTitle})`
            ),
            location:
              guidedPayload.items[0]?.slot.location ||
              'Private Gym Studio — Keystone House, Boundary Road, Rushden NN10 0BW',
            spotsBooked: guidedPayload.spotsPerSlot || 1,
            amountPaidGbp: Number(((guidedPayload.cardChargedNowPence || 0) / 100).toFixed(2)),
            paymentReference: paymentRef.toUpperCase(),
            paymentStatus:
              guidedPayload.paymentMethod === 'cash_on_day'
                ? 'Deposit Paid · Cash on Day'
                : 'Paid in Full',
          });
          setStatusBanner({
            type: 'success',
            message: `Thank you for your booking! Confirmation email sent — ${guidedPayload.items.length} session(s) confirmed for ${effectiveUserName}${cashNote}!`,
          });
          return true;
        }}
      />

      {/* Quick-Access Mobile Fitness Hub Sheet (Macros & Weekly Consistency Trends) */}
      <MobileFitnessHubQuickSheet
        isOpen={showFitnessHubQuickSheet}
        onClose={() => setShowFitnessHubQuickSheet(false)}
        currentUser={currentUser}
        members={members}
        mealSchedules={mealSchedules}
        workoutLogs={workoutLogs}
        progressCheckins={progressCheckins}
        onCreateMealSchedule={handleCreateMealSchedule}
        onNavigateToFullFitnessHub={() => navigateToLandingSection('#fitness-hub')}
      />

      {/* User Authentication Modal: Email & Password Sign In, Email-Verified Two-Step Registration & Forgot Password Reset */}
      <UserAuthModal
        isOpen={showUserAuthModal}
        initialMode={authModalInitialMode}
        pendingEmailAction={pendingEmailAuthAction}
        onClearPendingEmailAction={() => setPendingEmailAuthAction(null)}
        currentUser={currentUser}
        currentAccessTier={userAccessTier}
        isRecognisedByCookie={cookieAuthInfo.isRecognisedByCookie}
        onClose={() => setShowUserAuthModal(false)}
        onAuthSuccess={(user, message, tier) => {
          setCurrentUser(user);
          if (user.displayName) {
            setProfileDisplayName(user.displayName);
          }
          setCookieAuthInfo(getRegisteredUserCookieInfo());
          const wasAdminBeforeSwitch = isTrainerAdmin || activeAnalyticsSectionKey === 'admin';
          const resolvedLoginTier = tier || getActiveUserAccessTier(user);
          const isLoggingInDeveloper =
            resolvedLoginTier === 'developer' ||
            user.uid === 'collett_developer_admin_uid' ||
            user.email?.toLowerCase() === DEVELOPER_ADMIN_EMAIL.toLowerCase();
          const isLoggingInAdmin =
            resolvedLoginTier === 'admin' ||
            user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

          if (isLoggingInDeveloper) {
            setStatusBanner(null);
            // Developer Login has full access to all areas of the application simultaneously
            setIsAdminAlsoClientUser(true);
            if (typeof window !== 'undefined') {
              try {
                window.localStorage.setItem(ADMIN_ALSO_CLIENT_STORAGE_KEY, 'true');
              } catch {
                // ignore storage errors
              }
            }
            setShowTestDataFlashPopup(false);
            setShowClaim14DayAccessPopup(false);
            setShowMealTrackerProAccessModal(false);
            setShowIntroSixSessionOfferPopup(false);
            setShowParkrunPopup(false);
            setShowCustomAdminAnnouncementPopup(false);
            return;
          }

          if (isLoggingInAdmin) {
            setStatusBanner(null);
            // Open Admin login screen as Admin Only Mode by default
            setIsAdminAlsoClientUser(false);
            if (typeof window !== 'undefined') {
              try {
                window.localStorage.setItem(ADMIN_ALSO_CLIENT_STORAGE_KEY, 'false');
              } catch {
                // ignore storage errors
              }
            }
            setActivePage('training-offers');
            setActiveAnalyticsSectionKey('admin');
            setAdminConsoleTab('diary_7day_overview');
            if (typeof window !== 'undefined') {
              window.history.replaceState(null, '', '#admin');
            }
            // Dismiss any open visitor popups immediately when an Admin signs in
            setShowTestDataFlashPopup(false);
            setShowClaim14DayAccessPopup(false);
            setShowMealTrackerProAccessModal(false);
            setShowIntroSixSessionOfferPopup(false);
            setShowParkrunPopup(false);
            setShowCustomAdminAnnouncementPopup(false);
            return;
          }
          setShowTestDataFlashPopup(false);
          if (wasAdminBeforeSwitch) {
            setActivePage('home');
            setActiveAnalyticsSectionKey('home');
            if (typeof window !== 'undefined') {
              window.history.replaceState(null, '', '#home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }
          const isFreshPasswordSignup =
            authModalInitialMode === 'register' ||
            authModalInitialMode === 'complete_registration' ||
            /password is set|confirm|register|verified|created/i.test(message);

          let showedFree7DayTrialModal = false;
          if (resolvedLoginTier === 'free') {
            if (isFreshPasswordSignup && user.email) {
              ensureStandardSignup7DayTrialRecord({
                uid: user.uid,
                email: user.email,
                displayName: user.displayName || user.email.split('@')[0] || 'Member',
              });
            }
            const trialEval = evaluateUserFitnessTracker2Access({
              uid: user.uid,
              email: user.email,
              accessTier: resolvedLoginTier,
              cookieRecognisedEmail: user.email,
            });
            if (trialEval.reason === 'free_14_day_trial_active') {
              const expiresAtMs =
                trialEval.activeRequest?.expiresAtMs || Date.now() + 7 * 24 * 60 * 60 * 1000;
              const daysRemaining = Math.max(
                1,
                Math.ceil((expiresAtMs - Date.now()) / (24 * 60 * 60 * 1000))
              );
              const friendlyName =
                user.displayName || user.email?.split('@')[0] || profileDisplayName || 'Member';
              setFree7DayAccessWelcomeNotice({
                displayName: friendlyName,
                email: user.email || '',
                expiresAtMs,
                daysRemaining,
                isFreshSignup: isFreshPasswordSignup,
              });
              showedFree7DayTrialModal = true;
              setStatusBanner({
                type: 'success',
                message: isFreshPasswordSignup
                  ? `Welcome ${friendlyName}! Your password is set and you have Free 7-Day Access to the AI Meal Scanner and AI Meal Planner.`
                  : `Welcome back, ${friendlyName}! You have Free 7-Day Access active (${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} left) for the AI Meal Scanner and AI Meal Planner.`,
              });
            }
          }

          if (!showedFree7DayTrialModal) {
            if (
              /free 7-day access|7 days of free access|7-day free access/i.test(message) ||
              !/signed in|member login|admin login|developer login/i.test(message)
            ) {
              setStatusBanner({
                type: 'success',
                message,
              });
            } else {
              setStatusBanner(null);
            }
          }
          // Sunday check-in auto-redirect removed
          if (isFreshPasswordSignup) {
            ensureAllCurrentTestDataForNewRegistration(user.uid);
            if (!showedFree7DayTrialModal) {
              triggerMacroGoalQuestionnaire({
                triggerSource: 'registration',
                clientName:
                  user.displayName || user.email?.split('@')[0] || profileDisplayName || 'Member',
              });
            }
          }
        }}
        onRegisteredPendingConfirmation={(registeredEmail, registeredName) => {
          markRegisteredAndAcceptedTerms();
          setCookieConsentTick((v) => v + 1);
          if (registeredName && !profileDisplayName) {
            setProfileDisplayName(registeredName);
          }
          setCookieAuthInfo(getRegisteredUserCookieInfo());
          ensureAllCurrentTestDataForNewRegistration(null);
          setStatusBanner({
            type: 'info',
            message: `Verification email sent to ${registeredEmail}! Open the link in your inbox to verify your email address, enter your chosen password twice, and complete registration.`,
          });
          if (
            !isTrainerAdmin &&
            registeredEmail.toLowerCase() !== ADMIN_EMAIL.toLowerCase()
          ) {
            triggerMacroGoalQuestionnaire({
              triggerSource: 'registration',
              clientName: registeredName || registeredEmail.split('@')[0] || 'Member',
            });
          }
        }}
        onCookieCleared={() => {
          setCookieAuthInfo(getRegisteredUserCookieInfo());
          setStatusBanner({
            type: 'info',
            message:
              'Browser registration cookie cleared! Even though the app knows you are probably a registered user, the "Book Free Consultation" button and section are now shown again.',
          });
        }}
        onSignedOut={() => {
          const defaultFreeUser = getDefaultFreeLandingUser();
          setCurrentUser(defaultFreeUser);
          setProfileDisplayName(defaultFreeUser.displayName || 'Free User');
          setCookieAuthInfo(getRegisteredUserCookieInfo());
          setActivePage('home');
          setActiveAnalyticsSectionKey('home');
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', '#home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          setStatusBanner({
            type: 'info',
            message:
              'Signed out and returned to the default Free User view. Click Sign In anytime to log in with your credentials.',
          });
        }}
      />

      {/* Basic Macro & Specific Goal Questionnaire Modal (Triggered on Registration, Session Booking, or Manual Click) */}
      <BasicMacroGoalQuestionnaireModal
        currentUserId={currentUser?.uid}
        currentClientName={
          profileDisplayName ||
          currentUser?.displayName ||
          currentUser?.email?.split('@')[0] ||
          ''
        }
        isTrainerAdmin={isTrainerAdmin}
        onSyncProfileToApp={(savedProfile) => {
          markUserQuestionnaireCompleted(currentUser?.uid, 'macro_goal_questionnaire', {
            workoutGoalType: savedProfile.primaryGoal,
            workoutGoalLabel: savedProfile.specificGoalLabel,
          });
          applyPersonalizedFt2WeeklyScheduleFromQuestionnaire({
            workoutGoalType: savedProfile.primaryGoal,
            weeklySessionsCount: savedProfile.weeklyWorkoutTarget || 3,
          });
          syncUnifiedDailyMacroTargets({
            caloriesKcal: savedProfile.targetCaloriesKcal,
            proteinGrams: savedProfile.targetProteinGrams,
            carbsGrams: savedProfile.targetCarbsGrams,
            fatGrams: savedProfile.targetFatGrams,
            selectedWorkoutGoal: savedProfile.primaryGoal,
            selectedWorkoutGoalLabel: savedProfile.specificGoalLabel,
            userConfigured: true,
            source: 'macro_goal_questionnaire',
          });
          setHasCompletedQuestionnaire(true);
          setShowFloatingQuestionnaireReminder(false);
          setQuestionnaireReminderSnoozed(false);
          setProfileGoal(savedProfile.memberGoalCategory);
          const existingMember = members.find((m) => m.uid === currentUser?.uid);
          void handleSaveClientProfileAndPrivacy({
            displayName:
              savedProfile.clientName ||
              profileDisplayName ||
              currentUser?.displayName ||
              'Club Member',
            goal: savedProfile.memberGoalCategory,
            bio: profileBio || existingMember?.bio || `${savedProfile.specificGoalLabel} Track`,
            teamName:
              existingMember?.teamName ||
              (savedProfile.primaryGoal === 'lose_weight'
                ? 'Fat-Loss & Macro Titans'
                : savedProfile.primaryGoal === 'athletic_endurance'
                  ? 'Riverside Tempo Crew'
                  : 'Iron Barbell Squad'),
            specificGoalTarget: savedProfile.specificGoalStatement,
            targetDailyCalories: savedProfile.targetCaloriesKcal,
            targetProteinGrams: savedProfile.targetProteinGrams,
            targetCarbsGrams: savedProfile.targetCarbsGrams,
            targetFatGrams: savedProfile.targetFatGrams,
            currentWeightKg: savedProfile.currentWeightKg,
            targetWeightKg: savedProfile.targetWeightKg,
            shareBookingsWithCommunity: existingMember?.shareBookingsWithCommunity ?? true,
            allowDirectMessages: existingMember?.allowDirectMessages ?? true,
            shareMealsWithCommunity: existingMember?.shareMealsWithCommunity ?? true,
            shareProgressWithCommunity: existingMember?.shareProgressWithCommunity ?? true,
            socialConsentGranted: profileSocialConsent,
            socialPlatform: profileSocialPlatform,
            socialHandle: profileSocialHandle,
          });
          const baselineCheckinEntry: FitnessProgressEntry = {
            id: `prg_baseline_${Date.now()}`,
            userId: currentUser?.uid || 'client_personal_log',
            userName:
              savedProfile.clientName ||
              profileDisplayName ||
              currentUser?.displayName ||
              'Club Member',
            teamName:
              existingMember?.teamName ||
              (savedProfile.primaryGoal === 'lose_weight'
                ? 'Fat-Loss & Macro Titans'
                : savedProfile.primaryGoal === 'athletic_endurance'
                  ? 'Riverside Tempo Crew'
                  : 'Iron Barbell Squad'),
            dateIso: new Date().toISOString().slice(0, 10),
            bodyweightKg: Math.round(savedProfile.currentWeightKg),
            benchmarkLiftKg: 100,
            fiveKmTimeSeconds: 1560,
            weeklySessionsCount: 3,
            readinessScore: 8,
            proteinGrams: Math.round(savedProfile.targetProteinGrams),
            carbsGrams: Math.round(savedProfile.targetCarbsGrams),
            fatGrams: Math.round(savedProfile.targetFatGrams),
            totalMacrosGrams: Math.round(
              savedProfile.targetProteinGrams +
                savedProfile.targetCarbsGrams +
                savedProfile.targetFatGrams
            ),
            caloriesKcal: Math.round(savedProfile.targetCaloriesKcal),
            note: `Profile Baseline Saved: ${savedProfile.specificGoalStatement}`.slice(
              0,
              240
            ),
            sharedWithTeam: true,
            visibility: 'community',
          };
          setProgressCheckins((prev) => {
            const withoutOldBaseline = prev.filter(
              (p) =>
                !(
                  p.id.startsWith('prg_baseline_') &&
                  p.userId === baselineCheckinEntry.userId
                )
            );
            const next = [baselineCheckinEntry, ...withoutOldBaseline];
            writeOfflineCache(OFFLINE_CACHE_KEYS.PROGRESS_CHECKINS, next);
            return next;
          });
          applyGoalAssumedWorkoutScheduleToStore({
            uid: currentUser?.uid || 'collett_personal_user',
            secondaryUids: ['collett_personal_user', 'client_personal_log'],
            displayName:
              savedProfile.clientName ||
              profileDisplayName ||
              currentUser?.displayName ||
              'Club Member',
            memberGoal: savedProfile.memberGoalCategory,
            selectedGoals: savedProfile.selectedMemberGoals,
            sex:
              savedProfile.sex === 'female'
                ? 'Female'
                : savedProfile.sex === 'male'
                  ? 'Male'
                  : 'Prefer not to say',
            heightCm: savedProfile.heightCm,
            workoutGoalType: savedProfile.primaryGoal,
            weeklySessionsCount: savedProfile.weeklyWorkoutTarget || 3,
            targetDailyCalories: Math.round(savedProfile.targetCaloriesKcal),
            targetProteinGrams: Math.round(savedProfile.targetProteinGrams),
            targetCarbsGrams: Math.round(savedProfile.targetCarbsGrams),
            targetFatGrams: Math.round(savedProfile.targetFatGrams),
            currentWeightKg: savedProfile.currentWeightKg,
            targetWeightKg: savedProfile.targetWeightKg,
            specific12WeekTarget: savedProfile.specificGoalStatement,
            source: 'macro_goal_questionnaire',
            markBaselineSuggested: true,
          });
        }}
      />

      {/* Sample Test Data Preview Popup (Fitness Tracker Page Only · Non-Signed-In Users Only) */}
      {showTestDataFlashPopup &&
        ((isManualTestDataFlashPreview && isTrainerAdmin) ||
          (!isRegisteredClient &&
            !isTrainerAdmin &&
            activePage === 'fitness-tracker')) && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-20 sm:top-24 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-md pointer-events-auto animate-in fade-in slide-in-from-top-2 duration-200"
          >
            <div className="rounded-2xl bg-slate-900/95 backdrop-blur-md text-white border-2 border-amber-400 shadow-2xl px-4 py-3.5 flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider font-extrabold text-amber-300">
                  Sample Test Data Preview · Fitness Tracker
                </div>
                <div className="text-xs sm:text-sm font-bold text-white leading-snug">
                  Viewing Sample Test Data on Fitness Tracker
                </div>
                <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                  You are currently viewing <strong className="text-amber-300">sample test data</strong>.
                  Register or sign in to clear this data or overwrite it with your own workouts &amp;
                  meals.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowTestDataFlashPopup(false);
                  setIsManualTestDataFlashPreview(false);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                aria-label="Close test data notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

      {/* Custom Admin & Gemini-Generated Studio Promo / Announcement Popup Modal */}
      {showCustomAdminAnnouncementPopup &&
        (() => {
          const activeRule =
            automatedPopupConfig.rules[activeCustomPopupRuleId] ||
            automatedPopupConfig.rules.custom_admin_announcement;
          const highlights = Array.isArray(activeRule?.customHighlights)
            ? activeRule.customHighlights.filter(Boolean)
            : [];
          return (
            <div
              onClick={() => setShowCustomAdminAnnouncementPopup(false)}
              className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-labelledby="custom-admin-announcement-modal-title"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white border-2 border-amber-400 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
              >
                <div className="bg-slate-950 text-white px-5 py-4 border-b-2 border-amber-400 flex items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {activeRule?.badgeCategory ||
                          'JSC PT & Performance · Studio Announcement'}
                      </span>
                    </div>
                    <h2
                      id="custom-admin-announcement-modal-title"
                      className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-white leading-tight"
                    >
                      {activeRule?.customHeadline ||
                        activeRule?.name ||
                        'New Strength & Conditioning Block Now Open!'}
                    </h2>
                    {activeRule?.customSubheadline && (
                      <p className="text-xs text-amber-300 font-medium leading-snug">
                        {activeRule.customSubheadline}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCustomAdminAnnouncementPopup(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                    aria-label="Close studio announcement popup"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 sm:p-6 space-y-4 bg-white">
                  {activeRule?.customOfferPriceTag && (
                    <div className="rounded-xl bg-slate-950 text-amber-300 border border-amber-400 px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider font-extrabold">
                        Featured Offer
                      </span>
                      <span className="text-xs sm:text-sm font-extrabold text-white">
                        {activeRule.customOfferPriceTag}
                      </span>
                    </div>
                  )}

                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {activeRule?.customBody ||
                      activeRule?.description ||
                      'Spaces are now live for our upcoming 1-to-1 and Small Group Strength & Fat-Loss blocks at Private Gym Studio, Keystone House, Boundary Road, Rushden NN10 0BW.'}
                  </p>

                  {highlights.length > 0 && (
                    <div className="rounded-xl bg-amber-50/70 border border-amber-300 p-3.5 space-y-2">
                      <div className="text-[11px] font-mono uppercase tracking-wider font-extrabold text-slate-900">
                        What&apos;s Included:
                      </div>
                      <ul className="space-y-1.5">
                        {highlights.map((bullet, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs text-slate-800 font-medium"
                          >
                            <Check className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeRule?.customFootnote && (
                    <p className="text-[11px] text-slate-500 font-medium">
                      {activeRule.customFootnote}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShowCustomAdminAnnouncementPopup(false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeRule?.customCtaTargetPage || 'diary';
                        setShowCustomAdminAnnouncementPopup(false);
                        if (target === 'home') {
                          navigateToHome();
                        } else if (target === 'meal-photo-ai') {
                          navigateToMealPhotoAiPage();
                        } else if (
                          target === 'fitness-tracker' ||
                          target === 'fitness-tracker-2'
                        ) {
                          navigateToFitnessTrackerPage();
                        } else if (target === 'client-profile') {
                          navigateToClientProfilePage(false);
                        } else if (target === 'workout-schedule') {
                          setActivePage('workout-schedule');
                        } else if (target === 'fitness-hub') {
                          navigateToLandingSection('#fitness-hub');
                        } else if (target === 'social-badges') {
                          navigateToLandingSection('#social-badges');
                        } else {
                          navigateToLandingSection('#diary');
                        }
                      }}
                      className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-900 text-amber-300 border border-amber-400 text-xs font-extrabold uppercase tracking-wide cursor-pointer shadow-xs transition-colors"
                    >
                      {activeRule?.customCtaLabel || 'View Available Training Slots →'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Fat Bastard Alert Standard Popup Preview / Page Trigger Modal */}
      {showFatBastardPreviewModal &&
        (() => {
          const fatBastardRule = automatedPopupConfig.rules.fat_bastard_meal_alert;
          const thresholdKcal = fatBastardRule?.calorieThresholdKcal || 900;
          return (
            <div
              onClick={() => setShowFatBastardPreviewModal(false)}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn"
              role="dialog"
              aria-modal="true"
              aria-labelledby="fat-bastard-popup-preview-title"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-lg rounded-2xl overflow-hidden bg-slate-950 border-4 border-red-600 shadow-[0_0_50px_rgba(220,38,38,0.85)] text-white"
              >
                <div className="bg-red-600 px-5 py-3.5 flex items-center justify-between gap-3 animate-pulse border-b-2 border-red-400">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="w-6 h-6 text-yellow-300 shrink-0 animate-bounce" />
                    <span
                      id="fat-bastard-popup-preview-title"
                      className="text-base sm:text-lg font-black uppercase tracking-widest text-white"
                    >
                      🚨 FAT BASTARD ALERT 🚨
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFatBastardPreviewModal(false)}
                    className="p-1 rounded-lg bg-red-800/80 hover:bg-red-900 text-white transition-colors cursor-pointer"
                    aria-label="Close Fat Bastard Alert"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 sm:p-6 space-y-4 max-h-[85vh] overflow-y-auto">
                  <div className="p-3.5 rounded-xl bg-red-950/90 border-2 border-red-500 text-center space-y-1 animate-pulse">
                    <div className="text-[11px] font-mono uppercase tracking-widest text-red-300 font-bold">
                      Calorie Limit Breached · Over {thresholdKcal} kcal Single-Meal Threshold!
                    </div>
                    <div className="text-2xl sm:text-3xl font-black font-mono text-red-400 tabular-nums">
                      {thresholdKcal + 150} KCAL DETECTED
                    </div>
                    <div className="text-xs font-semibold text-white truncate">
                      Triggered when an analysed meal exceeds {thresholdKcal} kcal in the AI Meal Scanner
                    </div>
                  </div>

                  <div className="relative rounded-xl overflow-hidden border-2 border-red-500/80 bg-gray-200 shadow-lg">
                    <img
                      src="/assets/aistudio/Fat_Bastard.PNG_6410225a.webp"
                      alt={`Fat Bastard Alert — Over ${thresholdKcal} kcal meal detected`}
                      className="w-full max-h-72 object-contain mx-auto bg-gray-200 pt-2"
                    />
                    <div className="bg-red-600/95 text-white text-center py-1.5 px-3 text-xs font-black uppercase tracking-wider animate-pulse">
                      Warning: Put The Fork Down Or Hit Raunds 6:30am Hyrox!
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 text-center leading-relaxed">
                    Whenever an AI Meal Scanner scan logs more than{' '}
                    <strong className="text-red-400 font-mono">{thresholdKcal} kcal</strong> in a
                    single meal, JSC-PT calls it out — edit your portion weights or get booked into
                    10 Park Rd, Raunds to burn it off!
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowFatBastardPreviewModal(false);
                        navigateToMealPhotoAiPage();
                      }}
                      className="py-2.5 px-4 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                    >
                      Open AI Meal Scanner →
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFatBastardPreviewModal(false)}
                      className="py-2.5 px-4 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
                    >
                      I Accept My Fate (Dismiss)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Free 7-Day Access Welcome Modal — Shown after new user sets password & logs in (and on login during active 7-day trial) */}
      {free7DayAccessWelcomeNotice && (
        <div
          onClick={() => setFree7DayAccessWelcomeNotice(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="free-7-day-access-welcome-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-slate-900 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl my-auto"
          >
            <div className="bg-slate-900 text-white px-5 py-4 flex items-start justify-between gap-3 border-b-2 border-emerald-400">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-500 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {free7DayAccessWelcomeNotice.isFreshSignup
                      ? '7-Day Free Access Activated'
                      : `Free 7-Day Access · ${free7DayAccessWelcomeNotice.daysRemaining} ${
                          free7DayAccessWelcomeNotice.daysRemaining === 1 ? 'Day' : 'Days'
                        } Left`}
                  </span>
                </span>
                <h2
                  id="free-7-day-access-welcome-title"
                  className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-white"
                >
                  {free7DayAccessWelcomeNotice.isFreshSignup
                    ? 'You Have Free 7-Day Access!'
                    : 'Your Free 7-Day Access Is Active'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFree7DayAccessWelcomeNotice(null)}
                aria-label="Close 7-day free access notice"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                {free7DayAccessWelcomeNotice.isFreshSignup ? (
                  <>
                    Welcome, <strong className="text-slate-900">{free7DayAccessWelcomeNotice.displayName}</strong>! Your
                    password has been set and you are now logged in. As standard for every new
                    member, you have been automatically granted{' '}
                    <strong className="text-emerald-800">7 days of free access</strong> to both the{' '}
                    <strong className="text-slate-900">AI Meal Scanner</strong> and the{' '}
                    <strong className="text-slate-900">AI Meal Planner</strong>.
                  </>
                ) : (
                  <>
                    Welcome back, <strong className="text-slate-900">{free7DayAccessWelcomeNotice.displayName}</strong>! You
                    currently have{' '}
                    <strong className="text-emerald-800">
                      {free7DayAccessWelcomeNotice.daysRemaining}{' '}
                      {free7DayAccessWelcomeNotice.daysRemaining === 1 ? 'day' : 'days'} remaining
                    </strong>{' '}
                    on your standard <strong className="text-slate-900">Free 7-Day Access</strong>{' '}
                    to the <strong className="text-slate-900">AI Meal Scanner</strong> and{' '}
                    <strong className="text-slate-900">AI Meal Planner</strong>.
                  </>
                )}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-emerald-900">
                    AI Meal Scanner
                  </p>
                  <p className="text-xs text-emerald-950/90 leading-relaxed">
                    Photograph your meals for instant calorie, macro, sugar &amp; salt analysis
                    synced to your Fitness Hub.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                    AI Meal Planner
                  </p>
                  <p className="text-xs text-amber-950/90 leading-relaxed">
                    Generate tailored meal plans, swap individual dishes, and compare local UK
                    supermarket prices.
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-500">
                Free 7-day access valid until{' '}
                <strong className="text-slate-800">
                  {new Date(free7DayAccessWelcomeNotice.expiresAtMs).toLocaleDateString('en-GB', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </strong>
                .
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFree7DayAccessWelcomeNotice(null);
                    navigateToMealPhotoAiPage();
                  }}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  Open AI Meal Scanner
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFree7DayAccessWelcomeNotice(null);
                    navigateToMealTrackerProPage();
                  }}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  Open AI Meal Planner
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const wasFresh = free7DayAccessWelcomeNotice.isFreshSignup;
                  const memberName = free7DayAccessWelcomeNotice.displayName;
                  setFree7DayAccessWelcomeNotice(null);
                  if (wasFresh) {
                    triggerMacroGoalQuestionnaire({
                      triggerSource: 'registration',
                      clientName: memberName,
                    });
                  }
                }}
                className="w-full py-2 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                {free7DayAccessWelcomeNotice.isFreshSignup
                  ? 'Continue & Set Up My Profile Goals'
                  : 'Continue to Dashboard'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Claim Free 14-Day Access Popup Modal */}
      <ClaimFree14DayAccessPopupModal
        isOpen={showClaim14DayAccessPopup}
        onClose={() => setShowClaim14DayAccessPopup(false)}
        currentUser={currentUser}
        isRecognisedByCookie={cookieAuthInfo.isRecognisedByCookie}
        recognisedUserEmail={cookieAuthInfo.email}
        recognisedUserName={cookieAuthInfo.displayName}
        onAuthSuccess={(user, message) => {
          setCurrentUser(user);
          setProfileDisplayName(
            user.displayName || user.email?.split('@')[0] || 'Club Member'
          );
          setCookieAuthInfo(getRegisteredUserCookieInfo());
          if (/confirm|register|verified|created/i.test(message)) {
            ensureAllCurrentTestDataForNewRegistration(user.uid);
          }
          setStatusBanner({ type: 'success', message });
        }}
        onOpenAuthModal={() => {
          setShowClaim14DayAccessPopup(false);
          handleOpenAuthModal('signin');
        }}
      />

      {/* Register & Request Access Popup Modal for Unregistered Visitors Clicking AI Meal Tracker Pro */}
      <MealTrackerProAccessPopupModal
        isOpen={showMealTrackerProAccessModal}
        onClose={() => setShowMealTrackerProAccessModal(false)}
        onAuthSuccess={(user, message, tier) => {
          setCurrentUser(user);
          if (user.displayName) {
            setProfileDisplayName(user.displayName);
          }
          setCookieAuthInfo(getRegisteredUserCookieInfo());
          const resolvedTier = tier || getActiveUserAccessTier(user);
          if (
            resolvedTier !== 'admin' &&
            resolvedTier !== 'developer' &&
            /confirm|register|verified|created/i.test(message)
          ) {
            ensureAllCurrentTestDataForNewRegistration(user.uid);
          }
          setStatusBanner({
            type: 'success',
            message,
          });
        }}
        onRegisteredPendingConfirmation={(registeredEmail, registeredName) => {
          markRegisteredAndAcceptedTerms();
          setCookieConsentTick((v) => v + 1);
          if (registeredName && !profileDisplayName) {
            setProfileDisplayName(registeredName);
          }
          setCookieAuthInfo(getRegisteredUserCookieInfo());
          ensureAllCurrentTestDataForNewRegistration(null);
          setStatusBanner({
            type: 'info',
            message: `Registered ${registeredEmail} and submitted your AI Meal Planner access request — confirm your email below to unlock.`,
          });
        }}
        onSwitchToSignIn={() => handleOpenAuthModal('signin')}
        onProceedToMealTrackerPro={openMealTrackerProPageDirectly}
      />

      {/* Confirmation Modal for "Clear All Current Test Data" with 7-Day Reinstate Guarantee */}
      {showConfirmClearTestDataModal && (
        <div
          onClick={() => setShowConfirmClearTestDataModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-clear-test-data-modal-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-slate-900 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
          >
            <div className="bg-slate-900 text-white px-5 py-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-rose-600 text-white text-[11px] font-mono uppercase tracking-wider font-bold">
                  <span>Confirm Clear Test Data · 7-Day Reinstate Included</span>
                </div>
                <h2
                  id="confirm-clear-test-data-modal-title"
                  className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight"
                >
                  Are You Sure You Want to Clear All Current Test Data?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowConfirmClearTestDataModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                aria-label="Close confirmation modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                This will completely clear all sample and previously recorded data across every
                section of the <strong>Fitness Tracker</strong>, <strong>Your Profile</strong> (all
                values reset to <strong>0</strong> or <strong>Unknown</strong>), and the{' '}
                <strong>AI Meal Scanner</strong> (including all previously recorded meals and
                assessments) so every section is furnished strictly from your Questionnaire and your
                own app activity moving forward.
              </p>

              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-1">
                <div className="text-xs font-bold text-amber-950">
                  ✓ 7-Day Reinstate Safety Window
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Your current data will be securely backed up for <strong>7 days</strong>. If you
                  change your mind, you can click <strong>&ldquo;Reinstate Cleared Data&rdquo;</strong>{' '}
                  on your Client Profile page at any time within 7 days to restore everything.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowConfirmClearTestDataModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel — Keep Test Data
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowConfirmClearTestDataModal(false);
                    executeClearOrOverwriteTestData('manual_button');
                  }}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold uppercase tracking-wide cursor-pointer shadow-xs transition-colors"
                >
                  Yes, I&apos;m Sure — Clear Test Data
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Introductory Offer Popup: 7½ Hours of 1-to-1 Training Over 6 Sessions for £94.50 */}
      <IntroductorySixSessionOfferModal
        isOpen={showIntroSixSessionOfferPopup}
        onClose={() => setShowIntroSixSessionOfferPopup(false)}
        isRegisteredClient={isRegisteredClient}
        hasBookedAnySession={hasBookedWithin24HoursOfRegistration}
        registeredHoursAgo={registeredHoursAgo}
        currentUserUid={currentUser?.uid}
        currentUserName={
          profileDisplayName ||
          currentUser?.displayName ||
          currentUser?.email?.split('@')[0] ||
          ''
        }
        currentUserEmail={currentUser?.email || ''}
        existingBookings={bookings}
        onOpenRegisterOrSignIn={() => {
          setShowIntroSixSessionOfferPopup(false);
          handleOpenAuthModal('register');
        }}
        onConfirmPackageBooking={async (submission: IntroSixSessionBookingSubmission) => {
          const batchTimestamp = Date.now();
          const paymentTag =
            submission.paymentChoice === 'full'
              ? 'intro6_full9450'
              : `intro6_dep${submission.depositPercent}pct`;
          const paymentRef = sanitizeId(`pay_${paymentTag}_${batchTimestamp}`);
          const effectiveUid = currentUser?.uid || 'guest_intro_package_client';
          const effectiveUserName = submission.clientName
            .trim()
            .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

          // Add all 5 slots to Bespoke Schedule as well so the user sees them in their schedule cart/reminders
          submission.materializedSlots.forEach((slot) => {
            addSlotToBespokeSchedule(slot, {
              stationLabel: `${slot.location} · ${
                slot.durationMinutes === 30
                  ? 'Free 30 Min Consultation'
                  : '1-Hour 1-1 Personal Training Slot'
              }`,
              focusGoal: 'Free 30 Min Consultation and 4 hours 1-1 Personal Training (£100)',
            });
          });

          // Distribute amountPaidNowPence across the booking records proportionally
          const totalPackagePence = submission.totalPackagePence || 10000;
          const newBookings: Booking[] = submission.materializedSlots.map((slot, idx) => {
            const proportionalPaid =
              slot.pricePence === 0
                ? 0
                : Math.max(
                    100,
                    Math.round((slot.pricePence / totalPackagePence) * submission.amountPaidNowPence)
                  );
            return {
              id: sanitizeId(`bk_intro_${batchTimestamp}_${idx + 1}`),
              slotId: sanitizeId(slot.id),
              offerTitle: slot.offerTitle.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX),
              dateIso: slot.dateIso,
              startTime: slot.startTime,
              userId: effectiveUid,
              userName: effectiveUserName,
              bookingType: 'individual',
              spotsBooked: 1,
              partnerId: 'none',
              partnerName:
                submission.paymentChoice === 'full'
                  ? 'Intro Offer: Free 30m Consult + 4 Hrs 1-1 PT (£100 Paid)'
                  : `Intro Offer: Free 30m + 4 Hrs 1-1 PT (${submission.depositPercent}% Dep · £${(
                      submission.remainingBalancePence / 100
                    ).toFixed(2)} due)`,
              amountPaidPence: proportionalPaid,
              paymentRef,
              status: 'confirmed',
              sharedWithCommunity: true,
              visibility: 'community',
            };
          });

          setSlots((prev) => {
            const byId = new Map<string, DiarySlot>();
            for (const s of prev) byId.set(s.id, s);
            for (const s of submission.materializedSlots) byId.set(s.id, s);
            const next = Array.from(byId.values());
            writeOfflineCache(OFFLINE_CACHE_KEYS.SLOTS, next);
            return next;
          });

          setBookings((prev) => {
            const next = [...newBookings, ...prev];
            writeOfflineCache(OFFLINE_CACHE_KEYS.BOOKINGS, next);
            return next;
          });

          if (currentUser && auth.currentUser) {
            try {
              const batch = writeBatch(db);
              submission.materializedSlots.forEach((slot) => {
                batch.set(doc(db, 'slots', sanitizeId(slot.id)), {
                  offerId: slot.offerId,
                  offerTitle: slot.offerTitle.slice(0, BLUEPRINT_CONSTRAINTS.OFFER_TITLE_MAX),
                  category: slot.category,
                  dateIso: slot.dateIso,
                  startTime: slot.startTime,
                  durationMinutes: slot.durationMinutes,
                  pricePence: slot.pricePence,
                  maxCapacity: 1,
                  bookedCount: 1,
                  location: slot.location.slice(0, BLUEPRINT_CONSTRAINTS.LOCATION_MAX),
                  status: 'full',
                  authorId: auth.currentUser!.uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });
              newBookings.forEach((bk) => {
                batch.set(doc(db, 'bookings', bk.id), {
                  slotId: bk.slotId,
                  offerTitle: bk.offerTitle,
                  dateIso: bk.dateIso,
                  startTime: bk.startTime,
                  userId: auth.currentUser!.uid,
                  userName: bk.userName,
                  bookingType: bk.bookingType,
                  spotsBooked: bk.spotsBooked,
                  partnerId: bk.partnerId,
                  partnerName: bk.partnerName,
                  amountPaidPence: bk.amountPaidPence,
                  paymentRef: bk.paymentRef,
                  status: 'confirmed',
                  sharedWithCommunity: true,
                  visibility: 'community',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });
              await commitWithOfflineResilience(batch.commit());
            } catch {
              // Offline cache already updated
            }
          }

          if (currentUser) {
            upgradeActiveUserToPaidTier(currentUser);
          }
          markCurrentUserFreeConsultationBooked({ email: submission.clientEmail });
          markCurrentUserIntroOfferBooked({
            email: submission.clientEmail,
            clientName: effectiveUserName,
            paymentChoice: submission.paymentChoice,
          });
          markPaidSessionBookedForever(submission.clientEmail);
          void sendBookingConfirmationEmail({
            bookingReference: `INTRO-${Date.now().toString().slice(-6)}`,
            clientName: effectiveUserName,
            clientEmail:
              submission.clientEmail &&
              !submission.clientEmail.toLowerCase().includes(ADMIN_EMAIL.toLowerCase())
                ? submission.clientEmail
                : 'client@jscptperformance.co.uk',
            clientPhone: submission.clientPhone,
            sessionTitle: 'Free 30 Min Consultation and 4 hours 1-1 Personal Training (£100)',
            sessionCategory: 'Introductory Package',
            sessionDatesAndTimes: submission.scheduledSessions.map(
              (s) => `${formatDateDdMmYyyy(s.dateIso)} · ${s.startTime} (${s.template.title})`
            ),
            location: 'Private Gym Studio — Keystone House, Boundary Road, Rushden NN10 0BW',
            spotsBooked: 1,
            amountPaidGbp: Number(((submission.amountPaidNowPence || 10000) / 100).toFixed(2)),
            paymentStatus:
              submission.paymentChoice === 'full' ? 'Paid in Full (£100.00)' : 'Deposit Paid',
          });

          setStatusBanner({
            type: 'success',
            message:
              submission.paymentChoice === 'full'
                ? `Thank you for your booking! Confirmation email sent to ${submission.clientEmail} — Free 30 Min Consultation and 4 hours 1-1 Personal Training for ${effectiveUserName} (£100.00 Paid in Full)!`
                : `Thank you for your booking! Confirmation email sent to ${submission.clientEmail} — Free 30 Min Consultation and 4 hours 1-1 Personal Training for ${effectiveUserName} (£${(
                    submission.amountPaidNowPence / 100
                  ).toFixed(2)} ${submission.depositPercent}% Deposit paid now, £${(
                    submission.remainingBalancePence / 100
                  ).toFixed(2)} balance due at studio)!`,
          });

          return true;
        }}
      />

      {/* Booking Page Free 30 Minute Consultation Modal (Unlocks Training Options Once Booked) */}
      {showBookingPageFreeConsultModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-page-free-consult-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden my-6">
            <div className="bg-slate-950 text-white px-5 py-4 flex items-start justify-between gap-3 border-b border-slate-800">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-amber-300 font-semibold">
                  Complimentary 30 Minute Assessment · 10 Park Road Raunds NN9 6JL
                </p>
                <h3
                  id="booking-page-free-consult-title"
                  className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-white mt-0.5"
                >
                  Book Your Free 30 Minute Consultation
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBookingPageFreeConsultModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {bookingConsultConfirmedRef ? (
                <div className="space-y-4">
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Your 30 Minute Free Consultation Is Confirmed (Ref:{' '}
                        {bookingConsultConfirmedRef})
                      </span>
                    </div>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      Thank you, <strong>{bookingConsultName}</strong>! Your Free 30 Minute
                      Consultation request ({bookingConsultDay} · {bookingConsultTimeWindow}) has
                      been sent to Coach Collett.{' '}
                      <strong className="text-emerald-950">
                        The actual day and time will be confirmed in the next 24 hours
                      </strong>{' '}
                      once Admin has booked your session into the calendar.{' '}
                      {!isRegisteredClient
                        ? 'Training option selection on the Booking page is now unlocked.'
                        : 'This confirmation will stay visible until your session is booked into the calendar.'}
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowBookingPageFreeConsultModal(false)}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                    >
                      Continue to Training Options →
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!bookingConsultName.trim() || !bookingConsultPhone.trim()) return;
                    saveSharedClientContactInfo({
                      fullName: bookingConsultName.trim(),
                      email: bookingConsultEmail.trim(),
                      phone: bookingConsultPhone.trim(),
                      source: 'consultation',
                    });
                    const refCode = `CONSULT-${Date.now().toString().slice(-6)}`;
                    setBookingConsultConfirmedRef(refCode);
                    markCurrentUserFreeConsultationBooked({ email: bookingConsultEmail.trim() });

                    const cleanEmail =
                      bookingConsultEmail.trim() &&
                      !bookingConsultEmail.trim().toLowerCase().includes(ADMIN_EMAIL.toLowerCase())
                        ? bookingConsultEmail.trim()
                        : 'client@jscptperformance.co.uk';

                    void sendBookingConfirmationEmail({
                      bookingReference: refCode,
                      clientName: bookingConsultName.trim(),
                      clientEmail: cleanEmail,
                      clientPhone: bookingConsultPhone.trim(),
                      sessionTitle: bookingConsultTargetOption
                        ? `Free 30 Minute Consultation (Interested in: ${bookingConsultTargetOption})`
                        : 'Free 30 Minute Consultation',
                      sessionCategory: 'Free 30 Minute Consultation',
                      sessionDatesAndTimes: [`${bookingConsultDay} · ${bookingConsultTimeWindow}`],
                      location: '10 Park Road Raunds NN9 6JL',
                      spotsBooked: 1,
                      amountPaidGbp: 0,
                      paymentReference: refCode,
                      paymentStatus: 'Confirmed (Complimentary)',
                    });

                    appendAdminPotentialUserAlert({
                      id: `lead_booking_consult_${Date.now()}`,
                      submittedAtIso: new Date().toISOString(),
                      alertType: 'free_consultation',
                      clientName: bookingConsultName.trim(),
                      clientEmail: bookingConsultEmail.trim() || 'Not provided',
                      clientPhone: bookingConsultPhone.trim(),
                      localTown: '10 Park Road Raunds NN9 6JL',
                      ageBracket: isRegisteredClient
                        ? 'Registered Client Consultation'
                        : 'Booking Page Consultation',
                      physiologyContext: 'Free 30 Minute Consultation (Client Assessment)',
                      primaryGoals: [bookingConsultGoal],
                      specificMilestone: bookingConsultTargetOption
                        ? `Requested from Booking Page (${bookingConsultTargetOption})`
                        : isRegisteredClient
                          ? 'Requested by client before booking first training session'
                          : 'Requested from Booking Page before selecting PT sessions',
                      timeframeCommitment: 'Free 30 Minute Consultation',
                      preferredFormat: 'In-Person 30 Minute Assessment',
                      weeklySessions: bookingConsultDay,
                      preferredTimeWindows: [bookingConsultTimeWindow],
                      startReadiness: `Consultation Ref ${refCode}`,
                      customGoalNote:
                        bookingConsultNotes.trim() ||
                        'Booked Free 30 Minute Consultation to assess client requirements and goals.',
                      suggestedDailyCalories: 2000,
                      suggestedDailyProteinGrams: 150,
                      status: 'unread',
                    });

                    setStatusBanner({
                      type: 'success',
                      message: isRegisteredClient
                        ? `Free 30 Minute Consultation booked (Ref: ${refCode})! Coach Collett has received your request.`
                        : `Free 30 Minute Consultation booked (Ref: ${refCode})! Class and session selection on the Booking page is now unlocked.`,
                    });
                  }}
                  className="space-y-4"
                >
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 leading-relaxed">
                    {bookingConsultTargetOption ? (
                      <>
                        You clicked <strong>{bookingConsultTargetOption}</strong>. Every new client
                        must complete the <strong>Free 30 Minute Consultation</strong> to assess
                        requirements and goals before booking individual Personal Training sessions
                        or classes.
                      </>
                    ) : isRegisteredClient ? (
                      <>
                        Complimentary <strong>Free 30 Minute Consultation</strong> for members who
                        haven&apos;t booked a training session yet — meet Jake Collett to assess
                        your goals, training history, and personalised plan with zero obligation.
                      </>
                    ) : (
                      <>
                        Every new client can book a <strong>Free 30 Minute Consultation</strong> to
                        assess client requirements and goals before booking individual Personal
                        Training sessions or classes.
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Your Full Name <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={bookingConsultName}
                        onChange={(e) => setBookingConsultName(e.target.value)}
                        onBlur={() => {
                          if (bookingConsultName.trim()) {
                            saveSharedClientContactInfo({
                              fullName: bookingConsultName.trim(),
                              source: 'consultation',
                            });
                          }
                        }}
                        placeholder="e.g. Jordan Smith"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Mobile Number <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={bookingConsultPhone}
                        onChange={(e) => setBookingConsultPhone(e.target.value)}
                        onBlur={() => {
                          if (bookingConsultPhone.trim()) {
                            saveSharedClientContactInfo({
                              phone: bookingConsultPhone.trim(),
                              source: 'consultation',
                            });
                          }
                        }}
                        placeholder="e.g. 07700 900123"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={bookingConsultEmail}
                        onChange={(e) => setBookingConsultEmail(e.target.value)}
                        onBlur={() => {
                          if (bookingConsultEmail.trim()) {
                            saveSharedClientContactInfo({
                              email: bookingConsultEmail.trim(),
                              source: 'consultation',
                            });
                          }
                        }}
                        placeholder="you@example.com"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Primary Fitness Goal
                      </label>
                      <select
                        value={bookingConsultGoal}
                        onChange={(e) => setBookingConsultGoal(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="Fat Loss & Body Recomposition">
                          Fat Loss &amp; Body Recomposition
                        </option>
                        <option value="Muscle Gain & Hypertrophy">
                          Muscle Gain &amp; Hypertrophy
                        </option>
                        <option value="Strength & Barbell Technique">
                          Strength &amp; Barbell Technique
                        </option>
                        <option value="General Fitness & Conditioning">
                          General Fitness &amp; Conditioning
                        </option>
                        <option value="Running / Endurance Performance">
                          Running / Endurance Performance
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Preferred Day
                      </label>
                      <select
                        value={bookingConsultDay}
                        onChange={(e) => setBookingConsultDay(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="Monday">Monday</option>
                        <option value="Tuesday">Tuesday</option>
                        <option value="Wednesday">Wednesday</option>
                        <option value="Thursday">Thursday</option>
                        <option value="Friday">Friday</option>
                        <option value="Saturday">Saturday</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1">
                        Preferred Time Window
                      </label>
                      <select
                        value={bookingConsultTimeWindow}
                        onChange={(e) => setBookingConsultTimeWindow(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="Early Morning (06:30 – 09:00)">
                          Early Morning (06:30 – 09:00)
                        </option>
                        <option value="Morning (09:00 – 12:00)">Morning (09:00 – 12:00)</option>
                        <option value="Afternoon (12:00 – 17:00)">
                          Afternoon (12:00 – 17:00)
                        </option>
                        <option value="Evening (17:00 – 20:00)">Evening (17:00 – 20:00)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Requirements, Injuries or Goals to Discuss (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={bookingConsultNotes}
                      onChange={(e) => setBookingConsultNotes(e.target.value)}
                      placeholder="Any goals, schedule preferences, or injury notes for your 30 minute consultation..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setShowBookingPageFreeConsultModal(false);
                        handleOpenAuthModal('signin');
                      }}
                      className="text-xs font-semibold text-slate-600 hover:text-indigo-700 underline cursor-pointer"
                    >
                      Already a member? Log In instead
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowBookingPageFreeConsultModal(false)}
                        className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold cursor-pointer transition-colors shadow-xs"
                      >
                        Confirm Free 30 Minute Consultation
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Recurring Floating Questionnaire Reminder Card for Visitors Who Have Not Completed Their Questionnaire */}
      {!isTrainerAdmin &&
        !hasCompletedQuestionnaire &&
        !hasUserCompletedQuestionnaire(currentUser?.uid) &&
        showFloatingQuestionnaireReminder &&
        !showGoalsQuestionnaireModal && (
          <aside
            role="status"
            aria-live="polite"
            className="fixed bottom-16 md:bottom-5 right-4 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-2xl bg-slate-950 text-white border-2 border-amber-400 shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-mono uppercase tracking-wider font-extrabold">
                  <Sparkles className="w-3 h-3" />
                  <span>Questionnaire Reminder</span>
                </div>
                <h3 className="text-sm font-extrabold text-white leading-snug">
                  You haven&apos;t completed your Questionnaire yet
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Complete your 2-minute Questionnaire so we can lock in your tailored goals, calorie targets, and training recommendations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowFloatingQuestionnaireReminder(false);
                  setQuestionnaireReminderSnoozed(true);
                }}
                aria-label="Remind me later"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowFloatingQuestionnaireReminder(false);
                  setShowGoalsQuestionnaireModal(true);
                }}
                className="flex-1 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold uppercase tracking-wide cursor-pointer transition-colors"
              >
                Start Questionnaire →
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFloatingQuestionnaireReminder(false);
                  setQuestionnaireReminderSnoozed(true);
                }}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
              >
                Remind Me Later
              </button>
            </div>
          </aside>
        )}

      {/* Fixed Mobile Bottom Tab Bar for One-Thumb Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-1.5 py-1.5 grid ${
          isTrainerAdmin || !isRegisteredClient ? 'grid-cols-4' : 'grid-cols-5'
        } gap-1`}
      >
        <button
          type="button"
          onClick={navigateToHome}
          className={`flex flex-col items-center justify-center py-1 text-[10px] font-semibold rounded-md cursor-pointer ${
            activePage === 'home' && !showFitnessHubQuickSheet
              ? 'text-rose-700'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <UserCheck className="w-4 h-4 mb-0.5" />
          <span className="truncate max-w-full px-0.5">Home</span>
        </button>
        {isRegisteredClient && !isTrainerAdmin && (
          <a
            href="#diary"
            onClick={(e) => {
              e.preventDefault();
              setShowFitnessHubQuickSheet(false);
              navigateToLandingSection('#diary');
            }}
            className="flex flex-col items-center justify-center py-1 text-[10px] font-semibold text-slate-700 hover:text-slate-900 rounded-md"
          >
            <Calendar className="w-4 h-4 mb-0.5 text-slate-700" />
            <span className="truncate max-w-full px-0.5">Diary</span>
          </a>
        )}
        {isPureAdminOnly ? (
          <>
            <button
              type="button"
              onClick={() => {
                setShowFitnessHubQuickSheet(false);
                navigateToMealPhotoAiPage();
              }}
              className={`flex flex-col items-center justify-center py-1 text-[10px] font-semibold rounded-md cursor-pointer ${
                activePage === 'meal-photo-ai'
                  ? 'text-rose-700 font-bold'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-4 h-4 mb-0.5 text-rose-600" />
              <span className="truncate max-w-full px-0.5">AI Meal</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowFitnessHubQuickSheet(false);
                setAdminConsoleTab('diary_7day_overview');
                navigateToLandingSection('#admin');
              }}
              className={`flex flex-col items-center justify-center py-1 text-[10px] font-semibold rounded-md cursor-pointer ${
                activePage === 'training-offers' &&
                activeAnalyticsSectionKey === 'admin' &&
                adminConsoleTab !== 'visitor_analytics'
                  ? 'text-rose-700 font-bold'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4 mb-0.5 text-rose-600" />
              <span className="truncate max-w-full px-0.5">Admin</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowFitnessHubQuickSheet(false);
                setAdminConsoleTab('visitor_analytics');
                navigateToLandingSection('#admin');
              }}
              className={`flex flex-col items-center justify-center py-1 text-[10px] font-semibold rounded-md cursor-pointer ${
                activePage === 'training-offers' &&
                activeAnalyticsSectionKey === 'admin' &&
                adminConsoleTab === 'visitor_analytics'
                  ? 'text-emerald-700 font-bold'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Activity className="w-4 h-4 mb-0.5 text-emerald-600" />
              <span className="truncate max-w-full px-0.5">Analytics</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setShowFitnessHubQuickSheet(false);
                setShowParkrunPopup(true);
              }}
              className="flex flex-col items-center justify-center py-1 text-[10px] font-semibold text-emerald-700 hover:text-emerald-800 rounded-md cursor-pointer"
            >
              <Flag className="w-4 h-4 mb-0.5 text-emerald-700" />
              <span className="truncate max-w-full px-0.5">Parkrun</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowFitnessHubQuickSheet(false);
                navigateToFitnessTrackerPage();
              }}
              className={`flex flex-col items-center justify-center py-1 text-[10px] font-semibold rounded-md cursor-pointer ${
                activePage === 'fitness-tracker' && !showFitnessHubQuickSheet
                  ? 'text-emerald-700 font-bold'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Dumbbell className="w-4 h-4 mb-0.5 text-emerald-700" />
              <span className="truncate max-w-full px-0.5">Tracker</span>
            </button>
          </>
        )}
      </nav>
    </div>
  );
}
