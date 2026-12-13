import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Edit3,
  Plus,
  RotateCcw,
  Sparkles,
  Utensils,
} from 'lucide-react';
import {
  Booking,
  CommonExerciseName,
  DiarySlot,
  MealScheduleEntry,
  TrainingOffer,
  WorkoutLog,
  WorkoutTemplate,
} from '../types';
import {
  CalendarWeekRow,
  formatLocalIsoDate,
  getMergedCalendarSlotsForWeeks,
  getMondayOfWeek,
  getRelativeWeekLabel,
  SEED_OFFERS,
  SEED_SLOTS,
} from '../data/seedData';
import { readAllSavedWorkoutTemplates } from './WorkoutTemplatesPanel';
import { loadClientGoalMacroProfile } from '../utils/clientGoalMacroProfile';
import { formatDateDdMmYyyy } from '../utils/dateFormat';

export const FT2_WEEKLY_SCHEDULE_STORAGE_KEY = 'collett_ft2_weekly_workout_schedule_v1';
export const FT2_COMPLETED_WORKOUT_DAYS_STORAGE_KEY = 'collett_ft2_completed_workout_days_v1';

export interface DaySpecifiedScheduleItem {
  title: string;
  timeSlot: string;
  focusTag: string;
  isRestDay: boolean;
  templateId?: string;
}

export interface WeeklyScheduleConfig {
  /** True when user explicitly cleared all test data and has not yet generated/saved a schedule */
  isClearedBlank?: boolean;
  /** 0 = Mon, 1 = Tue, ..., 6 = Sun */
  recurringByDayIndex: Record<number, DaySpecifiedScheduleItem>;
  /** Optional per-date overrides keyed by YYYY-MM-DD */
  dateOverrides: Record<string, DaySpecifiedScheduleItem>;
}

export interface CompletedWorkoutDayRecord {
  dateIso: string;
  completed: boolean;
  completedAt: string;
  completedRoutineTitle?: string;
}

const DAY_NAMES_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES_FULL = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const QUICK_SCHEDULE_PRESET_OPTIONS: {
  label: string;
  focusTag: string;
  defaultTime: string;
  isRestDay: boolean;
}[] = [
  {
    label: 'Chest & Arms — Hypertrophy Split',
    focusTag: 'Upper Push & Arms',
    defaultTime: '07:00',
    isRestDay: false,
  },
  {
    label: 'Legs & Glutes — Lower Compound',
    focusTag: 'Squat & Hinge',
    defaultTime: '17:30',
    isRestDay: false,
  },
  {
    label: 'Back & Shoulders — Pull & Overhead',
    focusTag: 'Upper Pull & Delts',
    defaultTime: '07:00',
    isRestDay: false,
  },
  {
    label: 'Full-Body Barbell 5×5 Strength',
    focusTag: 'Compound Strength',
    defaultTime: '18:00',
    isRestDay: false,
  },
  {
    label: 'Hyrox & Metabolic Conditioning',
    focusTag: 'Engine & Turf',
    defaultTime: '18:00',
    isRestDay: false,
  },
  {
    label: '5K Tempo Run / Irchester parkrun',
    focusTag: 'Cardio & Pacing',
    defaultTime: '08:40',
    isRestDay: false,
  },
  {
    label: 'Active Recovery, Core & Mobility',
    focusTag: 'Mobility & Zone 2',
    defaultTime: '09:30',
    isRestDay: false,
  },
  {
    label: 'Rest & Recovery Day',
    focusTag: 'Rest Day',
    defaultTime: 'All Day',
    isRestDay: true,
  },
];

function buildDefaultWeeklySchedule(): WeeklyScheduleConfig {
  const profile = loadClientGoalMacroProfile();
  const isFatLoss = profile?.primaryGoal === 'lose_weight';
  const isEndurance = profile?.primaryGoal === 'athletic_endurance';

  return {
    recurringByDayIndex: {
      0: {
        title: isFatLoss
          ? 'Full-Body Metabolic Circuit & Core'
          : 'Chest & Arms — Hypertrophy Split',
        timeSlot: '07:00',
        focusTag: isFatLoss ? 'Fat-Loss Metcon' : 'Upper Push & Arms',
        isRestDay: false,
      },
      1: {
        title: isEndurance
          ? '5K Tempo Run & Interval Pacing'
          : 'Legs & Glutes — Squat & RDL Focus',
        timeSlot: '18:00',
        focusTag: isEndurance ? 'Tempo Running' : 'Lower Body Strength',
        isRestDay: false,
      },
      2: {
        title: 'Active Recovery, Steps & Mobility',
        timeSlot: '12:30',
        focusTag: 'Recovery & Core',
        isRestDay: true,
      },
      3: {
        title: 'Back & Shoulders — Pull & Overhead',
        timeSlot: '18:00',
        focusTag: 'Upper Pull & Delts',
        isRestDay: false,
      },
      4: {
        title: 'Full-Body Barbell & Trap-Bar Deadlift',
        timeSlot: '07:00',
        focusTag: 'Posterior Chain',
        isRestDay: false,
      },
      5: {
        title: '5K Tempo Run / Saturday parkrun + Conditioning',
        timeSlot: '08:40',
        focusTag: 'Engine & Cardio',
        isRestDay: false,
      },
      6: {
        title: 'Rest & Meal Prep Recovery Day',
        timeSlot: 'All Day',
        focusTag: 'Rest Day',
        isRestDay: true,
      },
    },
    dateOverrides: {},
  };
}

