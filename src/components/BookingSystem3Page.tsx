import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Layers,
  MapPin,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  Booking,
  BookingType,
  DiarySlot,
  MemberProfile,
  OfferCategory,
  TrainingOffer,
} from '../types';
import {
  formatLocalIsoDate,
  generateCalendarWeeks,
  getMergedCalendarSlotsForWeeks,
} from '../data/seedData';
import { syncSessionsToGoogleCalendarOneClick } from './GoogleCalendarSyncPanel';
import { UkDateInput } from './UkDateInput';
import {
  BESPOKE_SCHEDULE_UPDATED_EVENT,
  clearBespokeSchedule,
  DAYS_OF_WEEK_META,
  DEFAULT_FOUR_ONE_TO_ONE_OFFERS,
  loadBespokeSchedule,
  loadOneToOneAdminConfig,
  materializeOneToOneBlockAsDiarySlot,
  OfferAdminConfigItem,
  OneToOneAdminConfigStore,
  saveBespokeSchedule,
} from '../utils/oneToOneAvailability';

export type BookingSystemMode = '1to1' | 'group' | 'both';

export interface CartSessionItem {
  slot: DiarySlot;
  stationId: string;
  stationLabel: string;
  focusGoal?: string;
}

export interface ExpressCheckoutPayload {
  items: CartSessionItem[];
  bookingType: BookingType;
  spotsPerSlot: number;
  selectedMateUid: string;
  customMateName: string;
  splitPaymentWithMate: boolean;
  packTier: 'drop_in' | 'pack_5' | 'pack_10';
  shareWithCommunity: boolean;
  sendMateInviteMessage: boolean;
}

interface BookingSystem3PageProps {
  slots: DiarySlot[];
  offers: TrainingOffer[];
  bookings: Booking[];
  bookingsBySlotId: Record<string, Booking[]>;
  members: MemberProfile[];
  currentUserUid?: string;
  currentUserName?: string;
  onExpressBatchCheckout: (payload: ExpressCheckoutPayload) => Promise<boolean>;
  onOpenClassicModal: (slot: DiarySlot, preferredMode?: BookingType) => void;
  onCancelBooking: (booking: Booking) => void;
  onRescheduleBooking?: (
    booking: Booking,
    newDateIso: string,
    newStartTime: string,
    newSlot?: DiarySlot
  ) => Promise<boolean>;
  onToggleBookingPrivacy?: (booking: Booking) => void;
  onSignInRequest: () => void;
  onBackToLanding?: () => void;
  initialCategoryFilter?: 'all' | OfferCategory;
  initialSystemMode?: BookingSystemMode;
  onSystemModeChange?: (mode: BookingSystemMode) => void;
  onOpenSessionTypeChoiceModal?: () => void;
  onJumpToHomepageRaundsGroupSchedule?: () => void;
  onSyncBookingToGoogleCalendar?: (bookingId: string) => void;
}

const DAILY_ONE_TO_ONE_TEMPLATES: {
  code: string;
  startTime: string;
  title: string;
  category: OfferCategory;
  pricePence: number;
  durationMinutes: number;
  location: string;
}[] = [
  {
    code: '0600_1to1',
    startTime: '06:00',
    title: '1-to-1 Personal Training — Early Morning Strength & Technique',
    category: 'strength',
    pricePence: 2500,
    durationMinutes: 60,
    location: 'Collett Private Studio — 1-to-1 Pod 1',
  },
  {
    code: '0800_1to1',
    startTime: '08:00',
    title: '1-to-1 Personal Training — Hyrox & Functional Conditioning',
    category: 'duo',
    pricePence: 2500,
    durationMinutes: 60,
    location: 'Collett Private Studio — 1-to-1 Pod 1',
  },
  {
    code: '1000_1to1',
    startTime: '10:00',
    title: '1-to-1 Personal Training — Fat Loss, Nutrition & Learn to Lift',
    category: 'nutrition_group',
    pricePence: 2500,
    durationMinutes: 60,
    location: 'Collett Private Studio — 1-to-1 Pod 1',
  },
  {
    code: '1330_1to1',
    startTime: '13:30',
    title: '1-to-1 Personal Training — Running Stamina & Athletic Strength',
    category: 'running_club',
    pricePence: 2500,
    durationMinutes: 60,
    location: 'Collett Private Studio — 1-to-1 Pod 1',
  },
  {
    code: '1700_1to1',
    startTime: '17:00',
    title: '1-to-1 Personal Training — Evening Peak Strength & Conditioning',
    category: 'strength',
    pricePence: 2500,
    durationMinutes: 60,
    location: 'Collett Private Studio — 1-to-1 Pod 1',
  },
];

const RAUNDS_WEEKLY_GROUP_TEMPLATES: {
  dayIndex: number; // 0 = Mon .. 4 = Fri
  code: string;
  startTime: string;
  title: string;
  category: OfferCategory;
  maxCapacity: number;
  defaultBooked: number;
}[] = [
  {
    dayIndex: 0,
    code: 'mon_0630',
    startTime: '06:30',
    title: '£6/hr Group: Leg Work (with 1-to-1 Trainer Feedback)',
    category: 'strength',
    maxCapacity: 8,
    defaultBooked: 3,
  },
  {
    dayIndex: 0,
    code: 'mon_1900',
    startTime: '19:00',
    title: '£6/hr Group: Chest & Arms (with 1-to-1 Trainer Feedback)',
    category: 'strength',
    maxCapacity: 8,
    defaultBooked: 4,
  },
  {
    dayIndex: 1,
    code: 'tue_0630',
    startTime: '06:30',
    title: '£6/hr Group: Aerobic Exercise (with 1-to-1 Trainer Feedback)',
    category: 'running_club',
    maxCapacity: 10,
    defaultBooked: 2,
  },
  {
    dayIndex: 1,
    code: 'tue_1900',
    startTime: '19:00',
    title: '£6/hr Group: Muscle Toning Exercise (with 1-to-1 Trainer Feedback)',
    category: 'nutrition_group',
    maxCapacity: 10,
    defaultBooked: 4,
  },
  {
    dayIndex: 2,
    code: 'wed_0630',
    startTime: '06:30',
    title: '£6/hr Group: Chest & Arms (with 1-to-1 Trainer Feedback)',
    category: 'strength',
    maxCapacity: 8,
    defaultBooked: 3,
  },
  {
    dayIndex: 2,
    code: 'wed_1900',
    startTime: '19:00',
    title: '£6/hr Group: Leg Workout (with 1-to-1 Trainer Feedback)',
    category: 'strength',
    maxCapacity: 8,
    defaultBooked: 5,
  },
  {
    dayIndex: 3,
    code: 'thu_0630',
    startTime: '06:30',
    title: '£6/hr Group: Freestyle Individual Workout (1-to-1 Trainer Feedback)',
    category: 'strength',
    maxCapacity: 8,
    defaultBooked: 2,
  },
  {
    dayIndex: 4,
    code: 'fri_0630',
    startTime: '06:30',
    title: '£6/hr Group: Core Exercise Workout & Hyrox (1-to-1 Feedback)',
    category: 'duo',
    maxCapacity: 10,
    defaultBooked: 4,
  },
];

export function isOneToOneDiarySlot(slot: DiarySlot): boolean {
  if (slot.id.startsWith('pt_1to1_')) return true;
  if (slot.id.startsWith('raunds_') || slot.pricePence === 600) return false;
  if (slot.maxCapacity <= 2 || slot.category === 'duo') return true;
  if (slot.offerTitle.toLowerCase().includes('1-to-1') || slot.offerTitle.toLowerCase().includes('1-on-1')) {
    return true;
  }
  return false;
}

export function isRaundsGroupDiarySlot(slot: DiarySlot): boolean {
  return (
    slot.id.startsWith('raunds_') ||
    slot.pricePence === 600 ||
    slot.location.toLowerCase().includes('raunds')
  );
}

const CATEGORY_META: Record<
  OfferCategory,
  { label: string; shortLabel: string; coachNote: string }
> = {
  strength: {
    label: 'Strength & Barbell Coaching',
    shortLabel: 'Strength',
    coachNote: 'Progressive overload, compound lifts & recorded working weights',
  },
  duo: {
    label: 'Duo Partner PT (2-on-1)',
    shortLabel: 'Duo PT',
    coachNote: 'Train side-by-side with a mate — shared accountability & split rate',
  },
  nutrition_group: {
    label: 'Metabolic & Nutrition Squad',
    shortLabel: 'Nutrition & Fat Loss',
    coachNote: 'Conditioning circuits paired with weekly macro & body-comp check-ins',
  },
  running_club: {
    label: 'Running Club & Pace Intervals',
    shortLabel: 'Running Club',
    coachNote: 'Structured track/trail intervals & 5K/10K pace group progression',
  },
};

