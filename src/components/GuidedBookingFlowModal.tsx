import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  CreditCard,
  Dumbbell,
  Layers,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Booking, BookingType, DiarySlot, OfferCategory, TrainingOffer } from '../types';
import { formatLocalIsoDate } from '../data/seedData';
import {
  ADMIN_UNAVAILABILITY_UPDATED_EVENT,
  AdminUnavailabilityBlock,
  ALL_HOURLY_SLOTS_6AM_TO_8PM,
  DAYS_OF_WEEK_META,
  DayOfWeekKey,
  DEFAULT_FOUR_ONE_TO_ONE_OFFERS,
  formatHourSlotAmPm,
  formatHourWindowAmPm,
  HourlySlotAdminStatus,
  isDateAndHourBlockedByAdminUnavailability,
  loadAdminUnavailabilityBlocks,
  loadOneToOneAdminConfig,
  loadOneToOneHourlySchedule,
  MAIN_ONE_TO_ONE_OFFER,
  MAIN_ONE_TO_ONE_OFFER_ID,
  materializeHourlyOneToOneSlot,
  OfferAdminConfigItem,
  ONE_TO_ONE_HOURLY_SCHEDULE_UPDATED_EVENT,
  OneToOneAdminConfigStore,
  OneToOneHourlyScheduleStore,
  resetOneToOneHourlyScheduleToDefaults,
  saveOneToOneHourlySchedule,
} from '../utils/oneToOneAvailability';
import { ExpressCheckoutPayload } from './BookingSystem3Page';

export type GuidedBookingStep = 'choice' | '1to1' | 'group' | 'both';
export type PaymentMethodChoice = 'card_full' | 'cash_on_day';

interface GuidedBookingFlowModalProps {
  isOpen: boolean;
  initialStep?: GuidedBookingStep;
  displayMode?: 'modal' | 'inline';
  resetToChoiceTrigger?: number;
  onClose: () => void;
  offers: TrainingOffer[];
  slots: DiarySlot[];
  bookings: Booking[];
  bookingsBySlotId: Record<string, Booking[]>;
  currentUserUid?: string;
  currentUserName?: string;
  onConfirmGuidedBooking: (
    payload: ExpressCheckoutPayload & {
      clientName: string;
      paymentMethod: PaymentMethodChoice;
      depositPercentage: number;
      cardChargedNowPence: number;
      cashDueOnDayPence: number;
      totalAfterDiscountPence: number;
      discountSavedPence: number;
    }
  ) => Promise<boolean>;
  onRescheduleBooking?: (
    booking: Booking,
    newDateIso: string,
    newStartTime: string,
    newSlot?: DiarySlot
  ) => Promise<boolean>;
  onSelectBothOption?: () => void;
  selectionLockedUntilConsultation?: boolean;
  onRequestBookFreeConsultation?: (attemptedOptionTitle?: string) => void;
  onRequestSignIn?: () => void;
}

interface ScheduledGroupTemplate {
  code: string;
  dayIndex: number; // 0 = Mon .. 5 = Sat
  startTime: string;
  durationMinutes: number;
  title: string;
  subtitle: string;
  category: OfferCategory;
  pricePence: number;
  maxCapacity: number;
  defaultBooked: number;
  location: string;
  groupKind: 'raunds_6hr' | 'studio_squad';
}

const SCHEDULED_GROUP_TEMPLATES: ScheduledGroupTemplate[] = [
  {
    code: 'mon_0630_legs',
    dayIndex: 0,
    startTime: '06:30',
    durationMinutes: 60,
    title: '£6/hr Group: Leg Work (with 1-to-1 Trainer Feedback)',
    subtitle: 'Squats, lunges, posterior chain hinge patterns & progressive lower-body strength',
    category: 'strength',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 3,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'mon_1900_chest_arms',
    dayIndex: 0,
    startTime: '19:00',
    durationMinutes: 60,
    title: '£6/hr Group: Chest & Arms (with 1-to-1 Trainer Feedback)',
    subtitle: 'Bench & incline pressing paired with targeted biceps, triceps & shoulder supersets',
    category: 'strength',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 3,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'tue_0630_aerobic',
    dayIndex: 1,
    startTime: '06:30',
    durationMinutes: 60,
    title: '£6/hr Group: Aerobic Exercise (with 1-to-1 Trainer Feedback)',
    subtitle: 'Guided aerobic conditioning intervals across Concept2 ergs, turf & engine blocks',
    category: 'running_club',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 2,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'tue_1900_toning',
    dayIndex: 1,
    startTime: '19:00',
    durationMinutes: 60,
    title: '£6/hr Group: Muscle Toning Exercise (with 1-to-1 Trainer Feedback)',
    subtitle: 'Controlled-tempo resistance circuits using dumbbells, kettlebells & cables',
    category: 'nutrition_group',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 3,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'wed_0630_chest_arms',
    dayIndex: 2,
    startTime: '06:30',
    durationMinutes: 60,
    title: '£6/hr Group: Chest & Arms (with 1-to-1 Trainer Feedback)',
    subtitle: 'Mid-week upper-body strength block focusing on chest press & arm volume',
    category: 'strength',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 3,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'wed_1900_legs',
    dayIndex: 2,
    startTime: '19:00',
    durationMinutes: 60,
    title: '£6/hr Group: Leg Workout (with 1-to-1 Trainer Feedback)',
    subtitle: 'Evening lower-body session targeting quads, hamstrings, glutes & stability',
    category: 'strength',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 4,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'thu_0630_freestyle',
    dayIndex: 3,
    startTime: '06:30',
    durationMinutes: 60,
    title: '£6/hr Group: Freestyle Individual Workout (1-to-1 Trainer Feedback)',
    subtitle: 'Bring your own target lift or focus area with live 1-to-1 coaching oversight',
    category: 'strength',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 2,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'thu_1830_run_squad',
    dayIndex: 3,
    startTime: '18:30',
    durationMinutes: 60,
    title: 'Collett Tempo & Social Running Squad (Group Interval Session)',
    subtitle: 'Coached 5K/10K pace intervals, running mechanics & warm-down mobility',
    category: 'running_club',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 3,
    location: '10 Park Rd, Raunds · Track & Trail Loop',
    groupKind: 'studio_squad',
  },
  {
    code: 'fri_0630_core_hyrox',
    dayIndex: 4,
    startTime: '06:30',
    durationMinutes: 60,
    title: '£6/hr Group: Core Exercise Workout & Hyrox Conditioning',
    subtitle: 'High-energy Friday core stability, sled turf & hybrid engine conditioning',
    category: 'duo',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 3,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'sat_0900_raunds_fullbody',
    dayIndex: 5,
    startTime: '09:00',
    durationMinutes: 60,
    title: '£6/hr Group: Saturday Full-Body Strength & Engine (1-to-1 Feedback)',
    subtitle: 'Weekend compound strength, functional conditioning & 1-to-1 form feedback',
    category: 'strength',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 3,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'sat_1030_weekend_metcon',
    dayIndex: 5,
    startTime: '10:30',
    durationMinutes: 60,
    title: 'Saturday Squad Conditioning & Barbell Team Pod',
    subtitle: 'Weekend small-group strength & conditioning circuit with team stations',
    category: 'nutrition_group',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 3,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'studio_squad',
  },
  {
    code: 'sun_0930_mobility_core',
    dayIndex: 6,
    startTime: '09:30',
    durationMinutes: 60,
    title: '£6/hr Group: Sunday Mobility, Core & Recovery Session',
    subtitle: 'Guided joint mobility, core stability, posture work & active recovery flow',
    category: 'nutrition_group',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 2,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'raunds_6hr',
  },
  {
    code: 'sun_1100_sunday_squad',
    dayIndex: 6,
    startTime: '11:00',
    durationMinutes: 60,
    title: 'Sunday Open Strength & Conditioning Team Squad',
    subtitle: 'Coached small-group barbell, kettlebell & functional conditioning block',
    category: 'strength',
    pricePence: 600,
    maxCapacity: 6,
    defaultBooked: 3,
    location: '10 Park Road Raunds NN9 6JL',
    groupKind: 'studio_squad',
  },
];

