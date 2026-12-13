import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Dumbbell,
  ExternalLink,
  Layers,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Timer,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { Booking, DiarySlot, OfferCategory } from '../types';
import { syncSessionsToGoogleCalendarOneClick } from './GoogleCalendarSyncPanel';
import { UkDateInput } from './UkDateInput';

export interface IntroPackageSessionTemplate {
  stepNumber: 1 | 2 | 3 | 4 | 5 | 6;
  sessionKey: string;
  offerId: string;
  title: string;
  shortBadge: string;
  category: OfferCategory;
  durationMinutes: 30 | 60 | 90;
  durationLabel: string;
  isNinetyMinuteExtended: boolean;
  location: string;
  description: string;
  defaultStartTime: string;
  preferredDayOfWeek?: number; // 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
}

export const INTRO_SIX_SESSION_PACKAGE_PRICE_PENCE = 10000; // £100.00 total
export const INTRO_SIX_SESSION_STANDARD_VALUE_PENCE = 12500; // Free 30m Consult (£25 value) + 4 hrs 1-1 PT (£100) = £125.00

export const INTRO_SIX_SESSION_TEMPLATES: IntroPackageSessionTemplate[] = [
  {
    stepNumber: 1,
    sessionKey: 'intro_s1_free_consult_30m',
    offerId: 'seed_offer_main_1to1',
    title: 'Session 1: Free 30 Min Consultation',
    shortBadge: 'Free 30 Min Consultation',
    category: 'strength',
    durationMinutes: 30,
    durationLabel: '30 Minutes (Free)',
    isNinetyMinuteExtended: false,
    location: 'JSC PT & Performance Studio — Private 1-1 Coaching Pod',
    description:
      'Complimentary 30 minute 1-1 consultation covering movement screening, baseline measurements, goal setting, and your bespoke 4-hour 1-1 training plan.',
    defaultStartTime: '09:00',
    preferredDayOfWeek: 1, // Monday
  },
  {
    stepNumber: 2,
    sessionKey: 'intro_s2_1to1_pt_60m',
    offerId: 'seed_offer_main_1to1',
    title: 'Session 2: 1-1 Personal Training Slot (Hour 1 of 4)',
    shortBadge: '1 Hour 1-1 PT (60 Mins)',
    category: 'strength',
    durationMinutes: 60,
    durationLabel: '1 Hour (60 Mins)',
    isNinetyMinuteExtended: false,
    location: 'JSC PT & Performance Studio — Private 1-1 Coaching Pod',
    description:
      'Dedicated 1-hour private 1-1 personal training session tailored to your goals, technique, and strength progression (Hour 1 of 4).',
    defaultStartTime: '10:00',
    preferredDayOfWeek: 2, // Tuesday
  },
  {
    stepNumber: 3,
    sessionKey: 'intro_s3_1to1_pt_60m',
    offerId: 'seed_offer_main_1to1',
    title: 'Session 3: 1-1 Personal Training Slot (Hour 2 of 4)',
    shortBadge: '1 Hour 1-1 PT (60 Mins)',
    category: 'strength',
    durationMinutes: 60,
    durationLabel: '1 Hour (60 Mins)',
    isNinetyMinuteExtended: false,
    location: 'JSC PT & Performance Studio — Private 1-1 Coaching Pod',
    description:
      'Dedicated 1-hour private 1-1 personal training session building progressive overload, movement confidence, and conditioning (Hour 2 of 4).',
    defaultStartTime: '10:00',
    preferredDayOfWeek: 3, // Wednesday
  },
  {
    stepNumber: 4,
    sessionKey: 'intro_s4_1to1_pt_60m',
    offerId: 'seed_offer_main_1to1',
    title: 'Session 4: 1-1 Personal Training Slot (Hour 3 of 4)',
    shortBadge: '1 Hour 1-1 PT (60 Mins)',
    category: 'strength',
    durationMinutes: 60,
    durationLabel: '1 Hour (60 Mins)',
    isNinetyMinuteExtended: false,
    location: 'JSC PT & Performance Studio — Private 1-1 Coaching Pod',
    description:
      'Dedicated 1-hour private 1-1 personal training session focused on compound strength, accessory work, and metabolic conditioning (Hour 3 of 4).',
    defaultStartTime: '10:00',
    preferredDayOfWeek: 4, // Thursday
  },
  {
    stepNumber: 5,
    sessionKey: 'intro_s5_1to1_pt_60m',
    offerId: 'seed_offer_main_1to1',
    title: 'Session 5: 1-1 Personal Training Slot (Hour 4 of 4)',
    shortBadge: '1 Hour 1-1 PT (60 Mins)',
    category: 'strength',
    durationMinutes: 60,
    durationLabel: '1 Hour (60 Mins)',
    isNinetyMinuteExtended: false,
    location: 'JSC PT & Performance Studio — Private 1-1 Coaching Pod',
    description:
      'Dedicated 1-hour private 1-1 personal training session to consolidate your technique, benchmark your progress, and map your next block (Hour 4 of 4).',
    defaultStartTime: '10:00',
    preferredDayOfWeek: 5, // Friday
  },
];

export interface ScheduledIntroSessionItem {
  template: IntroPackageSessionTemplate;
  dateIso: string;
  startTime: string;
  endTime: string;
}

export interface IntroSixSessionBookingSubmission {
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  paymentChoice: 'full' | 'deposit';
  depositPercent: number; // 100 if full, or 20 / 25 / 33 / 50
  amountPaidNowPence: number;
  remainingBalancePence: number;
  totalPackagePence: number;
  scheduledSessions: ScheduledIntroSessionItem[];
  materializedSlots: DiarySlot[];
}

