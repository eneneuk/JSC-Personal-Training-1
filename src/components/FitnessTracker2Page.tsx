import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import {
  Activity,
  AlertCircle,
  Award,
  Bike,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  CreditCard,
  Droplets,
  Dumbbell,
  BookmarkPlus,
  Edit3,
  FileText,
  Flame,
  Gauge,
  Layers,
  List,
  LocateFixed,
  Lock,
  MapPin,
  Navigation,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Route,
  Save,
  ScanBarcode,
  SlidersHorizontal,
  Sparkles,
  Square,
  Target,
  Trash2,
  TrendingUp,
  Unlock,
  Upload,
  UserPlus,
  Utensils,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { DailyMacroTargetProgressPanel } from './DailyMacroTargetProgressPanel';
import { DailyMacrosAndSugarSaltChart } from './DailyMacrosAndSugarSaltChart';
import { AiMacroConsistencyCoachPanel } from './AiMacroConsistencyCoachPanel';
import { ExerciseVolume30DayChart } from './ExerciseVolume30DayChart';
import { ConsistencyStreakBadgePanel } from './ConsistencyStreakBadgePanel';
import { WeeklyTrendSummaryView } from './WeeklyTrendSummaryView';
import { GpsRunTrackerPanel } from './GpsRunTrackerPanel';
import { AerobicStaminaTrainingSection } from './AerobicStaminaTrainingSection';
import { GpsCycleTrackerPanel } from './GpsCycleTrackerPanel';
import { CyclingPerformanceSection } from './CyclingPerformanceSection';
import { LiveSessionFootageRecorder } from './LiveSessionFootageRecorder';
import { LiveGpsRouteMap } from './LiveGpsRouteMap';
import { DiscardSessionConfirmModal } from './DiscardSessionConfirmModal';
import { LiveTrackerEnhancementsBar } from './LiveTrackerEnhancementsBar';
import { WeatherConditionIcon } from './WeatherConditionBadge';
import { enrichPointsWithDemElevations } from '../utils/routeUndulationTelemetry';
import {
  ActivityWeatherSnapshot,
  BikeAssumptions,
  Booking,
  CommonExerciseName,
  CycleLogEntry,
  DiarySlot,
  FitnessProgressEntry,
  MealScheduleEntry,
  MealSlotType,
  MemberProfile,
  RunLogEntry,
  SessionFootageClip,
  TeamSquadName,
  TrainingOffer,
  WorkoutLog,
  WorkoutTemplate,
} from '../types';
import {
  deleteFootageBlobsForClips,
  normalizeSessionFootageClips,
} from '../utils/sessionFootageStorage';
import {
  assumeMealSlotFromTimeLabel,
  extractMealPhotoTimestampAndSlot,
} from '../utils/mealPhotoExifTimestamp';
import { getClientQuotaUserKey } from '../utils/fairUsageClient';
import {
  consumeGpsFreeTest,
  consumeNutrientFreeTest,
  NUTRIENT_FREE_TEST_LIMIT,
  readVisitorFreeTrialState,
  subscribeVisitorFreeTrials,
  VisitorFreeTrialState,
} from '../utils/visitorFreePreviewTrials';
import {
  COMMON_EXERCISES,
  formatLocalIsoDate,
  getMondayOfWeek,
  getRelativeWeekLabel,
} from '../data/seedData';
import {
  isValidEmailAddress,
  loadLocalEmailAccounts,
  requestNewClientRegistrationEmail,
  UserAccessTier,
} from '../firebase';
import { PREPOPULATED_TEST_USERS } from '../data/adminTestUsersSeed';
import {
  adminGrant14DayFreeAccess,
  adminRevoke14DayFreeAccess,
  evaluateUserFitnessTracker2Access,
  FitnessTracker2AccessRequest,
  FitnessTracker2TrackingMode,
  FT2_ACCESS_UPDATED_EVENT,
  isCurrentUserAuthorizedAdmin,
  loadFitnessTracker2AccessRequests,
  loadSavedFitnessTracker2Mode,
  saveFitnessTracker2Mode,
  submitFreeVisitor14DayAccessRequest,
} from '../utils/fitnessTracker2Access';
import { setRegisteredUserCookie } from '../utils/registeredUserCookie';
import { GoalMealWorkoutAssumptionsPanel } from './GoalMealWorkoutAssumptionsPanel';
import { ClientMealUploadAssumptionsCard } from './ClientMealUploadAssumptionsCard';
import { MealPhotoAiDetailModal } from './MealPhotoAiDetailModal';
import {
  MealBarcodeScannerModal,
  type ScannedBarcodeMealResult,
} from './MealBarcodeScannerModal';
import { WeeklySevenDayDiaryRow } from './WeeklySevenDayDiaryRow';
import { MonthlyWorkoutContributionHeatmapD3 } from './MonthlyWorkoutContributionHeatmapD3';
import {
  AI_MEALS_UPDATED_EVENT,
  ALL_TEST_DATA_CLEARED_EVENT,
  USER_QUESTIONNAIRE_UPDATED_EVENT,
  getSyncedAiMealSchedulesForClient,
  hasUserCompletedQuestionnaire,
  isGlobalTestDataClearedFlagActive,
  readUnifiedDailyMacroTargets,
  syncUnifiedDailyMacroTargets,
  triggerMacroGoalQuestionnaire,
} from '../utils/clientGoalMacroProfile';
import {
  loadAllClientComprehensiveProfiles,
  formatSecondsToMmSs,
  type ClientComprehensiveProfileData,
} from './ClientProfilePage';
import {
  DailyLogTemplateQuickLoader,
  FitnessHubWorkoutTemplatesSection,
  readStoredCustomWorkoutTemplates,
  RECURRING_SCHEDULE_PRESETS,
  type StagedDailyTemplateExercise,
} from './FitnessHubWorkoutTemplatesSection';
import {
  DEFAULT_STUDIO_WORKOUT_TEMPLATES,
  saveExerciseAsWorkoutTemplate,
  saveMultiExerciseWorkoutRoutine,
} from './WorkoutTemplatesPanel';
import {
  recordWorkoutTemplateUsage,
  WORKOUT_TEMPLATES_UPDATED_EVENT,
} from '../utils/workoutTemplatesSync';
import {
  appendPointToLiveRunEntry,
  buildGpsPointFromCoordinates,
  calculateRunCaloriesBurned,
  captureBrowserGpsLocation,
  finalizeLiveRunLogEntry,
  formatDurationHms,
  formatPaceMinPerKm,
  haversineDistanceMeters,
  initializeLiveRunLogEntry,
  KNOWN_CLUB_RUN_LOCATIONS,
  suggestRunNameFromLocations,
} from '../utils/runTracking';
import { readActiveRunSession, writeActiveRunSession } from '../utils/runLogsSync';
import {
  fetchActivityWeather,
  formatWeatherCompactSummary,
} from '../utils/weatherClient';
import {
  appendPointToLiveCycleEntry,
  buildCycleGpsPointFromCoordinates,
  calculateCyclingPowerAndCalories,
  fetchBikeAssumptions,
  finalizeLiveCycleLogEntry,
  formatBikeMakeAndModel,
  inferLocalBikeAssumptions,
  initializeLiveCycleLogEntry,
  KNOWN_CLUB_CYCLE_LOCATIONS,
  parseBikeMakeAndModel,
  POPULAR_BIKE_PRESETS,
  readSavedDefaultBike,
  suggestCycleNameFromLocations,
  writeSavedDefaultBike,
} from '../utils/cycleTracking';
import {
  readActiveCycleSession,
  writeActiveCycleSession,
} from '../utils/cycleLogsSync';

const HUB_MACRO_TARGETS_STORAGE_KEY = 'collett_client_hub_macro_targets_v1';

const MEAL_SLOTS: MealSlotType[] = [
  'Breakfast',
  'Mid-Morning Fuel',
  'Lunch',
  'Pre/Post-Workout',
  'Dinner',
  'Snack',
];

const QUICK_MEAL_DESCRIPTION_PRESETS = [
  {
    label: 'Chicken, Basmati Rice & Broccoli',
    slot: 'Lunch' as MealSlotType,
    description:
      '180g grilled chicken breast, 160g cooked basmati rice, steamed tenderstem broccoli and 1 tsp olive oil',
    caloriesKcal: 540,
    proteinGrams: 52,
    carbsGrams: 54,
    fatGrams: 11,
    fibreGrams: 5,
  },
  {
    label: 'Greek Yogurt, Oats & Mixed Berries',
    slot: 'Breakfast' as MealSlotType,
    description:
      '65g rolled porridge oats with 150g 0% Greek yogurt, handful of blueberries & raspberries, and 15g pumpkin seeds',
    caloriesKcal: 465,
    proteinGrams: 31,
    carbsGrams: 58,
    fatGrams: 11,
    fibreGrams: 8,
  },
  {
    label: 'Sirloin Steak, Roast Potatoes & Greens',
    slot: 'Dinner' as MealSlotType,
    description:
      '200g pan-seared sirloin steak, 180g oven-roasted baby potatoes, green beans and peppercorn sauce',
    caloriesKcal: 685,
    proteinGrams: 56,
    carbsGrams: 44,
    fatGrams: 29,
    fibreGrams: 6,
  },
  {
    label: 'Whey Isolate Shake & Banana',
    slot: 'Pre/Post-Workout' as MealSlotType,
    description: '1.5 scoops whey protein isolate mixed with water and 1 medium ripe banana',
    caloriesKcal: 265,
    proteinGrams: 37,
    carbsGrams: 26,
    fatGrams: 2,
    fibreGrams: 3,
  },
];

function estimateMacrosFromTextDescription(description: string): {
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fibreGrams: number;
} {
  const lower = description.toLowerCase();
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let fibre = 0;

  if (lower.includes('chicken') || lower.includes('turkey')) {
    calories += 260;
    protein += 46;
    fat += 6;
  }
  if (lower.includes('steak') || lower.includes('beef') || lower.includes('mince')) {
    calories += 360;
    protein += 44;
    fat += 20;
  }
  if (lower.includes('salmon') || lower.includes('fish') || lower.includes('tuna') || lower.includes('cod')) {
    calories += 290;
    protein += 38;
    fat += 14;
  }
  if (lower.includes('egg')) {
    calories += 210;
    protein += 18;
    fat += 14;
  }
  if (lower.includes('whey') || lower.includes('shake') || lower.includes('protein')) {
    calories += 140;
    protein += 28;
    carbs += 3;
    fat += 1.5;
  }
  if (lower.includes('yogurt') || lower.includes('skyr')) {
    calories += 110;
    protein += 17;
    carbs += 6;
    fat += 1;
  }
  if (lower.includes('rice') || lower.includes('quinoa') || lower.includes('noodle')) {
    calories += 215;
    protein += 5;
    carbs += 45;
    fat += 1.5;
    fibre += 2;
  }
  if (lower.includes('oat') || lower.includes('porridge') || lower.includes('granola')) {
    calories += 235;
    protein += 8;
    carbs += 40;
    fat += 4.5;
    fibre += 5;
  }
  if (lower.includes('potato') || lower.includes('wedge') || lower.includes('fries') || lower.includes('chips')) {
    calories += 250;
    protein += 4;
    carbs += 42;
    fat += 7;
    fibre += 4;
  }
  if (lower.includes('toast') || lower.includes('bread') || lower.includes('sourdough') || lower.includes('wrap') || lower.includes('bagel')) {
    calories += 210;
    protein += 7;
    carbs += 38;
    fat += 2.5;
    fibre += 3;
  }
  if (lower.includes('pasta') || lower.includes('spaghetti') || lower.includes('bolognese')) {
    calories += 310;
    protein += 11;
    carbs += 58;
    fat += 3.5;
    fibre += 4;
  }
  if (lower.includes('avocado') || lower.includes('olive oil') || lower.includes('butter') || lower.includes('cheese') || lower.includes('nuts')) {
    calories += 120;
    protein += 3;
    carbs += 2;
    fat += 11;
    fibre += 2;
  }
  if (lower.includes('broccoli') || lower.includes('salad') || lower.includes('greens') || lower.includes('spinach') || lower.includes('veg')) {
    calories += 45;
    protein += 3;
    carbs += 6;
    fat += 0.5;
    fibre += 4;
  }
  if (lower.includes('berry') || lower.includes('berries') || lower.includes('banana') || lower.includes('apple') || lower.includes('fruit')) {
    calories += 85;
    protein += 1;
    carbs += 20;
    fat += 0.3;
    fibre += 3;
  }
  if (lower.includes('pizza') || lower.includes('burger') || lower.includes('curry')) {
    calories += 680;
    protein += 28;
    carbs += 68;
    fat += 32;
    fibre += 4;
  }

  // Fallback if description had generic food terms not matched above
  if (calories === 0) {
    calories = 480;
    protein = 32;
    carbs = 46;
    fat = 16;
    fibre = 5;
  }

  return {
    caloriesKcal: Math.round(calories),
    proteinGrams: Math.round(protein),
    carbsGrams: Math.round(carbs),
    fatGrams: Math.round(fat),
    fibreGrams: Math.round(fibre),
  };
}

async function compressMealImageFile(
  file: File,
  maxWidth = 640,
  quality = 0.82
): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const fallbackReader = () => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve({
          dataUrl: typeof reader.result === 'string' ? reader.result : '',
          mimeType: file.type || 'image/jpeg',
        });
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    };

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = Math.max(img.width || 480, img.height || 360);
      const scale = maxDim > maxWidth ? maxWidth / maxDim : 1;
      const w = Math.max(64, Math.round((img.width || 480) * scale));
      const h = Math.max(64, Math.round((img.height || 360) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        fallbackReader();
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve({
        dataUrl: canvas.toDataURL('image/jpeg', quality),
        mimeType: 'image/jpeg',
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      fallbackReader();
    };
    img.src = objectUrl;
  });
}

export interface AdminFitnessTracker2AccessManagerProps {
  adminEmail?: string;
  onStatusNotice?: (message: string) => void;
}

export const AdminFitnessTracker2AccessManager: React.FC<
  AdminFitnessTracker2AccessManagerProps
