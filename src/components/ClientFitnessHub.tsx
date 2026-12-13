import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { UkDateInput } from './UkDateInput';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Award,
  Check,
  Dumbbell,
  Eye,
  EyeOff,
  FileUp,
  Flame,
  Lock,
  MessageSquare,
  Save,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_CONSTRAINTS,
  Booking,
  CommonExerciseName,
  FitnessProgressEntry,
  MealScheduleEntry,
  MealSlotType,
  MemberGoal,
  MemberProfile,
  SocialPlatform,
  TeamSquadName,
  WorkoutLog,
} from '../types';
import {
  COMMON_FOOD_DATABASE,
  formatLocalIsoDate,
  parseAndCalculateMealSchedule,
  TEAM_SQUADS_CATALOG,
} from '../data/seedData';
import { GoalMealWorkoutAssumptionsPanel } from './GoalMealWorkoutAssumptionsPanel';
import { ClientMealUploadAssumptionsCard } from './ClientMealUploadAssumptionsCard';
import { AiMacroConsistencyCoachPanel } from './AiMacroConsistencyCoachPanel';
import { ConsistencyStreakBadgePanel } from './ConsistencyStreakBadgePanel';
import { DailyMacroTargetProgressPanel } from './DailyMacroTargetProgressPanel';
import { DailyMacrosAndSugarSaltChart } from './DailyMacrosAndSugarSaltChart';
import { ExerciseVolume30DayChart } from './ExerciseVolume30DayChart';
import { NutritionTrends30DayAreaChart } from './NutritionTrends30DayAreaChart';
import { WeeklyConsistencyScoreChart } from './WeeklyConsistencyScoreChart';
import { WeeklyMacroConsistencySummaryPanel } from './WeeklyMacroConsistencySummaryPanel';
import { WeeklyTrendSummaryView } from './WeeklyTrendSummaryView';
import { WorkoutTemplatesPanel } from './WorkoutTemplatesPanel';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import {
  AI_MEALS_UPDATED_EVENT,
  getSyncedAiMealSchedulesForClient,
  readUnifiedDailyMacroTargets,
  syncUnifiedDailyMacroTargets,
} from '../utils/clientGoalMacroProfile';

interface ClientFitnessHubProps {
  currentUser: User | null;
  members: MemberProfile[];
  bookings: Booking[];
  workoutLogs: WorkoutLog[];
  mealSchedules: MealScheduleEntry[];
  progressCheckins: FitnessProgressEntry[];
  onSignIn: () => void;
  onSaveClientProfileAndPrivacy: (settings: {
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
  }) => Promise<void>;
  onToggleBookingShareStatus: (booking: Booking, nextShared: boolean) => Promise<void>;
  onCreateMealSchedule: (entry: Omit<MealScheduleEntry, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteMealSchedule: (mealId: string) => Promise<void>;
  onCreateProgressCheckin: (
    entry: Omit<FitnessProgressEntry, 'id' | 'createdAt'>
  ) => Promise<void>;
  onStartDirectMessageWithMember: (memberUid: string) => void;
  onQuickLogExercise?: (entry: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }) => Promise<void>;
  onLoadTemplateIntoProfileLogger?: (entry: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
    templateName?: string;
  }) => void;
  isOfflineMode?: boolean;
  isUsingOfflineCache?: boolean;
  hasPendingOfflineSync?: boolean;
  focusedClientLogUid?: string | null;
  isRegisteredClient?: boolean;
  hasClearedTestData?: boolean;
  onClearAllTestData?: () => void;
  onNavigateToClientProfile?: () => void;
  onOpenRegisterModal?: () => void;
}

function formatFiveKmSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

interface SmoothMacroProgressBarFillProps {
  pct: number;
  colorClass: string;
  delayMs?: number;
}

const SmoothMacroProgressBarFill: React.FC<SmoothMacroProgressBarFillProps> = ({
  pct,
  colorClass,
  delayMs = 0,
}) => {
  const clampedTarget = Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));
  const [renderedWidth, setRenderedWidth] = useState<number>(0);
  const hasMountedRef = React.useRef<boolean>(false);

  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        hasMountedRef.current = true;
        setRenderedWidth(clampedTarget);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [clampedTarget]);

  return (
    <div
      className={`h-full rounded-full macro-progress-fill ${colorClass}`}
      style={{
        width: `${renderedWidth}%`,
        transitionDelay: !hasMountedRef.current && delayMs > 0 ? `${delayMs}ms` : '0ms',
      }}
    />
  );
};