function formatGBP(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

function formatDateLong(dateIso: string): string {
  const parts = dateIso.split('-');
  if (parts.length !== 3) return dateIso;
  const dateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const weekday = dateObj.toLocaleDateString('en-GB', { weekday: 'long' });
  return `${weekday}, ${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
}

function formatDateShort(dateIso: string): string {
  const parts = dateIso.split('-');
  if (parts.length !== 3) return dateIso;
  return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
}

function getEndTime(startTime: string, durationMinutes: number): string {
  const [hh, mm] = startTime.split(':').map(Number);
  const totalMins = (hh || 0) * 60 + (mm || 0) + durationMinutes;
  const endH = Math.floor(totalMins / 60) % 24;
  const endM = totalMins % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

function stepIsoDate(dateIso: string, deltaDays: number): string {
  const parts = dateIso.split('-');
  if (parts.length !== 3) return dateIso;
  const dateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  dateObj.setDate(dateObj.getDate() + deltaDays);
  return formatLocalIsoDate(dateObj);
}

function downloadIcsForBookings(items: { title: string; dateIso: string; startTime: string; durationMinutes: number; location: string }[]) {
  if (items.length === 0) return;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//JSC PT & Performance//Booking System 3//EN',
    'CALSCALE:GREGORIAN',
  ];

  items.forEach((item, idx) => {
    const cleanDate = item.dateIso.replace(/-/g, '');
    const [hh, mm] = item.startTime.split(':').map(Number);
    const startStr = `${cleanDate}T${String(hh || 0).padStart(2, '0')}${String(mm || 0).padStart(2, '0')}00`;
    const endTime = getEndTime(item.startTime, item.durationMinutes);
    const [eh, em] = endTime.split(':').map(Number);
    const endStr = `${cleanDate}T${String(eh || 0).padStart(2, '0')}${String(em || 0).padStart(2, '0')}00`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:collett-pt-${cleanDate}-${idx}-${Date.now()}@collett-pt.local`,
      `DTSTAMP:${cleanDate}T080000Z`,
      `DTSTART:${startStr}`,
      `DTEND:${endStr}`,
      `SUMMARY:${item.title} — JSC PT & Performance`,
      `LOCATION:${item.location}`,
      'DESCRIPTION:Confirmed training session at JSC PT & Performance.',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `collett-pt-schedule-${items[0].dateIso}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const BookingSystem3Page: React.FC<BookingSystem3PageProps> = ({
  slots,
  offers,
  bookings,
  bookingsBySlotId,
  members,
  currentUserUid,
  onExpressBatchCheckout,
  onOpenClassicModal,
  onCancelBooking,
  onRescheduleBooking,
  onToggleBookingPrivacy,
  onSignInRequest,
  onBackToLanding,
  initialCategoryFilter = 'all',
  initialSystemMode = 'both',
  onSystemModeChange,
  onOpenSessionTypeChoiceModal,
  onJumpToHomepageRaundsGroupSchedule,
}) => {
  const todayIso = useMemo(() => formatLocalIsoDate(new Date()), []);
  const firstFutureDateIso = useMemo(() => stepIsoDate(todayIso, 1), [todayIso]);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => stepIsoDate(formatLocalIsoDate(new Date()), 1));
  const [ribbonStartOffsetDays, setRibbonStartOffsetDays] = useState<number>(0);
  const [rescheduleBookingTarget, setRescheduleBookingTarget] = useState<{
    booking: Booking;
    newDateIso: string;
    newStartTime: string;
  } | null>(null);

  // Separated Booking System Mode: '1to1' | 'group' | 'both'
  const [bookingSystemMode, setBookingSystemMode] = useState<BookingSystemMode>(initialSystemMode);
  const [groupSubFilter, setGroupSubFilter] = useState<'all_group' | 'raunds_6hr' | 'squad_pods'>('all_group');
  const [bothTrackFilter, setBothTrackFilter] = useState<'all_both' | 'only_1to1' | 'only_group'>('all_both');
  const [oneToOneCoachingFocus, setOneToOneCoachingFocus] = useState<string>(
    'Barbell Strength & Progressive Overload'
  );

  useEffect(() => {
    setBookingSystemMode(initialSystemMode);
    if (initialSystemMode === '1to1') {
      setBookingType('individual');
      setSpotsPerSlot(1);
    } else if (initialSystemMode === 'group') {
      setBookingType('group');
      setSpotsPerSlot(1);
    }
  }, [initialSystemMode]);

  const handleSelectBookingSystemMode = (nextMode: BookingSystemMode) => {
    setBookingSystemMode(nextMode);
    onSystemModeChange?.(nextMode);
    if (nextMode === '1to1') {
      setBookingType('individual');
      setSpotsPerSlot(1);
    } else if (nextMode === 'group') {
      setBookingType('group');
      setSpotsPerSlot(1);
    }
  };

  // Smart Filters
  const [selectedCategory, setSelectedCategory] = useState<'all' | OfferCategory>(
    initialCategoryFilter
  );

  useEffect(() => {
    setSelectedCategory(initialCategoryFilter);
  }, [initialCategoryFilter]);
  const [timeWindowFilter, setTimeWindowFilter] = useState<
    'all' | 'early_bird' | 'daytime' | 'evening_peak'
  >('all');
  const [onlyAvailableFilter, setOnlyAvailableFilter] = useState<boolean>(false);
  const [activeSubView, setActiveSubView] = useState<'scheduler' | 'my_bookings'>('scheduler');

  // Multi-Session Bespoke Schedule & Multi-Booking Checkout State
  const [cartItems, setCartItemsState] = useState<CartSessionItem[]>(() => loadBespokeSchedule());
  const setCartItems: React.Dispatch<React.SetStateAction<CartSessionItem[]>> = (updater) => {
    setCartItemsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveBespokeSchedule(next);
      return next;
    });
  };
  useEffect(() => {
    const syncBespoke = () => {
      const latest = loadBespokeSchedule();
      setCartItemsState((prev) => {
        if (
          prev.length === latest.length &&
          prev.every((p, idx) => p.slot.id === latest[idx]?.slot.id && p.stationId === latest[idx]?.stationId)
        ) {
          return prev;
        }
        return latest;
      });
    };
    window.addEventListener(BESPOKE_SCHEDULE_UPDATED_EVENT, syncBespoke);
    return () => window.removeEventListener(BESPOKE_SCHEDULE_UPDATED_EVENT, syncBespoke);
  }, []);
  const [bookingType, setBookingType] = useState<BookingType>('individual');
  const [spotsPerSlot, setSpotsPerSlot] = useState<number>(1);
  const [selectedMateUid, setSelectedMateUid] = useState<string>('none');
  const [customMateName, setCustomMateName] = useState<string>('');
  const [splitPaymentWithMate, setSplitPaymentWithMate] = useState<boolean>(true);
  const [packTier, setPackTier] = useState<'drop_in' | 'pack_5' | 'pack_10'>('drop_in');
  const [shareWithCommunity, setShareWithCommunity] = useState<boolean>(true);
  const [sendMateInviteMessage, setSendMateInviteMessage] = useState<boolean>(true);
  const [isCheckingOut, setIsCheckingOut] = useState<boolean>(false);
  const [lastConfirmedSummary, setLastConfirmedSummary] = useState<{
    count: number;
    totalPaidPence: number;
    items: CartSessionItem[];
  } | null>(null);
  const [expressCalendarSyncState, setExpressCalendarSyncState] = useState<{
    status: 'idle' | 'syncing' | 'synced' | 'error';
    htmlLink?: string;
    errorMessage?: string;
  }>({ status: 'idle' });

  // Waitlist state for full slots
  const [waitlistedSlotIds, setWaitlistedSlotIds] = useState<string[]>([]);

  // Live Admin-configurable 1-to-1 offer costs & training block availability
  const [oneToOneAdminConfig, setOneToOneAdminConfig] = useState<OneToOneAdminConfigStore>(() =>
    loadOneToOneAdminConfig()
  );

  useEffect(() => {
    const handleSync = () => {
      setOneToOneAdminConfig(loadOneToOneAdminConfig());
    };
    window.addEventListener('collett-1to1-config-updated', handleSync);
    return () => window.removeEventListener('collett-1to1-config-updated', handleSync);
  }, []);

  // Generate 4 weeks of merged calendar slots + dedicated 1-to-1 PT slots + £6/hr Raunds Mon-Fri Group slots
  const calendarWeeks = useMemo(() => generateCalendarWeeks(0, 4), []);
  const allMergedSlots = useMemo(() => {
    const baseMerged = getMergedCalendarSlotsForWeeks(calendarWeeks, slots, offers);
    const mapById = new Map<string, DiarySlot>();
    baseMerged.forEach((s) => {
      if (isOneToOneDiarySlot(s)) {
        const offerCfgList = Object.values(oneToOneAdminConfig.offersById) as OfferAdminConfigItem[];
        const matchingAdminOffer =
          oneToOneAdminConfig.offersById[s.offerId] ||
          offerCfgList.find((o) => o.category === s.category);
        mapById.set(s.id, {
          ...s,
          offerTitle: matchingAdminOffer ? matchingAdminOffer.title : s.offerTitle,
          pricePence: matchingAdminOffer ? matchingAdminOffer.pricePence : 2500,
          durationMinutes: matchingAdminOffer ? matchingAdminOffer.durationMinutes : 60,
        });
      } else {
        mapById.set(s.id, s);
      }
    });

    calendarWeeks.forEach((week) => {
      week.days.forEach((dayCell) => {
        if (dayCell.dateIso <= todayIso) return;
        const cleanDate = dayCell.dateIso.replace(/-/g, '');
        const [y, m, d] = dayCell.dateIso.split('-').map(Number);
        const actualDayIdx = (new Date(y, (m || 1) - 1, d || 1).getDay() + 6) % 7;
        const dayMeta = DAYS_OF_WEEK_META[actualDayIdx] || DAYS_OF_WEEK_META[0];
        const dayKey = dayMeta.key;

        // 1. Add the 4 Main 1-to-1 Training Offers across each configured daily Training Block
        DEFAULT_FOUR_ONE_TO_ONE_OFFERS.forEach((baseOffer) => {
          const liveOfferCfg = oneToOneAdminConfig.offersById[baseOffer.offerId] || baseOffer;
          const dayBlocks = liveOfferCfg.weeklyBlocksByDay[dayKey];
          if (!dayBlocks) return;

          dayBlocks.forEach((blockSlotCfg) => {
            if (blockSlotCfg.status === 'closed') return;

            const baseSlot = materializeOneToOneBlockAsDiarySlot(
              liveOfferCfg,
              dayKey,
              dayCell.dateIso,
              blockSlotCfg
            );
            const existingBookingsForSlot = (bookingsBySlotId[baseSlot.id] || []).filter(
              (b) => b.status === 'confirmed'
            );
            const bookedSpots = existingBookingsForSlot.reduce((acc, b) => acc + b.spotsBooked, 0);
            const isFull =
              blockSlotCfg.status === 'full' || bookedSpots >= baseSlot.maxCapacity;

            mapById.set(baseSlot.id, {
              ...baseSlot,
              bookedCount: isFull ? Math.max(baseSlot.maxCapacity, bookedSpots) : bookedSpots,
              status: isFull ? 'full' : 'open',
            });
          });
        });

        // 2. Add £6/hr Pre-Arranged Weekly Group Training Slots at 10 Park Rd, Raunds (Mon-Fri)
        const raundsTemplates = RAUNDS_WEEKLY_GROUP_TEMPLATES.filter(
          (t) => t.dayIndex === actualDayIdx
        );
        raundsTemplates.forEach((rt) => {
          const slotId = `raunds_${rt.code}_${cleanDate}`;
          if (!mapById.has(slotId)) {
            const existingBookingsForSlot = (bookingsBySlotId[slotId] || []).filter(
              (b) => b.status === 'confirmed'
            );
            const bookedSpots = existingBookingsForSlot.reduce((acc, b) => acc + b.spotsBooked, 0);
            mapById.set(slotId, {
              id: slotId,
              offerId: 'raunds_weekly_group_6gbp',
              offerTitle: rt.title,
              category: rt.category,
              dateIso: dayCell.dateIso,
              startTime: rt.startTime,
              durationMinutes: 60,
              pricePence: 600,
              maxCapacity: rt.maxCapacity,
              bookedCount: Math.min(rt.maxCapacity, rt.defaultBooked + bookedSpots),
              location: '10 Park Rd, Raunds, Wellingborough NN9 6JL',
              status: 'open',
              authorId: 'collett_trainer',
            });
          }
        });
      });
    });

    return Array.from(mapById.values()).sort((a, b) => {
      const cmpDate = a.dateIso.localeCompare(b.dateIso);
      return cmpDate !== 0 ? cmpDate : a.startTime.localeCompare(b.startTime);
    });
  }, [calendarWeeks, slots, offers, bookingsBySlotId, oneToOneAdminConfig]);

  // Helper to check if a slot belongs to the active Separated Booking System mode
  const matchesBookingSystemMode = useMemo(() => {
    return (slot: DiarySlot): boolean => {
      const is1to1 = isOneToOneDiarySlot(slot);
      const isRaunds = isRaundsGroupDiarySlot(slot);
      if (bookingSystemMode === '1to1') {
        return is1to1;
      }
      if (bookingSystemMode === 'group') {
        if (is1to1) return false;
        if (groupSubFilter === 'raunds_6hr') return isRaunds;
        if (groupSubFilter === 'squad_pods') return !isRaunds;
        return true;
      }
      // bookingSystemMode === 'both'
      if (bothTrackFilter === 'only_1to1') return is1to1;
      if (bothTrackFilter === 'only_group') return !is1to1;
      return true;
    };
  }, [bookingSystemMode, groupSubFilter, bothTrackFilter]);

  // Logged-in member profile for smart goal matching
  const currentMemberProfile = useMemo(
    () => members.find((m) => m.uid === currentUserUid),
    [members, currentUserUid]
  );

  const recommendedCategoryForUser = useMemo<OfferCategory>(() => {
    if (!currentMemberProfile) return 'strength';
    if (currentMemberProfile.goal === 'Weight Loss & Nutrition') return 'nutrition_group';
    if (currentMemberProfile.goal === 'Running Club') return 'running_club';
    if (currentMemberProfile.goal === 'Duo Sessions') return 'duo';
    return 'strength';
  }, [currentMemberProfile]);

  // 14-day horizontal date ribbon items (reflects open count for the active Booking System mode)
  const dateRibbonDays = useMemo(() => {
    const days: {
      dateIso: string;
      dayShort: string;
      dayNum: string;
      monthShort: string;
      openSlotsCount: number;
      lowestPricePence: number;
      userHasBooking: boolean;
      isToday: boolean;
    }[] = [];

    for (let i = 0; i < 14; i++) {
      const dIso = stepIsoDate(firstFutureDateIso, Math.max(0, ribbonStartOffsetDays) + i);
      const parts = dIso.split('-').map(Number);
      const dObj = new Date(parts[0], parts[1] - 1, parts[2]);
      const daySlots = allMergedSlots
        .filter((s) => s.dateIso === dIso)
        .filter(matchesBookingSystemMode);
      const openSlots = daySlots.filter((s) => s.status === 'open' && s.bookedCount < s.maxCapacity);
      const lowestPrice =
        openSlots.length > 0
          ? Math.min(...openSlots.map((s) => s.pricePence))
          : daySlots.length > 0
            ? Math.min(...daySlots.map((s) => s.pricePence))
            : 600;
      const userHasBooking = bookings.some(
        (b) =>
          b.dateIso === dIso &&
          b.status === 'confirmed' &&
          currentUserUid &&
          (b.userId === currentUserUid || b.partnerId === currentUserUid)
      );

      days.push({
        dateIso: dIso,
        dayShort: dObj.toLocaleDateString('en-GB', { weekday: 'short' }),
        dayNum: String(dObj.getDate()).padStart(2, '0'),
        monthShort: dObj.toLocaleDateString('en-GB', { month: 'short' }),
        openSlotsCount: openSlots.length,
        lowestPricePence: lowestPrice,
        userHasBooking,
        isToday: dIso === todayIso,
      });
    }
    return days;
  }, [todayIso, firstFutureDateIso, ribbonStartOffsetDays, allMergedSlots, matchesBookingSystemMode, bookings, currentUserUid]);

  // Filtered slots for selectedDateIso
  const selectedDaySlots = useMemo(() => {
    return allMergedSlots
      .filter((slot) => slot.dateIso === selectedDateIso)
      .filter(matchesBookingSystemMode)
      .filter((slot) => {
        if (selectedCategory !== 'all' && slot.category !== selectedCategory) return false;
        if (onlyAvailableFilter && (slot.status !== 'open' || slot.bookedCount >= slot.maxCapacity)) {
          return false;
        }
        if (timeWindowFilter !== 'all') {
          const hour = parseInt(slot.startTime.slice(0, 2), 10);
          if (timeWindowFilter === 'early_bird' && hour >= 9) return false;
          if (timeWindowFilter === 'daytime' && (hour < 9 || hour >= 16)) return false;
          if (timeWindowFilter === 'evening_peak' && hour < 16) return false;
        }
        return true;
      })
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [
    allMergedSlots,
    selectedDateIso,
    matchesBookingSystemMode,
    selectedCategory,
    onlyAvailableFilter,
    timeWindowFilter,
  ]);

  // Counts of 1-to-1 vs Group items in the user's cart
  const cartOneToOneCount = useMemo(
    () => cartItems.filter((item) => isOneToOneDiarySlot(item.slot)).length,
    [cartItems]
  );
  const cartGroupCount = useMemo(
    () => cartItems.filter((item) => !isOneToOneDiarySlot(item.slot)).length,
    [cartItems]
  );

  // Group selected day's slots into Morning, Midday/Afternoon, Evening sections
  const groupedDaySlots = useMemo(() => {
    const earlyMorning: DiarySlot[] = [];
    const midday: DiarySlot[] = [];
    const evening: DiarySlot[] = [];

    selectedDaySlots.forEach((slot) => {
      const hour = parseInt(slot.startTime.slice(0, 2), 10);
      if (hour < 11) {
        earlyMorning.push(slot);
      } else if (hour < 16) {
        midday.push(slot);
      } else {
        evening.push(slot);
      }
    });

    return [
      {
        id: 'morning',
        title: 'Morning Coaching Sessions',
        hoursLabel: '06:00 – 10:59',
        slots: earlyMorning,
      },
      {
        id: 'midday',
        title: 'Midday & Afternoon Sessions',
        hoursLabel: '11:00 – 15:59',
        slots: midday,
      },
      {
        id: 'evening',
        title: 'Evening Prime Coaching Sessions',
        hoursLabel: '16:00 – 20:00',
        slots: evening,
      },
    ].filter((g) => g.slots.length > 0);
  }, [selectedDaySlots]);

  // User's confirmed bookings across all dates
  const myConfirmedBookings = useMemo(() => {
    if (!currentUserUid) return [];
    return bookings
      .filter(
        (b) =>
          b.status === 'confirmed' &&
          (b.userId === currentUserUid || b.partnerId === currentUserUid)
      )
      .sort((a, b) => `${a.dateIso}_${a.startTime}`.localeCompare(`${b.dateIso}_${b.startTime}`));
  }, [bookings, currentUserUid]);

  // Add or remove slot from Express Cart
  const toggleSlotInCart = (slot: DiarySlot) => {
    const exists = cartItems.some((item) => item.slot.id === slot.id);
    if (exists) {
      setCartItems((prev) => prev.filter((item) => item.slot.id !== slot.id));
    } else {
      const is1to1 = isOneToOneDiarySlot(slot);
      const isRaunds = isRaundsGroupDiarySlot(slot);
      const resolvedStationLabel = isRaunds
        ? '10 Park Rd, Raunds · £6/hr Group + 1-to-1 Feedback'
        : slot.location || 'Collett Private Studio';

      setCartItems((prev) => [
        ...prev,
        {
          slot,
          stationId: isRaunds ? 'raunds_group_floor' : 'studio_main',
          stationLabel: resolvedStationLabel,
          focusGoal: is1to1 ? oneToOneCoachingFocus : undefined,
        },
      ]);
      // Automatically adapt bookingType if user adds a Duo PT slot and cart was empty
      if (cartItems.length === 0) {
        if (slot.category === 'duo' && !isRaunds) {
          setBookingType('duo');
          setSpotsPerSlot(2);
        } else if (is1to1) {
          setBookingType('individual');
          setSpotsPerSlot(1);
        }
      }
    }
  };

  // 1-Click Repeat Weekly Block Builder (adds matching weekday + time for next 2 weeks)
  const handleAddWeeklyRecurringSeries = (baseSlot: DiarySlot, weeksCount: number) => {
    const itemsToAdd: CartSessionItem[] = [];

    for (let w = 0; w < weeksCount; w++) {
      const targetDateIso = stepIsoDate(baseSlot.dateIso, w * 7);
      const matchingSlot = allMergedSlots.find(
        (s) =>
          s.dateIso === targetDateIso &&
          s.startTime === baseSlot.startTime &&
          s.category === baseSlot.category &&
          s.status === 'open' &&
          s.bookedCount < s.maxCapacity
      );
      if (
        matchingSlot &&
        !cartItems.some((existing) => existing.slot.id === matchingSlot.id)
      ) {
        const isRaunds = isRaundsGroupDiarySlot(matchingSlot);
        itemsToAdd.push({
          slot: matchingSlot,
          stationId: isRaunds ? 'raunds_group_floor' : 'studio_main',
          stationLabel: isRaunds
            ? '10 Park Rd, Raunds · £6/hr Group + 1-to-1 Feedback'
            : matchingSlot.location || 'Collett Private Studio',
        });
      }
    }

    if (itemsToAdd.length > 0) {
      setCartItems((prev) => [...prev, ...itemsToAdd]);
      if (cartItems.length + itemsToAdd.length >= 3 && packTier === 'drop_in') {
        setPackTier('pack_5');
      }
    }
  };

  // Pricing & Discount Math
  const pricingSummary = useMemo(() => {
    const discountRate =
      packTier === 'pack_10'
        ? 0.15
        : packTier === 'pack_5' || cartItems.length >= 3
          ? 0.1
          : 0;

    const rawSubtotalPence = cartItems.reduce((sum, item) => {
      const unit = item.slot.pricePence;
      const lineRaw =
        item.slot.category === 'duo' && spotsPerSlot === 2
          ? unit
          : unit * spotsPerSlot;
      return sum + lineRaw;
    }, 0);

    const discountPence = Math.round(rawSubtotalPence * discountRate);
    const totalDuePence = Math.max(0, rawSubtotalPence - discountPence);
    const perPersonPence =
      bookingType === 'duo' && splitPaymentWithMate
        ? Math.round(totalDuePence / 2)
        : totalDuePence;

    return {
      discountRate,
      rawSubtotalPence,
      discountPence,
      totalDuePence,
      perPersonPence,
    };
  }, [cartItems, spotsPerSlot, packTier, bookingType, splitPaymentWithMate]);

  const handleConfirmExpressCheckout = async () => {
    if (!currentUserUid) {
      onSignInRequest();
      return;
    }
    if (cartItems.length === 0) return;

    setIsCheckingOut(true);
    try {
      const confirmedItemsSnapshot = [...cartItems];
      const totalSnapshot = pricingSummary.totalDuePence;
      const ok = await onExpressBatchCheckout({
        items: cartItems,
        bookingType,
        spotsPerSlot,
        selectedMateUid,
        customMateName,
        splitPaymentWithMate,
        packTier,
        shareWithCommunity,
        sendMateInviteMessage,
      });
      if (ok) {
        setExpressCalendarSyncState({ status: 'idle' });
        setLastConfirmedSummary({
          count: confirmedItemsSnapshot.length,
          totalPaidPence: totalSnapshot,
          items: confirmedItemsSnapshot,
        });
        setCartItems([]);
        clearBespokeSchedule();
      }
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleSyncExpressSummaryToGoogleCalendar = async () => {
    if (!lastConfirmedSummary || lastConfirmedSummary.items.length === 0) return;
    setExpressCalendarSyncState({ status: 'syncing' });
    try {
      const result = await syncSessionsToGoogleCalendarOneClick(
        lastConfirmedSummary.items.map((item) => ({
          bookingId: `express_${item.slot.id}_${Date.now()}`,
          slotId: item.slot.id,
          title: `Collett PT: ${item.slot.offerTitle}`,
          dateIso: item.slot.dateIso,
          startTime: item.slot.startTime,
          durationMinutes: item.slot.durationMinutes || 60,
          location: item.slot.location,
          description: [
            `JSC PT & Performance Session (${bookingType.toUpperCase()})`,
            `Location: ${item.slot.location}`,
            `Spots Reserved: ${spotsPerSlot}`,
            `Coach: Jake Collett`,
          ].join('\n'),
        }))
      );
      setExpressCalendarSyncState({
        status: 'synced',
        htmlLink: result.htmlLink,
      });
    } catch (err) {
      setExpressCalendarSyncState({
        status: 'error',
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Unable to sync session(s) to Google Calendar.',
      });
    }
  };

  const clubMatesList = useMemo(
    () => members.filter((m) => m.uid !== currentUserUid),
    [members, currentUserUid]
  );

  return (
    <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
      {/* Top Executive Command Sub-Header + Separated Booking Systems Bar */}
      <div className="bg-slate-950 text-white border-b border-amber-500/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
          {/* Separated Booking Systems Switcher Bar (1-to-1 vs Group vs Both) */}
          <div className="p-3 sm:p-4 rounded-xl bg-slate-900/90 border border-amber-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-semibold">
                Separated Booking Systems · Choose Your Session Format
              </div>
              <p className="text-xs text-slate-300">
                Book in our dedicated <strong className="text-white">1-to-1 Session System</strong> or
                our <strong className="text-white">Group Session System (£6/hr Raunds &amp; Squads)</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-950 p-1.5 rounded-xl border border-slate-800 w-full sm:w-auto"
                role="tablist"
                aria-label="Booking System Mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={bookingSystemMode === '1to1'}
                  onClick={() => handleSelectBookingSystemMode('1to1')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    bookingSystemMode === '1to1'
                      ? 'bg-amber-400 text-slate-950 shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>1-to-1 Session System (£25/hr)</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={bookingSystemMode === 'group'}
                  onClick={() => handleSelectBookingSystemMode('group')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    bookingSystemMode === 'group'
                      ? 'bg-amber-400 text-slate-950 shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>Group Session System (£6/hr)</span>
                </button>
              </div>

              {onOpenSessionTypeChoiceModal && (
                <button
                  type="button"
                  onClick={onOpenSessionTypeChoiceModal}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 border border-rose-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>Book Training Slot</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                {onBackToLanding && (
                  <>
                    <button
                      type="button"
                      onClick={onBackToLanding}
                      className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white font-medium cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Top of Club Portal</span>
                    </button>
                    <span aria-hidden="true">/</span>
                  </>
                )}
                <span
                  className={`font-semibold ${
                    bookingSystemMode === '1to1'
                      ? 'text-indigo-400'
                      : bookingSystemMode === 'group'
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                  }`}
                >
                  {bookingSystemMode === '1to1'
                    ? 'Booking System A · Dedicated 1-to-1 Personal Training Scheduler'
                    : bookingSystemMode === 'group'
                      ? 'Booking System B · Dedicated Group Session & £6/hr Raunds Scheduler'
                      : 'Booking System C · Combined 1-to-1 & Group Dual-Track Scheduler'}
                </span>
                <span aria-hidden="true">·</span>
                <span>1-Screen Multi-Slot Cart &amp; Google Calendar Sync</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight uppercase">
                {bookingSystemMode === '1to1'
                  ? '1-to-1 Private Studio Personal Training Booking System'
                  : bookingSystemMode === 'group'
                    ? 'Group Session Booking System (£6/hr Raunds & Squad Pods)'
                    : 'Combined 1-to-1 & Group Session Booking System'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-3xl">
                {bookingSystemMode === '1to1'
                  ? 'Exclusively showing private 1-to-1 Personal Training and 2-on-1 Partner PT studio slots. Pick your coaching focus and lock in your 1-to-1 sessions.'
                  : bookingSystemMode === 'group'
                    ? 'Exclusively showing Group Training sessions — including our Mon–Fri £6/hr Pre-Arranged Group Timetable at 10 Park Rd, Raunds (with 1-to-1 trainer feedback) and Small-Group Studio / Running Club Squads.'
                    : 'Book both 1-to-1 Private Studio Personal Training and £6/hr Group / Squad Sessions together in one unified schedule and cart.'}
              </p>
            </div>

            {/* Sub-View Switcher + Quick Stats */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-lg bg-slate-900 p-1 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveSubView('scheduler')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    activeSubView === 'scheduler'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  1. Live Schedule ({selectedDaySlots.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubView('my_bookings')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    activeSubView === 'my_bookings'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  2. My Schedule ({myConfirmedBookings.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Smart Goal Recommender & Filter Ribbon */}
      <div className="bg-white border-b border-slate-200 sticky top-[61px] sm:top-[69px] z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Category Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Sessions
            </button>
            {(['strength', 'duo', 'nutrition_group', 'running_club'] as OfferCategory[]).map(
              (cat) => {
                const isRecommended = cat === recommendedCategoryForUser;
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{CATEGORY_META[cat].shortLabel}</span>
                    {isRecommended && (
                      <span
                        className={`text-[10px] font-mono uppercase ${
                          active ? 'text-rose-300' : 'text-rose-600'
                        }`}
                      >
                        ★ Goal Match
                      </span>
                    )}
                  </button>
                );
              }
            )}
          </div>

          {/* Time-of-Day & Open Spots Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {[
                { id: 'all', label: 'All Hours' },
                { id: 'early_bird', label: 'Morning <9am' },
                { id: 'daytime', label: 'Day 9am–4pm' },
                { id: 'evening_peak', label: 'Prime 4pm–8pm' },
              ].map((tw) => (
                <button
                  key={tw.id}
                  type="button"
                  onClick={() =>
                    setTimeWindowFilter(
                      tw.id as 'all' | 'early_bird' | 'daytime' | 'evening_peak'
                    )
                  }
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                    timeWindowFilter === tw.id
                      ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tw.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOnlyAvailableFilter((prev) => !prev)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border cursor-pointer transition-colors ${
                onlyAvailableFilter
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
              }`}
            >
              {onlyAvailableFilter ? '✓ Showing Open Only' : 'Show Open Only'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Split-Screen Workspace */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 8 COLUMNS: 14-Day Ribbon + Active View (Schedule / My Bookings) */}
          <div className="lg:col-span-8 space-y-6">
            {/* 14-Day Quick-Select Horizontal Date Ribbon */}
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                    14-DAY INSTANT AVAILABILITY RIBBON
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    {formatDateLong(selectedDateIso)}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={ribbonStartOffsetDays <= 0}
                    onClick={() =>
                      setRibbonStartOffsetDays((prev) => Math.max(0, prev - 7))
                    }
                    className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                    title="Previous 7 future days"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRibbonStartOffsetDays(0);
                      setSelectedDateIso(firstFutureDateIso);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    Next Available
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRibbonStartOffsetDays((prev) => Math.min(21, prev + 7))
                    }
                    className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                    title="Next 7 days"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable 14-Day Cards */}
              <div className="grid grid-cols-7 sm:grid-cols-7 md:grid-cols-14 gap-1.5 overflow-x-auto pb-1">
                {dateRibbonDays.map((day) => {
                  const isSelected = day.dateIso === selectedDateIso;
                  const hasCartSlot = cartItems.some(
                    (c) => c.slot.dateIso === day.dateIso
                  );
                  return (
                    <button
                      key={day.dateIso}
                      type="button"
                      onClick={() => {
                        setSelectedDateIso(day.dateIso);
                        if (activeSubView === 'my_bookings') {
                          setActiveSubView('scheduler');
                        }
                      }}
                      className={`flex flex-col items-center justify-between p-2 rounded-lg border text-center transition-all cursor-pointer min-w-[56px] ${
                        isSelected
                          ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                          : hasCartSlot
                            ? 'border-rose-500 bg-rose-50/70 text-slate-900'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-semibold uppercase ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {day.isToday ? 'Today' : day.dayShort}
                      </span>
                      <span className="font-mono tabular-nums text-base font-bold my-0.5">
                        {day.dayNum}
                      </span>
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          isSelected
                            ? 'text-emerald-300'
                            : day.openSlotsCount > 0
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-400'
                        }`}
                      >
                        {day.openSlotsCount} open
                      </span>
                      {day.userHasBooking && (
                        <span
                          className={`mt-1 text-[9px] font-mono uppercase ${
                            isSelected ? 'text-rose-300' : 'text-rose-600 font-semibold'
                          }`}
                        >
                          Booked
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SUB-VIEW 2: MY UPCOMING SESSIONS & .ICS EXPORT */}
            {activeSubView === 'my_bookings' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                      CONFIRMED ROSTER &amp; CALENDAR SYNC
                    </span>
                    <h3 className="text-lg font-bold text-slate-900">
                      My Upcoming Sessions ({myConfirmedBookings.length})
                    </h3>
                  </div>
                  {myConfirmedBookings.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadIcsForBookings(
                          myConfirmedBookings.map((b) => ({
                            title: b.offerTitle,
                            dateIso: b.dateIso,
                            startTime: b.startTime,
                            durationMinutes: 60,
                            location: 'JSC PT & Performance Studio',
                          }))
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export All to Calendar (.ICS)</span>
                    </button>
                  )}
                </div>

                {!currentUserUid ? (
                  <div className="p-6 text-center bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                    <p className="text-sm text-slate-700 font-medium">
                      Sign in with your client account to view and manage your upcoming sessions.
                    </p>
                    <button
                      type="button"
                      onClick={onSignInRequest}
                      className="px-4 py-2 text-xs font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700 cursor-pointer"
                    >
                      Client Login
                    </button>
                  </div>
                ) : myConfirmedBookings.length === 0 ? (
                  <div className="p-6 text-center bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                    <p className="text-sm text-slate-700 font-medium">
                      You have no upcoming sessions booked yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSubView('scheduler')}
                      className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                      Browse Today&apos;s Open Slots
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {myConfirmedBookings.map((bk) => {
                      const [by, bm, bd] = (bk.dateIso || '').split('-').map(Number);
                      const [bh, bmin] = (bk.startTime || '06:00').split(':').map(Number);
                      const bkStartMs = new Date(
                        by || 2026,
                        (bm || 1) - 1,
                        bd || 1,
                        bh || 6,
                        bmin || 0,
                        0,
                        0
                      ).getTime();
                      const hoursLeft = (bkStartMs - Date.now()) / (1000 * 60 * 60);
                      const canReschedule24h = hoursLeft >= 24;
                      const isEditingThisBk = rescheduleBookingTarget?.booking.id === bk.id;

                      return (
                        <div key={bk.id} className="p-4 space-y-3 hover:bg-slate-50/70">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                                <span className="font-bold text-slate-900">
                                  {formatDateShort(bk.dateIso)} · {bk.startTime}
                                </span>
                                <span>·</span>
                                <span className="uppercase">{bk.bookingType}</span>
                                <span>·</span>
                                <span>{bk.spotsBooked} spot(s)</span>
                                <span>·</span>
                                <span>{formatGBP(bk.amountPaidPence)}</span>
                              </div>
                              <h4 className="font-bold text-sm text-slate-900">{bk.offerTitle}</h4>
                              <p className="text-xs text-slate-600">
                                Partner: {bk.partnerName} · Ref: {bk.paymentRef.toUpperCase()} ·{' '}
                                <span className="font-mono text-[11px] text-indigo-700">
                                  {canReschedule24h
                                    ? 'Changeable up to 24h before scheduled time'
                                    : 'Within 24h window (<24h notice locked)'}
                                </span>
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {onRescheduleBooking &&
                                (canReschedule24h ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRescheduleBookingTarget(
                                        isEditingThisBk
                                          ? null
                                          : {
                                              booking: bk,
                                              newDateIso: bk.dateIso,
                                              newStartTime: bk.startTime,
                                            }
                                      )
                                    }
                                    className="px-2.5 py-1.5 text-xs font-semibold text-indigo-700 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 rounded-md cursor-pointer"
                                  >
                                    Change Day &amp; Time
                                  </button>
                                ) : (
                                  <span className="px-2.5 py-1.5 text-xs font-mono text-slate-500 border border-slate-200 bg-slate-100 rounded-md">
                                    &lt;24h Notice Locked
                                  </span>
                                ))}
                              {onToggleBookingPrivacy && (
                                <button
                                  type="button"
                                  onClick={() => onToggleBookingPrivacy(bk)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                                  title="Toggle whether other club members can see your name on this slot"
                                >
                                  {bk.sharedWithCommunity !== false ? (
                                    <>
                                      <Eye className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Public on Roster</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                                      <span>Private</span>
                                    </>
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  downloadIcsForBookings([
                                    {
                                      title: bk.offerTitle,
                                      dateIso: bk.dateIso,
                                      startTime: bk.startTime,
                                      durationMinutes: 60,
                                      location: 'JSC PT & Performance Studio',
                                    },
                                  ])
                                }
                                className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                .ICS
                              </button>
                              <button
                                type="button"
                                onClick={() => onCancelBooking(bk)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-rose-700 border border-rose-200 bg-rose-50 hover:bg-rose-100 rounded-md cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>

                          {isEditingThisBk && rescheduleBookingTarget && onRescheduleBooking && (
                            <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/70 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
                                <div>
                                  <label className="block text-[10px] font-mono uppercase font-bold text-slate-700 mb-1">
                                    New Training Day (Up to 24h Before)
                                  </label>
                                  <UkDateInput
                                    min={stepIsoDate(todayIso, 1)}
                                    value={rescheduleBookingTarget.newDateIso}
                                    onChange={(e) =>
                                      setRescheduleBookingTarget((prev) =>
                                        prev ? { ...prev, newDateIso: e.target.value } : null
                                      )
                                    }
                                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-mono uppercase font-bold text-slate-700 mb-1">
                                    New Time Slot (6am–8pm)
                                  </label>
                                  <select
                                    value={rescheduleBookingTarget.newStartTime}
                                    onChange={(e) =>
                                      setRescheduleBookingTarget((prev) =>
                                        prev ? { ...prev, newStartTime: e.target.value } : null
                                      )
                                    }
                                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                                  >
                                    {[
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
                                    ].map((hr) => (
                                      <option key={hr} value={hr}>
                                        {hr} (1 Hour Session)
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onRescheduleBooking(
                                      bk,
                                      rescheduleBookingTarget.newDateIso,
                                      rescheduleBookingTarget.newStartTime
                                    );
                                    setRescheduleBookingTarget(null);
                                  }}
                                  className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                                >
                                  Save New Day &amp; Time
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRescheduleBookingTarget(null)}
                                  className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                                >
                                  Cancel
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

            {/* SUB-VIEW 1: STREAMLINED TIME-SLOT CARDS */}
            {activeSubView === 'scheduler' && (
              <div className="space-y-5">
                {/* Separated Booking System Mode Banner & Controls */}
                {bookingSystemMode === '1to1' && (
                  <div className="bg-indigo-950 text-white border border-indigo-800 rounded-xl p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono uppercase tracking-wider text-indigo-300 font-semibold">
                          Dedicated 1-to-1 Personal Training Booking System
                        </span>
                        <h3 className="text-base sm:text-lg font-bold text-white mt-0.5">
                          Private 1-on-1 &amp; Partner Studio Sessions
                        </h3>
                        <p className="text-xs text-indigo-200 mt-0.5">
                          Showing only private 1-to-1 and 2-on-1 Partner PT studio slots. Group
                          classes are separated into the Group Session Booking System.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectBookingSystemMode('both')}
                        className="px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg border border-white/15 cursor-pointer self-start sm:self-auto whitespace-nowrap"
                      >
                        Want Group Sessions Too? Switch to Both →
                      </button>
                    </div>
                  </div>
                )}

                {bookingSystemMode === 'group' && (
                  <div className="bg-rose-950 text-white border border-rose-800 rounded-xl p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono uppercase tracking-wider text-rose-300 font-semibold">
                          Dedicated Group Session Booking System
                        </span>
                        <h3 className="text-base sm:text-lg font-bold text-white mt-0.5">
                          £6/hr Raunds Pre-Arranged Group Timetable &amp; Small-Group Squads
                        </h3>
                        <p className="text-xs text-rose-200 mt-0.5">
                          Showing all Group Training sessions — including our Mon–Fri £6/hr group
                          sessions at 10 Park Rd, Raunds (with 1-to-1 trainer feedback) and Squad Pods.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                        {onJumpToHomepageRaundsGroupSchedule && (
                          <button
                            type="button"
                            onClick={onJumpToHomepageRaundsGroupSchedule}
                            className="px-3 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            View 5-Day Raunds Grid on Home Page
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSelectBookingSystemMode('both')}
                          className="px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg border border-white/15 cursor-pointer whitespace-nowrap"
                        >
                          Add 1-to-1 Sessions Too →
                        </button>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-rose-800/80 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-mono uppercase text-rose-200 mr-1">
                        Group Format Filter:
                      </span>
                      {(
                        [
                          { id: 'all_group', label: 'All Group Sessions (£6/hr Raunds + Squads)' },
                          { id: 'raunds_6hr', label: '£6/hr Raunds Mon–Fri Timetable Only' },
                          { id: 'squad_pods', label: 'Studio Small-Group & Running Club Squads' },
                        ] as const
                      ).map((gf) => (
                        <button
                          key={gf.id}
                          type="button"
                          onClick={() => setGroupSubFilter(gf.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            groupSubFilter === gf.id
                              ? 'bg-white text-rose-950'
                              : 'bg-rose-900/70 text-rose-100 hover:bg-rose-900'
                          }`}
                        >
                          {gf.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {bookingSystemMode === 'both' && (
                  <div className="bg-emerald-950 text-white border border-emerald-800 rounded-xl p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-300 font-semibold">
                          Combined Dual-Track Booking System · Book Both 1-to-1 &amp; Group Sessions
                        </span>
                        <h3 className="text-base sm:text-lg font-bold text-white mt-0.5">
                          Build Your Hybrid 1-to-1 + Group Training Schedule
                        </h3>
                        <p className="text-xs text-emerald-200 mt-0.5">
                          Select your private 1-to-1 Studio Session(s) and your £6/hr Group / Squad
                          Session(s) below — both are added to your unified Express Cart for 1-click checkout.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2.5 py-1 rounded-md bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-mono font-bold">
                          1-to-1 in Cart: {cartOneToOneCount}
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-mono font-bold">
                          Group in Cart: {cartGroupCount}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-emerald-800/80 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-mono uppercase text-emerald-200 mr-1">
                        Quick Track Filter:
                      </span>
                      <button
                        type="button"
                        onClick={() => setBothTrackFilter('all_both')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          bothTrackFilter === 'all_both'
                            ? 'bg-white text-emerald-950'
                            : 'bg-emerald-900/70 text-emerald-100 hover:bg-emerald-900'
                        }`}
                      >
                        Show Both Side-by-Side (1-to-1 &amp; Group)
                      </button>
                      <button
                        type="button"
                        onClick={() => setBothTrackFilter('only_1to1')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          bothTrackFilter === 'only_1to1'
                            ? 'bg-indigo-500 text-white'
                            : 'bg-emerald-900/70 text-emerald-100 hover:bg-emerald-900'
                        }`}
                      >
                        Step 1: Filter 1-to-1 Sessions ({cartOneToOneCount} selected)
                      </button>
                      <button
                        type="button"
                        onClick={() => setBothTrackFilter('only_group')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          bothTrackFilter === 'only_group'
                            ? 'bg-rose-600 text-white'
                            : 'bg-emerald-900/70 text-emerald-100 hover:bg-emerald-900'
                        }`}
                      >
                        Step 2: Filter Group Sessions ({cartGroupCount} selected)
                      </button>
                    </div>
                  </div>
                )}

                {groupedDaySlots.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-slate-800">
                      No training slots match your current filter on {formatDateShort(selectedDateIso)}.
                    </p>
                    <p className="text-xs text-slate-500">
                      Try clearing the category or time-of-day filter, or jump to the next day on the
                      14-day ribbon above.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory('all');
                          setTimeWindowFilter('all');
                          setOnlyAvailableFilter(false);
                          setGroupSubFilter('all_group');
                          setBothTrackFilter('all_both');
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                      >
                        Reset All Filters
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDateIso(stepIsoDate(selectedDateIso, 1))}
                        className="px-3.5 py-1.5 text-xs font-semibold border border-slate-200 bg-white text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        View Next Day →
                      </button>
                    </div>
                  </div>
                ) : (
                  groupedDaySlots.map((group) => (
                    <div
                      key={group.id}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                    >
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-slate-500" />
                          <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wide text-slate-900">
                            {group.title}
                          </h3>
                        </div>
                        <span className="font-mono tabular-nums text-xs text-slate-500">
                          {group.hoursLabel} · {group.slots.length} session(s)
                        </span>
                      </div>

                      <div className="divide-y divide-slate-200">
                        {group.slots.map((slot) => {
                          const remaining = Math.max(0, slot.maxCapacity - slot.bookedCount);
                          const isFull = remaining === 0 || slot.status !== 'open';
                          const inCartItem = cartItems.find((item) => item.slot.id === slot.id);
                          const isInCart = Boolean(inCartItem);
                          const isGoalMatch = slot.category === recommendedCategoryForUser;
                          const isSlot1to1 = isOneToOneDiarySlot(slot);
                          const isSlotRaundsGroup = isRaundsGroupDiarySlot(slot);
                          const slotBookings = (bookingsBySlotId[slot.id] || []).filter(
                            (b) => b.status === 'confirmed'
                          );
                          const publicAttendees = slotBookings.filter(
                            (b) => b.sharedWithCommunity !== false
                          );
                          const privateAttendeeCount =
                            slotBookings.length - publicAttendees.length;
                          const myBookingInSlot = currentUserUid
                            ? slotBookings.find(
                                (b) =>
                                  b.userId === currentUserUid || b.partnerId === currentUserUid
                              )
                            : undefined;
                          const isWaitlisted = waitlistedSlotIds.includes(slot.id);

                          return (
                            <div
                              key={slot.id}
                              className={`p-4 sm:p-5 transition-colors ${
                                isInCart
                                  ? 'bg-rose-50/40'
                                  : myBookingInSlot
                                    ? 'bg-emerald-50/30'
                                    : 'hover:bg-slate-50/60'
                              }`}
                            >
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                                {/* Left: Time + Title + Location + Squad Roster */}
                                <div className="flex items-start gap-3.5">
                                  {/* Tabular Time Column */}
                                  <div className="w-20 shrink-0 pt-0.5">
                                    <div className="font-mono tabular-nums text-base sm:text-lg font-bold text-slate-900 leading-none">
                                      {slot.startTime}
                                    </div>
                                    <div className="font-mono tabular-nums text-[11px] text-slate-500 mt-1">
                                      to {getEndTime(slot.startTime, slot.durationMinutes)}
                                    </div>
                                    <div className="font-mono tabular-nums text-[10px] text-slate-400 mt-0.5">
                                      {slot.durationMinutes} min
                                    </div>
                                  </div>

                                  {/* Session Details */}
                                  <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                                      {isSlot1to1 ? (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">
                                          {slot.category === 'duo'
                                            ? '2-ON-1 PARTNER PT · PRIVATE STUDIO'
                                            : '1-TO-1 SESSION · PRIVATE STUDIO'}
                                        </span>
                                      ) : isSlotRaundsGroup ? (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold bg-rose-100 text-rose-900 border border-rose-200">
                                          GROUP SESSION · £6/HR RAUNDS (1-TO-1 FEEDBACK)
                                        </span>
                                      ) : (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold bg-emerald-100 text-emerald-900 border border-emerald-200">
                                          GROUP SESSION · SMALL-GROUP SQUAD
                                        </span>
                                      )}
                                      <span className="font-semibold text-slate-700">
                                        {CATEGORY_META[slot.category].label}
                                      </span>
                                      {isGoalMatch && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="text-rose-600 font-semibold">
                                            ★ Matches Your Goal
                                          </span>
                                        </>
                                      )}
                                      {myBookingInSlot && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="text-emerald-700 font-bold">
                                            ✓ You&apos;re Booked In
                                          </span>
                                        </>
                                      )}
                                    </div>

                                    <h4 className="text-base font-bold text-slate-900">
                                      {slot.offerTitle}
                                    </h4>

                                    <p className="text-xs text-slate-600">
                                      {isSlot1to1
                                        ? `Private 1-to-1 Studio Coaching · Focus: ${oneToOneCoachingFocus}`
                                        : isSlotRaundsGroup
                                          ? 'Pre-arranged 60-min group training at 10 Park Rd, Raunds with hands-on 1-to-1 trainer feedback'
                                          : CATEGORY_META[slot.category].coachNote}
                                    </p>

                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 pt-0.5">
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                        {slot.location}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">
                                        {isFull ? (
                                          <span className="text-rose-600 font-semibold">
                                            Full ({slot.bookedCount}/{slot.maxCapacity})
                                          </span>
                                        ) : (
                                          <span className="text-emerald-700 font-semibold">
                                            {remaining} of {slot.maxCapacity} spot{slot.maxCapacity === 1 ? '' : 's'} open
                                          </span>
                                        )}
                                      </span>
                                    </div>

                                    {/* Live Squad Roster (Who's Training in This Slot) */}
                                    {(publicAttendees.length > 0 || privateAttendeeCount > 0) && (
                                      <div className="pt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                                        <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                        <span className="font-medium text-slate-700">
                                          Squad Roster:
                                        </span>
                                        {publicAttendees.map((att, idx) => (
                                          <span key={att.id} className="text-slate-600">
                                            {att.userName}
                                            {att.bookingType === 'duo' &&
                                            att.partnerName &&
                                            att.partnerName !== 'Solo / Open Squad'
                                              ? ` + ${att.partnerName}`
                                              : ''}
                                            {idx < publicAttendees.length - 1 ? ' · ' : ''}
                                          </span>
                                        ))}
                                        {privateAttendeeCount > 0 && (
                                          <span className="text-slate-400">
                                            {publicAttendees.length > 0 ? ' · ' : ''}+
                                            {privateAttendeeCount} private member(s)
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Right: Price + 1-Tap Cart / Repeat Weekly / Instant Book Actions */}
                                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
                                  <div className="text-left sm:text-right">
                                    <div className="font-mono tabular-nums text-lg font-bold text-slate-900">
                                      {formatGBP(slot.pricePence)}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {isSlotRaundsGroup
                                        ? '£6/hr member rate'
                                        : isSlot1to1
                                          ? '£25/hr 1-to-1 rate'
                                          : 'per group session'}
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                                    {myBookingInSlot ? (
                                      <button
                                        type="button"
                                        onClick={() => onCancelBooking(myBookingInSlot)}
                                        className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer"
                                      >
                                        Cancel My Spot
                                      </button>
                                    ) : isFull ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setWaitlistedSlotIds((prev) =>
                                            prev.includes(slot.id)
                                              ? prev.filter((id) => id !== slot.id)
                                              : [...prev, slot.id]
                                          )
                                        }
                                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                                          isWaitlisted
                                            ? 'bg-amber-50 border-amber-300 text-amber-900'
                                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                                        }`}
                                      >
                                        {isWaitlisted
                                          ? '✓ Priority Waitlist Joined'
                                          : 'Join Priority Waitlist'}
                                      </button>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => toggleSlotInCart(slot)}
                                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                                            isInCart
                                              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                              : 'bg-slate-900 text-white hover:bg-slate-800'
                                          }`}
                                        >
                                          {isInCart ? (
                                            <>
                                              <Check className="w-3.5 h-3.5" />
                                              <span>In Bespoke Schedule ({slot.startTime})</span>
                                            </>
                                          ) : (
                                            <>
                                              <Plus className="w-3.5 h-3.5" />
                                              <span>Book {slot.startTime}</span>
                                            </>
                                          )}
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => handleAddWeeklyRecurringSeries(slot, 3)}
                                          className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                                          title="Add this exact time slot for 3 consecutive weeks to your Bespoke Schedule (saves 10%)"
                                        >
                                          <Repeat className="w-3.5 h-3.5 text-rose-600" />
                                          <span>3-Wk Series</span>
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* RIGHT 4 COLUMNS: STICKY EXPRESS MULTI-SESSION CHECKOUT & DUO SPLIT DOCK */}
          <div className="lg:col-span-4 lg:sticky lg:top-[132px] space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              {/* Dock Header */}
              <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-rose-400 block">
                    {bookingSystemMode === '1to1'
                      ? '1-TO-1 BESPOKE SCHEDULE · MULTI-BOOKING'
                      : bookingSystemMode === 'group'
                        ? 'GROUP BESPOKE SCHEDULE · MULTI-BOOKING'
                        : 'COMBINED BESPOKE SCHEDULE · MULTI-BOOKING'}
                  </span>
                  <h3 className="text-base font-bold">
                    Your Bespoke Schedule ({cartItems.length})
                  </h3>
                </div>
                {cartItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCartItems([]);
                      clearBespokeSchedule();
                    }}
                    className="text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              <div className="p-5 space-y-5">
                {/* Instant Confirmation Receipt Banner (if just booked) */}
                {lastConfirmedSummary && cartItems.length === 0 && (
                  <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-900">
                        ✓ Thank you for your booking! ({lastConfirmedSummary.count} Session(s) Confirmed)
                      </span>
                      <span className="font-mono tabular-nums text-xs font-bold text-emerald-800">
                        {formatGBP(lastConfirmedSummary.totalPaidPence)}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-800">
                      Thank you for your booking with JSC PT &amp; Performance! A confirmation email has been sent to you, and your spots are locked in. Sync them to Google Calendar or download an .ICS file below:
                    </p>

                    {expressCalendarSyncState.status === 'synced' ? (
                      <div className="p-2.5 rounded-md bg-emerald-100 border border-emerald-300 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-950">
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Synced to Google Calendar!</span>
                        </span>
                        {expressCalendarSyncState.htmlLink && (
                          <a
                            href={expressCalendarSyncState.htmlLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900 underline"
                          >
                            <span>Open in Google Calendar</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={expressCalendarSyncState.status === 'syncing'}
                        onClick={() => void handleSyncExpressSummaryToGoogleCalendar()}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-60 cursor-pointer shadow-xs"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>
                          {expressCalendarSyncState.status === 'syncing'
                            ? 'Syncing to Google Calendar...'
                            : 'Sync to Google Calendar'}
                        </span>
                      </button>
                    )}

                    {expressCalendarSyncState.status === 'error' &&
                      expressCalendarSyncState.errorMessage && (
                        <p className="text-xs text-rose-600 font-medium">
                          {expressCalendarSyncState.errorMessage}
                        </p>
                      )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          downloadIcsForBookings(
                            lastConfirmedSummary.items.map((i) => ({
                              title: i.slot.offerTitle,
                              dateIso: i.slot.dateIso,
                              startTime: i.slot.startTime,
                              durationMinutes: i.slot.durationMinutes,
                              location: i.slot.location,
                            }))
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-800 text-white rounded-md hover:bg-emerald-900 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download .ICS Calendar File</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLastConfirmedSummary(null);
                          setExpressCalendarSyncState({ status: 'idle' });
                        }}
                        className="text-xs text-emerald-700 hover:underline cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {/* Selected Sessions List */}
                {cartItems.length === 0 ? (
                  <div className="p-5 rounded-lg border border-dashed border-slate-200 bg-slate-50 text-center space-y-2">
                    <Calendar className="w-6 h-6 text-slate-400 mx-auto" />
                    <div className="text-xs font-semibold text-slate-800">
                      {bookingSystemMode === '1to1'
                        ? 'Tap any 1-to-1 slot on the left to build your schedule'
                        : bookingSystemMode === 'group'
                          ? 'Tap any £6/hr Raunds or Group Squad slot on the left'
                          : 'Tap 1-to-1 and/or Group slots on the left to book both together'}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Add slots across the week to build your Bespoke Schedule and pay together in
                      multi-booking, or tap <strong>3-Wk Series</strong> on any slot for an automatic 10%
                      bundle saving.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {cartItems.map((item) => {
                      const itemIs1to1 = isOneToOneDiarySlot(item.slot);
                      const itemIsRaunds = isRaundsGroupDiarySlot(item.slot);
                      return (
                        <div
                          key={item.slot.id}
                          className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-start justify-between gap-2"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase font-bold ${
                                  itemIs1to1
                                    ? 'bg-indigo-100 text-indigo-900'
                                    : itemIsRaunds
                                      ? 'bg-rose-100 text-rose-900'
                                      : 'bg-emerald-100 text-emerald-900'
                                }`}
                              >
                                {itemIs1to1
                                  ? '1-to-1 Session'
                                  : itemIsRaunds
                                    ? '£6/hr Group'
                                    : 'Group Squad'}
                              </span>
                              <span className="font-mono tabular-nums text-xs font-bold text-slate-900">
                                {formatDateShort(item.slot.dateIso)} · {item.slot.startTime}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-slate-800">
                              {item.slot.offerTitle}
                            </div>
                            <div className="text-[11px] text-slate-500">{item.slot.location}</div>
                            {item.focusGoal && (
                              <div className="text-[10px] text-indigo-700 font-medium">
                                Focus: {item.focusGoal}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-mono tabular-nums text-xs font-bold text-slate-900">
                              {formatGBP(item.slot.pricePence)}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleSlotInCart(item.slot)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Remove booking"
                              aria-label={`Remove ${item.slot.offerTitle} on ${formatDateShort(
                                item.slot.dateIso
                              )} at ${item.slot.startTime}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Step 1: Session Pack / Multi-Slot Tier Selector */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-500">
                    1. RATE TIER &amp; PACK CREDITS
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'drop_in', label: 'Drop-In', sub: 'Standard' },
                      { id: 'pack_5', label: '5-Pack / 3+ Schedule', sub: 'Save 10%' },
                      { id: 'pack_10', label: '10-Pack Bundle', sub: 'Save 15%' },
                    ].map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() =>
                          setPackTier(tier.id as 'drop_in' | 'pack_5' | 'pack_10')
                        }
                        className={`p-2 rounded-lg border text-center cursor-pointer transition-colors ${
                          packTier === tier.id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-bold">{tier.label}</div>
                        <div
                          className={`text-[10px] font-mono ${
                            packTier === tier.id ? 'text-rose-300' : 'text-emerald-700'
                          }`}
                        >
                          {tier.sub}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Step 2: Solo vs Duo Mate Split-Pay vs Small Squad */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-500">
                    2. TRAINING FORMAT &amp; MATE SPLIT-PAY
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { mode: 'individual' as BookingType, label: 'Solo (1 Spot)', spots: 1 },
                      { mode: 'duo' as BookingType, label: 'Duo + Mate (2)', spots: 2 },
                      { mode: 'group' as BookingType, label: 'Squad (3 Spots)', spots: 3 },
                    ].map((opt) => (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => {
                          setBookingType(opt.mode);
                          setSpotsPerSlot(opt.spots);
                        }}
                        className={`p-2 rounded-lg border text-center text-xs font-semibold cursor-pointer transition-colors ${
                          bookingType === opt.mode
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Duo / Squad Partner Picker & 50/50 Split Bill Option */}
                  {bookingType !== 'individual' && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5 mt-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Tag Training Mate from Club Directory:
                        </label>
                        <select
                          value={selectedMateUid}
                          onChange={(e) => setSelectedMateUid(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900"
                        >
                          <option value="none">Select a club member or enter guest below...</option>
                          {clubMatesList.map((m) => (
                            <option key={m.uid} value={m.uid}>
                              {m.displayName} ({m.goal})
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedMateUid === 'none' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Or Guest Mate Name:
                          </label>
                          <input
                            type="text"
                            value={customMateName}
                            onChange={(e) => setCustomMateName(e.target.value)}
                            placeholder="e.g. Dan Mercer"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900"
                          />
                        </div>
                      )}

                      {bookingType === 'duo' && (
                        <label className="flex items-center justify-between gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                          <span className="font-medium">
                            Split Duo session 50/50 with mate
                          </span>
                          <input
                            type="checkbox"
                            checked={splitPaymentWithMate}
                            onChange={(e) => setSplitPaymentWithMate(e.target.checked)}
                            className="rounded border-slate-300 text-rose-600"
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>

                {/* Step 3: Privacy & Community Accountability Toggles */}
                <div className="space-y-2 pt-1 border-t border-slate-200">
                  <label className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      <span>Show my name on the live Squad Roster</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={shareWithCommunity}
                      onChange={(e) => setShareWithCommunity(e.target.checked)}
                      className="rounded border-slate-300 text-slate-900"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer">
                    <span className="inline-flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-rose-600" />
                      <span>Post session check-in to Club Chat</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={sendMateInviteMessage}
                      onChange={(e) => setSendMateInviteMessage(e.target.checked)}
                      className="rounded border-slate-300 text-slate-900"
                    />
                  </label>
                </div>

                {/* Live Tabular Price Breakdown */}
                <div className="bg-slate-900 text-white rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>
                      Sessions Selected ({cartItems.length} × {spotsPerSlot} spot
                      {spotsPerSlot > 1 ? 's' : ''})
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatGBP(pricingSummary.rawSubtotalPence)}
                    </span>
                  </div>

                  {pricingSummary.discountPence > 0 && (
                    <div className="flex items-center justify-between text-xs text-emerald-400">
                      <span>
                        Pack / Multi-Session Saving (
                        {Math.round(pricingSummary.discountRate * 100)}%)
                      </span>
                      <span className="font-mono tabular-nums">
                        -{formatGBP(pricingSummary.discountPence)}
                      </span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Total Booking Amount
                    </span>
                    <span className="font-mono tabular-nums text-lg font-bold text-white">
                      {formatGBP(pricingSummary.totalDuePence)}
                    </span>
                  </div>

                  {bookingType === 'duo' && splitPaymentWithMate && (
                    <div className="flex items-center justify-between text-xs text-rose-300 pt-1">
                      <span>Your 50% Duo Share Today:</span>
                      <span className="font-mono tabular-nums font-bold">
                        {formatGBP(pricingSummary.perPersonPence)} / each
                      </span>
                    </div>
                  )}
                </div>

                {/* Primary 1-Click Confirm CTA */}
                <button
                  type="button"
                  disabled={cartItems.length === 0 || isCheckingOut}
                  onClick={handleConfirmExpressCheckout}
                  className={`w-full py-3 px-4 rounded-lg text-xs sm:text-sm font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 ${
                    cartItems.length === 0
                      ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                      : 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shadow-xs'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {isCheckingOut
                      ? 'Confirming Schedule...'
                      : !currentUserUid
                        ? 'Sign In to Confirm Booking'
                        : cartItems.length === 0
                          ? 'Select Time Slot(s) to Book'
                          : `Confirm ${cartItems.length} Session${cartItems.length > 1 ? 's' : ''} · ${formatGBP(pricingSummary.totalDuePence)}`}
                  </span>
                </button>

                {cartItems.length === 1 && (
                  <button
                    type="button"
                    onClick={() => onOpenClassicModal(cartItems[0].slot, bookingType)}
                    className="w-full py-2 text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 text-center cursor-pointer"
                  >
                    Prefer card entry modal for this single slot? Open Classic Checkout
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