function loadWeeklyScheduleConfig(): WeeklyScheduleConfig {
  if (typeof window === 'undefined') return buildDefaultWeeklySchedule();
  try {
    const raw = window.localStorage.getItem(FT2_WEEKLY_SCHEDULE_STORAGE_KEY);
    if (!raw) return buildDefaultWeeklySchedule();
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      if (parsed.isClearedBlank === true) {
        return {
          isClearedBlank: true,
          recurringByDayIndex: parsed.recurringByDayIndex || {},
          dateOverrides: parsed.dateOverrides || {},
        };
      }
      if (parsed.recurringByDayIndex) {
        return {
          isClearedBlank: false,
          recurringByDayIndex: {
            ...buildDefaultWeeklySchedule().recurringByDayIndex,
            ...parsed.recurringByDayIndex,
          },
          dateOverrides: parsed.dateOverrides || {},
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return buildDefaultWeeklySchedule();
}

function saveWeeklyScheduleConfig(config: WeeklyScheduleConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FT2_WEEKLY_SCHEDULE_STORAGE_KEY, JSON.stringify(config));
    window.dispatchEvent(new CustomEvent('collett-ft2-weekly-schedule-updated'));
  } catch {
    // ignore storage errors
  }
}

function loadCompletedWorkoutDays(): Record<string, CompletedWorkoutDayRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FT2_COMPLETED_WORKOUT_DAYS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function saveCompletedWorkoutDays(records: Record<string, CompletedWorkoutDayRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FT2_COMPLETED_WORKOUT_DAYS_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new CustomEvent('collett-ft2-completed-days-updated'));
  } catch {
    // ignore storage errors
  }
}

export interface WeeklySevenDayDiaryRowProps {
  currentUserId?: string | null;
  currentUserName?: string;
  selectedDateIso: string;
  onSelectDateIso: (dateIso: string) => void;
  bookings: Booking[];
  slots?: DiarySlot[];
  offers?: TrainingOffer[];
  workoutLogs: WorkoutLog[];
  mealSchedules: MealScheduleEntry[];
  trackingMode: 'exercise_only' | 'combined' | 'unset';
  onLogExercise?: (payload: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }) => Promise<void> | void;
  onNavigateToBookingDiary?: () => void;
  onBookDiarySlot?: (slot: DiarySlot) => void;
  onLoadTemplateForDate?: (template: WorkoutTemplate, dateIso: string) => void;
  weekOffset?: number;
  onChangeWeekOffset?: (nextOffset: number) => void;
  isClearedBlankState?: boolean;
}