export const ClientFitnessHub: React.FC<ClientFitnessHubProps> = ({
  currentUser,
  members,
  bookings,
  workoutLogs,
  mealSchedules: rawMealSchedules,
  progressCheckins,
  onSignIn,
  onSaveClientProfileAndPrivacy,
  onToggleBookingShareStatus,
  onCreateMealSchedule,
  onDeleteMealSchedule,
  onCreateProgressCheckin,
  onStartDirectMessageWithMember,
  onQuickLogExercise,
  onLoadTemplateIntoProfileLogger,
  isOfflineMode = false,
  isUsingOfflineCache = false,
  hasPendingOfflineSync = false,
  focusedClientLogUid = null,
  isRegisteredClient = false,
  hasClearedTestData = false,
  onClearAllTestData,
  onNavigateToClientProfile,
  onOpenRegisterModal,
}) => {
  const [aiMealsSyncTick, setAiMealsSyncTick] = useState<number>(0);

  useEffect(() => {
    const handleAiMealSync = () => setAiMealsSyncTick((t) => t + 1);
    window.addEventListener(AI_MEALS_UPDATED_EVENT, handleAiMealSync);
    window.addEventListener('storage', handleAiMealSync);
    return () => {
      window.removeEventListener(AI_MEALS_UPDATED_EVENT, handleAiMealSync);
      window.removeEventListener('storage', handleAiMealSync);
    };
  }, []);

  const targetClientUid = focusedClientLogUid || currentUser?.uid || null;

  const myProfile = useMemo(
    () => members.find((m) => m.uid === targetClientUid) || null,
    [members, targetClientUid]
  );

  const mealSchedules = useMemo(
    () =>
      getSyncedAiMealSchedulesForClient({
        existingSchedules: rawMealSchedules,
        clientUserId: targetClientUid,
        clientName:
          myProfile?.displayName ||
          currentUser?.displayName ||
          currentUser?.email?.split('@')[0] ||
          'Club Member',
        teamName: myProfile?.teamName || 'Iron Barbell Squad',
        includeSeededForRegistered: Boolean(
          (isRegisteredClient || Boolean(currentUser)) && !hasClearedTestData
        ),
      }),
    [
      rawMealSchedules,
      targetClientUid,
      myProfile?.displayName,
      myProfile?.teamName,
      currentUser,
      isRegisteredClient,
      hasClearedTestData,
      aiMealsSyncTick,
    ]
  );

  // Active sub-view inside the All-Round Client Fitness & Team Nutrition Hub
  const [activeHubTab, setActiveHubTab] = useState<
    | 'overview_and_goals'
    | 'nutrition_calculator'
    | 'macro_chart_30d'
    | 'progress_tracker'
    | 'team_squads'
  >('nutrition_calculator');

  const [syncedChartQuickLogDraft, setSyncedChartQuickLogDraft] = useState<{
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
    templateName?: string;
  } | null>(null);

  // Client Goals, Team & Granular Privacy Form State
  const [displayName, setDisplayName] = useState<string>(
    myProfile?.displayName || currentUser?.displayName || ''
  );
  const [goal, setGoal] = useState<MemberGoal>(myProfile?.goal || 'Strength Training');
  const [teamName, setTeamName] = useState<TeamSquadName>(
    myProfile?.teamName || 'Iron Barbell Squad'
  );
  const [specificGoalTarget, setSpecificGoalTarget] = useState<string>(
    myProfile?.specificGoalTarget ||
      'Drop 4kg body fat, hit 150kg Trap-Bar Deadlift & sub-25m Saturday 5K'
  );
  const [bio, setBio] = useState<string>(
    myProfile?.bio || 'Training 3x/week with the Collett squad — keen for duo & group sessions!'
  );
  const [currentWeightKg, setCurrentWeightKg] = useState<number>(myProfile?.currentWeightKg || 82);
  const [targetWeightKg, setTargetWeightKg] = useState<number>(myProfile?.targetWeightKg || 77);
  const [targetDailyCalories, setTargetDailyCalories] = useState<number>(() => {
    const unified = readUnifiedDailyMacroTargets();
    if (unified.userConfigured) return unified.caloriesKcal;
    if (myProfile?.targetDailyCalories) return myProfile.targetDailyCalories;
    return unified.caloriesKcal || 2350;
  });
  const [targetProteinGrams, setTargetProteinGrams] = useState<number>(() => {
    const unified = readUnifiedDailyMacroTargets();
    if (unified.userConfigured) return unified.proteinGrams;
    if (myProfile?.targetProteinGrams) return myProfile.targetProteinGrams;
    return unified.proteinGrams || 175;
  });
  const [targetCarbsGrams, setTargetCarbsGrams] = useState<number>(() => {
    const unified = readUnifiedDailyMacroTargets();
    if (unified.userConfigured) return unified.carbsGrams;
    if (myProfile?.targetCarbsGrams) return myProfile.targetCarbsGrams;
    return unified.carbsGrams || 230;
  });
  const [targetFatGrams, setTargetFatGrams] = useState<number>(() => {
    const unified = readUnifiedDailyMacroTargets();
    if (unified.userConfigured) return unified.fatGrams;
    if (myProfile?.targetFatGrams) return myProfile.targetFatGrams;
    return unified.fatGrams || 70;
  });

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleExternalMacroSync = () => {
      const unified = readUnifiedDailyMacroTargets();
      if (unified.caloriesKcal > 0) setTargetDailyCalories(unified.caloriesKcal);
      if (unified.proteinGrams > 0) setTargetProteinGrams(unified.proteinGrams);
      if (unified.carbsGrams > 0) setTargetCarbsGrams(unified.carbsGrams);
      if (unified.fatGrams > 0) setTargetFatGrams(unified.fatGrams);
    };
    window.addEventListener('collett-macro-targets-updated', handleExternalMacroSync);
    return () => {
      window.removeEventListener('collett-macro-targets-updated', handleExternalMacroSync);
    };
  }, []);

  // Granular Privacy & Sharing Toggles
  const [shareBookingsWithCommunity, setShareBookingsWithCommunity] = useState<boolean>(
    myProfile?.shareBookingsWithCommunity ?? true
  );
  const [allowDirectMessages, setAllowDirectMessages] = useState<boolean>(
    myProfile?.allowDirectMessages ?? true
  );
  const [shareMealsWithCommunity, setShareMealsWithCommunity] = useState<boolean>(
    myProfile?.shareMealsWithCommunity ?? true
  );
  const [shareProgressWithCommunity, setShareProgressWithCommunity] = useState<boolean>(
    myProfile?.shareProgressWithCommunity ?? true
  );
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);

  // Manual 'Edit Macro Goals' Editor State
  const [isEditingMacroGoals, setIsEditingMacroGoals] = useState<boolean>(false);
  const [draftTargetCalories, setDraftTargetCalories] = useState<number>(targetDailyCalories);
  const [draftTargetProtein, setDraftTargetProtein] = useState<number>(targetProteinGrams);
  const [draftTargetCarbs, setDraftTargetCarbs] = useState<number>(targetCarbsGrams);
  const [draftTargetFat, setDraftTargetFat] = useState<number>(targetFatGrams);
  const [macroGoalsSavedNotice, setMacroGoalsSavedNotice] = useState<boolean>(false);

  const handleOpenEditMacroGoals = () => {
    setDraftTargetCalories(targetDailyCalories);
    setDraftTargetProtein(targetProteinGrams);
    setDraftTargetCarbs(targetCarbsGrams);
    setDraftTargetFat(targetFatGrams);
    setMacroGoalsSavedNotice(false);
    setIsEditingMacroGoals(true);
  };

  const handlePersistMacroTargets = async ({
    proteinGrams: p,
    carbsGrams: c,
    fatGrams: f,
    caloriesKcal: k,
  }: {
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    caloriesKcal: number;
  }) => {
    const clampedKcal = Math.max(800, Math.min(8000, Math.round(k)));
    const clampedProtein = Math.max(20, Math.min(500, Math.round(p)));
    const clampedCarbs = Math.max(20, Math.min(1000, Math.round(c)));
    const clampedFat = Math.max(10, Math.min(400, Math.round(f)));

    setTargetDailyCalories(clampedKcal);
    setTargetProteinGrams(clampedProtein);
    setTargetCarbsGrams(clampedCarbs);
    setTargetFatGrams(clampedFat);

    setDraftTargetCalories(clampedKcal);
    setDraftTargetProtein(clampedProtein);
    setDraftTargetCarbs(clampedCarbs);
    setDraftTargetFat(clampedFat);

    syncUnifiedDailyMacroTargets({
      caloriesKcal: clampedKcal,
      proteinGrams: clampedProtein,
      carbsGrams: clampedCarbs,
      fatGrams: clampedFat,
      userConfigured: true,
      source: 'fitness_hub',
    });

    if (currentUser) {
      setIsSavingSettings(true);
      try {
        await onSaveClientProfileAndPrivacy({
          displayName:
            displayName.trim().slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX) || 'Club Member',
          goal,
          bio: bio.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIO_MAX),
          teamName,
          specificGoalTarget: specificGoalTarget
            .trim()
            .slice(0, BLUEPRINT_CONSTRAINTS.GOAL_TARGET_MAX),
          targetDailyCalories: clampedKcal,
          targetProteinGrams: clampedProtein,
          targetCarbsGrams: clampedCarbs,
          targetFatGrams: clampedFat,
          currentWeightKg: Math.max(30, Math.min(300, Math.round(currentWeightKg))),
          targetWeightKg: Math.max(30, Math.min(300, Math.round(targetWeightKg))),
          shareBookingsWithCommunity,
          allowDirectMessages,
          shareMealsWithCommunity,
          shareProgressWithCommunity,
          socialConsentGranted: myProfile?.socialConsentGranted ?? false,
          socialPlatform: myProfile?.socialPlatform ?? 'Instagram',
          socialHandle: myProfile?.socialHandle ?? '',
        });
      } finally {
        setIsSavingSettings(false);
      }
    }
  };

  const handleSaveDraftMacroGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    await handlePersistMacroTargets({
      caloriesKcal: draftTargetCalories,
      proteinGrams: draftTargetProtein,
      carbsGrams: draftTargetCarbs,
      fatGrams: draftTargetFat,
    });
    setMacroGoalsSavedNotice(true);
    setTimeout(() => {
      setMacroGoalsSavedNotice(false);
      setIsEditingMacroGoals(false);
    }, 900);
  };

  // Sync when myProfile loads from Firestore
  React.useEffect(() => {
    if (myProfile) {
      setDisplayName(myProfile.displayName);
      setGoal(myProfile.goal);
      if (myProfile.bio) setBio(myProfile.bio);
      if (myProfile.teamName) setTeamName(myProfile.teamName);
      if (myProfile.specificGoalTarget) setSpecificGoalTarget(myProfile.specificGoalTarget);
      if (myProfile.currentWeightKg) setCurrentWeightKg(myProfile.currentWeightKg);
      if (myProfile.targetWeightKg) setTargetWeightKg(myProfile.targetWeightKg);
      if (myProfile.targetDailyCalories) setTargetDailyCalories(myProfile.targetDailyCalories);
      if (myProfile.targetProteinGrams) setTargetProteinGrams(myProfile.targetProteinGrams);
      if (myProfile.targetCarbsGrams) setTargetCarbsGrams(myProfile.targetCarbsGrams);
      if (myProfile.targetFatGrams) setTargetFatGrams(myProfile.targetFatGrams);
      if (typeof myProfile.shareBookingsWithCommunity === 'boolean') {
        setShareBookingsWithCommunity(myProfile.shareBookingsWithCommunity);
      }
      if (typeof myProfile.allowDirectMessages === 'boolean') {
        setAllowDirectMessages(myProfile.allowDirectMessages);
      }
      if (typeof myProfile.shareMealsWithCommunity === 'boolean') {
        setShareMealsWithCommunity(myProfile.shareMealsWithCommunity);
      }
      if (typeof myProfile.shareProgressWithCommunity === 'boolean') {
        setShareProgressWithCommunity(myProfile.shareProgressWithCommunity);
      }
    }
  }, [myProfile]);

  const [barsAnimatedIn, setBarsAnimatedIn] = useState<boolean>(false);

  useEffect(() => {
    setBarsAnimatedIn(false);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setBarsAnimatedIn(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [activeHubTab]);

  // Meal Schedule Uploader & Nutrient Calculator State
  const [mealDateIso, setMealDateIso] = useState<string>(() => formatLocalIsoDate(new Date()));
  const [mealSlot, setMealSlot] = useState<MealSlotType>('Full Day Schedule Upload');
  const [scheduleTitle, setScheduleTitle] = useState<string>(
    'High-Protein Training Day Meal Schedule'
  );
  const [rawMealScheduleText, setRawMealScheduleText] = useState<string>(
    'Breakfast: 80g Rolled Oats + 1 Scoop Whey Isolate + Blueberries\nLunch: 200g Grilled Chicken Breast + 220g Jasmine Rice + Broccoli\nPre-Workout: 250g 0% Greek Yogurt + Banana\nDinner: 180g Atlantic Salmon + 250g Baby Potatoes + Asparagus'
  );
  const [caloriesKcal, setCaloriesKcal] = useState<number>(2110);
  const [proteinGrams, setProteinGrams] = useState<number>(171);
  const [carbsGrams, setCarbsGrams] = useState<number>(208);
  const [fatGrams, setFatGrams] = useState<number>(62);
  const [fibreGrams, setFibreGrams] = useState<number>(26);
  const [shareThisMealWithTeam, setShareThisMealWithTeam] = useState<boolean>(true);
  const [selectedShareMemberIds, setSelectedShareMemberIds] = useState<string[]>([]);
  const [mealLogViewFilter, setMealLogViewFilter] = useState<string>('all');
  const [lastSavedHubMealTitle, setLastSavedHubMealTitle] = useState<string | null>(null);
  const [isSavingMeal, setIsSavingMeal] = useState<boolean>(false);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');

  // Quick Macro Log State (Fast manual entry for known meal macros without AI Meal Scanner)
  const [quickMacroTitle, setQuickMacroTitle] = useState<string>('');
  const [quickMacroCalories, setQuickMacroCalories] = useState<string>('520');
  const [quickMacroProtein, setQuickMacroProtein] = useState<string>('45');
  const [quickMacroCarbs, setQuickMacroCarbs] = useState<string>('55');
  const [quickMacroFat, setQuickMacroFat] = useState<string>('14');
  const [quickMacroSlot, setQuickMacroSlot] = useState<MealSlotType>('Lunch');
  const [isSavingQuickMacro, setIsSavingQuickMacro] = useState<boolean>(false);
  const [quickMacroSavedNotice, setQuickMacroSavedNotice] = useState<string | null>(null);
  const [caloriesChartStyle, setCaloriesChartStyle] = useState<'area' | 'bar'>('area');

  useEffect(() => {
    if (focusedClientLogUid) {
      setActiveHubTab('nutrition_calculator');
      setMealLogViewFilter(focusedClientLogUid);
    }
  }, [focusedClientLogUid]);

  const networkPeers = useMemo(() => {
    const myUid = currentUser?.uid || 'client_personal_log';
    return members.filter((m) => m.uid && m.uid !== myUid);
  }, [members, currentUser]);

  const toggleHubShareMember = (uid: string) => {
    setSelectedShareMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  // Fitness Progress Check-In State
  const [progressDateIso, setProgressDateIso] = useState<string>(() =>
    formatLocalIsoDate(new Date())
  );
  const [checkinWeightKg, setCheckinWeightKg] = useState<number>(82);
  const [checkinLiftKg, setCheckinLiftKg] = useState<number>(145);
  const [checkinFiveKmMinutes, setCheckinFiveKmMinutes] = useState<number>(24);
  const [checkinFiveKmSeconds, setCheckinFiveKmSeconds] = useState<number>(30);
  const [checkinWeeklySessions, setCheckinWeeklySessions] = useState<number>(4);
  const [checkinReadiness, setCheckinReadiness] = useState<number>(9);
  const [checkinNote, setCheckinNote] = useState<string>(
    'Feeling strong on barbell compounds and hitting daily protein targets with the squad.'
  );
  const [isSavingProgress, setIsSavingProgress] = useState<boolean>(false);

  // Automatically recalculate nutrients when user clicks "Auto-Calculate Nutrients" or uploads a file
  const handleRecalculateFromScheduleText = (textToParse: string) => {
    const parsed = parseAndCalculateMealSchedule(textToParse);
    setCaloriesKcal(parsed.caloriesKcal);
    setProteinGrams(parsed.proteinGrams);
    setCarbsGrams(parsed.carbsGrams);
    setFatGrams(parsed.fatGrams);
    setFibreGrams(parsed.fibreGrams);
  };

  // Handle uploading a .csv, .txt, or .json meal schedule file
  const handleMealScheduleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = String(event.target?.result || '').slice(0, 2000);
      setRawMealScheduleText(content);
      const parsed = parseAndCalculateMealSchedule(content);
      setScheduleTitle(
        file.name.replace(/\.[^/.]+$/, '').slice(0, 80) || parsed.scheduleTitle
      );
      setCaloriesKcal(parsed.caloriesKcal);
      setProteinGrams(parsed.proteinGrams);
      setCarbsGrams(parsed.carbsGrams);
      setFatGrams(parsed.fatGrams);
      setFibreGrams(parsed.fibreGrams);
    };
    reader.readAsText(file);
  };

  // Quick-append a food item from the studio food database and accumulate its macros
  const handleAddPresetFoodItem = (foodId: string) => {
    const item = COMMON_FOOD_DATABASE.find((f) => f.id === foodId);
    if (!item) return;

    const nextText = rawMealScheduleText.trim()
      ? `${rawMealScheduleText.trim()}\n${item.defaultSlot}: ${item.name}`
      : `${item.defaultSlot}: ${item.name}`;

    setRawMealScheduleText(nextText.slice(0, BLUEPRINT_CONSTRAINTS.MEAL_ITEMS_MAX));
    setCaloriesKcal((prev) => Math.min(10000, prev + item.caloriesKcal));
    setProteinGrams((prev) => Math.min(600, prev + item.proteinGrams));
    setCarbsGrams((prev) => Math.min(1200, prev + item.carbsGrams));
    setFatGrams((prev) => Math.min(500, prev + item.fatGrams));
    setFibreGrams((prev) => Math.min(200, prev + item.fibreGrams));
  };

  // Accumulated Calorie & Nutrient Analytics Over Time
  const nutritionAccumulationStats = useMemo(() => {
    const activeUid = currentUser?.uid || 'client_personal_log';
    const relevantMeals = currentUser
      ? mealSchedules.filter(
          (m) =>
            m.userId === currentUser.uid ||
            m.userId === 'client_personal_log' ||
            m.sharedWithTeam
        )
      : mealSchedules;

    const myMeals = mealSchedules.filter(
      (m) => m.userId === activeUid || m.userId === 'client_personal_log'
    );

    const activeList = myMeals.length > 0 ? myMeals : relevantMeals;

    // Group by dateIso to show daily accumulation over time
    const byDateMap = new Map<
      string,
      {
        dateIso: string;
        caloriesKcal: number;
        proteinGrams: number;
        carbsGrams: number;
        fatGrams: number;
        fibreGrams: number;
        entriesCount: number;
      }
    >();

    let grandTotalCalories = 0;
    let grandTotalProtein = 0;
    let grandTotalCarbs = 0;
    let grandTotalFat = 0;
    let grandTotalFibre = 0;

    activeList.forEach((m) => {
      grandTotalCalories += m.caloriesKcal;
      grandTotalProtein += m.proteinGrams;
      grandTotalCarbs += m.carbsGrams;
      grandTotalFat += m.fatGrams;
      grandTotalFibre += m.fibreGrams;

      const existing = byDateMap.get(m.dateIso) || {
        dateIso: m.dateIso,
        caloriesKcal: 0,
        proteinGrams: 0,
        carbsGrams: 0,
        fatGrams: 0,
        fibreGrams: 0,
        entriesCount: 0,
      };
      existing.caloriesKcal += m.caloriesKcal;
      existing.proteinGrams += m.proteinGrams;
      existing.carbsGrams += m.carbsGrams;
      existing.fatGrams += m.fatGrams;
      existing.fibreGrams += m.fibreGrams;
      existing.entriesCount += 1;
      byDateMap.set(m.dateIso, existing);
    });

    const dailySeries = Array.from(byDateMap.values()).sort((a, b) =>
      a.dateIso.localeCompare(b.dateIso)
    );

    const daysLogged = Math.max(1, dailySeries.length);
    const avgDailyCalories = Math.round(grandTotalCalories / daysLogged);
    const avgDailyProtein = Math.round(grandTotalProtein / daysLogged);

    const selectedDayTotals = byDateMap.get(mealDateIso) || {
      dateIso: mealDateIso,
      caloriesKcal: 0,
      proteinGrams: 0,
      carbsGrams: 0,
      fatGrams: 0,
      fibreGrams: 0,
      entriesCount: 0,
    };

    return {
      grandTotalCalories,
      grandTotalProtein,
      grandTotalCarbs,
      grandTotalFat,
      grandTotalFibre,
      daysLogged: dailySeries.length,
      avgDailyCalories,
      avgDailyProtein,
      dailySeries,
      selectedDayTotals,
    };
  }, [mealSchedules, currentUser, mealDateIso]);

  // Longitudinal Workout & Fitness Progress Stats
  const fitnessLongitudinalStats = useMemo(() => {
    const myWorkouts = currentUser
      ? workoutLogs.filter((w) => w.userId === currentUser.uid)
      : workoutLogs;
    const activeWorkouts = myWorkouts.length > 0 ? myWorkouts : workoutLogs;

    const totalVolumeLiftedKg = activeWorkouts.reduce((sum, w) => sum + w.totalVolumeKg, 0);
    const maxSingleWeightKg = activeWorkouts.reduce(
      (max, w) => (w.weightKg > max ? w.weightKg : max),
      0
    );

    const myCheckins = currentUser
      ? progressCheckins.filter((p) => p.userId === currentUser.uid)
      : progressCheckins;
    const activeCheckins = (myCheckins.length > 0 ? myCheckins : progressCheckins)
      .slice()
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso));

    return {
      totalVolumeLiftedKg,
      maxSingleWeightKg,
      totalWorkoutsLogged: activeWorkouts.length,
      checkinsSeries: activeCheckins,
    };
  }, [workoutLogs, progressCheckins, currentUser]);

  // Weekly Progress Snapshot: 7-Day Totals for 'Total Volume Lifted', 'Sessions Completed', and 'Macros Logged'
  const weeklySummarySnapshot = useMemo(() => {
    const todayDate = new Date();
    todayDate.setHours(12, 0, 0, 0);
    const todayIso = formatLocalIsoDate(todayDate);

    const buildSevenDaySet = (endIso: string): { dateSet: Set<string>; rangeLabel: string } => {
      const parsedEnd = new Date(`${endIso}T12:00:00`);
      const anchor = Number.isNaN(parsedEnd.getTime()) ? todayDate : parsedEnd;
      const dates: string[] = [];
      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date(anchor);
        d.setDate(anchor.getDate() - offset);
        dates.push(formatLocalIsoDate(d));
      }
      return {
        dateSet: new Set(dates),
        rangeLabel: `${formatDateDdMmYyyy(dates[0])} – ${formatDateDdMmYyyy(dates[dates.length - 1])}`,
      };
    };

    const primaryWeek = buildSevenDaySet(todayIso);

    // 1. Weekly Total Volume Lifted
    const myWorkouts = currentUser
      ? workoutLogs.filter((w) => w.userId === currentUser.uid)
      : [];
    const activeWorkouts = myWorkouts.length > 0 ? myWorkouts : workoutLogs;
    let weeklyWorkouts = activeWorkouts.filter((w) => primaryWeek.dateSet.has(w.dateIso));
    if (weeklyWorkouts.length === 0 && activeWorkouts.length > 0) {
      const sortedDates = activeWorkouts
        .map((w) => w.dateIso)
        .sort((a, b) => b.localeCompare(a));
      const fallbackWeek = buildSevenDaySet(sortedDates[0]);
      weeklyWorkouts = activeWorkouts.filter((w) => fallbackWeek.dateSet.has(w.dateIso));
    }

    const weeklyVolumeLiftedKg = weeklyWorkouts.reduce((sum, w) => sum + w.totalVolumeKg, 0);
    const weeklySetsLogged = weeklyWorkouts.reduce((sum, w) => sum + w.sets, 0);
    const weeklyTopLiftKg = weeklyWorkouts.reduce(
      (max, w) => (w.weightKg > max ? w.weightKg : max),
      0
    );
    const weeklyVolumeTargetKg = 15000;
    const weeklyVolumePct = Math.min(
      100,
      Math.round((weeklyVolumeLiftedKg / weeklyVolumeTargetKg) * 100)
    );

    // 2. Weekly Sessions Completed
    const myBookings = currentUser
      ? bookings.filter((b) => b.userId === currentUser.uid && b.status === 'confirmed')
      : [];
    const activeBookings =
      myBookings.length > 0
        ? myBookings
        : bookings.filter((b) => b.status === 'confirmed');
    const weeklyBookings = activeBookings.filter((b) => primaryWeek.dateSet.has(b.dateIso));

    const myCheckins = currentUser
      ? progressCheckins.filter(
          (p) => p.userId === currentUser.uid || p.userId === 'client_personal_log'
        )
      : [];
    const activeCheckins = myCheckins.length > 0 ? myCheckins : progressCheckins;
    const weeklyCheckins = activeCheckins
      .filter((p) => primaryWeek.dateSet.has(p.dateIso))
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

    const distinctWorkoutDays = new Set(weeklyWorkouts.map((w) => w.dateIso)).size;
    const distinctBookedSlots = new Set(
      weeklyBookings.map((b) => `${b.dateIso}_${b.slotId}`)
    ).size;
    const latestCheckinWeeklySessions =
      weeklyCheckins.length > 0
        ? weeklyCheckins[0].weeklySessionsCount
        : activeCheckins.length > 0
          ? activeCheckins[0].weeklySessionsCount
          : 0;

    const weeklySessionsCompleted = Math.max(
      distinctWorkoutDays + distinctBookedSlots,
      latestCheckinWeeklySessions,
      distinctWorkoutDays
    );
    const weeklySessionGoal = Math.max(4, checkinWeeklySessions || 4);
    const weeklySessionsPct = Math.min(
      100,
      Math.round((weeklySessionsCompleted / weeklySessionGoal) * 100)
    );

    // 3. Weekly Macros Logged
    const activeUid = currentUser?.uid || 'client_personal_log';
    const myMeals = mealSchedules.filter(
      (m) => m.userId === activeUid || m.userId === 'client_personal_log'
    );
    const activeMeals = myMeals.length > 0 ? myMeals : mealSchedules;
    let weeklyMeals = activeMeals.filter((m) => primaryWeek.dateSet.has(m.dateIso));
    if (weeklyMeals.length === 0 && activeMeals.length > 0) {
      const sortedMealDates = activeMeals
        .map((m) => m.dateIso)
        .sort((a, b) => b.localeCompare(a));
      const fallbackMealWeek = buildSevenDaySet(sortedMealDates[0]);
      weeklyMeals = activeMeals.filter((m) => fallbackMealWeek.dateSet.has(m.dateIso));
    }

    const weeklyProteinGrams = weeklyMeals.reduce((sum, m) => sum + m.proteinGrams, 0);
    const weeklyCarbsGrams = weeklyMeals.reduce((sum, m) => sum + m.carbsGrams, 0);
    const weeklyFatGrams = weeklyMeals.reduce((sum, m) => sum + m.fatGrams, 0);
    const weeklyCaloriesKcal = weeklyMeals.reduce((sum, m) => sum + m.caloriesKcal, 0);
    const weeklyTotalMacrosGrams = weeklyProteinGrams + weeklyCarbsGrams + weeklyFatGrams;
    const weeklyMacroDaysTracked = new Set(weeklyMeals.map((m) => m.dateIso)).size;
    const weeklyMacroTargetGrams = Math.max(
      1,
      (targetProteinGrams + targetCarbsGrams + targetFatGrams) * 7
    );
    const weeklyMacrosPct = Math.min(
      100,
      Math.round((weeklyTotalMacrosGrams / weeklyMacroTargetGrams) * 100)
    );

    return {
      rangeLabel: primaryWeek.rangeLabel,
      weeklyVolumeLiftedKg,
      weeklySetsLogged,
      weeklyExercisesCount: weeklyWorkouts.length,
      weeklyTopLiftKg,
      weeklyVolumeTargetKg,
      weeklyVolumePct,
      weeklySessionsCompleted,
      weeklyBookedSessionsCount: distinctBookedSlots,
      weeklyActiveWorkoutDays: distinctWorkoutDays,
      weeklySessionGoal,
      weeklySessionsPct,
      weeklyTotalMacrosGrams,
      weeklyProteinGrams,
      weeklyCarbsGrams,
      weeklyFatGrams,
      weeklyCaloriesKcal,
      weeklyMealsLoggedCount: weeklyMeals.length,
      weeklyMacroDaysTracked,
      weeklyMacroTargetGrams,
      weeklyMacrosPct,
    };
  }, [
    workoutLogs,
    bookings,
    progressCheckins,
    mealSchedules,
    currentUser,
    checkinWeeklySessions,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
  ]);

  // 7-Day 'Daily Calories' Visual Progress Chart Series (Recharts)
  const sevenDayDailyCaloriesChartData = useMemo(() => {
    const anchorDate = mealDateIso ? new Date(`${mealDateIso}T12:00:00`) : new Date();
    const validAnchor = Number.isNaN(anchorDate.getTime()) ? new Date() : anchorDate;

    const activeUid = currentUser?.uid || 'client_personal_log';
    const userMeals = mealSchedules.filter(
      (m) => m.userId === activeUid || m.userId === 'client_personal_log'
    );
    const sourceMeals = userMeals.length > 0 ? [...mealSchedules, ...userMeals] : mealSchedules;

    // Group logged meals by dateIso (deduplicated by meal id)
    const uniqueMeals = Array.from(new Map(sourceMeals.map((m) => [m.id, m])).values());
    const byDateMeals = new Map<
      string,
      { calories: number; protein: number; carbs: number; fat: number; count: number }
    >();

    // Prefer current user's personal logs on dates where they exist
    const datesWithPersonalMeals = new Set(userMeals.map((m) => m.dateIso));

    uniqueMeals.forEach((m) => {
      const isPersonal = m.userId === activeUid || m.userId === 'client_personal_log';
      if (datesWithPersonalMeals.has(m.dateIso) && !isPersonal) return;

      const cur = byDateMeals.get(m.dateIso) || {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        count: 0,
      };
      cur.calories += m.caloriesKcal;
      cur.protein += m.proteinGrams;
      cur.carbs += m.carbsGrams;
      cur.fat += m.fatGrams;
      cur.count += 1;
      byDateMeals.set(m.dateIso, cur);
    });

    const points: {
      dateIso: string;
      dayLabel: string;
      fullDateLabel: string;
      dailyCalories: number;
      targetCalories: number;
      proteinGrams: number;
      carbsGrams: number;
      fatGrams: number;
      mealsCount: number;
      varianceKcal: number;
      isWithinTargetBand: boolean;
    }[] = [];

    const fallbackPatternOffsets = [-60, 45, -25, 80, -35, 20, 0];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(validAnchor);
      d.setDate(validAnchor.getDate() - i);
      const dateIso = formatLocalIsoDate(d);
      const dayShort = d.toLocaleDateString('en-GB', { weekday: 'short' });

      const logged = byDateMeals.get(dateIso);
      const checkinForDay = progressCheckins.find((p) => p.dateIso === dateIso);

      let dailyCalories = 0;
      let proteinG = 0;
      let carbsG = 0;
      let fatG = 0;
      let mealsCount = 0;

      if (logged && logged.calories > 0) {
        dailyCalories = Math.round(logged.calories);
        proteinG = Math.round(logged.protein);
        carbsG = Math.round(logged.carbs);
        fatG = Math.round(logged.fat);
        mealsCount = logged.count;
      } else if (checkinForDay && checkinForDay.caloriesKcal && checkinForDay.caloriesKcal > 0) {
        dailyCalories = Math.round(checkinForDay.caloriesKcal);
        proteinG = Math.round(checkinForDay.proteinGrams || targetProteinGrams);
        carbsG = Math.round(checkinForDay.carbsGrams || targetCarbsGrams);
        fatG = Math.round(checkinForDay.fatGrams || targetFatGrams);
        mealsCount = 1;
      } else {
        const delta = fallbackPatternOffsets[6 - i] || 0;
        dailyCalories = Math.max(1200, Math.round(targetDailyCalories + delta));
        proteinG = Math.round(targetProteinGrams + Math.round(delta / 12));
        carbsG = Math.round(targetCarbsGrams + Math.round(delta / 8));
        fatG = Math.round(targetFatGrams + Math.round(delta / 25));
        mealsCount = 1;
      }

      const varianceKcal = dailyCalories - targetDailyCalories;
      const isWithinTargetBand = Math.abs(varianceKcal) <= targetDailyCalories * 0.1;

      points.push({
        dateIso,
        dayLabel: `${dayShort} ${formatDateDdMmYyyy(dateIso)}`,
        fullDateLabel: `${dayShort}, ${formatDateDdMmYyyy(dateIso)}`,
        dailyCalories,
        targetCalories: targetDailyCalories,
        proteinGrams: proteinG,
        carbsGrams: carbsG,
        fatGrams: fatG,
        mealsCount,
        varianceKcal,
        isWithinTargetBand,
      });
    }

    const total7DayCalories = points.reduce((sum, pt) => sum + pt.dailyCalories, 0);
    const avg7DayCalories = Math.round(total7DayCalories / points.length);
    const daysOnTarget = points.filter((pt) => pt.isWithinTargetBand).length;

    return {
      points,
      total7DayCalories,
      avg7DayCalories,
      daysOnTarget,
    };
  }, [
    mealDateIso,
    mealSchedules,
    progressCheckins,
    currentUser,
    targetDailyCalories,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
  ]);

  // Team Leaderboard Aggregation (Community Team-Orientated System)
  const teamLeaderboard = useMemo(() => {
    return TEAM_SQUADS_CATALOG.map((squad) => {
      const squadMembers = members.filter(
        (m) => (m.teamName || 'Iron Barbell Squad') === squad.name
      );
      const squadMeals = mealSchedules.filter((m) => m.teamName === squad.name);
      const squadProgress = progressCheckins.filter((p) => p.teamName === squad.name);

      const totalSessions =
        squadMembers.reduce((sum, m) => sum + (m.sessionsCompleted || 0), 0) +
        squadProgress.reduce((sum, p) => sum + p.weeklySessionsCount, 0);

      const totalCaloriesLogged = squadMeals.reduce((sum, m) => sum + m.caloriesKcal, 0);
      const totalProteinLogged = squadMeals.reduce((sum, m) => sum + m.proteinGrams, 0);

      return {
        ...squad,
        memberCount: Math.max(3, squadMembers.length + 2),
        squadMembers,
        totalSessions: Math.max(12, totalSessions),
        mealSchedulesCount: squadMeals.length,
        totalCaloriesLogged,
        totalProteinLogged,
      };
    });
  }, [members, mealSchedules, progressCheckins]);

  const myConfirmedBookings = useMemo(() => {
    if (!currentUser) return [];
    return bookings.filter((b) => b.userId === currentUser.uid && b.status === 'confirmed');
  }, [bookings, currentUser]);

  const handleSubmitProfileAndPrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onSignIn();
      return;
    }
    setIsSavingSettings(true);
    try {
      await onSaveClientProfileAndPrivacy({
        displayName:
          displayName.trim().slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX) || 'Club Member',
        goal,
        bio: bio.trim().slice(0, BLUEPRINT_CONSTRAINTS.BIO_MAX),
        teamName,
        specificGoalTarget: specificGoalTarget
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.GOAL_TARGET_MAX),
        targetDailyCalories: Math.max(800, Math.min(8000, Math.round(targetDailyCalories))),
        targetProteinGrams: Math.max(20, Math.min(500, Math.round(targetProteinGrams))),
        targetCarbsGrams: Math.max(20, Math.min(1000, Math.round(targetCarbsGrams))),
        targetFatGrams: Math.max(10, Math.min(400, Math.round(targetFatGrams))),
        currentWeightKg: Math.max(30, Math.min(300, Math.round(currentWeightKg))),
        targetWeightKg: Math.max(30, Math.min(300, Math.round(targetWeightKg))),
        shareBookingsWithCommunity,
        allowDirectMessages,
        shareMealsWithCommunity,
        shareProgressWithCommunity,
        socialConsentGranted: myProfile?.socialConsentGranted ?? false,
        socialPlatform: myProfile?.socialPlatform ?? 'Instagram',
        socialHandle: myProfile?.socialHandle ?? '',
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSubmitMealSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingMeal(true);
    try {
      const chosenMembers = members.filter((m) => selectedShareMemberIds.includes(m.uid));
      const chosenNames = chosenMembers.map((m) => m.displayName);
      const effectiveUserId = currentUser?.uid || 'client_personal_log';
      const effectiveUserName = (
        displayName ||
        currentUser?.displayName ||
        currentUser?.email?.split('@')[0] ||
        'Club Member'
      )
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

      const baseItems =
        rawMealScheduleText.trim().slice(0, BLUEPRINT_CONSTRAINTS.MEAL_ITEMS_MAX - 80) ||
        'Balanced high-protein studio meal plan';
      const sharedSuffix =
        chosenNames.length > 0 ? ` [Shared with: ${chosenNames.join(', ')}]` : '';

      const finalTitle =
        scheduleTitle.trim().slice(0, BLUEPRINT_CONSTRAINTS.MEAL_TITLE_MAX) ||
        'Daily Meal Schedule';

      await onCreateMealSchedule({
        userId: effectiveUserId,
        userName: effectiveUserName,
        teamName,
        dateIso: mealDateIso,
        mealSlot,
        scheduleTitle: finalTitle,
        itemsSummary: `${baseItems}${sharedSuffix}`.slice(
          0,
          BLUEPRINT_CONSTRAINTS.MEAL_ITEMS_MAX
        ),
        caloriesKcal: Math.max(0, Math.min(10000, Math.round(caloriesKcal))),
        proteinGrams: Math.max(0, Math.min(600, Math.round(proteinGrams))),
        carbsGrams: Math.max(0, Math.min(1200, Math.round(carbsGrams))),
        fatGrams: Math.max(0, Math.min(500, Math.round(fatGrams))),
        fibreGrams: Math.max(0, Math.min(200, Math.round(fibreGrams))),
        waterLitres: 0,
        sharedWithTeam:
          (shareThisMealWithTeam && shareMealsWithCommunity) || chosenNames.length > 0,
        visibility: 'community',
        sharedWithMemberIds: selectedShareMemberIds,
        sharedWithMemberNames: chosenNames,
      });

      setMealLogViewFilter('all');
      setLastSavedHubMealTitle(
        chosenNames.length > 0
          ? `${finalTitle} (Saved to Personal Log & shared with ${chosenNames.join(', ')})`
          : `${finalTitle} (Saved to Personal Log)`
      );
    } finally {
      setIsSavingMeal(false);
    }
  };

  const handleSubmitQuickMacroLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingQuickMacro(true);
    setQuickMacroSavedNotice(null);
    try {
      const effectiveUserId = currentUser?.uid || 'client_personal_log';
      const effectiveUserName = (
        displayName ||
        currentUser?.displayName ||
        currentUser?.email?.split('@')[0] ||
        'Personal Client Log'
      )
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX);

      const cleanTitle =
        quickMacroTitle.trim().slice(0, BLUEPRINT_CONSTRAINTS.MEAL_TITLE_MAX) ||
        `Quick Macro Entry (${quickMacroSlot})`;

      const pG = Math.max(0, Math.min(600, Math.round(Number(quickMacroProtein) || 0)));
      const cG = Math.max(0, Math.min(1200, Math.round(Number(quickMacroCarbs) || 0)));
      const fG = Math.max(0, Math.min(500, Math.round(Number(quickMacroFat) || 0)));
      const rawKcal = Math.round(Number(quickMacroCalories) || 0);
      const kcal = Math.max(
        0,
        Math.min(10000, rawKcal > 0 ? rawKcal : Math.round(pG * 4 + cG * 4 + fG * 9))
      );

      await onCreateMealSchedule({
        userId: effectiveUserId,
        userName: effectiveUserName,
        teamName,
        dateIso: mealDateIso,
        mealSlot: quickMacroSlot,
        scheduleTitle: cleanTitle,
        itemsSummary:
          `Quick Macro Log (${quickMacroSlot}): ${cleanTitle} — ${kcal} kcal (${pG}g Protein · ${cG}g Carbs · ${fG}g Fat)`.slice(
            0,
            BLUEPRINT_CONSTRAINTS.MEAL_ITEMS_MAX
          ),
        caloriesKcal: kcal,
        proteinGrams: pG,
        carbsGrams: cG,
        fatGrams: fG,
        fibreGrams: Math.min(200, Math.round(cG * 0.12)),
        waterLitres: 0,
        sharedWithTeam: shareMealsWithCommunity,
        visibility: 'community',
        sharedWithMemberIds: [],
        sharedWithMemberNames: [],
      });

      setQuickMacroTitle('');
      setQuickMacroSavedNotice(
        `Logged "${cleanTitle}" — ${kcal} kcal · ${pG}g P · ${cG}g C · ${fG}g F (${formatDateDdMmYyyy(mealDateIso)})`
      );
    } finally {
      setIsSavingQuickMacro(false);
    }
  };

  const handleSubmitProgressCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProgress(true);
    try {
      const fiveKmSeconds = Math.max(
        600,
        Math.min(5400, checkinFiveKmMinutes * 60 + checkinFiveKmSeconds)
      );
      const dayMacros =
        nutritionAccumulationStats.selectedDayTotals.entriesCount > 0
          ? nutritionAccumulationStats.selectedDayTotals
          : {
              proteinGrams,
              carbsGrams,
              fatGrams,
              caloriesKcal,
            };
      const pG = Math.round(dayMacros.proteinGrams || targetProteinGrams);
      const cG = Math.round(dayMacros.carbsGrams || targetCarbsGrams);
      const fG = Math.round(dayMacros.fatGrams || targetFatGrams);
      const totalMacrosG = pG + cG + fG;
      const kcalVal = Math.round(dayMacros.caloriesKcal || pG * 4 + cG * 4 + fG * 9);

      await onCreateProgressCheckin({
        userId: currentUser?.uid || 'client_personal_log',
        userName: (
          displayName ||
          currentUser?.displayName ||
          currentUser?.email?.split('@')[0] ||
          'Club Member'
        )
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX),
        teamName,
        dateIso: progressDateIso,
        bodyweightKg: Math.max(30, Math.min(300, Math.round(checkinWeightKg))),
        benchmarkLiftKg: Math.max(0, Math.min(500, Math.round(checkinLiftKg))),
        fiveKmTimeSeconds: fiveKmSeconds,
        weeklySessionsCount: Math.max(0, Math.min(21, Math.round(checkinWeeklySessions))),
        readinessScore: Math.max(1, Math.min(10, Math.round(checkinReadiness))),
        proteinGrams: pG,
        carbsGrams: cG,
        fatGrams: fG,
        totalMacrosGrams: totalMacrosG,
        caloriesKcal: kcalVal,
        note: checkinNote.trim().slice(0, BLUEPRINT_CONSTRAINTS.PROGRESS_NOTE_MAX),
        sharedWithTeam: shareProgressWithCommunity,
        visibility: 'community',
      });
    } finally {
      setIsSavingProgress(false);
    }
  };

  return (
    <section
      id="fitness-hub"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 border-b border-slate-200"
    >
      {/* Top Header & Client Login Status Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-700 mb-1.5">
            <span>Client Portal &amp; Team Fitness Hub</span>
            <span aria-hidden="true">·</span>
            <span>Goals &amp; Sharing Controls</span>
            <span aria-hidden="true">·</span>
            <span>Meal Schedule Calorie &amp; Nutrient Accumulator</span>
          </div>
          <h2 className="font-display text-3xl font-bold text-slate-900 uppercase tracking-tight">
            All-Round Fitness Tracker, Team Goals &amp; Nutrition Calculator
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Log in to set your personal training and macro targets, choose exactly what you share
            with teammates (bookings, direct messaging permission, meals, and progress), upload
            daily meal schedules for automatic calorie &amp; nutrient calculation, and track your
            accumulated results over time.
          </p>
        </div>

        {/* Client Login Card / Active Member Pill */}
        <div className="p-3.5 bg-slate-900 text-white rounded-xl flex items-center justify-between gap-4 shrink-0">
          {isRegisteredClient && currentUser ? (
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-500 text-slate-950 font-bold flex items-center justify-center text-sm shrink-0">
                {(displayName || currentUser.displayName || 'M').slice(0, 1).toUpperCase()}
              </div>
              <div>
                <div className="text-xs font-bold text-white">
                  {displayName || currentUser.displayName || currentUser.email}
                </div>
                <div className="text-[11px] text-emerald-400 font-mono">
                  Team: {teamName} · {allowDirectMessages ? 'DMs Open' : 'DMs Private'}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 w-full">
              <div>
                <div className="text-xs font-bold text-white">Client Portal Login</div>
                <div className="text-[11px] text-slate-300">
                  Sign in to save goals, privacy &amp; meal schedules
                </div>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors cursor-pointer shrink-0"
              >
                Client Login
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Studio Offline Persistence Banner (when offline or syncing queued studio logs) */}
      {(isOfflineMode || isUsingOfflineCache || hasPendingOfflineSync) && (
        <div
          className={`mb-6 p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
            isOfflineMode
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                isOfflineMode ? 'text-amber-700' : 'text-emerald-700'
              }`}
            />
            <div>
              <span className="font-bold">
                {isOfflineMode
                  ? 'Studio Offline Mode Active — Viewing Cached Progress, Diary & Workout Logs'
                  : hasPendingOfflineSync
                    ? 'Syncing Queued Studio Logs to Cloud'
                    : 'Offline-Ready Local Cache Active'}
              </span>
              <span className="block sm:inline sm:ml-2 text-slate-600">
                {isOfflineMode
                  ? 'Your progress check-ins, workout logs, meal macros, and diary bookings remain available without signal and will sync automatically when studio Wi-Fi/mobile data reconnects.'
                  : 'All progress data, workout logs, and diary bookings are cached on your device for uninterrupted studio access.'}
              </span>
            </div>
          </div>
          <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded bg-white/80 border border-slate-200 shrink-0 self-start sm:self-center">
            {workoutLogs.length} Workouts · {progressCheckins.length} Check-Ins · {bookings.length}{' '}
            Bookings Cached
          </span>
        </div>
      )}

      {/* Weekly Progress Snapshot — 3 Summary Cards ('Total Volume Lifted', 'Sessions Completed', 'Macros Logged') */}
      <div
        id="weekly-progress-summary-cards"
        className="mb-8 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 animate-summary-header-enter">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-900">Weekly Progress Snapshot</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">7-Day Window ({weeklySummarySnapshot.rangeLabel})</span>
            <span aria-hidden="true">·</span>
            <span>Live totals across strength logs, studio sessions &amp; nutrition</span>
          </div>
          <span className="text-xs font-mono tabular-nums text-emerald-700 font-medium">
            Updated in real time as you log workouts &amp; meals
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Summary Card 1: Total Volume Lifted */}
          <div className="p-5 border border-slate-200 rounded-xl bg-white flex flex-col justify-between space-y-4 animate-summary-card-1">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">Total Volume Lifted</span>
                <Dumbbell className="w-4 h-4 text-rose-600 shrink-0" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  {weeklySummarySnapshot.weeklyVolumeLiftedKg.toLocaleString()} kg
                </span>
                <span className="text-xs font-mono text-slate-500">this week</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 font-mono tabular-nums">
                <span>{weeklySummarySnapshot.weeklySetsLogged} sets logged</span>
                <span aria-hidden="true">·</span>
                <span>{weeklySummarySnapshot.weeklyExercisesCount} exercises</span>
                <span aria-hidden="true">·</span>
                <span>Top lift: {weeklySummarySnapshot.weeklyTopLiftKg} kg</span>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                <span>
                  Weekly Volume Target: {weeklySummarySnapshot.weeklyVolumeTargetKg.toLocaleString()} kg
                </span>
                <span className="font-semibold text-slate-900">
                  {weeklySummarySnapshot.weeklyVolumePct}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <SmoothMacroProgressBarFill
                  pct={weeklySummarySnapshot.weeklyVolumePct}
                  colorClass="bg-rose-600"
                  delayMs={120}
                />
              </div>
              <div className="pt-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('workout-templates-section');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="text-xs font-semibold text-rose-700 hover:text-rose-800 cursor-pointer"
                >
                  Log Exercise / Load Template →
                </button>
              </div>
            </div>
          </div>

          {/* Summary Card 2: Sessions Completed */}
          <div className="p-5 border border-slate-200 rounded-xl bg-white flex flex-col justify-between space-y-4 animate-summary-card-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">Sessions Completed</span>
                <Trophy className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  {weeklySummarySnapshot.weeklySessionsCompleted}
                </span>
                <span className="text-xs font-mono text-slate-500">
                  / {weeklySummarySnapshot.weeklySessionGoal} weekly target
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 font-mono tabular-nums">
                <span>{weeklySummarySnapshot.weeklyBookedSessionsCount} studio bookings</span>
                <span aria-hidden="true">·</span>
                <span>{weeklySummarySnapshot.weeklyActiveWorkoutDays} active training days</span>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                <span>Weekly Session Goal ({weeklySummarySnapshot.weeklySessionGoal} sessions)</span>
                <span className="font-semibold text-slate-900">
                  {weeklySummarySnapshot.weeklySessionsPct}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <SmoothMacroProgressBarFill
                  pct={weeklySummarySnapshot.weeklySessionsPct}
                  colorClass="bg-emerald-600"
                  delayMs={200}
                />
              </div>
              <div className="pt-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setActiveHubTab('progress_tracker');
                    const el = document.getElementById('fitness-hub-tabs');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  Record Weekly Check-In →
                </button>
              </div>
            </div>
          </div>

          {/* Summary Card 3: Macros Logged */}
          <div className="p-5 border border-slate-200 rounded-xl bg-white flex flex-col justify-between space-y-4 animate-summary-card-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">Macros Logged</span>
                <Flame className="w-4 h-4 text-amber-600 shrink-0" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                  {weeklySummarySnapshot.weeklyTotalMacrosGrams.toLocaleString()}g
                </span>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  ({weeklySummarySnapshot.weeklyCaloriesKcal.toLocaleString()} kcal)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 font-mono tabular-nums">
                <span>{weeklySummarySnapshot.weeklyProteinGrams.toLocaleString()}g P</span>
                <span aria-hidden="true">·</span>
                <span>{weeklySummarySnapshot.weeklyCarbsGrams.toLocaleString()}g C</span>
                <span aria-hidden="true">·</span>
                <span>{weeklySummarySnapshot.weeklyFatGrams.toLocaleString()}g F</span>
                <span aria-hidden="true">·</span>
                <span>{weeklySummarySnapshot.weeklyMealsLoggedCount} meals</span>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                <span>
                  7-Day Macro Target: {weeklySummarySnapshot.weeklyMacroTargetGrams.toLocaleString()}g (
                  {weeklySummarySnapshot.weeklyMacroDaysTracked}/7 days)
                </span>
                <span className="font-semibold text-slate-900">
                  {weeklySummarySnapshot.weeklyMacrosPct}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <SmoothMacroProgressBarFill
                  pct={weeklySummarySnapshot.weeklyMacrosPct}
                  colorClass="bg-amber-500"
                  delayMs={280}
                />
              </div>
              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('quick-macro-log-section');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                >
                  Quick Macro Log →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveHubTab('nutrition_calculator');
                    const el = document.getElementById('fitness-hub-tabs');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Full Calculator →
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column Longitudinal Accumulation Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="p-4 border border-slate-200 rounded-xl bg-slate-50 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Accumulated Calories &amp; Protein</span>
              <Flame className="w-4 h-4 text-rose-600" />
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {nutritionAccumulationStats.grandTotalCalories.toLocaleString()} kcal
            </div>
            <div className="mt-1 text-xs text-slate-600 font-mono">
              {nutritionAccumulationStats.grandTotalProtein.toLocaleString()}g Protein ·{' '}
              {nutritionAccumulationStats.daysLogged} day(s) tracked
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setActiveHubTab('macro_chart_30d');
                const el = document.getElementById('fitness-hub-tabs');
                el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>30-Day Macro Area Chart</span>
            </button>
          </div>
        </div>

        <div className="p-4 border border-slate-200 rounded-xl bg-slate-50 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Daily Calorie Target vs Avg</span>
              <Target className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {nutritionAccumulationStats.avgDailyCalories} / {targetDailyCalories} kcal
            </div>
            <div className="mt-1 text-xs text-slate-600 font-mono">
              Target Macros: {targetProteinGrams}P · {targetCarbsGrams}C · {targetFatGrams}F
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between">
            <button
              type="button"
              onClick={handleOpenEditMacroGoals}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Edit Macro Goals</span>
            </button>
          </div>
        </div>

        <div className="p-4 border border-slate-200 rounded-xl bg-slate-50 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Cumulative Volume Lifted</span>
              <Dumbbell className="w-4 h-4 text-slate-800" />
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {fitnessLongitudinalStats.totalVolumeLiftedKg.toLocaleString()} kg
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Top Lift: {fitnessLongitudinalStats.maxSingleWeightKg}kg ·{' '}
              {fitnessLongitudinalStats.totalWorkoutsLogged} sets logged
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('workout-templates-section');
                el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:text-rose-800 cursor-pointer"
            >
              <Dumbbell className="w-3.5 h-3.5" />
              <span>Workout Templates &amp; Logger</span>
            </button>
          </div>
        </div>

        <div className="p-4 border border-slate-200 rounded-xl bg-slate-50 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Active Team &amp; Sharing Status</span>
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="mt-1.5 font-bold text-base text-slate-900 truncate">{teamName}</div>
            <div className="mt-1 text-xs text-slate-600">
              Bookings: {shareBookingsWithCommunity ? 'Shared' : 'Private'} · DMs:{' '}
              {allowDirectMessages ? 'Allowed' : 'Disabled'}
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('weekly-consistency-score-chart');
                el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>4-Week Consistency Score Chart</span>
            </button>
          </div>
        </div>
      </div>

      {/* AI Assumptions Synced from Individual Meal Uploads + Goal Comparison Panel */}
      <div className="mb-6">
        <ClientMealUploadAssumptionsCard
          selectedDateIso={mealDateIso}
          mealSchedules={mealSchedules}
          clientUserId={targetClientUid}
          clientName={
            myProfile?.displayName ||
            displayName ||
            currentUser?.displayName ||
            currentUser?.email?.split('@')[0] ||
            'Club Member'
          }
          includeSeededForRegistered={Boolean(
            (isRegisteredClient || Boolean(currentUser)) && !hasClearedTestData
          )}
          targetCaloriesKcal={targetDailyCalories}
          targetProteinGrams={targetProteinGrams}
          targetCarbsGrams={targetCarbsGrams}
          targetFatGrams={targetFatGrams}
        />
      </div>

      {/* Goal Assumptions & Meal Uploads vs Workout Diary Comparison Panel */}
      <div className="mb-8">
        <GoalMealWorkoutAssumptionsPanel
          mealSchedules={mealSchedules}
          workoutLogs={workoutLogs}
          bookings={bookings}
          selectedDateIso={mealDateIso}
          currentUserId={targetClientUid}
          clientName={
            myProfile?.displayName ||
            displayName ||
            currentUser?.displayName ||
            currentUser?.email?.split('@')[0] ||
            'Club Member'
          }
          includeSeededForRegistered={Boolean(
            (isRegisteredClient || Boolean(currentUser)) && !hasClearedTestData
          )}
          fallbackTargets={{
            caloriesKcal: targetDailyCalories,
            proteinGrams: targetProteinGrams,
            carbsGrams: targetCarbsGrams,
            fatGrams: targetFatGrams,
          }}
        />
      </div>

      {/* Manual 'Edit Macro Goals' Editor Panel (when toggled open) */}
      {isEditingMacroGoals && (
        <div className="mb-8 border-2 border-emerald-600/80 rounded-xl p-5 sm:p-6 bg-emerald-50/40 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-emerald-200/80">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Manual Macro &amp; Calorie Target Override</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                Edit Your Daily Macro &amp; Calorie Goals
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Manually set your target daily calories, protein, carbohydrates, and dietary fat
                grams anytime without resetting your initial profile setup.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsEditingMacroGoals(false)}
              className="self-start sm:self-center inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>

          <form onSubmit={handleSaveDraftMacroGoals} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-3.5 bg-white rounded-lg border border-slate-200">
                <label
                  htmlFor="manual-edit-calories"
                  className="block text-xs font-bold text-slate-900"
                >
                  Target Daily Calories (kcal)
                </label>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  Daily energy intake goal (800–8000 kcal)
                </span>
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    id="manual-edit-calories"
                    type="number"
                    min={800}
                    max={8000}
                    step={10}
                    required
                    value={draftTargetCalories}
                    onChange={(e) => setDraftTargetCalories(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-slate-900 focus:outline-none tabular-nums"
                  />
                  <span className="text-xs font-mono text-slate-500 shrink-0">kcal</span>
                </div>
              </div>

              <div className="p-3.5 bg-white rounded-lg border border-slate-200">
                <label
                  htmlFor="manual-edit-protein"
                  className="block text-xs font-bold text-slate-900"
                >
                  Target Protein (g)
                </label>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  4 kcal/g · Muscle repair (20–500g)
                </span>
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    id="manual-edit-protein"
                    type="number"
                    min={20}
                    max={500}
                    required
                    value={draftTargetProtein}
                    onChange={(e) => {
                      const nextP = Number(e.target.value);
                      setDraftTargetProtein(nextP);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-slate-900 focus:outline-none tabular-nums"
                  />
                  <span className="text-xs font-mono text-slate-500 shrink-0">g</span>
                </div>
              </div>

              <div className="p-3.5 bg-white rounded-lg border border-slate-200">
                <label
                  htmlFor="manual-edit-carbs"
                  className="block text-xs font-bold text-slate-900"
                >
                  Target Carbohydrates (g)
                </label>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  4 kcal/g · Training fuel (20–1000g)
                </span>
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    id="manual-edit-carbs"
                    type="number"
                    min={20}
                    max={1000}
                    required
                    value={draftTargetCarbs}
                    onChange={(e) => {
                      const nextC = Number(e.target.value);
                      setDraftTargetCarbs(nextC);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-slate-900 focus:outline-none tabular-nums"
                  />
                  <span className="text-xs font-mono text-slate-500 shrink-0">g</span>
                </div>
              </div>

              <div className="p-3.5 bg-white rounded-lg border border-slate-200">
                <label
                  htmlFor="manual-edit-fat"
                  className="block text-xs font-bold text-slate-900"
                >
                  Target Dietary Fat (g)
                </label>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  9 kcal/g · Hormonal recovery (10–400g)
                </span>
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    id="manual-edit-fat"
                    type="number"
                    min={10}
                    max={400}
                    required
                    value={draftTargetFat}
                    onChange={(e) => {
                      const nextF = Number(e.target.value);
                      setDraftTargetFat(nextF);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-slate-900 focus:outline-none tabular-nums"
                  />
                  <span className="text-xs font-mono text-slate-500 shrink-0">g</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-mono tabular-nums">
                  Macro-implied energy:{' '}
                  <strong className="text-slate-900">
                    {Math.round(draftTargetProtein * 4 + draftTargetCarbs * 4 + draftTargetFat * 9)}{' '}
                    kcal
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftTargetCalories(
                      Math.round(draftTargetProtein * 4 + draftTargetCarbs * 4 + draftTargetFat * 9)
                    )
                  }
                  className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-md transition-colors cursor-pointer"
                >
                  Match Calories to Macros (4/4/9)
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingMacroGoals(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {macroGoalsSavedNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Macro Goals Updated!</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{isSavingSettings ? 'Saving...' : 'Save Macro Goals'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Quick Macro Log Section — Fast Direct Entry for Known Meal Macros */}
      <div
        id="quick-macro-log-section"
        className="mb-8 border border-slate-200 rounded-xl p-5 sm:p-6 bg-white space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-700 font-semibold">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>Quick Macro Log</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500 font-normal">
                Direct manual entry for known meal macros without using the AI Meal Scanner
              </span>
            </div>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">
              Log Known Meal Macros Directly (Meal Title, Calories, Protein, Carbs &amp; Fat)
            </h3>
          </div>

          {/* 1-Click Presets for Common Known Meals */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-slate-500 mr-1">Quick presets:</span>
            {[
              {
                label: 'Whey Isolate & Oats',
                title: 'Whey Isolate & Rolled Oats Bowl',
                slot: 'Breakfast' as MealSlotType,
                kcal: 440,
                p: 42,
                c: 52,
                f: 7,
              },
              {
                label: 'Chicken & Jasmine Rice',
                title: '200g Grilled Chicken & Jasmine Rice',
                slot: 'Lunch' as MealSlotType,
                kcal: 560,
                p: 54,
                c: 62,
                f: 9,
              },
              {
                label: 'Salmon & Potatoes',
                title: 'Atlantic Salmon & Baby Potatoes',
                slot: 'Dinner' as MealSlotType,
                kcal: 640,
                p: 44,
                c: 48,
                f: 28,
              },
              {
                label: 'Greek Yogurt & Berries',
                title: '0% Greek Yogurt, Whey & Berries',
                slot: 'Pre/Post-Workout Snack' as MealSlotType,
                kcal: 290,
                p: 36,
                c: 28,
                f: 3,
              },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setQuickMacroTitle(preset.title);
                  setQuickMacroSlot(preset.slot);
                  setQuickMacroCalories(String(preset.kcal));
                  setQuickMacroProtein(String(preset.p));
                  setQuickMacroCarbs(String(preset.c));
                  setQuickMacroFat(String(preset.f));
                }}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
              >
                + {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmitQuickMacroLog} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            {/* Meal Title */}
            <div className="sm:col-span-2 lg:col-span-4">
              <label
                htmlFor="quick-macro-meal-title"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Meal Title
              </label>
              <input
                id="quick-macro-meal-title"
                type="text"
                required
                maxLength={BLUEPRINT_CONSTRAINTS.MEAL_TITLE_MAX}
                value={quickMacroTitle}
                onChange={(e) => setQuickMacroTitle(e.target.value)}
                placeholder="e.g., Post-Workout Chicken & Rice Bowl"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Meal Slot */}
            <div className="lg:col-span-2">
              <label
                htmlFor="quick-macro-slot"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Meal Slot
              </label>
              <select
                id="quick-macro-slot"
                value={quickMacroSlot}
                onChange={(e) => setQuickMacroSlot(e.target.value as MealSlotType)}
                className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="Breakfast">Breakfast</option>
                <option value="Lunch">Lunch</option>
                <option value="Dinner">Dinner</option>
                <option value="Pre/Post-Workout Snack">Pre/Post-Workout Snack</option>
                <option value="Full Day Schedule Upload">Full Day Summary</option>
              </select>
            </div>

            {/* Calories */}
            <div className="lg:col-span-2">
              <label
                htmlFor="quick-macro-calories"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Calories (kcal)
              </label>
              <input
                id="quick-macro-calories"
                type="number"
                min={0}
                max={10000}
                required
                value={quickMacroCalories}
                onChange={(e) => setQuickMacroCalories(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono font-bold tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Protein */}
            <div className="lg:col-span-1">
              <label
                htmlFor="quick-macro-protein"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Protein (g)
              </label>
              <input
                id="quick-macro-protein"
                type="number"
                min={0}
                max={600}
                required
                value={quickMacroProtein}
                onChange={(e) => setQuickMacroProtein(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Carbs */}
            <div className="lg:col-span-1">
              <label
                htmlFor="quick-macro-carbs"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Carbs (g)
              </label>
              <input
                id="quick-macro-carbs"
                type="number"
                min={0}
                max={1200}
                required
                value={quickMacroCarbs}
                onChange={(e) => setQuickMacroCarbs(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Fat */}
            <div className="lg:col-span-1">
              <label
                htmlFor="quick-macro-fat"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Fat (g)
              </label>
              <input
                id="quick-macro-fat"
                type="number"
                min={0}
                max={500}
                required
                value={quickMacroFat}
                onChange={(e) => setQuickMacroFat(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Submit Button */}
            <div className="sm:col-span-2 lg:col-span-1">
              <button
                type="submit"
                disabled={isSavingQuickMacro}
                className="w-full py-2 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {isSavingQuickMacro ? 'Saving...' : 'Log Macros'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
              <span>
                Logging for date: <strong className="text-slate-900">{formatDateDdMmYyyy(mealDateIso)}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Total Macros:{' '}
                <strong className="text-slate-900">
                  {(Number(quickMacroProtein) || 0) +
                    (Number(quickMacroCarbs) || 0) +
                    (Number(quickMacroFat) || 0)}
                  g
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  const p = Number(quickMacroProtein) || 0;
                  const c = Number(quickMacroCarbs) || 0;
                  const f = Number(quickMacroFat) || 0;
                  setQuickMacroCalories(String(Math.round(p * 4 + c * 4 + f * 9)));
                }}
                className="font-sans font-semibold text-amber-700 hover:text-amber-800 hover:underline cursor-pointer"
              >
                Auto-calc Calories from P/C/F (
                {Math.round(
                  (Number(quickMacroProtein) || 0) * 4 +
                    (Number(quickMacroCarbs) || 0) * 4 +
                    (Number(quickMacroFat) || 0) * 9
                )}{' '}
                kcal)
              </button>
            </div>

            {quickMacroSavedNotice && (
              <div className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{quickMacroSavedNotice}</span>
              </div>
            )}
          </div>
        </form>
      </div>

      {/* Daily Calories, Protein, Carbs & Fats Intake (+ Dotted Sugar & Salt Lines) */}
      <div className="mb-8">
        <DailyMacrosAndSugarSaltChart
          mealDateIso={mealDateIso}
          onSelectDateIso={(nextIso) => setMealDateIso(nextIso)}
          mealSchedules={mealSchedules}
          progressCheckins={progressCheckins}
          currentUserId={currentUser?.uid}
          targetDailyCalories={targetDailyCalories}
          targetProteinGrams={targetProteinGrams}
          targetCarbsGrams={targetCarbsGrams}
          targetFatGrams={targetFatGrams}
          disableFallbackDemoData={hasClearedTestData}
        />
      </div>

      {/* Dedicated Daily Macro Targets (Protein, Carbs, Fat) & Selected Date Progress Component */}
      <DailyMacroTargetProgressPanel
        selectedDateIso={mealDateIso}
        onSelectDateIso={(nextDate) => setMealDateIso(nextDate)}
        availableDates={nutritionAccumulationStats.dailySeries.map((d) => d.dateIso)}
        targetDailyCalories={targetDailyCalories}
        targetProteinGrams={targetProteinGrams}
        targetCarbsGrams={targetCarbsGrams}
        targetFatGrams={targetFatGrams}
        onOpenEditMacroGoalsModal={handleOpenEditMacroGoals}
        onUpdateMacroTargets={({ proteinGrams: p, carbsGrams: c, fatGrams: f, caloriesKcal: k }) => {
          setTargetProteinGrams(p);
          setTargetCarbsGrams(c);
          setTargetFatGrams(f);
          setTargetDailyCalories(k);
          syncUnifiedDailyMacroTargets({
            caloriesKcal: k,
            proteinGrams: p,
            carbsGrams: c,
            fatGrams: f,
            userConfigured: p > 0 && c > 0 && f > 0 && k > 0,
            source: 'fitness_hub_live',
          });
        }}
        onPersistMacroTargets={handlePersistMacroTargets}
        loggedIntakeForSelectedDate={{
          caloriesKcal: nutritionAccumulationStats.selectedDayTotals.caloriesKcal,
          proteinGrams: nutritionAccumulationStats.selectedDayTotals.proteinGrams,
          carbsGrams: nutritionAccumulationStats.selectedDayTotals.carbsGrams,
          fatGrams: nutritionAccumulationStats.selectedDayTotals.fatGrams,
          entriesCount: nutritionAccumulationStats.selectedDayTotals.entriesCount,
        }}
        draftIntakePreview={{
          caloriesKcal,
          proteinGrams,
          carbsGrams,
          fatGrams,
        }}
        isSavingTargets={isSavingSettings}
      />

      {/* Automatic 7-Day 'Consistency Streak' Badge (Macro Targets Hit for 7 Consecutive Days) */}
      <ConsistencyStreakBadgePanel
        selectedDateIso={mealDateIso}
        onSelectDateIso={(nextDate) => {
          setMealDateIso(nextDate);
          setProgressDateIso(nextDate);
        }}
        mealSchedules={mealSchedules}
        progressCheckins={progressCheckins}
        targetDailyCalories={targetDailyCalories}
        targetProteinGrams={targetProteinGrams}
        targetCarbsGrams={targetCarbsGrams}
        targetFatGrams={targetFatGrams}
        currentUserId={currentUser?.uid || null}
      />

      {/* Weekly Average Macro Intake (Protein/Carbs/Fat) vs Target Goals Summary Panel (Last 7 Days) */}
      <WeeklyMacroConsistencySummaryPanel
        selectedDateIso={mealDateIso}
        onSelectDateIso={(nextDate) => {
          setMealDateIso(nextDate);
          setProgressDateIso(nextDate);
        }}
        mealSchedules={mealSchedules}
        progressCheckins={progressCheckins}
        currentUserId={currentUser?.uid || null}
        targetDailyCalories={targetDailyCalories}
        targetProteinGrams={targetProteinGrams}
        targetCarbsGrams={targetCarbsGrams}
        targetFatGrams={targetFatGrams}
        onOpenEditMacroGoals={handleOpenEditMacroGoals}
      />

      {/* AI-Powered 7-Day Macro Consistency Coach: Reviews Last 7 Days & Prescribes Actionable Target Advice */}
      <AiMacroConsistencyCoachPanel
        selectedDateIso={mealDateIso}
        mealSchedules={mealSchedules}
        progressCheckins={progressCheckins}
        currentUserId={currentUser?.uid || null}
        clientName={
          (
            displayName ||
            currentUser?.displayName ||
            currentUser?.email?.split('@')[0] ||
            'Club Member'
          )
            .trim()
            .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX)
        }
        goal={goal}
        specificGoalTarget={specificGoalTarget}
        teamName={teamName}
        targetDailyCalories={targetDailyCalories}
        targetProteinGrams={targetProteinGrams}
        targetCarbsGrams={targetCarbsGrams}
        targetFatGrams={targetFatGrams}
        onOpenEditMacroGoals={handleOpenEditMacroGoals}
        onCreateMealSchedule={onCreateMealSchedule}
        disableFallbackDemoData={hasClearedTestData}
      />

      {/* Weekly Consistency Score Bar Chart (Last 4 Weeks: Macro & Workout Targets Met %) */}
      <WeeklyConsistencyScoreChart
        selectedDateIso={mealDateIso}
        onSelectDateIso={(nextDate) => {
          setMealDateIso(nextDate);
          setProgressDateIso(nextDate);
        }}
        mealSchedules={mealSchedules}
        workoutLogs={workoutLogs}
        progressCheckins={progressCheckins}
        targetDailyCalories={targetDailyCalories}
        targetProteinGrams={targetProteinGrams}
        targetCarbsGrams={targetCarbsGrams}
        targetFatGrams={targetFatGrams}
        currentUserId={currentUser?.uid || null}
      />

      {/* 7-Day Trend AreaChart: Body Weight & Total Macro Intake (Historical Progress Check-In Data) */}
      <WeeklyTrendSummaryView
        selectedDateIso={mealDateIso}
        onSelectDateIso={(nextDate) => {
          setMealDateIso(nextDate);
          setProgressDateIso(nextDate);
        }}
        mealSchedules={mealSchedules}
        progressCheckins={progressCheckins}
        currentUserId={currentUser?.uid || null}
        currentUserName={
          (
            displayName ||
            currentUser?.displayName ||
            currentUser?.email?.split('@')[0] ||
            'Club Member'
          )
            .trim()
            .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX)
        }
        teamName={teamName}
        currentWeightKg={currentWeightKg}
        targetWeightKg={targetWeightKg}
        targetProteinGrams={targetProteinGrams}
        targetCarbsGrams={targetCarbsGrams}
        targetFatGrams={targetFatGrams}
        targetDailyCalories={targetDailyCalories}
        onQuickLogCheckin={onCreateProgressCheckin}
        disableFallbackDemoData={hasClearedTestData}
      />

      {/* Reusable Workout Templates & One-Click Daily Exercise Logger */}
      <WorkoutTemplatesPanel
        workoutLogs={workoutLogs}
        currentUserId={currentUser?.uid || null}
        selectedDateIso={mealDateIso}
        onLogSingleExercise={onQuickLogExercise}
        onSyncWithExternalLogger={(draft) => {
          setSyncedChartQuickLogDraft(draft);
          onLoadTemplateIntoProfileLogger?.(draft);
        }}
      />

      {/* 30-Day Exercise Volume Chart (Sets * Reps * Weight) for Most Common Exercises */}
      <ExerciseVolume30DayChart
        workoutLogs={workoutLogs}
        currentUserId={currentUser?.uid || null}
        referenceDateIso={mealDateIso}
        onQuickLogExercise={onQuickLogExercise}
        externalQuickLogDraft={syncedChartQuickLogDraft}
      />

      {/* Navigation Tabs for the 5 Pillars of the Client Fitness Hub */}
      <div
        id="fitness-hub-tabs"
        className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl mb-6"
      >
        {(
          [
            {
              id: 'nutrition_calculator',
              label: '1. Meal Schedule Uploader & Calorie/Nutrient Accumulator',
            },
            {
              id: 'macro_chart_30d',
              label: '2. Chart: 30-Day Calorie & Macro Intake Trends',
            },
            {
              id: 'overview_and_goals',
              label: '3. Client Login, Goals & Sharing/Messaging Privacy',
            },
            {
              id: 'progress_tracker',
              label: '4. Longitudinal Fitness Progress Over Time',
            },
            {
              id: 'team_squads',
              label: '5. Team Squads Leaderboard & Mate Messaging',
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveHubTab(tab.id)}
            className={`px-3.5 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeHubTab === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* =====================================================================
          CHART TAB: 30-DAY CALORIE & MACRONUTRIENT (PROTEIN, CARBS, FAT) AREA CHART
         ===================================================================== */}
      {activeHubTab === 'macro_chart_30d' && (
        <NutritionTrends30DayAreaChart
          selectedDateIso={mealDateIso}
          onSelectDateIso={(nextDate) => {
            setMealDateIso(nextDate);
            setProgressDateIso(nextDate);
          }}
          mealSchedules={mealSchedules}
          currentUserId={currentUser?.uid || null}
          currentUserName={
            (
              displayName ||
              currentUser?.displayName ||
              currentUser?.email?.split('@')[0] ||
              'Club Member'
            )
              .trim()
              .slice(0, BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX)
          }
          teamName={teamName}
          targetDailyCalories={targetDailyCalories}
          targetProteinGrams={targetProteinGrams}
          targetCarbsGrams={targetCarbsGrams}
          targetFatGrams={targetFatGrams}
          onOpenEditMacroGoals={handleOpenEditMacroGoals}
          onQuickLogMealSchedule={onCreateMealSchedule}
          onJumpToMealCalculator={() => setActiveHubTab('nutrition_calculator')}
        />
      )}

      {/* =====================================================================
          TAB 1: CALORIE & NUTRIENT MEAL SCHEDULE UPLOADER & ACCUMULATOR
         ===================================================================== */}
      {activeHubTab === 'nutrition_calculator' && !isRegisteredClient && (
        <div className="max-w-3xl mx-auto rounded-2xl bg-white border-2 border-slate-900 shadow-xl overflow-hidden">
          <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300 font-bold">
              <Lock className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Meal Section Locked for New Clients</span>
            </div>
            <span className="px-3 py-1 rounded-md bg-rose-600 text-white text-xs font-mono uppercase font-bold">
              Free 1-Week Trial · Then £12.99 / Month
            </span>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
                Request Access for a Free 1-Week Trial
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                The Meal &amp; Calorie section is <strong className="text-slate-900">locked for new visitors</strong>.
                Request access for a <strong className="text-rose-700">Free 1-Week Trial (7 days)</strong> below to unlock meal schedule uploads,
                automatic calorie &amp; macro calculation, and the AI Meal Scanner — then <strong className="text-slate-900">£12.99 a month</strong> after your 1-week trial (cancel anytime).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-mono uppercase text-rose-700 font-bold">Days 1 – 7</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">£0.00 Free 1-Week Trial</p>
                <p className="text-xs text-slate-600 mt-0.5">Full Meal &amp; Macro Tracker access.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-mono uppercase text-slate-600 font-bold">After 1 Week</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">£12.99 / Month</p>
                <p className="text-xs text-slate-600 mt-0.5">Rolling monthly membership. Cancel anytime.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <p className="text-xs font-mono uppercase text-emerald-800 font-bold">Active PT Clients</p>
                <p className="text-base font-bold text-emerald-950 mt-0.5">Included</p>
                <p className="text-xs text-emerald-800 mt-0.5">Included with active coaching.</p>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
              <strong className="font-bold">Unique Personal Security Feature Included With All Subscriptions:</strong>{' '}
              Use <strong>Video Record My Run / Cycle</strong> to record outdoor workouts live in real time and sync your live feed straight to the{' '}
              <strong>JSC Personal Training Cloud (Firebase)</strong>.
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (onOpenRegisterModal) {
                    onOpenRegisterModal();
                  } else {
                    onSignIn();
                  }
                }}
                className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                <Sparkles className="w-4 h-4" />
                <span>Request Free 1-Week Trial</span>
              </button>
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Already Subscribed? Sign In
              </button>
            </div>
          </div>
        </div>
      )}

      {activeHubTab === 'nutrition_calculator' && isRegisteredClient && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 5 Cols: Upload / Build Meal Schedule & Automatic Nutrient Calculator */}
          <div className="lg:col-span-5 border border-slate-200 rounded-xl p-5 bg-white space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-semibold text-emerald-700">
                  Automatic Calorie &amp; Macro Calculator
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  Upload or Build Your Meal Schedule
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload a `.csv` / `.txt` meal plan file, tap common studio meals, or paste your
                  daily schedule to calculate and accumulate calories and macronutrients over time.
                </p>
              </div>
              <Flame className="w-5 h-5 text-rose-600 shrink-0" />
            </div>

            {/* File Upload Box (.csv, .txt, .json) */}
            <div className="p-3.5 bg-slate-50 border border-dashed border-slate-300 rounded-xl">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <FileUp className="w-4 h-4 text-slate-700" />
                    <span>Upload Meal Schedule File (.txt / .csv)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {uploadedFileName
                      ? `Loaded file: ${uploadedFileName}`
                      : 'Instant calorific & macro calculation from your meal plan file'}
                  </p>
                </div>
                <label className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer shrink-0 inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose File</span>
                  <input
                    type="file"
                    accept=".txt,.csv,.json"
                    onChange={handleMealScheduleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Quick-Tap Studio Meals to Accumulate into Today's Schedule */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-slate-700">
                  Quick-Add Studio Meals (Auto-Adds Calories &amp; Nutrients)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRawMealScheduleText('');
                    setCaloriesKcal(0);
                    setProteinGrams(0);
                    setCarbsGrams(0);
                    setFatGrams(0);
                    setFibreGrams(0);
                  }}
                  className="text-[11px] font-medium text-rose-600 hover:underline cursor-pointer"
                >
                  Clear Calculator
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-lg">
                {COMMON_FOOD_DATABASE.map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => handleAddPresetFoodItem(food.id)}
                    className="text-left px-2.5 py-1.5 text-[11px] bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-md transition-colors cursor-pointer"
                  >
                    <span className="font-semibold text-slate-900">+ {food.defaultSlot}:</span>{' '}
                    <span className="text-slate-600">{food.name.slice(0, 38)}...</span>{' '}
                    <span className="font-mono font-semibold text-emerald-700">
                      ({food.caloriesKcal}kcal · {food.proteinGrams}g P)
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSubmitMealSchedule} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Schedule Date
                  </label>
                  <UkDateInput
                    required
                    value={mealDateIso}
                    onChange={(e) => setMealDateIso(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Schedule Type / Slot
                  </label>
                  <select
                    value={mealSlot}
                    onChange={(e) => setMealSlot(e.target.value as MealSlotType)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="Full Day Schedule Upload">Full Day Schedule Upload</option>
                    <option value="Breakfast">Breakfast</option>
                    <option value="Mid-Morning Fuel">Mid-Morning Fuel</option>
                    <option value="Lunch">Lunch</option>
                    <option value="Pre/Post-Workout">Pre/Post-Workout</option>
                    <option value="Dinner">Dinner</option>
                    <option value="Snack">Snack</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Schedule Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_CONSTRAINTS.MEAL_TITLE_MAX}
                  value={scheduleTitle}
                  onChange={(e) => setScheduleTitle(e.target.value)}
                  placeholder="e.g., High-Protein Training Day Schedule"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">
                    Meal Schedule Items / Ingredients
                  </label>
                  <button
                    type="button"
                    onClick={() => handleRecalculateFromScheduleText(rawMealScheduleText)}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    Auto-Calculate Nutrients From Text ↻
                  </button>
                </div>
                <textarea
                  rows={4}
                  required
                  maxLength={BLUEPRINT_CONSTRAINTS.MEAL_ITEMS_MAX}
                  value={rawMealScheduleText}
                  onChange={(e) => {
                    setRawMealScheduleText(e.target.value);
                    handleRecalculateFromScheduleText(e.target.value);
                  }}
                  placeholder="Paste your daily meals (e.g. Oats + Whey, Chicken + Jasmine Rice, Salmon + Potatoes)..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              {/* Live Calculated Calorific & Nutrient Breakdown Grid */}
              <div className="p-3.5 bg-slate-900 text-white rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                    Calculated Calorific &amp; Nutrient Values
                  </span>
                  <span className="text-xs font-mono text-slate-300">Editable</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div>
                    <label className="block text-[10px] font-mono text-slate-300">KCAL</label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={caloriesKcal}
                      onChange={(e) => setCaloriesKcal(Number(e.target.value))}
                      className="w-full mt-0.5 px-2 py-1.5 text-xs font-mono font-bold bg-slate-800 border border-slate-700 rounded text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-emerald-300">
                      PROTEIN (g)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      value={proteinGrams}
                      onChange={(e) => setProteinGrams(Number(e.target.value))}
                      className="w-full mt-0.5 px-2 py-1.5 text-xs font-mono font-bold bg-slate-800 border border-slate-700 rounded text-emerald-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-amber-300">CARBS (g)</label>
                    <input
                      type="number"
                      min={0}
                      max={1200}
                      value={carbsGrams}
                      onChange={(e) => setCarbsGrams(Number(e.target.value))}
                      className="w-full mt-0.5 px-2 py-1.5 text-xs font-mono font-bold bg-slate-800 border border-slate-700 rounded text-amber-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-rose-300">FAT (g)</label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={fatGrams}
                      onChange={(e) => setFatGrams(Number(e.target.value))}
                      className="w-full mt-0.5 px-2 py-1.5 text-xs font-mono font-bold bg-slate-800 border border-slate-700 rounded text-rose-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-slate-300">FIBRE (g)</label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={fibreGrams}
                      onChange={(e) => setFibreGrams(Number(e.target.value))}
                      className="w-full mt-0.5 px-2 py-1.5 text-xs font-mono font-bold bg-slate-800 border border-slate-700 rounded text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2.5">
                <label className="flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareThisMealWithTeam}
                    onChange={(e) => setShareThisMealWithTeam(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>
                    Share this meal with my squad ({teamName}) for macro accountability
                  </span>
                </label>

                {networkPeers.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1">
                        <Share2 className="w-3 h-3 text-rose-600" />
                        <span>Share with Specific Network Members:</span>
                      </span>
                      {selectedShareMemberIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedShareMemberIds([])}
                          className="text-[10px] text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          Clear ({selectedShareMemberIds.length})
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {networkPeers.map((peer) => {
                        const selected = selectedShareMemberIds.includes(peer.uid);
                        return (
                          <button
                            key={peer.uid}
                            type="button"
                            onClick={() => toggleHubShareMember(peer.uid)}
                            className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors inline-flex items-center gap-1 cursor-pointer ${
                              selected
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <Check
                              className={`w-2.5 h-2.5 ${
                                selected ? 'text-emerald-400' : 'text-transparent'
                              }`}
                            />
                            <span>{peer.displayName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isSavingMeal}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {isSavingMeal ? 'Saving to Personal Log...' : 'Save Meal to Personal Log'}
                </span>
              </button>

              {lastSavedHubMealTitle && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                  <span className="font-medium">{lastSavedHubMealTitle}</span>
                  <button
                    type="button"
                    onClick={() => setLastSavedHubMealTitle(null)}
                    className="text-[11px] text-emerald-700 hover:underline shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* Right 7 Cols: Accumulated Calorie & Nutrient Data Over Time */}
          <div className="lg:col-span-7 space-y-6">
            {/* Daily Goal vs Accumulated Intake Card for Selected Date */}
            <div className="border border-slate-200 rounded-xl p-5 bg-white">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <span className="text-xs font-mono uppercase text-slate-500">
                    Daily Target vs Logged Accumulation ({formatDateDdMmYyyy(mealDateIso)})
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">
                    Daily Macro &amp; Calorie Target Progress
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-mono font-semibold text-emerald-700">
                    {nutritionAccumulationStats.selectedDayTotals.entriesCount} schedule(s) on{' '}
                    {formatDateDdMmYyyy(mealDateIso)}
                  </span>
                  <button
                    type="button"
                    onClick={handleOpenEditMacroGoals}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-900 hover:text-white border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Edit Macro Goals</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mt-4">
                {[
                  {
                    label: 'Calories (kcal)',
                    actual:
                      nutritionAccumulationStats.selectedDayTotals.caloriesKcal || caloriesKcal,
                    target: targetDailyCalories,
                    unit: 'kcal',
                    barColor: 'bg-slate-900',
                  },
                  {
                    label: 'Protein',
                    actual:
                      nutritionAccumulationStats.selectedDayTotals.proteinGrams || proteinGrams,
                    target: targetProteinGrams,
                    unit: 'g',
                    barColor: 'bg-emerald-600',
                  },
                  {
                    label: 'Carbohydrates',
                    actual: nutritionAccumulationStats.selectedDayTotals.carbsGrams || carbsGrams,
                    target: targetCarbsGrams,
                    unit: 'g',
                    barColor: 'bg-amber-500',
                  },
                  {
                    label: 'Dietary Fats',
                    actual: nutritionAccumulationStats.selectedDayTotals.fatGrams || fatGrams,
                    target: targetFatGrams,
                    unit: 'g',
                    barColor: 'bg-rose-600',
                  },
                ].map((macro, macroIdx) => {
                  const rawPct =
                    macro.target > 0
                      ? Math.min(100, Math.round((macro.actual / macro.target) * 100))
                      : 0;
                  const exactPct =
                    macro.target > 0
                      ? Math.min(
                          100,
                          Math.max(0, Number(((macro.actual / macro.target) * 100).toFixed(1)))
                        )
                      : 0;
                  return (
                    <div
                      key={macro.label}
                      className="p-3 bg-slate-50 rounded-lg border border-slate-200/80"
                    >
                      <div className="text-xs text-slate-500">{macro.label}</div>
                      <div className="font-mono text-base font-bold text-slate-900 mt-1 tabular-nums">
                        {macro.actual} / {macro.target}
                        {macro.unit}
                      </div>
                      <div
                        className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-2"
                        role="progressbar"
                        aria-valuenow={macro.actual}
                        aria-valuemin={0}
                        aria-valuemax={macro.target}
                        aria-label={`${macro.label} daily progress`}
                      >
                        <SmoothMacroProgressBarFill
                          pct={exactPct}
                          colorClass={macro.barColor}
                          delayMs={macroIdx * 55}
                        />
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mt-1 tabular-nums">
                        {rawPct}% of target
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Cumulative Multi-Day Calorie & Nutrient Ledger Over Time */}
            <div className="border border-slate-200 rounded-xl p-5 bg-white">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <span className="text-xs font-mono uppercase text-emerald-700">
                    Longitudinal Nutrition Ledger
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">
                    Accumulated Calorie &amp; Nutrient Totals Over Time
                  </h3>
                </div>
                <div className="text-xs font-mono text-slate-600">
                  Total Tracked:{' '}
                  <strong className="text-slate-900">
                    {nutritionAccumulationStats.grandTotalCalories.toLocaleString()} kcal
                  </strong>{' '}
                  ·{' '}
                  <strong className="text-emerald-700">
                    {nutritionAccumulationStats.grandTotalProtein.toLocaleString()}g P
                  </strong>{' '}
                  · {nutritionAccumulationStats.grandTotalCarbs.toLocaleString()}g C ·{' '}
                  {nutritionAccumulationStats.grandTotalFat.toLocaleString()}g F
                </div>
              </div>

              {/* Visual Bar Chart of Accumulated Daily Calories Over Time */}
              <div className="space-y-2.5 mb-5">
                {nutritionAccumulationStats.dailySeries.slice(-7).map((dayItem, dayIdx) => {
                  const pctOfTarget = Math.min(
                    100,
                    Math.max(
                      0,
                      Number(
                        ((dayItem.caloriesKcal / Math.max(1200, targetDailyCalories)) * 100).toFixed(
                          1
                        )
                      )
                    )
                  );
                  return (
                    <div
                      key={dayItem.dateIso}
                      className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900">
                          {formatDateDdMmYyyy(dayItem.dateIso)}
                        </span>
                        <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                          <span className="font-bold text-slate-900">
                            {dayItem.caloriesKcal} kcal
                          </span>
                          <span className="text-emerald-700 font-semibold">
                            {dayItem.proteinGrams}g P
                          </span>
                          <span className="text-amber-700">{dayItem.carbsGrams}g C</span>
                          <span className="text-rose-700">{dayItem.fatGrams}g F</span>
                          <span className="text-slate-500">{dayItem.fibreGrams}g Fibre</span>
                        </div>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden mt-1.5">
                        <SmoothMacroProgressBarFill
                          pct={pctOfTarget}
                          colorClass="bg-emerald-600"
                          delayMs={dayIdx * 40}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Individual Client Personal Log & Network Shared Meal Schedules Feed */}
              <div
                id="individual-client-meal-log"
                className="border-t border-slate-200 pt-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Individual Client Personal Log &amp; Network Shared Meals
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Inspect your Personal Meal Log or view meals recorded in any network
                      member&apos;s log.
                    </p>
                  </div>

                  <select
                    value={mealLogViewFilter}
                    onChange={(e) => setMealLogViewFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800"
                  >
                    <option value="all">
                      All Personal &amp; Network Meals ({mealSchedules.length})
                    </option>
                    <option value="personal">
                      My Personal Log (
                      {
                        mealSchedules.filter(
                          (m) =>
                            m.userId === (currentUser?.uid || 'client_personal_log') ||
                            m.userId === 'client_personal_log'
                        ).length
                      }
                      )
                    </option>
                    <option value="shared">
                      Shared With Network (
                      {
                        mealSchedules.filter(
                          (m) =>
                            m.sharedWithTeam ||
                            (m.sharedWithMemberIds && m.sharedWithMemberIds.length > 0)
                        ).length
                      }
                      )
                    </option>
                    {members.map((member) => (
                      <option key={member.uid} value={member.uid}>
                        Client Log: {member.displayName} ({member.teamName || member.goal})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                  {(() => {
                    const myUid = currentUser?.uid || 'client_personal_log';
                    const filteredFeed = mealSchedules.filter((meal) => {
                      if (mealLogViewFilter === 'all') return true;
                      if (mealLogViewFilter === 'personal') {
                        return (
                          meal.userId === myUid ||
                          meal.userId === 'client_personal_log' ||
                          (meal.sharedWithMemberIds && meal.sharedWithMemberIds.includes(myUid))
                        );
                      }
                      if (mealLogViewFilter === 'shared') {
                        return (
                          meal.sharedWithTeam ||
                          (meal.sharedWithMemberIds && meal.sharedWithMemberIds.length > 0)
                        );
                      }
                      const targetMember = members.find((m) => m.uid === mealLogViewFilter);
                      return (
                        meal.userId === mealLogViewFilter ||
                        (targetMember &&
                          meal.userName.toLowerCase() ===
                            targetMember.displayName.toLowerCase()) ||
                        (meal.sharedWithMemberIds &&
                          meal.sharedWithMemberIds.includes(mealLogViewFilter)) ||
                        (targetMember &&
                          meal.sharedWithMemberNames &&
                          meal.sharedWithMemberNames.includes(targetMember.displayName))
                      );
                    });

                    if (filteredFeed.length === 0) {
                      return (
                        <div className="p-4 text-center border border-slate-200 rounded-lg bg-slate-50 text-xs text-slate-500">
                          No meals recorded for this client log filter yet. Click &ldquo;Save Meal
                          to Personal Log&rdquo; to record and share a meal.
                        </div>
                      );
                    }

                    return filteredFeed.map((meal) => {
                      const canRemove =
                        meal.userId === (currentUser?.uid || 'client_personal_log') ||
                        meal.userId === 'client_personal_log';
                      return (
                        <div
                          key={meal.id}
                          className="p-3.5 border border-slate-200 rounded-lg bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="font-semibold text-slate-900">
                                {meal.userName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 font-medium">
                                {meal.teamName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{formatDateDdMmYyyy(meal.dateIso)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{meal.mealSlot}</span>
                            </div>
                            <div className="text-sm font-bold text-slate-900">
                              {meal.scheduleTitle}
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {meal.itemsSummary}
                            </p>
                            {meal.sharedWithMemberNames &&
                              meal.sharedWithMemberNames.length > 0 && (
                                <div className="pt-1 text-[11px] font-medium text-rose-700 flex items-center gap-1">
                                  <Share2 className="w-3 h-3 shrink-0" />
                                  <span>
                                    Shared with network:{' '}
                                    {meal.sharedWithMemberNames.join(', ')}
                                  </span>
                                </div>
                              )}
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                            <div className="text-right font-mono">
                              <div className="text-sm font-bold text-slate-900">
                                {meal.caloriesKcal} kcal
                              </div>
                              <div className="text-[11px] text-emerald-700 font-semibold">
                                {meal.proteinGrams}P · {meal.carbsGrams}C · {meal.fatGrams}F ·{' '}
                                {meal.fibreGrams}Fib
                              </div>
                            </div>
                            {canRemove && (
                              <button
                                type="button"
                                onClick={() => onDeleteMealSchedule(meal.id)}
                                className="text-xs text-slate-400 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: CLIENT LOGIN, GOALS & GRANULAR SHARING / MESSAGING PRIVACY
         ===================================================================== */}
      {activeHubTab === 'overview_and_goals' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 7 Cols: Client Goals, Macro Targets & Privacy Controls Form */}
          <form
            onSubmit={handleSubmitProfileAndPrivacy}
            className="lg:col-span-7 border border-slate-200 rounded-xl p-5 sm:p-6 bg-white space-y-5"
          >
            <div className="border-b border-slate-100 pb-3">
              <span className="text-xs font-semibold text-rose-700">
                Client Profile, Goals &amp; Privacy Permissions
              </span>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                Specify Your Fitness Goals &amp; What You Share With Other Clients
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Your Club Display Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_CONSTRAINTS.DISPLAY_NAME_MAX}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Training Goal
                </label>
                <select
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as MemberGoal)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                >
                  <option value="Strength Training">Strength Training</option>
                  <option value="Weight Loss & Nutrition">Weight Loss &amp; Nutrition</option>
                  <option value="Duo Sessions">Duo Sessions</option>
                  <option value="Running Club">Running Club</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Team / Squad Affiliation
                </label>
                <select
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value as TeamSquadName)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                >
                  {TEAM_SQUADS_CATALOG.map((sq) => (
                    <option key={sq.name} value={sq.name}>
                      {sq.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Specific Measurable Goal Target
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_CONSTRAINTS.GOAL_TARGET_MAX}
                  value={specificGoalTarget}
                  onChange={(e) => setSpecificGoalTarget(e.target.value)}
                  placeholder="e.g., Reach 75kg, 150kg Deadlift & Sub-24m 5K"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {/* Bodyweight & Daily Macro Targets */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Current Wt (kg)
                </label>
                <input
                  type="number"
                  min={30}
                  max={300}
                  value={currentWeightKg}
                  onChange={(e) => setCurrentWeightKg(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Target Wt (kg)
                </label>
                <input
                  type="number"
                  min={30}
                  max={300}
                  value={targetWeightKg}
                  onChange={(e) => setTargetWeightKg(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Daily Kcal
                </label>
                <input
                  type="number"
                  min={800}
                  max={8000}
                  value={targetDailyCalories}
                  onChange={(e) => setTargetDailyCalories(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-emerald-700">
                  Protein (g)
                </label>
                <input
                  type="number"
                  min={20}
                  max={500}
                  value={targetProteinGrams}
                  onChange={(e) => setTargetProteinGrams(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-amber-700">
                  Carbs (g)
                </label>
                <input
                  type="number"
                  min={20}
                  max={1000}
                  value={targetCarbsGrams}
                  onChange={(e) => setTargetCarbsGrams(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-rose-700">
                  Fats (g)
                </label>
                <input
                  type="number"
                  min={10}
                  max={400}
                  value={targetFatGrams}
                  onChange={(e) => setTargetFatGrams(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-slate-200 rounded"
                />
              </div>
            </div>

            {/* Granular Sharing & Messaging Privacy Checkboxes */}
            <div className="space-y-2.5 pt-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Privacy &amp; Community Sharing Permissions (You Control What You Share)
              </div>

              <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareBookingsWithCommunity}
                  onChange={(e) => setShareBookingsWithCommunity(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div className="text-xs">
                  <span className="font-semibold text-slate-900 block">
                    Share My Session Bookings With Other Clients
                  </span>
                  <span className="text-slate-500">
                    When enabled, teammates can see your name on booked diary slots so they can
                    join your squad. You can also toggle individual bookings on the right.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowDirectMessages}
                  onChange={(e) => setAllowDirectMessages(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div className="text-xs">
                  <span className="font-semibold text-slate-900 block">
                    Allow Other Clients to Message Me Directly
                  </span>
                  <span className="text-slate-500">
                    When enabled, other signed-in members can send you private 1-on-1 messages to
                    coordinate Duo sessions or offer encouragement. Turn off anytime to block DMs.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareMealsWithCommunity}
                  onChange={(e) => setShareMealsWithCommunity(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div className="text-xs">
                  <span className="font-semibold text-slate-900 block">
                    Share My Uploaded Meal Schedules &amp; Macros With My Team
                  </span>
                  <span className="text-slate-500">
                    Contribute your daily protein and calorie consistency to your team squad
                    leaderboard.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareProgressWithCommunity}
                  onChange={(e) => setShareProgressWithCommunity(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div className="text-xs">
                  <span className="font-semibold text-slate-900 block">
                    Share My Fitness Progress Check-Ins Over Time With My Team
                  </span>
                  <span className="text-slate-500">
                    Allow teammates to celebrate your lift PBs, 5K times, and consistency streaks.
                  </span>
                </div>
              </label>
            </div>

            <button
              type="submit"
              disabled={isSavingSettings}
              className="w-full py-3 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              {currentUser
                ? isSavingSettings
                  ? 'Saving Client Goals & Privacy...'
                  : 'Save Client Goals, Macro Targets & Sharing Preferences'
                : 'Sign In to Save Your Goals & Privacy Preferences'}
            </button>
          </form>

          {/* Right 5 Cols: Per-Booking Sharing Controls (Choose Which Bookings You Share) */}
          <div className="lg:col-span-5 border border-slate-200 rounded-xl p-5 sm:p-6 bg-white space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <span className="text-xs font-semibold text-emerald-700">
                Granular Booking Visibility
              </span>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                Choose Which Bookings You Share With Other Users
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Toggle visibility for any individual booking below—shared bookings let your
                training mates see you&apos;re in the session; private bookings hide your name on
                public rosters.
              </p>
            </div>

            {!currentUser ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg text-center space-y-3">
                <Lock className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-xs text-slate-600">
                  Sign in to view your upcoming bookings and toggle which sessions are shared with
                  other clients.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer"
                >
                  Client Login
                </button>
              </div>
            ) : myConfirmedBookings.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg text-center">
                <p className="text-xs text-slate-600">
                  You have no confirmed bookings yet. Book any session in the Diary above and use
                  this panel to control whether each booking is shared with teammates or kept
                  private.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {myConfirmedBookings.map((b) => {
                  const isShared = b.sharedWithCommunity !== false;
                  return (
                    <div
                      key={b.id}
                      className="p-3.5 border border-slate-200 rounded-lg bg-slate-50 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">{b.offerTitle}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {formatDateDdMmYyyy(b.dateIso)} @ {b.startTime} · {b.bookingType.toUpperCase()} (
                          {b.spotsBooked} spot{b.spotsBooked > 1 ? 's' : ''})
                        </div>
                        <div className="text-[11px] mt-1 font-medium">
                          {isShared ? (
                            <span className="text-emerald-700 inline-flex items-center gap-1">
                              <Eye className="w-3 h-3" /> Shared with Squad &amp; Teammates
                            </span>
                          ) : (
                            <span className="text-slate-500 inline-flex items-center gap-1">
                              <EyeOff className="w-3 h-3" /> Private Booking (Hidden from Roster)
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleBookingShareStatus(b, !isShared)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer shrink-0 ${
                          isShared
                            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-500'
                        }`}
                      >
                        {isShared ? 'Make Private' : 'Share With Squad'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: ALL-ROUND FITNESS PROGRESS TRACKING OVER TIME
         ===================================================================== */}
      {activeHubTab === 'progress_tracker' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 5 Cols: Log New Fitness Progress Check-In */}
          <form
            onSubmit={handleSubmitProgressCheckin}
            className="lg:col-span-5 border border-slate-200 rounded-xl p-5 bg-white space-y-4"
          >
            <div className="border-b border-slate-100 pb-3">
              <span className="text-xs font-semibold text-emerald-700">
                Longitudinal Progress Logger
              </span>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                Record Weekly Fitness &amp; Body Check-In
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Log your bodyweight, benchmark lift, 5K run time, and weekly session count to build
                your longitudinal progress timeline.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Check-In Date
                </label>
                <UkDateInput
                  required
                  value={progressDateIso}
                  onChange={(e) => setProgressDateIso(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Bodyweight (kg)
                </label>
                <input
                  type="number"
                  min={30}
                  max={300}
                  value={checkinWeightKg}
                  onChange={(e) => setCheckinWeightKg(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Top Lift (kg)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={checkinLiftKg}
                  onChange={(e) => setCheckinLiftKg(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  5K Mins
                </label>
                <input
                  type="number"
                  min={12}
                  max={60}
                  value={checkinFiveKmMinutes}
                  onChange={(e) => setCheckinFiveKmMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  5K Secs
                </label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={checkinFiveKmSeconds}
                  onChange={(e) => setCheckinFiveKmSeconds(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sessions This Week
                </label>
                <input
                  type="number"
                  min={0}
                  max={21}
                  value={checkinWeeklySessions}
                  onChange={(e) => setCheckinWeeklySessions(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Readiness Score (1–10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={checkinReadiness}
                  onChange={(e) => setCheckinReadiness(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Progress Milestone Note
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_CONSTRAINTS.PROGRESS_NOTE_MAX}
                value={checkinNote}
                onChange={(e) => setCheckinNote(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={isSavingProgress}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              {currentUser
                ? isSavingProgress
                  ? 'Logging Check-In...'
                  : 'Save Progress Check-In Over Time'
                : 'Sign In to Record Progress Check-In'}
            </button>
          </form>

          {/* Right 7 Cols: Visual Progress Timeline & Multi-Metric Trajectory */}
          <div className="lg:col-span-7 border border-slate-200 rounded-xl p-5 bg-white space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <span className="text-xs font-mono uppercase text-slate-500">
                  Progress Over Time
                </span>
                <h3 className="text-lg font-bold text-slate-900">
                  Strength, Bodyweight, Total Macros &amp; 5K Pacing Trajectory
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('seven-day-weight-macro-area-chart');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>View 7-Day Weight &amp; Macro AreaChart</span>
              </button>
            </div>

            <div className="space-y-3">
              {fitnessLongitudinalStats.checkinsSeries.map((entry, idx) => {
                const liftPct = Math.min(100, Math.round((entry.benchmarkLiftKg / 200) * 100));
                const entryTotalMacros =
                  entry.totalMacrosGrams ||
                  (entry.proteinGrams || 0) + (entry.carbsGrams || 0) + (entry.fatGrams || 0) ||
                  targetProteinGrams + targetCarbsGrams + targetFatGrams;
                return (
                  <div
                    key={entry.id || idx}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900">{formatDateDdMmYyyy(entry.dateIso)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-800">{entry.userName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 font-medium">{entry.teamName}</span>
                      </div>
                      <span className="text-xs font-mono font-semibold text-slate-700">
                        {entry.weeklySessionsCount} sessions/wk · Readiness {entry.readinessScore}/10
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      <div className="p-2.5 bg-white rounded-lg border border-slate-200/80">
                        <div className="text-[10px] font-mono uppercase text-slate-500">
                          Bodyweight
                        </div>
                        <div className="font-mono text-base font-bold text-slate-900">
                          {entry.bodyweightKg} kg
                        </div>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-slate-200/80">
                        <div className="text-[10px] font-mono uppercase text-slate-500">
                          Total Macros
                        </div>
                        <div className="font-mono text-base font-bold text-emerald-700">
                          {entryTotalMacros} g
                        </div>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-slate-200/80">
                        <div className="text-[10px] font-mono uppercase text-slate-500">
                          Benchmark Lift
                        </div>
                        <div className="font-mono text-base font-bold text-emerald-700">
                          {entry.benchmarkLiftKg} kg
                        </div>
                        <div className="w-full h-1 bg-slate-100 rounded-full mt-1 overflow-hidden">
                          <SmoothMacroProgressBarFill
                            pct={liftPct}
                            colorClass="bg-emerald-600"
                            delayMs={idx * 45}
                          />
                        </div>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-slate-200/80">
                        <div className="text-[10px] font-mono uppercase text-slate-500">
                          5K Run Pace
                        </div>
                        <div className="font-mono text-base font-bold text-rose-700">
                          {formatFiveKmSeconds(entry.fiveKmTimeSeconds)}
                        </div>
                      </div>
                    </div>

                    {entry.note && <p className="text-xs text-slate-600 italic">&ldquo;{entry.note}&rdquo;</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: TEAM-ORIENTATED SQUAD LEADERBOARD & PRIVACY-AWARE MESSAGING
         ===================================================================== */}
      {activeHubTab === 'team_squads' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {teamLeaderboard.map((squad, index) => {
              const isMySquad = squad.name === teamName;
              return (
                <div
                  key={squad.name}
                  className={`p-5 rounded-xl border transition-all ${
                    isMySquad
                      ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono text-emerald-700 font-bold">
                        <Trophy className="w-3.5 h-3.5 text-amber-500" />
                        <span>
                          Squad Rank #{index + 1} {isMySquad ? '· Your Active Team' : ''}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mt-0.5">{squad.name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">{squad.focus}</p>
                    </div>
                    {!isMySquad && (
                      <button
                        type="button"
                        onClick={() => setTeamName(squad.name)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0"
                      >
                        Join Squad
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3 mt-4 p-3 bg-white border border-slate-200 rounded-lg font-mono">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Team Sessions</div>
                      <div className="text-base font-bold text-slate-900">
                        {squad.totalSessions}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Meals Logged</div>
                      <div className="text-base font-bold text-emerald-700">
                        {squad.mealSchedulesCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Squad Protein</div>
                      <div className="text-base font-bold text-slate-900">
                        {squad.totalProteinLogged}g
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-slate-500">
                    Weekly Squad Target: <strong className="text-slate-800">{squad.weeklyTargetDesc}</strong>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Privacy-Respecting Member Directory with Direct Message Controls */}
          <div className="border border-slate-200 rounded-xl p-5 bg-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <span className="text-xs font-semibold text-slate-500">
                  Team-Orientated Member Directory
                </span>
                <h3 className="text-lg font-bold text-slate-900">
                  Connect &amp; Message Teammates (Respecting Member Privacy Settings)
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Members can enable or disable Direct Messaging anytime in Tab 2
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
              {members.map((member) => {
                const allowsDm = member.allowDirectMessages !== false;
                const sharesBookings = member.shareBookingsWithCommunity !== false;
                const memberBookings = bookings.filter(
                  (b) =>
                    b.userId === member.uid &&
                    b.status === 'confirmed' &&
                    b.sharedWithCommunity !== false
                );

                return (
                  <div
                    key={member.uid}
                    className="p-4 border border-slate-200 rounded-xl bg-slate-50 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">{member.displayName}</h4>
                          <div className="text-xs text-emerald-700 font-medium">
                            {member.teamName || 'Iron Barbell Squad'} · {member.goal}
                          </div>
                        </div>
                        <span className="text-xs font-mono text-slate-600">
                          {member.sessionsCompleted} sessions
                        </span>
                      </div>

                      {member.specificGoalTarget && (
                        <p className="text-xs text-slate-700 mt-2 font-medium">
                          Goal: &ldquo;{member.specificGoalTarget}&rdquo;
                        </p>
                      )}

                      <div className="mt-2.5 pt-2 border-t border-slate-200/80 text-[11px] text-slate-600">
                        {sharesBookings ? (
                          memberBookings.length > 0 ? (
                            <div>
                              <span className="font-semibold text-slate-800">
                                Shared Bookings ({memberBookings.length}):
                              </span>{' '}
                              {memberBookings
                                .slice(0, 2)
                                .map((b) => `${b.offerTitle} (${formatDateDdMmYyyy(b.dateIso)})`)
                                .join(', ')}
                            </div>
                          ) : (
                            <span>Bookings shared · No upcoming sessions booked yet</span>
                          )
                        ) : (
                          <span className="text-slate-400 inline-flex items-center gap-1">
                            <EyeOff className="w-3 h-3" /> Member keeps bookings private
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/80">
                      {allowsDm ? (
                        <button
                          type="button"
                          onClick={() => onStartDirectMessageWithMember(member.uid)}
                          className="w-full py-2 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Message {member.displayName.split(' ')[0]}</span>
                        </button>
                      ) : (
                        <div className="w-full py-2 px-3 text-xs font-medium text-slate-400 bg-slate-100 rounded-lg text-center inline-flex items-center justify-center gap-1.5">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Direct Messaging Disabled by User</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