function formatGBP(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

function stepIsoDate(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split('-').map(Number);
  const dObj = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  dObj.setDate(dObj.getDate() + deltaDays);
  return formatLocalIsoDate(dObj);
}

function formatReadableDayLabel(dateIso: string): string {
  const parts = dateIso.split('-').map(Number);
  const dObj = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  const weekday = dObj.toLocaleDateString('en-GB', { weekday: 'short' });
  const dd = String(dObj.getDate()).padStart(2, '0');
  const mm = String(dObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dObj.getFullYear();
  return `${weekday} ${dd}-${mm}-${yyyy}`;
}

function formatFullDayHeader(dateIso: string): string {
  const parts = dateIso.split('-').map(Number);
  const dObj = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  const weekday = dObj.toLocaleDateString('en-GB', { weekday: 'long' });
  const dd = String(dObj.getDate()).padStart(2, '0');
  const mm = String(dObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dObj.getFullYear();
  return `${weekday}, ${dd}-${mm}-${yyyy}`;
}

function getMondayZeroBasedIndex(dateIso: string): number {
  const parts = dateIso.split('-').map(Number);
  const dObj = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  const jsDay = dObj.getDay(); // 0 = Sun .. 6 = Sat
  return (jsDay + 6) % 7; // 0 = Mon .. 6 = Sun
}

function formatTimeAmPmMinutes(time24: string): string {
  const [hStr, mStr] = (time24 || '06:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr || '0');
  if (Number.isNaN(h)) return time24;
  const period = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const minPart = `:${String(Number.isNaN(m) ? 0 : m).padStart(2, '0')}`;
  return `${h12}${minPart}${period}`;
}

function formatSlotTimeFromAndTill(
  startTime: string,
  durationMinutes = 60
): {
  fromLabel: string;
  tillLabel: string;
  rangeLabel: string;
} {
  const [hStr, mStr] = (startTime || '06:00').split(':');
  const startH = Number(hStr);
  const startM = Number(mStr || '0');
  if (Number.isNaN(startH)) {
    return {
      fromLabel: startTime,
      tillLabel: startTime,
      rangeLabel: startTime,
    };
  }
  const totalStartMins = startH * 60 + (Number.isNaN(startM) ? 0 : startM);
  const totalEndMins = totalStartMins + (durationMinutes || 60);
  const endH = Math.floor(totalEndMins / 60) % 24;
  const endM = totalEndMins % 60;
  const endStr = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
  const fromLabel = formatTimeAmPmMinutes(startTime);
  const tillLabel = formatTimeAmPmMinutes(endStr);
  return {
    fromLabel,
    tillLabel,
    rangeLabel: `${fromLabel} – ${tillLabel}`,
  };
}

function getCalendarBoxDateParts(dateIso: string): {
  weekdayShort: string;
  weekdayFull: string;
  dayNumber: string;
  monthShort: string;
  monthFull: string;
  year: string;
} {
  const parts = dateIso.split('-').map(Number);
  const dObj = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  return {
    weekdayShort: dObj.toLocaleDateString('en-GB', { weekday: 'short' }),
    weekdayFull: dObj.toLocaleDateString('en-GB', { weekday: 'long' }),
    dayNumber: String(dObj.getDate()).padStart(2, '0'),
    monthShort: dObj.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase(),
    monthFull: dObj.toLocaleDateString('en-GB', { month: 'long' }),
    year: String(dObj.getFullYear()),
  };
}

export function getVolumeDiscountRate(sessionCount: number): {
  rate: number;
  tierLabel: string;
  packTier: 'drop_in' | 'pack_5' | 'pack_10';
  nextTierTarget: number | null;
  nextTierRatePercent: number | null;
} {
  if (sessionCount >= 10) {
    return {
      rate: 0.15,
      tierLabel: '10+ Session Pack Discount (15% OFF)',
      packTier: 'pack_10',
      nextTierTarget: null,
      nextTierRatePercent: null,
    };
  }
  if (sessionCount >= 5) {
    return {
      rate: 0.1,
      tierLabel: '5-Session Pack Discount (10% OFF)',
      packTier: 'pack_5',
      nextTierTarget: 10,
      nextTierRatePercent: 15,
    };
  }
  if (sessionCount >= 3) {
    return {
      rate: 0.05,
      tierLabel: '3–4 Session Multi-Buy Discount (5% OFF)',
      packTier: 'drop_in',
      nextTierTarget: 5,
      nextTierRatePercent: 10,
    };
  }
  return {
    rate: 0,
    tierLabel: 'Standard Single / Drop-In Rate (0% Off)',
    packTier: 'drop_in',
    nextTierTarget: 5,
    nextTierRatePercent: 10,
  };
}

export function getSlotScheduledTimestampMs(dateIso: string, startTime: string): number {
  const [y, m, d] = (dateIso || '').split('-').map(Number);
  const [hh, mm] = (startTime || '06:00').split(':').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1, hh || 6, mm || 0, 0, 0);
  return dt.getTime();
}

export function canChangeBookingUpTo24HoursBefore(
  dateIso: string,
  startTime: string,
  nowMs = Date.now()
): {
  allowed: boolean;
  hoursUntilStart: number;
  cutoffLabel: string;
  statusText: string;
} {
  const scheduledMs = getSlotScheduledTimestampMs(dateIso, startTime);
  const diffMs = scheduledMs - nowMs;
  const hoursUntilStart = diffMs / (1000 * 60 * 60);
  const allowed = hoursUntilStart >= 24;
  const cutoffDate = new Date(scheduledMs - 24 * 60 * 60 * 1000);
  const cDay = String(cutoffDate.getDate()).padStart(2, '0');
  const cMonth = String(cutoffDate.getMonth() + 1).padStart(2, '0');
  const cYear = cutoffDate.getFullYear();
  const cHour = String(cutoffDate.getHours()).padStart(2, '0');
  const cMin = String(cutoffDate.getMinutes()).padStart(2, '0');
  const cutoffLabel = `${cDay}-${cMonth}-${cYear}, ${cHour}:${cMin}`;
  const statusText = allowed
    ? `Changeable up to 24h before (${cutoffLabel})`
    : hoursUntilStart > 0
      ? `Within 24h of session (${Math.max(0, Math.floor(hoursUntilStart))}h left — 24h notice required)`
      : 'Session time passed';
  return {
    allowed,
    hoursUntilStart,
    cutoffLabel,
    statusText,
  };
}

export const GuidedBookingFlowModal: React.FC<GuidedBookingFlowModalProps> = ({
  isOpen,
  initialStep = 'choice',
  displayMode = 'modal',
  resetToChoiceTrigger = 0,
  onClose,
  bookings,
  bookingsBySlotId,
  currentUserUid,
  currentUserName,
  onConfirmGuidedBooking,
  onRescheduleBooking,
  selectionLockedUntilConsultation = false,
  onRequestBookFreeConsultation,
  onRequestSignIn,
}) => {
  const todayIso = useMemo(() => formatLocalIsoDate(new Date()), []);

  const [step, setStep] = useState<GuidedBookingStep>('choice');
  const [lockedAttemptOptionTitle, setLockedAttemptOptionTitle] = useState<string | null>(null);
  // Active sub-system tab when step === 'both' so the user can switch seamlessly between 1-to-1 and Group inside the popup
  const [bothActiveTab, setBothActiveTab] = useState<'1to1' | 'group'>('1to1');

  const modalBodyScrollRef = useRef<HTMLDivElement | null>(null);
  const topOptionsSectionRef = useRef<HTMLDivElement | null>(null);
  const nextSevenDaysCalendarRef = useRef<HTMLDivElement | null>(null);
  const groupSectionTopRef = useRef<HTMLDivElement | null>(null);
  const combinedBothSectionRef = useRef<HTMLDivElement | null>(null);

  const scrollToElementInView = useCallback(
    (target: HTMLElement | null) => {
      if (!target || typeof window === 'undefined') return;

      const performScroll = () => {
        if (displayMode === 'inline') {
          const isDesktopSticky = window.innerWidth >= 768;
          const headerEl = document.getElementById('site-sticky-header');
          const headerHeight =
            isDesktopSticky && headerEl ? headerEl.getBoundingClientRect().height : 0;
          const elementTop = target.getBoundingClientRect().top + window.scrollY;
          const offsetTop = Math.max(0, elementTop - headerHeight - 16);
          window.scrollTo({
            top: offsetTop,
            behavior: 'smooth',
          });
          return;
        }

        const container = modalBodyScrollRef.current;
        if (!container) return;
        const containerRect = container.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const nextScrollTop = container.scrollTop + (targetRect.top - containerRect.top) - 8;
        container.scrollTo({
          top: Math.max(0, nextScrollTop),
          behavior: 'smooth',
        });
      };

      window.requestAnimationFrame(() => {
        performScroll();
        window.setTimeout(performScroll, 60);
      });
    },
    [displayMode]
  );

  const scrollToNextSevenDaysCalendar = useCallback(() => {
    scrollToElementInView(nextSevenDaysCalendarRef.current);
  }, [scrollToElementInView]);

  const scrollToGroupTopSection = useCallback(() => {
    scrollToElementInView(groupSectionTopRef.current);
  }, [scrollToElementInView]);

  const scrollToBothCombinedTopSection = useCallback(() => {
    scrollToElementInView(combinedBothSectionRef.current);
  }, [scrollToElementInView]);

  // Sync step when modal opens or when Booking Diary tab is clicked — default to 'choice' (no option preselected)
  useEffect(() => {
    if (isOpen) {
      if (selectionLockedUntilConsultation) {
        setStep('choice');
        setSelectedOneToOneOfferId(null);
      } else {
        setStep(initialStep === '1to1' || initialStep === 'group' ? initialStep : 'choice');
        setSelectedOneToOneOfferId(null);
        setLockedAttemptOptionTitle(null);
      }
      setBothActiveTab('1to1');
      setReceiptSummary(null);
    }
  }, [isOpen, initialStep, resetToChoiceTrigger, selectionLockedUntilConsultation]);

  // Admin config for the Main 1-to-1 offering + the 4 scheduled training offerings
  const [oneToOneConfig, setOneToOneConfig] = useState<OneToOneAdminConfigStore>(() =>
    loadOneToOneAdminConfig()
  );

  // Admin 6am–8pm hourly schedule of availability store
  const [hourlyScheduleStore, setHourlyScheduleStore] = useState<OneToOneHourlyScheduleStore>(() =>
    loadOneToOneHourlySchedule()
  );

  // Admin date/period/holiday unavailability blocks
  const [adminUnavailabilityBlocks, setAdminUnavailabilityBlocks] = useState<
    AdminUnavailabilityBlock[]
  >(() => loadAdminUnavailabilityBlocks());

  useEffect(() => {
    const syncCfg = () => setOneToOneConfig(loadOneToOneAdminConfig());
    const syncHourly = () => setHourlyScheduleStore(loadOneToOneHourlySchedule());
    const syncUnavail = () => setAdminUnavailabilityBlocks(loadAdminUnavailabilityBlocks());
    window.addEventListener('collett-1to1-config-updated', syncCfg);
    window.addEventListener(ONE_TO_ONE_HOURLY_SCHEDULE_UPDATED_EVENT, syncHourly);
    window.addEventListener(ADMIN_UNAVAILABILITY_UPDATED_EVENT, syncUnavail);
    return () => {
      window.removeEventListener('collett-1to1-config-updated', syncCfg);
      window.removeEventListener(ONE_TO_ONE_HOURLY_SCHEDULE_UPDATED_EVENT, syncHourly);
      window.removeEventListener(ADMIN_UNAVAILABILITY_UPDATED_EVENT, syncUnavail);
    };
  }, []);

  // Main Offering: Simple 1-to-1 Personal Training (£25/hr · Any day/time dependent on Admin Settings)
  const mainOneToOneOffering: OfferAdminConfigItem = useMemo(() => {
    return oneToOneConfig.offersById[MAIN_ONE_TO_ONE_OFFER_ID] || MAIN_ONE_TO_ONE_OFFER;
  }, [oneToOneConfig]);

  // The other 4 Training Offerings below the main 1-to-1 offering (scheduled 7am–8am & 7pm–8pm on their respective days)
  const fourMainOfferings: OfferAdminConfigItem[] = useMemo(() => {
    return DEFAULT_FOUR_ONE_TO_ONE_OFFERS.map(
      (base) => oneToOneConfig.offersById[base.offerId] || base
    );
  }, [oneToOneConfig]);

  const allAdminOneToOneOfferings: OfferAdminConfigItem[] = useMemo(() => {
    return [mainOneToOneOffering, ...fourMainOfferings];
  }, [mainOneToOneOffering, fourMainOfferings]);

  // =========================================================================
  // 1-TO-1 POPUP STATE: MAIN 1-TO-1 OFFERING + 4 SCHEDULED OFFERINGS BELOW
  // =========================================================================
  // Highlighted specialist offer when clicked below
  const [selectedOneToOneOfferId, setSelectedOneToOneOfferId] = useState<string | null>(null);
  // Week offset (0 = Next 7 Days starting today, 1 = +1 Week, 2 = +2 Weeks, etc.)
  const [oneToOneWeekOffset, setOneToOneWeekOffset] = useState<number>(0);
  // Selected calendar date within the active 7-day window
  const [selectedFeaturedDateIso, setSelectedFeaturedDateIso] = useState<string | null>(null);
  // Show/hide booked/closed slots toggle for cleaner browsing
  const [showUnavailableHourlySlots, setShowUnavailableHourlySlots] = useState<boolean>(true);
  // Selected 1-to-1 slots (supports booking multiple sessions across offers, days, and weeks)
  const [selectedOneToOneSlots, setSelectedOneToOneSlots] = useState<DiarySlot[]>([]);
  // Inline 'Book Additional Sessions' quick-picker drawer state
  const [isAdditionalSessionsPickerOpen, setIsAdditionalSessionsPickerOpen] =
    useState<boolean>(false);
  // Collapsible 'Core Training Schedule' dropdown state (closed by default)
  const [isCoreTrainingScheduleOpen, setIsCoreTrainingScheduleOpen] =
    useState<boolean>(false);

  // =========================================================================
  // ADMIN SCHEDULE OF AVAILABILITY EDITOR STATE (6AM TO 8PM)
  // =========================================================================
  const [isAdminScheduleModalOpen, setIsAdminScheduleModalOpen] = useState<boolean>(false);
  const [adminSelectedOfferId, setAdminSelectedOfferId] = useState<string>(
    MAIN_ONE_TO_ONE_OFFER_ID
  );
  const [adminSelectedDayKey, setAdminSelectedDayKey] = useState<DayOfWeekKey>('mon');
  const [adminSavedBanner, setAdminSavedBanner] = useState<string | null>(null);

  // Inline 'Change Day & Time (Up to 24h Before Scheduled Time)' state
  const [reschedulingTarget, setReschedulingTarget] = useState<{
    kind: 'selected_slot' | 'confirmed_booking';
    slotId: string;
    bookingId?: string;
    offerId: string;
    offerTitle: string;
    currentDateIso: string;
    currentStartTime: string;
    newDateIso: string;
    newStartTime: string;
  } | null>(null);
  const [rescheduleFeedbackBanner, setRescheduleFeedbackBanner] = useState<string | null>(null);
  const [repeatWeeksBanner, setRepeatWeeksBanner] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedOneToOneOfferId(null);
      setOneToOneWeekOffset(0);
      setSelectedFeaturedDateIso(null);
      setIsAdditionalSessionsPickerOpen(false);
      setIsCoreTrainingScheduleOpen(false);
      setReschedulingTarget(null);
      setRescheduleFeedbackBanner(null);
      setRepeatWeeksBanner(null);
    }
  }, [isOpen]);

  // =========================================================================
  // GROUP POPUP STATE (7-DAY CALENDAR BOOKING SYSTEM FOR SCHEDULED GROUP SESSIONS)
  // =========================================================================
  const [groupStartOffsetDays, setGroupStartOffsetDays] = useState<number>(0);
  const [selectedGroupDateIso, setSelectedGroupDateIso] = useState<string | null>(null);
  const [selectedGroupTemplateCode, setSelectedGroupTemplateCode] = useState<string | null>(null);
  const [isAdditionalGroupSessionsPickerOpen, setIsAdditionalGroupSessionsPickerOpen] =
    useState<boolean>(false);
  const [isCoreGroupScheduleOpen, setIsCoreGroupScheduleOpen] = useState<boolean>(false);
  const [groupReschedulingTarget, setGroupReschedulingTarget] = useState<{
    slotId: string;
    offerTitle: string;
    currentDateIso: string;
    currentStartTime: string;
    newDateIso: string;
    newSlotId: string;
  } | null>(null);
  const [isGroupDiaryDropdownOpen, setIsGroupDiaryDropdownOpen] = useState<boolean>(true);
  const [groupDayFilterIso, setGroupDayFilterIso] = useState<string>('all_14_days');
  const [groupCategoryFilter, setGroupCategoryFilter] = useState<'all' | 'raunds_6hr' | 'studio_squad'>('all');
  const [groupSpotsPerSession, setGroupSpotsPerSession] = useState<number>(1);
  const [selectedGroupSlots, setSelectedGroupSlots] = useState<DiarySlot[]>([]);

  // =========================================================================
  // SHARED PAYMENT & CARD DEPOSIT STATE (Minimum 20% Card Deposit Required)
  // =========================================================================
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodChoice>('card_full');
  const [cashDayDepositPercent, setCashDayDepositPercent] = useState<number>(20); // Minimum 20%
  const [clientNameInput, setClientNameInput] = useState<string>(currentUserName || '');
  const [cardNumber, setCardNumber] = useState<string>('4532 •••• •••• 8891');
  const [cardExpiry, setCardExpiry] = useState<string>('09/28');
  const [cardCvc, setCardCvc] = useState<string>('842');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [receiptSummary, setReceiptSummary] = useState<{
    mode: '1to1' | 'group' | 'both';
    bookingRef: string;
    clientName: string;
    slots: DiarySlot[];
    oneToOneCount: number;
    groupCount: number;
    spotsPerSession: number;
    paymentMethod: PaymentMethodChoice;
    depositPercentage: number;
    rawSubtotalPence: number;
    discountSavedPence: number;
    totalAfterDiscountPence: number;
    cardChargedNowPence: number;
    cashDueOnDayPence: number;
    discountTierLabel: string;
  } | null>(null);

  useEffect(() => {
    if (currentUserName && !clientNameInput) {
      setClientNameInput(currentUserName);
    }
  }, [currentUserName, clientNameInput]);

  // Scroll behavior when opening or switching modes:
  // - If step === '1to1': scroll to 'Next 7 Days Calendar · Select Any Date to Book 1-to-1 Personal Training'
  // - If step === 'group': scroll to the top of the Group Booking option
  // - If step === 'both': scroll to the top of the 'Combined Popup Booking System · Switch Between 1-to-1 & Group' section
  useEffect(() => {
    if (!isOpen || receiptSummary) return;
    if (step === '1to1') {
      scrollToNextSevenDaysCalendar();
    } else if (step === 'group') {
      scrollToGroupTopSection();
    } else if (step === 'both') {
      scrollToBothCombinedTopSection();
    }
  }, [
    isOpen,
    step,
    receiptSummary,
    scrollToNextSevenDaysCalendar,
    scrollToGroupTopSection,
    scrollToBothCombinedTopSection,
  ]);

  const activeOneToOneOffer = useMemo<OfferAdminConfigItem | null>(
    () =>
      selectedOneToOneOfferId
        ? allAdminOneToOneOfferings.find((o) => o.offerId === selectedOneToOneOfferId) ||
          mainOneToOneOffering
        : mainOneToOneOffering,
    [allAdminOneToOneOfferings, selectedOneToOneOfferId, mainOneToOneOffering]
  );

  // =========================================================================
  // BUILD 8-WEEK HORIZON (56 DAYS) OF 1-TO-1 AVAILABILITY (6AM TO 8PM)
  // INCLUDES MAIN 1-TO-1 PERSONAL TRAINING (ANY DAY/TIME DEPENDENT ON ADMIN)
  // + THE 4 SCHEDULED SPECIALIST OFFERINGS (7AM-8AM & 7PM-8PM ON THEIR DAY)
  // =========================================================================
  const oneToOneHorizonDays = useMemo(() => {
    type MaterializedOfferAvailability = {
      offer: OfferAdminConfigItem;
      enabledOnDay: boolean;
      activeStartHour: string;
      activeEndHour: string;
      slots: (DiarySlot & {
        amPmLabel: string;
        windowLabel: string;
        isAlreadyTaken: boolean;
        isClosedByAdmin: boolean;
        adminSlotStatus: HourlySlotAdminStatus;
        specialistOfferAtHourTitle?: string;
        takenByLabel?: string;
      })[];
      openCount: number;
      bookedCount: number;
    };

    const days: {
      dayOffset: number;
      weekNumber: number;
      dateIso: string;
      readableLabel: string;
      fullHeader: string;
      dayKey: DayOfWeekKey;
      dayNameFull: string;
      dayNameShort: string;
      mainOneToOneAvailability: MaterializedOfferAvailability;
      offersAvailability: MaterializedOfferAvailability[];
      allOffersAvailability: MaterializedOfferAvailability[];
      totalOpenAcrossOffers: number;
      totalBookedAcrossOffers: number;
    }[] = [];

    for (let d = 0; d < 84; d++) {
      const dateIso = stepIsoDate(todayIso, d);
      const cleanDate = dateIso.replace(/-/g, '');
      const monIdx = getMondayZeroBasedIndex(dateIso);
      const dayMeta = DAYS_OF_WEEK_META[monIdx] || DAYS_OF_WEEK_META[0];
      const dayKey = dayMeta.key;

      // First materialize the 4 scheduled Introduction offerings so we know which hour (11:00am)
      // has a scheduled specialist training offering on this day
      const specialistByHour: Record<string, OfferAdminConfigItem> = {};

      const offersAvailability: MaterializedOfferAvailability[] = fourMainOfferings.map((offer) => {
        const offerSchedByDay = hourlyScheduleStore.scheduleByOfferId[offer.offerId];
        const daySched = offerSchedByDay?.[dayKey] || {
          enabled: false,
          startHour: '11:00',
          endHour: '11:00',
          slotsByHour: {},
        };

        const slotsForOfferOnDay: MaterializedOfferAvailability['slots'] = [];

        if (daySched.enabled) {
          ALL_HOURLY_SLOTS_6AM_TO_8PM.forEach((hourStr) => {
            if (hourStr < daySched.startHour || hourStr > daySched.endHour) {
              return;
            }
            const rawAdminStatus: HourlySlotAdminStatus =
              daySched.slotsByHour[hourStr] ||
              (hourStr === '11:00' ? 'open' : 'closed');

            // Only include active scheduled hours for the 4 specialist offerings (11:00am)
            if (rawAdminStatus === 'closed') {
              return;
            }

            specialistByHour[hourStr] = offer;

            const cleanTime = hourStr.replace(':', '');
            const slotId = `pt_1to1_hr_${offer.offerId}_${cleanDate}_${cleanTime}`;
            const mainSlotId = `pt_1to1_hr_${MAIN_ONE_TO_ONE_OFFER_ID}_${cleanDate}_${cleanTime}`;
            const slotStartMin =
              parseInt(hourStr.split(':')[0] || '0', 10) * 60 +
              parseInt(hourStr.split(':')[1] || '0', 10);
            const slotEndMin = slotStartMin + 60;

            const overlappingDayBookings = bookings.filter((b) => {
              if (b.status !== 'confirmed' || b.dateIso !== dateIso) return false;
              if (b.slotId === slotId || b.slotId === mainSlotId) return true;
              if (!b.slotId.startsWith('pt_intro6_') && !b.offerTitle.includes('1½')) {
                return false;
              }
              const [bh, bm] = (b.startTime || '09:00').split(':').map((n) => parseInt(n, 10));
              const bStart = (Number.isNaN(bh) ? 9 : bh) * 60 + (Number.isNaN(bm) ? 0 : bm);
              const bDur =
                b.offerTitle.includes('1½') || b.offerTitle.includes('90')
                  ? 90
                  : b.offerTitle.includes('30')
                    ? 30
                    : 60;
              const bEnd = bStart + bDur;
              return slotStartMin < bEnd && slotEndMin > bStart;
            });

            const existingBookings = Array.from(
              new Map(
                [
                  ...(bookingsBySlotId[slotId] || []),
                  ...(bookingsBySlotId[mainSlotId] || []),
                  ...overlappingDayBookings,
                ]
                  .filter((b) => b.status === 'confirmed')
                  .map((b) => [b.id, b])
              ).values()
            );
            const existingBookedSpots = existingBookings.reduce(
              (sum, b) => sum + b.spotsBooked,
              0
            );
            const bookedMemberName = existingBookings[0]?.userName;

            const unavailCheck = isDateAndHourBlockedByAdminUnavailability(
              dateIso,
              hourStr,
              adminUnavailabilityBlocks
            );

            const materialized = materializeHourlyOneToOneSlot(
              offer,
              dateIso,
              hourStr,
              unavailCheck.blocked ? 'closed' : rawAdminStatus,
              existingBookedSpots
            );

            const maxCap = Math.max(1, materialized.maxCapacity || 5);
            const effectiveStatus: HourlySlotAdminStatus = unavailCheck.blocked
              ? 'closed'
              : existingBookedSpots >= maxCap
                ? 'booked'
                : rawAdminStatus;

            const takenByLabel = unavailCheck.blocked
              ? `Unavailable (${unavailCheck.reason || 'Studio Closed'})`
              : effectiveStatus === 'booked'
                ? existingBookedSpots >= maxCap
                  ? `Booked (${maxCap}/${maxCap} Full)`
                  : bookedMemberName
                    ? `Booked (${bookedMemberName})`
                    : 'Already Booked'
                : existingBookedSpots > 0
                  ? `${maxCap - existingBookedSpots} of ${maxCap} spots left (Max ${maxCap} people)`
                  : `Maximum of ${maxCap} people`;

            slotsForOfferOnDay.push({
              ...materialized,
              windowLabel: formatHourWindowAmPm(hourStr),
              adminSlotStatus: effectiveStatus,
              takenByLabel,
            });
          });
        }

        const openCount = slotsForOfferOnDay.filter(
          (s) => s.adminSlotStatus === 'open'
        ).length;
        const bookedCount = slotsForOfferOnDay.filter(
          (s) => s.adminSlotStatus === 'booked'
        ).length;

        return {
          offer,
          enabledOnDay: daySched.enabled && slotsForOfferOnDay.length > 0,
          activeStartHour: daySched.startHour,
          activeEndHour: daySched.endHour,
          slots: slotsForOfferOnDay,
          openCount,
          bookedCount,
        };
      });

      // Next materialize the Main Offering: Simple 1-to-1 Personal Training
      const mainDaySched = hourlyScheduleStore.scheduleByOfferId[MAIN_ONE_TO_ONE_OFFER_ID]?.[
        dayKey
      ] || {
        enabled: true,
        startHour: '06:00',
        endHour: '20:00',
        slotsByHour: {},
      };

      const mainSlotsForDay: MaterializedOfferAvailability['slots'] = [];
      if (mainDaySched.enabled) {
        ALL_HOURLY_SLOTS_6AM_TO_8PM.forEach((hourStr) => {
          if (hourStr < mainDaySched.startHour || hourStr > mainDaySched.endHour) {
            return;
          }
          const rawAdminStatus: HourlySlotAdminStatus =
            mainDaySched.slotsByHour[hourStr] || 'open';

          const cleanTime = hourStr.replace(':', '');
          const slotId = `pt_1to1_hr_${MAIN_ONE_TO_ONE_OFFER_ID}_${cleanDate}_${cleanTime}`;
          const specialistAtHour = specialistByHour[hourStr];
          const specialistSlotId = specialistAtHour
            ? `pt_1to1_hr_${specialistAtHour.offerId}_${cleanDate}_${cleanTime}`
            : null;

          const slotStartMin =
            parseInt(hourStr.split(':')[0] || '0', 10) * 60 +
            parseInt(hourStr.split(':')[1] || '0', 10);
          const slotEndMin = slotStartMin + 60;

          const overlappingDayBookings = bookings.filter((b) => {
            if (b.status !== 'confirmed' || b.dateIso !== dateIso) return false;
            if (
              b.slotId === slotId ||
              (specialistSlotId && b.slotId === specialistSlotId)
            ) {
              return true;
            }
            if (!b.slotId.startsWith('pt_intro6_') && !b.offerTitle.includes('1½')) {
              return false;
            }
            const [bh, bm] = (b.startTime || '09:00').split(':').map((n) => parseInt(n, 10));
            const bStart = (Number.isNaN(bh) ? 9 : bh) * 60 + (Number.isNaN(bm) ? 0 : bm);
            const bDur =
              b.offerTitle.includes('1½') || b.offerTitle.includes('90')
                ? 90
                : b.offerTitle.includes('30')
                  ? 30
                  : 60;
            const bEnd = bStart + bDur;
            return slotStartMin < bEnd && slotEndMin > bStart;
          });

          const existingBookings = Array.from(
            new Map(
              [
                ...(bookingsBySlotId[slotId] || []),
                ...(specialistSlotId ? bookingsBySlotId[specialistSlotId] || [] : []),
                ...overlappingDayBookings,
              ]
                .filter((b) => b.status === 'confirmed')
                .map((b) => [b.id, b])
            ).values()
          );

          const existingBookedSpots = existingBookings.reduce(
            (sum, b) => sum + b.spotsBooked,
            0
          );
          const bookedMemberName = existingBookings[0]?.userName;

          const unavailCheck = isDateAndHourBlockedByAdminUnavailability(
            dateIso,
            hourStr,
            adminUnavailabilityBlocks
          );

          const materialized = materializeHourlyOneToOneSlot(
            mainOneToOneOffering,
            dateIso,
            hourStr,
            unavailCheck.blocked ? 'closed' : rawAdminStatus,
            existingBookedSpots
          );

          const effectiveStatus: HourlySlotAdminStatus = unavailCheck.blocked
            ? 'closed'
            : existingBookedSpots >= 1
              ? 'booked'
              : rawAdminStatus;

          const takenByLabel = unavailCheck.blocked
            ? `Unavailable (${unavailCheck.reason || 'Studio Closed'})`
            : effectiveStatus === 'booked'
              ? bookedMemberName
                ? `Booked (${bookedMemberName})`
                : 'Already Booked'
              : effectiveStatus === 'closed'
                ? specialistAtHour
                  ? `Scheduled: ${specialistAtHour.title.replace(/\s*\([^)]*\)/g, '')}`
                  : 'Closed'
                : undefined;

          mainSlotsForDay.push({
            ...materialized,
            windowLabel: formatHourWindowAmPm(hourStr),
            adminSlotStatus: effectiveStatus,
            specialistOfferAtHourTitle: specialistAtHour?.title,
            takenByLabel,
          });
        });
      }

      const mainOpenCount = mainSlotsForDay.filter(
        (s) => s.adminSlotStatus === 'open'
      ).length;
      const mainBookedCount = mainSlotsForDay.filter(
        (s) => s.adminSlotStatus === 'booked'
      ).length;

      const mainOneToOneAvailability: MaterializedOfferAvailability = {
        offer: mainOneToOneOffering,
        enabledOnDay: mainDaySched.enabled,
        activeStartHour: mainDaySched.startHour,
        activeEndHour: mainDaySched.endHour,
        slots: mainSlotsForDay,
        openCount: mainOpenCount,
        bookedCount: mainBookedCount,
      };

      const specialistOpenCount = offersAvailability.reduce(
        (sum, oa) => sum + oa.openCount,
        0
      );
      const specialistBookedCount = offersAvailability.reduce(
        (sum, oa) => sum + oa.bookedCount,
        0
      );

      days.push({
        dayOffset: d,
        weekNumber: Math.floor(d / 7) + 1,
        dateIso,
        readableLabel: formatReadableDayLabel(dateIso),
        fullHeader: formatFullDayHeader(dateIso),
        dayKey,
        dayNameFull: dayMeta.fullLabel,
        dayNameShort: dayMeta.shortLabel,
        mainOneToOneAvailability,
        offersAvailability,
        allOffersAvailability: [mainOneToOneAvailability, ...offersAvailability],
        totalOpenAcrossOffers: mainOpenCount + specialistOpenCount,
        totalBookedAcrossOffers: mainBookedCount + specialistBookedCount,
      });
    }

    return days;
  }, [
    todayIso,
    mainOneToOneOffering,
    fourMainOfferings,
    hourlyScheduleStore,
    adminUnavailabilityBlocks,
    bookingsBySlotId,
    bookings,
  ]);

  // The Next 7 Days for the currently active week offset (oneToOneWeekOffset * 7 .. + 7)
  const visibleSevenDays = useMemo(() => {
    const startIdx = oneToOneWeekOffset * 7;
    return oneToOneHorizonDays.slice(startIdx, startIdx + 7);
  }, [oneToOneHorizonDays, oneToOneWeekOffset]);

  // Always resolve a single selected calendar day — opens on the NEXT available date after today by default (not on today's date)
  const activeSelectedOneToOneDay = useMemo(() => {
    if (selectedFeaturedDateIso) {
      const matchInVisible = visibleSevenDays.find((d) => d.dateIso === selectedFeaturedDateIso);
      if (matchInVisible) return matchInVisible;
      const matchInHorizon = oneToOneHorizonDays.find(
        (d) => d.dateIso === selectedFeaturedDateIso
      );
      if (matchInHorizon) return matchInHorizon;
    }
    return (
      visibleSevenDays.find((d) => d.dateIso > todayIso && d.totalOpenAcrossOffers > 0) ||
      oneToOneHorizonDays.find((d) => d.dateIso > todayIso && d.totalOpenAcrossOffers > 0) ||
      visibleSevenDays.find((d) => d.dateIso > todayIso) ||
      visibleSevenDays[0] ||
      oneToOneHorizonDays[0] ||
      null
    );
  }, [selectedFeaturedDateIso, visibleSevenDays, oneToOneHorizonDays, todayIso]);

  // When a user clicks one of the 4 Training Offers below, move the calendar day to the next available day that training offer is available
  const handleSelectTrainingOfferAndMoveToNextDay = (offerId: string) => {
    setValidationError(null);
    const availableDaysForOffer = oneToOneHorizonDays.filter((day) => {
      if (day.dateIso <= todayIso) return false;
      const oa = day.allOffersAvailability.find((item) => item.offer.offerId === offerId);
      return Boolean(oa && oa.enabledOnDay && oa.openCount > 0);
    });

    if (availableDaysForOffer.length === 0) {
      setSelectedOneToOneOfferId(offerId);
      return;
    }

    const currentDateIso = activeSelectedOneToOneDay?.dateIso || todayIso;
    const isAlreadyViewingThisOfferOnAvailableDay =
      selectedOneToOneOfferId === offerId &&
      availableDaysForOffer.some((d) => d.dateIso === currentDateIso);

    let targetDay = availableDaysForOffer[0];
    if (isAlreadyViewingThisOfferOnAvailableDay) {
      // Advance to the next available day after the currently selected date (or wrap around to the first)
      const nextAfterCurrent = availableDaysForOffer.find((d) => d.dateIso > currentDateIso);
      targetDay = nextAfterCurrent || availableDaysForOffer[0];
    } else {
      // Pick the first upcoming available day from today onwards
      const firstFromToday = availableDaysForOffer.find((d) => d.dateIso >= todayIso);
      targetDay = firstFromToday || availableDaysForOffer[0];
    }

    const newWeekOffset = Math.floor(targetDay.dayOffset / 7);
    setOneToOneWeekOffset(newWeekOffset);
    setSelectedFeaturedDateIso(targetDay.dateIso);
    setSelectedOneToOneOfferId(offerId);
  };

  // =========================================================================
  // ADMIN SCHEDULE OF AVAILABILITY HANDLERS (6AM TO 8PM)
  // =========================================================================
  const currentAdminOfferDaySchedule = useMemo(() => {
    return (
      hourlyScheduleStore.scheduleByOfferId[adminSelectedOfferId]?.[adminSelectedDayKey] || {
        enabled: true,
        startHour: '06:00',
        endHour: '20:00',
        slotsByHour: {},
      }
    );
  }, [hourlyScheduleStore, adminSelectedOfferId, adminSelectedDayKey]);

  const updateAdminOfferDaySchedule = (
    offerId: string,
    dayKey: DayOfWeekKey,
    updater: (prev: {
      enabled: boolean;
      startHour: string;
      endHour: string;
      slotsByHour: Record<string, HourlySlotAdminStatus>;
    }) => {
      enabled: boolean;
      startHour: string;
      endHour: string;
      slotsByHour: Record<string, HourlySlotAdminStatus>;
    }
  ) => {
    setHourlyScheduleStore((prevStore) => {
      const prevOfferSched =
        prevStore.scheduleByOfferId[offerId] || ({} as Record<DayOfWeekKey, any>);
      const prevDaySched = prevOfferSched[dayKey] || {
        enabled: true,
        startHour: '06:00',
        endHour: '20:00',
        slotsByHour: {},
      };
      const updatedDaySched = updater({
        enabled: prevDaySched.enabled,
        startHour: prevDaySched.startHour,
        endHour: prevDaySched.endHour,
        slotsByHour: { ...prevDaySched.slotsByHour },
      });

      const nextStore: OneToOneHourlyScheduleStore = {
        ...prevStore,
        updatedAtIso: new Date().toISOString(),
        scheduleByOfferId: {
          ...prevStore.scheduleByOfferId,
          [offerId]: {
            ...prevOfferSched,
            [dayKey]: updatedDaySched,
          },
        },
      };
      saveOneToOneHourlySchedule(nextStore);
      return nextStore;
    });
    setAdminSavedBanner('Schedule updated & saved for all clients');
    setTimeout(() => setAdminSavedBanner(null), 2500);
  };

  const handleCycleAdminHourStatus = (hourStr: string) => {
    updateAdminOfferDaySchedule(adminSelectedOfferId, adminSelectedDayKey, (prev) => {
      const current: HourlySlotAdminStatus = prev.slotsByHour[hourStr] || 'open';
      const next: HourlySlotAdminStatus =
        current === 'open' ? 'booked' : current === 'booked' ? 'closed' : 'open';
      return {
        ...prev,
        slotsByHour: {
          ...prev.slotsByHour,
          [hourStr]: next,
        },
      };
    });
  };

  const handleBulkSetAdminDayHours = (status: HourlySlotAdminStatus) => {
    updateAdminOfferDaySchedule(adminSelectedOfferId, adminSelectedDayKey, (prev) => {
      const nextMap: Record<string, HourlySlotAdminStatus> = {};
      ALL_HOURLY_SLOTS_6AM_TO_8PM.forEach((h) => {
        nextMap[h] = status;
      });
      return {
        ...prev,
        enabled: true,
        slotsByHour: nextMap,
      };
    });
  };

  const handleResetAdminScheduleDefaults = () => {
    const reset = resetOneToOneHourlyScheduleToDefaults();
    setHourlyScheduleStore(reset);
    setAdminSavedBanner('Default 6am–8pm schedule restored');
    setTimeout(() => setAdminSavedBanner(null), 2500);
  };

  // Generate Group slots across an 84-day (12-week) horizon starting from todayIso for the 7-day calendar booking system
  const groupHorizonDays = useMemo(() => {
    const days: {
      dayOffset: number;
      dateIso: string;
      dayKey: DayOfWeekKey;
      dayIndex: number;
      dayNameFull: string;
      dayNameShort: string;
      readableLabel: string;
      fullHeader: string;
      slots: (DiarySlot & {
        templateCode: string;
        subtitle: string;
        groupKind: 'raunds_6hr' | 'studio_squad';
        windowLabel: string;
      })[];
      openCount: number;
    }[] = [];

    for (let d = 0; d < 84; d++) {
      const dateIso = stepIsoDate(todayIso, d);
      const cleanDate = dateIso.replace(/-/g, '');
      const monIdx = getMondayZeroBasedIndex(dateIso);
      const dayMeta = DAYS_OF_WEEK_META[monIdx] || DAYS_OF_WEEK_META[0];

      const matchingTemplates = SCHEDULED_GROUP_TEMPLATES.filter((t) => t.dayIndex === monIdx);
      const daySlots: (DiarySlot & {
        templateCode: string;
        subtitle: string;
        groupKind: 'raunds_6hr' | 'studio_squad';
        windowLabel: string;
      })[] = [];

      matchingTemplates.forEach((tmpl) => {
        if (groupCategoryFilter !== 'all' && tmpl.groupKind !== groupCategoryFilter) {
          return;
        }
        const slotId = `raunds_${tmpl.code}_${cleanDate}`;
        const existingBookings = (bookingsBySlotId[slotId] || []).filter(
          (b) => b.status === 'confirmed'
        );
        const bookedSpots = existingBookings.reduce((sum, b) => sum + b.spotsBooked, 0);
        const unavailCheck = isDateAndHourBlockedByAdminUnavailability(
          dateIso,
          tmpl.startTime,
          adminUnavailabilityBlocks
        );
        const totalBooked = unavailCheck.blocked
          ? tmpl.maxCapacity
          : Math.min(tmpl.maxCapacity, tmpl.defaultBooked + bookedSpots);
        const isFull = unavailCheck.blocked || totalBooked >= tmpl.maxCapacity;
        const timeRange = formatSlotTimeFromAndTill(tmpl.startTime, tmpl.durationMinutes);

        daySlots.push({
          id: slotId,
          offerId: 'raunds_weekly_group_6gbp',
          offerTitle: tmpl.title,
          category: tmpl.category,
          dateIso,
          startTime: tmpl.startTime,
          durationMinutes: tmpl.durationMinutes,
          pricePence: tmpl.pricePence,
          maxCapacity: tmpl.maxCapacity,
          bookedCount: totalBooked,
          location: tmpl.location,
          status: unavailCheck.blocked ? 'cancelled' : isFull ? 'full' : 'open',
          authorId: 'collett_trainer',
          templateCode: tmpl.code,
          subtitle: unavailCheck.blocked
            ? `Unavailable (${unavailCheck.reason || 'Studio Closed'})`
            : tmpl.subtitle,
          groupKind: tmpl.groupKind,
          windowLabel: `From ${timeRange.fromLabel} till ${timeRange.tillLabel}`,
        });
      });

      const openCount = daySlots.filter(
        (s) => s.status === 'open' && s.bookedCount < s.maxCapacity
      ).length;

      days.push({
        dayOffset: d,
        dateIso,
        dayKey: dayMeta.key,
        dayIndex: monIdx,
        dayNameFull: dayMeta.fullLabel,
        dayNameShort: dayMeta.shortLabel,
        readableLabel: formatReadableDayLabel(dateIso),
        fullHeader: formatFullDayHeader(dateIso),
        slots: daySlots,
        openCount,
      });
    }
    return days;
  }, [todayIso, groupCategoryFilter, bookingsBySlotId, adminUnavailabilityBlocks]);

  const groupHorizonSlots = useMemo(
    () => groupHorizonDays.slice(groupStartOffsetDays, groupStartOffsetDays + 42).flatMap((d) => d.slots),
    [groupHorizonDays, groupStartOffsetDays]
  );

  const groupWeekOffset = Math.floor(groupStartOffsetDays / 7);

  // Visible 7-day slice for the Group Booking 7-day calendar strip
  const visibleSevenGroupDays = useMemo(() => {
    const startIdx = groupWeekOffset * 7;
    return groupHorizonDays.slice(startIdx, startIdx + 7);
  }, [groupHorizonDays, groupWeekOffset]);

  // Currently selected date in the Group Booking 7-day calendar
  const activeSelectedGroupDay = useMemo(() => {
    if (selectedGroupDateIso) {
      const matchInVisible = visibleSevenGroupDays.find(
        (d) => d.dateIso === selectedGroupDateIso
      );
      if (matchInVisible) return matchInVisible;
    }
    const firstWithOpen = visibleSevenGroupDays.find((d) => d.openCount > 0);
    return firstWithOpen || visibleSevenGroupDays[0] || null;
  }, [visibleSevenGroupDays, selectedGroupDateIso]);

  const groupTwoWeekDays = useMemo(() => {
    return groupHorizonDays
      .slice(groupStartOffsetDays, groupStartOffsetDays + 14)
      .filter((d) => d.slots.length > 0)
      .map((d, idx) => ({
        dateIso: d.dateIso,
        readableLabel: d.readableLabel,
        fullHeader: d.fullHeader,
        weekNumber: (idx < 7 ? 1 : 2) as 1 | 2,
        slots: d.slots,
        openCount: d.openCount,
      }));
  }, [groupHorizonDays, groupStartOffsetDays]);

  // Toggle a 1-to-1 slot selection
  const handleToggleOneToOneSlot = (slot: DiarySlot) => {
    setValidationError(null);
    setSelectedOneToOneSlots((prev) => {
      const exists = prev.some((s) => s.id === slot.id);
      if (exists) {
        return prev.filter((s) => s.id !== slot.id);
      }
      return [...prev, slot].sort((a, b) =>
        `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`)
      );
    });
  };

  // Repeat a specific offer + weekday + hour across 5 weeks so the client gets the 10% volume discount
  const handleRepeatOfferTimeslotAcrossWeeks = (
    offerId: string,
    dayKey: DayOfWeekKey,
    startTime: string,
    fromDateIso: string,
    weeksCount = 5
  ) => {
    setValidationError(null);
    const matchingAvailableSlots: DiarySlot[] = [];

    for (const dayObj of oneToOneHorizonDays) {
      if (dayObj.dateIso < fromDateIso) continue;
      if (dayObj.dayKey !== dayKey) continue;
      if (matchingAvailableSlots.length >= weeksCount) break;

      const offerBlock = dayObj.allOffersAvailability.find(
        (oa) => oa.offer.offerId === offerId
      );
      const slotMatch = offerBlock?.slots.find(
        (s) => s.startTime === startTime && s.adminSlotStatus === 'open' && !s.isAlreadyTaken
      );
      if (slotMatch) {
        matchingAvailableSlots.push(slotMatch);
      }
    }

    if (matchingAvailableSlots.length === 0) return;

    setSelectedOneToOneSlots((prev) => {
      const mapById = new Map<string, DiarySlot>();
      prev.forEach((s) => mapById.set(s.id, s));
      matchingAvailableSlots.forEach((s) => mapById.set(s.id, s));
      return Array.from(mapById.values()).sort((a, b) =>
        `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`)
      );
    });

    const dayMeta = DAYS_OF_WEEK_META.find((m) => m.key === dayKey);
    const dayLabel = dayMeta ? `${dayMeta.fullLabel}s` : 'weekly sessions';
    setRepeatWeeksBanner(
      `✓ Booked in for ${matchingAvailableSlots.length} weeks of personal 1-to-1 sessions (${dayLabel} at ${formatHourSlotAmPm(
        startTime
      )}) — 10% Volume Discount applied! You can change any session's day and time up to 24 hours before the scheduled time.`
    );
  };

  // Open the inline Change Day & Time rescheduler for a selected slot (up to 24 hours before scheduled time)
  const handleStartChangeSelectedSlot = (slot: DiarySlot) => {
    setValidationError(null);
    setRescheduleFeedbackBanner(null);
    const eligibility = canChangeBookingUpTo24HoursBefore(slot.dateIso, slot.startTime);
    if (!eligibility.allowed) {
      setValidationError(
        `Day & time changes must be made at least 24 hours before the scheduled time (${formatReadableDayLabel(
          slot.dateIso
        )} at ${formatHourSlotAmPm(slot.startTime)}).`
      );
      return;
    }

    // Default to the current date or next open date in the horizon
    const defaultDay =
      oneToOneHorizonDays.find(
        (d) =>
          d.dateIso >= slot.dateIso &&
          d.mainOneToOneAvailability.slots.some(
            (s) =>
              s.adminSlotStatus === 'open' &&
              !s.isAlreadyTaken &&
              canChangeBookingUpTo24HoursBefore(s.dateIso, s.startTime).allowed
          )
      ) || oneToOneHorizonDays[0];

    const defaultHourSlot =
      defaultDay?.mainOneToOneAvailability.slots.find(
        (s) =>
          s.adminSlotStatus === 'open' &&
          !s.isAlreadyTaken &&
          s.id !== slot.id &&
          canChangeBookingUpTo24HoursBefore(s.dateIso, s.startTime).allowed
      ) || defaultDay?.mainOneToOneAvailability.slots[0];

    setReschedulingTarget({
      kind: 'selected_slot',
      slotId: slot.id,
      offerId: slot.offerId || MAIN_ONE_TO_ONE_OFFER_ID,
      offerTitle: slot.offerTitle,
      currentDateIso: slot.dateIso,
      currentStartTime: slot.startTime,
      newDateIso: defaultDay?.dateIso || slot.dateIso,
      newStartTime: defaultHourSlot?.startTime || slot.startTime,
    });
  };

  // Open the inline Change Day & Time rescheduler for a confirmed booking (up to 24 hours before scheduled time)
  const handleStartChangeConfirmedBooking = (booking: Booking) => {
    setValidationError(null);
    setRescheduleFeedbackBanner(null);
    const eligibility = canChangeBookingUpTo24HoursBefore(booking.dateIso, booking.startTime);
    if (!eligibility.allowed) {
      setValidationError(
        `Day & time changes must be made at least 24 hours before the scheduled session (${formatReadableDayLabel(
          booking.dateIso
        )} at ${formatHourSlotAmPm(booking.startTime)}).`
      );
      return;
    }

    const defaultDay =
      oneToOneHorizonDays.find(
        (d) =>
          d.dateIso >= booking.dateIso &&
          d.mainOneToOneAvailability.slots.some(
            (s) =>
              s.adminSlotStatus === 'open' &&
              !s.isAlreadyTaken &&
              canChangeBookingUpTo24HoursBefore(s.dateIso, s.startTime).allowed
          )
      ) || oneToOneHorizonDays[0];

    const defaultHourSlot =
      defaultDay?.mainOneToOneAvailability.slots.find(
        (s) =>
          s.adminSlotStatus === 'open' &&
          !s.isAlreadyTaken &&
          canChangeBookingUpTo24HoursBefore(s.dateIso, s.startTime).allowed
      ) || defaultDay?.mainOneToOneAvailability.slots[0];

    setReschedulingTarget({
      kind: 'confirmed_booking',
      slotId: booking.slotId,
      bookingId: booking.id,
      offerId: MAIN_ONE_TO_ONE_OFFER_ID,
      offerTitle: booking.offerTitle,
      currentDateIso: booking.dateIso,
      currentStartTime: booking.startTime,
      newDateIso: defaultDay?.dateIso || booking.dateIso,
      newStartTime: defaultHourSlot?.startTime || booking.startTime,
    });
  };

  const handleConfirmDayTimeChange = async () => {
    if (!reschedulingTarget) return;
    setValidationError(null);

    const currentEligibility = canChangeBookingUpTo24HoursBefore(
      reschedulingTarget.currentDateIso,
      reschedulingTarget.currentStartTime
    );
    if (!currentEligibility.allowed) {
      setValidationError(
        'Cannot change this session because it is within 24 hours of the scheduled start time.'
      );
      return;
    }

    const targetDayObj = oneToOneHorizonDays.find(
      (d) => d.dateIso === reschedulingTarget.newDateIso
    );
    if (!targetDayObj) {
      setValidationError('Please select a valid date from the schedule.');
      return;
    }

    const offerAvail =
      targetDayObj.allOffersAvailability.find(
        (oa) => oa.offer.offerId === reschedulingTarget.offerId
      ) || targetDayObj.mainOneToOneAvailability;

    const replacementSlot =
      offerAvail.slots.find(
        (s) =>
          s.startTime === reschedulingTarget.newStartTime &&
          s.adminSlotStatus === 'open' &&
          !s.isAlreadyTaken
      ) ||
      targetDayObj.mainOneToOneAvailability.slots.find(
        (s) =>
          s.startTime === reschedulingTarget.newStartTime &&
          s.adminSlotStatus === 'open' &&
          !s.isAlreadyTaken
      );

    if (!replacementSlot) {
      setValidationError('Please choose an open hourly time slot for your new date.');
      return;
    }

    if (reschedulingTarget.kind === 'selected_slot') {
      setSelectedOneToOneSlots((prev) => {
        const filtered = prev.filter(
          (s) => s.id !== reschedulingTarget.slotId && s.id !== replacementSlot.id
        );
        return [...filtered, replacementSlot].sort((a, b) =>
          `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`)
        );
      });
      setRescheduleFeedbackBanner(
        `✓ Changed session from ${formatReadableDayLabel(
          reschedulingTarget.currentDateIso
        )} (${formatHourSlotAmPm(reschedulingTarget.currentStartTime)}) to ${formatReadableDayLabel(
          replacementSlot.dateIso
        )} (${formatHourSlotAmPm(replacementSlot.startTime)}).`
      );
      setReschedulingTarget(null);
      return;
    }

    // Confirmed booking reschedule
    const matchingBooking = bookings.find(
      (b) =>
        (reschedulingTarget.bookingId && b.id === reschedulingTarget.bookingId) ||
        (b.status === 'confirmed' &&
          b.dateIso === reschedulingTarget.currentDateIso &&
          b.startTime === reschedulingTarget.currentStartTime)
    );

    if (matchingBooking && onRescheduleBooking) {
      await onRescheduleBooking(
        matchingBooking,
        replacementSlot.dateIso,
        replacementSlot.startTime,
        replacementSlot
      );
    }

    if (receiptSummary) {
      setReceiptSummary((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          slots: prev.slots.map((s) =>
            s.id === reschedulingTarget.slotId ||
            (s.dateIso === reschedulingTarget.currentDateIso &&
              s.startTime === reschedulingTarget.currentStartTime)
              ? replacementSlot
              : s
          ),
        };
      });
    }

    setRescheduleFeedbackBanner(
      `✓ Rescheduled booking from ${formatReadableDayLabel(
        reschedulingTarget.currentDateIso
      )} (${formatHourSlotAmPm(reschedulingTarget.currentStartTime)}) to ${formatReadableDayLabel(
        replacementSlot.dateIso
      )} (${formatHourSlotAmPm(replacementSlot.startTime)}) (more than 24h before scheduled time).`
    );
    setReschedulingTarget(null);
  };

  // Auto-fill 1-to-1 slots to targetCount (5 or 10) across upcoming days for volume discount
  const handleAutoSelectOneToOneTargetCount = (targetCount: 5 | 10) => {
    setValidationError(null);
    const currentTotal =
      step === 'both'
        ? selectedOneToOneSlots.length + selectedGroupSlots.length
        : selectedOneToOneSlots.length;
    const needed = Math.max(0, targetCount - currentTotal);
    if (needed === 0) return;

    const preferredOfferId =
      selectedOneToOneSlots[0]?.offerId ||
      MAIN_ONE_TO_ONE_OFFER_ID;

    setSelectedOneToOneSlots((prev) => {
      const targetForOneToOne = prev.length + needed;
      const existingIds = new Set(prev.map((s) => s.id));
      const startDayIdx = oneToOneWeekOffset * 7;
      const relevantDays = oneToOneHorizonDays.slice(startDayIdx);

      const allOpenCandidateSlots = relevantDays.flatMap((d) => {
        const matchingOffers = preferredOfferId
          ? d.allOffersAvailability.filter((oa) => oa.offer.offerId === preferredOfferId)
          : [d.mainOneToOneAvailability];
        return matchingOffers.flatMap((oa) =>
          oa.slots.filter(
            (s) => s.adminSlotStatus === 'open' && !s.isAlreadyTaken && !existingIds.has(s.id)
          )
        );
      });

      const usedDates = new Set(prev.map((s) => s.dateIso));
      const nextList = [...prev];

      // First pass: pick max 1 session per day across consecutive available days
      for (const candidate of allOpenCandidateSlots) {
        if (nextList.length >= targetForOneToOne) break;
        if (!usedDates.has(candidate.dateIso)) {
          nextList.push(candidate);
          usedDates.add(candidate.dateIso);
          existingIds.add(candidate.id);
        }
      }
      // Second pass: if still needed, add any remaining open slots
      for (const candidate of allOpenCandidateSlots) {
        if (nextList.length >= targetForOneToOne) break;
        if (!existingIds.has(candidate.id)) {
          nextList.push(candidate);
          existingIds.add(candidate.id);
        }
      }

      return nextList.sort((a, b) =>
        `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`)
      );
    });
  };

  // Toggle a Group slot selection
  const handleToggleGroupSlot = (slot: DiarySlot) => {
    setValidationError(null);
    setSelectedGroupSlots((prev) => {
      const exists = prev.some((s) => s.id === slot.id);
      if (exists) {
        return prev.filter((s) => s.id !== slot.id);
      }
      return [...prev, slot].sort((a, b) =>
        `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`)
      );
    });
  };

  // Repeat a scheduled group session across 5 weeks on the same weekday & time for the 10% volume discount
  const handleRepeatGroupSlotAcrossWeeks = (
    templateCode: string,
    dayKey: DayOfWeekKey,
    startTime: string,
    fromDateIso: string,
    weeksCount = 5
  ) => {
    setValidationError(null);
    const matchingAvailableSlots: DiarySlot[] = [];

    for (const dayObj of groupHorizonDays) {
      if (dayObj.dateIso < fromDateIso) continue;
      if (dayObj.dayKey !== dayKey) continue;
      if (matchingAvailableSlots.length >= weeksCount) break;

      const slotMatch = dayObj.slots.find(
        (s) =>
          (s.templateCode === templateCode || s.startTime === startTime) &&
          s.status === 'open' &&
          s.bookedCount < s.maxCapacity
      );
      if (slotMatch) {
        matchingAvailableSlots.push(slotMatch);
      }
    }

    if (matchingAvailableSlots.length === 0) return;

    setSelectedGroupSlots((prev) => {
      const mapById = new Map<string, DiarySlot>();
      prev.forEach((s) => mapById.set(s.id, s));
      matchingAvailableSlots.forEach((s) => mapById.set(s.id, s));
      return Array.from(mapById.values()).sort((a, b) =>
        `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`)
      );
    });

    const dayMeta = DAYS_OF_WEEK_META.find((m) => m.key === dayKey);
    const dayLabel = dayMeta ? `${dayMeta.fullLabel}s` : 'weekly group sessions';
    setRepeatWeeksBanner(
      `✓ Booked in for ${matchingAvailableSlots.length} weeks of scheduled group sessions (${dayLabel} at ${formatHourSlotAmPm(
        startTime
      )}) — 10% Volume Discount applied!`
    );
  };

  // Jump the 7-day Group Booking calendar to the next scheduled day for a specific group session template
  const handleSelectGroupTemplateAndMoveToNextDay = (templateCode: string) => {
    setValidationError(null);
    setSelectedGroupTemplateCode(templateCode);

    const currentActiveIso = activeSelectedGroupDay?.dateIso || '';
    const isCurrentlyOnThisTemplateDay = Boolean(
      activeSelectedGroupDay?.slots.some((s) => s.templateCode === templateCode)
    );

    const nextMatchingDay =
      groupHorizonDays.find((d) => {
        if (selectedGroupTemplateCode === templateCode && isCurrentlyOnThisTemplateDay) {
          if (d.dateIso <= currentActiveIso) return false;
        }
        return d.slots.some(
          (s) => s.templateCode === templateCode && s.status === 'open' && s.bookedCount < s.maxCapacity
        );
      }) ||
      groupHorizonDays.find((d) =>
        d.slots.some(
          (s) => s.templateCode === templateCode && s.status === 'open' && s.bookedCount < s.maxCapacity
        )
      );

    if (nextMatchingDay) {
      const targetWeekIdx = Math.floor(nextMatchingDay.dayOffset / 7);
      setGroupStartOffsetDays(targetWeekIdx * 7);
      setSelectedGroupDateIso(nextMatchingDay.dateIso);
    }
  };

  // Start rescheduling a selected group slot (allowed up to 24 hours before scheduled time)
  const handleStartChangeSelectedGroupSlot = (slot: DiarySlot) => {
    setValidationError(null);
    setRescheduleFeedbackBanner(null);
    const eligibility = canChangeBookingUpTo24HoursBefore(slot.dateIso, slot.startTime);
    if (!eligibility.allowed) {
      setValidationError(
        `Day & time changes must be made at least 24 hours before the scheduled session (${formatReadableDayLabel(
          slot.dateIso
        )} at ${formatHourSlotAmPm(slot.startTime)}).`
      );
      return;
    }

    const defaultDay =
      groupHorizonDays.find(
        (d) =>
          d.dateIso >= slot.dateIso &&
          d.slots.some(
            (s) =>
              s.status === 'open' &&
              s.bookedCount < s.maxCapacity &&
              s.id !== slot.id &&
              canChangeBookingUpTo24HoursBefore(s.dateIso, s.startTime).allowed
          )
      ) || groupHorizonDays[0];

    const defaultSlot =
      defaultDay?.slots.find(
        (s) =>
          s.status === 'open' &&
          s.bookedCount < s.maxCapacity &&
          s.id !== slot.id &&
          canChangeBookingUpTo24HoursBefore(s.dateIso, s.startTime).allowed
      ) || defaultDay?.slots[0];

    setGroupReschedulingTarget({
      slotId: slot.id,
      offerTitle: slot.offerTitle,
      currentDateIso: slot.dateIso,
      currentStartTime: slot.startTime,
      newDateIso: defaultDay?.dateIso || slot.dateIso,
      newSlotId: defaultSlot?.id || slot.id,
    });
  };

  const handleConfirmGroupDayTimeChange = () => {
    if (!groupReschedulingTarget) return;
    setValidationError(null);

    const targetDayObj = groupHorizonDays.find(
      (d) => d.dateIso === groupReschedulingTarget.newDateIso
    );
    const replacementSlot =
      targetDayObj?.slots.find((s) => s.id === groupReschedulingTarget.newSlotId) ||
      targetDayObj?.slots.find((s) => s.status === 'open' && s.bookedCount < s.maxCapacity);

    if (!replacementSlot) {
      setValidationError('Please choose an open group session for your new date.');
      return;
    }

    setSelectedGroupSlots((prev) => {
      const filtered = prev.filter(
        (s) => s.id !== groupReschedulingTarget.slotId && s.id !== replacementSlot.id
      );
      return [...filtered, replacementSlot].sort((a, b) =>
        `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`)
      );
    });

    setRescheduleFeedbackBanner(
      `✓ Changed group session from ${formatReadableDayLabel(
        groupReschedulingTarget.currentDateIso
      )} (${formatHourSlotAmPm(groupReschedulingTarget.currentStartTime)}) to ${formatReadableDayLabel(
        replacementSlot.dateIso
      )} (${formatHourSlotAmPm(replacementSlot.startTime)}).`
    );
    setGroupReschedulingTarget(null);
  };

  // Auto-fill Group slots to targetCount (5 or 10) for volume discount
  const handleAutoSelectGroupTargetCount = (targetCount: 5 | 10) => {
    setValidationError(null);
    const currentTotal =
      step === 'both'
        ? selectedOneToOneSlots.length + selectedGroupSlots.length
        : selectedGroupSlots.length;
    const needed = Math.max(0, targetCount - currentTotal);
    if (needed === 0) return;

    setSelectedGroupSlots((prev) => {
      const targetForGroup = prev.length + needed;
      const existingIds = new Set(prev.map((s) => s.id));
      const openCandidates = groupHorizonSlots.filter(
        (s) => s.status === 'open' && s.bookedCount < s.maxCapacity && !existingIds.has(s.id)
      );

      const nextList = [...prev];
      for (const candidate of openCandidates) {
        if (nextList.length >= targetForGroup) break;
        nextList.push(candidate);
        existingIds.add(candidate.id);
      }

      return nextList.sort((a, b) =>
        `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`)
      );
    });
  };

  // Active selected slots & pricing calculation for current step ('1to1', 'group', or 'both')
  const activeOneToOneList =
    step === '1to1' || step === 'both' ? selectedOneToOneSlots : [];
  const activeGroupList =
    step === 'group' || step === 'both' ? selectedGroupSlots : [];
  const activeSelectedSlots = useMemo(
    () =>
      [...activeOneToOneList, ...activeGroupList].sort((a, b) =>
        `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`)
      ),
    [activeOneToOneList, activeGroupList]
  );

  const pricingBreakdown = useMemo(() => {
    const oneToOneCount = activeOneToOneList.length;
    const groupCount = activeGroupList.length;
    const sessionCount = oneToOneCount + groupCount;
    const discountMeta = getVolumeDiscountRate(sessionCount);

    const oneToOneSubtotalPence = activeOneToOneList.reduce(
      (sum, slot) => sum + slot.pricePence,
      0
    );
    const groupSubtotalPence = activeGroupList.reduce(
      (sum, slot) => sum + slot.pricePence * groupSpotsPerSession,
      0
    );
    const rawSubtotalPence = oneToOneSubtotalPence + groupSubtotalPence;

    const discountSavedPence = Math.round(rawSubtotalPence * discountMeta.rate);
    const totalAfterDiscountPence = Math.max(0, rawSubtotalPence - discountSavedPence);

    // Minimum 20% deposit must be taken via card to secure the slot
    const effectiveDepositPercent =
      paymentMethod === 'card_full' ? 100 : Math.max(20, Math.min(90, cashDayDepositPercent));

    const cardChargedNowPence =
      paymentMethod === 'card_full'
        ? totalAfterDiscountPence
        : Math.round((totalAfterDiscountPence * effectiveDepositPercent) / 100);

    const cashDueOnDayPence = Math.max(0, totalAfterDiscountPence - cardChargedNowPence);

    // Calculate what 5 sessions or 10 sessions would save for the upsell prompt
    const unitPricePence =
      step === 'group'
        ? 600 * groupSpotsPerSession
        : step === 'both' && bothActiveTab === 'group'
          ? 600 * groupSpotsPerSession
          : activeOneToOneOffer?.pricePence || 2500;
    const fivePackSavingsPence = Math.round(unitPricePence * 5 * 0.1);
    const tenPackSavingsPence = Math.round(unitPricePence * 10 * 0.15);

    return {
      oneToOneCount,
      groupCount,
      sessionCount,
      oneToOneSubtotalPence,
      groupSubtotalPence,
      discountMeta,
      rawSubtotalPence,
      discountSavedPence,
      totalAfterDiscountPence,
      effectiveDepositPercent,
      cardChargedNowPence,
      cashDueOnDayPence,
      fivePackSavingsPence,
      tenPackSavingsPence,
    };
  }, [
    activeOneToOneList,
    activeGroupList,
    groupSpotsPerSession,
    paymentMethod,
    cashDayDepositPercent,
    step,
    bothActiveTab,
    activeOneToOneOffer,
  ]);

  const handleConfirmBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (activeSelectedSlots.length === 0) {
      setValidationError(
        step === '1to1'
          ? 'Please select at least 1 available 1-to-1 slot (between 6am and 8pm) from the 7-day availability schedule above.'
          : step === 'group'
            ? 'Please select at least 1 available group session from the 2-week dropdown diary above.'
            : 'Please select at least 1 session from the 1-to-1 Booking tab or the Group Booking tab above.'
      );
      return;
    }

    if (cardNumber.trim().length < 8 || cardExpiry.trim().length < 3 || cardCvc.trim().length < 3) {
      setValidationError(
        'Please complete the card payment details to process your minimum 20% card deposit / full card payment.'
      );
      return;
    }

    const cleanClientName = (clientNameInput.trim() || currentUserName || 'Club Member').slice(0, 60);
    setIsSubmitting(true);

    try {
      const bookingType: BookingType =
        step === 'group' || (step === 'both' && activeOneToOneList.length === 0)
          ? groupSpotsPerSession === 2
            ? 'duo'
            : groupSpotsPerSession >= 3
              ? 'group'
              : 'individual'
          : activeOneToOneOffer?.category === 'duo'
            ? 'duo'
            : 'individual';

      const oneToOneItems = activeOneToOneList.map((slot) => ({
        slot,
        stationId: 'rack_1',
        stationLabel:
          slot.location ||
          activeOneToOneOffer?.location ||
          'Collett Studio · Private 1-to-1 Pod',
        focusGoal: `1-to-1 Coaching: ${slot.offerTitle}`,
      }));

      const groupItems = activeGroupList.map((slot) => ({
        slot,
        stationId: 'raunds_group_floor',
        stationLabel: '10 Park Rd, Raunds · Group Training Floor',
        focusGoal: `Scheduled Group Session (${groupSpotsPerSession} ${
          groupSpotsPerSession === 1 ? 'spot' : 'spots'
        }) + 1-to-1 Feedback`,
      }));

      const combinedItems = [...oneToOneItems, ...groupItems];

      const ok = await onConfirmGuidedBooking({
        items: combinedItems,
        bookingType,
        spotsPerSlot: step === 'group' ? groupSpotsPerSession : 1,
        selectedMateUid: 'none',
        customMateName: '',
        splitPaymentWithMate: false,
        packTier: pricingBreakdown.discountMeta.packTier,
        shareWithCommunity: true,
        sendMateInviteMessage: false,
        clientName: cleanClientName,
        paymentMethod,
        depositPercentage: pricingBreakdown.effectiveDepositPercent,
        cardChargedNowPence: pricingBreakdown.cardChargedNowPence,
        cashDueOnDayPence: pricingBreakdown.cashDueOnDayPence,
        totalAfterDiscountPence: pricingBreakdown.totalAfterDiscountPence,
        discountSavedPence: pricingBreakdown.discountSavedPence,
      });

      if (ok) {
        const bookingRef = `CPT-${step.toUpperCase()}-${Date.now().toString().slice(-6)}`;
        setReceiptSummary({
          mode: step === 'both' ? 'both' : step === 'group' ? 'group' : '1to1',
          bookingRef,
          clientName: cleanClientName,
          slots: [...activeSelectedSlots],
          oneToOneCount: activeOneToOneList.length,
          groupCount: activeGroupList.length,
          spotsPerSession: step === '1to1' ? 1 : groupSpotsPerSession,
          paymentMethod,
          depositPercentage: pricingBreakdown.effectiveDepositPercent,
          rawSubtotalPence: pricingBreakdown.rawSubtotalPence,
          discountSavedPence: pricingBreakdown.discountSavedPence,
          totalAfterDiscountPence: pricingBreakdown.totalAfterDiscountPence,
          cardChargedNowPence: pricingBreakdown.cardChargedNowPence,
          cashDueOnDayPence: pricingBreakdown.cashDueOnDayPence,
          discountTierLabel: pricingBreakdown.discountMeta.tierLabel,
        });
        if (step === '1to1') {
          setSelectedOneToOneSlots([]);
        } else if (step === 'group') {
          setSelectedGroupSlots([]);
        } else if (step === 'both') {
          setSelectedOneToOneSlots([]);
          setSelectedGroupSlots([]);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={
        displayMode === 'inline'
          ? 'w-full'
          : 'fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto'
      }
      role={displayMode === 'inline' ? 'region' : 'dialog'}
      aria-modal={displayMode === 'inline' ? undefined : 'true'}
      aria-labelledby="guided-booking-modal-title"
    >
      <div
        className={
          displayMode === 'inline'
            ? 'bg-white border-2 border-slate-900 rounded-2xl max-w-6xl mx-auto w-full overflow-hidden shadow-xl flex flex-col'
            : 'bg-white border-2 border-slate-900 rounded-2xl max-w-5xl w-full overflow-hidden shadow-2xl my-auto max-h-[92vh] flex flex-col'
        }
      >
        {/* =================================================================== */}
        {/* MODAL TOP HEADER BAR                                                */}
        {/* =================================================================== */}
        <div className="bg-white text-slate-900 px-5 sm:px-6 py-4 flex items-center justify-between gap-3 border-b border-slate-200 shrink-0">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              {step !== 'choice' && (
                <button
                  type="button"
                  onClick={() => {
                    setReceiptSummary(null);
                    setValidationError(null);
                    setStep('choice');
                    scrollToElementInView(topOptionsSectionRef.current);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-200 text-[11px] font-mono uppercase tracking-wider font-semibold transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-rose-600" />
                  <span>Collapse Selected View</span>
                </button>
              )}
              <p className="text-[11px] font-mono uppercase tracking-wider text-rose-600 font-semibold">
                {selectionLockedUntilConsultation
                  ? 'Book Training Slot · Free 30 Minute Consultation Required Before Selecting Any Class or Session'
                  : step === 'choice'
                    ? 'Book Training Slot · Select Any Option Below to Open Its Diary'
                    : step === '1to1'
                      ? 'Book Training Slot · Viewing 1-to-1 Personal Training Below (Switch Options Anytime Above)'
                      : step === 'group'
                        ? 'Book Training Slot · Viewing Group Session Diary Below (Switch Options Anytime Above)'
                        : 'Book Training Slot · Viewing Combined 1-to-1 & Group Below (Switch Options Anytime Above)'}
              </p>
            </div>
            <h3
              id="guided-booking-modal-title"
              className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900"
            >
              Book Training Slot · Choose your Training Options
            </h3>
          </div>

          {displayMode === 'modal' && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              aria-label="Close booking popup"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* =================================================================== */}
        {/* MODAL BODY (SCROLLABLE IN MODAL MODE, FULL HEIGHT IN INLINE MODE)   */}
        {/* =================================================================== */}
        <div
          ref={modalBodyScrollRef}
          className={
            displayMode === 'inline'
              ? 'p-5 sm:p-6 space-y-6'
              : 'p-5 sm:p-6 overflow-y-auto space-y-6 flex-1'
          }
        >
          {/* ----------------------------------------------------------------- */}
          {/* TRAINING OPTIONS (NO OPTION PRESELECTED UNTIL USER CLICKS ONE)     */}
          {/* ----------------------------------------------------------------- */}
          <div ref={topOptionsSectionRef} className="space-y-4">
            {selectionLockedUntilConsultation && (
              <div className="rounded-xl border-2 border-amber-400 bg-amber-50/90 p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-slate-950 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Lock className="w-4 h-4" />
                  </span>
                  <div className="space-y-0.5 text-xs text-slate-800">
                    <p className="font-bold text-slate-950">
                      {lockedAttemptOptionTitle
                        ? `"${lockedAttemptOptionTitle}" cannot be selected until your Free 30 Minute Consultation is booked`
                        : 'Class & Session Selection Locked Until Free 30 Minute Consultation Is Booked'}
                    </p>
                    <p className="text-slate-700 leading-relaxed">
                      You can browse all training options and classes below, but you cannot select a
                      class or book any individual Personal Training sessions until you book the{' '}
                      <strong className="text-slate-950">Free 30 Minute Consultation</strong> to
                      assess your client requirements and goals.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onRequestBookFreeConsultation && (
                    <button
                      type="button"
                      onClick={() =>
                        onRequestBookFreeConsultation(lockedAttemptOptionTitle || undefined)
                      }
                      className="px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-amber-400 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Book Free 30 Min Consultation</span>
                    </button>
                  )}
                  {onRequestSignIn && (
                    <button
                      type="button"
                      onClick={onRequestSignIn}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
                    >
                      Member Log In
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* THE 2 INDIVIDUAL TRAINING OPTIONS AT THE TOP (SAME SIZE AS INTRODUCTION TO... BOXES) */}
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              role="tablist"
              aria-label="Choose between 1-to-1 Session or Group Booking"
            >
              {/* Option 1: 1-to-1 Session (Main Offering) */}
              {(() => {
                const isOneToOneMainSelected =
                  !selectionLockedUntilConsultation &&
                  step === '1to1' &&
                  selectedOneToOneOfferId === null;
                return (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isOneToOneMainSelected}
                    aria-disabled={selectionLockedUntilConsultation}
                    onClick={() => {
                      if (selectionLockedUntilConsultation) {
                        setLockedAttemptOptionTitle('1-to-1 Personal Training Session');
                        scrollToElementInView(topOptionsSectionRef.current);
                        return;
                      }
                      setValidationError(null);
                      setReceiptSummary(null);
                      setSelectedOneToOneOfferId(null);
                      setOneToOneWeekOffset(0);
                      setSelectedFeaturedDateIso(null);
                      setStep('1to1');
                      scrollToNextSevenDaysCalendar();
                    }}
                    className={`group text-left p-3.5 sm:p-4 rounded-2xl border-2 transition-all flex items-center gap-3.5 sm:gap-4 h-full ${
                      selectionLockedUntilConsultation
                        ? 'border-slate-200 bg-slate-50/70 opacity-90 cursor-not-allowed'
                        : isOneToOneMainSelected
                          ? 'border-indigo-600 bg-indigo-50/70 shadow-md ring-2 ring-indigo-500/20 cursor-pointer'
                          : 'border-slate-200 hover:border-indigo-500 bg-white hover:bg-indigo-50/20 shadow-xs cursor-pointer'
                    }`}
                  >
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-950 text-amber-400 flex flex-col items-center justify-center shrink-0 gap-1">
                      <UserCheck className="w-8 h-8 sm:w-9 sm:h-9 text-amber-400 group-hover:scale-105 transition-transform duration-300" />
                      <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-white">
                        1-to-1 PT
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-indigo-700">
                            6:00am to 8:00pm
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded tabular-nums">
                            {formatGBP(mainOneToOneOffering.pricePence)}/hr
                          </span>
                        </div>
                        <h4 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase leading-tight truncate">
                          1-to-1 Session
                        </h4>
                        <p className="text-xs text-slate-600 line-clamp-2 leading-snug">
                          Book a 1-to-1 Personal Training session on any selected day or time from
                          6:00am to 8:00pm across our 7-day booking diary.
                        </p>
                      </div>

                      <div className="pt-1.5 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[11px] font-mono">
                        {selectionLockedUntilConsultation ? (
                          <>
                            <span className="text-amber-800 font-bold truncate">
                              Free 30-Min Consultation Required
                            </span>
                            <span className="text-slate-600 font-bold inline-flex items-center gap-1 shrink-0">
                              <Lock className="w-3 h-3" />
                              <span>Locked</span>
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-emerald-800 font-bold truncate">
                              {isOneToOneMainSelected
                                ? 'Viewing 7-Day 1-to-1 Diary Below'
                                : 'Select in 7-Day Diary'}
                            </span>
                            <span className="text-indigo-700 font-bold inline-flex items-center gap-1 shrink-0 group-hover:translate-x-0.5 transition-transform">
                              <span>{isOneToOneMainSelected ? 'Selected' : 'Book'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })()}

              {/* Option 2: Group Booking */}
              {(() => {
                const isGroupSelected = !selectionLockedUntilConsultation && step === 'group';
                return (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isGroupSelected}
                    aria-disabled={selectionLockedUntilConsultation}
                    onClick={() => {
                      if (selectionLockedUntilConsultation) {
                        setLockedAttemptOptionTitle('Group Booking (£6/hr Scheduled Group Classes)');
                        scrollToElementInView(topOptionsSectionRef.current);
                        return;
                      }
                      setValidationError(null);
                      setReceiptSummary(null);
                      setSelectedOneToOneOfferId(null);
                      setStep('group');
                      scrollToGroupTopSection();
                    }}
                    className={`group text-left p-3.5 sm:p-4 rounded-2xl border-2 transition-all flex items-center gap-3.5 sm:gap-4 h-full ${
                      selectionLockedUntilConsultation
                        ? 'border-slate-200 bg-slate-50/70 opacity-90 cursor-not-allowed'
                        : isGroupSelected
                          ? 'border-indigo-600 bg-indigo-50/70 shadow-md ring-2 ring-indigo-500/20 cursor-pointer'
                          : 'border-slate-200 hover:border-indigo-500 bg-white hover:bg-indigo-50/20 shadow-xs cursor-pointer'
                    }`}
                  >
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-950 text-amber-400 flex flex-col items-center justify-center shrink-0 gap-1">
                      <Users className="w-8 h-8 sm:w-9 sm:h-9 text-amber-400 group-hover:scale-105 transition-transform duration-300" />
                      <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-white">
                        Group PT
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-indigo-700">
                            Group &amp; Squads
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded tabular-nums">
                            £6/hr
                          </span>
                        </div>
                        <h4 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase leading-tight truncate">
                          Group Booking
                        </h4>
                        <p className="text-xs text-slate-600 line-clamp-2 leading-snug">
                          Book scheduled group sessions (£6/hr) across the 7-day group booking
                          diary with 5 &amp; 10 session volume discounts.
                        </p>
                      </div>

                      <div className="pt-1.5 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[11px] font-mono">
                        {selectionLockedUntilConsultation ? (
                          <>
                            <span className="text-amber-800 font-bold truncate">
                              Free 30-Min Consultation Required
                            </span>
                            <span className="text-slate-600 font-bold inline-flex items-center gap-1 shrink-0">
                              <Lock className="w-3 h-3" />
                              <span>Locked</span>
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-emerald-800 font-bold truncate">
                              {isGroupSelected
                                ? 'Viewing 7-Day Group Diary Below'
                                : 'Select in 7-Day Group Diary'}
                            </span>
                            <span className="text-indigo-700 font-bold inline-flex items-center gap-1 shrink-0 group-hover:translate-x-0.5 transition-transform">
                              <span>{isGroupSelected ? 'Selected' : 'Book'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })()}
            </div>

            {/* 4 Introduction to... Options — 2 per row below the 2 training option cards with small photos on the left */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fourMainOfferings.map((offer) => {
                const offerPhotoMap: Record<OfferCategory, string> = {
                  strength: '/assets/offers/offer-1-barbell-club.jpg',
                  duo: '/assets/offers/offer-2-hyrox-training.jpg',
                  nutrition_group: '/assets/offers/offer-3-learn-to-lift.jpg',
                  running_club: '/assets/offers/offer-4-strength-conditioning.jpg',
                };
                const photoSrc =
                  offerPhotoMap[offer.category] || '/assets/offers/offer-1-barbell-club.jpg';
                const isOfferActive =
                  !selectionLockedUntilConsultation &&
                  (step === '1to1' || step === 'both') &&
                  selectedOneToOneOfferId === offer.offerId;
                const nextAvailableDay = oneToOneHorizonDays.find((d) => {
                  if (d.dateIso <= todayIso) return false;
                  const oa = d.offersAvailability.find(
                    (item) => item.offer.offerId === offer.offerId
                  );
                  return Boolean(oa && oa.enabledOnDay && oa.openCount > 0);
                });
                const nextDayOfferStats = nextAvailableDay?.offersAvailability.find(
                  (item) => item.offer.offerId === offer.offerId
                );

                return (
                  <button
                    key={offer.offerId}
                    type="button"
                    aria-disabled={selectionLockedUntilConsultation}
                    onClick={() => {
                      if (selectionLockedUntilConsultation) {
                        setLockedAttemptOptionTitle(offer.title);
                        scrollToElementInView(topOptionsSectionRef.current);
                        return;
                      }
                      setValidationError(null);
                      setReceiptSummary(null);
                      if (step !== '1to1' && step !== 'both') {
                        setStep('1to1');
                      }
                      handleSelectTrainingOfferAndMoveToNextDay(offer.offerId);
                      scrollToNextSevenDaysCalendar();
                    }}
                    className={`group text-left p-3.5 sm:p-4 rounded-2xl border-2 transition-all flex items-center gap-3.5 sm:gap-4 h-full ${
                      selectionLockedUntilConsultation
                        ? 'border-slate-200 bg-slate-50/70 opacity-90 cursor-not-allowed'
                        : isOfferActive
                          ? 'border-indigo-600 bg-indigo-50/70 shadow-md ring-2 ring-indigo-500/20 cursor-pointer'
                          : 'border-slate-200 hover:border-indigo-500 bg-white hover:bg-indigo-50/20 shadow-xs cursor-pointer'
                    }`}
                  >
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                      <img
                        src={photoSrc}
                        alt={offer.title}
                        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>

                    <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-indigo-700">
                            11:00am
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded tabular-nums">
                            {formatGBP(offer.pricePence)}/hr
                          </span>
                        </div>
                        <h4 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase leading-tight truncate">
                          {offer.title}
                        </h4>
                        <p className="text-xs text-slate-600 line-clamp-2 leading-snug">
                          {offer.description}
                        </p>
                      </div>

                      <div className="pt-1.5 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[11px] font-mono">
                        {selectionLockedUntilConsultation ? (
                          <>
                            <span className="text-amber-800 font-bold truncate">
                              Free 30-Min Consultation Required
                            </span>
                            <span className="text-slate-600 font-bold inline-flex items-center gap-1 shrink-0">
                              <Lock className="w-3 h-3" />
                              <span>Locked</span>
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-emerald-800 font-bold truncate">
                              {nextAvailableDay
                                ? `Next: ${nextAvailableDay.readableLabel} (${nextDayOfferStats?.openCount || 0} open)`
                                : 'Select in 7-Day Diary'}
                            </span>
                            <span className="text-indigo-700 font-bold inline-flex items-center gap-1 shrink-0 group-hover:translate-x-0.5 transition-transform">
                              <span>{isOfferActive ? 'Next Week' : 'Book'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-slate-900 text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  <strong className="text-white">Slot Security Policy:</strong> Pay 100% by card
                  now or choose <strong className="text-emerald-300">Cash on the Day</strong>{' '}
                  (requires a minimum <strong className="text-emerald-300">20% card deposit</strong>{' '}
                  today to lock in your slot).
                </span>
              </div>
              {displayMode === 'modal' && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer shrink-0 self-end sm:self-auto"
                >
                  Close
                </button>
              )}
            </div>
          </div>

          {/* ----------------------------------------------------------------- */}
          {/* RECEIPT CONFIRMATION VIEW (AFTER BOOKING IS CONFIRMED)            */}
          {/* ----------------------------------------------------------------- */}
          {step !== 'choice' && receiptSummary && (
            <div className="border-2 border-emerald-600 bg-emerald-50/70 rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-200 pb-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider font-bold text-emerald-800">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>
                      Thank You For Your Booking! · Reference {receiptSummary.bookingRef}
                    </span>
                  </div>
                  <h4 className="font-display text-2xl font-bold text-slate-900 uppercase">
                    Thank you for your booking, {receiptSummary.clientName}! ({receiptSummary.slots.length}{' '}
                    {receiptSummary.mode === 'both'
                      ? `Combined (${receiptSummary.oneToOneCount} 1-to-1 + ${receiptSummary.groupCount} Group)`
                      : receiptSummary.mode === '1to1'
                        ? '1-to-1'
                        : 'Group'}{' '}
                    {receiptSummary.slots.length === 1 ? 'Session' : 'Sessions'} Confirmed)
                  </h4>
                  <p className="text-xs font-semibold text-emerald-900">
                    A booking confirmation email has been sent to your email address from JSC PT &amp; Performance.
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-mono text-xs font-bold uppercase self-start sm:self-auto">
                  {receiptSummary.paymentMethod === 'card_full'
                    ? '100% Paid via Card'
                    : `${receiptSummary.depositPercentage}% Card Deposit Paid · Cash on Day`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white border border-emerald-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-mono uppercase text-slate-500">
                    Total Package Value
                  </div>
                  <div className="font-mono text-xl font-bold text-slate-900 mt-0.5 tabular-nums">
                    {formatGBP(receiptSummary.totalAfterDiscountPence)}
                  </div>
                  {receiptSummary.discountSavedPence > 0 && (
                    <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                      Saved {formatGBP(receiptSummary.discountSavedPence)} ({receiptSummary.discountTierLabel})
                    </div>
                  )}
                </div>

                <div className="bg-white border border-emerald-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-mono uppercase text-slate-500">
                    Card Paid Now ({receiptSummary.depositPercentage}%)
                  </div>
                  <div className="font-mono text-xl font-bold text-emerald-700 mt-0.5 tabular-nums">
                    {formatGBP(receiptSummary.cardChargedNowPence)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Slot security deposit verified
                  </div>
                </div>

                <div className="bg-white border border-emerald-200 rounded-xl p-3.5">
                  <div className="text-[11px] font-mono uppercase text-slate-500">
                    Cash Due on the Day
                  </div>
                  <div className="font-mono text-xl font-bold text-slate-900 mt-0.5 tabular-nums">
                    {formatGBP(receiptSummary.cashDueOnDayPence)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {receiptSummary.cashDueOnDayPence > 0
                      ? 'Payable in cash at the studio'
                      : 'Nothing left to pay on the day'}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-emerald-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs font-mono uppercase tracking-wider font-bold text-slate-700">
                    Confirmed Diary Dates &amp; Times · Change Allowed Up to 24h Before Scheduled Time
                  </div>
                  <span className="text-[11px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded">
                    24-Hour Flexible Reschedule Policy Active
                  </span>
                </div>

                {rescheduleFeedbackBanner && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
                    <span>{rescheduleFeedbackBanner}</span>
                    <button
                      type="button"
                      onClick={() => setRescheduleFeedbackBanner(null)}
                      className="text-[11px] font-mono text-emerald-700 hover:underline cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {receiptSummary.slots.map((s, idx) => {
                    const isGroupSlot = s.offerId === 'raunds_weekly_group_6gbp';
                    const eligibility = canChangeBookingUpTo24HoursBefore(s.dateIso, s.startTime);
                    const matchingBk = bookings.find(
                      (b) =>
                        b.status === 'confirmed' &&
                        b.dateIso === s.dateIso &&
                        b.startTime === s.startTime
                    );

                    return (
                      <div
                        key={`${s.id}_${idx}`}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                                isGroupSlot
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-indigo-100 text-indigo-800'
                              }`}
                            >
                              {isGroupSlot ? 'Group' : '1-to-1'}
                            </span>
                            <span className="font-mono font-bold text-slate-900">
                              #{idx + 1} · {formatReadableDayLabel(s.dateIso)} @{' '}
                              {formatHourSlotAmPm(s.startTime)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 line-clamp-1 mt-0.5">
                            {s.offerTitle}
                          </p>
                          <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                            {eligibility.statusText}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="font-mono font-semibold text-emerald-700 text-[11px]">
                            Confirmed
                          </span>
                          {eligibility.allowed ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (matchingBk) {
                                  handleStartChangeConfirmedBooking(matchingBk);
                                } else {
                                  setReschedulingTarget({
                                    kind: 'confirmed_booking',
                                    slotId: s.id,
                                    offerId: s.offerId || MAIN_ONE_TO_ONE_OFFER_ID,
                                    offerTitle: s.offerTitle,
                                    currentDateIso: s.dateIso,
                                    currentStartTime: s.startTime,
                                    newDateIso: s.dateIso,
                                    newStartTime: s.startTime,
                                  });
                                }
                              }}
                              className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-[10px] font-bold cursor-pointer"
                            >
                              Change Day &amp; Time
                            </button>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-600 font-mono text-[10px]">
                              &lt;24h Notice Locked
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {reschedulingTarget && reschedulingTarget.kind === 'confirmed_booking' && (
                  <div className="p-3.5 rounded-xl border-2 border-indigo-600 bg-indigo-50/90 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-mono uppercase font-bold text-indigo-800">
                          Change Day &amp; Time Booking (Up to 24 Hours Before Scheduled Time)
                        </div>
                        <div className="text-xs font-bold text-slate-900">
                          Moving {reschedulingTarget.offerTitle} from{' '}
                          {formatReadableDayLabel(reschedulingTarget.currentDateIso)} at{' '}
                          {formatHourSlotAmPm(reschedulingTarget.currentStartTime)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReschedulingTarget(null)}
                        className="p-1 rounded-md text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                      <div>
                        <label className="block text-[10px] font-mono uppercase font-bold text-slate-700 mb-1">
                          New Training Day
                        </label>
                        <select
                          value={reschedulingTarget.newDateIso}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            const dayMatch = oneToOneHorizonDays.find(
                              (d) => d.dateIso === nextDate
                            );
                            const firstOpen = dayMatch?.mainOneToOneAvailability.slots.find(
                              (sl) => sl.adminSlotStatus === 'open' && !sl.isAlreadyTaken
                            );
                            setReschedulingTarget((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    newDateIso: nextDate,
                                    newStartTime: firstOpen?.startTime || prev.newStartTime,
                                  }
                                : null
                            );
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
                        >
                          {oneToOneHorizonDays
                            .filter((d) => d.totalOpenAcrossOffers > 0)
                            .map((d) => (
                              <option key={d.dateIso} value={d.dateIso}>
                                {d.fullHeader} ({d.mainOneToOneAvailability.openCount} open)
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono uppercase font-bold text-slate-700 mb-1">
                          New 1-Hour Time Slot (6am–8pm)
                        </label>
                        <select
                          value={reschedulingTarget.newStartTime}
                          onChange={(e) =>
                            setReschedulingTarget((prev) =>
                              prev ? { ...prev, newStartTime: e.target.value } : null
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono font-bold text-slate-900"
                        >
                          {(
                            oneToOneHorizonDays.find(
                              (d) => d.dateIso === reschedulingTarget.newDateIso
                            )?.mainOneToOneAvailability.slots || []
                          )
                            .filter((sl) => sl.adminSlotStatus === 'open' && !sl.isAlreadyTaken)
                            .map((sl) => (
                              <option key={sl.id} value={sl.startTime}>
                                {sl.windowLabel} — Available
                              </option>
                            ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleConfirmDayTimeChange}
                          className="flex-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm New Day &amp; Time
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReceiptSummary(null)}
                  className="px-4 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  Book Additional Sessions
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white cursor-pointer"
                >
                  Done &amp; Return to App
                </button>
              </div>
            </div>
          )}

          {/* ----------------------------------------------------------------- */}
          {/* VIEW 2: SELECTED OPTION SHOWN BELOW THE 3 TOP TRAINING OPTIONS    */}
          {/* ----------------------------------------------------------------- */}
          {step !== 'choice' && !receiptSummary && (
            <form
              onSubmit={handleConfirmBookingSubmit}
              className="space-y-6 pt-6 border-t-2 border-slate-200"
            >
              {/* ============================================================= */}
              {/* COMBINED MODE ("BOTH") SYSTEM SWITCHER BAR INSIDE POPUP       */}
              {/* ============================================================= */}
              {step === 'both' && (
                <div
                  ref={combinedBothSectionRef}
                  className="rounded-xl border-2 border-emerald-600 bg-slate-950 text-white p-4 space-y-3.5 shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div className="space-y-0.5">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                        <Layers className="w-3.5 h-3.5" />
                        <span>Combined Popup Booking System · Switch Between 1-to-1 &amp; Group</span>
                      </div>
                      <h4 className="font-display text-base sm:text-lg font-bold text-white uppercase">
                        Switch Between 1-to-1 Sessions &amp; Group Booking to Book Both Together
                      </h4>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-xs shrink-0">
                      <span className="px-2.5 py-1 rounded-md bg-indigo-950 border border-indigo-700 text-indigo-200 font-bold">
                        {selectedOneToOneSlots.length} 1-to-1
                      </span>
                      <span className="text-slate-500">+</span>
                      <span className="px-2.5 py-1 rounded-md bg-rose-950 border border-rose-700 text-rose-200 font-bold">
                        {selectedGroupSlots.length} Group
                      </span>
                      <span className="text-slate-500">=</span>
                      <span className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-bold">
                        {pricingBreakdown.sessionCount} Total
                      </span>
                    </div>
                  </div>

                  {/* Interactive Tab Switcher Buttons for 1-to-1 vs Group */}
                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                    role="tablist"
                    aria-label="Switch between 1-to-1 Session Booking and Group Booking"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={bothActiveTab === '1to1'}
                      onClick={() => {
                        setBothActiveTab('1to1');
                        setValidationError(null);
                      }}
                      className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        bothActiveTab === '1to1'
                          ? 'border-indigo-400 bg-indigo-600 text-white shadow-sm'
                          : 'border-slate-800 bg-slate-900 hover:border-indigo-500/70 text-slate-300 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            bothActiveTab === '1to1'
                              ? 'bg-white text-indigo-700'
                              : 'bg-indigo-950 text-indigo-400'
                          }`}
                        >
                          <UserCheck className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] uppercase tracking-wider font-bold opacity-90">
                            System 01 · Next 7 Days (6am–8pm)
                          </div>
                          <div className="font-display text-sm sm:text-base font-bold uppercase truncate">
                            1-to-1 Session Booking
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-md font-mono text-xs font-bold shrink-0 ${
                          bothActiveTab === '1to1'
                            ? 'bg-indigo-900/90 text-white'
                            : 'bg-slate-800 text-indigo-300'
                        }`}
                      >
                        {selectedOneToOneSlots.length} Selected
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={bothActiveTab === 'group'}
                      onClick={() => {
                        setBothActiveTab('group');
                        setValidationError(null);
                      }}
                      className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        bothActiveTab === 'group'
                          ? 'border-rose-400 bg-rose-600 text-white shadow-sm'
                          : 'border-slate-800 bg-slate-900 hover:border-rose-500/70 text-slate-300 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            bothActiveTab === 'group'
                              ? 'bg-white text-rose-700'
                              : 'bg-rose-950 text-rose-400'
                          }`}
                        >
                          <Users className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] uppercase tracking-wider font-bold opacity-90">
                            System 02 · Scheduled Squads (£6/hr)
                          </div>
                          <div className="font-display text-sm sm:text-base font-bold uppercase truncate">
                            Group Session Booking
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-md font-mono text-xs font-bold shrink-0 ${
                          bothActiveTab === 'group'
                            ? 'bg-rose-900/90 text-white'
                            : 'bg-slate-800 text-rose-300'
                        }`}
                      >
                        {selectedGroupSlots.length} Selected
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* ============================================================= */}
              {/* 1-TO-1 SESSION BOOKING SYSTEM (SHOWN IN '1to1' OR 'both'+1to1) */}
              {/* MAIN OFFERING: BOOK 1-TO-1 PERSONAL TRAINING (ANY DAY/TIME)    */}
              {/* + THE 4 SCHEDULED OFFERINGS BELOW (7AM-8AM & 7PM-8PM ONLY)    */}
              {/* ============================================================= */}
              {(step === '1to1' || (step === 'both' && bothActiveTab === '1to1')) && (
                <div className="space-y-5">
                  {/* Top Control Header + Admin Schedule Editor Toggle */}
                  <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-indigo-800">
                          1-to-1 Personal Training ({formatGBP(mainOneToOneOffering.pricePence)}/hr · 6:00am to 8:00pm)
                        </span>
                      </div>
                      <h2 className="font-display text-[22px] sm:text-[26px] leading-tight font-bold text-slate-900 uppercase tracking-tight mt-1">
                        Book a 1-to-1 Personal Training Session on Any Selected Date &amp; Time
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Whatever date is selected below, you can book a{' '}
                        <strong className="text-slate-900">1-to-1 Personal Training session</strong>{' '}
                        across all available hours (dependent on Admin Settings). Our{' '}
                        <strong className="text-slate-900">4 Introduction classes</strong>{' '}
                        are listed below and run at{' '}
                        <strong className="text-slate-900">11:00am</strong> on their scheduled
                        day of the week (1 introduction class per day)—all other times are open for simple 1-to-1 Personal Training.
                      </p>
                    </div>

                    {/* Admin Schedule of Availability Button */}
                    <button
                      type="button"
                      onClick={() => setIsAdminScheduleModalOpen((prev) => !prev)}
                      className={`px-3.5 py-2 rounded-xl border-2 text-xs font-mono font-bold uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-2 shrink-0 self-start sm:self-auto ${
                        isAdminScheduleModalOpen
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                          : 'border-slate-900 bg-white hover:bg-slate-900 text-slate-900 hover:text-white'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {isAdminScheduleModalOpen
                          ? 'Close Admin Schedule Editor'
                          : 'Admin: Change 6am–8pm Schedule'}
                      </span>
                    </button>
                  </div>

                  {/* ========================================================= */}
                  {/* ADMIN SCHEDULE OF AVAILABILITY EDITOR PANEL (6AM TO 8PM)  */}
                  {/* ========================================================= */}
                  {isAdminScheduleModalOpen && (
                    <div className="rounded-xl border-2 border-indigo-600 bg-slate-950 text-white p-4 sm:p-5 space-y-4 shadow-md">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                        <div className="space-y-0.5">
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-indigo-400 font-bold">
                            <ShieldCheck className="w-4 h-4" />
                            <span>Admin Availability Manager · 6:00am to 8:00pm Schedule</span>
                          </div>
                          <h5 className="font-display text-base sm:text-lg font-bold text-white uppercase">
                            Configure 6am–8pm Availability for Main 1-to-1 PT &amp; 4 Specialist Offerings
                          </h5>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {adminSavedBanner && (
                            <span className="px-2.5 py-1 rounded bg-emerald-600 text-white font-mono text-[11px] font-bold">
                              ✓ {adminSavedBanner}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={handleResetAdminScheduleDefaults}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-xs font-semibold cursor-pointer"
                          >
                            Reset Default Schedule
                          </button>
                        </div>
                      </div>

                      {/* Admin Selector Row: Training Offer + Day of Week */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-mono uppercase text-indigo-300 font-bold">
                            1. Select Offering to Edit (Main 1-to-1 or Specialist):
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {allAdminOneToOneOfferings.map((offer) => {
                              const active = adminSelectedOfferId === offer.offerId;
                              const isMain = offer.offerId === MAIN_ONE_TO_ONE_OFFER_ID;
                              return (
                                <button
                                  key={offer.offerId}
                                  type="button"
                                  onClick={() => setAdminSelectedOfferId(offer.offerId)}
                                  className={`px-3 py-2 rounded-lg text-left text-xs font-bold border transition-colors cursor-pointer truncate ${
                                    isMain ? 'sm:col-span-2' : ''
                                  } ${
                                    active
                                      ? 'border-indigo-400 bg-indigo-600 text-white'
                                      : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                                  }`}
                                >
                                  {isMain ? `${offer.title} (All Days)` : offer.title}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-mono uppercase text-indigo-300 font-bold">
                            2. Select Day of Week (Mon–Sun):
                          </label>
                          <div className="grid grid-cols-7 gap-1">
                            {DAYS_OF_WEEK_META.map((d) => {
                              const active = adminSelectedDayKey === d.key;
                              const dayEnabled =
                                hourlyScheduleStore.scheduleByOfferId[adminSelectedOfferId]?.[d.key]
                                  ?.enabled ?? true;
                              return (
                                <button
                                  key={d.key}
                                  type="button"
                                  onClick={() => setAdminSelectedDayKey(d.key)}
                                  className={`py-2 px-1 rounded-lg text-center font-mono text-xs font-bold border transition-colors cursor-pointer ${
                                    active
                                      ? 'border-indigo-400 bg-indigo-600 text-white'
                                      : dayEnabled
                                        ? 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700'
                                        : 'border-rose-900/60 bg-rose-950/40 text-rose-300'
                                  }`}
                                >
                                  <div>{d.shortLabel}</div>
                                  <div className="text-[9px] opacity-80">
                                    {dayEnabled ? 'On' : 'Off'}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Operating Window (Start Hour / End Hour between 6am and 8pm) + Day Enable */}
                      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                            <input
                              type="checkbox"
                              checked={currentAdminOfferDaySchedule.enabled}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                updateAdminOfferDaySchedule(
                                  adminSelectedOfferId,
                                  adminSelectedDayKey,
                                  (prev) => ({ ...prev, enabled: checked })
                                );
                              }}
                              className="rounded border-slate-600 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>
                              Offer Available on{' '}
                              {
                                DAYS_OF_WEEK_META.find((d) => d.key === adminSelectedDayKey)
                                  ?.fullLabel
                              }
                              s
                            </span>
                          </label>

                          <div className="flex items-center gap-2 text-xs font-mono">
                            <span className="text-slate-400">Start Hour:</span>
                            <select
                              value={currentAdminOfferDaySchedule.startHour}
                              onChange={(e) => {
                                const newStart = e.target.value;
                                updateAdminOfferDaySchedule(
                                  adminSelectedOfferId,
                                  adminSelectedDayKey,
                                  (prev) => ({
                                    ...prev,
                                    startHour: newStart,
                                    endHour:
                                      prev.endHour < newStart ? newStart : prev.endHour,
                                  })
                                );
                              }}
                              className="rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                            >
                              {ALL_HOURLY_SLOTS_6AM_TO_8PM.map((h) => (
                                <option key={h} value={h}>
                                  {formatHourSlotAmPm(h)} ({h})
                                </option>
                              ))}
                            </select>

                            <span className="text-slate-400">End Hour:</span>
                            <select
                              value={currentAdminOfferDaySchedule.endHour}
                              onChange={(e) => {
                                const newEnd = e.target.value;
                                updateAdminOfferDaySchedule(
                                  adminSelectedOfferId,
                                  adminSelectedDayKey,
                                  (prev) => ({
                                    ...prev,
                                    endHour: newEnd,
                                    startHour:
                                      prev.startHour > newEnd ? newEnd : prev.startHour,
                                  })
                                );
                              }}
                              className="rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                            >
                              {ALL_HOURLY_SLOTS_6AM_TO_8PM.map((h) => (
                                <option key={h} value={h}>
                                  {formatHourSlotAmPm(h)} ({h})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleBulkSetAdminDayHours('open')}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-[11px] font-bold cursor-pointer"
                          >
                            Mark All 6am–8pm Available
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBulkSetAdminDayHours('booked')}
                            className="px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white font-mono text-[11px] font-bold cursor-pointer"
                          >
                            Mark All Booked
                          </button>
                        </div>
                      </div>

                      {/* Per-Hour Status Grid (06:00 to 20:00) */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
                          <span>
                            Click any hourly slot between <strong>6am (06:00)</strong> and{' '}
                            <strong>8pm (20:00)</strong> to cycle status:
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <span className="w-2 h-2 rounded-full bg-emerald-400" /> Available
                            </span>
                            <span className="inline-flex items-center gap-1 text-rose-400">
                              <span className="w-2 h-2 rounded-full bg-rose-500" /> Booked
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <span className="w-2 h-2 rounded-full bg-slate-500" /> Closed
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 gap-1.5">
                          {ALL_HOURLY_SLOTS_6AM_TO_8PM.map((hourStr) => {
                            const outOfRange =
                              !currentAdminOfferDaySchedule.enabled ||
                              hourStr < currentAdminOfferDaySchedule.startHour ||
                              hourStr > currentAdminOfferDaySchedule.endHour;
                            const status: HourlySlotAdminStatus = outOfRange
                              ? 'closed'
                              : currentAdminOfferDaySchedule.slotsByHour[hourStr] || 'open';

                            return (
                              <button
                                key={hourStr}
                                type="button"
                                disabled={outOfRange}
                                onClick={() => handleCycleAdminHourStatus(hourStr)}
                                className={`p-2 rounded-lg border text-center font-mono transition-all ${
                                  outOfRange
                                    ? 'border-slate-800 bg-slate-900/40 text-slate-600 cursor-not-allowed'
                                    : status === 'open'
                                      ? 'border-emerald-500/70 bg-emerald-950/70 text-emerald-300 hover:bg-emerald-900 cursor-pointer'
                                      : status === 'booked'
                                        ? 'border-rose-500/70 bg-rose-950/70 text-rose-300 hover:bg-rose-900 cursor-pointer'
                                        : 'border-slate-700 bg-slate-800 text-slate-400 hover:bg-slate-700 cursor-pointer'
                                }`}
                              >
                                <div className="text-xs font-bold">
                                  {formatHourSlotAmPm(hourStr)}
                                </div>
                                <div className="text-[10px] uppercase">
                                  {status === 'open'
                                    ? 'Available'
                                    : status === 'booked'
                                      ? 'Booked'
                                      : 'Closed'}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ========================================================= */}
                  {/* SELECTED DAY CALENDAR & MAIN 1-TO-1 PERSONAL TRAINING     */}
                  {/* ========================================================= */}
                  <div
                    ref={nextSevenDaysCalendarRef}
                    className="border-2 border-slate-900 rounded-xl overflow-hidden bg-white"
                  >
                    {/* Top Bar: 7-Day Window Title + Forward Week Scrolling */}
                    <div className="bg-slate-900 text-white px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Calendar className="w-4 h-4 text-indigo-400 shrink-0" />
                        <div>
                          <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-300 font-semibold">
                            {oneToOneWeekOffset === 0
                              ? 'Next 7 Days Calendar · Select Any Date to Book 1-to-1 Personal Training'
                              : `Week +${oneToOneWeekOffset} Calendar (Days ${
                                  oneToOneWeekOffset * 7 + 1
                                }–${oneToOneWeekOffset * 7 + 7})`}
                          </div>
                          <div className="text-sm font-bold text-white">
                            {visibleSevenDays[0]?.readableLabel} –{' '}
                            {visibleSevenDays[visibleSevenDays.length - 1]?.readableLabel} · Selected:{' '}
                            <span className="text-indigo-300">
                              {activeSelectedOneToOneDay?.fullHeader}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Scroll Forward / Backward Controls */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={oneToOneWeekOffset === 0}
                          onClick={() => {
                            const nextOffset = Math.max(0, oneToOneWeekOffset - 1);
                            setOneToOneWeekOffset(nextOffset);
                            if (nextOffset === 0) {
                              setSelectedFeaturedDateIso(null);
                            } else {
                              const nextWeekDays = oneToOneHorizonDays.slice(
                                nextOffset * 7,
                                nextOffset * 7 + 7
                              );
                              if (nextWeekDays[0]) {
                                setSelectedFeaturedDateIso(nextWeekDays[0].dateIso);
                              }
                            }
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                            oneToOneWeekOffset === 0
                              ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                              : 'bg-slate-800 hover:bg-slate-700 text-white cursor-pointer'
                          }`}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Prev 7 Days</span>
                        </button>

                        {oneToOneWeekOffset > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setOneToOneWeekOffset(0);
                              setSelectedFeaturedDateIso(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-indigo-300 cursor-pointer"
                          >
                            Next 7 Days (This Wk)
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={(oneToOneWeekOffset + 1) * 7 >= oneToOneHorizonDays.length}
                          onClick={() => {
                            const nextOffset = Math.min(
                              Math.floor(oneToOneHorizonDays.length / 7) - 1,
                              oneToOneWeekOffset + 1
                            );
                            setOneToOneWeekOffset(nextOffset);
                            const nextWeekDays = oneToOneHorizonDays.slice(
                              nextOffset * 7,
                              nextOffset * 7 + 7
                            );
                            if (nextWeekDays[0]) {
                              setSelectedFeaturedDateIso(nextWeekDays[0].dateIso);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Scroll +1 Week</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={(oneToOneWeekOffset + 2) * 7 >= oneToOneHorizonDays.length}
                          onClick={() => {
                            const nextOffset = Math.min(
                              Math.floor(oneToOneHorizonDays.length / 7) - 1,
                              oneToOneWeekOffset + 2
                            );
                            setOneToOneWeekOffset(nextOffset);
                            const nextWeekDays = oneToOneHorizonDays.slice(
                              nextOffset * 7,
                              nextOffset * 7 + 7
                            );
                            if (nextWeekDays[0]) {
                              setSelectedFeaturedDateIso(nextWeekDays[0].dateIso);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>+2 Weeks</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-4 space-y-4 bg-slate-50">
                      {/* 7-Day Calendar Selector Strip */}
                      <div className="space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-xs font-mono uppercase tracking-wider font-bold text-slate-700">
                            Select Any Day in the 7-Day Window:
                          </span>
                          <label className="inline-flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showUnavailableHourlySlots}
                              onChange={(e) => setShowUnavailableHourlySlots(e.target.checked)}
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>Show booked &amp; specialist-reserved hours (6am–8pm)</span>
                          </label>
                        </div>

                        {/* 7 Day Cards Strip */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                          {visibleSevenDays.map((day, idx) => {
                            const isSelectedDay =
                              activeSelectedOneToOneDay?.dateIso === day.dateIso;
                            const pickedOnDay = selectedOneToOneSlots.filter(
                              (s) => s.dateIso === day.dateIso
                            ).length;
                            const enabledSpecialistOnDay = day.offersAvailability.filter(
                              (oa) => oa.enabledOnDay
                            );
                            const specialistShortLabel =
                              enabledSpecialistOnDay.length > 0
                                ? `+ ${enabledSpecialistOnDay
                                    .map((oa) => oa.offer.title.replace(/\s*\([^)]*\)/g, ''))
                                    .join(', ')} (11am)`
                                : 'All Hours 1-to-1 PT';

                            return (
                              <button
                                key={day.dateIso}
                                type="button"
                                onClick={() => {
                                  setSelectedFeaturedDateIso(day.dateIso);
                                }}
                                className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                                  isSelectedDay
                                    ? 'timeslot-card-picked border-indigo-600 bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-500/25'
                                    : pickedOnDay > 0
                                      ? 'timeslot-card-open border-emerald-500 bg-emerald-50/60 text-slate-900'
                                      : 'timeslot-card-open border-slate-200 bg-white hover:border-indigo-400 text-slate-900'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    className={`font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                      isSelectedDay
                                        ? 'bg-indigo-800 text-indigo-100'
                                        : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    Day {idx + 1}
                                  </span>
                                  {pickedOnDay > 0 && (
                                    <span
                                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                        isSelectedDay
                                          ? 'bg-emerald-400 text-slate-950'
                                          : 'bg-emerald-600 text-white'
                                      }`}
                                    >
                                      {pickedOnDay} Picked
                                    </span>
                                  )}
                                </div>

                                <div>
                                  <div className="font-display text-sm font-bold uppercase leading-tight">
                                    {day.readableLabel}
                                  </div>
                                  <div
                                    className={`text-[10px] font-bold mt-0.5 ${
                                      isSelectedDay ? 'text-white' : 'text-indigo-700'
                                    }`}
                                  >
                                    ★ 1-to-1 PT Open
                                  </div>
                                  <div
                                    className={`text-[9px] font-medium line-clamp-1 ${
                                      isSelectedDay ? 'text-indigo-100' : 'text-slate-500'
                                    }`}
                                    title={specialistShortLabel}
                                  >
                                    {specialistShortLabel}
                                  </div>
                                </div>

                                <div
                                  className={`pt-1.5 border-t text-[10px] font-mono flex items-center justify-between ${
                                    isSelectedDay
                                      ? 'border-indigo-500 text-emerald-200'
                                      : 'border-slate-100 text-emerald-700'
                                  }`}
                                >
                                  <span className="font-bold">
                                    {day.mainOneToOneAvailability.openCount} PT Open
                                  </span>
                                  <span
                                    className={isSelectedDay ? 'text-indigo-100' : 'text-slate-500'}
                                  >
                                    6am–8pm
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* ===================================================== */}
                      {/* MAIN OFFERING ON SELECTED DATE:                       */}
                      {/* BOOK 1-TO-1 PERSONAL TRAINING (ANY DAY OR TIME)       */}
                      {/* ===================================================== */}
                      {activeSelectedOneToOneDay && (() => {
                        const dayObj = activeSelectedOneToOneDay;
                        const mainAvail = dayObj.mainOneToOneAvailability;
                        const displayedMainSlots = showUnavailableHourlySlots
                          ? mainAvail.slots
                          : mainAvail.slots.filter((s) => s.adminSlotStatus === 'open');
                        const scheduledSpecialistsToday = dayObj.offersAvailability.filter(
                          (oa) => oa.enabledOnDay
                        );
                        const pickedOnThisDay = selectedOneToOneSlots.filter(
                          (s) => s.dateIso === dayObj.dateIso
                        );

                        return (
                          <div
                            className={
                              selectedOneToOneOfferId ? 'flex flex-col-reverse gap-4' : 'space-y-4'
                            }
                          >
                            {/* MAIN OFFERING CARD: SIMPLE 1-TO-1 PERSONAL TRAINING */}
                            <div className="rounded-xl border-2 border-indigo-600 bg-white overflow-hidden shadow-sm">
                              {/* Main Offering Header Banner */}
                              <div className="bg-slate-900 text-white px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <h5 className="font-display text-base sm:text-lg font-bold uppercase text-white">
                                    Book 1-to-1 Personal Training — {dayObj.fullHeader}
                                  </h5>
                                  <span className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-700 text-indigo-200 font-mono text-xs font-bold">
                                    {formatGBP(mainAvail.offer.pricePence)}/hr
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 font-mono text-xs">
                                  <span className="px-2.5 py-0.5 rounded bg-emerald-950 border border-emerald-700 text-emerald-300 font-bold">
                                    {mainAvail.openCount} 1-to-1 Slots Available
                                  </span>
                                  {pickedOnThisDay.length > 0 && (
                                    <span className="px-2.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold">
                                      {pickedOnThisDay.length} Picked Today
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="p-4 space-y-4 bg-white">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                  <div className="space-y-1">
                                    <p className="text-xs text-slate-700">
                                      {mainAvail.offer.description}
                                    </p>
                                    <p className="text-[11px] font-mono text-slate-500">
                                      Click any available 1-hour slot below (
                                      <strong className="text-slate-800">
                                        {formatHourSlotAmPm(mainAvail.activeStartHour)} to{' '}
                                        {formatHourSlotAmPm(mainAvail.activeEndHour)}
                                      </strong>
                                      ) to book a <strong className="text-slate-800">1-to-1 Personal Training</strong>{' '}
                                      session and pay by <strong className="text-slate-800">Cash or Card</strong>.
                                      {scheduledSpecialistsToday.length > 0 && (
                                        <>
                                          {' '}
                                          (Note: <strong className="text-indigo-700">11:00am</strong> on{' '}
                                          {dayObj.dayNameFull}s is reserved for{' '}
                                          <strong className="text-indigo-700">
                                            {scheduledSpecialistsToday
                                              .map((oa) => oa.offer.title)
                                              .join(' / ')}
                                          </strong>{' '}
                                          shown directly below).
                                        </>
                                      )}
                                    </p>
                                  </div>
                                </div>

                                {!mainAvail.enabledOnDay || displayedMainSlots.length === 0 ? (
                                  <div className="py-5 text-center text-xs font-mono text-slate-600 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                                    1-to-1 Personal Training is currently marked closed for{' '}
                                    {dayObj.dayNameFull}s in Admin Settings. Click &ldquo;Admin:
                                    Change 6am–8pm Schedule&rdquo; above to enable hours.
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                                    {displayedMainSlots.map((slot) => {
                                      const isPicked = selectedOneToOneSlots.some(
                                        (s) => s.id === slot.id
                                      );
                                      const isBooked = slot.adminSlotStatus === 'booked';
                                      const isClosed = slot.adminSlotStatus === 'closed';
                                      const isSpecialistHour = Boolean(
                                        isClosed && slot.specialistOfferAtHourTitle
                                      );
                                      const isUnavailable = isBooked || isClosed;
                                      const repeatedWeeksSelectedCount = selectedOneToOneSlots.filter(
                                        (s) =>
                                          s.offerId === mainAvail.offer.offerId &&
                                          s.startTime === slot.startTime &&
                                          s.dateIso >= dayObj.dateIso &&
                                          getMondayZeroBasedIndex(s.dateIso) ===
                                            getMondayZeroBasedIndex(dayObj.dateIso)
                                      ).length;
                                      const isFiveWeeksBooked = repeatedWeeksSelectedCount >= 5;

                                      return (
                                        <div key={slot.id} className="flex flex-col gap-1">
                                          <button
                                            type="button"
                                            disabled={isUnavailable}
                                            onClick={() => handleToggleOneToOneSlot(slot)}
                                            title={
                                              isBooked
                                                ? `${slot.windowLabel} — Already Booked`
                                                : isSpecialistHour
                                                  ? `${slot.windowLabel} — Reserved for ${slot.specialistOfferAtHourTitle} (see below to book)`
                                                  : isClosed
                                                    ? `${slot.windowLabel} — Closed by Admin`
                                                    : `Book 1-to-1 Personal Training at ${slot.windowLabel} on ${dayObj.readableLabel}`
                                            }
                                            className={`px-2.5 py-2.5 rounded-xl border-2 text-center font-mono transition-all flex flex-col items-center justify-center ${
                                              isPicked
                                                ? 'timeslot-card-picked border-indigo-600 bg-indigo-600 text-white shadow-sm cursor-pointer ring-2 ring-indigo-500/30'
                                                : isBooked
                                                  ? 'timeslot-card-closed border-rose-200 bg-rose-50/70 text-rose-700 cursor-not-allowed opacity-80'
                                                  : isSpecialistHour
                                                    ? 'timeslot-card-closed border-amber-200 bg-amber-50/70 text-amber-900 cursor-not-allowed'
                                                    : isClosed
                                                      ? 'timeslot-card-closed border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                                                      : 'timeslot-card-open border-slate-300 bg-slate-50/90 hover:border-indigo-600 hover:bg-indigo-50/70 text-slate-900 cursor-pointer'
                                            }`}
                                          >
                                            <span className="text-xs sm:text-sm font-bold leading-tight">
                                              {formatHourSlotAmPm(slot.startTime)}
                                            </span>
                                            <span
                                              className={`text-[10px] uppercase font-bold mt-0.5 line-clamp-1 ${
                                                isPicked
                                                  ? 'text-indigo-100'
                                                  : isBooked
                                                    ? 'text-rose-600'
                                                    : isSpecialistHour
                                                      ? 'text-amber-800'
                                                      : isClosed
                                                        ? 'text-slate-400'
                                                        : 'text-emerald-700'
                                              }`}
                                            >
                                              {isPicked
                                                ? '✓ Selected (1 hr)'
                                                : isBooked
                                                  ? 'Booked'
                                                  : isSpecialistHour
                                                    ? '11am Class Below'
                                                    : isClosed
                                                      ? 'Closed'
                                                      : 'Book 1-to-1 PT'}
                                            </span>
                                          </button>

                                          {!isUnavailable && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleRepeatOfferTimeslotAcrossWeeks(
                                                  mainAvail.offer.offerId,
                                                  dayObj.dayKey,
                                                  slot.startTime,
                                                  dayObj.dateIso,
                                                  5
                                                )
                                              }
                                              className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold transition-colors cursor-pointer text-center ${
                                                isFiveWeeksBooked
                                                  ? 'bg-emerald-600 text-white'
                                                  : isPicked
                                                    ? 'timeslot-repeat-btn bg-indigo-100 hover:bg-indigo-600 text-indigo-800 hover:text-white'
                                                    : 'timeslot-repeat-btn bg-slate-100 hover:bg-indigo-600 text-slate-700 hover:text-white border border-slate-200'
                                              }`}
                                              title="Book 5 weeks of personal 1-to-1 sessions for this day and time (10% discount)"
                                            >
                                              {isFiveWeeksBooked
                                                ? '✓ 5 Wks (10% Off)'
                                                : '+ Repeat 5 Wks'}
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Timeslot Selected Banner + Book Additional Sessions Button */}
                                {selectedOneToOneSlots.length > 0 && (
                                  <div className="rounded-xl border-2 border-emerald-600 bg-emerald-50/90 p-3.5 sm:p-4 space-y-3">
                                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                      <div className="space-y-1">
                                        <div className="text-[11px] font-mono uppercase tracking-wider font-bold text-emerald-800">
                                          Timeslot Selected
                                        </div>
                                        <div className="text-xs sm:text-sm font-bold text-slate-900">
                                          {selectedOneToOneSlots.length === 1
                                            ? `${selectedOneToOneSlots[0].offerTitle} on ${formatReadableDayLabel(
                                                selectedOneToOneSlots[0].dateIso
                                              )} (${
                                                formatSlotTimeFromAndTill(
                                                  selectedOneToOneSlots[0].startTime,
                                                  selectedOneToOneSlots[0].durationMinutes
                                                ).rangeLabel
                                              }) — ${formatGBP(
                                                pricingBreakdown.totalAfterDiscountPence
                                              )}`
                                            : `${selectedOneToOneSlots.length} × 1-Hour Sessions Selected — Total ${formatGBP(
                                                pricingBreakdown.totalAfterDiscountPence
                                              )}`}
                                        </div>

                                        {/* Small Prompt: Book 'x' more sessions to receive 'x' discount */}
                                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/90 border border-emerald-300 text-[11px] text-slate-800">
                                          <Sparkles className="w-3 h-3 text-indigo-600 shrink-0" />
                                          <span>
                                            {pricingBreakdown.sessionCount < 3 ? (
                                              <>
                                                Book{' '}
                                                <strong className="text-indigo-700">
                                                  {3 - pricingBreakdown.sessionCount} more{' '}
                                                  {3 - pricingBreakdown.sessionCount === 1
                                                    ? 'session'
                                                    : 'sessions'}
                                                </strong>{' '}
                                                to receive <strong className="text-emerald-700">5% discount</strong>,{' '}
                                                <strong className="text-indigo-700">
                                                  {5 - pricingBreakdown.sessionCount} more
                                                </strong>{' '}
                                                for <strong className="text-emerald-700">10% discount</strong>, or{' '}
                                                <strong className="text-indigo-700">
                                                  {10 - pricingBreakdown.sessionCount} more
                                                </strong>{' '}
                                                for <strong className="text-emerald-700">15% discount</strong>.
                                              </>
                                            ) : pricingBreakdown.sessionCount < 5 ? (
                                              <>
                                                <strong className="text-emerald-700">5% discount applied!</strong>{' '}
                                                Book{' '}
                                                <strong className="text-indigo-700">
                                                  {5 - pricingBreakdown.sessionCount} more{' '}
                                                  {5 - pricingBreakdown.sessionCount === 1
                                                    ? 'session'
                                                    : 'sessions'}
                                                </strong>{' '}
                                                to receive <strong className="text-emerald-700">10% discount</strong>{' '}
                                                (or{' '}
                                                <strong className="text-indigo-700">
                                                  {10 - pricingBreakdown.sessionCount} more
                                                </strong>{' '}
                                                for <strong className="text-emerald-700">15% discount</strong>).
                                              </>
                                            ) : pricingBreakdown.sessionCount < 10 ? (
                                              <>
                                                <strong className="text-emerald-700">10% discount applied!</strong>{' '}
                                                Book{' '}
                                                <strong className="text-indigo-700">
                                                  {10 - pricingBreakdown.sessionCount} more{' '}
                                                  {10 - pricingBreakdown.sessionCount === 1
                                                    ? 'session'
                                                    : 'sessions'}
                                                </strong>{' '}
                                                to receive <strong className="text-emerald-700">15% discount</strong>.
                                              </>
                                            ) : (
                                              <strong className="text-emerald-700">
                                                Maximum 15% discount applied across all{' '}
                                                {pricingBreakdown.sessionCount} sessions!
                                              </strong>
                                            )}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setIsAdditionalSessionsPickerOpen((prev) => !prev)
                                          }
                                          className={`px-4 py-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border-2 transition-all cursor-pointer ${
                                            isAdditionalSessionsPickerOpen
                                              ? 'border-indigo-700 bg-indigo-700 text-white shadow-xs'
                                              : 'border-indigo-600 bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs'
                                          }`}
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                          <span>Book Additional Sessions</span>
                                        </button>
                                      </div>
                                    </div>

                                    {/* Expandable 'Book Additional Sessions' Slot Chooser */}
                                    {isAdditionalSessionsPickerOpen && (
                                      <div className="pt-2.5 border-t border-emerald-200/90">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white p-3 rounded-xl border border-indigo-200">
                                          <div className="space-y-0.5">
                                            <div className="text-[11px] font-mono uppercase tracking-wider font-bold text-indigo-700">
                                              Choose Additional Training Slots · Multi-Session Picker
                                            </div>
                                            <p className="text-xs text-slate-700">
                                              Select another date in the 7-day calendar above, jump
                                              to the next available date, or auto-fill 5 or 10
                                              sessions for a volume discount:
                                            </p>
                                          </div>
                                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const nextOpenDay = oneToOneHorizonDays.find(
                                                  (d) =>
                                                    d.dateIso > dayObj.dateIso &&
                                                    d.totalOpenAcrossOffers > 0
                                                );
                                                if (nextOpenDay) {
                                                  const targetWeekOffset = Math.floor(
                                                    nextOpenDay.dayOffset / 7
                                                  );
                                                  setOneToOneWeekOffset(targetWeekOffset);
                                                  setSelectedFeaturedDateIso(nextOpenDay.dateIso);
                                                }
                                              }}
                                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                                            >
                                              <span>Next Available Date</span>
                                              <ArrowRight className="w-3 h-3" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleAutoSelectOneToOneTargetCount(5)}
                                              disabled={pricingBreakdown.sessionCount >= 5}
                                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                                pricingBreakdown.sessionCount >= 5
                                                  ? 'bg-emerald-100 text-emerald-800 cursor-default'
                                                  : 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer'
                                              }`}
                                            >
                                              {pricingBreakdown.sessionCount >= 5
                                                ? '✓ 5+ Sessions Selected'
                                                : `+ Auto-Fill to 5 Sessions (10% Off)`}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleAutoSelectOneToOneTargetCount(10)}
                                              disabled={pricingBreakdown.sessionCount >= 10}
                                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                                pricingBreakdown.sessionCount >= 10
                                                  ? 'bg-emerald-100 text-emerald-800 cursor-default'
                                                  : 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer'
                                              }`}
                                            >
                                              {pricingBreakdown.sessionCount >= 10
                                                ? '✓ 10+ Sessions Selected'
                                                : `+ Auto-Fill to 10 Sessions (15% Off)`}
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    {repeatWeeksBanner && (
                                      <div className="p-2.5 rounded-lg bg-indigo-600 text-white text-xs font-medium flex items-center justify-between gap-2">
                                        <span>{repeatWeeksBanner}</span>
                                        <button
                                          type="button"
                                          onClick={() => setRepeatWeeksBanner(null)}
                                          className="text-[11px] font-mono text-indigo-200 hover:text-white cursor-pointer shrink-0"
                                        >
                                          Dismiss
                                        </button>
                                      </div>
                                    )}

                                    {rescheduleFeedbackBanner && (
                                      <div className="p-2.5 rounded-lg bg-white border border-emerald-400 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
                                        <span>{rescheduleFeedbackBanner}</span>
                                        <button
                                          type="button"
                                          onClick={() => setRescheduleFeedbackBanner(null)}
                                          className="text-[11px] font-mono text-emerald-700 hover:underline cursor-pointer shrink-0"
                                        >
                                          Dismiss
                                        </button>
                                      </div>
                                    )}

                                    {/* Only Show Date Boxes for the Dates Selected by the User — 5 per line in desktop view + Change Day & Time up to 24h before */}
                                    <div className="pt-2 border-t border-emerald-200/80 space-y-2">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="text-[11px] font-mono uppercase tracking-wider font-bold text-emerald-900">
                                          Dates Selected ({
                                            Array.from(
                                              new Set(selectedOneToOneSlots.map((s) => s.dateIso))
                                            ).length
                                          }) · Change Day &amp; Time Up to 24h Before Scheduled Time
                                        </div>
                                        <span className="text-[10px] font-mono text-emerald-800 bg-white/80 px-2 py-0.5 rounded border border-emerald-300">
                                          Click &ldquo;Change Day &amp; Time&rdquo; on any slot (&ge;24h notice)
                                        </span>
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
                                        {Array.from(
                                          new Set(selectedOneToOneSlots.map((s) => s.dateIso))
                                        )
                                          .sort()
                                          .map((selectedDateIso) => {
                                            const slotsForDate = selectedOneToOneSlots.filter(
                                              (s) => s.dateIso === selectedDateIso
                                            );
                                            const primarySlot = slotsForDate[0];
                                            const isCurr = selectedDateIso === dayObj.dateIso;
                                            const calParts =
                                              getCalendarBoxDateParts(selectedDateIso);
                                            const eligibility = primarySlot
                                              ? canChangeBookingUpTo24HoursBefore(
                                                  primarySlot.dateIso,
                                                  primarySlot.startTime
                                                )
                                              : { allowed: true };

                                            return (
                                              <div
                                                key={`selected_date_box_${selectedDateIso}`}
                                                className={`p-2 rounded-xl border-2 transition-all flex flex-col justify-between gap-1.5 ${
                                                  isCurr
                                                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                                                    : 'border-emerald-500 bg-white hover:border-indigo-500 text-slate-900 shadow-xs'
                                                }`}
                                              >
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    const matchingHorizon =
                                                      oneToOneHorizonDays.find(
                                                        (d) => d.dateIso === selectedDateIso
                                                      );
                                                    if (matchingHorizon) {
                                                      setOneToOneWeekOffset(
                                                        Math.floor(matchingHorizon.dayOffset / 7)
                                                      );
                                                    }
                                                    setSelectedFeaturedDateIso(selectedDateIso);
                                                  }}
                                                  className="text-left flex items-center gap-2 cursor-pointer w-full"
                                                >
                                                  <div
                                                    className={`w-9 h-9 rounded-lg flex flex-col items-center justify-center shrink-0 font-mono ${
                                                      isCurr
                                                        ? 'bg-indigo-800 text-white'
                                                        : 'bg-emerald-100 text-emerald-950'
                                                    }`}
                                                  >
                                                    <span className="text-[8px] font-bold uppercase leading-none">
                                                      {calParts.monthShort}
                                                    </span>
                                                    <span className="text-xs font-bold leading-tight">
                                                      {calParts.dayNumber}
                                                    </span>
                                                  </div>
                                                  <div className="min-w-0 flex-1">
                                                    <div className="text-[11px] font-bold truncate">
                                                      {formatReadableDayLabel(selectedDateIso)}
                                                    </div>
                                                    <div
                                                      className={`text-[10px] font-mono truncate ${
                                                        isCurr
                                                          ? 'text-indigo-100'
                                                          : 'text-emerald-700 font-bold'
                                                      }`}
                                                    >
                                                      {slotsForDate.length}{' '}
                                                      {slotsForDate.length === 1 ? 'slot' : 'slots'} ·{' '}
                                                      {slotsForDate
                                                        .map(
                                                          (s) =>
                                                            formatSlotTimeFromAndTill(
                                                              s.startTime,
                                                              s.durationMinutes
                                                            ).rangeLabel
                                                        )
                                                        .join(', ')}
                                                    </div>
                                                  </div>
                                                </button>

                                                {primarySlot && (
                                                  <div
                                                    className={`pt-1 border-t flex items-center justify-between gap-1 ${
                                                      isCurr
                                                        ? 'border-indigo-500/60'
                                                        : 'border-slate-100'
                                                    }`}
                                                  >
                                                    {eligibility.allowed ? (
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          handleStartChangeSelectedSlot(primarySlot)
                                                        }
                                                        className={`w-full px-1.5 py-1 rounded font-mono text-[9px] font-bold uppercase transition-colors cursor-pointer text-center ${
                                                          isCurr
                                                            ? 'bg-white text-indigo-700 hover:bg-indigo-50'
                                                            : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white'
                                                        }`}
                                                        title="Change day and time up to 24 hours before the scheduled time"
                                                      >
                                                        Change Day &amp; Time
                                                      </button>
                                                    ) : (
                                                      <span
                                                        className={`w-full px-1.5 py-0.5 rounded font-mono text-[9px] text-center ${
                                                          isCurr
                                                            ? 'bg-indigo-800/80 text-indigo-200'
                                                            : 'bg-slate-100 text-slate-500'
                                                        }`}
                                                        title="Changes must be made at least 24 hours before the scheduled session"
                                                      >
                                                        &lt;24h Notice Locked
                                                      </span>
                                                    )}
                                                  </div>
                                                )}
                                              </div>
                                            );
                                          })}
                                      </div>

                                      {/* Inline Day & Time Rescheduler Panel (Up to 24 Hours Before Scheduled Time) */}
                                      {reschedulingTarget && (
                                        <div className="mt-2 p-3.5 rounded-xl border-2 border-indigo-600 bg-white space-y-3 shadow-xs">
                                          <div className="flex items-center justify-between gap-2">
                                            <div>
                                              <div className="text-[10px] font-mono uppercase tracking-wider font-bold text-indigo-700">
                                                Change Day &amp; Time Booking · Allowed Up to 24 Hours Before Scheduled Time
                                              </div>
                                              <div className="text-xs font-bold text-slate-900">
                                                Changing {reschedulingTarget.offerTitle} from{' '}
                                                {formatReadableDayLabel(
                                                  reschedulingTarget.currentDateIso
                                                )}{' '}
                                                at{' '}
                                                {formatHourSlotAmPm(
                                                  reschedulingTarget.currentStartTime
                                                )}
                                              </div>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => setReschedulingTarget(null)}
                                              className="p-1 rounded-md text-slate-400 hover:text-slate-800 cursor-pointer"
                                            >
                                              <X className="w-4 h-4" />
                                            </button>
                                          </div>

                                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                                            <div>
                                              <label className="block text-[10px] font-mono uppercase font-bold text-slate-700 mb-1">
                                                Select New Day
                                              </label>
                                              <select
                                                value={reschedulingTarget.newDateIso}
                                                onChange={(e) => {
                                                  const nextDate = e.target.value;
                                                  const dayMatch = oneToOneHorizonDays.find(
                                                    (d) => d.dateIso === nextDate
                                                  );
                                                  const firstOpen =
                                                    dayMatch?.mainOneToOneAvailability.slots.find(
                                                      (sl) =>
                                                        sl.adminSlotStatus === 'open' &&
                                                        !sl.isAlreadyTaken
                                                    );
                                                  setReschedulingTarget((prev) =>
                                                    prev
                                                      ? {
                                                          ...prev,
                                                          newDateIso: nextDate,
                                                          newStartTime:
                                                            firstOpen?.startTime ||
                                                            prev.newStartTime,
                                                        }
                                                      : null
                                                  );
                                                }}
                                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900"
                                              >
                                                {oneToOneHorizonDays
                                                  .filter((d) => d.totalOpenAcrossOffers > 0)
                                                  .map((d) => (
                                                    <option key={d.dateIso} value={d.dateIso}>
                                                      {d.fullHeader} (
                                                      {d.mainOneToOneAvailability.openCount} open)
                                                    </option>
                                                  ))}
                                              </select>
                                            </div>

                                            <div>
                                              <label className="block text-[10px] font-mono uppercase font-bold text-slate-700 mb-1">
                                                Select New Time (6am–8pm)
                                              </label>
                                              <select
                                                value={reschedulingTarget.newStartTime}
                                                onChange={(e) =>
                                                  setReschedulingTarget((prev) =>
                                                    prev
                                                      ? { ...prev, newStartTime: e.target.value }
                                                      : null
                                                  )
                                                }
                                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-mono font-bold text-slate-900"
                                              >
                                                {(
                                                  oneToOneHorizonDays.find(
                                                    (d) => d.dateIso === reschedulingTarget.newDateIso
                                                  )?.mainOneToOneAvailability.slots || []
                                                )
                                                  .filter(
                                                    (sl) =>
                                                      sl.adminSlotStatus === 'open' &&
                                                      !sl.isAlreadyTaken
                                                  )
                                                  .map((sl) => (
                                                    <option key={sl.id} value={sl.startTime}>
                                                      {sl.windowLabel} — Available
                                                    </option>
                                                  ))}
                                              </select>
                                            </div>

                                            <div className="flex items-center gap-2">
                                              <button
                                                type="button"
                                                onClick={handleConfirmDayTimeChange}
                                                className="flex-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                                              >
                                                Save New Day &amp; Time
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setReschedulingTarget(null)}
                                                className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                                              >
                                                Cancel
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* SCHEDULED SPECIALIST OFFERING ON THIS SELECTED DAY (7AM-8AM & 7PM-8PM ONLY) */}
                            {scheduledSpecialistsToday.length > 0 && (
                              <div className="space-y-3">
                                {scheduledSpecialistsToday.map((specAvail) => (
                                  <div
                                    key={`${dayObj.dateIso}_${specAvail.offer.offerId}`}
                                    className="rounded-xl border-2 border-amber-500/80 bg-amber-50/40 p-4 space-y-3"
                                  >
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/80 pb-2.5">
                                      <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-mono text-[10px] font-bold uppercase">
                                            Scheduled {dayObj.dayNameFull} Class · 11:00am
                                          </span>
                                          <h6 className="font-display text-base font-bold text-slate-900 uppercase">
                                            {specAvail.offer.title}
                                          </h6>
                                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-xs font-bold">
                                            {formatGBP(specAvail.offer.pricePence)}/hr
                                          </span>
                                        </div>
                                        <p className="text-xs text-slate-600 mt-1">
                                          {specAvail.offer.description}
                                        </p>
                                      </div>

                                      <div className="font-mono text-xs shrink-0">
                                        <span className="px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 font-bold">
                                          {specAvail.openCount} of {specAvail.slots.length} Slots Open
                                        </span>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                      {specAvail.slots.map((slot) => {
                                        const isPicked = selectedOneToOneSlots.some(
                                          (s) => s.id === slot.id
                                        );
                                        const isBooked = slot.adminSlotStatus === 'booked';
                                        const isClosed = slot.adminSlotStatus === 'closed';
                                        const isUnavailable = isBooked || isClosed;
                                        const repeatedSpecCount = selectedOneToOneSlots.filter(
                                          (s) =>
                                            s.offerId === specAvail.offer.offerId &&
                                            s.startTime === slot.startTime &&
                                            s.dateIso >= dayObj.dateIso
                                        ).length;

                                        return (
                                          <div key={slot.id} className="flex flex-col gap-1">
                                            <button
                                              type="button"
                                              disabled={isUnavailable}
                                              onClick={() => handleToggleOneToOneSlot(slot)}
                                              className={`p-3 rounded-xl border-2 text-left font-mono transition-all flex items-center justify-between gap-3 ${
                                                isPicked
                                                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm cursor-pointer'
                                                  : isBooked
                                                    ? 'border-rose-200 bg-rose-50/70 text-rose-700 cursor-not-allowed'
                                                    : 'border-amber-400 bg-white hover:border-indigo-600 hover:bg-indigo-50/50 text-slate-900 cursor-pointer'
                                              }`}
                                            >
                                              <div>
                                                <div className="text-xs sm:text-sm font-bold">
                                                  {slot.windowLabel}
                                                </div>
                                                <div
                                                  className={`text-[11px] ${
                                                    isPicked ? 'text-indigo-100' : 'text-slate-600'
                                                  }`}
                                                >
                                                  {specAvail.offer.title}
                                                </div>
                                              </div>
                                              <span
                                                className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase shrink-0 ${
                                                  isPicked
                                                    ? 'bg-white text-indigo-700'
                                                    : isBooked
                                                      ? 'bg-rose-100 text-rose-800'
                                                      : 'bg-amber-100 text-amber-900'
                                                }`}
                                              >
                                                {isPicked
                                                  ? '✓ Selected'
                                                  : isBooked
                                                    ? 'Booked'
                                                    : 'Book Slot'}
                                              </span>
                                            </button>
                                            {!isUnavailable && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleRepeatOfferTimeslotAcrossWeeks(
                                                    specAvail.offer.offerId,
                                                    dayObj.dayKey,
                                                    slot.startTime,
                                                    dayObj.dateIso,
                                                    5
                                                  )
                                                }
                                                className={`px-2 py-1 rounded font-mono text-[10px] font-bold transition-colors cursor-pointer text-center ${
                                                  repeatedSpecCount >= 5
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-amber-100 hover:bg-indigo-600 text-amber-950 hover:text-white'
                                                }`}
                                                title="Book 5 weeks of this session for this day and time (10% discount)"
                                              >
                                                {repeatedSpecCount >= 5
                                                  ? '✓ 5 Wks (10% Off)'
                                                  : '+ Repeat 5 Wks'}
                                              </button>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Core Training Schedule section removed */}

                  {/* Quick Switch Banner to Group Booking when in Combined ('both') mode */}
                  {step === 'both' && (
                    <div className="rounded-xl border-2 border-rose-200 bg-rose-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-mono uppercase tracking-wider font-bold text-rose-800">
                          Combine with £6/hr Group Sessions
                        </div>
                        <p className="text-xs text-slate-700">
                          Switch to the <strong className="text-slate-900">Group Booking tab</strong>{' '}
                          anytime to add scheduled group sessions to this same booking ({selectedGroupSlots.length}{' '}
                          group session{selectedGroupSlots.length === 1 ? '' : 's'} currently selected).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBothActiveTab('group')}
                        className="px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
                      >
                        <Users className="w-4 h-4" />
                        <span>Switch to Group Booking System →</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ============================================================= */}
              {/* GROUP BOOKING SYSTEM (7-DAY CALENDAR SYSTEM MATCHING 1-TO-1)   */}
              {/* ============================================================= */}
              {(step === 'group' || (step === 'both' && bothActiveTab === 'group')) && (
                <div ref={groupSectionTopRef} className="space-y-6">
                  {/* ========================================================= */}
                  {/* TOP SECTION: 7-DAY SCHEDULED GROUP BOOKING CALENDAR        */}
                  {/* ========================================================= */}
                  <div className="border-2 border-slate-900 rounded-xl overflow-hidden bg-white shadow-xs">
                    {/* Calendar Top Header + Scroll Forward / Backward Controls */}
                    <div className="bg-slate-900 text-white px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Calendar className="w-4 h-4 text-rose-400 shrink-0" />
                        <div>
                          <div className="text-[11px] font-mono uppercase tracking-wider text-rose-300 font-semibold">
                            {step === 'both'
                              ? 'Group System · Next 7 Days Calendar · Scheduled Group Sessions (£6/hr)'
                              : 'Next 7 Days Calendar · Scheduled Group Booking Sessions (£6/hr with 1-to-1 Feedback)'}
                          </div>
                          <div className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                            <span>Select Any Date Below to Book Your Scheduled Group Sessions</span>
                            {activeSelectedGroupDay && (
                              <span className="px-2 py-0.5 rounded bg-rose-600 text-[11px] font-mono text-white">
                                Viewing: {activeSelectedGroupDay.readableLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Scroll Forward / Backward Controls by 7-Day Window */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={groupWeekOffset === 0}
                          onClick={() => {
                            const nextOffset = Math.max(0, groupWeekOffset - 1);
                            setGroupStartOffsetDays(nextOffset * 7);
                            const firstDay = groupHorizonDays[nextOffset * 7];
                            if (firstDay) setSelectedGroupDateIso(firstDay.dateIso);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                            groupWeekOffset === 0
                              ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                              : 'bg-slate-800 hover:bg-slate-700 text-white cursor-pointer'
                          }`}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Prev 7 Days</span>
                        </button>

                        {groupWeekOffset > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setGroupStartOffsetDays(0);
                              const firstDay = groupHorizonDays[0];
                              if (firstDay) setSelectedGroupDateIso(firstDay.dateIso);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-rose-300 cursor-pointer"
                          >
                            Next 7 Days (This Wk)
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={groupWeekOffset >= 10}
                          onClick={() => {
                            const nextOffset = Math.min(10, groupWeekOffset + 1);
                            setGroupStartOffsetDays(nextOffset * 7);
                            const firstDay = groupHorizonDays[nextOffset * 7];
                            if (firstDay) setSelectedGroupDateIso(firstDay.dateIso);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Scroll +1 Week</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={groupWeekOffset >= 9}
                          onClick={() => {
                            const nextOffset = Math.min(10, groupWeekOffset + 2);
                            setGroupStartOffsetDays(nextOffset * 7);
                            const firstDay = groupHorizonDays[nextOffset * 7];
                            if (firstDay) setSelectedGroupDateIso(firstDay.dateIso);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>+2 Weeks</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-4 space-y-4 bg-slate-50">
                      {/* Group Session Type Filter & Spots Per Session Bar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white p-3 rounded-xl border border-slate-200">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-rose-700">
                            Group Schedule Filter:
                          </span>
                          <select
                            value={groupCategoryFilter}
                            onChange={(e) =>
                              setGroupCategoryFilter(
                                e.target.value as 'all' | 'raunds_6hr' | 'studio_squad'
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 cursor-pointer"
                            aria-label="Filter scheduled group session type"
                          >
                            <option value="all">All Scheduled Group Sessions (£6/hr)</option>
                            <option value="raunds_6hr">Raunds £6/hr Group Timetable</option>
                            <option value="studio_squad">Running Club &amp; Weekend Squad Sessions</option>
                          </select>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-slate-600">
                            Spots Per Session:
                          </span>
                          <div className="inline-flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-lg p-1">
                            {[1, 2, 3, 4].map((spots) => (
                              <button
                                key={spots}
                                type="button"
                                onClick={() => setGroupSpotsPerSession(spots)}
                                className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer transition-colors ${
                                  groupSpotsPerSession === spots
                                    ? 'bg-rose-600 text-white shadow-2xs'
                                    : 'text-slate-700 hover:bg-white'
                                }`}
                              >
                                {spots} {spots === 1 ? 'Spot' : 'Spots'}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* 7-Day Calendar Selector Strip */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono uppercase tracking-wider font-bold text-slate-700">
                            {groupWeekOffset === 0
                              ? 'Next 7 Days Calendar · Click Any Date to View & Book Scheduled Group Sessions'
                              : `Week +${groupWeekOffset} Calendar (Days ${
                                  groupWeekOffset * 7 + 1
                                }–${groupWeekOffset * 7 + 7})`}
                          </span>
                          <span className="font-mono text-slate-600">
                            {selectedGroupSlots.length} group session
                            {selectedGroupSlots.length === 1 ? '' : 's'} selected
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                          {visibleSevenGroupDays.map((day, idx) => {
                            const isSelectedDay = activeSelectedGroupDay?.dateIso === day.dateIso;
                            const isHighlightedTemplateDay =
                              Boolean(selectedGroupTemplateCode) &&
                              day.slots.some((s) => s.templateCode === selectedGroupTemplateCode);
                            const pickedOnThisDay = selectedGroupSlots.filter(
                              (s) => s.dateIso === day.dateIso
                            ).length;

                            return (
                              <button
                                key={day.dateIso}
                                type="button"
                                onClick={() => setSelectedGroupDateIso(day.dateIso)}
                                className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                                  isSelectedDay
                                    ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                                    : isHighlightedTemplateDay
                                      ? 'border-amber-500 bg-amber-50/90 hover:border-rose-500 text-slate-900'
                                      : day.openCount > 0
                                        ? 'border-slate-200 bg-white hover:border-rose-400 text-slate-900'
                                        : 'border-slate-200 bg-slate-100 text-slate-400'
                                }`}
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center justify-between gap-1">
                                    <span
                                      className={`text-[10px] font-mono uppercase font-bold ${
                                        isSelectedDay ? 'text-rose-100' : 'text-slate-500'
                                      }`}
                                    >
                                      {groupWeekOffset === 0 && idx === 0
                                        ? 'Today'
                                        : `Day ${day.dayOffset + 1}`}
                                    </span>
                                    {pickedOnThisDay > 0 && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                                          isSelectedDay
                                            ? 'bg-white text-rose-700'
                                            : 'bg-rose-600 text-white'
                                        }`}
                                      >
                                        {pickedOnThisDay} Picked
                                      </span>
                                    )}
                                  </div>
                                  <div className="font-mono text-xs font-bold leading-tight">
                                    {day.readableLabel}
                                  </div>
                                  <div
                                    className={`text-[10px] leading-tight line-clamp-2 ${
                                      isSelectedDay ? 'text-rose-100' : 'text-slate-600'
                                    }`}
                                  >
                                    {day.slots.length > 0
                                      ? day.slots
                                          .map(
                                            (s) =>
                                              `${formatHourSlotAmPm(s.startTime)} ${s.offerTitle
                                                .replace(/^£6\/hr Group:\s*/i, '')
                                                .replace(/\s*\(with 1-to-1.*$/i, '')
                                                .replace(/\s*\(1-to-1.*$/i, '')}`
                                          )
                                          .join(' · ')
                                      : 'No group classes'}
                                  </div>
                                </div>

                                <div className="pt-1 border-t border-current/10 flex items-center justify-between text-[10px] font-mono">
                                  <span
                                    className={`px-1.5 py-0.5 rounded font-bold ${
                                      isSelectedDay
                                        ? 'bg-rose-500/50 text-white'
                                        : day.openCount > 0
                                          ? 'bg-emerald-50 text-emerald-800'
                                          : 'bg-slate-200 text-slate-600'
                                    }`}
                                  >
                                    {day.openCount > 0
                                      ? `${day.openCount} ${
                                          day.openCount === 1 ? 'Session' : 'Sessions'
                                        } Open`
                                      : 'Full'}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Repeat 5 Weeks or Reschedule Feedback Banners */}
                      {repeatWeeksBanner && (
                        <div className="rounded-xl bg-emerald-950 text-white px-4 py-3 flex items-center justify-between gap-3 text-xs border border-emerald-700 shadow-xs">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span>{repeatWeeksBanner}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setRepeatWeeksBanner(null)}
                            className="text-emerald-300 hover:text-white font-mono text-[11px] cursor-pointer shrink-0"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}

                      {rescheduleFeedbackBanner && (
                        <div className="rounded-xl bg-indigo-950 text-white px-4 py-3 flex items-center justify-between gap-3 text-xs border border-indigo-700 shadow-xs">
                          <div className="flex items-center gap-2">
                            <Check className="w-4 h-4 text-indigo-300 shrink-0" />
                            <span>{rescheduleFeedbackBanner}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setRescheduleFeedbackBanner(null)}
                            className="text-indigo-300 hover:text-white font-mono text-[11px] cursor-pointer shrink-0"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}

                      {/* Selected Date Scheduled Group Booking Sessions Grid */}
                      {activeSelectedGroupDay &&
                        (() => {
                          const dayObj = activeSelectedGroupDay;
                          return (
                            <div className="rounded-xl border-2 border-slate-200 bg-white p-4 space-y-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-mono text-[10px] font-bold uppercase">
                                      Scheduled {dayObj.dayNameFull} Group Sessions · 10 Park Rd, Raunds
                                    </span>
                                    <h5 className="font-display text-base sm:text-lg font-bold text-slate-900 uppercase">
                                      {dayObj.fullHeader}
                                    </h5>
                                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-xs font-bold">
                                      £6.00/hr · {groupSpotsPerSession}{' '}
                                      {groupSpotsPerSession === 1 ? 'Spot' : 'Spots'}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-600 mt-1">
                                    Click any scheduled group session below to book for{' '}
                                    <strong className="text-slate-900">{dayObj.readableLabel}</strong>,
                                    or click <strong className="text-rose-700">+ Repeat 5 Wks</strong>{' '}
                                    to lock in 5 weeks of that group session with a{' '}
                                    <strong className="text-emerald-700">10% volume discount</strong>.
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-xs font-mono shrink-0">
                                  <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                                    {dayObj.openCount} of {dayObj.slots.length} Group Sessions Open
                                  </span>
                                </div>
                              </div>

                              {/* Scheduled Group Sessions for Selected Date */}
                              {dayObj.slots.length === 0 ? (
                                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                                  No scheduled group sessions match your current filter on{' '}
                                  {dayObj.readableLabel}. Try switching the filter above to{' '}
                                  <strong>All Scheduled Group Sessions (£6/hr)</strong>.
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  {dayObj.slots.map((slot) => {
                                    const isPicked = selectedGroupSlots.some(
                                      (s) => s.id === slot.id
                                    );
                                    const remainingSpots = Math.max(
                                      0,
                                      slot.maxCapacity - slot.bookedCount
                                    );
                                    const isFull = slot.status === 'full' || remainingSpots === 0;
                                    const repeatedWeeksCount = selectedGroupSlots.filter(
                                      (s) =>
                                        s.startTime === slot.startTime &&
                                        getMondayZeroBasedIndex(s.dateIso) === dayObj.dayIndex &&
                                        s.dateIso >= dayObj.dateIso
                                    ).length;

                                    return (
                                      <div
                                        key={slot.id}
                                        className="flex flex-col gap-1.5 rounded-xl"
                                      >
                                        <button
                                          type="button"
                                          disabled={isFull}
                                          onClick={() => handleToggleGroupSlot(slot)}
                                          className={`p-3.5 rounded-xl border-2 text-left transition-all flex flex-col justify-between gap-2.5 ${
                                            isPicked
                                              ? 'timeslot-card-picked border-rose-600 bg-rose-600 text-white shadow-sm cursor-pointer'
                                              : isFull
                                                ? 'timeslot-card-closed border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                                                : 'timeslot-card-open border-slate-300 bg-slate-50/70 hover:border-rose-500 hover:bg-rose-50/40 text-slate-900 cursor-pointer'
                                          }`}
                                        >
                                          <div className="space-y-1 w-full">
                                            <div className="flex items-center justify-between gap-2 font-mono">
                                              <span
                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                                                  isPicked
                                                    ? 'bg-rose-800 text-white'
                                                    : 'bg-rose-100 text-rose-900'
                                                }`}
                                              >
                                                <Clock className="w-3 h-3 shrink-0" />
                                                <span>{slot.windowLabel}</span>
                                              </span>
                                              <span
                                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                  isPicked
                                                    ? 'bg-white text-rose-700'
                                                    : isFull
                                                      ? 'bg-slate-200 text-slate-600'
                                                      : 'bg-emerald-100 text-emerald-900'
                                                }`}
                                              >
                                                {isPicked
                                                  ? '✓ Selected'
                                                  : isFull
                                                    ? 'Full'
                                                    : `${formatGBP(
                                                        slot.pricePence * groupSpotsPerSession
                                                      )} · Book Slot`}
                                              </span>
                                            </div>

                                            <div className="font-display text-sm sm:text-base font-bold uppercase leading-snug pt-0.5">
                                              {slot.offerTitle}
                                            </div>
                                            <p
                                              className={`text-xs leading-relaxed ${
                                                isPicked ? 'text-rose-100' : 'text-slate-600'
                                              }`}
                                            >
                                              {slot.subtitle}
                                            </p>
                                          </div>

                                          <div
                                            className={`pt-2 border-t flex items-center justify-between gap-2 text-[11px] font-mono ${
                                              isPicked
                                                ? 'border-rose-500/60 text-rose-100'
                                                : 'border-slate-200/80 text-slate-500'
                                            }`}
                                          >
                                            <span className="truncate">{slot.location}</span>
                                            <span className="font-bold shrink-0">
                                              {remainingSpots} spots left
                                            </span>
                                          </div>
                                        </button>

                                        {!isFull && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRepeatGroupSlotAcrossWeeks(
                                                slot.templateCode,
                                                dayObj.dayKey,
                                                slot.startTime,
                                                dayObj.dateIso,
                                                5
                                              )
                                            }
                                            className={`px-2.5 py-1.5 rounded-lg font-mono text-[10px] font-bold transition-colors cursor-pointer text-center ${
                                              repeatedWeeksCount >= 5
                                                ? 'bg-emerald-600 text-white'
                                                : 'bg-slate-100 hover:bg-rose-600 text-slate-700 hover:text-white border border-slate-200'
                                            }`}
                                            title="Book 5 weeks of this group session for this day and time (10% discount)"
                                          >
                                            {repeatedWeeksCount >= 5
                                              ? '✓ 5 Wks Selected (10% Off)'
                                              : `+ Repeat 5 Wks (${dayObj.dayNameShort}s ${formatHourSlotAmPm(
                                                  slot.startTime
                                                )} · 10% Off)`}
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {/* ============================================================= */}
                              {/* SELECTED GROUP TIMESLOT ACTION BAR & ADDITIONAL SESSIONS      */}
                              {/* ============================================================= */}
                              {selectedGroupSlots.length > 0 && (
                                <div className="mt-3 rounded-xl border-2 border-emerald-500 bg-emerald-50/80 p-3.5 sm:p-4 space-y-3 shadow-xs">
                                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                    <div className="space-y-0.5">
                                      <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-bold text-emerald-800">
                                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                        <span>
                                          Timeslot Selected · Book More Group Sessions or Proceed to Payment
                                        </span>
                                      </div>
                                      <div className="text-xs sm:text-sm font-bold text-slate-900">
                                        {selectedGroupSlots.length} group session
                                        {selectedGroupSlots.length === 1 ? '' : 's'} selected across{' '}
                                        {new Set(selectedGroupSlots.map((s) => s.dateIso)).size} date
                                        {new Set(selectedGroupSlots.map((s) => s.dateIso)).size === 1
                                          ? ''
                                          : 's'}
                                        {selectedGroupSlots.length < 5
                                          ? ` — add ${
                                              5 - selectedGroupSlots.length
                                            } more for 10% OFF (5-Session Pack)`
                                          : selectedGroupSlots.length < 10
                                            ? ` — 10% OFF unlocked! Add ${
                                                10 - selectedGroupSlots.length
                                              } more for 15% OFF`
                                            : ' — Maximum 15% Volume Discount unlocked!'}
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                      {(() => {
                                        const latestSlot =
                                          selectedGroupSlots[selectedGroupSlots.length - 1] ||
                                          selectedGroupSlots[0];
                                        const latestMonIdx = getMondayZeroBasedIndex(
                                          latestSlot.dateIso
                                        );
                                        const latestDayMeta =
                                          DAYS_OF_WEEK_META[latestMonIdx] || DAYS_OF_WEEK_META[0];
                                        const remainingCount = groupHorizonDays.filter(
                                          (d) =>
                                            d.dateIso >= dayObj.dateIso &&
                                            d.dayKey === latestDayMeta.key &&
                                            d.slots.some(
                                              (s) =>
                                                s.startTime === latestSlot.startTime &&
                                                s.status === 'open' &&
                                                s.bookedCount < s.maxCapacity &&
                                                !selectedGroupSlots.some((sel) => sel.id === s.id)
                                            )
                                        ).length;

                                        return (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setIsAdditionalGroupSessionsPickerOpen((prev) => !prev)
                                            }
                                            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
                                              isAdditionalGroupSessionsPickerOpen
                                                ? 'bg-slate-900 text-white'
                                                : 'bg-rose-600 hover:bg-rose-500 text-white'
                                            }`}
                                          >
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>Book Additional Sessions</span>
                                            {remainingCount > 0 && (
                                              <span className="px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-mono">
                                                +{ Math.min(4, remainingCount) } More Available
                                              </span>
                                            )}
                                            {isAdditionalGroupSessionsPickerOpen ? (
                                              <ChevronUp className="w-3.5 h-3.5" />
                                            ) : (
                                              <ChevronDown className="w-3.5 h-3.5" />
                                            )}
                                          </button>
                                        );
                                      })()}

                                      <button
                                        type="button"
                                        onClick={() => {
                                          const el = document.getElementById(
                                            'guided-booking-payment-section'
                                          );
                                          if (el) {
                                            scrollToElementInView(el);
                                          }
                                        }}
                                        className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                      >
                                        <CreditCard className="w-3.5 h-3.5" />
                                        <span>Proceed to Payment ↓</span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Expandable Multi-Session Picker Drawer for Group Sessions */}
                                  {isAdditionalGroupSessionsPickerOpen &&
                                    (() => {
                                      const anchorSlot =
                                        selectedGroupSlots.find(
                                          (s) => s.dateIso === dayObj.dateIso
                                        ) ||
                                        selectedGroupSlots[selectedGroupSlots.length - 1] ||
                                        selectedGroupSlots[0];
                                      if (!anchorSlot) return null;

                                      const anchorMonIdx = getMondayZeroBasedIndex(
                                        anchorSlot.dateIso
                                      );
                                      const anchorDayMeta =
                                        DAYS_OF_WEEK_META[anchorMonIdx] || DAYS_OF_WEEK_META[0];
                                      const anchorTimeWindow = formatSlotTimeFromAndTill(
                                        anchorSlot.startTime,
                                        anchorSlot.durationMinutes || 60
                                      );

                                      const matchingWeeklyGroupSessions = groupHorizonDays
                                        .filter((d) => d.dayKey === anchorDayMeta.key)
                                        .map((d) => {
                                          const matchingSlot = d.slots.find(
                                            (s) =>
                                              s.startTime === anchorSlot.startTime &&
                                              s.status === 'open' &&
                                              s.bookedCount < s.maxCapacity
                                          );
                                          return matchingSlot ? { day: d, slot: matchingSlot } : null;
                                        })
                                        .filter(
                                          (
                                            item
                                          ): item is {
                                            day: (typeof groupHorizonDays)[number];
                                            slot: (typeof groupHorizonDays)[number]['slots'][number];
                                          } => item !== null
                                        )
                                        .slice(0, 5);

                                      return (
                                        <div className="pt-3 border-t border-emerald-200/90 space-y-3">
                                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div>
                                              <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-rose-900 block">
                                                Available Sessions for {anchorSlot.offerTitle} (
                                                {anchorDayMeta.fullLabel}s ·{' '}
                                                {anchorTimeWindow.rangeLabel})
                                              </span>
                                              <p className="text-xs text-slate-600">
                                                Click any upcoming weekly date below to add or remove
                                                it from your group booking, or use the quick 5-week
                                                button.
                                              </p>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleRepeatGroupSlotAcrossWeeks(
                                                    '',
                                                    anchorDayMeta.key,
                                                    anchorSlot.startTime,
                                                    anchorSlot.dateIso,
                                                    5
                                                  )
                                                }
                                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-mono text-[11px] font-bold cursor-pointer"
                                              >
                                                + Select All 5 Weeks (10% Off)
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleAutoSelectGroupTargetCount(10)}
                                                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-mono text-[11px] font-bold cursor-pointer"
                                              >
                                                + 10 Group Sessions (15% Off)
                                              </button>
                                            </div>
                                          </div>

                                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2">
                                            {matchingWeeklyGroupSessions.map(
                                              ({ day: candDay, slot: candSlot }, wIdx) => {
                                                const isAlreadySelected = selectedGroupSlots.some(
                                                  (s) => s.id === candSlot.id
                                                );
                                                return (
                                                  <button
                                                    key={candSlot.id}
                                                    type="button"
                                                    onClick={() => handleToggleGroupSlot(candSlot)}
                                                    className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                                                      isAlreadySelected
                                                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                                                        : 'border-slate-200 bg-white hover:border-rose-500 text-slate-900'
                                                    }`}
                                                  >
                                                    <div className="space-y-0.5">
                                                      <div className="flex items-center justify-between gap-1">
                                                        <span
                                                          className={`text-[10px] font-mono uppercase font-bold ${
                                                            isAlreadySelected
                                                              ? 'text-emerald-100'
                                                              : 'text-rose-700'
                                                          }`}
                                                        >
                                                          Week {wIdx + 1} · {candDay.dayNameShort}
                                                        </span>
                                                        <span
                                                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                                                            isAlreadySelected
                                                              ? 'bg-white text-emerald-800'
                                                              : 'bg-rose-50 text-rose-700'
                                                          }`}
                                                        >
                                                          {isAlreadySelected ? '✓ Added' : '+ Add'}
                                                        </span>
                                                      </div>
                                                      <div className="font-mono text-xs font-bold">
                                                        {candDay.readableLabel}
                                                      </div>
                                                    </div>
                                                    <div
                                                      className={`pt-1 border-t text-[10px] font-mono flex items-center justify-between ${
                                                        isAlreadySelected
                                                          ? 'border-emerald-500 text-emerald-100'
                                                          : 'border-slate-100 text-slate-600'
                                                      }`}
                                                    >
                                                      <span>{anchorTimeWindow.rangeLabel}</span>
                                                      <span className="font-bold">
                                                        {formatGBP(
                                                          candSlot.pricePence * groupSpotsPerSession
                                                        )}
                                                      </span>
                                                    </div>
                                                  </button>
                                                );
                                              }
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}

                                  {/* Selected Group Dates Boxes + Change Day & Time Up to 24h Before */}
                                  <div className="pt-2.5 border-t border-emerald-200/90 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-emerald-900">
                                        Dates Selected (
                                        {new Set(selectedGroupSlots.map((s) => s.dateIso)).size}{' '}
                                        {new Set(selectedGroupSlots.map((s) => s.dateIso)).size === 1
                                          ? 'Date'
                                          : 'Dates'}{' '}
                                        · {selectedGroupSlots.length}{' '}
                                        {selectedGroupSlots.length === 1
                                          ? 'Group Session'
                                          : 'Group Sessions'}{' '}
                                        Total):
                                      </span>
                                      <span className="text-[10px] font-mono text-emerald-800">
                                        Click any date box to view that day · Change day/time up to 24h before
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
                                      {Array.from(
                                        new Set(selectedGroupSlots.map((s) => s.dateIso))
                                      )
                                        .sort()
                                        .map((selectedDateIso) => {
                                          const slotsForDate = selectedGroupSlots.filter(
                                            (s) => s.dateIso === selectedDateIso
                                          );
                                          const primarySlot = slotsForDate[0];
                                          const isCurr = selectedDateIso === dayObj.dateIso;
                                          const calParts = getCalendarBoxDateParts(selectedDateIso);
                                          const eligibility = primarySlot
                                            ? canChangeBookingUpTo24HoursBefore(
                                                primarySlot.dateIso,
                                                primarySlot.startTime
                                              )
                                            : { allowed: true };

                                          return (
                                            <div
                                              key={`selected_group_date_box_${selectedDateIso}`}
                                              className={`p-2 rounded-xl border-2 transition-all flex flex-col justify-between gap-1.5 ${
                                                isCurr
                                                  ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                                                  : 'border-emerald-500 bg-white hover:border-rose-500 text-slate-900 shadow-xs'
                                              }`}
                                            >
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const matchingHorizon = groupHorizonDays.find(
                                                    (d) => d.dateIso === selectedDateIso
                                                  );
                                                  if (matchingHorizon) {
                                                    setGroupStartOffsetDays(
                                                      Math.floor(matchingHorizon.dayOffset / 7) * 7
                                                    );
                                                  }
                                                  setSelectedGroupDateIso(selectedDateIso);
                                                }}
                                                className="text-left flex items-center gap-2 cursor-pointer w-full"
                                              >
                                                <div
                                                  className={`w-9 h-9 rounded-lg flex flex-col items-center justify-center shrink-0 font-mono ${
                                                    isCurr
                                                      ? 'bg-rose-800 text-white'
                                                      : 'bg-emerald-100 text-emerald-950'
                                                  }`}
                                                >
                                                  <span className="text-[8px] font-bold uppercase leading-none">
                                                    {calParts.monthShort}
                                                  </span>
                                                  <span className="text-xs font-bold leading-tight">
                                                    {calParts.dayNumber}
                                                  </span>
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                  <div className="text-[11px] font-bold truncate">
                                                    {formatReadableDayLabel(selectedDateIso)}
                                                  </div>
                                                  <div
                                                    className={`text-[10px] font-mono truncate ${
                                                      isCurr
                                                        ? 'text-rose-100'
                                                        : 'text-emerald-700 font-bold'
                                                    }`}
                                                  >
                                                    {slotsForDate.length}{' '}
                                                    {slotsForDate.length === 1 ? 'slot' : 'slots'} ·{' '}
                                                    {slotsForDate
                                                      .map(
                                                        (s) =>
                                                          formatSlotTimeFromAndTill(
                                                            s.startTime,
                                                            s.durationMinutes
                                                          ).rangeLabel
                                                      )
                                                      .join(', ')}
                                                  </div>
                                                </div>
                                              </button>

                                              {primarySlot && (
                                                <div
                                                  className={`pt-1 border-t flex items-center justify-between gap-1 ${
                                                    isCurr
                                                      ? 'border-rose-500/60'
                                                      : 'border-slate-100'
                                                  }`}
                                                >
                                                  {eligibility.allowed ? (
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        handleStartChangeSelectedGroupSlot(
                                                          primarySlot
                                                        )
                                                      }
                                                      className={`w-full px-1.5 py-1 rounded font-mono text-[9px] font-bold uppercase transition-colors cursor-pointer text-center ${
                                                        isCurr
                                                          ? 'bg-white text-rose-700 hover:bg-rose-50'
                                                          : 'bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white'
                                                      }`}
                                                      title="Change day and time up to 24 hours before the scheduled time"
                                                    >
                                                      Change Day &amp; Time
                                                    </button>
                                                  ) : (
                                                    <span
                                                      className={`w-full px-1.5 py-0.5 rounded font-mono text-[9px] text-center ${
                                                        isCurr
                                                          ? 'bg-rose-800/80 text-rose-200'
                                                          : 'bg-slate-100 text-slate-500'
                                                      }`}
                                                    >
                                                      &lt;24h Notice Locked
                                                    </span>
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                    </div>

                                    {/* Inline Group Day & Time Rescheduler Panel */}
                                    {groupReschedulingTarget && (
                                      <div className="mt-2 p-3.5 rounded-xl border-2 border-rose-600 bg-white space-y-3 shadow-xs">
                                        <div className="flex items-center justify-between gap-2">
                                          <div>
                                            <div className="text-[10px] font-mono uppercase tracking-wider font-bold text-rose-700">
                                              Change Group Session Day &amp; Time · Allowed Up to 24 Hours Before
                                            </div>
                                            <div className="text-xs font-bold text-slate-900">
                                              Changing {groupReschedulingTarget.offerTitle} from{' '}
                                              {formatReadableDayLabel(
                                                groupReschedulingTarget.currentDateIso
                                              )}{' '}
                                              at{' '}
                                              {formatHourSlotAmPm(
                                                groupReschedulingTarget.currentStartTime
                                              )}
                                            </div>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => setGroupReschedulingTarget(null)}
                                            className="p-1 rounded-md text-slate-400 hover:text-slate-800 cursor-pointer"
                                          >
                                            <X className="w-4 h-4" />
                                          </button>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                                          <div>
                                            <label className="block text-[10px] font-mono uppercase font-bold text-slate-700 mb-1">
                                              Select New Day
                                            </label>
                                            <select
                                              value={groupReschedulingTarget.newDateIso}
                                              onChange={(e) => {
                                                const nextDate = e.target.value;
                                                const dayMatch = groupHorizonDays.find(
                                                  (d) => d.dateIso === nextDate
                                                );
                                                const firstOpen = dayMatch?.slots.find(
                                                  (sl) =>
                                                    sl.status === 'open' &&
                                                    sl.bookedCount < sl.maxCapacity
                                                );
                                                setGroupReschedulingTarget((prev) =>
                                                  prev
                                                    ? {
                                                        ...prev,
                                                        newDateIso: nextDate,
                                                        newSlotId:
                                                          firstOpen?.id || prev.newSlotId,
                                                      }
                                                    : null
                                                );
                                              }}
                                              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900"
                                            >
                                              {groupHorizonDays
                                                .filter((d) => d.openCount > 0)
                                                .map((d) => (
                                                  <option key={d.dateIso} value={d.dateIso}>
                                                    {d.fullHeader} ({d.openCount} open)
                                                  </option>
                                                ))}
                                            </select>
                                          </div>

                                          <div>
                                            <label className="block text-[10px] font-mono uppercase font-bold text-slate-700 mb-1">
                                              Select Scheduled Group Session
                                            </label>
                                            <select
                                              value={groupReschedulingTarget.newSlotId}
                                              onChange={(e) =>
                                                setGroupReschedulingTarget((prev) =>
                                                  prev
                                                    ? { ...prev, newSlotId: e.target.value }
                                                    : null
                                                )
                                              }
                                              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-mono font-bold text-slate-900"
                                            >
                                              {(
                                                groupHorizonDays.find(
                                                  (d) =>
                                                    d.dateIso === groupReschedulingTarget.newDateIso
                                                )?.slots || []
                                              )
                                                .filter(
                                                  (sl) =>
                                                    sl.status === 'open' &&
                                                    sl.bookedCount < sl.maxCapacity
                                                )
                                                .map((sl) => (
                                                  <option key={sl.id} value={sl.id}>
                                                    {sl.windowLabel} — {sl.offerTitle}
                                                  </option>
                                                ))}
                                            </select>
                                          </div>

                                          <div className="flex items-center gap-2">
                                            <button
                                              type="button"
                                              onClick={handleConfirmGroupDayTimeChange}
                                              className="flex-1 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                                            >
                                              Save New Day &amp; Time
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setGroupReschedulingTarget(null)}
                                              className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                    </div>
                  </div>

                  {/* Core Group Training Schedule section removed */}

                  {/* Quick Switch Banner to 1-to-1 Booking when in Combined ('both') mode */}
                  {step === 'both' && (
                    <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-mono uppercase tracking-wider font-bold text-indigo-800">
                          Combine with {formatGBP(mainOneToOneOffering.pricePence)}/hr 1-to-1 Personal Training
                        </div>
                        <p className="text-xs text-slate-700">
                          Switch back to the{' '}
                          <strong className="text-slate-900">1-to-1 Session tab</strong> anytime to
                          choose a coaching offering and add 1-to-1 slots ({selectedOneToOneSlots.length}{' '}
                          1-to-1 session{selectedOneToOneSlots.length === 1 ? '' : 's'} currently selected).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBothActiveTab('1to1')}
                        className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>← Switch to 1-to-1 Session System</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Step 3 Multi-Session & Bulk Booking Volume Discounts section removed */}

              {/* ============================================================= */}
              {/* PAYMENT CHOICE & MANDATORY MIN 20% CARD DEPOSIT               */}
              {/* ============================================================= */}
              {(step === 'group' || step === 'both' || step === '1to1') && (
                <div
                  id="guided-booking-payment-section"
                  className="border-2 border-slate-900 rounded-xl p-4 sm:p-5 bg-slate-50 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-rose-700">
                        Step 4 · Payment Option &amp; Mandatory 20% Card Slot Security Deposit
                      </span>
                      <h4 className="font-display text-lg font-bold text-slate-900 uppercase">
                        Choose Card Now (100%) or Cash on the Day (Min 20% Card Deposit Now)
                      </h4>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-slate-900 text-emerald-400 font-mono text-xs font-bold">
                      Min 20% Card Deposit Required
                    </span>
                  </div>

                  {/* Itemized Sessions Included in Payment — Quick Bin Remove Button */}
                  <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-slate-600">
                        Sessions Included in This Payment ({activeSelectedSlots.length})
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Wrong time or class? Click the bin icon to remove it instantly.
                      </span>
                    </div>

                    {activeSelectedSlots.length === 0 ? (
                      <div className="p-3 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-600">
                        No sessions currently selected. Choose a session from the booking timetable above.
                      </div>
                    ) : (
                      <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                        {activeSelectedSlots.map((slot) => {
                          const isGroupSlot = activeGroupList.some((g) => g.id === slot.id);
                          const lineTotalPence = isGroupSlot
                            ? slot.pricePence * groupSpotsPerSession
                            : slot.pricePence;

                          return (
                            <div
                              key={`payment_item_${slot.id}`}
                              className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold shrink-0 ${
                                    isGroupSlot
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-indigo-100 text-indigo-800'
                                  }`}
                                >
                                  {isGroupSlot ? 'Group' : '1-to-1'}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">
                                    {slot.offerTitle}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500">
                                    {formatReadableDayLabel(slot.dateIso)} ·{' '}
                                    {formatSlotTimeFromAndTill(slot.startTime, slot.durationMinutes).rangeLabel}
                                    {isGroupSlot && groupSpotsPerSession > 1
                                      ? ` · ${groupSpotsPerSession} spots`
                                      : ''}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono font-bold text-slate-900 tabular-nums">
                                  {formatGBP(lineTotalPence)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    isGroupSlot
                                      ? handleToggleGroupSlot(slot)
                                      : handleToggleOneToOneSlot(slot)
                                  }
                                  className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Remove booking"
                                  aria-label={`Remove ${slot.offerTitle} on ${formatReadableDayLabel(
                                    slot.dateIso
                                  )} at ${formatHourSlotAmPm(slot.startTime)}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Payment Method Toggle Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card_full')}
                      className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer space-y-1.5 ${
                        paymentMethod === 'card_full'
                          ? 'border-slate-900 bg-white shadow-xs'
                          : 'border-slate-200 bg-white/70 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <CreditCard className="w-4 h-4 text-indigo-600" />
                          <span>Pay in Full via Card Now (100%)</span>
                        </span>
                        {paymentMethod === 'card_full' && (
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] uppercase">
                            Selected
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Pay 100% of your discounted booking total (
                        {formatGBP(pricingBreakdown.totalAfterDiscountPence)}) by card today.
                        Nothing left to pay on the day.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash_on_day')}
                      className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer space-y-1.5 ${
                        paymentMethod === 'cash_on_day'
                          ? 'border-emerald-700 bg-emerald-50/40 shadow-xs'
                          : 'border-slate-200 bg-white/70 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <Wallet className="w-4 h-4 text-emerald-600" />
                          <span>Cash on the Day (20% Card Deposit Now)</span>
                        </span>
                        {paymentMethod === 'cash_on_day' && (
                          <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-mono text-[10px] uppercase">
                            Selected
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Secure your slot(s) with a mandatory minimum{' '}
                        <strong className="text-slate-900">20% card deposit now</strong> (
                        {formatGBP(Math.round(pricingBreakdown.totalAfterDiscountPence * 0.2))}) and
                        pay the remaining 80% in cash on the day.
                      </p>
                    </button>
                  </div>

                  {/* Optional Deposit Percentage Selector when Cash on Day is chosen (minimum 20%) */}
                  {paymentMethod === 'cash_on_day' && (
                    <div className="p-3.5 rounded-xl bg-emerald-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-mono uppercase text-emerald-300 font-bold">
                          Mandatory Card Deposit to Secure Slot(s) (Minimum 20%)
                        </div>
                        <p className="text-emerald-100">
                          We charge {pricingBreakdown.effectiveDepositPercent}% (
                          {formatGBP(pricingBreakdown.cardChargedNowPence)}) to your card today and
                          you pay {formatGBP(pricingBreakdown.cashDueOnDayPence)} cash on the day.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {[20, 30, 50].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setCashDayDepositPercent(pct)}
                            className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-bold cursor-pointer ${
                              cashDayDepositPercent === pct
                                ? 'bg-emerald-400 text-slate-950'
                                : 'bg-emerald-900 text-emerald-200 hover:bg-emerald-800'
                            }`}
                          >
                            {pct}% Deposit
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Live Pricing & Deposit Summary Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
                    <div>
                      <div className="text-[11px] font-mono uppercase text-slate-500">
                        Standard Subtotal
                      </div>
                      <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                        {formatGBP(pricingBreakdown.rawSubtotalPence)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {step === 'both'
                          ? `${pricingBreakdown.oneToOneCount} 1-to-1 + ${pricingBreakdown.groupCount} Group`
                          : step === 'group'
                            ? `${pricingBreakdown.sessionCount} sessions × ${groupSpotsPerSession} spot(s)`
                            : `${pricingBreakdown.sessionCount} × ${formatGBP(
                                activeOneToOneOffer?.pricePence || 2500
                              )}`}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-mono uppercase text-slate-500">
                        Volume Discount
                      </div>
                      <div className="font-mono text-base font-bold text-emerald-700 tabular-nums">
                        -{formatGBP(pricingBreakdown.discountSavedPence)}
                      </div>
                      <div className="text-[11px] text-emerald-700 font-medium">
                        {pricingBreakdown.discountMeta.tierLabel}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-mono uppercase text-slate-500">
                        Card Due Today ({pricingBreakdown.effectiveDepositPercent}%)
                      </div>
                      <div className="font-mono text-lg font-bold text-indigo-700 tabular-nums">
                        {formatGBP(pricingBreakdown.cardChargedNowPence)}
                      </div>
                      <div className="text-[11px] text-slate-500">Charged via card now</div>
                    </div>

                    <div>
                      <div className="text-[11px] font-mono uppercase text-slate-500">
                        Cash Due on Day
                      </div>
                      <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                        {formatGBP(pricingBreakdown.cashDueOnDayPence)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {pricingBreakdown.cashDueOnDayPence > 0
                          ? `${100 - pricingBreakdown.effectiveDepositPercent}% balance at studio`
                          : 'Paid in full today'}
                      </div>
                    </div>
                  </div>

                  {/* Client Name + Card Details Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-1">
                      <label className="block text-[11px] font-mono uppercase text-slate-600 font-semibold mb-1">
                        Your Name
                      </label>
                      <input
                        type="text"
                        value={clientNameInput}
                        onChange={(e) => setClientNameInput(e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <label className="block text-[11px] font-mono uppercase text-slate-600 font-semibold mb-1">
                        Card Number
                      </label>
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase text-slate-600 font-semibold mb-1">
                        Expiry
                      </label>
                      <input
                        type="text"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase text-slate-600 font-semibold mb-1">
                        CVC
                      </label>
                      <input
                        type="text"
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>

                  {/* Prompt at Bottom Payment Section: How Many More Sessions Needed for a Discount */}
                  <div className="rounded-xl border-2 border-indigo-600 bg-indigo-50/90 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-bold text-indigo-800">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        <span>
                          {pricingBreakdown.sessionCount < 10
                            ? 'Book Additional Sessions to Unlock Volume Discounts'
                            : 'Maximum 15% Volume Discount Applied!'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-slate-900">
                        {pricingBreakdown.sessionCount === 0 ? (
                          <>
                            You have <span className="text-indigo-700">0 sessions</span> selected —
                            book <span className="text-indigo-700">3 sessions for 5% OFF</span>,{' '}
                            <span className="text-indigo-700">5 sessions for 10% OFF</span> (save{' '}
                            {formatGBP(pricingBreakdown.fivePackSavingsPence)}), or{' '}
                            <span className="text-indigo-700">10 sessions for 15% OFF</span> (save{' '}
                            {formatGBP(pricingBreakdown.tenPackSavingsPence)})!
                          </>
                        ) : pricingBreakdown.sessionCount < 3 ? (
                          <>
                            Book{' '}
                            <span className="text-indigo-700 underline">
                              {3 - pricingBreakdown.sessionCount} more{' '}
                              {3 - pricingBreakdown.sessionCount === 1 ? 'session' : 'sessions'}
                            </span>{' '}
                            for <span className="text-emerald-700">5% OFF</span>,{' '}
                            <span className="text-indigo-700 underline">
                              {5 - pricingBreakdown.sessionCount} more{' '}
                              {5 - pricingBreakdown.sessionCount === 1 ? 'session' : 'sessions'}
                            </span>{' '}
                            for <span className="text-emerald-700">10% OFF</span> (save{' '}
                            {formatGBP(pricingBreakdown.fivePackSavingsPence)}), or{' '}
                            <span className="text-indigo-700 underline">
                              {10 - pricingBreakdown.sessionCount} more
                            </span>{' '}
                            for <span className="text-emerald-700">15% OFF</span>!
                          </>
                        ) : pricingBreakdown.sessionCount < 5 ? (
                          <>
                            5% Multi-Buy Discount active! Book just{' '}
                            <span className="text-indigo-700 underline">
                              {5 - pricingBreakdown.sessionCount} more{' '}
                              {5 - pricingBreakdown.sessionCount === 1 ? 'session' : 'sessions'}
                            </span>{' '}
                            (5 total) to unlock <span className="text-emerald-700">10% OFF</span> —
                            or{' '}
                            <span className="text-indigo-700 underline">
                              {10 - pricingBreakdown.sessionCount} more{' '}
                              {10 - pricingBreakdown.sessionCount === 1 ? 'session' : 'sessions'}
                            </span>{' '}
                            (10 total) for <span className="text-emerald-700">15% OFF</span>!
                          </>
                        ) : pricingBreakdown.sessionCount < 10 ? (
                          <>
                            10% Volume Discount active! Book{' '}
                            <span className="text-indigo-700 underline">
                              {10 - pricingBreakdown.sessionCount} more{' '}
                              {10 - pricingBreakdown.sessionCount === 1 ? 'session' : 'sessions'}
                            </span>{' '}
                            (10 total) to unlock our maximum{' '}
                            <span className="text-emerald-700">15% OFF discount</span> (save{' '}
                            {formatGBP(pricingBreakdown.tenPackSavingsPence)})!
                          </>
                        ) : (
                          <>
                            You have unlocked the maximum{' '}
                            <span className="text-emerald-700">15% OFF discount</span> across all{' '}
                            {pricingBreakdown.sessionCount} sessions (saving{' '}
                            {formatGBP(pricingBreakdown.discountSavedPence)})!
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAdditionalSessionsPickerOpen(true);
                          const el = document.getElementById('guided-booking-modal-title');
                          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Book Additional Sessions</span>
                      </button>

                      {pricingBreakdown.sessionCount < 5 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              step === 'group' ||
                              (step === 'both' && bothActiveTab === 'group')
                            ) {
                              handleAutoSelectGroupTargetCount(5);
                            } else {
                              handleAutoSelectOneToOneTargetCount(5);
                            }
                          }}
                          className="px-3 py-2 rounded-lg bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            Add {5 - pricingBreakdown.sessionCount} More for 10% Off
                          </span>
                        </button>
                      )}

                      {pricingBreakdown.sessionCount < 10 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              step === 'group' ||
                              (step === 'both' && bothActiveTab === 'group')
                            ) {
                              handleAutoSelectGroupTargetCount(10);
                            } else {
                              handleAutoSelectOneToOneTargetCount(10);
                            }
                          }}
                          className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            Add {10 - pricingBreakdown.sessionCount} More for 15% Off
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {validationError && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                      {validationError}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>
                        Instant studio confirmation · Minimum 20% card deposit secures your diary
                        slot(s).
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || activeSelectedSlots.length === 0}
                      className={`px-6 py-3 rounded-xl font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors ${
                        isSubmitting || activeSelectedSlots.length === 0
                          ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                          : step === 'both'
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-sm'
                            : step === 'group'
                              ? 'bg-rose-600 hover:bg-rose-500 text-white cursor-pointer shadow-sm'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer shadow-sm'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {isSubmitting
                          ? 'Securing Slot(s)...'
                          : paymentMethod === 'card_full'
                            ? `Book ${pricingBreakdown.sessionCount} ${
                                step === 'both'
                                  ? 'Combined'
                                  : step === 'group'
                                    ? 'Group'
                                    : '1-to-1'
                              } Session(s) · Pay ${formatGBP(pricingBreakdown.cardChargedNowPence)} Card Now`
                            : `Book ${pricingBreakdown.sessionCount} ${
                                step === 'both'
                                  ? 'Combined'
                                  : step === 'group'
                                    ? 'Group'
                                    : '1-to-1'
                              } Session(s) · Pay ${formatGBP(pricingBreakdown.cardChargedNowPence)} (${pricingBreakdown.effectiveDepositPercent}% Card Deposit)`}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