export const WeeklySevenDayDiaryRow: React.FC<WeeklySevenDayDiaryRowProps> = ({
  currentUserId,
  currentUserName,
  selectedDateIso,
  onSelectDateIso,
  bookings,
  slots = [],
  offers = [],
  workoutLogs,
  mealSchedules,
  trackingMode,
  onLogExercise,
  onNavigateToBookingDiary,
  onBookDiarySlot,
  onLoadTemplateForDate,
  weekOffset: controlledWeekOffset,
  onChangeWeekOffset,
  isClearedBlankState = false,
}) => {
  const [internalWeekOffset, setInternalWeekOffset] = useState<number>(0);
  const weekOffset =
    controlledWeekOffset !== undefined ? controlledWeekOffset : internalWeekOffset;

  const handleSetWeekOffset = (updater: number | ((prev: number) => number)) => {
    const nextVal = typeof updater === 'function' ? updater(weekOffset) : updater;
    setInternalWeekOffset(nextVal);
    if (onChangeWeekOffset) {
      onChangeWeekOffset(nextVal);
    }
  };

  // Date-range filter controls for viewing booked & available slots beyond default 7-day window
  const [rangeMode, setRangeMode] = useState<'week' | 'month' | 'custom'>('week');
  const [weekSpan, setWeekSpan] = useState<1 | 2 | 4>(1);
  const [selectedMonthYm, setSelectedMonthYm] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [customStartIso, setCustomStartIso] = useState<string>(() => formatLocalIsoDate(new Date()));
  const [customEndIso, setCustomEndIso] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 20);
    return formatLocalIsoDate(d);
  });
  const [slotStatusFilter, setSlotStatusFilter] = useState<'all' | 'booked' | 'available'>('all');

  const [scheduleConfig, setScheduleConfig] = useState<WeeklyScheduleConfig>(() =>
    loadWeeklyScheduleConfig()
  );
  const [completedDaysMap, setCompletedDaysMap] = useState<
    Record<string, CompletedWorkoutDayRecord>
  >(() => loadCompletedWorkoutDays());
  const [savedTemplates, setSavedTemplates] = useState<WorkoutTemplate[]>(() =>
    readAllSavedWorkoutTemplates()
  );

  // Modal/Popover editor state for specifying a day's schedule
  const [editingDayInfo, setEditingDayInfo] = useState<{
    dateIso: string;
    dayIndex: number;
    dayLabel: string;
  } | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editTimeSlot, setEditTimeSlot] = useState<string>('07:00');
  const [editFocusTag, setEditFocusTag] = useState<string>('Strength & Conditioning');
  const [editIsRestDay, setEditIsRestDay] = useState<boolean>(false);
  const [editTemplateId, setEditTemplateId] = useState<string>('');
  const [applyToEveryWeekday, setApplyToEveryWeekday] = useState<boolean>(true);

  useEffect(() => {
    const syncTemplates = () => setSavedTemplates(readAllSavedWorkoutTemplates());
    const syncSchedule = () => setScheduleConfig(loadWeeklyScheduleConfig());
    const syncCompleted = () => setCompletedDaysMap(loadCompletedWorkoutDays());

    window.addEventListener('collett-workout-templates-updated', syncTemplates);
    window.addEventListener('collett-external-workout-template-saved', syncTemplates);
    window.addEventListener('collett-ft2-weekly-schedule-updated', syncSchedule);
    window.addEventListener('collett-ft2-completed-days-updated', syncCompleted);
    window.addEventListener('storage', syncTemplates);

    return () => {
      window.removeEventListener('collett-workout-templates-updated', syncTemplates);
      window.removeEventListener('collett-external-workout-template-saved', syncTemplates);
      window.removeEventListener('collett-ft2-weekly-schedule-updated', syncSchedule);
      window.removeEventListener('collett-ft2-completed-days-updated', syncCompleted);
      window.removeEventListener('storage', syncTemplates);
    };
  }, []);

  // Quick month preset list (-2 months back to +6 months ahead)
  const monthPresetOptions = useMemo(() => {
    const base = new Date();
    const list: { ym: string; label: string }[] = [];
    for (let offset = -2; offset <= 6; offset++) {
      const d = new Date(base.getFullYear(), base.getMonth() + offset, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      list.push({ ym, label });
    }
    return list;
  }, []);

  const handleShiftSelectedMonth = (deltaMonths: number) => {
    const [yStr, mStr] = selectedMonthYm.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const monthIdx = (Number(mStr) || 1) - 1;
    const next = new Date(year, monthIdx + deltaMonths, 1);
    setSelectedMonthYm(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  // Build days & slots across the selected date range (week interval, specific month, or custom range)
  const activeWeekData = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = formatLocalIsoDate(today);

    let rangeStartDate: Date;
    let rangeEndDate: Date;
    let rangeTitle: string;

    if (rangeMode === 'month') {
      const [yStr, mStr] = selectedMonthYm.split('-');
      const year = Number(yStr) || today.getFullYear();
      const monthIdx = Math.max(0, Math.min(11, (Number(mStr) || today.getMonth() + 1) - 1));
      rangeStartDate = new Date(year, monthIdx, 1);
      rangeEndDate = new Date(year, monthIdx + 1, 0);
      rangeTitle = rangeStartDate.toLocaleDateString('en-GB', {
        month: 'long',
        year: 'numeric',
      });
    } else if (rangeMode === 'custom') {
      const rawA = new Date(`${customStartIso}T12:00:00`);
      const rawB = new Date(`${customEndIso}T12:00:00`);
      const validA = Number.isNaN(rawA.getTime()) ? new Date(today) : rawA;
      const validB = Number.isNaN(rawB.getTime()) ? new Date(validA) : rawB;
      const startCopy = validA <= validB ? new Date(validA) : new Date(validB);
      const endCopy = validA <= validB ? new Date(validB) : new Date(validA);
      startCopy.setHours(0, 0, 0, 0);
      endCopy.setHours(0, 0, 0, 0);
      const maxEnd = new Date(startCopy);
      maxEnd.setDate(startCopy.getDate() + 90);
      if (endCopy > maxEnd) {
        endCopy.setTime(maxEnd.getTime());
      }
      rangeStartDate = startCopy;
      rangeEndDate = endCopy;
      rangeTitle = 'Custom Date Range';
    } else {
      const baseAnchor = getMondayOfWeek(0);
      const shiftedStart = new Date(baseAnchor);
      shiftedStart.setDate(baseAnchor.getDate() + weekOffset * 7);
      shiftedStart.setHours(0, 0, 0, 0);
      rangeStartDate = shiftedStart;
      rangeEndDate = new Date(shiftedStart);
      rangeEndDate.setDate(shiftedStart.getDate() + weekSpan * 7 - 1);
      rangeTitle =
        weekSpan === 1
          ? weekOffset < 0
            ? `${Math.abs(weekOffset)} Week${Math.abs(weekOffset) === 1 ? '' : 's'} Ago`
            : getRelativeWeekLabel(weekOffset)
          : `${weekSpan}-Week Interval`;
    }

    // Generate all calendar dates in [rangeStartDate .. rangeEndDate]
    const dateObjects: Date[] = [];
    const cursor = new Date(rangeStartDate);
    while (cursor <= rangeEndDate && dateObjects.length < 95) {
      dateObjects.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }

    // Build synthetic CalendarWeekRow[] so getMergedCalendarSlotsForWeeks materializes both real and recurring studio slots across any chosen month/week interval
    const syntheticWeekRow: CalendarWeekRow = {
      weekOffset: 0,
      weekLabel: rangeTitle,
      weekRangeText: rangeTitle,
      startIso: formatLocalIsoDate(rangeStartDate),
      endIso: formatLocalIsoDate(rangeEndDate),
      days: dateObjects.map((d) => ({
        dateIso: formatLocalIsoDate(d),
        dayNumber: d.getDate(),
        dayShortName: DAY_NAMES_SHORT[(d.getDay() + 6) % 7],
        monthShortName: d.toLocaleDateString('en-GB', { month: 'short' }),
        isToday: formatLocalIsoDate(d) === todayIso,
        isPast: formatLocalIsoDate(d) < todayIso,
      })),
    };

    const isBlankSchedule = Boolean(isClearedBlankState || scheduleConfig.isClearedBlank);
    const effectiveSlots = isBlankSchedule ? [] : slots.length > 0 ? slots : SEED_SLOTS;
    const effectiveOffers = isBlankSchedule ? [] : offers.length > 0 ? offers : SEED_OFFERS;
    const mergedRangeSlots = isBlankSchedule
      ? []
      : getMergedCalendarSlotsForWeeks([syntheticWeekRow], effectiveSlots, effectiveOffers);

    const slotsByDate = new Map<string, DiarySlot[]>();
    mergedRangeSlots.forEach((slot) => {
      if (slot.status !== 'open') return;
      const existingList = slotsByDate.get(slot.dateIso) || [];
      existingList.push(slot);
      slotsByDate.set(slot.dateIso, existingList);
    });

    const days = dateObjects.map((dateObj) => {
      const dateIso = formatLocalIsoDate(dateObj);
      const dayIndex = (dateObj.getDay() + 6) % 7;

      // 1. User's specified schedule for this day (Date override takes priority over recurring weekday schedule)
      const specifiedSchedule: DaySpecifiedScheduleItem = isBlankSchedule
        ? scheduleConfig.dateOverrides[dateIso] ||
          scheduleConfig.recurringByDayIndex[dayIndex] || {
            title: 'No workout set yet',
            timeSlot: '—',
            focusTag: 'Complete Questionnaire',
            isRestDay: true,
          }
        : scheduleConfig.dateOverrides[dateIso] ||
          scheduleConfig.recurringByDayIndex[dayIndex] || {
            title: 'Strength & Conditioning',
            timeSlot: '07:00',
            focusTag: 'Workout',
            isRestDay: false,
          };

      // 2. Confirmed Bookings for this date
      const confirmedBookingsOnDate = bookings.filter(
        (b) => b.dateIso === dateIso && b.status !== 'cancelled'
      );
      const userOwnBookings = currentUserId
        ? confirmedBookingsOnDate.filter(
            (b) =>
              b.userId === currentUserId ||
              (currentUserName &&
                b.userName.toLowerCase().includes(currentUserName.toLowerCase()))
          )
        : [];
      const dayBookings =
        userOwnBookings.length > 0 ? userOwnBookings : confirmedBookingsOnDate;

      // Track extra booked spots per slotId from confirmed bookings
      const bookedSpotsBySlotId = new Map<string, number>();
      confirmedBookingsOnDate.forEach((bk) => {
        bookedSpotsBySlotId.set(
          bk.slotId,
          (bookedSpotsBySlotId.get(bk.slotId) || 0) + (Number(bk.spotsBooked) || 1)
        );
      });

      // 3. Available Studio Slots for this date
      const rawDaySlots = slotsByDate.get(dateIso) || [];
      const availableSlots = rawDaySlots
        .map((slot) => {
          const derivedBooked = Math.max(
            Number(slot.bookedCount) || 0,
            bookedSpotsBySlotId.get(slot.id) || 0
          );
          const remainingSpots = Math.max(0, (Number(slot.maxCapacity) || 1) - derivedBooked);
          return { slot, remainingSpots };
        })
        .filter((item) => item.remainingSpots > 0);

      // 4. Logged exercises for this date
      const allWorkoutsOnDate = workoutLogs.filter((w) => w.dateIso === dateIso);
      const userWorkoutsOnDate = currentUserId
        ? allWorkoutsOnDate.filter((w) => w.userId === currentUserId)
        : [];
      const dayWorkouts =
        userWorkoutsOnDate.length > 0 ? userWorkoutsOnDate : allWorkoutsOnDate;

      // 5. Logged meals for this date (shown when in Combined mode)
      const dayMeals = mealSchedules.filter((m) => m.dateIso === dateIso);
      const totalCaloriesOnDay = dayMeals.reduce(
        (sum, m) => sum + (Number(m.caloriesKcal) || 0),
        0
      );

      // 6. Workout Completed state
      const explicitRecord = completedDaysMap[dateIso];
      const isMarkedCompleted =
        explicitRecord !== undefined
          ? explicitRecord.completed
          : dayWorkouts.length > 0;

      return {
        dayIndex,
        dayShortName: DAY_NAMES_SHORT[dayIndex],
        dayFullName: DAY_NAMES_FULL[dayIndex],
        dayNumber: dateObj.getDate(),
        monthShortName: dateObj.toLocaleDateString('en-GB', { month: 'short' }),
        dateIso,
        isToday: dateIso === todayIso,
        isPast: dateIso < todayIso,
        specifiedSchedule,
        hasDateOverride: Boolean(scheduleConfig.dateOverrides[dateIso]),
        dayBookings,
        availableSlots,
        dayWorkouts,
        dayMealsCount: dayMeals.length,
        totalCaloriesOnDay,
        isMarkedCompleted,
        completedRecord: explicitRecord,
      };
    });

    const firstDay = days[0];
    const lastDay = days[days.length - 1];
    const weekRangeLabel =
      firstDay && lastDay
        ? `${firstDay.dayShortName} ${formatDateDdMmYyyy(firstDay.dateIso)} – ${lastDay.dayShortName} ${formatDateDdMmYyyy(lastDay.dateIso)}`
        : '';

    const completedCount = days.filter((d) => d.isMarkedCompleted).length;
    const scheduledWorkoutDaysCount = days.filter(
      (d) => !d.specifiedSchedule.isRestDay || d.dayBookings.length > 0
    ).length;
    const totalWeekBookings = days.reduce((sum, d) => sum + d.dayBookings.length, 0);
    const totalAvailableSlots = days.reduce((sum, d) => sum + d.availableSlots.length, 0);

    return {
      weekOffset,
      weekTitle: rangeTitle,
      weekRangeLabel,
      days,
      completedCount,
      scheduledWorkoutDaysCount,
      totalWeekBookings,
      totalAvailableSlots,
    };
  }, [
    rangeMode,
    weekOffset,
    weekSpan,
    selectedMonthYm,
    customStartIso,
    customEndIso,
    scheduleConfig,
    bookings,
    slots,
    offers,
    workoutLogs,
    mealSchedules,
    completedDaysMap,
    currentUserId,
    currentUserName,
  ]);

  const displayedDays = useMemo(() => {
    if (slotStatusFilter === 'booked') {
      return activeWeekData.days.filter((d) => d.dayBookings.length > 0);
    }
    if (slotStatusFilter === 'available') {
      return activeWeekData.days.filter((d) => d.availableSlots.length > 0);
    }
    return activeWeekData.days;
  }, [activeWeekData.days, slotStatusFilter]);

  const handleToggleDayWorkoutCompleted = async (
    dateIso: string,
    currentlyCompleted: boolean,
    routineTitle: string,
    linkedTemplateId?: string
  ) => {
    const nextCompleted = !currentlyCompleted;
    const updated: Record<string, CompletedWorkoutDayRecord> = {
      ...completedDaysMap,
      [dateIso]: {
        dateIso,
        completed: nextCompleted,
        completedAt: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        completedRoutineTitle: routineTitle,
      },
    };
    setCompletedDaysMap(updated);
    saveCompletedWorkoutDays(updated);

    // If marking completed and no workout log exists yet on that date, log linked template exercises (or default compound set)
    if (nextCompleted && onLogExercise) {
      const existingLogsOnDate = workoutLogs.filter((w) => w.dateIso === dateIso);
      if (existingLogsOnDate.length === 0) {
        const matchedTemplate =
          savedTemplates.find((t) => t.id === linkedTemplateId) ||
          savedTemplates.find((t) => t.name.toLowerCase() === routineTitle.trim().toLowerCase());
        if (matchedTemplate && matchedTemplate.exercises.length > 0) {
          for (const ex of matchedTemplate.exercises) {
            await onLogExercise({
              exerciseName: ex.exerciseName,
              dateIso,
              sets: ex.sets,
              reps: ex.reps,
              weightKg: ex.weightKg,
              notes: (ex.notes || `Template: ${matchedTemplate.name}`).slice(0, 220),
            });
          }
        } else {
          await onLogExercise({
            exerciseName: 'Barbell Back Squat',
            dateIso,
            sets: 4,
            reps: 8,
            weightKg: 80,
            notes: `Completed Scheduled Workout: ${routineTitle}`.slice(0, 220),
          });
        }
      }
    }
  };

  const handleOpenEditDaySchedule = (
    dateIso: string,
    dayIndex: number,
    dayLabel: string,
    currentItem: DaySpecifiedScheduleItem
  ) => {
    setEditingDayInfo({ dateIso, dayIndex, dayLabel });
    setEditTitle(currentItem.title);
    setEditTimeSlot(currentItem.timeSlot || '07:00');
    setEditFocusTag(currentItem.focusTag || 'Strength & Conditioning');
    setEditIsRestDay(Boolean(currentItem.isRestDay));
    setEditTemplateId(currentItem.templateId || '');
    setApplyToEveryWeekday(true);
  };

  const handleSaveDaySchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDayInfo) return;

    const updatedItem: DaySpecifiedScheduleItem = {
      title: editTitle.trim() || (editIsRestDay ? 'Rest & Recovery Day' : 'Scheduled Workout'),
      timeSlot: editIsRestDay ? 'All Day' : editTimeSlot.trim() || '07:00',
      focusTag: editIsRestDay ? 'Rest Day' : editFocusTag.trim() || 'Scheduled Routine',
      isRestDay: editIsRestDay,
      templateId: editTemplateId || undefined,
    };

    const nextConfig: WeeklyScheduleConfig = {
      recurringByDayIndex: { ...scheduleConfig.recurringByDayIndex },
      dateOverrides: { ...scheduleConfig.dateOverrides },
    };

    if (applyToEveryWeekday) {
      nextConfig.recurringByDayIndex[editingDayInfo.dayIndex] = updatedItem;
      delete nextConfig.dateOverrides[editingDayInfo.dateIso];
    } else {
      nextConfig.dateOverrides[editingDayInfo.dateIso] = updatedItem;
    }

    setScheduleConfig(nextConfig);
    saveWeeklyScheduleConfig(nextConfig);
    setEditingDayInfo(null);
  };

  return (
    <div className="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-white shadow-xs space-y-4">
      {/* Header Bar with Date-Range Filter, Week/Month Navigation & Completion Counters */}
      <div className="space-y-3 pb-3 border-b border-slate-100">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <Calendar className="w-3.5 h-3.5" />
                <span>Workout Schedule &amp; Studio Bookings Diary</span>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-mono font-bold text-emerald-900 tabular-nums">
                {activeWeekData.completedCount} / {activeWeekData.scheduledWorkoutDaysCount} Workouts
                Completed
              </span>
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[11px] font-mono font-semibold text-indigo-900 tabular-nums">
                {activeWeekData.totalWeekBookings}{' '}
                {activeWeekData.totalWeekBookings === 1 ? 'Booked' : 'Booked'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-mono font-semibold text-amber-900 tabular-nums">
                {activeWeekData.totalAvailableSlots} Available Slots
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              View booked sessions, open studio slots, and daily workout schedules across any week
              interval, month, or custom date range.
            </p>
          </div>

          {/* Primary Range Summary Pill & Quick Reset */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {rangeMode === 'week' && (
              <button
                type="button"
                onClick={() => handleSetWeekOffset((prev) => prev - 1)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors"
                title="Previous Week Interval"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
            )}
            {rangeMode === 'month' && (
              <button
                type="button"
                onClick={() => handleShiftSelectedMonth(-1)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors"
                title="Previous Month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev Month</span>
              </button>
            )}

            <div className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-mono font-semibold tabular-nums text-center min-w-[205px]">
              <span className="text-emerald-300 font-bold">{activeWeekData.weekTitle}:</span>{' '}
              <span>{activeWeekData.weekRangeLabel}</span>
            </div>

            {rangeMode === 'week' && (
              <button
                type="button"
                onClick={() => handleSetWeekOffset((prev) => prev + 1)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors"
                title="Next Week Interval"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
            {rangeMode === 'month' && (
              <button
                type="button"
                onClick={() => handleShiftSelectedMonth(1)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors"
                title="Next Month"
              >
                <span>Next Month</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

            {(rangeMode !== 'week' || weekOffset !== 0 || weekSpan !== 1 || slotStatusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setRangeMode('week');
                  setWeekSpan(1);
                  setSlotStatusFilter('all');
                  handleSetWeekOffset(0);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                title="Reset to Default 7-Day View"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Default View</span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Date-Range & Slot Availability Filter Toolbar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 bg-slate-50/70 rounded-xl p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600 px-1">
              Date Range:
            </span>
            <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5">
              {(
                [
                  { id: 'week', label: 'Week Interval' },
                  { id: 'month', label: 'Specific Month' },
                  { id: 'custom', label: 'Custom Dates' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRangeMode(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    rangeMode === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {rangeMode === 'week' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono text-slate-500">Span:</span>
                {([1, 2, 4] as const).map((span) => (
                  <button
                    key={span}
                    type="button"
                    onClick={() => setWeekSpan(span)}
                    className={`px-2 py-1 rounded-md text-xs font-mono font-bold border cursor-pointer transition-colors ${
                      weekSpan === span
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {span}w ({span * 7}d)
                  </button>
                ))}
                <select
                  aria-label="Jump to Week Offset"
                  value={weekOffset}
                  onChange={(e) => handleSetWeekOffset(Number(e.target.value))}
                  className="px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  {Array.from({ length: 19 }, (_, idx) => idx - 2).map((off) => (
                    <option key={off} value={off}>
                      {off === 0
                        ? 'Default (Next 7 Days)'
                        : off < 0
                          ? `${Math.abs(off)} Week${Math.abs(off) === 1 ? '' : 's'} Ago`
                          : `Week +${off}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {rangeMode === 'month' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="month"
                  aria-label="Select Month for Booking Diary"
                  value={selectedMonthYm}
                  onChange={(e) => {
                    if (e.target.value) setSelectedMonthYm(e.target.value);
                  }}
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-900"
                />
                <select
                  aria-label="Quick Select Month"
                  value={
                    monthPresetOptions.some((m) => m.ym === selectedMonthYm)
                      ? selectedMonthYm
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) setSelectedMonthYm(e.target.value);
                  }}
                  className="px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  {!monthPresetOptions.some((m) => m.ym === selectedMonthYm) && (
                    <option value="">{selectedMonthYm}</option>
                  )}
                  {monthPresetOptions.map((m) => (
                    <option key={m.ym} value={m.ym}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {rangeMode === 'custom' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="text-[11px] font-mono text-slate-600">From:</label>
                <input
                  type="date"
                  aria-label="Booking Diary From Date"
                  value={customStartIso}
                  onChange={(e) => {
                    if (e.target.value) setCustomStartIso(e.target.value);
                  }}
                  className="px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-900"
                />
                <label className="text-[11px] font-mono text-slate-600">To:</label>
                <input
                  type="date"
                  aria-label="Booking Diary To Date"
                  value={customEndIso}
                  onChange={(e) => {
                    if (e.target.value) setCustomEndIso(e.target.value);
                  }}
                  className="px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-900"
                />
              </div>
            )}
          </div>

          {/* Slot Filter: All vs Booked Only vs Available Only */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600">
              Show:
            </span>
            <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5">
              {(
                [
                  { id: 'all', label: 'All Days & Slots' },
                  { id: 'booked', label: `Booked (${activeWeekData.totalWeekBookings})` },
                  { id: 'available', label: `Available (${activeWeekData.totalAvailableSlots})` },
                ] as const
              ).map((filterOpt) => (
                <button
                  key={filterOpt.id}
                  type="button"
                  onClick={() => setSlotStatusFilter(filterOpt.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    slotStatusFilter === filterOpt.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {filterOpt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Inline Schedule Customizer Modal / Drawer when a user clicks 'Edit Schedule' on any day */}
      {editingDayInfo && (
        <form
          onSubmit={handleSaveDaySchedule}
          className="p-4 rounded-xl bg-slate-900 text-white space-y-3 border border-slate-800"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span className="text-xs sm:text-sm font-bold">
                Specify Workout Schedule for {editingDayInfo.dayLabel} ({formatDateDdMmYyyy(editingDayInfo.dateIso)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setEditingDayInfo(null)}
              className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {/* 1-Click Quick Pick from Saved Routines or Studio Splits */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              1-Click Pick from Your Saved Workout Routines or Preset Splits:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {savedTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setEditTitle(tpl.name);
                    setEditFocusTag(`${tpl.focusCategory} · ${tpl.exercises.length} Exercises`);
                    setEditIsRestDay(false);
                    setEditTemplateId(tpl.id);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                    editTitle === tpl.name
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                      : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  ★ {tpl.name}
                </button>
              ))}
              {QUICK_SCHEDULE_PRESET_OPTIONS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setEditTitle(preset.label);
                    setEditFocusTag(preset.focusTag);
                    setEditTimeSlot(preset.defaultTime);
                    setEditIsRestDay(preset.isRestDay);
                    setEditTemplateId('');
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                    editTitle === preset.label
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                      : 'bg-slate-800/70 text-slate-300 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-1">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Scheduled Workout / Routine Name
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="e.g., Chest & Arms Hypertrophy"
                className="w-full px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Planned Time
              </label>
              <input
                type="text"
                value={editTimeSlot}
                onChange={(e) => setEditTimeSlot(e.target.value)}
                placeholder="07:00"
                className="w-full px-3 py-1.5 text-xs font-mono bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Focus Tag
              </label>
              <input
                type="text"
                value={editFocusTag}
                onChange={(e) => setEditFocusTag(e.target.value)}
                placeholder="e.g., Upper Push & Arms"
                className="w-full px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer transition-colors"
              >
                Save Day Plan
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-300">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editIsRestDay}
                  onChange={(e) => setEditIsRestDay(e.target.checked)}
                  className="rounded border-slate-600"
                />
                <span>Mark as Rest / Recovery Day</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyToEveryWeekday}
                  onChange={(e) => setApplyToEveryWeekday(e.target.checked)}
                  className="rounded border-slate-600"
                />
                <span>
                  Repeat every {editingDayInfo.dayLabel} (uncheck for {formatDateDdMmYyyy(editingDayInfo.dateIso)} only)
                </span>
              </label>
            </div>
          </div>
        </form>
      )}

      {/* ============================================================================
          DIARY GRID (Single-Row 7-Day in 1-Week default, Multi-Week Calendar Grid for Month / Multi-Week ranges)
         ============================================================================ */}
      {displayedDays.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800">
            No {slotStatusFilter === 'booked' ? 'booked sessions' : 'available studio slots'} found
            in {activeWeekData.weekRangeLabel}.
          </p>
          <p className="text-xs text-slate-500">
            Try switching to a future month/week interval or resetting the status filter to All Days
            &amp; Slots.
          </p>
        </div>
      ) : (
        <div
          className={
            rangeMode === 'week' && weekSpan === 1 && slotStatusFilter === 'all'
              ? 'overflow-x-auto pb-1'
              : ''
          }
        >
          <div
            className={
              rangeMode === 'week' && weekSpan === 1 && slotStatusFilter === 'all'
                ? 'grid grid-cols-7 gap-2.5 min-w-[980px]'
                : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5'
            }
          >
            {displayedDays.map((day) => {
              const isSelectedDate = day.dateIso === selectedDateIso;

            return (
              <div
                key={day.dateIso}
                onClick={() => onSelectDateIso(day.dateIso)}
                className={`rounded-xl border p-3 flex flex-col justify-between transition-all cursor-pointer ${
                  day.isMarkedCompleted
                    ? 'bg-emerald-50/70 border-emerald-400 shadow-xs'
                    : isSelectedDate
                      ? 'bg-slate-50 border-slate-900 ring-1 ring-slate-900'
                      : day.isToday
                        ? 'bg-amber-50/40 border-amber-300'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* Top Header: Day Name, Date Number, Today/Completed Status */}
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-1 border-b border-slate-200/80 pb-2">
                    <div>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900">
                          {day.dayShortName}
                        </span>
                        {day.isToday && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500 text-slate-950 font-mono text-[9px] font-bold uppercase">
                            Today
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatDateDdMmYyyy(day.dateIso)}
                      </div>
                    </div>

                    {day.isMarkedCompleted ? (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-600 text-white font-mono text-[9px] font-bold uppercase tracking-wide shrink-0"
                        title="Workout Marked Completed"
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                        <span>Done</span>
                      </span>
                    ) : day.specifiedSchedule.isRestDay && day.dayBookings.length === 0 ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[9px] font-semibold uppercase">
                        Rest
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[9px] font-semibold uppercase">
                        Planned
                      </span>
                    )}
                  </div>

                  {/* Section 1: User's Specified Workout Schedule for this Day */}
                  <div className="p-2 rounded-lg bg-white border border-slate-200/90 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-semibold flex items-center gap-1">
                        <Dumbbell className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                        <span>My Schedule</span>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEditDaySchedule(
                            day.dateIso,
                            day.dayIndex,
                            day.dayFullName,
                            day.specifiedSchedule
                          );
                        }}
                        className="text-[10px] font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-0.5 cursor-pointer"
                        title="Specify or change workout schedule for this day"
                      >
                        <Edit3 className="w-2.5 h-2.5" />
                        <span>Edit</span>
                      </button>
                    </div>

                    <div
                      className={`text-xs font-bold leading-snug ${
                        day.specifiedSchedule.isRestDay ? 'text-slate-500' : 'text-slate-900'
                      }`}
                    >
                      {day.specifiedSchedule.title}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-slate-500">
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" />
                        {day.specifiedSchedule.timeSlot}
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 truncate max-w-[95px]">
                        {day.specifiedSchedule.focusTag}
                      </span>
                    </div>

                    {onLoadTemplateForDate &&
                      !day.specifiedSchedule.isRestDay &&
                      (() => {
                        const matchedTpl =
                          savedTemplates.find((t) => t.id === day.specifiedSchedule.templateId) ||
                          savedTemplates.find(
                            (t) =>
                              t.name.toLowerCase() ===
                              day.specifiedSchedule.title.trim().toLowerCase()
                          );
                        if (!matchedTpl) return null;
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onLoadTemplateForDate(matchedTpl, day.dateIso);
                            }}
                            className="w-full mt-1 py-1 px-2 rounded bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-mono font-bold cursor-pointer transition-colors whitespace-nowrap truncate"
                            title={`Load "${matchedTpl.name}" into Daily Log for ${formatDateDdMmYyyy(day.dateIso)}`}
                          >
                            Load Template →
                          </button>
                        );
                      })()}
                  </div>

                  {/* Section 2: Studio Bookings & Available Slots for this Day */}
                  <div className="space-y-1.5">
                    {slotStatusFilter !== 'available' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-indigo-800 font-semibold">
                          <span>Booked ({day.dayBookings.length})</span>
                          {onNavigateToBookingDiary && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigateToBookingDiary();
                              }}
                              className="text-[10px] font-semibold text-indigo-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Plus className="w-2.5 h-2.5" />
                              <span>Book</span>
                            </button>
                          )}
                        </div>

                        {day.dayBookings.length === 0 ? (
                          <div className="px-2 py-1 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-[10px] text-slate-400">
                            No studio booking
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {day.dayBookings.slice(0, 2).map((bk) => (
                              <div
                                key={bk.id}
                                className="p-1.5 rounded-lg bg-indigo-50/90 border border-indigo-200 text-[10px] space-y-0.5"
                              >
                                <div className="font-mono font-bold text-indigo-950 flex items-center justify-between">
                                  <span>{bk.startTime}</span>
                                  <span className="uppercase text-[9px] px-1 rounded bg-indigo-100 text-indigo-800">
                                    {bk.bookingType}
                                  </span>
                                </div>
                                <div className="font-semibold text-indigo-900 leading-tight line-clamp-2">
                                  {bk.offerTitle}
                                </div>
                              </div>
                            ))}
                            {day.dayBookings.length > 2 && (
                              <div className="text-[10px] font-mono text-indigo-700 font-semibold pl-1">
                                +{day.dayBookings.length - 2} more booked
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {slotStatusFilter !== 'booked' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-emerald-800 font-semibold">
                          <span>Available ({day.availableSlots.length})</span>
                        </div>

                        {day.availableSlots.length === 0 ? (
                          <div className="px-2 py-1 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-[10px] text-slate-400">
                            {day.isPast || day.isToday ? 'Past / Same-day' : 'No open slots'}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {day.availableSlots.slice(0, 2).map(({ slot, remainingSpots }) => (
                              <button
                                key={slot.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onBookDiarySlot) {
                                    onBookDiarySlot(slot);
                                  } else {
                                    onNavigateToBookingDiary?.();
                                  }
                                }}
                                className="w-full text-left p-1.5 rounded-lg bg-amber-50/80 hover:bg-amber-100 border border-amber-200 text-[10px] space-y-0.5 cursor-pointer transition-colors"
                                title={`Book ${slot.offerTitle} at ${slot.startTime} (${remainingSpots} spot${remainingSpots === 1 ? '' : 's'} left)`}
                              >
                                <div className="font-mono font-bold text-amber-950 flex items-center justify-between gap-1">
                                  <span>{slot.startTime}</span>
                                  <span className="text-[9px] px-1 rounded bg-emerald-100 text-emerald-900 font-bold">
                                    {remainingSpots} left
                                  </span>
                                </div>
                                <div className="font-semibold text-slate-800 leading-tight line-clamp-1">
                                  {slot.offerTitle}
                                </div>
                              </button>
                            ))}
                            {day.availableSlots.length > 2 && (
                              <div className="text-[10px] font-mono text-amber-800 font-semibold pl-1">
                                +{day.availableSlots.length - 2} more open slots
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Section 3: Logged Sets & Nutrition Snapshot */}
                  {(day.dayWorkouts.length > 0 ||
                    (trackingMode === 'combined' && day.dayMealsCount > 0)) && (
                    <div className="pt-1 border-t border-slate-200/70 space-y-1 text-[10px] font-mono">
                      {day.dayWorkouts.length > 0 && (
                        <div className="text-emerald-800 font-semibold flex items-center justify-between">
                          <span>Exercises Logged:</span>
                          <span>{day.dayWorkouts.length} sets/entries</span>
                        </div>
                      )}
                      {trackingMode === 'combined' && day.dayMealsCount > 0 && (
                        <div className="text-slate-600 flex items-center justify-between">
                          <span className="inline-flex items-center gap-0.5">
                            <Utensils className="w-2.5 h-2.5 text-emerald-700" />
                            <span>Meals:</span>
                          </span>
                          <span>
                            {day.dayMealsCount} ({day.totalCaloriesOnDay} kcal)
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Bottom Action: Mark Workout Completed Toggle Button */}
                <div className="pt-2.5 mt-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleToggleDayWorkoutCompleted(
                        day.dateIso,
                        day.isMarkedCompleted,
                        day.specifiedSchedule.title,
                        day.specifiedSchedule.templateId
                      );
                    }}
                    className={`w-full py-1.5 px-2 rounded-lg font-mono text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      day.isMarkedCompleted
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                        : 'bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-800 border border-slate-300'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>
                      {day.isMarkedCompleted ? 'Workout Completed ✓' : 'Mark Workout Completed'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
};