interface IntroductorySixSessionOfferModalProps {
  isOpen: boolean;
  onClose: () => void;
  isRegisteredClient: boolean;
  hasBookedAnySession: boolean;
  registeredHoursAgo?: number | null;
  currentUserUid?: string;
  currentUserName?: string;
  currentUserEmail?: string;
  existingBookings: Booking[];
  onConfirmPackageBooking: (submission: IntroSixSessionBookingSubmission) => Promise<boolean>;
  onOpenRegisterOrSignIn?: () => void;
}

const CANDIDATE_START_TIMES: string[] = [
  '06:30',
  '07:00',
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '17:30',
  '18:00',
  '18:30',
  '19:00',
];

function parseTimeToMinutes(timeStr: string): number {
  const [hh, mm] = (timeStr || '09:00').split(':').map((n) => parseInt(n, 10));
  return (Number.isNaN(hh) ? 9 : hh) * 60 + (Number.isNaN(mm) ? 0 : mm);
}

function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function computeEndTimeForDuration(startTime: string, durationMinutes: number): string {
  return formatMinutesToHHMM(parseTimeToMinutes(startTime) + durationMinutes);
}

function formatDateFriendly(dateIso: string): string {
  const parts = dateIso.split('-').map(Number);
  if (parts.length !== 3) return dateIso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${weekday}, ${dd}-${mm}-${yyyy}`;
}

function addDaysToIso(baseIso: string, daysToAdd: number): string {
  const parts = baseIso.split('-').map(Number);
  const d =
    parts.length === 3
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  d.setDate(d.getDate() + daysToAdd);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getTodayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function inferBookingDurationMinutes(booking: Booking): number {
  const titleLower = (booking.offerTitle || '').toLowerCase();
  if (
    titleLower.includes('1½') ||
    titleLower.includes('1.5') ||
    titleLower.includes('90 min') ||
    titleLower.includes('90m') ||
    titleLower.includes('introduction to')
  ) {
    return 90;
  }
  if (titleLower.includes('30 min') || titleLower.includes('30m') || titleLower.includes('evaluation')) {
    return 30;
  }
  return 60;
}

export const IntroductorySixSessionOfferModal: React.FC<
  IntroductorySixSessionOfferModalProps
> = ({
  isOpen,
  onClose,
  isRegisteredClient,
  hasBookedAnySession,
  registeredHoursAgo,
  currentUserName,
  currentUserEmail,
  existingBookings,
  onConfirmPackageBooking,
}) => {
  const [activeStep, setActiveStep] = useState<'offer_overview' | 'schedule_6_dates' | 'payment' | 'confirmed'>(
    'offer_overview'
  );

  // Build upcoming 42 calendar days starting tomorrow for clean diary selection
  const upcomingCalendarDays = useMemo(() => {
    const today = getTodayIso();
    const list: { dateIso: string; label: string; dayOfWeek: number; shortDay: string }[] = [];
    for (let i = 1; i <= 42; i++) {
      const iso = addDaysToIso(today, i);
      const [y, m, d] = iso.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      list.push({
        dateIso: iso,
        label: formatDateFriendly(iso),
        dayOfWeek: dt.getDay(),
        shortDay: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
      });
    }
    return list;
  }, []);

  // Build smart initial 6-session schedule
  const buildPresetSchedule = (mode: 'recommended' | '3_week_fast' | '6_week_steady') => {
    const today = getTodayIso();
    const result: Record<number, { dateIso: string; startTime: string }> = {};

    INTRO_SIX_SESSION_TEMPLATES.forEach((tpl, idx) => {
      let dayOffset = idx + 1;
      if (mode === 'recommended') {
        // Place Session 1 tomorrow, then Sessions 2-5 across the next 7-10 days on or near their signature days, then Session 6
        const offsets = [1, 2, 4, 6, 8, 11];
        dayOffset = offsets[idx] || idx + 1;
      } else if (mode === '3_week_fast') {
        // 2 sessions per week over 3 weeks (e.g., Tue & Thu)
        const offsets = [1, 3, 8, 10, 15, 17];
        dayOffset = offsets[idx] || idx * 3 + 1;
      } else if (mode === '6_week_steady') {
        // 1 session per week over 6 weeks
        dayOffset = idx * 7 + 2;
      }

      const targetDateIso = addDaysToIso(today, dayOffset);
      result[tpl.stepNumber] = {
        dateIso: targetDateIso,
        startTime: tpl.defaultStartTime,
      };
    });

    return result;
  };

  const [scheduleByStep, setScheduleByStep] = useState<
    Record<number, { dateIso: string; startTime: string }>
  >(() => buildPresetSchedule('recommended'));

  const [expandedSessionStep, setExpandedSessionStep] = useState<number>(2); // Default open on first 1½ hr session so user sees the 90-min diary scheduling immediately

  // Payment & Client Details State
  const [paymentChoice, setPaymentChoice] = useState<'full' | 'deposit'>('full');
  const [depositPercent, setDepositPercent] = useState<20 | 25 | 33 | 50>(20);
  const [clientName, setClientName] = useState<string>(currentUserName || '');
  const [clientEmail, setClientEmail] = useState<string>(currentUserEmail || '');
  const [clientPhone, setClientPhone] = useState<string>('07700 900412');
  const [cardNumber, setCardNumber] = useState<string>('4532 •••• •••• 8841');
  const [cardExpiry, setCardExpiry] = useState<string>('09/29');
  const [cardCvc, setCardCvc] = useState<string>('842');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedSubmission, setConfirmedSubmission] =
    useState<IntroSixSessionBookingSubmission | null>(null);
  const [calendarSyncStatus, setCalendarSyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'error'
  >('idle');

  useEffect(() => {
    if (currentUserName && !clientName) setClientName(currentUserName);
    if (currentUserEmail && !clientEmail) setClientEmail(currentUserEmail);
  }, [currentUserName, currentUserEmail, clientName, clientEmail]);

  useEffect(() => {
    if (isOpen && confirmedSubmission) {
      setActiveStep('offer_overview');
      setConfirmedSubmission(null);
      setCalendarSyncStatus('idle');
    }
  }, [isOpen]);

  // Index existing confirmed bookings by dateIso -> time interval [startMin, endMin]
  const existingDiaryIntervalsByDate = useMemo(() => {
    const map: Record<
      string,
      Array<{ startMin: number; endMin: number; title: string; userName: string }>
    > = {};
    existingBookings
      .filter((b) => b.status === 'confirmed')
      .forEach((b) => {
        const startMin = parseTimeToMinutes(b.startTime);
        const dur = inferBookingDurationMinutes(b);
        const endMin = startMin + dur;
        if (!map[b.dateIso]) map[b.dateIso] = [];
        map[b.dateIso].push({
          startMin,
          endMin,
          title: b.offerTitle,
          userName: b.userName,
        });
      });
    return map;
  }, [existingBookings]);

  // Check if a candidate [startMin, startMin + durationMinutes] on dateIso conflicts with existing diary bookings or any of the other 5 sessions in the package
  const evaluateSlotConflict = (
    stepNumber: number,
    dateIso: string,
    startTime: string,
    durationMinutes: number
  ): { hasConflict: boolean; reason?: string } => {
    const startMin = parseTimeToMinutes(startTime);
    const endMin = startMin + durationMinutes;

    // 1. Check against other 5 sessions in this 6-session package
    for (const tpl of INTRO_SIX_SESSION_TEMPLATES) {
      if (tpl.stepNumber === stepNumber) continue;
      const otherPick = scheduleByStep[tpl.stepNumber];
      if (!otherPick || otherPick.dateIso !== dateIso) continue;
      const otherStart = parseTimeToMinutes(otherPick.startTime);
      const otherEnd = otherStart + tpl.durationMinutes;
      if (startMin < otherEnd && endMin > otherStart) {
        return {
          hasConflict: true,
          reason: `Overlaps with your Session ${tpl.stepNumber} (${otherPick.startTime}–${formatMinutesToHHMM(
            otherEnd
          )})`,
        };
      }
    }

    // 2. Check against existing confirmed studio 1-to-1 bookings on that date
    const existingOnDay = existingDiaryIntervalsByDate[dateIso] || [];
    for (const interval of existingOnDay) {
      if (startMin < interval.endMin && endMin > interval.startMin) {
        return {
          hasConflict: true,
          reason: `Diary busy (${formatMinutesToHHMM(interval.startMin)}–${formatMinutesToHHMM(
            interval.endMin
          )})`,
        };
      }
    }

    return { hasConflict: false };
  };

  const scheduledSessionsList = useMemo<ScheduledIntroSessionItem[]>(() => {
    return INTRO_SIX_SESSION_TEMPLATES.map((tpl) => {
      const pick = scheduleByStep[tpl.stepNumber] || {
        dateIso: addDaysToIso(getTodayIso(), tpl.stepNumber),
        startTime: tpl.defaultStartTime,
      };
      return {
        template: tpl,
        dateIso: pick.dateIso,
        startTime: pick.startTime,
        endTime: computeEndTimeForDuration(pick.startTime, tpl.durationMinutes),
      };
    });
  }, [scheduleByStep]);

  const anyScheduleConflicts = useMemo(() => {
    for (const item of scheduledSessionsList) {
      const check = evaluateSlotConflict(
        item.template.stepNumber,
        item.dateIso,
        item.startTime,
        item.template.durationMinutes
      );
      if (check.hasConflict) {
        return {
          stepNumber: item.template.stepNumber,
          title: item.template.title,
          reason: check.reason || 'Time slot conflict',
        };
      }
    }
    return null;
  }, [scheduledSessionsList, existingDiaryIntervalsByDate]);

  const amountPaidNowPence = useMemo(() => {
    if (paymentChoice === 'full') return INTRO_SIX_SESSION_PACKAGE_PRICE_PENCE;
    return Math.round((INTRO_SIX_SESSION_PACKAGE_PRICE_PENCE * depositPercent) / 100);
  }, [paymentChoice, depositPercent]);

  const remainingBalancePence = useMemo(() => {
    return Math.max(0, INTRO_SIX_SESSION_PACKAGE_PRICE_PENCE - amountPaidNowPence);
  }, [amountPaidNowPence]);

  if (!isOpen) return null;

  const handleApplySmartPreset = (mode: 'recommended' | '3_week_fast' | '6_week_steady') => {
    const base = buildPresetSchedule(mode);
    // Ensure zero conflicts with existing diary bookings by nudging startTime if needed
    const resolved: Record<number, { dateIso: string; startTime: string }> = { ...base };
    INTRO_SIX_SESSION_TEMPLATES.forEach((tpl) => {
      const pick = resolved[tpl.stepNumber];
      const existingOnDay = existingDiaryIntervalsByDate[pick.dateIso] || [];
      const isBusy = (candidateStart: string) => {
        const sMin = parseTimeToMinutes(candidateStart);
        const eMin = sMin + tpl.durationMinutes;
        return existingOnDay.some((iv) => sMin < iv.endMin && eMin > iv.startMin);
      };
      if (isBusy(pick.startTime)) {
        const alt = CANDIDATE_START_TIMES.find((t) => !isBusy(t));
        if (alt) {
          resolved[tpl.stepNumber] = { ...pick, startTime: alt };
        }
      }
    });
    setScheduleByStep(resolved);
    setErrorMessage(null);
  };

  const handleConfirmAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (anyScheduleConflicts) {
      setErrorMessage(
        `Please resolve the diary overlap on Session ${anyScheduleConflicts.stepNumber}: ${anyScheduleConflicts.reason}`
      );
      setActiveStep('schedule_6_dates');
      setExpandedSessionStep(anyScheduleConflicts.stepNumber);
      return;
    }

    const cleanName = (clientName || currentUserName || 'Club Member').trim();
    if (cleanName.length < 2) {
      setErrorMessage('Please enter your full name to reserve your 6 sessions.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Distribute package price across the sessions (Free 30m Consult = 0p, 4x 1-hr 1-1 PT = 2500p (£25.00 each) -> total = 10000p (£100.00))
      const sessionFullPriceMap: Record<number, number> = {
        30: 0,
        60: 2500,
        90: 2500,
      };

      const materializedSlots: DiarySlot[] = scheduledSessionsList.map((item) => {
        const cleanDate = item.dateIso.replace(/-/g, '');
        const cleanTime = item.startTime.replace(':', '');
        const slotId = `pt_intro6_s${item.template.stepNumber}_${cleanDate}_${cleanTime}`;
        const fullSessionPricePence =
          sessionFullPriceMap[item.template.durationMinutes] ?? 2500;
        const durationTag =
          item.template.durationMinutes === 90
            ? `1½ Hrs (${item.startTime}–${item.endTime})`
            : item.template.durationMinutes === 30
              ? `Free 30 Min Consultation (${item.startTime}–${item.endTime})`
              : `1 Hr 1-1 PT (${item.startTime}–${item.endTime})`;

        return {
          id: slotId,
          offerId: item.template.offerId,
          offerTitle: `${item.template.title.replace(/^Session \d+:\s*/, '')} · ${durationTag}`,
          category: item.template.category,
          dateIso: item.dateIso,
          startTime: item.startTime,
          durationMinutes: item.template.durationMinutes,
          pricePence: fullSessionPricePence,
          maxCapacity: 1,
          bookedCount: 1,
          location: item.template.location,
          status: 'full',
          authorId: 'collett_trainer',
        };
      });

      const submission: IntroSixSessionBookingSubmission = {
        clientName: cleanName,
        clientEmail: (clientEmail || currentUserEmail || 'member@collettpt.co.uk').trim(),
        clientPhone: clientPhone.trim(),
        paymentChoice,
        depositPercent: paymentChoice === 'full' ? 100 : depositPercent,
        amountPaidNowPence,
        remainingBalancePence,
        totalPackagePence: INTRO_SIX_SESSION_PACKAGE_PRICE_PENCE,
        scheduledSessions: scheduledSessionsList,
        materializedSlots,
      };

      const ok = await onConfirmPackageBooking(submission);
      if (ok) {
        setConfirmedSubmission(submission);
        setActiveStep('confirmed');
      } else {
        setErrorMessage('Could not complete booking. Please check your details and try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSyncAllSixToGoogleCalendar = async () => {
    if (!confirmedSubmission) return;
    setCalendarSyncStatus('syncing');
    try {
      await syncSessionsToGoogleCalendarOneClick(
        confirmedSubmission.scheduledSessions.map((item, idx) => ({
          bookingId: `intro6_${Date.now()}_${idx}`,
          slotId: confirmedSubmission.materializedSlots[idx]?.id || `intro6_slot_${idx}`,
          title: `JSC PT & Performance (${item.template.durationLabel}): ${item.template.title}`,
          dateIso: item.dateIso,
          startTime: item.startTime,
          durationMinutes: item.template.durationMinutes,
          location: item.template.location,
          description: `${item.template.description}\nPackage: Free 30 Min Consultation and 4 hours 1-1 Personal Training for £100`,
        }))
      );
      setCalendarSyncStatus('synced');
    } catch {
      setCalendarSyncStatus('error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intro-six-session-offer-title"
    >
      <div className="bg-white border-2 border-slate-900 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl my-auto max-h-[94vh] flex flex-col">
        {/* Top Offer Banner Header */}
        <div className="bg-slate-900 text-white px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-800 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>New Client Introductory 1-1 Offer</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-mono font-bold">
                  <Clock className="w-3 h-3" />
                  <span>Free 30 Min Consultation + 4 Hours 1-1 Personal Training · £100</span>
                </span>
                {!isRegisteredClient ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-[10px] font-mono">
                    Unregistered Visitor Exclusive
                  </span>
                ) : !hasBookedAnySession ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-[10px] font-mono">
                    {typeof registeredHoursAgo === 'number' && registeredHoursAgo <= 24
                      ? '24-Hour New Member First-Booking Offer'
                      : 'Registered Member First-Booking Offer'}
                  </span>
                ) : null}
              </div>

              <h2
                id="intro-six-session-offer-title"
                className="font-display text-xl sm:text-2xl md:text-3xl font-extrabold uppercase tracking-tight text-white leading-tight"
              >
                Free 30 Min Consultation and 4 hours 1-1 Personal Training for{' '}
                <span className="text-amber-400">£100</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                Includes your <strong className="text-white">Free 30 Min Consultation</strong> plus{' '}
                <strong className="text-amber-300">4 hours of 1-1 Personal Training</strong> (four
                dedicated 1-hour private 1-1 personal training slots). Book your dates into the diary
                now and pay in full (£100) or lock them in with a deposit.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
              aria-label="Close introductory offer popup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 3-Step Navigation Progress Pills */}
          {activeStep !== 'confirmed' && (
            <div className="grid grid-cols-3 gap-2 pt-4 mt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setActiveStep('offer_overview')}
                className={`px-3 py-2 rounded-xl text-left transition-all cursor-pointer border ${
                  activeStep === 'offer_overview'
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-extrabold shadow-xs'
                    : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-800'
                }`}
              >
                <div className="text-[10px] font-mono uppercase tracking-wider opacity-80">
                  Step 1 of 3
                </div>
                <div className="text-xs sm:text-sm font-bold truncate">
                  1. Offer Breakdown (£100)
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveStep('schedule_6_dates')}
                className={`px-3 py-2 rounded-xl text-left transition-all cursor-pointer border ${
                  activeStep === 'schedule_6_dates'
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-extrabold shadow-xs'
                    : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-800'
                }`}
              >
                <div className="text-[10px] font-mono uppercase tracking-wider opacity-80">
                  Step 2 of 3
                </div>
                <div className="text-xs sm:text-sm font-bold truncate">
                  2. Schedule Consultation &amp; 4× 1-1 PT
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveStep('payment')}
                className={`px-3 py-2 rounded-xl text-left transition-all cursor-pointer border ${
                  activeStep === 'payment'
                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-extrabold shadow-xs'
                    : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-800'
                }`}
              >
                <div className="text-[10px] font-mono uppercase tracking-wider opacity-80">
                  Step 3 of 3
                </div>
                <div className="text-xs sm:text-sm font-bold truncate">
                  3. Pay in Full (£100) or Deposit
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-slate-50">
          {/* STEP 1: OFFER OVERVIEW & BREAKDOWN */}
          {activeStep === 'offer_overview' && (
            <div className="space-y-5">
              {/* Value Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
                  <div className="text-[11px] font-mono uppercase text-slate-500 font-semibold">
                    1-1 Personal Training
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                    4 Hours
                  </div>
                  <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                    + Free 30 Min Consultation
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
                  <div className="text-[11px] font-mono uppercase text-slate-500 font-semibold">
                    Introductory Price
                  </div>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-xl sm:text-2xl font-extrabold text-emerald-600">
                      £100
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    Free 30m Consult + 4× 1-Hr 1-1 PT
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
                  <div className="text-[11px] font-mono uppercase text-slate-500 font-semibold">
                    1-1 Training Slots
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-indigo-600 mt-0.5">
                    4 × 1 Hr
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    Private 1-1 Personal Training
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
                  <div className="text-[11px] font-mono uppercase text-slate-500 font-semibold">
                    Deposit Option Available
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-amber-600 mt-0.5">
                    From £20.00
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    20% deposit or £100 in full
                  </div>
                </div>
              </div>

              {/* Complete Breakdown Cards */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-wider text-indigo-600 font-bold">
                      What You Get in Your New Introduction Offer
                    </div>
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                      Free 30 Min Consultation and 4 hours 1-1 Personal Training for £100
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold border border-amber-300 self-start sm:self-auto">
                    <Timer className="w-3.5 h-3.5" />
                    <span>Free 30m Consult + 4 × 1-Hour 1-1 PT = £100</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {INTRO_SIX_SESSION_TEMPLATES.map((tpl) => {
                    const scheduled = scheduledSessionsList.find(
                      (s) => s.template.stepNumber === tpl.stepNumber
                    );
                    return (
                      <div
                        key={tpl.sessionKey}
                        className={`rounded-xl p-3.5 border transition-all ${
                          tpl.isNinetyMinuteExtended
                            ? 'bg-indigo-50/50 border-indigo-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-slate-900 text-white">
                            Session {tpl.stepNumber} of {INTRO_SIX_SESSION_TEMPLATES.length}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-mono font-extrabold ${
                              tpl.isNinetyMinuteExtended
                                ? 'bg-amber-400 text-slate-950 border border-amber-500'
                                : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            <span>{tpl.durationLabel}</span>
                          </span>
                        </div>

                        <h4 className="text-sm font-extrabold text-slate-900 mt-2">
                          {tpl.title.replace(/^Session \d+:\s*/, '')}
                        </h4>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {tpl.description}
                        </p>

                        {scheduled && (
                          <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] font-mono text-slate-700">
                            <span>
                              Suggested:{' '}
                              <strong className="text-slate-900">
                                {formatDateFriendly(scheduled.dateIso)}
                              </strong>
                            </span>
                            <span className="font-bold text-indigo-700">
                              {scheduled.startTime} – {scheduled.endTime}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Bar to Proceed to Scheduling or Express Deposit/Full Checkout */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
                    Ready to Lock In Your Consultation &amp; 4 Hours 1-1 PT?
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300">
                    Choose your preferred dates in the diary for your{' '}
                    <strong className="text-white">Free 30 Min Consultation</strong> and{' '}
                    <strong className="text-white">4 hours of 1-1 Personal Training</strong>, and pay
                    in full (£100) or with a deposit.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveStep('schedule_6_dates')}
                    className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Schedule Your Dates in the Diary →</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: INTERACTIVE DIARY SCHEDULER */}
          {activeStep === 'schedule_6_dates' && (
            <div className="space-y-4">
              {/* Top Notice & Preset Schedule Buttons */}
              <div className="bg-indigo-950 text-white rounded-2xl p-4 sm:p-5 space-y-3 border border-indigo-800">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-amber-300 font-bold">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Live 1-1 Diary Availability Check</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-extrabold text-white">
                      Select Your Dates for Your Free 30 Min Consultation &amp; 4 Hours 1-1 Personal Training
                    </h3>
                    <p className="text-xs text-indigo-200 max-w-2xl">
                      Session 1 is your <strong className="text-amber-300">Free 30 Min Consultation</strong>, and Sessions 2–5 are your <strong className="text-white">four 1-hour 1-1 Personal Training slots</strong> (£100 total).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApplySmartPreset('recommended')}
                      className="px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-700 text-white text-xs font-bold border border-indigo-600 cursor-pointer transition-colors"
                    >
                      Auto-Suggest Next 6 Available
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplySmartPreset('3_week_fast')}
                      className="px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-700 text-white text-xs font-bold border border-indigo-600 cursor-pointer transition-colors"
                    >
                      2× / Week (3 Weeks)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplySmartPreset('6_week_steady')}
                      className="px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-700 text-white text-xs font-bold border border-indigo-600 cursor-pointer transition-colors"
                    >
                      1× / Week (6 Weeks)
                    </button>
                  </div>
                </div>
              </div>

              {anyScheduleConflicts && (
                <div className="p-3.5 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
                  <span>
                    ⚠️ Diary Overlap Detected on Session {anyScheduleConflicts.stepNumber} ({anyScheduleConflicts.title}):{' '}
                    {anyScheduleConflicts.reason}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleApplySmartPreset('recommended')}
                    className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Auto-Fix Overlap
                  </button>
                </div>
              )}

              {/* 6 Interactive Session Cards */}
              <div className="space-y-3">
                {scheduledSessionsList.map((item) => {
                  const { template: tpl, dateIso, startTime, endTime } = item;
                  const isExpanded = expandedSessionStep === tpl.stepNumber;
                  const conflictCheck = evaluateSlotConflict(
                    tpl.stepNumber,
                    dateIso,
                    startTime,
                    tpl.durationMinutes
                  );

                  return (
                    <div
                      key={tpl.sessionKey}
                      className={`rounded-2xl border-2 transition-all overflow-hidden bg-white ${
                        conflictCheck.hasConflict
                          ? 'border-rose-400'
                          : isExpanded
                            ? 'border-slate-900 shadow-md'
                            : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {/* Session Header Bar */}
                      <div
                        onClick={() =>
                          setExpandedSessionStep(isExpanded ? 0 : tpl.stepNumber)
                        }
                        className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/80 transition-colors"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-xs font-mono font-bold">
                              Session {tpl.stepNumber} of {INTRO_SIX_SESSION_TEMPLATES.length}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-md text-xs font-mono font-extrabold ${
                                tpl.isNinetyMinuteExtended
                                  ? 'bg-amber-400 text-slate-950 border border-amber-500'
                                  : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              }`}
                            >
                              {tpl.durationLabel}
                            </span>
                            {tpl.isNinetyMinuteExtended && (
                              <span className="text-[11px] font-mono font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                                Reserves 90-Min Block in Diary
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                            {tpl.title.replace(/^Session \d+:\s*/, '')}
                          </h4>
                        </div>

                        <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                          <div className="text-left sm:text-right bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                            <div className="text-xs font-extrabold text-slate-900">
                              {formatDateFriendly(dateIso)}
                            </div>
                            <div className="text-xs font-mono font-bold text-indigo-700">
                              {startTime} – {endTime} ({tpl.durationMinutes} mins)
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedSessionStep(isExpanded ? 0 : tpl.stepNumber);
                            }}
                            className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                          >
                            {isExpanded ? 'Done ▲' : 'Change Date/Time ▼'}
                          </button>
                        </div>
                      </div>

                      {/* Expanded Date & Time Window Picker */}
                      {isExpanded && (
                        <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                            {/* Date Picker Column */}
                            <div className="md:col-span-5 space-y-2">
                              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                                1. Choose Diary Date for Session {tpl.stepNumber}
                              </label>
                              <UkDateInput
                                min={upcomingCalendarDays[0]?.dateIso || getTodayIso()}
                                value={dateIso}
                                onChange={(e) => {
                                  if (!e.target.value) return;
                                  setScheduleByStep((prev) => ({
                                    ...prev,
                                    [tpl.stepNumber]: {
                                      ...prev[tpl.stepNumber],
                                      dateIso: e.target.value,
                                    },
                                  }));
                                }}
                                className="w-full px-3 py-2 text-sm font-bold bg-white border border-slate-300 rounded-xl"
                              />

                              <div className="text-[11px] font-semibold text-slate-500 pt-1">
                                Or quick-pick an upcoming date:
                              </div>
                              <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto pr-1">
                                {upcomingCalendarDays.slice(0, 18).map((dObj) => {
                                  const isSelectedDate = dObj.dateIso === dateIso;
                                  return (
                                    <button
                                      key={dObj.dateIso}
                                      type="button"
                                      onClick={() =>
                                        setScheduleByStep((prev) => ({
                                          ...prev,
                                          [tpl.stepNumber]: {
                                            ...prev[tpl.stepNumber],
                                            dateIso: dObj.dateIso,
                                          },
                                        }))
                                      }
                                      className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border-2 text-center cursor-pointer transition-colors ${
                                        isSelectedDate
                                          ? 'timeslot-card-picked bg-indigo-600 text-white border-indigo-700'
                                          : 'timeslot-card-open bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                      }`}
                                    >
                                      {dObj.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Start-to-End Time Window Picker Column */}
                            <div className="md:col-span-7 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                                  2. Select {tpl.durationLabel} Diary Window ({formatDateFriendly(dateIso)})
                                </label>
                                <span className="text-[11px] font-mono text-indigo-700 font-bold">
                                  Duration: {tpl.durationMinutes} mins
                                </span>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {CANDIDATE_START_TIMES.map((candidateStart) => {
                                  const candidateEnd = computeEndTimeForDuration(
                                    candidateStart,
                                    tpl.durationMinutes
                                  );
                                  const check = evaluateSlotConflict(
                                    tpl.stepNumber,
                                    dateIso,
                                    candidateStart,
                                    tpl.durationMinutes
                                  );
                                  const isSelectedTime = startTime === candidateStart;

                                  return (
                                    <button
                                      key={candidateStart}
                                      type="button"
                                      disabled={check.hasConflict}
                                      onClick={() =>
                                        setScheduleByStep((prev) => ({
                                          ...prev,
                                          [tpl.stepNumber]: {
                                            ...prev[tpl.stepNumber],
                                            startTime: candidateStart,
                                          },
                                        }))
                                      }
                                      title={check.reason || `Book ${candidateStart} – ${candidateEnd}`}
                                      className={`px-2.5 py-2 rounded-xl border-2 text-left transition-all ${
                                        isSelectedTime
                                          ? 'timeslot-card-picked bg-slate-900 text-white border-slate-900 font-extrabold shadow-xs cursor-pointer'
                                          : check.hasConflict
                                            ? 'timeslot-card-closed bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                                            : 'timeslot-card-open bg-white text-slate-800 border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 cursor-pointer'
                                      }`}
                                    >
                                      <div className="text-xs font-mono font-bold">
                                        {candidateStart} – {candidateEnd}
                                      </div>
                                      <div
                                        className={`text-[10px] truncate ${
                                          isSelectedTime
                                            ? 'text-amber-300'
                                            : check.hasConflict
                                              ? 'text-rose-500'
                                              : 'text-slate-500'
                                        }`}
                                      >
                                        {check.hasConflict
                                          ? check.reason
                                          : tpl.isNinetyMinuteExtended
                                            ? '1½ Hr Block Open'
                                            : `${tpl.durationMinutes}m Slot Open`}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Bottom Navigation Bar */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-mono uppercase text-emerald-400 font-bold">
                    All Sessions Scheduled · Free 30m Consult + 4 Hours 1-1 PT
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    Free 30 Min Consultation + 4 × 1-Hour 1-1 Personal Training ={' '}
                    <strong className="text-white">£100 Total</strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentChoice('deposit');
                      setActiveStep('payment');
                    }}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/40 font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                  >
                    Pay Deposit (From £20.00) →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentChoice('full');
                      setActiveStep('payment');
                    }}
                    className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-md"
                  >
                    <span>Pay in Full (£100) or Choose Deposit</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: PAY IN FULL (£100) OR PAY WITH A DEPOSIT */}
          {activeStep === 'payment' && (
            <form onSubmit={handleConfirmAndPay} className="space-y-5">
              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs sm:text-sm font-bold">
                  {errorMessage}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left 7 Columns: Payment Option Selector + Client & Card Form */}
                <div className="lg:col-span-7 space-y-4">
                  {/* Payment Mode Selector: Pay in Full vs Pay with Deposit */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
                    <div className="text-xs font-mono uppercase tracking-wider text-indigo-600 font-bold">
                      1. Choose How You Would Like to Pay
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentChoice('full')}
                        className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          paymentChoice === 'full'
                            ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono uppercase font-extrabold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                            Pay in Full
                          </span>
                          <CreditCard className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 mt-2">
                          £100.00 <span className="text-xs font-normal text-slate-500">today</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Covers your Free 30 Min Consultation and all 4 hours of 1-1 Personal Training in full.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentChoice('deposit')}
                        className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          paymentChoice === 'deposit'
                            ? 'border-amber-500 bg-amber-50/70 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono uppercase font-extrabold text-amber-900 bg-amber-200 px-2 py-0.5 rounded">
                            Pay with a Deposit
                          </span>
                          <Wallet className="w-4 h-4 text-amber-600" />
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 mt-2">
                          £{(amountPaidNowPence / 100).toFixed(2)}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({depositPercent}% deposit)
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Locks in all 6 dates now. Remaining £{(remainingBalancePence / 100).toFixed(2)}{' '}
                          payable at the studio.
                        </p>
                      </button>
                    </div>

                    {/* Deposit Percentage Selector when Deposit is active */}
                    {paymentChoice === 'deposit' && (
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-bold text-amber-950">
                          <span>Select Your Deposit Amount Today:</span>
                          <span className="font-mono">
                            Balance Due Later: £{(remainingBalancePence / 100).toFixed(2)}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {([20, 25, 33, 50] as const).map((pct) => {
                            const depPence = Math.round(
                              (INTRO_SIX_SESSION_PACKAGE_PRICE_PENCE * pct) / 100
                            );
                            const active = depositPercent === pct;
                            return (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => setDepositPercent(pct)}
                                className={`py-2 px-2 rounded-lg border text-center cursor-pointer transition-all ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900 font-extrabold'
                                    : 'bg-white text-slate-700 border-amber-300 hover:bg-amber-100/50 font-semibold'
                                }`}
                              >
                                <div className="text-xs font-mono">{pct}% Deposit</div>
                                <div className="text-xs font-extrabold">
                                  £{(depPence / 100).toFixed(2)}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Client Contact & Card Details */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
                    <div className="text-xs font-mono uppercase tracking-wider text-indigo-600 font-bold">
                      2. Your Details &amp; Secure Card Checkout
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Your Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="e.g., Jordan Taylor"
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Email Address (for Diary Receipts) *
                        </label>
                        <input
                          type="email"
                          required
                          value={clientEmail}
                          onChange={(e) => setClientEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <div className="sm:col-span-1">
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Mobile Number
                        </label>
                        <input
                          type="tel"
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Card Number
                        </label>
                        <input
                          type="text"
                          required
                          value={cardNumber}
                          onChange={(e) => setCardNumber(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Expiry Date
                        </label>
                        <input
                          type="text"
                          required
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Security CVC
                        </label>
                        <input
                          type="text"
                          required
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right 5 Columns: 6 Scheduled Dates Summary & Final Submit */}
                <div className="lg:col-span-5 bg-slate-900 text-white rounded-2xl p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div>
                      <div className="text-[11px] font-mono uppercase text-amber-400 font-bold">
                        Your Scheduled Diary Sessions
                      </div>
                      <h4 className="text-base font-extrabold text-white">
                        Free 30 Min Consultation + 4 Hours 1-1 PT
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveStep('schedule_6_dates')}
                      className="text-xs font-mono text-indigo-300 hover:text-white underline cursor-pointer"
                    >
                      Edit Dates
                    </button>
                  </div>

                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {scheduledSessionsList.map((item) => (
                      <div
                        key={item.template.sessionKey}
                        className="p-2.5 rounded-xl bg-slate-800/90 border border-slate-700 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            S{item.template.stepNumber}:{' '}
                            {item.template.title.replace(/^Session \d+:\s*/, '')}
                          </div>
                          <div className="text-[11px] text-amber-300 font-mono">
                            {item.template.durationLabel}
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono">
                          <div className="text-white font-bold">
                            {formatDateFriendly(item.dateIso)}
                          </div>
                          <div className="text-[11px] text-emerald-300">
                            {item.startTime} – {item.endTime}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-slate-800 pt-3 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-400">
                      <span>Free 30 Min Consultation:</span>
                      <span className="font-mono text-emerald-400">£0.00 (FREE)</span>
                    </div>
                    <div className="flex justify-between text-slate-200 font-semibold">
                      <span>4 Hours 1-1 Personal Training Package Total:</span>
                      <span className="font-mono">£100.00</span>
                    </div>
                    <div className="flex justify-between text-base font-extrabold text-amber-400 pt-1 border-t border-slate-800">
                      <span>
                        {paymentChoice === 'full'
                          ? 'Total Payable Now (Full):'
                          : `Deposit Payable Now (${depositPercent}%):`}
                      </span>
                      <span className="font-mono">£{(amountPaidNowPence / 100).toFixed(2)}</span>
                    </div>
                    {paymentChoice === 'deposit' && (
                      <div className="flex justify-between text-xs text-slate-300 font-mono">
                        <span>Remaining Balance (Due at Studio):</span>
                        <span>£{(remainingBalancePence / 100).toFixed(2)}</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-lg"
                  >
                    <ShieldCheck className="w-5 h-5" />
                    <span>
                      {isSubmitting
                        ? 'Booking Sessions in Diary...'
                        : paymentChoice === 'full'
                          ? 'Confirm & Pay £100 in Full (Book All Dates)'
                          : `Confirm & Pay £${(amountPaidNowPence / 100).toFixed(
                              2
                            )} Deposit (Book All Dates)`}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* STEP 4: CONFIRMED RECEIPT & GOOGLE CALENDAR SYNC */}
          {activeStep === 'confirmed' && confirmedSubmission && (
            <div className="bg-white border-2 border-emerald-500 rounded-2xl p-5 sm:p-6 space-y-5 shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-xs font-mono uppercase tracking-wider font-extrabold text-emerald-700">
                      Thank You For Your Booking! · Introductory Package Confirmed
                    </span>
                    <h3 className="text-xl font-extrabold text-slate-900">
                      Thank you for your booking, {confirmedSubmission.clientName}! Your Free 30 Min Consultation &amp; 4 Hours 1-1 Personal Training Are Locked Into the Diary!
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                      Confirmation email sent to <strong>{confirmedSubmission.clientEmail}</strong> ·{' '}
                      {confirmedSubmission.paymentChoice === 'full'
                        ? 'Paid in Full (£100.00)'
                        : `£${(confirmedSubmission.amountPaidNowPence / 100).toFixed(2)} (${
                            confirmedSubmission.depositPercent
                          }% Deposit) Paid · £${(
                            confirmedSubmission.remainingBalancePence / 100
                          ).toFixed(2)} Balance Due at Studio`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {confirmedSubmission.scheduledSessions.map((item) => (
                  <div
                    key={item.template.sessionKey}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-bold text-slate-900">
                        Session {item.template.stepNumber} of {INTRO_SIX_SESSION_TEMPLATES.length}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                        {item.template.durationLabel}
                      </span>
                    </div>
                    <div className="text-xs font-extrabold text-slate-900">
                      {item.template.title.replace(/^Session \d+:\s*/, '')}
                    </div>
                    <div className="text-xs font-mono font-bold text-indigo-700 pt-1">
                      {formatDateFriendly(item.dateIso)} · {item.startTime} – {item.endTime}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleSyncAllSixToGoogleCalendar}
                  disabled={calendarSyncStatus === 'syncing' || calendarSyncStatus === 'synced'}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Calendar className="w-4 h-4" />
                  <span>
                    {calendarSyncStatus === 'syncing'
                      ? 'Syncing 6 Sessions to Google Calendar...'
                      : calendarSyncStatus === 'synced'
                        ? '✓ All 6 Sessions Synced to Google Calendar'
                        : 'Sync All 6 Sessions to Google Calendar'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs sm:text-sm cursor-pointer transition-colors"
                >
                  View My 6 Sessions in the Booking Diary →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