> = ({ adminEmail = 'jsc.pt.performance@gmail.com', onStatusNotice }) => {
  const [requests, setRequests] = useState<FitnessTracker2AccessRequest[]>(() =>
    loadFitnessTracker2AccessRequests()
  );
  const [manualEmail, setManualEmail] = useState<string>('');
  const [manualName, setManualName] = useState<string>('');

  useEffect(() => {
    const sync = () => {
      setRequests(loadFitnessTracker2AccessRequests());
    };
    window.addEventListener(FT2_ACCESS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FT2_ACCESS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const joinedAtMsByIdentity = useMemo(() => {
    const byIdOrEmail = new Map<string, number>();
    const addTs = (key: string | undefined, ms: number | null | undefined) => {
      if (!key || !ms || !Number.isFinite(ms) || ms <= 0) return;
      const clean = key.trim().toLowerCase();
      const existing = byIdOrEmail.get(clean);
      if (!existing || ms < existing) {
        byIdOrEmail.set(clean, ms);
      }
    };
    PREPOPULATED_TEST_USERS.forEach((u) => {
      const parsed = Date.parse(u.registeredAtIso);
      if (!Number.isNaN(parsed)) {
        addTs(u.uid, parsed);
        addTs(u.email, parsed);
      }
    });
    loadLocalEmailAccounts().forEach((acc) => {
      addTs(acc.uid, acc.createdAt);
      addTs(acc.email, acc.createdAt);
    });
    return byIdOrEmail;
  }, [requests]);

  const handleGrant14Days = (req: FitnessTracker2AccessRequest) => {
    if (!isCurrentUserAuthorizedAdmin()) return;
    const next = adminGrant14DayFreeAccess(req.id, adminEmail, req.displayName);
    setRequests(next);
    onStatusNotice?.(
      `Granted Free 1-Week Trial (7 days) to Fitness Tracker for ${req.displayName} (${req.email}).`
    );
  };

  const handleRevoke = (req: FitnessTracker2AccessRequest) => {
    if (!isCurrentUserAuthorizedAdmin()) return;
    const next = adminRevoke14DayFreeAccess(req.id);
    setRequests(next);
    onStatusNotice?.(
      `Revoked Fitness Tracker free access for ${req.displayName} (${req.email}).`
    );
  };

  const handleManualGrant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCurrentUserAuthorizedAdmin()) return;
    const cleanEmail = manualEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) return;
    const next = adminGrant14DayFreeAccess(
      cleanEmail,
      adminEmail,
      manualName.trim() || cleanEmail.split('@')[0]
    );
    setRequests(next);
    onStatusNotice?.(
      `Granted Free 1-Week Trial (7 days) to Fitness Tracker for ${
        manualName.trim() || cleanEmail
      } (${cleanEmail}).`
    );
    setManualEmail('');
    setManualName('');
  };

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const approvedCount = requests.filter((r) => r.status === 'approved').length;

  if (!isCurrentUserAuthorizedAdmin()) {
    return null;
  }

  return (
    <div className="border border-slate-200 rounded-xl p-5 sm:p-6 bg-white shadow-xs space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-rose-700 mb-1">
            <Unlock className="w-3.5 h-3.5" />
            <span>Fitness Tracker · Access Control &amp; Free 1-Week Trial Approvals</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            Grant Free 1-Week Trial Access to Visitors (Fitness Tracker)
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Fitness Tracker is locked until access is requested and approved. When a visitor
            requests a Free 1-Week Trial (7 days), approve or manage their 7-day trial window here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs">
            <span className="font-mono font-bold text-amber-900 tabular-nums">{pendingCount}</span>{' '}
            <span className="text-amber-800 font-medium">Pending Requests</span>
          </div>
          <div className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
            <span className="font-mono font-bold text-emerald-900 tabular-nums">
              {approvedCount}
            </span>{' '}
            <span className="text-emerald-800 font-medium">Active 1-Week Trials</span>
          </div>
        </div>
      </div>

      {/* Direct Admin Grant Form for Any Registered Free Visitor */}
      <form
        onSubmit={handleManualGrant}
        className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-4">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Visitor Name
          </label>
          <input
            type="text"
            placeholder="e.g., Sam Free Visitor"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Visitor Email Address
          </label>
          <input
            type="email"
            required
            placeholder="e.g., client@example.com"
            value={manualEmail}
            onChange={(e) => setManualEmail(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <div className="md:col-span-3">
          <button
            type="submit"
            className="w-full py-2 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Grant 1-Week Trial</span>
          </button>
        </div>
      </form>

      {/* Requests Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white text-[11px] font-mono uppercase tracking-wider">
              <th className="py-2.5 px-3.5">Trial Applicant</th>
              <th className="py-2.5 px-3.5">Joined</th>
              <th className="py-2.5 px-3.5">Training Goal / Request Note</th>
              <th className="py-2.5 px-3.5">Preferred Mode</th>
              <th className="py-2.5 px-3.5">1-Week Trial Status</th>
              <th className="py-2.5 px-3.5 text-right">Admin Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {requests.map((req) => {
              const now = Date.now();
              const daysLeft =
                req.status === 'approved' && req.expiresAtMs && req.expiresAtMs > now
                  ? Math.ceil((req.expiresAtMs - now) / (24 * 60 * 60 * 1000))
                  : 0;
              const accountJoinedMs =
                joinedAtMsByIdentity.get(req.uid.trim().toLowerCase()) ||
                joinedAtMsByIdentity.get(req.email.trim().toLowerCase()) ||
                req.requestedAtMs;
              const joinedLabel = formatDateDdMmYyyy(accountJoinedMs);
              const requestedLabel = formatDateDdMmYyyy(req.requestedAtMs);
              return (
                <tr key={req.id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-3.5">
                    <div className="font-bold text-slate-900">{req.displayName}</div>
                    <div className="font-mono text-[11px] text-slate-500">{req.email}</div>
                  </td>
                  <td className="py-3 px-3.5 whitespace-nowrap">
                    <div className="font-mono font-semibold text-slate-800">{joinedLabel}</div>
                    {requestedLabel !== joinedLabel && (
                      <div className="text-[10px] font-mono text-slate-500">
                        Requested {requestedLabel}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3.5 max-w-xs text-slate-600">{req.goalNote}</td>
                  <td className="py-3 px-3.5">
                    <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] text-slate-700">
                      {req.preferredMode === 'exercise_only'
                        ? 'Exercise Only'
                        : 'Exercise + AI Meal Scanner'}
                    </span>
                  </td>
                  <td className="py-3 px-3.5">
                    {req.status === 'approved' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold font-mono tabular-nums text-[11px]">
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>Approved · {daysLeft}d left of 7d</span>
                      </span>
                    ) : req.status === 'pending' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-semibold font-mono text-[11px]">
                        <Clock className="w-3 h-3 text-amber-600" />
                        <span>Pending Admin Approval</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-600 font-mono text-[11px]">
                        <span>{req.status === 'revoked' ? 'Revoked' : 'Expired'}</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {req.status !== 'approved' ? (
                        <button
                          type="button"
                          onClick={() => handleGrant14Days(req)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Grant Free 1-Week Trial</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleGrant14Days(req)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs cursor-pointer"
                            title="Reset to full 7 days from today"
                          >
                            Reset 7d
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevoke(req)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs cursor-pointer"
                          >
                            Revoke
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface FitnessTracker2PageProps {
  currentUser: User | null;
  userAccessTier: UserAccessTier;
  isRecognisedByCookie: boolean;
  recognisedUserEmail?: string;
  recognisedUserName?: string;
  members: MemberProfile[];
  bookings?: Booking[];
  slots?: DiarySlot[];
  offers?: TrainingOffer[];
  onBookDiarySlot?: (slot: DiarySlot) => void;
  workoutLogs: WorkoutLog[];
  mealSchedules: MealScheduleEntry[];
  progressCheckins?: FitnessProgressEntry[];
  onLogExercise: (payload: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }) => Promise<void> | void;
  onDeleteExercise?: (workoutId: string) => Promise<void> | void;
  onCreateMealSchedule: (
    entry: Omit<MealScheduleEntry, 'id' | 'createdAt'> & { id?: string }
  ) => Promise<void>;
  onDeleteMealSchedule: (mealId: string) => Promise<void>;
  onOpenAuthModal: (mode: 'signin' | 'register') => void;
  onAuthSuccess: (user: User, message: string, tier?: UserAccessTier) => void;
  onNavigateToAdminConsole: () => void;
  onNavigateToBookingDiary?: () => void;
  onOpenAiMealTrackerPreview?: () => void;
  onOpenClaim14DayAccessPopup?: () => void;
  isRegisteredClient?: boolean;
  hasClearedTestData?: boolean;
  hasCompletedQuestionnaire?: boolean;
  onOpenQuestionnaire?: () => void;
  onClearAllTestData?: () => void;
  onNavigateToClientProfile?: () => void;
  runLogs?: RunLogEntry[];
  onSaveRunLog?: (entry: RunLogEntry, alsoLogWorkoutDiary: boolean) => Promise<void> | void;
  onRenameRunLog?: (
    runId: string,
    nextRouteName: string,
    nextNotes?: string
  ) => Promise<void> | void;
  onDeleteRunLog?: (runId: string) => Promise<void> | void;
  onUpdateRunFootage?: (runId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  cycleLogs?: CycleLogEntry[];
  onSaveCycleLog?: (entry: CycleLogEntry) => Promise<void> | void;
  onRenameCycleLog?: (
    cycleId: string,
    nextRouteName: string,
    nextNotes?: string
  ) => Promise<void> | void;
  onDeleteCycleLog?: (cycleId: string) => Promise<void> | void;
  onUpdateCycleFootage?: (cycleId: string, clips: SessionFootageClip[]) => Promise<void> | void;
  initialViewMode?:
    | 'diary'
    | 'templates'
    | 'nutrient'
    | 'runs'
    | 'aerobic'
    | 'cycling_tracker'
    | 'cycling_analytics';
}

export const FitnessTracker2Page: React.FC<FitnessTracker2PageProps> = ({
  currentUser,
  userAccessTier,
  isRecognisedByCookie,
  recognisedUserEmail,
  recognisedUserName,
  members,
  bookings = [],
  slots = [],
  offers = [],
  onBookDiarySlot,
  workoutLogs,
  mealSchedules: rawMealSchedules,
  progressCheckins = [],
  onLogExercise,
  onDeleteExercise,
  onCreateMealSchedule,
  onDeleteMealSchedule,
  onOpenAuthModal,
  onAuthSuccess,
  onNavigateToAdminConsole,
  onNavigateToBookingDiary,
  onOpenAiMealTrackerPreview,
  onOpenClaim14DayAccessPopup,
  isRegisteredClient = false,
  hasClearedTestData = false,
  hasCompletedQuestionnaire,
  onOpenQuestionnaire,
  onClearAllTestData,
  onNavigateToClientProfile,
  runLogs = [],
  onSaveRunLog,
  onRenameRunLog,
  onDeleteRunLog,
  onUpdateRunFootage,
  cycleLogs = [],
  onSaveCycleLog,
  onRenameCycleLog,
  onDeleteCycleLog,
  onUpdateCycleFootage,
  initialViewMode,
}) => {
  // 1. Access Evaluation & 14-Day Free Access Request State
  const [accessVersion, setAccessVersion] = useState<number>(0);
  const [aiMealsSyncTick, setAiMealsSyncTick] = useState<number>(0);
  const [editingRecordedMeal, setEditingRecordedMeal] = useState<MealScheduleEntry | null>(null);
  const [activeFt2View, setActiveFt2View] = useState<
    | 'diary'
    | 'templates'
    | 'nutrient'
    | 'runs'
    | 'aerobic'
    | 'cycling_tracker'
    | 'cycling_analytics'
  >(initialViewMode || 'diary');
  const [diaryWeekOffset, setDiaryWeekOffset] = useState<number>(0);

  // Free Visitor Preview Trial Tracking (Nutrient: 3 free tests; Run GPS: 1; Cycle GPS: 1)
  const [visitorTrialState, setVisitorTrialState] = useState<VisitorFreeTrialState>(() =>
    readVisitorFreeTrialState()
  );
  useEffect(() => subscribeVisitorFreeTrials(setVisitorTrialState), []);
  const [isNutrientFreePreviewOpen, setIsNutrientFreePreviewOpen] = useState<boolean>(false);
  const [freeRunViewActive, setFreeRunViewActive] = useState<boolean>(false);
  const [freeCycleViewActive, setFreeCycleViewActive] = useState<boolean>(false);

  useEffect(() => {
    if (isRegisteredClient) {
      setFreeRunViewActive(false);
      setFreeCycleViewActive(false);
    }
  }, [isRegisteredClient]);

  const [focusedAerobicLocationName, setFocusedAerobicLocationName] = useState<string | null>(null);
  const [runHistoryViewMode, setRunHistoryViewMode] = useState<'map' | 'list'>('map');
  const [focusedCycleLocationName, setFocusedCycleLocationName] = useState<string | null>(null);
  const [cycleHistoryViewMode, setCycleHistoryViewMode] = useState<'map' | 'list'>('map');

  const handleToggleRunHistoryViewMode = () => {
    const nextMode: 'map' | 'list' = runHistoryViewMode === 'map' ? 'list' : 'map';
    setRunHistoryViewMode(nextMode);
    if (activeFt2View !== 'runs') {
      setActiveFt2View('runs');
    }
  };

  const handleToggleCycleHistoryViewMode = () => {
    const nextMode: 'map' | 'list' = cycleHistoryViewMode === 'map' ? 'list' : 'map';
    setCycleHistoryViewMode(nextMode);
    if (
      activeFt2View !== 'cycling_tracker' &&
      activeFt2View !== 'cycling_analytics' &&
      activeFt2View !== 'aerobic'
    ) {
      setActiveFt2View('cycling_tracker');
    }
  };

  // ============================================================================
  // #fitness-hub LIVE RUN TRACKING SESSION STATE (Start Run / Finish Run + Weather)
  // ============================================================================
  const [activeLiveRun, setActiveLiveRun] = useState<RunLogEntry | null>(() =>
    readActiveRunSession()
  );
  const activeLiveRunRef = useRef<RunLogEntry | null>(activeLiveRun);
  useEffect(() => {
    activeLiveRunRef.current = activeLiveRun;
  }, [activeLiveRun]);

  const [liveHubRunWeather, setLiveHubRunWeather] = useState<ActivityWeatherSnapshot | null>(
    () => readActiveRunSession()?.weather || null
  );
  const [liveRunElapsedSec, setLiveRunElapsedSec] = useState<number>(() => {
    const existing = readActiveRunSession();
    if (!existing) return 0;
    const startMs = existing.startTimestampMs || Date.parse(existing.startedAtIso) || Date.now();
    return Math.max(0, Math.round((Date.now() - startMs) / 1000));
  });
  const [isAcquiringStartGps, setIsAcquiringStartGps] = useState<boolean>(false);
  const [isFinishingLiveRun, setIsFinishingLiveRun] = useState<boolean>(false);
  const [liveRunRouteNameDraft, setLiveRunRouteNameDraft] = useState<string>(
    () => readActiveRunSession()?.routeName || ''
  );
  const [setupRunTriggerTick, setSetupRunTriggerTick] = useState<number>(0);
  const [lastCompletedLiveRun, setLastCompletedLiveRun] = useState<RunLogEntry | null>(null);
  const [liveRunBanner, setLiveRunBanner] = useState<{
    type: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);
  const liveRunWatchIdRef = useRef<number | null>(null);
  const liveTestWaypointIdxRef = useRef<number>(1);
  const hasUserEditedLiveRunNameRef = useRef<boolean>(false);
  const [autoOpenRunCamTick, setAutoOpenRunCamTick] = useState<number>(0);
  const [autoOpenRideCamTick, setAutoOpenRideCamTick] = useState<number>(0);
  const [showHubLiveRunTerrainMap, setShowHubLiveRunTerrainMap] = useState<boolean>(true);
  const [focusedHubRunClipId, setFocusedHubRunClipId] = useState<string | null>(null);
  const [focusedHubRunClipNonce, setFocusedHubRunClipNonce] = useState<number>(0);
  const [showHubLiveRideTerrainMap, setShowHubLiveRideTerrainMap] = useState<boolean>(true);
  const [focusedHubRideClipId, setFocusedHubRideClipId] = useState<string | null>(null);
  const [focusedHubRideClipNonce, setFocusedHubRideClipNonce] = useState<number>(0);
  const [pendingLiveDiscardActivity, setPendingLiveDiscardActivity] = useState<'run' | 'cycle' | null>(null);

  const openProfileRunRideVault = () => {
    try {
      window.sessionStorage.setItem('jsc_open_profile_run_ride_vault', '1');
    } catch {
      // ignore storage quota
    }
    onNavigateToClientProfile?.();
  };

  useEffect(() => {
    try {
      const intent = window.sessionStorage.getItem('jsc_launch_visual_tracker_intent');
      if (!intent) return;
      window.sessionStorage.removeItem('jsc_launch_visual_tracker_intent');
      const targetId =
        intent === 'mobile_ride'
          ? 'fitness-hub-ride-options-section'
          : 'fitness-hub-run-options-section';
      window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    } catch {
      // ignore storage access
    }
  }, []);

  const stopLiveRunWatch = () => {
    if (
      liveRunWatchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(liveRunWatchIdRef.current);
      liveRunWatchIdRef.current = null;
    }
  };

  // ============================================================================
  // #fitness-hub SEPARATE LIVE CYCLING SESSION + BIKE MAKE/MODEL STATE
  // ============================================================================
  const [hubBikeMake, setHubBikeMake] = useState<string>(() => readSavedDefaultBike().make);
  const [hubBikeModel, setHubBikeModel] = useState<string>(() => readSavedDefaultBike().model);
  const [hubBikeMakeAndModelInput, setHubBikeMakeAndModelInput] = useState<string>(() => {
    const saved = readSavedDefaultBike();
    return formatBikeMakeAndModel(saved.make, saved.model);
  });
  const [hubBikeAssumptions, setHubBikeAssumptions] = useState<BikeAssumptions>(
    () => readSavedDefaultBike().assumptions
  );

  const hubBikeSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ combined: string; make: string; model: string }> = [];
    for (const ride of cycleLogs) {
      const combined = formatBikeMakeAndModel(ride.bikeMake, ride.bikeModel, ride.bikeMakeAndModel);
      const key = combined.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push({ combined, make: ride.bikeMake, model: ride.bikeModel });
      }
    }
    for (const preset of POPULAR_BIKE_PRESETS) {
      const combined = formatBikeMakeAndModel(preset.make, preset.model);
      const key = combined.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push({ combined, make: preset.make, model: preset.model });
      }
    }
    return list;
  }, [cycleLogs]);

  const [activeLiveCycle, setActiveLiveCycle] = useState<CycleLogEntry | null>(() =>
    readActiveCycleSession()
  );
  const activeLiveCycleRef = useRef<CycleLogEntry | null>(activeLiveCycle);
  useEffect(() => {
    activeLiveCycleRef.current = activeLiveCycle;
  }, [activeLiveCycle]);

  const [liveHubCycleWeather, setLiveHubCycleWeather] = useState<ActivityWeatherSnapshot | null>(
    () => readActiveCycleSession()?.weather || null
  );
  const [liveCycleElapsedSec, setLiveCycleElapsedSec] = useState<number>(() => {
    const existing = readActiveCycleSession();
    if (!existing) return 0;
    const startMs = existing.startTimestampMs || Date.parse(existing.startedAtIso) || Date.now();
    return Math.max(0, Math.round((Date.now() - startMs) / 1000));
  });
  const [isAcquiringCycleGps, setIsAcquiringCycleGps] = useState<boolean>(false);
  const [isFinishingLiveCycle, setIsFinishingLiveCycle] = useState<boolean>(false);
  const [liveCycleRouteNameDraft, setLiveCycleRouteNameDraft] = useState<string>(
    () => readActiveCycleSession()?.routeName || ''
  );
  const [setupCycleTriggerTick, setSetupCycleTriggerTick] = useState<number>(0);
  const [lastCompletedLiveCycle, setLastCompletedLiveCycle] = useState<CycleLogEntry | null>(null);
  const [liveCycleBanner, setLiveCycleBanner] = useState<{
    type: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);
  const liveCycleWatchIdRef = useRef<number | null>(null);
  const liveTestCycleWaypointIdxRef = useRef<number>(1);
  const hasUserEditedLiveCycleNameRef = useRef<boolean>(false);

  const stopLiveCycleWatch = () => {
    if (
      liveCycleWatchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(liveCycleWatchIdRef.current);
      liveCycleWatchIdRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopLiveRunWatch();
      stopLiveCycleWatch();
    };
  }, []);

  // 1-second stopwatch synchronized to recorded start timestamp while live run session is active
  useEffect(() => {
    if (!activeLiveRun || activeLiveRun.status !== 'tracking') return;
    const startMs =
      activeLiveRun.startTimestampMs || Date.parse(activeLiveRun.startedAtIso) || Date.now();
    setLiveRunElapsedSec(Math.max(1, Math.round((Date.now() - startMs) / 1000)));
    const tid = window.setInterval(() => {
      setLiveRunElapsedSec(Math.max(1, Math.round((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(tid);
  }, [activeLiveRun?.id, activeLiveRun?.status, activeLiveRun?.startTimestampMs, activeLiveRun?.startedAtIso]);

  // Real-time weather refresh every 5 minutes during an active live run
  useEffect(() => {
    if (!activeLiveRun || activeLiveRun.status !== 'tracking') return;
    const refreshRunWeather = async () => {
      const latestPt = activeLiveRun.points[activeLiveRun.points.length - 1];
      const lat = latestPt?.lat ?? activeLiveRun.startLat;
      const lng = latestPt?.lng ?? activeLiveRun.startLng;
      const w = await fetchActivityWeather(lat, lng);
      setLiveHubRunWeather(w);
      const cur = activeLiveRunRef.current;
      if (cur && cur.id === activeLiveRun.id && cur.status === 'tracking') {
        const updated = { ...cur, weather: w };
        activeLiveRunRef.current = updated;
        setActiveLiveRun(updated);
        writeActiveRunSession(updated);
      }
    };
    const tid = window.setInterval(() => {
      void refreshRunWeather();
    }, 5 * 60 * 1000);
    return () => window.clearInterval(tid);
  }, [activeLiveRun?.id, activeLiveRun?.status]);

  // 1-second stopwatch synchronized to recorded start timestamp while live cycle session is active
  useEffect(() => {
    if (!activeLiveCycle || activeLiveCycle.status !== 'tracking') return;
    const startMs =
      activeLiveCycle.startTimestampMs || Date.parse(activeLiveCycle.startedAtIso) || Date.now();
    setLiveCycleElapsedSec(Math.max(1, Math.round((Date.now() - startMs) / 1000)));
    const tid = window.setInterval(() => {
      setLiveCycleElapsedSec(Math.max(1, Math.round((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(tid);
  }, [activeLiveCycle?.id, activeLiveCycle?.status, activeLiveCycle?.startTimestampMs, activeLiveCycle?.startedAtIso]);

  // Real-time weather refresh every 5 minutes during an active live ride
  useEffect(() => {
    if (!activeLiveCycle || activeLiveCycle.status !== 'tracking') return;
    const refreshCycleWeather = async () => {
      const latestPt = activeLiveCycle.points[activeLiveCycle.points.length - 1];
      const lat = latestPt?.lat ?? activeLiveCycle.startLat;
      const lng = latestPt?.lng ?? activeLiveCycle.startLng;
      const w = await fetchActivityWeather(lat, lng);
      setLiveHubCycleWeather(w);
      const cur = activeLiveCycleRef.current;
      if (cur && cur.id === activeLiveCycle.id && cur.status === 'tracking') {
        const updated = { ...cur, weather: w };
        activeLiveCycleRef.current = updated;
        setActiveLiveCycle(updated);
        writeActiveCycleSession(updated);
      }
    };
    const tid = window.setInterval(() => {
      void refreshCycleWeather();
    }, 5 * 60 * 1000);
    return () => window.clearInterval(tid);
  }, [activeLiveCycle?.id, activeLiveCycle?.status]);

  useEffect(() => {
    if (initialViewMode) {
      setActiveFt2View(initialViewMode);
    }
  }, [initialViewMode]);

  useEffect(() => {
    const handleAiMealSync = () => setAiMealsSyncTick((t) => t + 1);
    window.addEventListener(AI_MEALS_UPDATED_EVENT, handleAiMealSync);
    window.addEventListener('storage', handleAiMealSync);
    return () => {
      window.removeEventListener(AI_MEALS_UPDATED_EVENT, handleAiMealSync);
      window.removeEventListener('storage', handleAiMealSync);
    };
  }, []);

  const resolvedHubClientName = useMemo(
    () =>
      (
        currentUser?.displayName ||
        recognisedUserName ||
        currentUser?.email?.split('@')[0] ||
        'Club Member'
      ).trim(),
    [currentUser?.displayName, recognisedUserName, currentUser?.email]
  );

  const resolvedHubTeamName = useMemo<TeamSquadName>(() => {
    const found = currentUser ? members.find((m) => m.uid === currentUser.uid) : null;
    return found?.teamName || 'Fat-Loss & Macro Titans';
  }, [currentUser, members]);

  const [isGlobalClearedLocal, setIsGlobalClearedLocal] = useState<boolean>(() =>
    isGlobalTestDataClearedFlagActive()
  );
  const [userOpenedEmptyNutrientLogger, setUserOpenedEmptyNutrientLogger] =
    useState<boolean>(false);

  useEffect(() => {
    const syncClearedFlag = () => {
      const nextCleared = isGlobalTestDataClearedFlagActive();
      setIsGlobalClearedLocal(nextCleared);
      if (nextCleared) {
        setUserOpenedEmptyNutrientLogger(false);
      }
    };
    syncClearedFlag();
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, syncClearedFlag);
    window.addEventListener('storage', syncClearedFlag);
    return () => {
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, syncClearedFlag);
      window.removeEventListener('storage', syncClearedFlag);
    };
  }, [hasClearedTestData]);

  const effectiveHasClearedTestData = Boolean(hasClearedTestData || isGlobalClearedLocal);

  const mealSchedules = useMemo(
    () =>
      getSyncedAiMealSchedulesForClient({
        existingSchedules: rawMealSchedules,
        clientUserId: currentUser?.uid || null,
        clientName: resolvedHubClientName,
        teamName: resolvedHubTeamName,
        includeSeededForRegistered: Boolean(
          (isRegisteredClient || Boolean(currentUser) || isRecognisedByCookie) &&
            !effectiveHasClearedTestData
        ),
      }),
    [
      rawMealSchedules,
      currentUser,
      resolvedHubClientName,
      resolvedHubTeamName,
      isRegisteredClient,
      isRecognisedByCookie,
      effectiveHasClearedTestData,
      aiMealsSyncTick,
    ]
  );

  // Sync Uploaded Weekly Statistics from Original Goals & Benchmark Profile
  const [clientProfilesMap, setClientProfilesMap] = useState<
    Record<string, ClientComprehensiveProfileData>
  >(() => loadAllClientComprehensiveProfiles(members));

  useEffect(() => {
    setClientProfilesMap(loadAllClientComprehensiveProfiles(members));
    const syncWeeklyStats = () => {
      setClientProfilesMap(loadAllClientComprehensiveProfiles(members));
    };
    window.addEventListener('jsc-weekly-statistics-updated', syncWeeklyStats);
    window.addEventListener('storage', syncWeeklyStats);
    return () => {
      window.removeEventListener('jsc-weekly-statistics-updated', syncWeeklyStats);
      window.removeEventListener('storage', syncWeeklyStats);
    };
  }, [members]);

  const [questionnaireCompletedLocal, setQuestionnaireCompletedLocal] = useState<boolean>(() =>
    Boolean(hasCompletedQuestionnaire || hasUserCompletedQuestionnaire(currentUser?.uid))
  );

  useEffect(() => {
    const syncQ = () => {
      setQuestionnaireCompletedLocal(
        Boolean(hasCompletedQuestionnaire || hasUserCompletedQuestionnaire(currentUser?.uid))
      );
    };
    syncQ();
    window.addEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncQ);
    window.addEventListener('collett-goal-macro-profile-updated', syncQ);
    window.addEventListener('storage', syncQ);
    return () => {
      window.removeEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, syncQ);
      window.removeEventListener('collett-goal-macro-profile-updated', syncQ);
      window.removeEventListener('storage', syncQ);
    };
  }, [hasCompletedQuestionnaire, currentUser?.uid, hasClearedTestData]);

  const isQuestionnaireDone = Boolean(
    hasCompletedQuestionnaire || questionnaireCompletedLocal
  );
  const isBlankAfterClear = Boolean(effectiveHasClearedTestData && !isQuestionnaireDone);

  const handleTriggerQuestionnaireFromTracker = () => {
    if (onOpenQuestionnaire) {
      onOpenQuestionnaire();
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('collett-open-goals-discovery-modal'));
    }
  };

  const activeClientProfile = useMemo<ClientComprehensiveProfileData | null>(() => {
    if (isBlankAfterClear) {
      return null;
    }
    if (currentUser?.uid && clientProfilesMap[currentUser.uid]) {
      return clientProfilesMap[currentUser.uid];
    }
    if (hasClearedTestData) {
      return null;
    }
    const firstMemberUid = members[0]?.uid;
    if (firstMemberUid && clientProfilesMap[firstMemberUid]) {
      return clientProfilesMap[firstMemberUid];
    }
    const all = Object.values(clientProfilesMap);
    return all.length > 0 ? all[0] : null;
  }, [currentUser, clientProfilesMap, members, hasClearedTestData, isBlankAfterClear]);

  useEffect(() => {
    const handleAccessChange = () => setAccessVersion((v) => v + 1);
    window.addEventListener(FT2_ACCESS_UPDATED_EVENT, handleAccessChange);
    window.addEventListener('storage', handleAccessChange);
    return () => {
      window.removeEventListener(FT2_ACCESS_UPDATED_EVENT, handleAccessChange);
      window.removeEventListener('storage', handleAccessChange);
    };
  }, []);

  const accessEval = useMemo(
    () =>
      evaluateUserFitnessTracker2Access({
        uid: isRegisteredClient ? currentUser?.uid : undefined,
        email: isRegisteredClient ? currentUser?.email : undefined,
        accessTier: isRegisteredClient ? userAccessTier : 'free',
        cookieRecognisedEmail: isRegisteredClient ? recognisedUserEmail : undefined,
      }),
    [isRegisteredClient, currentUser, userAccessTier, recognisedUserEmail, accessVersion]
  );

  // Free Visitor Registration & 14-Day Access Request Form State
  const [regName, setRegName] = useState<string>(recognisedUserName || '');
  const [regEmail, setRegEmail] = useState<string>(
    recognisedUserEmail && recognisedUserEmail !== 'free.user@collettpt.co.uk'
      ? recognisedUserEmail
      : ''
  );
  const [regGoalNote, setRegGoalNote] = useState<string>(
    'I would like to request access for a Free 1-Week Trial to Fitness Tracker to track my workouts and meals.'
  );
  const [regPreferredMode, setRegPreferredMode] = useState<'exercise_only' | 'combined'>(
    'combined'
  );
  const [isRegModeDropdownOpen, setIsRegModeDropdownOpen] = useState<boolean>(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regSuccessNotice, setRegSuccessNotice] = useState<string | null>(null);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState<boolean>(false);

  // 2. Mode Selection State ('exercise_only' | 'combined', defaults to 'combined')
  const [trackingMode, setTrackingMode] = useState<FitnessTracker2TrackingMode>(() => {
    const saved = loadSavedFitnessTracker2Mode();
    return saved === 'exercise_only' ? 'exercise_only' : 'combined';
  });

  // 3. Exercise Logger State (Strictly Exercise Metrics Only — No Assumed Calories/Protein)
  const [exerciseChoice, setExerciseChoice] =
    useState<CommonExerciseName>('Barbell Back Squat');
  const [customExerciseName, setCustomExerciseName] = useState<string>('');
  const [exerciseDateIso, setExerciseDateIso] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [exerciseSets, setExerciseSets] = useState<string>('4');
  const [exerciseReps, setExerciseReps] = useState<string>('8');
  const [exerciseWeightKg, setExerciseWeightKg] = useState<string>('80');
  const [exerciseDurationMins, setExerciseDurationMins] = useState<string>('45');
  const [exerciseRpe, setExerciseRpe] = useState<string>('8');
  const [exerciseNotes, setExerciseNotes] = useState<string>(
    'Controlled tempo · Full range of motion'
  );
  const [exerciseFilterQuery, setExerciseFilterQuery] = useState<string>('');
  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);

  // Workout Templates & Daily Log Staging Queue State
  const [availableCustomTemplates, setAvailableCustomTemplates] = useState<WorkoutTemplate[]>(() =>
    readStoredCustomWorkoutTemplates()
  );
  const customTemplatesCount = availableCustomTemplates.length;
  const pinnedRecurringTemplates = useMemo(
    () => availableCustomTemplates.filter((t) => Boolean(t.isRecurring)),
    [availableCustomTemplates]
  );
  const [loadedDailyTemplate, setLoadedDailyTemplate] = useState<WorkoutTemplate | null>(null);
  const [stagedDailyExercises, setStagedDailyExercises] = useState<StagedDailyTemplateExercise[]>(
    []
  );
  const [activeFormExerciseIndex, setActiveFormExerciseIndex] = useState<number>(0);
  const [isQuickSaveFormTemplateOpen, setIsQuickSaveFormTemplateOpen] = useState<boolean>(false);
  const [quickSaveFormTemplateName, setQuickSaveFormTemplateName] = useState<string>('');
  const [quickSaveIsRecurring, setQuickSaveIsRecurring] = useState<boolean>(true);
  const [quickSaveRecurringSchedule, setQuickSaveRecurringSchedule] =
    useState<string>('Weekly Routine');
  const [quickSaveIncludeSessionSet, setQuickSaveIncludeSessionSet] = useState<boolean>(false);

  useEffect(() => {
    const syncCustomTemplates = () => {
      setAvailableCustomTemplates(readStoredCustomWorkoutTemplates());
    };
    window.addEventListener(WORKOUT_TEMPLATES_UPDATED_EVENT, syncCustomTemplates);
    window.addEventListener('collett-external-workout-template-saved', syncCustomTemplates);
    window.addEventListener('storage', syncCustomTemplates);
    return () => {
      window.removeEventListener(WORKOUT_TEMPLATES_UPDATED_EVENT, syncCustomTemplates);
      window.removeEventListener('collett-external-workout-template-saved', syncCustomTemplates);
      window.removeEventListener('storage', syncCustomTemplates);
    };
  }, []);

  // 4. AI Meal Scanner State (Only active when trackingMode === 'combined')
  const [mealDateIso, setMealDateIso] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [mealTimeLabel, setMealTimeLabel] = useState<string>('12:45');
  const [mealSlot, setMealSlot] = useState<MealSlotType>('Lunch');
  const [detectedMealPhotoExifInfo, setDetectedMealPhotoExifInfo] = useState<string | null>(null);
  const [mealDescriptionText, setMealDescriptionText] = useState<string>('');
  const [mealPhotoDataUrl, setMealPhotoDataUrl] = useState<string>('');
  const [mealPhotoMimeType, setMealPhotoMimeType] = useState<string>('image/jpeg');
  const [mealPhotoFileName, setMealPhotoFileName] = useState<string>('');

  // Editable AI / Manual Macro Breakdown for Current Meal Entry
  const [hasAnalyzedDraft, setHasAnalyzedDraft] = useState<boolean>(false);
  const [draftMealTitle, setDraftMealTitle] = useState<string>('');
  const [draftCaloriesKcal, setDraftCaloriesKcal] = useState<string>(() =>
    effectiveHasClearedTestData ? '0' : '520'
  );
  const [draftProteinGrams, setDraftProteinGrams] = useState<string>(() =>
    effectiveHasClearedTestData ? '0' : '42'
  );
  const [draftCarbsGrams, setDraftCarbsGrams] = useState<string>(() =>
    effectiveHasClearedTestData ? '0' : '48'
  );
  const [draftFatGrams, setDraftFatGrams] = useState<string>(() =>
    effectiveHasClearedTestData ? '0' : '14'
  );
  const [draftFibreGrams, setDraftFibreGrams] = useState<string>(() =>
    effectiveHasClearedTestData ? '0' : '6'
  );
  const [draftAiSummary, setDraftAiSummary] = useState<string>('');
  const [isAnalyzingMealAi, setIsAnalyzingMealAi] = useState<boolean>(false);
  const [isSavingMeal, setIsSavingMeal] = useState<boolean>(false);

  // 5. Strict On-Demand Camera State (NEVER requested on page load or app visit!)
  const uploadFileInputRef = useRef<HTMLInputElement | null>(null);
  const fallbackCameraInputRef = useRef<HTMLInputElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const activeCameraStreamRef = useRef<MediaStream | null>(null);
  const [isCameraModalOpen, setIsCameraModalOpen] = useState<boolean>(false);
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState<boolean>(false);
  const [isRequestingCameraPermission, setIsRequestingCameraPermission] =
    useState<boolean>(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>(
    'environment'
  );

  // Ensure any camera stream is stopped if component unmounts
  useEffect(() => {
    return () => {
      if (activeCameraStreamRef.current) {
        activeCameraStreamRef.current.getTracks().forEach((t) => t.stop());
        activeCameraStreamRef.current = null;
      }
    };
  }, []);

  const stopCameraStream = () => {
    if (activeCameraStreamRef.current) {
      activeCameraStreamRef.current.getTracks().forEach((t) => t.stop());
      activeCameraStreamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setIsCameraModalOpen(false);
    setIsRequestingCameraPermission(false);
  };

  // ONLY request camera access at this exact point when the user clicks "Take Photo of Meal with Camera"
  const handleRequestCameraForMealPhoto = async (
    preferredFacing: 'environment' | 'user' = cameraFacingMode
  ) => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      fallbackCameraInputRef.current?.click();
      return;
    }

    setIsRequestingCameraPermission(true);
    setStatusFeedback({
      type: 'info',
      text: 'Requesting camera permission now for your meal photo — please allow camera access in your browser prompt.',
    });

    try {
      if (activeCameraStreamRef.current) {
        activeCameraStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: preferredFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      activeCameraStreamRef.current = stream;
      setCameraFacingMode(preferredFacing);
      setIsCameraModalOpen(true);
      setIsRequestingCameraPermission(false);

      setTimeout(() => {
        if (liveVideoRef.current && activeCameraStreamRef.current) {
          liveVideoRef.current.srcObject = activeCameraStreamRef.current;
          liveVideoRef.current.play().catch(() => {
            // ignore autoplay error
          });
        }
      }, 60);
    } catch {
      setIsRequestingCameraPermission(false);
      setIsCameraModalOpen(false);
      setStatusFeedback({
        type: 'warning',
        text: 'Live camera permission was declined or blocked by your browser — opening device photo capture fallback.',
      });
      fallbackCameraInputRef.current?.click();
    }
  };

  const handleCapturePhotoFromLiveCamera = async () => {
    const videoEl = liveVideoRef.current;
    if (!videoEl) return;

    const rawW = videoEl.videoWidth || 640;
    const rawH = videoEl.videoHeight || 480;
    const maxDim = Math.max(rawW, rawH);
    const scale = maxDim > 640 ? 640 / maxDim : 1;
    const w = Math.max(64, Math.round(rawW * scale));
    const h = Math.max(64, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(videoEl, 0, 0, w, h);
    const capturedDataUrl = canvas.toDataURL('image/jpeg', 0.84);
    stopCameraStream();

    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const assumedSlot = assumeMealSlotFromTimeLabel(timeStr);
    setMealDateIso(todayIso);
    setMealTimeLabel(timeStr);
    setMealSlot(assumedSlot);
    setDetectedMealPhotoExifInfo(
      `Camera Capture Timestamp (${formatDateDdMmYyyy(todayIso)} at ${timeStr}) → Assumed ${assumedSlot}`
    );
    setMealPhotoDataUrl(capturedDataUrl);
    setMealPhotoMimeType('image/jpeg');
    setMealPhotoFileName(`Camera Meal Capture (${timeStr})`);

    await runAiMealAnalysis({
      descriptionText: mealDescriptionText,
      photoDataUrl: capturedDataUrl,
      mimeType: 'image/jpeg',
    });
  };

  const handleUploadMealPhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCameraStream();

    try {
      const [exifInfo, compressed] = await Promise.all([
        extractMealPhotoTimestampAndSlot(file),
        compressMealImageFile(file),
      ]);
      const { dataUrl, mimeType } = compressed;
      setMealPhotoDataUrl(dataUrl);
      setMealPhotoMimeType(mimeType);
      setMealPhotoFileName(file.name);

      // Prepopulate Meal Date, Time, and assumed Meal Slot from original photo EXIF / timestamp
      setMealDateIso(exifInfo.dateIso);
      setMealTimeLabel(exifInfo.timeLabel);
      setMealSlot(exifInfo.assumedMealSlot);
      setDetectedMealPhotoExifInfo(
        `${exifInfo.sourceDescription} → Assumed ${exifInfo.assumedMealSlot}`
      );

      const cleanHintFromName = file.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .replace(
          /\b(img|dsc|pxl|screenshot|whatsapp|image|photo|pic|download|capture|untitled|file)\b/gi,
          ' '
        )
        .replace(/\b\d+\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const effectiveDesc =
        mealDescriptionText.trim() ||
        (cleanHintFromName.length > 2 ? cleanHintFromName : '');
      if (!mealDescriptionText.trim() && effectiveDesc) {
        setMealDescriptionText(effectiveDesc);
      }

      await runAiMealAnalysis({
        descriptionText: effectiveDesc,
        photoDataUrl: dataUrl,
        mimeType,
      });
    } catch {
      setStatusFeedback({
        type: 'warning',
        text: 'Could not read that image file. Please try another photo.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const consumeNutrientFreeTestOrBlock = (actionLabel: string): boolean => {
    if (accessEval.hasAccess) return true;
    void visitorTrialState;
    void NUTRIENT_FREE_TEST_LIMIT;
    void consumeNutrientFreeTest;
    setStatusFeedback({
      type: 'warning',
      text: `Request access for a Free 1-Week Trial to unlock ${actionLabel} and full meal, macro, run & cycle tracking.`,
    });
    if (onOpenClaim14DayAccessPopup) {
      onOpenClaim14DayAccessPopup();
    }
    return false;
  };

  const runAiMealAnalysis = async (params: {
    descriptionText: string;
    photoDataUrl?: string;
    mimeType?: string;
  }) => {
    const cleanDesc = params.descriptionText.trim();
    const cleanPhoto = params.photoDataUrl || mealPhotoDataUrl;
    if (!cleanDesc && !cleanPhoto) {
      setStatusFeedback({
        type: 'warning',
        text: 'Please enter a meal description or upload/take a meal photo first.',
      });
      return;
    }

    if (!accessEval.hasAccess && !consumeNutrientFreeTestOrBlock('AI Meal Analysis')) {
      return;
    }

    setIsAnalyzingMealAi(true);
    setStatusFeedback({
      type: 'info',
      text: cleanPhoto
        ? 'JSC-PT AI is analysing your meal photo and description to estimate calories, protein, carbs & fats...'
        : 'JSC-PT AI is analysing your written meal description to estimate calories, protein, carbs & fats...',
    });

    try {
      const base64Only = cleanPhoto.includes(',') ? cleanPhoto.split(',')[1] || '' : '';
      const quotaUserKey = getClientQuotaUserKey(
        currentUser?.uid,
        currentUser?.email || recognisedUserEmail
      );
      const isPrivilegedFt2Tier =
        userAccessTier === 'paid' ||
        userAccessTier === 'paying_user' ||
        userAccessTier === 'admin' ||
        userAccessTier === 'developer';
      const isFree14DayFt2Tier =
        isRegisteredClient &&
        userAccessTier === 'free' &&
        accessEval.reason === 'free_14_day_trial_active';
      const effectiveQuotaTier = isPrivilegedFt2Tier
        ? 'unlimited'
        : isFree14DayFt2Tier
          ? 'free_14_day_trial'
          : 'unregistered_visitor';
      const res = await fetch('/api/meals/analyze-photo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-jsc-user-key': quotaUserKey,
          'x-jsc-user-tier': effectiveQuotaTier,
        },
        body: JSON.stringify({
          imageBase64: base64Only,
          mimeType: params.mimeType || mealPhotoMimeType || 'image/jpeg',
          mealSlot,
          userContextNote: cleanDesc,
          quotaUserKey,
          userTier: effectiveQuotaTier,
        }),
      });

      const responseData = await res.json().catch(() => ({}));
      if (res.status === 429 && responseData?.errorCode === 'FAIR_USAGE_LIMIT_REACHED') {
        setStatusFeedback({
          type: 'warning',
          text:
            responseData?.error ||
            'You have used your complimentary visitor previews. Register to unlock unlimited AI Meal Scanner access during your 7-Day Free Access period.',
        });
        return;
      }

      if (res.ok) {
        const totals = responseData?.totals || {};
        const resolvedTitle =
          String(responseData?.mealTitle || '').trim() ||
          cleanDesc.slice(0, 80) ||
          `${mealSlot} Meal Entry`;
        const resolvedKcal = Math.max(
          50,
          Math.round(Number(totals.caloriesKcal) || 500)
        );
        const resolvedProtein = Math.max(
          0,
          Math.round(Number(totals.proteinGrams) || 35)
        );
        const resolvedCarbs = Math.max(0, Math.round(Number(totals.carbsGrams) || 45));
        const resolvedFat = Math.max(0, Math.round(Number(totals.fatGrams) || 15));
        const resolvedFibre = Math.max(0, Math.round(Number(totals.fibreGrams) || 5));

        setDraftMealTitle(resolvedTitle);
        setDraftCaloriesKcal(String(resolvedKcal));
        setDraftProteinGrams(String(resolvedProtein));
        setDraftCarbsGrams(String(resolvedCarbs));
        setDraftFatGrams(String(resolvedFat));
        setDraftFibreGrams(String(resolvedFibre));
        setDraftAiSummary(
          String(
            responseData?.assumptionSummary ||
              responseData?.coachingAssessment ||
              'AI calculated macros from your meal entry.'
          )
        );
        setHasAnalyzedDraft(true);
        setStatusFeedback({
          type: 'success',
          text: `AI analysed "${resolvedTitle}" (${resolvedKcal} kcal · ${resolvedProtein}g Protein · ${resolvedCarbs}g Carbs · ${resolvedFat}g Fat). Click "Record Meal to Log" below to save!`,
        });
        return;
      }
      throw new Error(responseData?.error || `Server returned ${res.status}`);
    } catch (err) {
      if (cleanPhoto) {
        setStatusFeedback({
          type: 'warning',
          text:
            err instanceof Error
              ? err.message
              : 'Live AI photo analysis could not complete right now. Please try again.',
        });
        return;
      }
      const fallbackMacros = estimateMacrosFromTextDescription(
        cleanDesc || mealPhotoFileName || mealSlot
      );
      const fallbackTitle =
        cleanDesc.slice(0, 80) || mealPhotoFileName || `${mealSlot} Logged Meal`;
      setDraftMealTitle(fallbackTitle);
      setDraftCaloriesKcal(String(fallbackMacros.caloriesKcal));
      setDraftProteinGrams(String(fallbackMacros.proteinGrams));
      setDraftCarbsGrams(String(fallbackMacros.carbsGrams));
      setDraftFatGrams(String(fallbackMacros.fatGrams));
      setDraftFibreGrams(String(fallbackMacros.fibreGrams));
      setDraftAiSummary(
        'Estimated calories, protein, carbs, and fats from your meal description.'
      );
      setHasAnalyzedDraft(true);
      setStatusFeedback({
        type: 'info',
        text: `Estimated macros for "${fallbackTitle}" (${fallbackMacros.caloriesKcal} kcal · ${fallbackMacros.proteinGrams}g Protein). Review or click "Record Meal to Log" to save.`,
      });
    } finally {
      setIsAnalyzingMealAi(false);
    }
  };

  // Directly record meal (from description and/or photo) in one click
  const handleRecordMealEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessEval.hasAccess) {
      setStatusFeedback({
        type: 'warning',
        text: 'Request access for a Free 1-Week Trial (7 days) to unlock meal logging and full nutrition tracking.',
      });
      if (onOpenClaim14DayAccessPopup) {
        onOpenClaim14DayAccessPopup();
      }
      return;
    }

    const cleanDesc = mealDescriptionText.trim();
    if (!cleanDesc && !mealPhotoDataUrl && !draftMealTitle.trim()) {
      setStatusFeedback({
        type: 'warning',
        text: 'Please enter a meal description or upload/take a photo of your meal to record it.',
      });
      return;
    }

    if (!accessEval.hasAccess && !consumeNutrientFreeTestOrBlock('Record Meal to Log')) {
      return;
    }

    setIsSavingMeal(true);
    try {
      const autoMacros = !hasAnalyzedDraft
        ? estimateMacrosFromTextDescription(cleanDesc || draftMealTitle || mealSlot)
        : null;

      const finalTitle = (
        draftMealTitle.trim() ||
        cleanDesc.slice(0, 90) ||
        mealPhotoFileName ||
        `${mealSlot} Meal`
      ).slice(0, 140);

      const finalItemsSummary = (
        cleanDesc ||
        draftAiSummary ||
        `${finalTitle} (${mealPhotoDataUrl ? 'With Meal Photo' : 'Text Description Entry'})`
      ).slice(0, 500);

      const finalCalories = autoMacros
        ? autoMacros.caloriesKcal
        : Math.max(0, Math.round(Number(draftCaloriesKcal) || 0));
      const finalProtein = autoMacros
        ? autoMacros.proteinGrams
        : Math.max(0, Math.round(Number(draftProteinGrams) || 0));
      const finalCarbs = autoMacros
        ? autoMacros.carbsGrams
        : Math.max(0, Math.round(Number(draftCarbsGrams) || 0));
      const finalFat = autoMacros
        ? autoMacros.fatGrams
        : Math.max(0, Math.round(Number(draftFatGrams) || 0));
      const finalFibre = autoMacros
        ? autoMacros.fibreGrams
        : Math.max(0, Math.round(Number(draftFibreGrams) || 0));

      const userNameClean =
        currentUser?.displayName ||
        recognisedUserName ||
        currentUser?.email?.split('@')[0] ||
        'Paid Client';

      await onCreateMealSchedule({
        userId: currentUser?.uid || 'client_personal_log',
        userName: userNameClean,
        teamName: 'Fat-Loss & Macro Titans' as TeamSquadName,
        dateIso: mealDateIso,
        mealSlot,
        scheduleTitle: finalTitle,
        itemsSummary: finalItemsSummary,
        caloriesKcal: finalCalories,
        proteinGrams: finalProtein,
        carbsGrams: finalCarbs,
        fatGrams: finalFat,
        fibreGrams: finalFibre,
        waterLitres: 0,
        sharedWithTeam: true,
        visibility: 'community',
        photoDataUrl: mealPhotoDataUrl || undefined,
      });

      setMealDescriptionText('');
      setMealPhotoDataUrl('');
      setMealPhotoFileName('');
      setDraftMealTitle('');
      setDraftAiSummary('');
      setHasAnalyzedDraft(false);

      setStatusFeedback({
        type: 'success',
        text: `Recorded meal "${finalTitle}" (${finalCalories} kcal · ${finalProtein}g Protein · ${finalCarbs}g Carbs · ${finalFat}g Fat) to your Fitness Tracker log!`,
      });
    } finally {
      setIsSavingMeal(false);
    }
  };

  // Handle Free Visitor Registration & Free 1-Week Trial Access Request
  const handleFreeVisitorRegisterAndRequest14Days = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegSuccessNotice(null);

    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanName = regName.trim() || cleanEmail.split('@')[0] || 'Registered Visitor';

    if (!isValidEmailAddress(cleanEmail)) {
      setRegError('Please enter a valid email address to request a Free 1-Week Trial.');
      return;
    }

    setIsSubmittingRequest(true);
    try {
      let verificationEmailSent = false;
      try {
        await requestNewClientRegistrationEmail(cleanEmail, cleanName, true);
        verificationEmailSent = true;
      } catch {
        // Account may already exist; still record cookie and 1-week trial request
      }
      setRegisteredUserCookie(cleanEmail, cleanName);

      const isAlreadyConfirmedUser = Boolean(
        currentUser?.emailVerified &&
          (currentUser.email || '').trim().toLowerCase() === cleanEmail
      );
      const createdReq = submitFreeVisitor14DayAccessRequest({
        uid: currentUser?.uid || `free_vis_${Date.now()}`,
        email: cleanEmail,
        displayName: cleanName,
        goalNote: regGoalNote,
        preferredMode: regPreferredMode,
        emailConfirmed: isAlreadyConfirmedUser,
      });

      saveFitnessTracker2Mode(regPreferredMode);
      setTrackingMode(regPreferredMode);
      setAccessVersion((v) => v + 1);
      setRegSuccessNotice(
        createdReq.status === 'approved'
          ? `Your Free 7-Day Access for ${createdReq.email} has been automatically approved! Fitness Tracker is unlocked for 7 days.`
          : verificationEmailSent
            ? `A verification email has been sent to ${createdReq.email}. As soon as you confirm your email address and set your password, your Free 7-Day Access will be automatically approved!`
            : `Your Free 7-Day Access request for ${createdReq.email} is saved — confirm your registered email address to automatically unlock your 7-day trial!`
      );
      triggerMacroGoalQuestionnaire({
        triggerSource: 'registration',
        clientName: cleanName,
      });
    } catch (err) {
      setRegError(
        err instanceof Error ? err.message : 'Unable to submit Free 1-Week Trial request.'
      );
    } finally {
      setIsSubmittingRequest(false);
    }
  };


  // Exercise Submission Handler
  const handleExerciseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const setsNum = Math.max(1, Math.min(25, parseInt(exerciseSets || '4', 10) || 4));
    const repsNum = Math.max(1, Math.min(100, parseInt(exerciseReps || '8', 10) || 8));
    const weightNum = Math.max(
      0,
      Math.min(500, Math.round(parseFloat(exerciseWeightKg || '0') || 0))
    );
    const durationNum = Math.max(
      1,
      Math.min(240, parseInt(exerciseDurationMins || '45', 10) || 45)
    );
    const rpeNum = Math.max(1, Math.min(10, parseInt(exerciseRpe || '8', 10) || 8));

    const customClean = customExerciseName.trim();
    const noteParts = [
      customClean ? `Custom Exercise: ${customClean}` : '',
      `Duration: ${durationNum}m`,
      `RPE ${rpeNum}/10`,
      exerciseNotes.trim(),
    ].filter(Boolean);

    await onLogExercise({
      exerciseName: exerciseChoice,
      dateIso: exerciseDateIso,
      sets: setsNum,
      reps: repsNum,
      weightKg: weightNum,
      notes: noteParts.join(' · '),
    });

    // If logging from an active loaded routine in the form, mark current exercise recorded & advance to next
    if (stagedDailyExercises.length > 0 && stagedDailyExercises[activeFormExerciseIndex]) {
      const currentRowId = stagedDailyExercises[activeFormExerciseIndex].id;
      const updatedQueue = stagedDailyExercises.map((row) =>
        row.id === currentRowId ? { ...row, recorded: true } : row
      );
      setStagedDailyExercises(updatedQueue);

      const nextUnrecordedIdx = updatedQueue.findIndex(
        (row, idx) => idx > activeFormExerciseIndex && !row.recorded
      );
      if (nextUnrecordedIdx !== -1) {
        setActiveFormExerciseIndex(nextUnrecordedIdx);
        handlePopulateFormFromTemplateItem(updatedQueue[nextUnrecordedIdx], nextUnrecordedIdx);
      } else {
        setCustomExerciseName('');
      }
    } else {
      setCustomExerciseName('');
    }

    setStatusFeedback({
      type: 'success',
      text: `Recorded Exercise: ${customClean || exerciseChoice} — ${setsNum} sets × ${repsNum} reps @ ${weightNum} kg (${(
        setsNum *
        repsNum *
        weightNum
      ).toLocaleString()} kg volume).`,
    });
  };

  // Populate single-exercise form from a staged template exercise item
  const handlePopulateFormFromTemplateItem = (
    item: StagedDailyTemplateExercise,
    explicitIndex?: number
  ) => {
    const rawNotes = (item.notes || '').trim();
    if (rawNotes.startsWith('Custom Exercise:')) {
      const parts = rawNotes.split(' · ');
      const customPart = parts[0].replace('Custom Exercise:', '').trim();
      const remainingNotes = parts.slice(1).join(' · ').trim();
      setCustomExerciseName(customPart);
      setExerciseNotes(remainingNotes || 'Loaded from Workout Template');
    } else {
      setCustomExerciseName(item.customExerciseLabel || '');
      setExerciseNotes(rawNotes || 'Loaded from Workout Template');
    }
    setExerciseChoice(item.exerciseName);
    setExerciseSets(String(item.sets));
    setExerciseReps(String(item.reps));
    setExerciseWeightKg(String(item.weightKg));
    if (typeof explicitIndex === 'number') {
      setActiveFormExerciseIndex(explicitIndex);
    } else {
      const idx = stagedDailyExercises.findIndex((row) => row.id === item.id);
      if (idx !== -1) setActiveFormExerciseIndex(idx);
    }
  };

  // Load any saved Workout Template into the Daily Log staging queue & logger form
  const handleLoadTemplateIntoDailyLog = (
    template: WorkoutTemplate,
    navigateToDiary = false,
    overrideDateIso?: string
  ) => {
    const targetDate = overrideDateIso || exerciseDateIso;
    if (overrideDateIso) {
      setExerciseDateIso(overrideDateIso);
      setMealDateIso(overrideDateIso);
    }

    const cloned: StagedDailyTemplateExercise[] = template.exercises.map((ex, idx) => ({
      ...ex,
      id: `${template.id}_daily_${Date.now()}_${idx}`,
      recorded: false,
    }));

    setLoadedDailyTemplate(template);
    setStagedDailyExercises(cloned);
    setActiveFormExerciseIndex(0);
    if (cloned[0]) {
      handlePopulateFormFromTemplateItem(cloned[0], 0);
    }
    if (template.isCustom) {
      void recordWorkoutTemplateUsage(template, targetDate);
    }

    setStatusFeedback({
      type: 'success',
      text: `Loaded "${template.name}" (${cloned.length} exercises) into your Daily Log for ${formatDateDdMmYyyy(
        targetDate
      )}. Adjust sets/weights if needed or click Record.`,
    });

    if (navigateToDiary) {
      setActiveFt2View('diary');
      window.setTimeout(() => {
        const el = document.getElementById('ft2-daily-log-template-loader');
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  // Quick-record an entire Workout Template directly into the Daily Log
  const handleQuickRecordTemplateToDailyLog = async (
    template: WorkoutTemplate,
    targetDateIso: string
  ) => {
    let totalVol = 0;
    for (const ex of template.exercises) {
      const s = Math.max(1, Math.min(20, Math.round(ex.sets || 1)));
      const r = Math.max(1, Math.min(100, Math.round(ex.reps || 1)));
      const w = Math.max(0, Math.min(500, Math.round(ex.weightKg || 0)));
      totalVol += s * r * w;
      await onLogExercise({
        exerciseName: ex.exerciseName,
        dateIso: targetDateIso,
        sets: s,
        reps: r,
        weightKg: w,
        notes: (ex.notes || `Template: ${template.name}`).slice(0, 240),
      });
    }
    if (template.isCustom) {
      void recordWorkoutTemplateUsage(template, targetDateIso);
    }
    setStatusFeedback({
      type: 'success',
      text: `Quick-recorded "${template.name}" (${template.exercises.length} exercises · ${totalVol.toLocaleString()} kg total volume) to Daily Log for ${formatDateDdMmYyyy(
        targetDateIso
      )}.`,
    });
  };

  // Record a single staged exercise from the loaded template queue
  const handleRecordSingleStagedExercise = async (rowId: string) => {
    const target = stagedDailyExercises.find((item) => item.id === rowId);
    if (!target) return;
    const s = Math.max(1, Math.min(20, Math.round(target.sets || 1)));
    const r = Math.max(1, Math.min(100, Math.round(target.reps || 1)));
    const w = Math.max(0, Math.min(500, Math.round(target.weightKg || 0)));
    await onLogExercise({
      exerciseName: target.exerciseName,
      dateIso: exerciseDateIso,
      sets: s,
      reps: r,
      weightKg: w,
      notes: (
        target.notes ||
        (loadedDailyTemplate ? `Template: ${loadedDailyTemplate.name}` : 'Workout Template Set')
      ).slice(0, 240),
    });
    setStagedDailyExercises((prev) =>
      prev.map((item) => (item.id === rowId ? { ...item, recorded: true } : item))
    );
    setStatusFeedback({
      type: 'success',
      text: `Recorded ${target.exerciseName} (${s} × ${r} @ ${w} kg) to Daily Log for ${formatDateDdMmYyyy(
        exerciseDateIso
      )}.`,
    });
  };

  // Record all remaining (or all) staged exercises in the loaded template queue
  const handleRecordAllStagedExercises = async () => {
    const unrecorded = stagedDailyExercises.filter((ex) => !ex.recorded);
    const batch = unrecorded.length > 0 ? unrecorded : stagedDailyExercises;
    if (batch.length === 0) return;

    let batchVol = 0;
    for (const item of batch) {
      const s = Math.max(1, Math.min(20, Math.round(item.sets || 1)));
      const r = Math.max(1, Math.min(100, Math.round(item.reps || 1)));
      const w = Math.max(0, Math.min(500, Math.round(item.weightKg || 0)));
      batchVol += s * r * w;
      await onLogExercise({
        exerciseName: item.exerciseName,
        dateIso: exerciseDateIso,
        sets: s,
        reps: r,
        weightKg: w,
        notes: (
          item.notes ||
          (loadedDailyTemplate ? `Template: ${loadedDailyTemplate.name}` : 'Workout Template Set')
        ).slice(0, 240),
      });
    }

    setStagedDailyExercises((prev) => prev.map((item) => ({ ...item, recorded: true })));
    setStatusFeedback({
      type: 'success',
      text: `Recorded ${batch.length} ${
        batch.length === 1 ? 'exercise' : 'exercises'
      } (${batchVol.toLocaleString()} kg volume) to Daily Log for ${formatDateDdMmYyyy(
        exerciseDateIso
      )}.`,
    });
  };

  // Save the current staged queue as a reusable Custom Workout Template
  const handleSaveStagedQueueAsTemplate = (name: string) => {
    if (stagedDailyExercises.length === 0) return;
    const saved = saveMultiExerciseWorkoutRoutine({
      routineName: name,
      focusCategory: loadedDailyTemplate?.focusCategory || 'Custom Routine',
      description: `Saved from Daily Log queue (${stagedDailyExercises.length} exercises).`,
      isRecurring: true,
      recurringScheduleLabel: loadedDailyTemplate?.recurringScheduleLabel || 'Weekly Routine',
      userId: currentUser?.uid,
      exercises: stagedDailyExercises.map((ex) => ({
        exerciseName: ex.exerciseName,
        sets: ex.sets,
        reps: ex.reps,
        weightKg: ex.weightKg,
        notes: ex.notes,
      })),
    });
    setLoadedDailyTemplate(saved);
    setStatusFeedback({
      type: 'success',
      text: `Saved recurring custom workout template "${saved.name}" (${saved.exercises.length} exercises).`,
    });
  };

  const todayLoggedExercisesForDate = useMemo(
    () => workoutLogs.filter((w) => w.dateIso === exerciseDateIso),
    [workoutLogs, exerciseDateIso]
  );

  // Save the current single-exercise OR multi-exercise daily session as a Custom Workout Template
  const handleSaveCurrentFormAsTemplate = () => {
    const setsNum = Math.max(1, Math.min(20, parseInt(exerciseSets || '4', 10) || 4));
    const repsNum = Math.max(1, Math.min(100, parseInt(exerciseReps || '8', 10) || 8));
    const weightNum = Math.max(
      0,
      Math.min(500, Math.round(parseFloat(exerciseWeightKg || '0') || 0))
    );
    const customClean = customExerciseName.trim();
    const composedNotes = [
      customClean ? `Custom Exercise: ${customClean}` : '',
      exerciseNotes.trim(),
    ]
      .filter(Boolean)
      .join(' · ');

    if (
      quickSaveIncludeSessionSet &&
      (stagedDailyExercises.length > 1 || todayLoggedExercisesForDate.length > 0)
    ) {
      const combinedExercises =
        stagedDailyExercises.length > 1
          ? stagedDailyExercises.map((ex) => ({
              exerciseName: ex.exerciseName,
              sets: ex.sets,
              reps: ex.reps,
              weightKg: ex.weightKg,
              notes: ex.notes,
            }))
          : [
              ...todayLoggedExercisesForDate.map((w) => ({
                exerciseName: w.exerciseName,
                sets: w.sets,
                reps: w.reps,
                weightKg: w.weightKg,
                notes: w.notes,
              })),
              {
                exerciseName: exerciseChoice,
                sets: setsNum,
                reps: repsNum,
                weightKg: weightNum,
                notes: composedNotes,
              },
            ].slice(0, 20);

      const savedRoutine = saveMultiExerciseWorkoutRoutine({
        routineName:
          quickSaveFormTemplateName.trim() ||
          `${formatDateDdMmYyyy(exerciseDateIso)} Custom Routine (${combinedExercises.length} Exercises)`,
        focusCategory: loadedDailyTemplate?.focusCategory || 'Custom Routine',
        description: `Saved ${combinedExercises.length}-exercise routine directly from the Daily Exercise Logger.`,
        isRecurring: quickSaveIsRecurring,
        recurringScheduleLabel: quickSaveIsRecurring ? quickSaveRecurringSchedule : '',
        userId: currentUser?.uid,
        exercises: combinedExercises,
      });

      setLoadedDailyTemplate(savedRoutine);
      setIsQuickSaveFormTemplateOpen(false);
      setQuickSaveFormTemplateName('');
      setQuickSaveIncludeSessionSet(false);
      setStatusFeedback({
        type: 'success',
        text: `Saved ${savedRoutine.isRecurring ? 'recurring ' : ''}workout routine "${savedRoutine.name}" (${savedRoutine.exercises.length} exercises). Quick-apply it anytime inside your Daily Logger.`,
      });
      return;
    }

    const saved = saveExerciseAsWorkoutTemplate({
      exerciseName: exerciseChoice,
      sets: setsNum,
      reps: repsNum,
      weightKg: weightNum,
      notes: composedNotes,
      focusCategory: 'Custom Routine',
      templateName:
        quickSaveFormTemplateName.trim() ||
        `${customClean || exerciseChoice} (${setsNum}×${repsNum} @ ${weightNum}kg)`,
      isRecurring: quickSaveIsRecurring,
      recurringScheduleLabel: quickSaveIsRecurring ? quickSaveRecurringSchedule : '',
      userId: currentUser?.uid,
    });
    setIsQuickSaveFormTemplateOpen(false);
    setQuickSaveFormTemplateName('');
    setStatusFeedback({
      type: 'success',
      text: `Saved ${saved.isRecurring ? 'recurring ' : ''}custom workout template "${saved.name}". Quick-apply it anytime in the Daily Exercise Logger.`,
    });
  };

  // Filtered Exercise Logs
  const filteredExerciseLogs = useMemo(() => {
    const q = exerciseFilterQuery.trim().toLowerCase();
    if (!q) return workoutLogs;
    return workoutLogs.filter(
      (w) =>
        w.exerciseName.toLowerCase().includes(q) ||
        w.notes.toLowerCase().includes(q) ||
        w.dateIso.includes(q)
    );
  }, [workoutLogs, exerciseFilterQuery]);

  // Active 7-Day Week Bounds synced with the 7-Day Weekly Workout Schedule & Studio Bookings Diary
  const activeDiaryWeekBounds = useMemo(() => {
    const monday = getMondayOfWeek(diaryWeekOffset);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return {
      weekOffset: diaryWeekOffset,
      startDateIso: formatLocalIsoDate(monday),
      endDateIso: formatLocalIsoDate(sunday),
      weekTitle: getRelativeWeekLabel(diaryWeekOffset),
    };
  }, [diaryWeekOffset]);

  // Ensure previous weeks scrolled to in the 7-Day Diary have rich 7-day datasets when sample data is active
  const diarySyncedWorkoutLogs = useMemo<WorkoutLog[]>(() => {
    const { startDateIso, endDateIso, weekOffset } = activeDiaryWeekBounds;
    const logsInWeek = workoutLogs.filter(
      (w) => w.dateIso >= startDateIso && w.dateIso <= endDateIso
    );

    if (hasClearedTestData || workoutLogs.length === 0 || weekOffset > 0 || logsInWeek.length >= 4) {
      return workoutLogs;
    }

    const monday = getMondayOfWeek(weekOffset);
    const absWeek = Math.abs(weekOffset);
    const getDayIso = (dayIdx: number) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + dayIdx);
      return formatLocalIsoDate(d);
    };

    const existingDates = new Set(logsInWeek.map((w) => `${w.dateIso}_${w.exerciseName}`));
    const syntheticWeekTemplates: Array<{
      dayIdx: number;
      exerciseName: CommonExerciseName;
      sets: number;
      reps: number;
      baseWeightKg: number;
      notes: string;
    }> = [
      {
        dayIdx: 0,
        exerciseName: 'Barbell Back Squat',
        sets: 4,
        reps: 8,
        baseWeightKg: Math.max(60, 115 - absWeek * 2.5),
        notes: `${activeDiaryWeekBounds.weekTitle} Monday Squat Block · Progressive overload session`,
      },
      {
        dayIdx: 1,
        exerciseName: 'Barbell Bench Press',
        sets: 4,
        reps: 8,
        baseWeightKg: Math.max(45, 92 - absWeek * 2),
        notes: `${activeDiaryWeekBounds.weekTitle} Upper Push Hypertrophy · Controlled pause reps`,
      },
      {
        dayIdx: 3,
        exerciseName: 'Romanian Deadlift (RDL)',
        sets: 4,
        reps: 10,
        baseWeightKg: Math.max(55, 100 - absWeek * 2.5),
        notes: `${activeDiaryWeekBounds.weekTitle} Posterior Chain & Hamstring Tempo Block`,
      },
      {
        dayIdx: 4,
        exerciseName: 'Trap-Bar Deadlift',
        sets: 5,
        reps: 5,
        baseWeightKg: Math.max(80, 150 - absWeek * 3),
        notes: `${activeDiaryWeekBounds.weekTitle} Friday Heavy Compound Pull · Studio Rack Zone A`,
      },
      {
        dayIdx: 5,
        exerciseName: 'Overhead Barbell Press',
        sets: 4,
        reps: 8,
        baseWeightKg: Math.max(35, 62 - absWeek * 1.5),
        notes: `${activeDiaryWeekBounds.weekTitle} Saturday Strength & Conditioning Press Block`,
      },
    ];

    const generated: WorkoutLog[] = [];
    syntheticWeekTemplates.forEach((tpl, idx) => {
      const dateIso = getDayIso(tpl.dayIdx);
      const key = `${dateIso}_${tpl.exerciseName}`;
      if (!existingDates.has(key)) {
        const weightKg = Math.round(tpl.baseWeightKg);
        generated.push({
          id: `ft2_week_sync_${weekOffset}_${idx}_${dateIso}`,
          userId: currentUser?.uid || 'collett_trainer',
          userName:
            currentUser?.displayName ||
            recognisedUserName ||
            'Coach Collett',
          dateIso,
          exerciseName: tpl.exerciseName,
          sets: tpl.sets,
          reps: tpl.reps,
          weightKg,
          totalVolumeKg: tpl.sets * tpl.reps * weightKg,
          notes: tpl.notes,
          sharedToSocialFeed: false,
          visibility: 'community',
        });
      }
    });

    return [...workoutLogs, ...generated];
  }, [
    workoutLogs,
    activeDiaryWeekBounds,
    hasClearedTestData,
    currentUser?.uid,
    currentUser?.displayName,
    recognisedUserName,
  ]);

  // Exercise-Only Summary Metrics (Strictly ZERO calorie/protein assumptions)
  const exerciseStats = useMemo(() => {
    const totalWorkouts = workoutLogs.length;
    const totalSets = workoutLogs.reduce((acc, w) => acc + (Number(w.sets) || 0), 0);
    const totalReps = workoutLogs.reduce(
      (acc, w) => acc + (Number(w.sets) || 0) * (Number(w.reps) || 0),
      0
    );
    const totalVolumeKg = workoutLogs.reduce(
      (acc, w) => acc + (Number(w.totalVolumeKg) || 0),
      0
    );
    const maxWeightKg = workoutLogs.reduce(
      (max, w) => Math.max(max, Number(w.weightKg) || 0),
      0
    );
    return {
      totalWorkouts,
      totalSets,
      totalReps,
      totalVolumeKg,
      maxWeightKg,
    };
  }, [workoutLogs]);

  // Meal Summary Metrics (ONLY calculated & shown when trackingMode === 'combined')
  const mealStats = useMemo(() => {
    const totalMeals = mealSchedules.length;
    const todayMeals = mealSchedules.filter((m) => m.dateIso === mealDateIso);
    const sourceList = todayMeals.length > 0 ? todayMeals : mealSchedules.slice(0, 4);
    const caloriesKcal = sourceList.reduce(
      (acc, m) => acc + (Number(m.caloriesKcal) || 0),
      0
    );
    const proteinGrams = sourceList.reduce(
      (acc, m) => acc + (Number(m.proteinGrams) || 0),
      0
    );
    const carbsGrams = sourceList.reduce((acc, m) => acc + (Number(m.carbsGrams) || 0), 0);
    const fatGrams = sourceList.reduce((acc, m) => acc + (Number(m.fatGrams) || 0), 0);
    const fibreGrams = sourceList.reduce((acc, m) => acc + (Number(m.fibreGrams) || 0), 0);
    return {
      totalMeals,
      activeDayLabel: todayMeals.length > 0 ? `Selected Date (${formatDateDdMmYyyy(mealDateIso)})` : 'Recent Logged Meals',
      caloriesKcal: Math.round(caloriesKcal),
      proteinGrams: Math.round(proteinGrams),
      carbsGrams: Math.round(carbsGrams),
      fatGrams: Math.round(fatGrams),
      fibreGrams: Math.round(fibreGrams),
    };
  }, [mealSchedules, mealDateIso]);

  // ============================================================================
  // DAILY TARGET MACROS (CALORIES, PROTEIN, CARBS, FAT) & SELECTED DATE INTAKE PROGRESS
  // Synced with Fitness Tracker page — Open by default on Fitness Tracker 2
  // Slowly pulses if the user hasn't set any macros yet to prompt them to complete their targets
  // ============================================================================
  const [isMacroTargetsDropdownOpen, setIsMacroTargetsDropdownOpen] = useState<boolean>(
    () => !effectiveHasClearedTestData
  );
  const [hasCompletedMacroTargets, setHasCompletedMacroTargets] = useState<boolean>(() => {
    const unified = readUnifiedDailyMacroTargets(currentUser?.uid);
    return Boolean(unified.caloriesAssumed);
  });

  const [targetDailyCalories, setTargetDailyCalories] = useState<number>(() => {
    if (
      effectiveHasClearedTestData &&
      !readUnifiedDailyMacroTargets(currentUser?.uid).caloriesAssumed
    ) {
      return 0;
    }
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(HUB_MACRO_TARGETS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Number(parsed.caloriesKcal) > 0) return Number(parsed.caloriesKcal);
        }
      } catch {
        // ignore storage errors
      }
    }
    return 2350;
  });

  const [targetProteinGrams, setTargetProteinGrams] = useState<number>(() => {
    if (
      effectiveHasClearedTestData &&
      !readUnifiedDailyMacroTargets(currentUser?.uid).caloriesAssumed
    ) {
      return 0;
    }
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(HUB_MACRO_TARGETS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Number(parsed.proteinGrams) > 0) return Number(parsed.proteinGrams);
        }
      } catch {
        // ignore storage errors
      }
    }
    return 175;
  });

  const [targetCarbsGrams, setTargetCarbsGrams] = useState<number>(() => {
    if (
      effectiveHasClearedTestData &&
      !readUnifiedDailyMacroTargets(currentUser?.uid).caloriesAssumed
    ) {
      return 0;
    }
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(HUB_MACRO_TARGETS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Number(parsed.carbsGrams) > 0) return Number(parsed.carbsGrams);
        }
      } catch {
        // ignore storage errors
      }
    }
    return 230;
  });

  const [targetFatGrams, setTargetFatGrams] = useState<number>(() => {
    if (
      effectiveHasClearedTestData &&
      !readUnifiedDailyMacroTargets(currentUser?.uid).caloriesAssumed
    ) {
      return 0;
    }
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(HUB_MACRO_TARGETS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Number(parsed.fatGrams) > 0) return Number(parsed.fatGrams);
        }
      } catch {
        // ignore storage errors
      }
    }
    return 70;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleExternalMacroSync = () => {
      const unified = readUnifiedDailyMacroTargets(currentUser?.uid);
      if (
        (effectiveHasClearedTestData || isGlobalTestDataClearedFlagActive()) &&
        !unified.caloriesAssumed
      ) {
        setTargetDailyCalories(0);
        setTargetProteinGrams(0);
        setTargetCarbsGrams(0);
        setTargetFatGrams(0);
        setHasCompletedMacroTargets(false);
        return;
      }
      if (unified.caloriesKcal > 0) setTargetDailyCalories(unified.caloriesKcal);
      if (unified.proteinGrams > 0) setTargetProteinGrams(unified.proteinGrams);
      if (unified.carbsGrams > 0) setTargetCarbsGrams(unified.carbsGrams);
      if (unified.fatGrams > 0) setTargetFatGrams(unified.fatGrams);
      setHasCompletedMacroTargets(Boolean(unified.caloriesAssumed));
    };
    handleExternalMacroSync();
    window.addEventListener('collett-macro-targets-updated', handleExternalMacroSync);
    window.addEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleExternalMacroSync);
    window.addEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, handleExternalMacroSync);
    window.addEventListener('storage', handleExternalMacroSync);
    return () => {
      window.removeEventListener('collett-macro-targets-updated', handleExternalMacroSync);
      window.removeEventListener(ALL_TEST_DATA_CLEARED_EVENT, handleExternalMacroSync);
      window.removeEventListener(USER_QUESTIONNAIRE_UPDATED_EVENT, handleExternalMacroSync);
      window.removeEventListener('storage', handleExternalMacroSync);
    };
  }, [currentUser?.uid, effectiveHasClearedTestData]);

  // Clear local template queue, exercise/meal drafts, bike defaults & live sessions whenever test data is wiped to blank
  useEffect(() => {
    if (!isBlankAfterClear) return;
    setLoadedDailyTemplate(null);
    setStagedDailyExercises([]);
    setExerciseSets('0');
    setExerciseReps('0');
    setExerciseWeightKg('0');
    setExerciseDurationMins('0');
    setExerciseRpe('0');
    setExerciseNotes('');
    setMealDescriptionText('');
    setDraftMealTitle('');
    setDraftCaloriesKcal('0');
    setDraftProteinGrams('0');
    setDraftCarbsGrams('0');
    setDraftFatGrams('0');
    setDraftFibreGrams('0');
    setDraftAiSummary('');
    setHasAnalyzedDraft(false);
    setHubBikeMake('Unknown');
    setHubBikeModel('');
    setHubBikeMakeAndModelInput('Unknown');
    setActiveLiveRun(null);
    setActiveLiveCycle(null);
    setLastCompletedLiveRun(null);
    setLastCompletedLiveCycle(null);
    setLiveHubRunWeather(null);
    setLiveHubCycleWeather(null);
    setLiveRunElapsedSec(0);
    setLiveCycleElapsedSec(0);
    setIsMacroTargetsDropdownOpen(false);
    setUserOpenedEmptyNutrientLogger(false);
  }, [isBlankAfterClear]);

  const persistFt2MacroTargets = (
    nextTargets: {
      proteinGrams: number;
      carbsGrams: number;
      fatGrams: number;
      caloriesKcal: number;
    },
    configured: boolean
  ) => {
    const isValid =
      configured &&
      nextTargets.caloriesKcal > 0 &&
      nextTargets.proteinGrams > 0 &&
      nextTargets.carbsGrams > 0 &&
      nextTargets.fatGrams > 0;

    setTargetProteinGrams(nextTargets.proteinGrams);
    setTargetCarbsGrams(nextTargets.carbsGrams);
    setTargetFatGrams(nextTargets.fatGrams);
    setTargetDailyCalories(nextTargets.caloriesKcal);
    setHasCompletedMacroTargets(isValid);

    syncUnifiedDailyMacroTargets({
      caloriesKcal: nextTargets.caloriesKcal,
      proteinGrams: nextTargets.proteinGrams,
      carbsGrams: nextTargets.carbsGrams,
      fatGrams: nextTargets.fatGrams,
      userConfigured: isValid,
      source: 'fitness_tracker_2',
    });
  };

  // Selected Date Intake Accumulation for DailyMacroTargetProgressPanel
  const selectedDateIntakeStats = useMemo(() => {
    const activeUid = currentUser?.uid || 'client_personal_log';
    const myMeals = mealSchedules.filter(
      (m) => m.userId === activeUid || m.userId === 'client_personal_log'
    );
    const activeList = myMeals.length > 0 ? myMeals : mealSchedules;

    const availableDatesSet = new Set<string>();
    let caloriesKcal = 0;
    let proteinGrams = 0;
    let carbsGrams = 0;
    let fatGrams = 0;
    let entriesCount = 0;

    activeList.forEach((m) => {
      availableDatesSet.add(m.dateIso);
      if (m.dateIso === mealDateIso) {
        caloriesKcal += Number(m.caloriesKcal) || 0;
        proteinGrams += Number(m.proteinGrams) || 0;
        carbsGrams += Number(m.carbsGrams) || 0;
        fatGrams += Number(m.fatGrams) || 0;
        entriesCount += 1;
      }
    });

    const availableDates = Array.from(availableDatesSet).sort((a, b) => a.localeCompare(b));
    return {
      availableDates,
      loggedIntakeForSelectedDate: {
        caloriesKcal: Math.round(caloriesKcal),
        proteinGrams: Math.round(proteinGrams),
        carbsGrams: Math.round(carbsGrams),
        fatGrams: Math.round(fatGrams),
        entriesCount,
      },
    };
  }, [mealSchedules, currentUser, mealDateIso]);

  // 7-Day 'Daily Calories' Visual Progress Chart Series (Recharts) — Copied from Fitness Tracker page
  const [caloriesChartStyle, setCaloriesChartStyle] = useState<'area' | 'bar'>('area');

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
      } else if (effectiveHasClearedTestData || targetDailyCalories <= 0) {
        dailyCalories = 0;
        proteinG = 0;
        carbsG = 0;
        fatG = 0;
        mealsCount = 0;
      } else {
        const delta = fallbackPatternOffsets[6 - i] || 0;
        dailyCalories = Math.max(1200, Math.round(targetDailyCalories + delta));
        proteinG = Math.round(targetProteinGrams + Math.round(delta / 12));
        carbsG = Math.round(targetCarbsGrams + Math.round(delta / 8));
        fatG = Math.round(targetFatGrams + Math.round(delta / 25));
        mealsCount = 1;
      }

      const varianceKcal =
        targetDailyCalories > 0 && mealsCount > 0 ? dailyCalories - targetDailyCalories : 0;
      const isWithinTargetBand =
        targetDailyCalories > 0 &&
        mealsCount > 0 &&
        Math.abs(varianceKcal) <= targetDailyCalories * 0.1;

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
    currentUser,
    targetDailyCalories,
    targetProteinGrams,
    targetCarbsGrams,
    targetFatGrams,
    effectiveHasClearedTestData,
  ]);

  const shouldPulseMacroSection =
    !hasCompletedMacroTargets ||
    targetDailyCalories <= 0 ||
    targetProteinGrams <= 0 ||
    targetCarbsGrams <= 0 ||
    targetFatGrams <= 0;

  const renderTopDailyMacroTargetsDropdown = () => (
    <div className="space-y-8">
      <div
        id="ft2-top-daily-macro-targets-dropdown"
        className={`rounded-2xl border-2 transition-all overflow-hidden ${
          shouldPulseMacroSection
            ? 'border-amber-400 bg-amber-50/90 animate-slow-macro-pulse'
            : 'border-slate-200 bg-white shadow-xs'
        }`}
      >
      {/* Closed Dropdown Header Bar */}
      <button
        type="button"
        onClick={() => setIsMacroTargetsDropdownOpen((prev) => !prev)}
        aria-expanded={isMacroTargetsDropdownOpen}
        className="w-full p-4 sm:p-5 text-left flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/70 transition-colors"
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {shouldPulseMacroSection ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-bold">
                <AlertCircle className="w-3.5 h-3.5 text-slate-950 shrink-0" />
                <span>Action Prompt · Please Complete Your Daily Macro Targets</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900 text-[11px] font-mono uppercase tracking-wider font-bold">
                <Target className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>Daily Macro Targets Active · {formatDateDdMmYyyy(mealDateIso)}</span>
              </span>
            )}
            <span className="text-xs font-semibold text-emerald-800">
              Daily Macro Target Setter · Intake vs Target Progress
            </span>
          </div>

          <h2 className="text-base sm:text-xl font-bold text-slate-900">
            Daily Target Macros (Calories, Protein, Carbs, Fat) &amp; Selected Date Intake Progress
          </h2>

          {shouldPulseMacroSection ? (
            <p className="text-xs sm:text-sm text-amber-950 font-medium">
              You haven&apos;t set your daily macro targets yet — click here to open this dropdown
              and complete your daily <strong>Calories, Protein, Carbs, and Fat</strong> targets.
            </p>
          ) : (
            <p className="text-xs text-slate-600 font-mono tabular-nums">
              Active Targets: <strong>{targetDailyCalories.toLocaleString()} kcal</strong> ·{' '}
              <strong>{targetProteinGrams}g Protein</strong> ·{' '}
              <strong>{targetCarbsGrams}g Carbs</strong> · <strong>{targetFatGrams}g Fat</strong> |{' '}
              Logged ({formatDateDdMmYyyy(mealDateIso)}):{' '}
              <strong>
                {selectedDateIntakeStats.loggedIntakeForSelectedDate.caloriesKcal.toLocaleString()}{' '}
                kcal
              </strong>{' '}
              ({selectedDateIntakeStats.loggedIntakeForSelectedDate.proteinGrams}g P)
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start lg:self-center">
          <span
            className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors ${
              shouldPulseMacroSection
                ? 'bg-slate-900 text-amber-300 border border-slate-800'
                : 'bg-slate-900 text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {isMacroTargetsDropdownOpen
                ? 'Close Macro Targets Dropdown'
                : shouldPulseMacroSection
                  ? 'Complete Daily Macro Targets'
                  : 'Open Macro Targets & Progress'}
            </span>
            {isMacroTargetsDropdownOpen ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </div>
      </button>

      {/* Expanded Dropdown Content: Full Copy of DailyMacroTargetProgressPanel from Fitness Tracker */}
      {isMacroTargetsDropdownOpen && (
        <div className="p-4 sm:p-6 border-t border-slate-200 bg-slate-50/70 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-slate-200">
            <div className="text-xs text-slate-700">
              {shouldPulseMacroSection ? (
                <span>
                  <strong className="text-amber-900">Complete Your Daily Macro Targets:</strong>{' '}
                  Pick a coaching preset below or adjust your Calories, Protein, Carbs &amp; Fat
                  sliders, or click <strong>Confirm &amp; Complete Targets</strong> to save.
                </span>
              ) : (
                <span>
                  <strong className="text-emerald-800">Daily Macro Targets Completed:</strong> Your
                  targets are synced across Fitness Tracker and your Client Profile.
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {shouldPulseMacroSection ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!consumeNutrientFreeTestOrBlock('Confirm Daily Macro Targets')) return;
                    const nextKcal =
                      targetDailyCalories > 0
                        ? targetDailyCalories
                        : Math.round(
                            (targetProteinGrams || 175) * 4 +
                              (targetCarbsGrams || 230) * 4 +
                              (targetFatGrams || 70) * 9
                          );
                    persistFt2MacroTargets(
                      {
                        proteinGrams: targetProteinGrams > 0 ? targetProteinGrams : 175,
                        carbsGrams: targetCarbsGrams > 0 ? targetCarbsGrams : 230,
                        fatGrams: targetFatGrams > 0 ? targetFatGrams : 70,
                        caloriesKcal: nextKcal,
                      },
                      true
                    );
                    setStatusFeedback({
                      type: 'success',
                      text: accessEval.hasAccess
                        ? 'Daily macro targets completed and saved!'
                        : `Daily macro targets saved in preview (${readVisitorFreeTrialState().nutrientUsesRemaining} of ${NUTRIENT_FREE_TEST_LIMIT} free Nutrient tests remaining).`,
                    });
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Confirm &amp; Complete Macro Targets</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    persistFt2MacroTargets(
                      {
                        proteinGrams: targetProteinGrams,
                        carbsGrams: targetCarbsGrams,
                        fatGrams: targetFatGrams,
                        caloriesKcal: targetDailyCalories,
                      },
                      false
                    );
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Mark Macros Unset (Test Prompt Pulse)
                </button>
              )}
              {onNavigateToClientProfile && (
                <button
                  type="button"
                  onClick={onNavigateToClientProfile}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Complete 1. Set Your Daily Macro &amp; Calorie Goals in Client Profile →</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMacroTargetsDropdownOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Close Dropdown</span>
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="[&>div]:mb-0">
            <DailyMacroTargetProgressPanel
              selectedDateIso={mealDateIso}
              onSelectDateIso={(nextDate) => {
                setMealDateIso(nextDate);
                setExerciseDateIso(nextDate);
              }}
              availableDates={selectedDateIntakeStats.availableDates}
              targetDailyCalories={targetDailyCalories}
              targetProteinGrams={targetProteinGrams}
              targetCarbsGrams={targetCarbsGrams}
              targetFatGrams={targetFatGrams}
              onOpenClientProfileMacroGoals={onNavigateToClientProfile}
              onUpdateMacroTargets={({
                proteinGrams: p,
                carbsGrams: c,
                fatGrams: f,
                caloriesKcal: k,
              }) => {
                persistFt2MacroTargets(
                  {
                    proteinGrams: p,
                    carbsGrams: c,
                    fatGrams: f,
                    caloriesKcal: k,
                  },
                  true
                );
              }}
              onPersistMacroTargets={async ({
                proteinGrams: p,
                carbsGrams: c,
                fatGrams: f,
                caloriesKcal: k,
              }) => {
                if (!consumeNutrientFreeTestOrBlock('Save Daily Macro Targets')) return;
                persistFt2MacroTargets(
                  {
                    proteinGrams: p,
                    carbsGrams: c,
                    fatGrams: f,
                    caloriesKcal: k,
                  },
                  true
                );
                setStatusFeedback({
                  type: 'success',
                  text: `Saved Daily Macro Targets (${k.toLocaleString()} kcal · ${p}g P · ${c}g C · ${f}g F)!`,
                });
              }}
              loggedIntakeForSelectedDate={selectedDateIntakeStats.loggedIntakeForSelectedDate}
              draftIntakePreview={
                trackingMode === 'combined'
                  ? {
                      caloriesKcal: Math.max(0, Math.round(Number(draftCaloriesKcal) || 0)),
                      proteinGrams: Math.max(0, Math.round(Number(draftProteinGrams) || 0)),
                      carbsGrams: Math.max(0, Math.round(Number(draftCarbsGrams) || 0)),
                      fatGrams: Math.max(0, Math.round(Number(draftFatGrams) || 0)),
                    }
                  : {
                      caloriesKcal: 0,
                      proteinGrams: 0,
                      carbsGrams: 0,
                      fatGrams: 0,
                    }
              }
            />
          </div>
        </div>
      )}
      </div>
    </div>
  );

  const renderConsistencyStreakBadgeSection = () => (
    <div className="[&>div]:mb-0">
      {/* Consistency Streak Badge Section — Placed at the bottom of each tab on Fitness Tracker 2 */}
      <ConsistencyStreakBadgePanel
        selectedDateIso={mealDateIso}
        onSelectDateIso={(nextDate) => {
          setMealDateIso(nextDate);
          setExerciseDateIso(nextDate);
        }}
        mealSchedules={mealSchedules}
        progressCheckins={progressCheckins}
        targetDailyCalories={targetDailyCalories}
        targetProteinGrams={targetProteinGrams}
        targetCarbsGrams={targetCarbsGrams}
        targetFatGrams={targetFatGrams}
        currentUserId={currentUser?.uid || null}
      />
    </div>
  );

  const activeMemberProfile = useMemo(
    () => (currentUser ? members.find((m) => m.uid === currentUser.uid) || null : null),
    [currentUser, members]
  );

  const renderTailored7DayMacroConsistencySection = () => (
    <div className="[&>div]:mb-0">
      <AiMacroConsistencyCoachPanel
        selectedDateIso={mealDateIso}
        mealSchedules={mealSchedules}
        progressCheckins={progressCheckins}
        currentUserId={currentUser?.uid || null}
        clientName={
          (
            currentUser?.displayName ||
            recognisedUserName ||
            currentUser?.email?.split('@')[0] ||
            'Club Member'
          ).trim()
        }
        goal={activeMemberProfile?.goal || 'Strength Training'}
        specificGoalTarget={
          activeMemberProfile?.specificGoalTarget ||
          'Hit daily macro targets and build lean strength'
        }
        teamName={activeMemberProfile?.teamName || 'Iron Barbell Squad'}
        targetDailyCalories={targetDailyCalories}
        targetProteinGrams={targetProteinGrams}
        targetCarbsGrams={targetCarbsGrams}
        targetFatGrams={targetFatGrams}
        onOpenEditMacroGoals={() => {
          setIsMacroTargetsDropdownOpen(true);
          const el = document.getElementById('ft2-top-daily-macro-targets-dropdown');
          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        onCreateMealSchedule={onCreateMealSchedule}
        disableFallbackDemoData={effectiveHasClearedTestData}
      />
    </div>
  );

  const renderBlankClearedQuestionnairePrompt = () => {
    if (!isBlankAfterClear) return null;
    return (
      <div
        role="region"
        aria-label="All test data cleared — complete questionnaire"
        className="rounded-2xl border-2 border-amber-400 bg-slate-950 text-white p-5 sm:p-7 shadow-xl space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>All Test Data Cleared · Fitness Tracker Blank</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-white">
              Complete Your Questionnaire to Generate Your Personal Fitness Tracker Data
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Every section of your Fitness Tracker — Diary, Weekly Statistics, Exercise Logs,
              Daily Macro Targets, Nutrition Charts, Run Tracker, and Cycle Tracker — has been
              cleared to blank. Answer the short Questionnaire below to automatically generate your
              personalised calorie &amp; macro targets, starting benchmarks, and weekly workout
              schedule from your own input.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleTriggerQuestionnaireFromTracker}
              className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer transition-colors shadow-md"
            >
              <Sparkles className="w-4 h-4" />
              <span>Complete Questionnaire &amp; Generate My Data →</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerMacroGoalQuestionnaire({
                  triggerSource: 'manual',
                  forceOpen: true,
                  clientName: resolvedHubClientName,
                })
              }
              className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Quick Macro Questionnaire
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderTopCopiedFitnessTrackerSections = () => (
    <div className="space-y-8">
      {/* Last 7 Days (on Diary Tab) or Last 30 Days Total Exercise Volume (Sets × Reps × Weight) */}
      <div className="[&>div]:mb-0">
        <ExerciseVolume30DayChart
          workoutLogs={activeFt2View === 'diary' ? diarySyncedWorkoutLogs : workoutLogs}
          currentUserId={currentUser?.uid || null}
          referenceDateIso={mealDateIso}
          windowDays={activeFt2View === 'diary' ? 7 : 30}
          customDateRange={
            activeFt2View === 'diary'
              ? {
                  startDateIso: activeDiaryWeekBounds.startDateIso,
                  endDateIso: activeDiaryWeekBounds.endDateIso,
                  rangeTitle: activeDiaryWeekBounds.weekTitle,
                  weekOffset: activeDiaryWeekBounds.weekOffset,
                }
              : undefined
          }
          onQuickLogExercise={async (entry) => {
            await onLogExercise(entry);
          }}
        />
      </div>
    </div>
  );

  const renderWorkspaceViewsSwitcher = () => (
    <div className="rounded-2xl border-2 border-slate-200 bg-white p-3 sm:p-4 shadow-xs space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-mono uppercase tracking-wider font-bold">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            <span>Fitness Tracker · Segmented Sports &amp; Logs</span>
          </span>
          <span className="text-xs text-slate-600 font-medium hidden md:inline">
            Gym Diary, Nutrition, Running, and Cycling are separated with dedicated GPS &amp; physics metrics
          </span>
        </div>
        <div className="text-[11px] font-mono text-slate-500 tabular-nums">
          Selected Date: <strong className="text-slate-900">{formatDateDdMmYyyy(exerciseDateIso)}</strong>
        </div>
      </div>

      {/* Top 5 Segmented Workspace Views */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {/* 1. Diary View Button */}
        <button
          type="button"
          onClick={() => setActiveFt2View('diary')}
          aria-pressed={activeFt2View === 'diary'}
          className={`p-3.5 sm:p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
            activeFt2View === 'diary'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-900 border-slate-200'
          }`}
        >
          <div className="w-full flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Calendar
                className={`w-4 h-4 shrink-0 ${
                  activeFt2View === 'diary' ? 'text-emerald-400' : 'text-slate-700'
                }`}
              />
              <span className="text-sm font-bold tracking-tight leading-tight">Diary View</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 tabular-nums ${
                activeFt2View === 'diary'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {exerciseStats.totalWorkouts} logs
            </span>
          </div>
          <p
            className={`w-full text-[11px] leading-snug ${
              activeFt2View === 'diary' ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            7-Day Schedule &amp; Daily Strength Log
          </p>
        </button>

        {/* 2. Workout Templates Button */}
        <button
          type="button"
          onClick={() => setActiveFt2View('templates')}
          aria-pressed={activeFt2View === 'templates'}
          className={`p-3.5 sm:p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
            activeFt2View === 'templates'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-900 border-slate-200'
          }`}
        >
          <div className="w-full flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Layers
                className={`w-4 h-4 shrink-0 ${
                  activeFt2View === 'templates' ? 'text-emerald-400' : 'text-emerald-700'
                }`}
              />
              <span className="text-sm font-bold tracking-tight leading-tight">
                Workout Templates
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 tabular-nums ${
                activeFt2View === 'templates'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {customTemplatesCount + DEFAULT_STUDIO_WORKOUT_TEMPLATES.length} saved
            </span>
          </div>
          <p
            className={`w-full text-[11px] leading-snug ${
              activeFt2View === 'templates' ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            Custom Templates · 1-Click Load
          </p>
        </button>

        {/* 3. Nutrient View Button */}
        <button
          type="button"
          onClick={() => setActiveFt2View('nutrient')}
          aria-pressed={activeFt2View === 'nutrient'}
          className={`p-3.5 sm:p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
            activeFt2View === 'nutrient'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-900 border-slate-200'
          }`}
        >
          <div className="w-full flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Utensils
                className={`w-4 h-4 shrink-0 ${
                  activeFt2View === 'nutrient' ? 'text-emerald-400' : 'text-emerald-600'
                }`}
              />
              <span className="text-sm font-bold tracking-tight leading-tight">Nutrient View</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 tabular-nums ${
                activeFt2View === 'nutrient'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {effectiveHasClearedTestData && mealSchedules.length === 0 && targetDailyCalories <= 0
                ? '0 kcal'
                : `${mealStats.caloriesKcal.toLocaleString()} kcal`}
            </span>
          </div>
          <p
            className={`w-full text-[11px] leading-snug ${
              activeFt2View === 'nutrient' ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            Macro Targets &amp; AI Meal Photo Logger
          </p>
        </button>

        {/* 4. Running GPS Tracker (All Running Data & Route Analytics) */}
        <button
          type="button"
          onClick={() => setActiveFt2View('runs')}
          aria-pressed={activeFt2View === 'runs'}
          className={`p-3.5 sm:p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
            activeFt2View === 'runs'
              ? 'bg-emerald-950 text-white border-emerald-700 shadow-sm'
              : 'bg-emerald-50/60 hover:bg-emerald-100/80 text-slate-900 border-emerald-200'
          }`}
        >
          <div className="w-full flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Navigation
                className={`w-4 h-4 shrink-0 ${
                  activeFt2View === 'runs' ? 'text-emerald-400' : 'text-emerald-700'
                }`}
              />
              <span className="text-sm font-bold tracking-tight leading-tight">
                Running GPS Tracker
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 tabular-nums ${
                activeFt2View === 'runs'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : 'bg-white text-emerald-900 border border-emerald-200'
              }`}
            >
              {runLogs.length} runs
            </span>
          </div>
          <p
            className={`w-full text-[11px] leading-snug ${
              activeFt2View === 'runs' ? 'text-emerald-200' : 'text-slate-600'
            }`}
          >
            Live Pace, Route Map, Weather &amp; Period Compare
          </p>
        </button>

        {/* 5. Cycling GPS Tracker (All Cycling Data, Bike Map & Power Telemetry) */}
        <button
          id="fitness-hub-tab-cycling-tracker"
          type="button"
          onClick={() => setActiveFt2View('cycling_tracker')}
          aria-pressed={
            activeFt2View === 'cycling_tracker' ||
            activeFt2View === 'cycling_analytics' ||
            activeFt2View === 'aerobic'
          }
          className={`p-3.5 sm:p-4 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
            activeFt2View === 'cycling_tracker' ||
            activeFt2View === 'cycling_analytics' ||
            activeFt2View === 'aerobic'
              ? 'bg-sky-950 text-white border-sky-600 shadow-sm'
              : 'bg-sky-50/70 hover:bg-sky-100/80 text-slate-900 border-sky-200'
          }`}
        >
          <div className="w-full flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bike
                className={`w-4 h-4 shrink-0 ${
                  activeFt2View === 'cycling_tracker' ||
                  activeFt2View === 'cycling_analytics' ||
                  activeFt2View === 'aerobic'
                    ? 'text-sky-300'
                    : 'text-sky-700'
                }`}
              />
              <span className="text-sm font-bold tracking-tight leading-tight">
                Cycling GPS Tracker
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 tabular-nums ${
                activeFt2View === 'cycling_tracker' ||
                activeFt2View === 'cycling_analytics' ||
                activeFt2View === 'aerobic'
                  ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                  : 'bg-white text-sky-900 border border-sky-200'
              }`}
            >
              {cycleLogs.length} rides
            </span>
          </div>
          <p
            className={`w-full text-[11px] leading-snug ${
              activeFt2View === 'cycling_tracker' ||
              activeFt2View === 'cycling_analytics' ||
              activeFt2View === 'aerobic'
                ? 'text-sky-200'
                : 'text-slate-600'
            }`}
          >
            {hubBikeMake} {hubBikeModel} · Bike GPS, Route Map &amp; Watts
          </p>
        </button>
      </div>

      {/* 2 Additional Options Directly Below the 5 Tabs: Run & Ride */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Option 1: Run Actions */}
        <div
          id="fitness-hub-run-options-section"
          className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Navigation className="w-4 h-4 text-emerald-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">Run Tracker Options</h3>
              </div>
              <p className="text-[11px] text-slate-600 mt-1">
                Start an open run immediately (finish point not required) and press Stop Run when done, or configure points first.
              </p>
            </div>
            {activeLiveRun?.status === 'tracking' && (
              <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-mono text-[10px] font-bold shrink-0 tabular-nums">
                LIVE · {formatDurationHms(liveRunElapsedSec)}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="fitness-hub-setup-start-finish-run-btn"
              type="button"
              onClick={() => {
                setActiveFt2View('runs');
                setSetupRunTriggerTick((t) => t + 1);
              }}
              className="flex-1 min-w-[165px] px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Setup a run with a Start Point and optional Finish Point"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              <span>Setup Start &amp; Finish Run</span>
            </button>
            {activeLiveRun?.status === 'tracking' ? (
              <div className="flex-1 min-w-[200px] flex flex-wrap items-center gap-2">
                <button
                  id="fitness-hub-quick-stop-run-btn"
                  type="button"
                  disabled={isFinishingLiveRun}
                  onClick={() => void finishRun()}
                  className="flex-1 min-w-[125px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{isFinishingLiveRun ? 'Stopping & Saving...' : 'Stop Run'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingLiveDiscardActivity('run')}
                  className="px-3 py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  title="Discard active run and delete all captured GPS & video data"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Discard</span>
                </button>
              </div>
            ) : (
              <>
                <button
                  id="fitness-hub-start-run-btn"
                  type="button"
                  disabled={isAcquiringStartGps}
                  onClick={() => void startRun()}
                  className="flex-1 min-w-[125px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isAcquiringStartGps ? 'Capturing GPS...' : 'Start Run'}</span>
                </button>
                <button
                  type="button"
                  disabled={isAcquiringStartGps}
                  onClick={() => {
                    setAutoOpenRunCamTick((v) => v + 1);
                    void startRun();
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-emerald-500/60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Start GPS Run and open Mobile Visual Camera Recorder (saves to your Profile)"
                >
                  <Camera className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Mobile Visual Run</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Option 2: Ride Actions */}
        <div
          id="fitness-hub-ride-options-section"
          className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 flex flex-col justify-between gap-3"
        >
          <datalist id="hub-bike-make-model-suggestions">
            {hubBikeSuggestions.map((b) => (
              <option key={b.combined} value={b.combined} />
            ))}
          </datalist>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Bike className="w-4 h-4 text-sky-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">Ride Tracker Options</h3>
              </div>
              <p className="text-[11px] text-slate-600 mt-1">
                Start an open ride immediately (finish point not required) and press Stop Ride when done, or configure points first.
              </p>
            </div>
            {activeLiveCycle?.status === 'tracking' ? (
              <span className="px-2 py-0.5 rounded bg-sky-700 text-white font-mono text-[10px] font-bold shrink-0 tabular-nums">
                LIVE · {formatDurationHms(liveCycleElapsedSec)}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded bg-white border border-sky-200 text-sky-900 font-mono text-[10px] font-bold shrink-0 truncate max-w-[150px]">
                {formatBikeMakeAndModel(hubBikeMake, hubBikeModel)}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="fitness-hub-setup-start-finish-cycle-btn"
              type="button"
              onClick={() => {
                setActiveFt2View('cycling_tracker');
                setSetupCycleTriggerTick((t) => t + 1);
              }}
              className="flex-1 min-w-[165px] px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Setup a ride with a Start Point and optional Finish Point"
            >
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              <span>Setup Start &amp; Finish Ride</span>
            </button>
            {activeLiveCycle?.status === 'tracking' ? (
              <div className="flex-1 min-w-[200px] flex flex-wrap items-center gap-2">
                <button
                  id="fitness-hub-quick-stop-cycle-btn"
                  type="button"
                  disabled={isFinishingLiveCycle}
                  onClick={() => void finishCycle()}
                  className="flex-1 min-w-[125px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{isFinishingLiveCycle ? 'Stopping & Saving...' : 'Stop Ride'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingLiveDiscardActivity('cycle')}
                  className="px-3 py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  title="Discard active ride and delete all captured GPS & video data"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Discard</span>
                </button>
              </div>
            ) : (
              <>
                <button
                  id="fitness-hub-start-cycle-btn"
                  type="button"
                  disabled={isAcquiringCycleGps}
                  onClick={() => void startCycle(undefined, hubBikeMakeAndModelInput)}
                  className="flex-1 min-w-[125px] px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isAcquiringCycleGps ? 'Capturing GPS...' : 'Start Ride'}</span>
                </button>
                <button
                  type="button"
                  disabled={isAcquiringCycleGps}
                  onClick={() => {
                    setAutoOpenRideCamTick((v) => v + 1);
                    void startCycle(undefined, hubBikeMakeAndModelInput);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-500/60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Start GPS Ride and open Mobile Visual Camera Recorder (saves to your Profile)"
                >
                  <Camera className="w-3.5 h-3.5 text-sky-400" />
                  <span>Mobile Visual Ride</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const resolvedRunnerBodyweightKg = useMemo(() => {
    const memberWeight = members.find((m) => m.uid === currentUser?.uid)?.currentWeightKg;
    const raw = memberWeight || activeClientProfile?.baselineWeightKg || 76;
    return Math.max(35, Math.min(250, Math.round(Number(raw) || 76)));
  }, [members, currentUser?.uid, activeClientProfile?.baselineWeightKg]);

  const beginLiveGpsWatchStream = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    stopLiveRunWatch();
    liveRunWatchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const currentSession = activeLiveRunRef.current;
        if (!currentSession || currentSession.status !== 'tracking') return;
        const nextPt = buildGpsPointFromCoordinates(
          position.coords,
          position.timestamp || Date.now()
        );
        const result = appendPointToLiveRunEntry(currentSession, nextPt, Date.now(), false);
        if (result.accepted) {
          activeLiveRunRef.current = result.entry;
          setActiveLiveRun(result.entry);
          writeActiveRunSession(result.entry);
        }
      },
      () => {
        // Keep active tracking session alive with captured start coordinates
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );
  };

  // Automatically resume watchPosition if an active tracking session persisted across tab reload
  useEffect(() => {
    if (activeLiveRun?.status === 'tracking' && liveRunWatchIdRef.current === null) {
      beginLiveGpsWatchStream();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLiveRun?.id, activeLiveRun?.status]);

  /**
   * 'Start Run' handler in #fitness-hub:
   * Captures current GPS coordinates via Browser Geolocation API, records exact start timestamp,
   * and updates the RunLogEntry data structure to initialize a live tracking session.
   */
  const startRun = async (
    customRouteName?: string,
    startPointOverride?: { lat: number; lng: number; altitudeMeters?: number; shortName?: string }
  ) => {
    if (isAcquiringStartGps || activeLiveRunRef.current?.status === 'tracking') return;

    if (!accessEval.hasAccess) {
      setStatusFeedback({
        type: 'warning',
        text: isRegisteredClient
          ? 'Your Free User account needs Admin Free 1-Week Trial approval to use the Run Tracker (or upgrade at £12.99/month / book a PT session).'
          : 'Request access for a Free 1-Week Trial to unlock the Run Tracker.',
      });
      if (onOpenClaim14DayAccessPopup) {
        onOpenClaim14DayAccessPopup();
      } else {
        onOpenAuthModal('register');
      }
      return;
    }

    setIsAcquiringStartGps(true);
    setLastCompletedLiveRun(null);
    setLiveRunBanner({
      type: 'info',
      text: startPointOverride
        ? 'Starting live open run from your chosen Start Point...'
        : 'Capturing your current GPS location via browser API to start your run...',
    });

    const startTimestampMs = Date.now();
    let capturedStartPoint;
    let source: RunLogEntry['source'] = 'gps_live';
    let fallbackReason = '';

    if (startPointOverride) {
      capturedStartPoint = {
        lat: startPointOverride.lat,
        lng: startPointOverride.lng,
        altitudeMeters: startPointOverride.altitudeMeters,
        timestampMs: startTimestampMs,
      };
      source = 'gps_live';
    } else {
      try {
        capturedStartPoint = await captureBrowserGpsLocation({
          enableHighAccuracy: true,
          timeout: 7000,
          maximumAge: 3000,
        });
      } catch (err) {
        const studioAnchor = KNOWN_CLUB_RUN_LOCATIONS[0].center;
        capturedStartPoint = {
          lat: studioAnchor.lat,
          lng: studioAnchor.lng,
          altitudeMeters: studioAnchor.alt,
          timestampMs: startTimestampMs,
        };
        source = 'manual_route';
        fallbackReason = err instanceof Error ? err.message : 'Location unavailable';
      }
    }

    const initialFallbackRouteName =
      customRouteName ||
      suggestRunNameFromLocations({
        startLat: capturedStartPoint.lat,
        startLng: capturedStartPoint.lng,
      });

    const initialWeather = await fetchActivityWeather(
      capturedStartPoint.lat,
      capturedStartPoint.lng
    );
    setLiveHubRunWeather(initialWeather);

    const initializedEntry = initializeLiveRunLogEntry({
      userId: currentUser?.uid || 'collett_member',
      userName: resolvedHubClientName,
      startPoint: capturedStartPoint,
      startTimestampMs,
      routeName: initialFallbackRouteName,
      bodyweightKg: resolvedRunnerBodyweightKg,
      source,
      weather: initialWeather,
    });

    hasUserEditedLiveRunNameRef.current = Boolean(customRouteName);
    activeLiveRunRef.current = initializedEntry;
    liveTestWaypointIdxRef.current = 1;
    setActiveLiveRun(initializedEntry);
    setLiveRunRouteNameDraft(initializedEntry.routeName);
    setLiveRunElapsedSec(1);
    writeActiveRunSession(initializedEntry);

    if (!customRouteName) {
      fetch('/api/runs/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: capturedStartPoint.lat, lng: capturedStartPoint.lng }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { suggestedRunName?: string; startLocation?: { shortName?: string } } | null) => {
          const suggested = data?.suggestedRunName?.trim();
          const current = activeLiveRunRef.current;
          if (!suggested || !current || current.id !== initializedEntry.id) return;
          if (!hasUserEditedLiveRunNameRef.current) {
            const updatedSession: RunLogEntry = {
              ...current,
              routeName: suggested,
              notes: data?.startLocation?.shortName
                ? `Start: ${data.startLocation.shortName}`
                : current.notes,
            };
            activeLiveRunRef.current = updatedSession;
            setActiveLiveRun(updatedSession);
            setLiveRunRouteNameDraft(suggested);
            writeActiveRunSession(updatedSession);
          }
        })
        .catch(() => {
          // Keep synchronous local landmark fallback name
        });
    }

    if (source === 'gps_live') {
      beginLiveGpsWatchStream();
      setLiveRunBanner({
        type: 'success',
        text: `Live run session initialized at ${capturedStartPoint.lat.toFixed(5)}, ${capturedStartPoint.lng.toFixed(5)} (±${capturedStartPoint.accuracyMeters ?? 10}m) · Weather: ${formatWeatherCompactSummary(initialWeather)}.`,
      });
    } else {
      setLiveRunBanner({
        type: 'warning',
        text: `Live tracking session initialized (${fallbackReason} — anchored at club coordinates so you can still test & finish) · Weather: ${formatWeatherCompactSummary(initialWeather)}.`,
      });
    }

    setIsAcquiringStartGps(false);
  };

  /**
   * 'Finish Run' handler in #fitness-hub:
   * Captures final GPS coordinates via browser Geolocation API, calculates total distance and duration,
   * captures finish weather conditions, estimates calories burned using ACSM running metrics,
   * resolves location-based run name if not renamed, and saves completed RunLogEntry to user account.
   */
  const finishRun = async () => {
    const session = activeLiveRunRef.current;
    if (!session || isFinishingLiveRun) return;

    setIsFinishingLiveRun(true);
    stopLiveRunWatch();

    const endTimestampMs = Date.now();
    let finalGpsPoint = null;
    try {
      finalGpsPoint = await captureBrowserGpsLocation({
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 2000,
      });
    } catch {
      finalGpsPoint = session.points[session.points.length - 1] || null;
    }

    const resolvedEndLat = finalGpsPoint?.lat ?? session.endLat ?? session.startLat;
    const resolvedEndLng = finalGpsPoint?.lng ?? session.endLng ?? session.startLng;

    const finalWeather = await fetchActivityWeather(resolvedEndLat, resolvedEndLng);
    setLiveHubRunWeather(finalWeather);

    let assumedEndName = liveRunRouteNameDraft.trim() || session.routeName;
    let locationSummaryNote = '';
    try {
      const geoResp = await fetch('/api/runs/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: session.startLat,
          lng: session.startLng,
          endLat: resolvedEndLat,
          endLng: resolvedEndLng,
        }),
        signal: AbortSignal.timeout(2500),
      });
      if (geoResp.ok) {
        const geoData = (await geoResp.json()) as {
          suggestedRunName?: string;
          startLocation?: { shortName?: string };
          finishLocation?: { shortName?: string } | null;
        };
        if (!hasUserEditedLiveRunNameRef.current && geoData.suggestedRunName) {
          assumedEndName = geoData.suggestedRunName;
        }
        if (geoData.startLocation?.shortName && geoData.finishLocation?.shortName) {
          locationSummaryNote = `${geoData.startLocation.shortName} → ${geoData.finishLocation.shortName}`;
        } else if (geoData.startLocation?.shortName) {
          locationSummaryNote = geoData.startLocation.shortName;
        }
      }
    } catch {
      if (!hasUserEditedLiveRunNameRef.current) {
        assumedEndName = suggestRunNameFromLocations({
          startLat: session.startLat,
          startLng: session.startLng,
          endLat: resolvedEndLat,
          endLng: resolvedEndLng,
        });
      }
    }

    const baseCompletedEntry = finalizeLiveRunLogEntry({
      session,
      finalPoint: finalGpsPoint,
      endTimestampMs,
      routeName: assumedEndName,
      notes: locationSummaryNote ? `Route: ${locationSummaryNote}` : undefined,
      bodyweightKg: resolvedRunnerBodyweightKg,
      weather: finalWeather || session.weather || liveHubRunWeather || undefined,
      elapsedSecondsOverride: Math.max(
        liveRunElapsedSec,
        Math.round((endTimestampMs - (session.startTimestampMs || endTimestampMs - 1000)) / 1000)
      ),
    });

    const enrichedRunTerrain = await enrichPointsWithDemElevations(baseCompletedEntry.points);
    const completedEntry: RunLogEntry = {
      ...baseCompletedEntry,
      points: enrichedRunTerrain.points,
      elevationGainM:
        enrichedRunTerrain.elevationGainM > 0
          ? enrichedRunTerrain.elevationGainM
          : baseCompletedEntry.elevationGainM,
      splits:
        enrichedRunTerrain.splits.length > 0
          ? enrichedRunTerrain.splits
          : baseCompletedEntry.splits,
    };

    try {
      if (isRegisteredClient) {
        await onSaveRunLog?.(completedEntry, true);
      } else {
        consumeGpsFreeTest('run');
        setFreeRunViewActive(false);
      }
      activeLiveRunRef.current = null;
      hasUserEditedLiveRunNameRef.current = false;
      setActiveLiveRun(null);
      setLiveRunElapsedSec(0);
      writeActiveRunSession(null);
      setLastCompletedLiveRun(completedEntry);
      setFocusedAerobicLocationName(completedEntry.routeName);
      setLiveRunBanner({
        type: 'success',
        text: isRegisteredClient
          ? `Run completed & saved to ${
              currentUser ? 'your account' : 'local device storage (sign in to sync to cloud)'
            }: "${completedEntry.routeName}" · ${(completedEntry.distanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(
              completedEntry.durationSeconds
            )} · ${completedEntry.caloriesBurned} kcal · ${formatWeatherCompactSummary(
              completedEntry.weather
            )}.`
          : `Free test run completed: "${completedEntry.routeName}" (${(completedEntry.distanceMeters / 1000).toFixed(2)} km · ${formatDurationHms(
              completedEntry.durationSeconds
            )}). This was your only free view of the Running GPS Tracker until you register — create a free account to save future runs permanently.`,
      });
      setStatusFeedback({
        type: isRegisteredClient ? 'success' : 'warning',
        text: isRegisteredClient
          ? `Saved completed run "${completedEntry.routeName}" (${(
              completedEntry.distanceMeters / 1000
            ).toFixed(2)} km · ${completedEntry.caloriesBurned} kcal) to your account.`
          : `Free test run complete! This was your only free view until you register a free account.`,
      });
    } finally {
      setIsFinishingLiveRun(false);
    }
  };

  const handleSimulateLiveWaypointStep = () => {
    const session = activeLiveRunRef.current;
    if (!session || session.status !== 'tracking') return;
    const waypoints = KNOWN_CLUB_RUN_LOCATIONS[0].waypoints;
    const lastPt = session.points[session.points.length - 1];
    const stepIdx = liveTestWaypointIdxRef.current % waypoints.length;
    liveTestWaypointIdxRef.current += 1;
    const wp = waypoints[stepIdx];
    const prevWp = waypoints[Math.max(0, stepIdx - 1)];
    // Offset relative to session's captured start GPS coordinate so map polyline connects naturally
    const deltaLat = wp.lat - waypoints[0].lat;
    const deltaLng = wp.lng - waypoints[0].lng;
    const candidateLat = Number((session.startLat + deltaLat).toFixed(6));
    const candidateLng = Number((session.startLng + deltaLng).toFixed(6));
    const segM = lastPt
      ? Math.max(120, haversineDistanceMeters(lastPt, { lat: candidateLat, lng: candidateLng }))
      : Math.max(180, haversineDistanceMeters(prevWp, wp));
    const syntheticTimestamp = Math.max((lastPt?.timestampMs || Date.now()) + 1000, Date.now());
    const stepPoint = buildGpsPointFromCoordinates(
      {
        latitude: candidateLat,
        longitude: candidateLng,
        altitude: wp.alt,
        accuracy: 6,
        speed: Math.min(6.5, segM / 55),
      },
      syntheticTimestamp
    );

    const nextResult = appendPointToLiveRunEntry(session, stepPoint, Date.now(), true);
    activeLiveRunRef.current = nextResult.entry;
    setActiveLiveRun(nextResult.entry);
    writeActiveRunSession(nextResult.entry);
  };

  const handleCancelLiveRun = () => {
    const unsavedClips = activeLiveRunRef.current?.footageClips;
    stopLiveRunWatch();
    activeLiveRunRef.current = null;
    hasUserEditedLiveRunNameRef.current = false;
    liveTestWaypointIdxRef.current = 1;
    setActiveLiveRun(null);
    setLiveRunElapsedSec(0);
    setLiveRunRouteNameDraft('');
    setLiveHubRunWeather(null);
    setFocusedHubRunClipId(null);
    setPendingLiveDiscardActivity(null);
    writeActiveRunSession(null);
    if (unsavedClips?.length) {
      void deleteFootageBlobsForClips(unsavedClips);
    }
    setLiveRunBanner({
      type: 'info',
      text: 'Live run session discarded — GPS telemetry and unsaved video clips were deleted.',
    });
  };

  const handleHubDeleteRunLog = async (runId: string) => {
    await onDeleteRunLog?.(runId);
    if (lastCompletedLiveRun?.id === runId) {
      setLastCompletedLiveRun(null);
      setLiveRunBanner(null);
      setFocusedAerobicLocationName(null);
    }
  };

  const renderLiveRunSessionController = () => {
    const liveDistanceMeters = activeLiveRun?.distanceMeters || 0;
    const liveCalEstimate = activeLiveRun
      ? calculateRunCaloriesBurned(
          liveDistanceMeters,
          Math.max(1, liveRunElapsedSec),
          activeLiveRun.bodyweightKgUsed || resolvedRunnerBodyweightKg
        )
      : 0;
    const liveSpeedKmh =
      activeLiveRun && liveRunElapsedSec > 0 && liveDistanceMeters > 0
        ? Number((liveDistanceMeters / 1000 / (liveRunElapsedSec / 3600)).toFixed(2))
        : 0;
    const livePaceSec =
      liveDistanceMeters >= 15 && liveRunElapsedSec > 0
        ? Math.round((liveRunElapsedSec / liveDistanceMeters) * 1000)
        : 0;
    const latestPoint =
      activeLiveRun && activeLiveRun.points.length > 0
        ? activeLiveRun.points[activeLiveRun.points.length - 1]
        : null;

    return (
      <div className="space-y-3">
        {activeLiveRun?.status === 'tracking' ? (
          <div
            id="fitness-hub-live-run-session"
            className="rounded-2xl border-2 border-emerald-600 bg-slate-950 text-white p-4 sm:p-5 shadow-md space-y-4"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Live Tracking Session Active</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300 tabular-nums">
                    Started{' '}
                    {new Date(
                      activeLiveRun.startTimestampMs || activeLiveRun.startedAtIso
                    ).toLocaleTimeString('en-GB', { hour12: false })}{' '}
                    ({formatDateDdMmYyyy(activeLiveRun.dateIso)})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    Start: {activeLiveRun.startLat.toFixed(5)}, {activeLiveRun.startLng.toFixed(5)}
                  </span>
                  {latestPoint && activeLiveRun.points.length > 1 && (
                    <>
                      <span className="text-slate-600">→</span>
                      <span>
                        Now: {latestPoint.lat.toFixed(5)}, {latestPoint.lng.toFixed(5)}
                      </span>
                    </>
                  )}
                  <span className="text-slate-500">({activeLiveRun.points.length} GPS pts)</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  id="fitness-hub-run-history-view-toggle"
                  type="button"
                  onClick={handleToggleRunHistoryViewMode}
                  aria-pressed={runHistoryViewMode === 'list'}
                  aria-label="Toggle run history view mode"
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {runHistoryViewMode === 'map' ? (
                    <>
                      <List className="w-3.5 h-3.5 text-emerald-400" />
                      <span>List View</span>
                    </>
                  ) : (
                    <>
                      <Route className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Route Map View</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleSimulateLiveWaypointStep}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  title="Simulate advancing along a GPS waypoint when testing indoors"
                >
                  <Navigation className="w-3.5 h-3.5 text-amber-400" />
                  <span>+250m Test GPS Step</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingLiveDiscardActivity('run')}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  title="Discard active run and delete all GPS points & unsaved clips"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Discard Run</span>
                </button>
                <button
                  id="fitness-hub-finish-run-btn"
                  type="button"
                  disabled={isFinishingLiveRun}
                  onClick={() => void finishRun()}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{isFinishingLiveRun ? 'Stopping & Saving...' : 'Stop Run'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-emerald-400" />
                  <span>Duration</span>
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-emerald-400 mt-0.5">
                  {formatDurationHms(liveRunElapsedSec)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-emerald-400" />
                  <span>Total Distance</span>
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-white mt-0.5">
                  {(liveDistanceMeters / 1000).toFixed(2)}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    km ({liveDistanceMeters}m)
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Gauge className="w-3 h-3 text-sky-400" />
                  <span>Speed &amp; Pace</span>
                </div>
                <div className="font-mono text-lg font-bold tabular-nums text-white mt-0.5">
                  {liveSpeedKmh.toFixed(1)} km/h
                </div>
                <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                  {formatPaceMinPerKm(livePaceSec)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Flame className="w-3 h-3 text-amber-400" />
                  <span>Est. Calories Burned</span>
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-amber-300 mt-0.5">
                  {liveCalEstimate} <span className="text-xs font-normal text-slate-400">kcal</span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                  @{resolvedRunnerBodyweightKg}kg ACSM MET
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
              <label
                htmlFor="hub-live-run-route-name"
                className="text-[11px] font-mono uppercase tracking-wider text-slate-400 shrink-0"
              >
                Assumed Run Name (Rename):
              </label>
              <input
                id="hub-live-run-route-name"
                type="text"
                maxLength={100}
                value={liveRunRouteNameDraft}
                onChange={(e) => {
                  hasUserEditedLiveRunNameRef.current = true;
                  setLiveRunRouteNameDraft(e.target.value);
                }}
                placeholder="Assumed from GPS location — edit to rename run..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {(liveHubRunWeather || activeLiveRun.weather) && (() => {
              const wx = liveHubRunWeather || activeLiveRun.weather!;
              return (
                <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-sky-300 font-semibold">
                    <WeatherConditionIcon
                      weather={wx}
                      sizeClass="w-5 h-5"
                      fallbackColorClass="text-sky-300"
                    />
                    <span>
                      Real-Time Run Weather: {wx.conditionText} · {wx.temperatureC}°C (Feels {wx.feelsLikeC}°C)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-300 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Wind className="w-3.5 h-3.5 text-sky-400" />
                      Wind {wx.windSpeedKmh} km/h {wx.windCardinal}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Droplets className="w-3.5 h-3.5 text-sky-400" />
                      {wx.humidityPct}% RH · {wx.precipProbabilityPct}% rain
                    </span>
                  </div>
                </div>
              );
            })()}

            <LiveTrackerEnhancementsBar
              activityType="running"
              isActiveTracking={activeLiveRun.status === 'tracking'}
              liveDistanceMeters={liveDistanceMeters}
              liveSpeedKmh={liveSpeedKmh}
              elapsedSeconds={liveRunElapsedSec}
              recordedClipsCount={(activeLiveRun.footageClips || []).length}
              onOpenProfileVault={onNavigateToClientProfile ? openProfileRunRideVault : undefined}
            />

            <div className="rounded-xl bg-white text-slate-900">
              <LiveSessionFootageRecorder
                activityType="running"
                userId={currentUser?.uid || null}
                routeName={liveRunRouteNameDraft.trim() || activeLiveRun.routeName}
                liveSpeedKmh={liveSpeedKmh}
                liveDistanceMeters={liveDistanceMeters}
                elapsedSeconds={liveRunElapsedSec}
                extraTelemetryLabel={`${formatPaceMinPerKm(livePaceSec)} · ${liveCalEstimate} kcal`}
                weather={liveHubRunWeather || activeLiveRun.weather}
                points={activeLiveRun.points}
                clips={activeLiveRun.footageClips || []}
                compact={true}
                autoOpenPreviewTrigger={autoOpenRunCamTick}
                onOpenProfileVault={onNavigateToClientProfile ? openProfileRunRideVault : undefined}
                onFocusClipOnMap={(clip) => {
                  setShowHubLiveRunTerrainMap(true);
                  setFocusedHubRunClipId(clip.id);
                  setFocusedHubRunClipNonce((n) => n + 1);
                }}
                onClipCaptured={(clip) => {
                  const base = activeLiveRunRef.current || activeLiveRun;
                  const nextClips = normalizeSessionFootageClips([...(base.footageClips || []), clip]);
                  const nextSession = { ...base, footageClips: nextClips };
                  activeLiveRunRef.current = nextSession;
                  setActiveLiveRun(nextSession);
                  writeActiveRunSession(nextSession);
                  setShowHubLiveRunTerrainMap(true);
                  setFocusedHubRunClipId(clip.id);
                  setFocusedHubRunClipNonce((n) => n + 1);
                }}
                onRemoveClip={(clipId) => {
                  const base = activeLiveRunRef.current || activeLiveRun;
                  const removed = (base.footageClips || []).find((c) => c.id === clipId);
                  if (removed) void deleteFootageBlobsForClips([removed]);
                  const nextClips = (base.footageClips || []).filter((c) => c.id !== clipId);
                  const nextSession = { ...base, footageClips: nextClips };
                  activeLiveRunRef.current = nextSession;
                  setActiveLiveRun(nextSession);
                  writeActiveRunSession(nextSession);
                }}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-200 inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Live GPS Route &amp; Camera Clip Map</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowHubLiveRunTerrainMap((v) => !v)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                >
                  {showHubLiveRunTerrainMap ? 'Hide Live Map' : 'Show Live Map'}
                </button>
              </div>
              {showHubLiveRunTerrainMap && (
                <div className="rounded-xl bg-white text-slate-900 p-1.5">
                  <LiveGpsRouteMap
                    activityType="running"
                    polylines={
                      activeLiveRun.points.length >= 2
                        ? [
                            {
                              id: `hub_live_run_${activeLiveRun.id}`,
                              path: activeLiveRun.points.map((p) => ({ lat: p.lat, lng: p.lng })),
                              strokeColor: '#059669',
                              strokeWeight: 5,
                              strokeOpacity: 0.95,
                              zIndex: 4,
                            },
                          ]
                        : []
                    }
                    fitPoints={activeLiveRun.points.map((p) => ({ lat: p.lat, lng: p.lng }))}
                    fitTriggerKey={`hub_run_${activeLiveRun.id}_${activeLiveRun.points.length}`}
                    points={activeLiveRun.points}
                    distanceMeters={Math.max(250, liveDistanceMeters)}
                    durationSeconds={Math.max(30, liveRunElapsedSec)}
                    sessionStartedAtIso={activeLiveRun.startedAtIso}
                    footageClips={activeLiveRun.footageClips || []}
                    startPoint={
                      activeLiveRun.points.length > 0
                        ? {
                            lat: activeLiveRun.points[0].lat,
                            lng: activeLiveRun.points[0].lng,
                            label: 'Run Start',
                          }
                        : null
                    }
                    liveHeadPoint={
                      activeLiveRun.points.length > 0
                        ? {
                            lat: activeLiveRun.points[activeLiveRun.points.length - 1].lat,
                            lng: activeLiveRun.points[activeLiveRun.points.length - 1].lng,
                            label: 'Live Runner Position',
                          }
                        : null
                    }
                    focusedClipId={focusedHubRunClipId}
                    focusClipNonce={focusedHubRunClipNonce}
                    heightClassName="h-[320px] sm:h-[360px]"
                  />
                </div>
              )}
            </div>
          </div>
        ) : null}

        {liveRunBanner && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              liveRunBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : liveRunBanner.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-slate-100 border-slate-300 text-slate-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="font-medium">{liveRunBanner.text}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {lastCompletedLiveRun && (
                <button
                  type="button"
                  onClick={() => {
                    setFocusedAerobicLocationName(lastCompletedLiveRun.routeName);
                    setRunHistoryViewMode('map');
                    setActiveFt2View('runs');
                  }}
                  className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  Review Map &amp; Comparison →
                </button>
              )}
              <button
                type="button"
                onClick={() => setLiveRunBanner(null)}
                className="text-[11px] font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // SEPARATE LIVE CYCLING CONTROLLER & BIKE PROFILE HANDLERS (#fitness-hub)
  // ============================================================================
  const beginLiveCycleGpsWatchStream = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    stopLiveCycleWatch();
    liveCycleWatchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const currentSession = activeLiveCycleRef.current;
        if (!currentSession || currentSession.status !== 'tracking') return;
        const nextPt = buildCycleGpsPointFromCoordinates(
          position.coords,
          position.timestamp || Date.now()
        );
        const result = appendPointToLiveCycleEntry(currentSession, nextPt, Date.now(), false);
        if (result.accepted) {
          activeLiveCycleRef.current = result.entry;
          setActiveLiveCycle(result.entry);
          writeActiveCycleSession(result.entry);
        }
      },
      () => {
        // Keep active session intact with captured start location
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (activeLiveCycle?.status === 'tracking' && liveCycleWatchIdRef.current === null) {
      beginLiveCycleGpsWatchStream();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLiveCycle?.id, activeLiveCycle?.status]);

  const handleHubBikeMakeAndModelDraftChange = (rawInput: string) => {
    setHubBikeMakeAndModelInput(rawInput);
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    const parsed = parseBikeMakeAndModel(trimmed, hubBikeMake, hubBikeModel);
    const localAssumptions = inferLocalBikeAssumptions(parsed.make, parsed.model);
    setHubBikeMake(parsed.make);
    setHubBikeModel(parsed.model);
    setHubBikeAssumptions(localAssumptions);
    const cur = activeLiveCycleRef.current;
    if (cur && cur.status === 'tracking') {
      const updated: CycleLogEntry = {
        ...cur,
        bikeMake: parsed.make,
        bikeModel: parsed.model,
        bikeMakeAndModel: parsed.combined,
        bikeAssumptions: localAssumptions,
      };
      activeLiveCycleRef.current = updated;
      setActiveLiveCycle(updated);
      writeActiveCycleSession(updated);
    }
  };

  const handleApplyHubBikeSpecs = async (
    overrideMake?: string,
    overrideModel?: string,
    overrideCombined?: string
  ) => {
    const parsed = overrideCombined
      ? parseBikeMakeAndModel(overrideCombined, hubBikeMake, hubBikeModel)
      : overrideMake !== undefined || overrideModel !== undefined
        ? {
            make: (overrideMake ?? hubBikeMake).trim() || 'Trek',
            model: (overrideModel ?? hubBikeModel).trim() || 'Domane SL 6',
            combined: formatBikeMakeAndModel(
              (overrideMake ?? hubBikeMake).trim() || 'Trek',
              (overrideModel ?? hubBikeModel).trim() || 'Domane SL 6'
            ),
          }
        : parseBikeMakeAndModel(hubBikeMakeAndModelInput, hubBikeMake, hubBikeModel);

    const nextMake = parsed.make;
    const nextModel = parsed.model;
    const inferred = await fetchBikeAssumptions(
      nextMake,
      nextModel,
      resolvedRunnerBodyweightKg
    );
    const nextCombined = formatBikeMakeAndModel(nextMake, nextModel);
    setHubBikeMake(nextMake);
    setHubBikeModel(nextModel);
    setHubBikeMakeAndModelInput(nextCombined);
    setHubBikeAssumptions(inferred);
    writeSavedDefaultBike({ make: nextMake, model: nextModel, assumptions: inferred });
    const cur = activeLiveCycleRef.current;
    if (cur && cur.status === 'tracking') {
      const updated: CycleLogEntry = {
        ...cur,
        bikeMake: nextMake,
        bikeModel: nextModel,
        bikeMakeAndModel: nextCombined,
        bikeAssumptions: inferred,
      };
      activeLiveCycleRef.current = updated;
      setActiveLiveCycle(updated);
      writeActiveCycleSession(updated);
    }
  };

  const startCycle = async (
    customRouteName?: string,
    overrideBikeMakeAndModel?: string,
    startPointOverride?: { lat: number; lng: number; altitudeMeters?: number; shortName?: string }
  ) => {
    if (isAcquiringCycleGps || activeLiveCycleRef.current?.status === 'tracking') return;

    if (!accessEval.hasAccess) {
      setStatusFeedback({
        type: 'warning',
        text: isRegisteredClient
          ? 'Your Free User account needs Admin Free 1-Week Trial approval to use the Cycle Tracker (or upgrade at £12.99/month / book a PT session).'
          : 'Request access for a Free 1-Week Trial to unlock the Cycle Tracker.',
      });
      if (onOpenClaim14DayAccessPopup) {
        onOpenClaim14DayAccessPopup();
      } else {
        onOpenAuthModal('register');
      }
      return;
    }

    const parsedBike = parseBikeMakeAndModel(
      overrideBikeMakeAndModel ?? hubBikeMakeAndModelInput,
      hubBikeMake,
      hubBikeModel
    );
    const sessionBikeMake = parsedBike.make;
    const sessionBikeModel = parsedBike.model;
    const sessionBikeCombined = parsedBike.combined;
    setHubBikeMake(sessionBikeMake);
    setHubBikeModel(sessionBikeModel);
    setHubBikeMakeAndModelInput(sessionBikeCombined);

    setIsAcquiringCycleGps(true);
    setLastCompletedLiveCycle(null);
    setLiveCycleBanner({
      type: 'info',
      text: startPointOverride
        ? `Starting live open ride on ${sessionBikeCombined} from your chosen Start Point...`
        : `Capturing GPS & real-time weather for your ${sessionBikeCombined}...`,
    });

    const startTimestampMs = Date.now();
    let capturedStartPoint;
    let source: CycleLogEntry['source'] = 'gps_live';
    let fallbackReason = '';

    if (startPointOverride) {
      capturedStartPoint = {
        lat: startPointOverride.lat,
        lng: startPointOverride.lng,
        altitudeMeters: startPointOverride.altitudeMeters,
        timestampMs: startTimestampMs,
      };
      source = 'gps_live';
    } else {
      try {
        capturedStartPoint = await captureBrowserGpsLocation({
          enableHighAccuracy: true,
          timeout: 7000,
          maximumAge: 3000,
        });
      } catch (err) {
        const anchor = KNOWN_CLUB_CYCLE_LOCATIONS[0].center;
        capturedStartPoint = {
          lat: anchor.lat,
          lng: anchor.lng,
          altitudeMeters: anchor.alt,
          timestampMs: startTimestampMs,
        };
        source = 'manual_route';
        fallbackReason = err instanceof Error ? err.message : 'Location unavailable';
      }
    }

    const [resolvedAssumptions, initialWeather] = await Promise.all([
      fetchBikeAssumptions(sessionBikeMake, sessionBikeModel, resolvedRunnerBodyweightKg),
      fetchActivityWeather(capturedStartPoint.lat, capturedStartPoint.lng),
    ]);
    setHubBikeAssumptions(resolvedAssumptions);
    writeSavedDefaultBike({
      make: sessionBikeMake,
      model: sessionBikeModel,
      assumptions: resolvedAssumptions,
    });
    setLiveHubCycleWeather(initialWeather);

    const initialFallbackRouteName =
      customRouteName ||
      suggestCycleNameFromLocations({
        startLat: capturedStartPoint.lat,
        startLng: capturedStartPoint.lng,
      });

    const initializedRide = initializeLiveCycleLogEntry({
      userId: currentUser?.uid || 'collett_member',
      userName: resolvedHubClientName,
      startPoint: capturedStartPoint,
      startTimestampMs,
      routeName: initialFallbackRouteName,
      bodyweightKg: resolvedRunnerBodyweightKg,
      bikeMake: sessionBikeMake,
      bikeModel: sessionBikeModel,
      bikeAssumptions: resolvedAssumptions,
      weather: initialWeather,
      source,
    });

    hasUserEditedLiveCycleNameRef.current = Boolean(customRouteName);
    activeLiveCycleRef.current = initializedRide;
    liveTestCycleWaypointIdxRef.current = 1;
    setActiveLiveCycle(initializedRide);
    setLiveCycleRouteNameDraft(initializedRide.routeName);
    setLiveCycleElapsedSec(1);
    writeActiveCycleSession(initializedRide);

    if (!customRouteName) {
      fetch('/api/runs/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: capturedStartPoint.lat,
          lng: capturedStartPoint.lng,
          activityType: 'cycling',
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { suggestedRunName?: string; startLocation?: { shortName?: string } } | null) => {
          const suggested = data?.suggestedRunName?.trim();
          const current = activeLiveCycleRef.current;
          if (!suggested || !current || current.id !== initializedRide.id) return;
          if (!hasUserEditedLiveCycleNameRef.current) {
            const updatedSession: CycleLogEntry = {
              ...current,
              routeName: suggested,
              notes: data?.startLocation?.shortName
                ? `Start: ${data.startLocation.shortName}`
                : current.notes,
            };
            activeLiveCycleRef.current = updatedSession;
            setActiveLiveCycle(updatedSession);
            setLiveCycleRouteNameDraft(suggested);
            writeActiveCycleSession(updatedSession);
          }
        })
        .catch(() => {
          // Keep synchronous cycling fallback name
        });
    }

    if (source === 'gps_live') {
      beginLiveCycleGpsWatchStream();
      setLiveCycleBanner({
        type: 'success',
        text: `Live cycling session active on ${sessionBikeCombined} (${resolvedAssumptions.categoryLabel}) · Weather: ${formatWeatherCompactSummary(
          initialWeather
        )}.`,
      });
    } else {
      setLiveCycleBanner({
        type: 'warning',
        text: `Live cycling session initialized on ${sessionBikeCombined} (${fallbackReason} — anchored at Oundle cycling loop) · Weather: ${formatWeatherCompactSummary(
          initialWeather
        )}.`,
      });
    }

    setIsAcquiringCycleGps(false);
  };

  const finishCycle = async () => {
    const session = activeLiveCycleRef.current;
    if (!session || isFinishingLiveCycle) return;

    setIsFinishingLiveCycle(true);
    stopLiveCycleWatch();

    const parsedFinalBike = parseBikeMakeAndModel(
      hubBikeMakeAndModelInput,
      session.bikeMake || hubBikeMake,
      session.bikeModel || hubBikeModel
    );

    const endTimestampMs = Date.now();
    let finalGpsPoint = null;
    try {
      finalGpsPoint = await captureBrowserGpsLocation({
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 2000,
      });
    } catch {
      finalGpsPoint = session.points[session.points.length - 1] || null;
    }

    const resolvedEndLat = finalGpsPoint?.lat ?? session.endLat ?? session.startLat;
    const resolvedEndLng = finalGpsPoint?.lng ?? session.endLng ?? session.startLng;
    const [finalWeather, finalAssumptions] = await Promise.all([
      fetchActivityWeather(resolvedEndLat, resolvedEndLng),
      fetchBikeAssumptions(parsedFinalBike.make, parsedFinalBike.model, resolvedRunnerBodyweightKg),
    ]);
    setLiveHubCycleWeather(finalWeather);
    setHubBikeMake(parsedFinalBike.make);
    setHubBikeModel(parsedFinalBike.model);
    setHubBikeMakeAndModelInput(parsedFinalBike.combined);
    setHubBikeAssumptions(finalAssumptions);
    writeSavedDefaultBike({
      make: parsedFinalBike.make,
      model: parsedFinalBike.model,
      assumptions: finalAssumptions,
    });

    let assumedEndName = liveCycleRouteNameDraft.trim() || session.routeName;
    let locationSummaryNote = '';
    try {
      const geoResp = await fetch('/api/runs/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: session.startLat,
          lng: session.startLng,
          endLat: resolvedEndLat,
          endLng: resolvedEndLng,
          activityType: 'cycling',
        }),
        signal: AbortSignal.timeout(2500),
      });
      if (geoResp.ok) {
        const geoData = (await geoResp.json()) as {
          suggestedRunName?: string;
          startLocation?: { shortName?: string };
          finishLocation?: { shortName?: string } | null;
        };
        if (!hasUserEditedLiveCycleNameRef.current && geoData.suggestedRunName) {
          assumedEndName = geoData.suggestedRunName;
        }
        if (geoData.startLocation?.shortName && geoData.finishLocation?.shortName) {
          locationSummaryNote = `${geoData.startLocation.shortName} → ${geoData.finishLocation.shortName}`;
        } else if (geoData.startLocation?.shortName) {
          locationSummaryNote = geoData.startLocation.shortName;
        }
      }
    } catch {
      if (!hasUserEditedLiveCycleNameRef.current) {
        assumedEndName = suggestCycleNameFromLocations({
          startLat: session.startLat,
          startLng: session.startLng,
          endLat: resolvedEndLat,
          endLng: resolvedEndLng,
        });
      }
    }

    const baseCompletedRide = finalizeLiveCycleLogEntry({
      session: {
        ...session,
        bikeMake: parsedFinalBike.make,
        bikeModel: parsedFinalBike.model,
        bikeMakeAndModel: parsedFinalBike.combined,
        bikeAssumptions: finalAssumptions,
      },
      finalPoint: finalGpsPoint,
      endTimestampMs,
      routeName: assumedEndName,
      notes: locationSummaryNote ? `Route: ${locationSummaryNote}` : undefined,
      bodyweightKg: resolvedRunnerBodyweightKg,
      weather: finalWeather || session.weather || liveHubCycleWeather || undefined,
      elapsedSecondsOverride: Math.max(
        liveCycleElapsedSec,
        Math.round((endTimestampMs - (session.startTimestampMs || endTimestampMs - 1000)) / 1000)
      ),
    });

    const enrichedRideTerrain = await enrichPointsWithDemElevations(baseCompletedRide.points);
    const completedRide: CycleLogEntry = {
      ...baseCompletedRide,
      points: enrichedRideTerrain.points,
      elevationGainM:
        enrichedRideTerrain.elevationGainM > 0
          ? enrichedRideTerrain.elevationGainM
          : baseCompletedRide.elevationGainM,
      splits:
        enrichedRideTerrain.splits.length > 0
          ? enrichedRideTerrain.splits
          : baseCompletedRide.splits,
    };

    try {
      if (isRegisteredClient) {
        await onSaveCycleLog?.(completedRide);
      } else {
        consumeGpsFreeTest('cycle');
        setFreeCycleViewActive(false);
      }
      activeLiveCycleRef.current = null;
      hasUserEditedLiveCycleNameRef.current = false;
      setActiveLiveCycle(null);
      setLiveCycleElapsedSec(0);
      writeActiveCycleSession(null);
      setLastCompletedLiveCycle(completedRide);
      setFocusedCycleLocationName(completedRide.routeName);
      setLiveCycleBanner({
        type: 'success',
        text: isRegisteredClient
          ? `Ride saved to ${
              currentUser ? 'your Cycling Log' : 'local device storage'
            }: "${completedRide.routeName}" · ${(completedRide.distanceMeters / 1000).toFixed(2)} km · ~${
              completedRide.estimatedPowerWatts
            } W · ${completedRide.caloriesBurned} kcal · ${completedRide.bikeMake} ${
              completedRide.bikeModel
            } · ${formatWeatherCompactSummary(completedRide.weather)}.`
          : `Free test ride completed: "${completedRide.routeName}" on ${completedRide.bikeMake} ${completedRide.bikeModel} (${(completedRide.distanceMeters / 1000).toFixed(2)} km · ~${completedRide.estimatedPowerWatts} W). This was your only free view of the Cycling GPS Tracker until you register — create a free account to save future rides permanently.`,
      });
      setStatusFeedback({
        type: isRegisteredClient ? 'success' : 'warning',
        text: isRegisteredClient
          ? `Saved completed cycle ride "${completedRide.routeName}" (${(
              completedRide.distanceMeters / 1000
            ).toFixed(2)} km · ${completedRide.estimatedPowerWatts} W) to your Cycling Log.`
          : `Free test ride complete! This was your only free view until you register a free account.`,
      });
    } finally {
      setIsFinishingLiveCycle(false);
    }
  };

  const handleSimulateLiveCycleWaypointStep = () => {
    const session = activeLiveCycleRef.current;
    if (!session || session.status !== 'tracking') return;
    const waypoints = KNOWN_CLUB_CYCLE_LOCATIONS[0].waypoints;
    const lastPt = session.points[session.points.length - 1];
    const stepIdx = liveTestCycleWaypointIdxRef.current % waypoints.length;
    liveTestCycleWaypointIdxRef.current += 1;
    const wp = waypoints[stepIdx];
    const deltaLat = wp.lat - waypoints[0].lat;
    const deltaLng = wp.lng - waypoints[0].lng;
    const candidateLat = Number((session.startLat + deltaLat).toFixed(6));
    const candidateLng = Number((session.startLng + deltaLng).toFixed(6));
    const syntheticTimestamp = Math.max((lastPt?.timestampMs || Date.now()) + 1000, Date.now());
    const stepPoint = buildCycleGpsPointFromCoordinates(
      {
        latitude: candidateLat,
        longitude: candidateLng,
        altitude: wp.alt,
        accuracy: 6,
        speed: Math.min(14, (hubBikeAssumptions.expectedCruiseSpeedKmhMax || 28) / 3.6),
      },
      syntheticTimestamp
    );

    const nextResult = appendPointToLiveCycleEntry(session, stepPoint, Date.now(), true);
    activeLiveCycleRef.current = nextResult.entry;
    setActiveLiveCycle(nextResult.entry);
    writeActiveCycleSession(nextResult.entry);
  };

  const handleCancelLiveCycle = () => {
    const unsavedClips = activeLiveCycleRef.current?.footageClips;
    stopLiveCycleWatch();
    activeLiveCycleRef.current = null;
    hasUserEditedLiveCycleNameRef.current = false;
    liveTestCycleWaypointIdxRef.current = 1;
    setActiveLiveCycle(null);
    setLiveCycleElapsedSec(0);
    setLiveCycleRouteNameDraft('');
    setLiveHubCycleWeather(null);
    setFocusedHubRideClipId(null);
    setPendingLiveDiscardActivity(null);
    writeActiveCycleSession(null);
    if (unsavedClips?.length) {
      void deleteFootageBlobsForClips(unsavedClips);
    }
    setLiveCycleBanner({
      type: 'info',
      text: 'Live cycle session discarded — GPS telemetry and unsaved video clips were deleted.',
    });
  };

  const handleHubDeleteCycleLog = async (cycleId: string) => {
    await onDeleteCycleLog?.(cycleId);
    if (lastCompletedLiveCycle?.id === cycleId) {
      setLastCompletedLiveCycle(null);
      setLiveCycleBanner(null);
      setFocusedCycleLocationName(null);
    }
  };

  const renderLiveCycleSessionController = () => {
    const liveDistanceMeters = activeLiveCycle?.distanceMeters || 0;
    const livePerf = activeLiveCycle
      ? calculateCyclingPowerAndCalories({
          distanceMeters: liveDistanceMeters,
          durationSeconds: Math.max(1, liveCycleElapsedSec),
          bodyweightKg: activeLiveCycle.bodyweightKgUsed || resolvedRunnerBodyweightKg,
          elevationGainM: activeLiveCycle.elevationGainM,
          bikeAssumptions: activeLiveCycle.bikeAssumptions || hubBikeAssumptions,
          windSpeedKmh: (liveHubCycleWeather || activeLiveCycle.weather)?.windSpeedKmh,
        })
      : { estimatedPowerWatts: 0, caloriesBurned: 0 };
    const liveSpeedKmh =
      activeLiveCycle && liveCycleElapsedSec > 0 && liveDistanceMeters > 0
        ? Number((liveDistanceMeters / 1000 / (liveCycleElapsedSec / 3600)).toFixed(1))
        : 0;
    const latestPoint =
      activeLiveCycle && activeLiveCycle.points.length > 0
        ? activeLiveCycle.points[activeLiveCycle.points.length - 1]
        : null;

    return (
      <div className="space-y-3">
        {activeLiveCycle?.status === 'tracking' ? (
          <div
            id="fitness-hub-live-cycle-session"
            className="rounded-2xl border-2 border-sky-500 bg-slate-950 text-white p-4 sm:p-5 shadow-md space-y-4"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-sky-400 font-bold">
                  <span className="inline-block w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                  <span>Live Cycling Session Active</span>
                  <span className="text-slate-600">·</span>
                  <span className="px-2 py-0.5 rounded bg-sky-900/70 text-sky-200 border border-sky-700/60">
                    {hubBikeMake} {hubBikeModel} ({hubBikeAssumptions.categoryLabel})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
                  <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>
                    Start: {activeLiveCycle.startLat.toFixed(5)}, {activeLiveCycle.startLng.toFixed(5)}
                  </span>
                  {latestPoint && activeLiveCycle.points.length > 1 && (
                    <>
                      <span className="text-slate-600">→</span>
                      <span>
                        Now: {latestPoint.lat.toFixed(5)}, {latestPoint.lng.toFixed(5)}
                      </span>
                    </>
                  )}
                  <span className="text-slate-500">({activeLiveCycle.points.length} GPS pts)</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  id="fitness-hub-cycle-history-view-toggle"
                  type="button"
                  onClick={handleToggleCycleHistoryViewMode}
                  aria-pressed={cycleHistoryViewMode === 'list'}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {cycleHistoryViewMode === 'map' ? (
                    <>
                      <List className="w-3.5 h-3.5 text-sky-400" />
                      <span>List View</span>
                    </>
                  ) : (
                    <>
                      <Route className="w-3.5 h-3.5 text-sky-400" />
                      <span>Route Map View</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleSimulateLiveCycleWaypointStep}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Bike className="w-3.5 h-3.5 text-amber-400" />
                  <span>+800m Test GPS Step</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingLiveDiscardActivity('cycle')}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  title="Discard active ride and delete all GPS points & unsaved clips"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Discard Ride</span>
                </button>
                <button
                  id="fitness-hub-finish-cycle-btn"
                  type="button"
                  disabled={isFinishingLiveCycle}
                  onClick={() => void finishCycle()}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{isFinishingLiveCycle ? 'Stopping & Saving...' : 'Stop Ride'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-sky-400" />
                  <span>Ride Duration</span>
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-sky-400 mt-0.5">
                  {formatDurationHms(liveCycleElapsedSec)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-sky-400" />
                  <span>Ride Distance</span>
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-white mt-0.5">
                  {(liveDistanceMeters / 1000).toFixed(2)}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    km ({liveDistanceMeters}m)
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-400" />
                  <span>Speed &amp; Est. Power</span>
                </div>
                <div className="font-mono text-lg font-bold tabular-nums text-white mt-0.5">
                  {liveSpeedKmh.toFixed(1)} km/h · {livePerf.estimatedPowerWatts} W
                </div>
                <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                  CdA {hubBikeAssumptions.dragAreaCdaM2} m² · Crr {hubBikeAssumptions.rollingResistanceCrr}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Flame className="w-3 h-3 text-amber-400" />
                  <span>Est. Calories Burned</span>
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-amber-300 mt-0.5">
                  {livePerf.caloriesBurned} <span className="text-xs font-normal text-slate-400">kcal</span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                  Bike +{hubBikeAssumptions.estimatedBikeWeightKg}kg · Rider {resolvedRunnerBodyweightKg}kg
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label
                  htmlFor="hub-live-cycle-bike-make-model"
                  className="text-[11px] font-mono text-slate-400 shrink-0"
                >
                  Bike Make and Model:
                </label>
                <input
                  id="hub-live-cycle-bike-make-model"
                  type="text"
                  list="hub-bike-make-model-suggestions"
                  maxLength={140}
                  value={hubBikeMakeAndModelInput}
                  onChange={(e) => handleHubBikeMakeAndModelDraftChange(e.target.value)}
                  onBlur={() => void handleApplyHubBikeSpecs()}
                  placeholder="e.g. Trek Domane SL 6 or Specialized Tarmac SL7"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label
                  htmlFor="hub-live-cycle-route-name"
                  className="text-[11px] font-mono text-slate-400 shrink-0"
                >
                  Assumed Ride Name (Rename):
                </label>
                <input
                  id="hub-live-cycle-route-name"
                  type="text"
                  maxLength={100}
                  value={liveCycleRouteNameDraft}
                  onChange={(e) => {
                    hasUserEditedLiveCycleNameRef.current = true;
                    setLiveCycleRouteNameDraft(e.target.value);
                  }}
                  placeholder="Assumed from GPS location — edit to rename ride..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            {(liveHubCycleWeather || activeLiveCycle.weather) && (() => {
              const wx = liveHubCycleWeather || activeLiveCycle.weather!;
              return (
                <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-sky-300 font-semibold">
                    <WeatherConditionIcon
                      weather={wx}
                      sizeClass="w-5 h-5"
                      fallbackColorClass="text-sky-300"
                    />
                    <span>
                      Real-Time Ride Weather: {wx.conditionText} · {wx.temperatureC}°C (Feels {wx.feelsLikeC}°C)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-300 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Wind className="w-3.5 h-3.5 text-sky-400" />
                      Wind {wx.windSpeedKmh} km/h {wx.windCardinal}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Droplets className="w-3.5 h-3.5 text-sky-400" />
                      {wx.humidityPct}% RH · {wx.precipProbabilityPct}% rain
                    </span>
                  </div>
                </div>
              );
            })()}

            <LiveTrackerEnhancementsBar
              activityType="cycling"
              isActiveTracking={activeLiveCycle.status === 'tracking'}
              liveDistanceMeters={liveDistanceMeters}
              liveSpeedKmh={liveSpeedKmh}
              elapsedSeconds={liveCycleElapsedSec}
              recordedClipsCount={(activeLiveCycle.footageClips || []).length}
              onOpenProfileVault={onNavigateToClientProfile ? openProfileRunRideVault : undefined}
            />

            <div className="rounded-xl bg-white text-slate-900">
              <LiveSessionFootageRecorder
                activityType="cycling"
                userId={currentUser?.uid || null}
                routeName={liveCycleRouteNameDraft.trim() || activeLiveCycle.routeName}
                liveSpeedKmh={liveSpeedKmh}
                liveDistanceMeters={liveDistanceMeters}
                elapsedSeconds={liveCycleElapsedSec}
                extraTelemetryLabel={`${livePerf.estimatedPowerWatts}W · ${hubBikeMake} ${hubBikeModel}`}
                weather={liveHubCycleWeather || activeLiveCycle.weather}
                points={activeLiveCycle.points}
                clips={activeLiveCycle.footageClips || []}
                compact={true}
                autoOpenPreviewTrigger={autoOpenRideCamTick}
                onOpenProfileVault={onNavigateToClientProfile ? openProfileRunRideVault : undefined}
                onFocusClipOnMap={(clip) => {
                  setShowHubLiveRideTerrainMap(true);
                  setFocusedHubRideClipId(clip.id);
                  setFocusedHubRideClipNonce((n) => n + 1);
                }}
                onClipCaptured={(clip) => {
                  const base = activeLiveCycleRef.current || activeLiveCycle;
                  const nextClips = normalizeSessionFootageClips([...(base.footageClips || []), clip]);
                  const nextSession = { ...base, footageClips: nextClips };
                  activeLiveCycleRef.current = nextSession;
                  setActiveLiveCycle(nextSession);
                  writeActiveCycleSession(nextSession);
                  setShowHubLiveRideTerrainMap(true);
                  setFocusedHubRideClipId(clip.id);
                  setFocusedHubRideClipNonce((n) => n + 1);
                }}
                onRemoveClip={(clipId) => {
                  const base = activeLiveCycleRef.current || activeLiveCycle;
                  const removed = (base.footageClips || []).find((c) => c.id === clipId);
                  if (removed) void deleteFootageBlobsForClips([removed]);
                  const nextClips = (base.footageClips || []).filter((c) => c.id !== clipId);
                  const nextSession = { ...base, footageClips: nextClips };
                  activeLiveCycleRef.current = nextSession;
                  setActiveLiveCycle(nextSession);
                  writeActiveCycleSession(nextSession);
                }}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-sky-200 inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Live GPS Route &amp; Camera Clip Map</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowHubLiveRideTerrainMap((v) => !v)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                >
                  {showHubLiveRideTerrainMap ? 'Hide Live Map' : 'Show Live Map'}
                </button>
              </div>
              {showHubLiveRideTerrainMap && (
                <div className="rounded-xl bg-white text-slate-900 p-1.5">
                  <LiveGpsRouteMap
                    activityType="cycling"
                    polylines={
                      activeLiveCycle.points.length >= 2
                        ? [
                            {
                              id: `hub_live_cycle_${activeLiveCycle.id}`,
                              path: activeLiveCycle.points.map((p) => ({ lat: p.lat, lng: p.lng })),
                              strokeColor: '#0284c7',
                              strokeWeight: 5,
                              strokeOpacity: 0.95,
                              zIndex: 4,
                            },
                          ]
                        : []
                    }
                    fitPoints={activeLiveCycle.points.map((p) => ({ lat: p.lat, lng: p.lng }))}
                    fitTriggerKey={`hub_cyc_${activeLiveCycle.id}_${activeLiveCycle.points.length}`}
                    points={activeLiveCycle.points}
                    distanceMeters={Math.max(500, liveDistanceMeters)}
                    durationSeconds={Math.max(30, liveCycleElapsedSec)}
                    sessionStartedAtIso={activeLiveCycle.startedAtIso}
                    footageClips={activeLiveCycle.footageClips || []}
                    startPoint={
                      activeLiveCycle.points.length > 0
                        ? {
                            lat: activeLiveCycle.points[0].lat,
                            lng: activeLiveCycle.points[0].lng,
                            label: 'Ride Start',
                          }
                        : null
                    }
                    liveHeadPoint={
                      activeLiveCycle.points.length > 0
                        ? {
                            lat: activeLiveCycle.points[activeLiveCycle.points.length - 1].lat,
                            lng: activeLiveCycle.points[activeLiveCycle.points.length - 1].lng,
                            label: 'Live Cyclist Position',
                          }
                        : null
                    }
                    focusedClipId={focusedHubRideClipId}
                    focusClipNonce={focusedHubRideClipNonce}
                    heightClassName="h-[320px] sm:h-[360px]"
                  />
                </div>
              )}
            </div>
          </div>
        ) : null}

        {liveCycleBanner && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              liveCycleBanner.type === 'success'
                ? 'bg-sky-50 border-sky-200 text-sky-950'
                : liveCycleBanner.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-slate-100 border-slate-300 text-slate-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Check className="w-4 h-4 text-sky-700 shrink-0" />
              <span className="font-medium">{liveCycleBanner.text}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {lastCompletedLiveCycle && (
                <button
                  type="button"
                  onClick={() => {
                    setFocusedCycleLocationName(lastCompletedLiveCycle.routeName);
                    setCycleHistoryViewMode('map');
                    setActiveFt2View('cycling_tracker');
                  }}
                  className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  Review Map &amp; Comparison →
                </button>
              )}
              <button
                type="button"
                onClick={() => setLiveCycleBanner(null)}
                className="text-[11px] font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderGpsRunTrackerPanel = () => (
    <GpsRunTrackerPanel
      currentUserId={currentUser?.uid || null}
      currentUserName={resolvedHubClientName}
      isRegisteredClient={isRegisteredClient}
      hasTrackerAccess={accessEval.hasAccess}
      bodyweightKg={resolvedRunnerBodyweightKg}
      runLogs={runLogs}
      includeSeedDemoRuns={!hasClearedTestData}
      activeHubLiveRun={activeLiveRun}
      runHistoryViewMode={runHistoryViewMode}
      onChangeRunHistoryViewMode={setRunHistoryViewMode}
      setupRunTriggerTick={setupRunTriggerTick}
      onHubStartRunFromPoint={(startPt, routeName) => startRun(routeName, startPt)}
      onHubFinishRun={() => finishRun()}
      onHubDiscardRun={handleCancelLiveRun}
      isFinishingHubRun={isFinishingLiveRun}
      onSaveRunLog={async (entry, alsoLogWorkoutDiary) => {
        await onSaveRunLog?.(entry, alsoLogWorkoutDiary);
      }}
      onRenameRunLog={async (runId, nextName, nextNotes) => {
        await onRenameRunLog?.(runId, nextName, nextNotes);
      }}
      onDeleteRunLog={handleHubDeleteRunLog}
      onUpdateRunFootage={async (runId, clips) => {
        await onUpdateRunFootage?.(runId, clips);
      }}
      onOpenAuthModal={onOpenAuthModal}
      externalFreeTrialActive={freeRunViewActive}
      onActivateFreeTrial={() => setFreeRunViewActive(true)}
      onCompleteFreeTrial={() => setFreeRunViewActive(false)}
    />
  );

  const renderAerobicStaminaTrainingSection = () => (
    <AerobicStaminaTrainingSection
      currentUserId={currentUser?.uid || null}
      currentUserName={resolvedHubClientName}
      isRegisteredClient={isRegisteredClient}
      bodyweightKg={resolvedRunnerBodyweightKg}
      runLogs={runLogs}
      cycleLogs={cycleLogs}
      includeSeedDemoRuns={!hasClearedTestData}
      focusedLocationName={focusedAerobicLocationName}
      defaultOpenGpsTracker={true}
      gpsRunTrackerSlot={renderGpsRunTrackerPanel()}
      activeHubLiveRun={activeLiveRun}
      isAcquiringStartGps={isAcquiringStartGps}
      isFinishingLiveRun={isFinishingLiveRun}
      runHistoryViewMode={runHistoryViewMode}
      onChangeRunHistoryViewMode={setRunHistoryViewMode}
      onHubStartRun={() => startRun()}
      onHubFinishRun={() => finishRun()}
      onHubDiscardRun={handleCancelLiveRun}
      onOpenStartRunPopup={() => void startRun()}
      onOpenLiveGpsMap={() => setActiveFt2View('runs')}
      onRenameRunLog={async (runId, nextName, nextNotes) => {
        await onRenameRunLog?.(runId, nextName, nextNotes);
      }}
      onDeleteRunLog={handleHubDeleteRunLog}
      onUpdateRunFootage={async (runId, clips) => {
        await onUpdateRunFootage?.(runId, clips);
      }}
      onOpenAuthModal={onOpenAuthModal}
    />
  );

  const renderGpsCycleTrackerPanel = () => (
    <GpsCycleTrackerPanel
      currentUserId={currentUser?.uid || null}
      currentUserName={resolvedHubClientName}
      isRegisteredClient={isRegisteredClient}
      hasTrackerAccess={accessEval.hasAccess}
      bodyweightKg={resolvedRunnerBodyweightKg}
      cycleLogs={cycleLogs}
      includeSeedDemoRides={!hasClearedTestData}
      activeHubLiveCycle={activeLiveCycle}
      cycleHistoryViewMode={cycleHistoryViewMode}
      onChangeCycleHistoryViewMode={setCycleHistoryViewMode}
      setupCycleTriggerTick={setupCycleTriggerTick}
      selectedBikeMake={hubBikeMake}
      selectedBikeModel={hubBikeModel}
      onHubStartCycleFromPoint={(startPt, routeName, bikeInput) =>
        startCycle(routeName, bikeInput, startPt)
      }
      onHubFinishCycle={() => finishCycle()}
      onHubDiscardCycle={handleCancelLiveCycle}
      isFinishingHubCycle={isFinishingLiveCycle}
      onSaveCycleLog={async (entry) => {
        await onSaveCycleLog?.(entry);
      }}
      onRenameCycleLog={async (cycleId, nextName, nextNotes) => {
        await onRenameCycleLog?.(cycleId, nextName, nextNotes);
      }}
      onDeleteCycleLog={handleHubDeleteCycleLog}
      onUpdateCycleFootage={async (cycleId, clips) => {
        await onUpdateCycleFootage?.(cycleId, clips);
      }}
      onBikeProfileUpdated={(make, model, assumptions) => {
        setHubBikeMake(make);
        setHubBikeModel(model);
        setHubBikeMakeAndModelInput(formatBikeMakeAndModel(make, model));
        setHubBikeAssumptions(assumptions);
      }}
      onOpenAuthModal={onOpenAuthModal}
      externalFreeTrialActive={freeCycleViewActive}
      onActivateFreeTrial={() => setFreeCycleViewActive(true)}
      onCompleteFreeTrial={() => setFreeCycleViewActive(false)}
    />
  );

  const renderCyclingPerformanceSection = () => (
    <CyclingPerformanceSection
      currentUserId={currentUser?.uid || null}
      currentUserName={resolvedHubClientName}
      isRegisteredClient={isRegisteredClient}
      bodyweightKg={resolvedRunnerBodyweightKg}
      cycleLogs={cycleLogs}
      runLogs={runLogs}
      includeSeedDemoRides={!hasClearedTestData}
      focusedLocationName={focusedCycleLocationName}
      defaultOpenGpsTracker={true}
      gpsCycleTrackerSlot={renderGpsCycleTrackerPanel()}
      activeHubLiveCycle={activeLiveCycle}
      isAcquiringStartGps={isAcquiringCycleGps}
      isFinishingLiveCycle={isFinishingLiveCycle}
      cycleHistoryViewMode={cycleHistoryViewMode}
      onChangeCycleHistoryViewMode={setCycleHistoryViewMode}
      selectedBikeMake={hubBikeMake}
      selectedBikeModel={hubBikeModel}
      onSelectBikeForSession={async (make, model) => {
        await handleApplyHubBikeSpecs(make, model);
      }}
      onHubStartCycle={(bikeInput) => startCycle(undefined, bikeInput)}
      onHubFinishCycle={() => finishCycle()}
      onHubDiscardCycle={handleCancelLiveCycle}
      onOpenLiveGpsMap={() => setActiveFt2View('cycling_tracker')}
      onRenameCycleLog={async (cycleId, nextName, nextNotes) => {
        await onRenameCycleLog?.(cycleId, nextName, nextNotes);
      }}
      onDeleteCycleLog={handleHubDeleteCycleLog}
      onUpdateCycleFootage={async (cycleId, clips) => {
        await onUpdateCycleFootage?.(cycleId, clips);
      }}
      onOpenAuthModal={onOpenAuthModal}
    />
  );

  const hasAnyRealNutrientData =
    mealSchedules.length > 0 ||
    hasCompletedMacroTargets ||
    targetDailyCalories > 0 ||
    progressCheckins.some(
      (c) =>
        (c.caloriesKcal && c.caloriesKcal > 0) ||
        (c.proteinGrams && c.proteinGrams > 0) ||
        (c.bodyweightKg && c.bodyweightKg > 0)
    );

  const isNutrientViewBlankAfterClear = Boolean(
    effectiveHasClearedTestData && !hasAnyRealNutrientData && !userOpenedEmptyNutrientLogger
  );

  const renderNutrientViewWorkspace = () => {
    if (isNutrientViewBlankAfterClear) {
      return (
        <div
          id="ft2-nutrient-view-empty-cleared"
          className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 text-center shadow-xs space-y-4"
        >
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center">
            <Utensils className="w-5 h-5 text-slate-500" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              No Nutrient Data Yet
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              All test data has been cleared from Nutrient View. Complete your Questionnaire to
              generate your personalised calorie and macro targets, or start logging your own meals
              below.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleTriggerQuestionnaireFromTracker}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>Complete Questionnaire</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUserOpenedEmptyNutrientLogger(true);
                setIsMacroTargetsDropdownOpen(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Utensils className="w-4 h-4 text-emerald-600" />
              <span>Log My First Meal / Set Macro Targets</span>
            </button>
          </div>
        </div>
      );
    }

    return (
    <>
      {renderTopDailyMacroTargetsDropdown()}

      <ClientMealUploadAssumptionsCard
        selectedDateIso={mealDateIso}
        mealSchedules={mealSchedules}
        clientUserId={currentUser?.uid || null}
        clientName={resolvedHubClientName}
        includeSeededForRegistered={Boolean(
          (isRegisteredClient || Boolean(currentUser) || isRecognisedByCookie) &&
            !effectiveHasClearedTestData
        )}
        isClearedBlankState={effectiveHasClearedTestData}
        targetCaloriesKcal={targetDailyCalories}
        targetProteinGrams={targetProteinGrams}
        targetCarbsGrams={targetCarbsGrams}
        targetFatGrams={targetFatGrams}
        onOpenAiMealTracker={onOpenAiMealTrackerPreview}
      />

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
        disableFallbackDemoData={effectiveHasClearedTestData}
      />

      {/* 7-Day Body Weight & Total Macro Intake Trend (Recharts AreaChart) — Copied from Fitness Tracker page under Daily Calories, Protein, Carbs & Fats Intake */}
      <div className="[&>div]:mb-0">
        <WeeklyTrendSummaryView
          selectedDateIso={mealDateIso}
          onSelectDateIso={(nextDate) => {
            setMealDateIso(nextDate);
            setExerciseDateIso(nextDate);
          }}
          mealSchedules={mealSchedules}
          progressCheckins={progressCheckins}
          currentUserId={currentUser?.uid || null}
          currentUserName={
            (
              currentUser?.displayName ||
              recognisedUserName ||
              currentUser?.email?.split('@')[0] ||
              'Club Member'
            ).trim()
          }
          teamName={activeMemberProfile?.teamName || 'Iron Barbell Squad'}
          currentWeightKg={effectiveHasClearedTestData ? 0 : activeMemberProfile?.currentWeightKg || 82}
          targetWeightKg={effectiveHasClearedTestData ? 0 : activeMemberProfile?.targetWeightKg || 77}
          targetProteinGrams={targetProteinGrams}
          targetCarbsGrams={targetCarbsGrams}
          targetFatGrams={targetFatGrams}
          targetDailyCalories={targetDailyCalories}
          disableFallbackDemoData={effectiveHasClearedTestData}
        />
      </div>

      {/* Tailored 7-Day Macro Consistency Review & Target Action Plan — Directly below 7-Day Body Weight & Total Macro Intake Trend */}
      {renderTailored7DayMacroConsistencySection()}

      <div className="pt-4 border-t-2 border-slate-200 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-emerald-700 font-bold">
              <Utensils className="w-3.5 h-3.5" />
              <span>Combined Mode · AI Meal Scanner &amp; Nutrition Log</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
              Record Your Meals — Enter a Meal Description or Upload / Capture a Meal Photo
            </h2>
            <p className="text-xs text-slate-600">
              Simply type what you ate and record it, upload a photo from your device, or take a
              meal photo. Camera access is only requested if you click{' '}
              <strong>&ldquo;Use Camera to Photograph Meal&rdquo;</strong> below.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 6 Columns: Meal Description & Photo Input Form */}
          <form
            onSubmit={handleRecordMealEntry}
            className="lg:col-span-6 border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">
                  1. Enter Meal Description &amp; Optional Meal Photo
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[11px] font-mono text-emerald-800 font-semibold">
                Text + Photo Supported
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Meal Date
                </label>
                <UkDateInput
                  required
                  value={mealDateIso}
                  onChange={(e) => setMealDateIso(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Time
                </label>
                <input
                  type="time"
                  value={mealTimeLabel}
                  onChange={(e) => {
                    const nextTime = e.target.value;
                    setMealTimeLabel(nextTime);
                    setMealSlot(assumeMealSlotFromTimeLabel(nextTime));
                  }}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Meal Slot
                </label>
                <select
                  value={mealSlot}
                  onChange={(e) => setMealSlot(e.target.value as MealSlotType)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {MEAL_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {detectedMealPhotoExifInfo && (
              <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-mono text-emerald-900 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Auto-populated from photo: {detectedMealPhotoExifInfo}</span>
              </div>
            )}

            {/* Method A: Simple Meal Description Text Input */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-800">
                Option A: Simply Enter Your Meal Description
              </label>
              <textarea
                rows={3}
                value={mealDescriptionText}
                onChange={(e) => setMealDescriptionText(e.target.value)}
                placeholder="Type what you ate (e.g., '200g grilled chicken breast, 150g basmati rice, steamed broccoli and 1 tbsp olive oil' or '3 poached eggs on sourdough toast')..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:border-slate-900 focus:outline-none"
              />

              {/* Quick 1-Click Sample Description Chips */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-slate-500 mr-1">Quick examples:</span>
                {QUICK_MEAL_DESCRIPTION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setMealSlot(preset.slot);
                      setMealDescriptionText(preset.description);
                      setDraftMealTitle(preset.label);
                      setDraftCaloriesKcal(String(preset.caloriesKcal));
                      setDraftProteinGrams(String(preset.proteinGrams));
                      setDraftCarbsGrams(String(preset.carbsGrams));
                      setDraftFatGrams(String(preset.fatGrams));
                      setDraftFibreGrams(String(preset.fibreGrams));
                      setHasAnalyzedDraft(true);
                    }}
                    className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium cursor-pointer transition-colors"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Method B & C: Upload Photo from Device OR Request Camera Access On-Demand */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Option B: Upload a Meal Photo or Use Your Camera
                </span>
                <span className="text-[11px] font-mono text-emerald-700 font-semibold">
                  On-Demand Camera Only
                </span>
              </div>

              {/* Hidden File Inputs */}
              <input
                ref={uploadFileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadMealPhotoFile}
                className="hidden"
              />
              <input
                ref={fallbackCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleUploadMealPhotoFile}
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Upload Meal Photo from Gallery/Files (No Camera Permission Needed) */}
                <button
                  type="button"
                  onClick={() => uploadFileInputRef.current?.click()}
                  className="py-2.5 px-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4 text-slate-700" />
                  <span>Upload Meal Photo</span>
                </button>

                {/* Take Meal Photo with Camera — Requests Camera Permission ONLY Here */}
                <button
                  type="button"
                  disabled={isRequestingCameraPermission}
                  onClick={() => void handleRequestCameraForMealPhoto('environment')}
                  className="py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Camera className="w-4 h-4 text-emerald-400" />
                  <span>
                    {isRequestingCameraPermission
                      ? 'Requesting Camera...'
                      : 'Use Camera to Photograph Meal'}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>
                  Have a packaged item? You can also scan its barcode to prefill nutrition details.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!accessEval.hasAccess && visitorTrialState.nutrientUsesRemaining <= 0) {
                      consumeNutrientFreeTestOrBlock('Barcode Scan');
                      return;
                    }
                    setIsBarcodeModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900 font-medium underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ScanBarcode className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Scan barcode</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                <strong>Privacy Note:</strong> Camera access is only requested at this exact point
                if you click &ldquo;Use Camera to Photograph Meal&rdquo; or &ldquo;Scan
                barcode&rdquo; — never when you originally visit the app.
              </p>

              {/* Preview Uploaded or Captured Photo */}
              {mealPhotoDataUrl && (
                <div className="pt-2 flex items-center gap-3">
                  <img
                    src={mealPhotoDataUrl}
                    alt="Uploaded meal preview"
                    className="w-20 h-16 object-cover rounded-lg border border-slate-300 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {mealPhotoFileName || 'Attached Meal Photo'}
                    </div>
                    <div className="text-[11px] text-emerald-700 font-medium">
                      Photo ready to record with your meal entry
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMealPhotoDataUrl('');
                      setMealPhotoFileName('');
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md cursor-pointer"
                  >
                    Remove Photo
                  </button>
                </div>
              )}
            </div>

            {/* AI Estimate / Macro Breakdown Box */}
            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>2. AI Macro Calculation &amp; Adjustable Nutrition Values</span>
                </div>
                <button
                  type="button"
                  disabled={isAnalyzingMealAi}
                  onClick={() =>
                    void runAiMealAnalysis({
                      descriptionText: mealDescriptionText,
                      photoDataUrl: mealPhotoDataUrl,
                      mimeType: mealPhotoMimeType,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isAnalyzingMealAi ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {isAnalyzingMealAi
                      ? 'Analysing with AI...'
                      : 'AI Estimate from Description / Photo'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Calories (kcal)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="5000"
                    value={draftCaloriesKcal}
                    onChange={(e) => {
                      setDraftCaloriesKcal(e.target.value);
                      setHasAnalyzedDraft(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Protein (g)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="300"
                    value={draftProteinGrams}
                    onChange={(e) => {
                      setDraftProteinGrams(e.target.value);
                      setHasAnalyzedDraft(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Carbs (g)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={draftCarbsGrams}
                    onChange={(e) => {
                      setDraftCarbsGrams(e.target.value);
                      setHasAnalyzedDraft(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Fat (g)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="300"
                    value={draftFatGrams}
                    onChange={(e) => {
                      setDraftFatGrams(e.target.value);
                      setHasAnalyzedDraft(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Fibre (g)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={draftFibreGrams}
                    onChange={(e) => {
                      setDraftFibreGrams(e.target.value);
                      setHasAnalyzedDraft(true);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {draftAiSummary && (
                <p className="text-[11px] text-emerald-900 bg-white/80 p-2.5 rounded-lg border border-emerald-200">
                  {draftAiSummary}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSavingMeal}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>{isSavingMeal ? 'Recording Meal...' : 'Record Meal to Log'}</span>
            </button>
          </form>

          {/* Right 6 Columns: Recorded Meal Data & Nutrition Table */}
          <div className="lg:col-span-6 border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Recorded Meal Data ({mealSchedules.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Click any recorded meal below to open the full{' '}
                  <strong className="text-slate-700">Photograph Your Plate for AI Analysis</strong>{' '}
                  popup and edit its data.
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 font-mono text-xs font-bold text-emerald-900 tabular-nums">
                {mealStats.caloriesKcal} kcal · {mealStats.proteinGrams}g P
              </div>
            </div>

            {mealSchedules.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                No meals recorded yet. Enter a meal description or upload a meal photo on the left
                to record your first meal.
              </div>
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {mealSchedules.slice(0, 15).map((meal) => (
                  <div
                    key={meal.id}
                    onClick={() => setEditingRecordedMeal(meal)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setEditingRecordedMeal(meal);
                      }
                    }}
                    className="p-3.5 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/30 bg-slate-50/60 flex items-start justify-between gap-3 cursor-pointer transition-all group"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {meal.photoDataUrl ? (
                        <img
                          src={meal.photoDataUrl}
                          alt={meal.scheduleTitle}
                          className="w-16 h-14 object-cover rounded-lg border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-14 rounded-lg bg-slate-900 text-white flex flex-col items-center justify-center shrink-0 text-[10px] font-mono">
                          <Utensils className="w-3.5 h-3.5 text-emerald-400 mb-0.5" />
                          <span>TEXT LOG</span>
                        </div>
                      )}
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-mono text-[10px] font-bold">
                            {meal.mealSlot}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {formatDateDdMmYyyy(meal.dateIso)}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold group-hover:bg-rose-600 group-hover:text-white transition-colors">
                            <Edit3 className="w-2.5 h-2.5" />
                            <span>Photograph Your Plate / Edit Data</span>
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {meal.scheduleTitle}
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2">{meal.itemsSummary}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px] tabular-nums">
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">
                            {meal.caloriesKcal} kcal
                          </span>
                          <span className="text-slate-700 font-semibold">
                            P: {meal.proteinGrams}g
                          </span>
                          <span className="text-slate-600">C: {meal.carbsGrams}g</span>
                          <span className="text-slate-600">F: {meal.fatGrams}g</span>
                          <span className="text-slate-500">Fibre: {meal.fibreGrams}g</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onDeleteMealSchedule(meal.id);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      title="Delete meal entry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Goal Assumptions Section (Closed by Default — Nutrient View Only) */}
      <div className="pt-4 border-t border-slate-200">
        <GoalMealWorkoutAssumptionsPanel
          mealSchedules={mealSchedules}
          workoutLogs={workoutLogs}
          bookings={bookings}
          selectedDateIso={mealDateIso}
          currentUserId={currentUser?.uid || null}
          clientName={resolvedHubClientName}
          includeSeededForRegistered={Boolean(
            (isRegisteredClient || Boolean(currentUser) || isRecognisedByCookie) &&
              !effectiveHasClearedTestData
          )}
          isClearedBlankState={effectiveHasClearedTestData}
          defaultExpanded={false}
          fallbackTargets={{
            caloriesKcal: targetDailyCalories,
            proteinGrams: targetProteinGrams,
            carbsGrams: targetCarbsGrams,
            fatGrams: targetFatGrams,
          }}
        />
      </div>
    </>
    );
  };

  const renderNutrientInteractiveModals = () => (
    <>
      <MealPhotoAiDetailModal
        meal={editingRecordedMeal}
        isOpen={Boolean(editingRecordedMeal)}
        onClose={() => setEditingRecordedMeal(null)}
        currentUserId={currentUser?.uid || 'client_personal_log'}
        currentUserName={
          currentUser?.displayName ||
          recognisedUserName ||
          currentUser?.email?.split('@')[0] ||
          'Club Member'
        }
        currentUserAccessTier={userAccessTier}
        currentTeamName="Fat-Loss & Macro Titans"
        members={members}
        dailyTargets={{
          caloriesKcal: targetDailyCalories,
          proteinGrams: targetProteinGrams,
          carbsGrams: targetCarbsGrams,
          fatGrams: targetFatGrams,
          caloriesAssumed: hasCompletedMacroTargets,
        }}
        onSaveUpdatedMeal={async (mealId, updatedEntry) => {
          if (!accessEval.hasAccess && !consumeNutrientFreeTestOrBlock('Edit Meal Entry')) return;
          await onCreateMealSchedule({
            ...updatedEntry,
            id: mealId,
          });
          setStatusFeedback({
            type: 'success',
            text: `Updated meal "${updatedEntry.scheduleTitle}" (${updatedEntry.caloriesKcal} kcal · ${updatedEntry.proteinGrams}g P · ${updatedEntry.carbsGrams}g C · ${updatedEntry.fatGrams}g F).`,
          });
        }}
      />

      {isCameraModalOpen && (
        <div
          onClick={stopCameraStream}
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-950 text-white border border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-xl space-y-4 p-5"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold">Photograph Your Meal (On-Demand Camera)</h3>
              </div>
              <button
                type="button"
                onClick={stopCameraStream}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Close</span>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="relative rounded-xl overflow-hidden bg-black aspect-4/3 border border-slate-800">
              <video
                ref={liveVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  void handleRequestCameraForMealPhoto(
                    cameraFacingMode === 'environment' ? 'user' : 'environment'
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
              >
                Switch Camera ({cameraFacingMode === 'environment' ? 'Rear' : 'Front'})
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={stopCameraStream}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleCapturePhotoFromLiveCamera()}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Meal Photo</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <MealBarcodeScannerModal
        isOpen={isBarcodeModalOpen}
        onClose={() => setIsBarcodeModalOpen(false)}
        mealSlot={mealSlot}
        onBarcodeMealResolved={(result: ScannedBarcodeMealResult) => {
          if (!accessEval.hasAccess && !consumeNutrientFreeTestOrBlock('Barcode Meal Lookup')) {
            return;
          }
          setMealSlot(result.isSnack ? 'Snack' : mealSlot);
          setMealDescriptionText(
            `${result.mealTitle} (${result.estimatedPortionGrams}g serving · Barcode ${result.barcode})`
          );
          setDraftMealTitle(result.mealTitle);
          setDraftCaloriesKcal(String(Math.round(result.totals.caloriesKcal)));
          setDraftProteinGrams(String(Math.round(result.totals.proteinGrams)));
          setDraftCarbsGrams(String(Math.round(result.totals.carbsGrams)));
          setDraftFatGrams(String(Math.round(result.totals.fatGrams)));
          setDraftFibreGrams(String(Math.round(result.totals.fibreGrams)));
          setDraftAiSummary(result.assumptionSummary);
          if (result.productImageUrl || result.capturedImageDataUrl) {
            setMealPhotoDataUrl(result.productImageUrl || result.capturedImageDataUrl || '');
            setMealPhotoFileName(`Barcode ${result.barcode}`);
          }
          setHasAnalyzedDraft(true);
          setStatusFeedback({
            type: 'success',
            text: `Loaded "${result.mealTitle}" (${Math.round(result.totals.caloriesKcal)} kcal · ${Math.round(
              result.totals.proteinGrams
            )}g Protein) from barcode ${result.barcode}. Click "Record Meal to Log" to save.`,
          });
        }}
      />
    </>
  );

  // ============================================================================
  // LOCKED VIEW FOR STANDARD FREE VISITORS (Without Paid Client Status or 14-Day Admin Grant)
  // ============================================================================
  if (!accessEval.hasAccess) {
    const activeReq = accessEval.activeRequest;
    const isPending = accessEval.reason === 'locked_pending_request';

    return (
      <section
        id="fitness-hub"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8"
      >
        {renderWorkspaceViewsSwitcher()}
        {renderBlankClearedQuestionnairePrompt()}
        {(activeLiveRun?.status === 'tracking' || liveRunBanner) && renderLiveRunSessionController()}
        {(activeLiveCycle?.status === 'tracking' || liveCycleBanner) &&
          renderLiveCycleSessionController()}

        {statusFeedback && (
          <div
            className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm ${
              statusFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : statusFeedback.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-slate-100 border-slate-300 text-slate-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{statusFeedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              className="text-xs font-semibold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeFt2View === 'templates' && (
          <FitnessHubWorkoutTemplatesSection
            workoutLogs={workoutLogs}
            currentUserId={currentUser?.uid || null}
            selectedDateIso={exerciseDateIso}
            onChangeSelectedDateIso={(nextDateIso) => {
              setExerciseDateIso(nextDateIso);
              setMealDateIso(nextDateIso);
            }}
            activeLoadedTemplate={loadedDailyTemplate}
            onLoadTemplateIntoDailyLog={(tpl, nav) => handleLoadTemplateIntoDailyLog(tpl, nav)}
            onQuickRecordTemplate={handleQuickRecordTemplateToDailyLog}
            hideDefaultStudioTemplates={isBlankAfterClear}
          />
        )}

        {activeFt2View === 'diary' && (
          <div className="space-y-6">
            <WeeklySevenDayDiaryRow
              currentUserId={currentUser?.uid}
              currentUserName={
                currentUser?.displayName || recognisedUserName || currentUser?.email?.split('@')[0]
              }
              selectedDateIso={exerciseDateIso}
              onSelectDateIso={(nextDateIso) => {
                setExerciseDateIso(nextDateIso);
                setMealDateIso(nextDateIso);
              }}
              bookings={bookings}
              slots={slots}
              offers={offers}
              onBookDiarySlot={onBookDiarySlot}
              workoutLogs={diarySyncedWorkoutLogs}
              mealSchedules={mealSchedules}
              trackingMode={trackingMode}
              onLogExercise={onLogExercise}
              onNavigateToBookingDiary={onNavigateToBookingDiary}
              onLoadTemplateForDate={(tpl, dateIso) =>
                handleLoadTemplateIntoDailyLog(tpl, true, dateIso)
              }
              weekOffset={diaryWeekOffset}
              onChangeWeekOffset={setDiaryWeekOffset}
              isClearedBlankState={isBlankAfterClear}
            />

            <DailyLogTemplateQuickLoader
              selectedDateIso={exerciseDateIso}
              onChangeSelectedDateIso={(nextDateIso) => {
                setExerciseDateIso(nextDateIso);
                setMealDateIso(nextDateIso);
              }}
              loadedTemplate={loadedDailyTemplate}
              stagedExercises={stagedDailyExercises}
              onSelectTemplateToLoad={(tpl) => handleLoadTemplateIntoDailyLog(tpl, false)}
              onUpdateStagedExercise={(rowId, patch) =>
                setStagedDailyExercises((prev) =>
                  prev.map((item) => (item.id === rowId ? { ...item, ...patch } : item))
                )
              }
              onRemoveStagedExercise={(rowId) =>
                setStagedDailyExercises((prev) => prev.filter((item) => item.id !== rowId))
              }
              onClearLoadedTemplate={() => {
                setLoadedDailyTemplate(null);
                setStagedDailyExercises([]);
              }}
              onPopulateSingleExerciseForm={handlePopulateFormFromTemplateItem}
              onRecordSingleStagedExercise={handleRecordSingleStagedExercise}
              onRecordAllStagedExercises={handleRecordAllStagedExercises}
              onSaveStagedQueueAsTemplate={handleSaveStagedQueueAsTemplate}
              onOpenTemplatesWorkspace={() => setActiveFt2View('templates')}
              hideDefaultStudioTemplates={isBlankAfterClear}
            />

            <MonthlyWorkoutContributionHeatmapD3
              workoutLogs={diarySyncedWorkoutLogs}
              bookings={bookings}
              currentUserId={currentUser?.uid}
              selectedDateIso={exerciseDateIso}
              onSelectDateIso={(nextDateIso) => {
                setExerciseDateIso(nextDateIso);
                setMealDateIso(nextDateIso);
              }}
            />
          </div>
        )}

        {(activeFt2View === 'runs' ||
          activeFt2View === 'cycling_tracker' ||
          activeFt2View === 'cycling_analytics' ||
          activeFt2View === 'aerobic') && (
          <div className="max-w-3xl mx-auto rounded-2xl bg-white border-2 border-slate-900 shadow-xl overflow-hidden">
            <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300 font-bold">
                <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  {activeFt2View === 'runs' ? 'Run Tracker Locked' : 'Cycle Tracker Locked'}
                </span>
              </div>
              <span className="px-3 py-1 rounded-md bg-rose-600 text-white text-xs font-mono uppercase font-bold">
                {isRegisteredClient
                  ? 'Free User · Awaiting 1-Week Trial Approval'
                  : 'Free 1-Week Trial (7 Days)'}
              </span>
            </div>
            <div className="p-6 sm:p-8 space-y-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
                {isRegisteredClient
                  ? 'Free 1-Week Trial Required for Run & Cycle Trackers'
                  : 'Request Access for a Free 1-Week Trial'}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isRegisteredClient
                  ? 'Your registered Free User account does not have an active Free 1-Week Trial yet. Once approved by Admin, you unlock full access to Run Tracker & Cycle Tracker alongside AI Meal Scanner and AI Meal Planner for 7 days.'
                  : 'Request access for a Free 1-Week Trial (7 days) to unlock the Run Tracker, Cycle Tracker, AI Meal Scanner, and AI Meal Planner — or upgrade as a Paying User at £12.99/month or Book PT for unlimited access.'}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenClaim14DayAccessPopup) {
                      onOpenClaim14DayAccessPopup();
                    } else {
                      onOpenAuthModal('register');
                    }
                  }}
                  className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Request Free 1-Week Trial →</span>
                </button>
                {!isRegisteredClient && (
                  <button
                    type="button"
                    onClick={() => onOpenAuthModal('signin')}
                    className="px-4 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                  >
                    Already Registered? Sign In
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {activeFt2View === 'nutrient' && (
          <div className="max-w-3xl mx-auto rounded-2xl bg-white border-2 border-slate-900 shadow-xl overflow-hidden">
            <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300 font-bold">
                <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  {isRegisteredClient
                    ? 'Free User · Awaiting 1-Week Trial Approval'
                    : 'AI Meal & Nutrient Tracker'}
                </span>
              </div>
              <span className="px-3 py-1 rounded-md bg-rose-600 text-white text-xs font-mono uppercase font-bold">
                {isRegisteredClient
                  ? 'Free 1-Week Trial Pending Approval'
                  : 'Request Free 1-Week Trial'}
              </span>
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              <div className="space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
                  Request Access for a Free 1-Week Trial
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {isRegisteredClient
                    ? 'As a registered Free User awaiting Admin Free 1-Week Trial approval, once approved you unlock AI Meal Scanner, AI Meal Planner, plus full Run & Cycle Trackers for 7 days. Paying Users (£12.99/month) and Personal Training Paying Clients receive unlimited access.'
                    : 'Request access for a Free 1-Week Trial (7 days, subject to Admin approval) to unlock the AI Meal Scanner, AI Meal Planner, and full Run & Cycle Trackers — or upgrade as a Paying User (£12.99/month) or PT Paying Client for unlimited access.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-mono uppercase text-rose-700 font-bold">Free 1-Week Trial</p>
                  <p className="text-base font-bold text-slate-900 mt-0.5">7 Days Free Access</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Includes AI Meal Scanner, AI Meal Planner, plus Run &amp; Cycle Trackers once approved.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-mono uppercase text-slate-600 font-bold">
                    Unlimited Subscription
                  </p>
                  <p className="text-base font-bold text-slate-900 mt-0.5">£12.99 / Month</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Unlimited AI Meal Planner, Tracker, Run &amp; Cycle GPS — plus Live Cloud Security Video Sync (Firebase) included with all subscriptions.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-xs font-mono uppercase text-emerald-800 font-bold">
                    PT Paying Clients
                  </p>
                  <p className="text-base font-bold text-emerald-950 mt-0.5">
                    Included Free
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    Unlimited access included with active 1-to-1 Personal Training coaching.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                <strong className="font-bold">Unique Personal Security Service Included With All Subscriptions:</strong>{' '}
                Record your outdoor runs and cycles live in real time and sync your live video feed straight to the{' '}
                <strong>JSC Personal Training Cloud (Firebase)</strong> for secure storage and geotagged playback.
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenClaim14DayAccessPopup) {
                      onOpenClaim14DayAccessPopup();
                    } else {
                      onOpenAuthModal('register');
                    }
                  }}
                  className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Request Free 1-Week Trial →</span>
                </button>

                {!isRegisteredClient && (
                  <button
                    type="button"
                    onClick={() => onOpenAuthModal('signin')}
                    className="px-5 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                  >
                    Already Registered? Sign In
                  </button>
                )}
              </div>
              {false && isNutrientFreePreviewOpen && (
                <button type="button" onClick={() => setIsNutrientFreePreviewOpen(false)}>
                  {renderNutrientViewWorkspace()}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Pending / Expired Request Status Banner if Already Requested */}
        {activeReq && (
          <div
            className={`p-5 sm:p-6 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              isPending
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-rose-50 border-rose-200 text-rose-950'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider font-bold">
                <Clock className="w-4 h-4 text-amber-700" />
                <span>
                  {isPending
                    ? 'Free 1-Week Trial Request Pending Admin Approval'
                    : 'Free 1-Week Trial Expired or Revoked'}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Trial Applicant: {activeReq.displayName} ({activeReq.email})
              </h2>
              <p className="text-xs text-slate-700">
                {isPending
                  ? 'Your Free 1-Week Trial request is waiting for the Trainer Admin to grant access. Once approved, you will have full access to Fitness Tracker for 7 days.'
                  : 'Your Free 1-Week Trial window has ended. Book a session to become a Paid Client or ask the Trainer Admin to renew your 1-week trial.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="px-3.5 py-2 rounded-xl bg-white/80 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  {isPending
                    ? 'Awaiting Admin Approval in Admin Panel'
                    : 'Contact Trainer Admin to Renew'}
                </span>
              </div>
            </div>
          </div>
        )}

        {regSuccessNotice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 flex items-start gap-2.5 text-xs sm:text-sm">
            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{regSuccessNotice}</span>
          </div>
        )}
        {renderNutrientInteractiveModals()}
      </section>
    );
  }

  // ============================================================================
  // UNLOCKED VIEW (Paid Clients, Trainer Admin, or Admin-Granted 14-Day Free Access)
  // ============================================================================
  return (
    <section
      id="fitness-hub"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8"
    >
      {renderWorkspaceViewsSwitcher()}
      {renderBlankClearedQuestionnairePrompt()}
      {(activeLiveRun?.status === 'tracking' || liveRunBanner) && renderLiveRunSessionController()}
      {(activeLiveCycle?.status === 'tracking' || liveCycleBanner) &&
        renderLiveCycleSessionController()}

      {/* Status Feedback Banner */}
      {statusFeedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm ${
            statusFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : statusFeedback.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-slate-100 border-slate-300 text-slate-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{statusFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ============================================================================
          VIEW 1: DIARY VIEW — 7-Day Weekly Diary Row, KPI Summary Strip & Session Logger
         ============================================================================ */}
      {activeFt2View === 'diary' && trackingMode !== 'unset' && (
        <div className="space-y-3">
          {/* 7-Day Diary Box System on a Single Row */}
          <WeeklySevenDayDiaryRow
            currentUserId={currentUser?.uid}
            currentUserName={
              currentUser?.displayName || recognisedUserName || currentUser?.email?.split('@')[0]
            }
            selectedDateIso={exerciseDateIso}
            onSelectDateIso={(nextDateIso) => {
              setExerciseDateIso(nextDateIso);
              setMealDateIso(nextDateIso);
            }}
            bookings={bookings}
            slots={slots}
            offers={offers}
            onBookDiarySlot={onBookDiarySlot}
            workoutLogs={diarySyncedWorkoutLogs}
            mealSchedules={mealSchedules}
            trackingMode={trackingMode}
            onLogExercise={onLogExercise}
            onNavigateToBookingDiary={onNavigateToBookingDiary}
            onLoadTemplateForDate={(tpl, dateIso) =>
              handleLoadTemplateIntoDailyLog(tpl, true, dateIso)
            }
            weekOffset={diaryWeekOffset}
            onChangeWeekOffset={setDiaryWeekOffset}
            isClearedBlankState={isBlankAfterClear}
          />

          {/* D3 Contribution-Style Monthly Workout Frequency Heatmap */}
          <MonthlyWorkoutContributionHeatmapD3
            workoutLogs={diarySyncedWorkoutLogs}
            bookings={bookings}
            currentUserId={currentUser?.uid}
            selectedDateIso={exerciseDateIso}
            onSelectDateIso={(nextDateIso) => {
              setExerciseDateIso(nextDateIso);
              setMealDateIso(nextDateIso);
            }}
          />
        </div>
      )}

      {/* Blank Weekly Statistics Placeholder when Test Data is Cleared & Questionnaire Not Yet Completed */}
      {!activeClientProfile && isBlankAfterClear && activeFt2View === 'diary' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider font-bold text-slate-500">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Weekly Statistics &amp; Progress Benchmarks · Blank</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                Weekly Statistics &amp; Progress Comparison
              </h3>
              <p className="text-xs text-slate-600">
                No personal benchmarks yet. Complete the Questionnaire to populate your starting
                body weight, targets, and weekly statistics from your own input.
              </p>
            </div>
            <button
              type="button"
              onClick={handleTriggerQuestionnaireFromTracker}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Complete Questionnaire →</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Body Weight', zeroValue: '0 kg' },
              { label: 'Waist / Body Fat', zeroValue: '0 cm / 0%' },
              { label: 'Squat Benchmark', zeroValue: '0 kg' },
              { label: 'Deadlift Benchmark', zeroValue: '0 kg' },
              { label: 'Bench Press', zeroValue: '0 kg' },
              { label: '5K Run Benchmark', zeroValue: '00:00' },
            ].map((item) => (
              <div key={item.label} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                  {item.label}
                </div>
                <div className="text-lg font-mono font-bold text-slate-500 mt-0.5 tabular-nums">
                  {item.zeroValue}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Unknown · Complete Questionnaire</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================================
          UPLOADED WEEKLY STATISTICS & PROGRESS COMPARISON (FROM ORIGINAL GOALS & BENCHMARK PROFILE)
         ============================================================================ */}
      {activeClientProfile && activeFt2View === 'diary' && (
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider font-bold text-emerald-700">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Synced from Original Goals &amp; Benchmark Profile</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                Weekly Statistics &amp; Progress Comparison ({activeClientProfile.displayName})
              </h3>
              <p className="text-xs text-slate-600">
                Comparing your Day-1 Starting Benchmarks against your latest uploaded Weekly Statistics and 12-Week Targets.
              </p>
            </div>
            {onNavigateToClientProfile && (
              <button
                type="button"
                onClick={onNavigateToClientProfile}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors shadow-2xs"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Weekly Statistics in Profile</span>
              </button>
            )}
          </div>

          {(() => {
            const sortedWeekly = [...(activeClientProfile.weeklyCheckIns || [])].sort((a, b) =>
              b.loggedAtIso.localeCompare(a.loggedAtIso)
            );
            const latest = sortedWeekly[0] || null;
            const curWeight = latest?.weightKg ?? activeClientProfile.baselineWeightKg;
            const curWaist = latest?.waistCm ?? activeClientProfile.baselineWaistCm;
            const curBodyFat = latest?.bodyFatPct ?? activeClientProfile.baselineBodyFatPct;
            const curSquat = latest?.squatBenchmarkKg ?? activeClientProfile.baselineSquatKg;
            const curDeadlift = latest?.deadliftBenchmarkKg ?? activeClientProfile.baselineDeadliftKg;
            const curBench = latest?.benchPressBenchmarkKg ?? activeClientProfile.baselineBenchPressKg;
            const curFiveKm = latest?.fiveKmTimeSeconds ?? activeClientProfile.baselineFiveKmSeconds;

            const weightDiff = Number((curWeight - activeClientProfile.baselineWeightKg).toFixed(1));
            const waistDiff = Number((curWaist - activeClientProfile.baselineWaistCm).toFixed(1));
            const squatDiff = curSquat - activeClientProfile.baselineSquatKg;
            const deadliftDiff = curDeadlift - activeClientProfile.baselineDeadliftKg;
            const benchDiff = curBench - activeClientProfile.baselineBenchPressKg;

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">Body Weight</div>
                    <div className="text-lg font-mono font-bold text-slate-900 mt-0.5">{curWeight} kg</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Start: {activeClientProfile.baselineWeightKg}kg ({weightDiff > 0 ? `+${weightDiff}` : weightDiff}kg)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">Waist / Body Fat</div>
                    <div className="text-lg font-mono font-bold text-slate-900 mt-0.5">
                      {curWaist} cm · {curBodyFat}%
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Start: {activeClientProfile.baselineWaistCm}cm ({waistDiff > 0 ? `+${waistDiff}` : waistDiff}cm)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                    <div className="text-[10px] font-mono uppercase text-emerald-800 font-bold">Squat Benchmark</div>
                    <div className="text-lg font-mono font-bold text-emerald-950 mt-0.5">{curSquat} kg</div>
                    <div className="text-[11px] text-emerald-800 mt-0.5">
                      Start: {activeClientProfile.baselineSquatKg}kg ({squatDiff >= 0 ? `+${squatDiff}` : squatDiff}kg)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                    <div className="text-[10px] font-mono uppercase text-emerald-800 font-bold">Deadlift Benchmark</div>
                    <div className="text-lg font-mono font-bold text-emerald-950 mt-0.5">{curDeadlift} kg</div>
                    <div className="text-[11px] text-emerald-800 mt-0.5">
                      Start: {activeClientProfile.baselineDeadliftKg}kg ({deadliftDiff >= 0 ? `+${deadliftDiff}` : deadliftDiff}kg)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                    <div className="text-[10px] font-mono uppercase text-emerald-800 font-bold">Bench Press</div>
                    <div className="text-lg font-mono font-bold text-emerald-950 mt-0.5">{curBench} kg</div>
                    <div className="text-[11px] text-emerald-800 mt-0.5">
                      Start: {activeClientProfile.baselineBenchPressKg}kg ({benchDiff >= 0 ? `+${benchDiff}` : benchDiff}kg)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">5K Run Benchmark</div>
                    <div className="text-lg font-mono font-bold text-slate-900 mt-0.5">
                      {formatSecondsToMmSs(curFiveKm)}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Target: {formatSecondsToMmSs(activeClientProfile.targetFiveKmSeconds)}
                    </div>
                  </div>
                </div>

                {sortedWeekly.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-mono uppercase text-slate-500">
                          <th className="py-2 px-3">Upload Date</th>
                          <th className="py-2 px-3">Weight</th>
                          <th className="py-2 px-3">Waist / Hips / Chest</th>
                          <th className="py-2 px-3">Body Fat</th>
                          <th className="py-2 px-3">Squat / Deadlift / Bench</th>
                          <th className="py-2 px-3">5K Time</th>
                          <th className="py-2 px-3">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sortedWeekly.slice(0, 6).map((wk) => (
                          <tr key={wk.id} className="hover:bg-slate-50/80">
                            <td className="py-2 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                              {formatDateDdMmYyyy(wk.loggedAtIso)}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                              {wk.weightKg} kg
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                              {wk.waistCm}cm / {wk.hipsCm}cm / {wk.chestCm}cm
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                              {wk.bodyFatPct ?? activeClientProfile.baselineBodyFatPct}%
                            </td>
                            <td className="py-2 px-3 font-mono font-bold text-emerald-800 whitespace-nowrap">
                              {wk.squatBenchmarkKg}kg / {wk.deadliftBenchmarkKg}kg / {wk.benchPressBenchmarkKg}kg
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                              {formatSecondsToMmSs(wk.fiveKmTimeSeconds)}
                            </td>
                            <td className="py-2 px-3 text-slate-600 max-w-xs truncate">
                              {wk.clientNotes}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ============================================================================
          WORKOUT TEMPLATES VIEW — Custom Workout Template Builder & Saved Library
         ============================================================================ */}
      {activeFt2View === 'templates' && (
        <FitnessHubWorkoutTemplatesSection
          workoutLogs={workoutLogs}
          currentUserId={currentUser?.uid || null}
          selectedDateIso={exerciseDateIso}
          onChangeSelectedDateIso={(nextDateIso) => {
            setExerciseDateIso(nextDateIso);
            setMealDateIso(nextDateIso);
          }}
          activeLoadedTemplate={loadedDailyTemplate}
          onLoadTemplateIntoDailyLog={(tpl, nav) => handleLoadTemplateIntoDailyLog(tpl, nav)}
          onQuickRecordTemplate={handleQuickRecordTemplateToDailyLog}
          hideDefaultStudioTemplates={isBlankAfterClear}
        />
      )}

      {/* ============================================================================
          SECTION A: EXERCISE RECORDS LOGGER & HISTORY (Shown in Diary View Only)
         ============================================================================ */}
      {activeFt2View === 'diary' && trackingMode !== 'unset' && (
        <div className="space-y-6">
          <DailyLogTemplateQuickLoader
            selectedDateIso={exerciseDateIso}
            onChangeSelectedDateIso={(nextDateIso) => {
              setExerciseDateIso(nextDateIso);
              setMealDateIso(nextDateIso);
            }}
            loadedTemplate={loadedDailyTemplate}
            stagedExercises={stagedDailyExercises}
            onSelectTemplateToLoad={(tpl) => handleLoadTemplateIntoDailyLog(tpl, false)}
            onUpdateStagedExercise={(rowId, patch) =>
              setStagedDailyExercises((prev) =>
                prev.map((item) => (item.id === rowId ? { ...item, ...patch } : item))
              )
            }
            onRemoveStagedExercise={(rowId) =>
              setStagedDailyExercises((prev) => prev.filter((item) => item.id !== rowId))
            }
            onClearLoadedTemplate={() => {
              setLoadedDailyTemplate(null);
              setStagedDailyExercises([]);
            }}
            onPopulateSingleExerciseForm={handlePopulateFormFromTemplateItem}
            onRecordSingleStagedExercise={handleRecordSingleStagedExercise}
            onRecordAllStagedExercises={handleRecordAllStagedExercises}
            onSaveStagedQueueAsTemplate={handleSaveStagedQueueAsTemplate}
            onOpenTemplatesWorkspace={() => setActiveFt2View('templates')}
            hideDefaultStudioTemplates={isBlankAfterClear}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 5 Columns: Log Exercise Record Form */}
          <form
            onSubmit={handleExerciseSubmit}
            className="lg:col-span-5 border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="text-xs font-semibold text-rose-700 flex items-center gap-1.5">
                  <Dumbbell className="w-3.5 h-3.5" />
                  <span>Exercise Record Logger</span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                  Record Your Exercise Session
                </h2>
              </div>
              {trackingMode === 'exercise_only' && (
                <span className="px-2 py-1 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700 font-bold">
                  No Calorie Assumptions
                </span>
              )}
            </div>

            {/* In-Form Quick-Apply Recurring Routine Bar */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                  <Repeat className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Quick-Apply Recurring Routine to Form</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveFt2View('templates')}
                  className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
                >
                  Manage ({customTemplatesCount})
                </button>
              </div>

              <select
                value=""
                onChange={(e) => {
                  const selectedId = e.target.value;
                  if (!selectedId) return;
                  const allChoices = [
                    ...availableCustomTemplates,
                    ...DEFAULT_STUDIO_WORKOUT_TEMPLATES,
                  ];
                  const found = allChoices.find((t) => t.id === selectedId);
                  if (found) handleLoadTemplateIntoDailyLog(found, false);
                }}
                className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                <option value="">Select a recurring or saved routine to fill this form...</option>
                {pinnedRecurringTemplates.length > 0 && (
                  <optgroup label="Pinned Recurring Routines">
                    {pinnedRecurringTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} ({tpl.recurringScheduleLabel || 'Recurring'} ·{' '}
                        {tpl.exercises.length} ex)
                      </option>
                    ))}
                  </optgroup>
                )}
                {availableCustomTemplates.filter((t) => !t.isRecurring).length > 0 && (
                  <optgroup label="My Custom Workout Templates">
                    {availableCustomTemplates
                      .filter((t) => !t.isRecurring)
                      .map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name} ({tpl.exercises.length} ex)
                        </option>
                      ))}
                  </optgroup>
                )}
                <optgroup label="Studio Workout Templates">
                  {DEFAULT_STUDIO_WORKOUT_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} ({tpl.focusCategory})
                    </option>
                  ))}
                </optgroup>
              </select>

              {pinnedRecurringTemplates.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {pinnedRecurringTemplates.slice(0, 3).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleLoadTemplateIntoDailyLog(tpl, false)}
                      className={`px-2 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        loadedDailyTemplate?.id === tpl.id
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:text-emerald-800'
                      }`}
                    >
                      <Repeat className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[140px]">{tpl.name}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Active Routine Stepper inside the Form */}
              {stagedDailyExercises.length > 0 && (
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-700 truncate">
                    <span className="font-bold text-slate-900">
                      {loadedDailyTemplate?.name || 'Loaded Routine'}
                    </span>{' '}
                    · Exercise{' '}
                    <span className="font-mono font-bold">
                      {Math.min(activeFormExerciseIndex + 1, stagedDailyExercises.length)}/
                      {stagedDailyExercises.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={activeFormExerciseIndex <= 0}
                      onClick={() => {
                        const prevIdx = Math.max(0, activeFormExerciseIndex - 1);
                        if (stagedDailyExercises[prevIdx]) {
                          handlePopulateFormFromTemplateItem(
                            stagedDailyExercises[prevIdx],
                            prevIdx
                          );
                        }
                      }}
                      className="p-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      title="Previous exercise in routine"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={activeFormExerciseIndex >= stagedDailyExercises.length - 1}
                      onClick={() => {
                        const nextIdx = Math.min(
                          stagedDailyExercises.length - 1,
                          activeFormExerciseIndex + 1
                        );
                        if (stagedDailyExercises[nextIdx]) {
                          handlePopulateFormFromTemplateItem(
                            stagedDailyExercises[nextIdx],
                            nextIdx
                          );
                        }
                      }}
                      className="p-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      title="Next exercise in routine"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Core Exercise
                </label>
                <select
                  value={exerciseChoice}
                  onChange={(e) => setExerciseChoice(e.target.value as CommonExerciseName)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {COMMON_EXERCISES.map((ex) => (
                    <option key={ex} value={ex}>
                      {ex}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Or Custom Exercise Name (Optional — e.g. Hydrox Sled Push, SkiErg 1000m)
                </label>
                <input
                  type="text"
                  placeholder="Leave blank to use selected core exercise above..."
                  value={customExerciseName}
                  onChange={(e) => setCustomExerciseName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Session Date
                </label>
                <UkDateInput
                  required
                  value={exerciseDateIso}
                  onChange={(e) => setExerciseDateIso(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Duration (Mins)
                </label>
                <input
                  type="number"
                  min="1"
                  max="240"
                  value={exerciseDurationMins}
                  onChange={(e) => setExerciseDurationMins(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sets</label>
                <input
                  type="number"
                  min="1"
                  max="25"
                  required
                  value={exerciseSets}
                  onChange={(e) => setExerciseSets(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reps</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  required
                  value={exerciseReps}
                  onChange={(e) => setExerciseReps(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Weight (kg)
                </label>
                <input
                  type="number"
                  min="0"
                  max="500"
                  step="0.5"
                  required
                  value={exerciseWeightKg}
                  onChange={(e) => setExerciseWeightKg(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  RPE (1–10)
                </label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={exerciseRpe}
                  onChange={(e) => setExerciseRpe(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Session Notes / Form Cues
                </label>
                <input
                  type="text"
                  value={exerciseNotes}
                  onChange={(e) => setExerciseNotes(e.target.value)}
                  placeholder="e.g., Progressive overload +2.5kg from last week"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="submit"
                className="flex-1 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {stagedDailyExercises.length > 0 &&
                  activeFormExerciseIndex < stagedDailyExercises.length - 1
                    ? 'Save & Next Routine Exercise'
                    : 'Save Exercise Record'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const defaultLabel = `${customExerciseName.trim() || exerciseChoice} (${exerciseSets}×${exerciseReps} @ ${exerciseWeightKg}kg)`;
                  setQuickSaveFormTemplateName(defaultLabel);
                  setIsQuickSaveFormTemplateOpen((prev) => !prev);
                }}
                className="py-3 px-3.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                title="Save this exercise setup as a reusable Workout Template"
              >
                <BookmarkPlus className="w-4 h-4 text-emerald-700" />
                <span>Save as Template</span>
              </button>
            </div>

            {isQuickSaveFormTemplateOpen && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <label className="block text-[11px] font-semibold text-slate-700">
                  Custom Workout Template Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={80}
                    value={quickSaveFormTemplateName}
                    onChange={(e) => setQuickSaveFormTemplateName(e.target.value)}
                    placeholder="e.g., Heavy Back Squat 4×8"
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCurrentFormAsTemplate}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={quickSaveIsRecurring}
                      onChange={(e) => setQuickSaveIsRecurring(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <Repeat className="w-3 h-3 text-emerald-700" />
                    <span>Pin as Recurring Routine</span>
                  </label>

                  {quickSaveIsRecurring && (
                    <select
                      value={quickSaveRecurringSchedule}
                      onChange={(e) => setQuickSaveRecurringSchedule(e.target.value)}
                      className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded text-slate-800"
                    >
                      {RECURRING_SCHEDULE_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {(stagedDailyExercises.length > 1 || todayLoggedExercisesForDate.length > 0) && (
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={quickSaveIncludeSessionSet}
                      onChange={(e) => setQuickSaveIncludeSessionSet(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      {stagedDailyExercises.length > 1
                        ? `Save all ${stagedDailyExercises.length} loaded routine exercises together`
                        : `Include ${todayLoggedExercisesForDate.length} exercise${
                            todayLoggedExercisesForDate.length === 1 ? '' : 's'
                          } already logged on ${formatDateDdMmYyyy(exerciseDateIso)} as a multi-exercise routine`}
                    </span>
                  </label>
                )}
              </div>
            )}
          </form>

          {/* Right 7 Columns: Recorded Exercise History Table */}
          <div className="lg:col-span-7 border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Recorded Exercise Log ({filteredExerciseLogs.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Pure strength &amp; conditioning records — sets, reps, load (kg), and volume only.
                </p>
              </div>
              <input
                type="search"
                placeholder="Filter exercises or dates..."
                value={exerciseFilterQuery}
                onChange={(e) => setExerciseFilterQuery(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-full sm:w-56"
              />
            </div>

            {filteredExerciseLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                No exercise records match your filter. Use the form on the left to log your first
                exercise entry.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-[420px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-slate-900 text-white text-[11px] font-mono uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Exercise</th>
                      <th className="py-2.5 px-3 text-right">Sets × Reps</th>
                      <th className="py-2.5 px-3 text-right">Weight</th>
                      <th className="py-2.5 px-3 text-right">Volume</th>
                      <th className="py-2.5 px-3">Notes</th>
                      {onDeleteExercise && <th className="py-2.5 px-3 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredExerciseLogs.slice(0, 25).map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateDdMmYyyy(log.dateIso)}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{log.exerciseName}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {log.sets} × {log.reps}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                          {log.weightKg} kg
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-800 font-semibold whitespace-nowrap">
                          {log.totalVolumeKg.toLocaleString()} kg
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate">
                          {log.notes}
                        </td>
                        {onDeleteExercise && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteExercise(log.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Remove exercise entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* ============================================================================
          VIEW 4: RUNNING GPS TRACKER — All Running Data, Live GPS, Route Map & Period Compare
         ============================================================================ */}
      {activeFt2View === 'runs' && renderAerobicStaminaTrainingSection()}

      {/* ============================================================================
          VIEW 5: CYCLING GPS TRACKER — All Cycling Data, Bike Physics, Route Map & Power
         ============================================================================ */}
      {(activeFt2View === 'cycling_tracker' ||
        activeFt2View === 'cycling_analytics' ||
        activeFt2View === 'aerobic') &&
        renderCyclingPerformanceSection()}

      {/* ============================================================================
          VIEW 3: NUTRIENT VIEW — Daily Target Macros, Intake Graph & AI Meal Scanner
         ============================================================================ */}
      {activeFt2View === 'nutrient' && renderNutrientViewWorkspace()}

      {renderNutrientInteractiveModals()}

      <DiscardSessionConfirmModal
        isOpen={pendingLiveDiscardActivity !== null}
        activityType={pendingLiveDiscardActivity === 'cycle' ? 'cycle' : 'run'}
        mode="discard_live"
        sessionTitle={
          pendingLiveDiscardActivity === 'cycle'
            ? activeLiveCycle?.routeName || 'Active Live GPS Ride'
            : activeLiveRun?.routeName || 'Active Live GPS Run'
        }
        sessionMeta={
          pendingLiveDiscardActivity === 'cycle'
            ? `${((activeLiveCycle?.distanceMeters || 0) / 1000).toFixed(2)} km · ${formatDurationHms(liveCycleElapsedSec)}`
            : `${((activeLiveRun?.distanceMeters || 0) / 1000).toFixed(2)} km · ${formatDurationHms(liveRunElapsedSec)}`
        }
        clipsCount={
          pendingLiveDiscardActivity === 'cycle'
            ? activeLiveCycle?.footageClips?.length || 0
            : activeLiveRun?.footageClips?.length || 0
        }
        onCancel={() => setPendingLiveDiscardActivity(null)}
        onConfirm={() => {
          const target = pendingLiveDiscardActivity;
          setPendingLiveDiscardActivity(null);
          if (target === 'run') {
            handleCancelLiveRun();
          } else if (target === 'cycle') {
            handleCancelLiveCycle();
          }
        }}
      />
    </section>
  );
};
