import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  User,
  Mail,
  ShieldAlert,
  X,
  TrendingUp,
  RotateCcw,
  Search,
  ExternalLink,
  Dumbbell,
} from 'lucide-react';
import {
  Booking,
  DiarySlot,
  FitnessProgressEntry,
  MemberProfile,
  WorkoutLog,
} from '../types';
import {
  loadAllClientComprehensiveProfiles,
  type ClientComprehensiveProfileData,
} from './ClientProfilePage';
import { UkDateInput } from './UkDateInput';
import {
  DEFAULT_JSC_SENDER_EMAIL,
  loadBookingSenderEmailConfig,
  saveBookingSenderEmailConfig,
  loadSentBookingConfirmationEmails,
} from '../utils/bookingConfirmationEmail';
import {
  ADMIN_UNAVAILABILITY_UPDATED_EVENT,
  addAdminUnavailabilityBlock,
  AdminUnavailabilityBlock,
  AdminUnavailabilityPeriodType,
  ALL_HOURLY_SLOTS_6AM_TO_8PM,
  formatHourSlotAmPm,
  getDayUnavailabilitySummary,
  loadAdminUnavailabilityBlocks,
  PERIOD_TIME_WINDOWS,
  removeAdminUnavailabilityBlock,
  toggleSingleDayPeriodUnavailability,
} from '../utils/oneToOneAvailability';

export interface DiaryBookingEntry {
  id: string;
  bookingRef: string;
  dateIso: string; // YYYY-MM-DD
  timeLabel: string;
  sessionTitle: string;
  categoryLabel: string;
  location: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  memberUid?: string;
  spotsBooked: number;
  maxCapacity: number;
  amountGbp: number;
  paymentStatus: string;
  paymentReference?: string;
  bookingSource: '1-to-1 / Guided Booking' | 'Fitness Class / Group' | 'Introductory Package' | 'Studio Diary';
  partnerName?: string;
  notes?: string;
}

export interface AdminSevenDayDiaryOverviewProps {
  todayIso: string;
  members: MemberProfile[];
  slots: DiarySlot[];
  bookings: Booking[];
  progressCheckins?: FitnessProgressEntry[];
  workoutLogs?: WorkoutLog[];
  onNavigateToClientProfile?: (memberUid?: string) => void;
  onAdminBookConsultationInCalendar?: (payload: {
    clientName: string;
    clientEmail?: string;
    clientUid?: string;
    dateIso: string;
    startTime: string;
    location?: string;
    notes?: string;
  }) => Promise<void> | void;
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split('-').map(Number);
  const dt = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1, 12, 0, 0);
  dt.setDate(dt.getDate() + deltaDays);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatDayHeading(
  dateIso: string,
  todayIso: string
): { weekday: string; shortDate: string; relativeTag: string | null } {
  const parts = dateIso.split('-').map(Number);
  const dt = new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1, 12, 0, 0);
  const weekday = dt.toLocaleDateString('en-GB', { weekday: 'short' });
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const shortDate = `${dd}-${mm}-${yyyy}`;
  let relativeTag: string | null = null;
  if (dateIso === todayIso) relativeTag = 'Today';
  else if (dateIso === addDaysIso(todayIso, 1)) relativeTag = 'Tomorrow';
  else if (dateIso === addDaysIso(todayIso, -1)) relativeTag = 'Yesterday';
  return { weekday, shortDate, relativeTag };
}

export const AdminSevenDayDiaryOverview: React.FC<AdminSevenDayDiaryOverviewProps> = ({
  todayIso,
  members,
  slots,
  bookings,
  progressCheckins = [],
  workoutLogs = [],
  onNavigateToClientProfile,
  onAdminBookConsultationInCalendar,
}) => {
  const [windowStartIso, setWindowStartIso] = useState<string>(todayIso);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBooking, setSelectedBooking] = useState<DiaryBookingEntry | null>(null);
  const [openMobileDayIso, setOpenMobileDayIso] = useState<string | null>(null);
  const [showMobileBlockoutPanel, setShowMobileBlockoutPanel] = useState<boolean>(false);
  const [showMobileRegisterTable, setShowMobileRegisterTable] = useState<boolean>(false);
  const [showBookConsultationForm, setShowBookConsultationForm] = useState<boolean>(false);
  const [consultClientSelectUid, setConsultClientSelectUid] = useState<string>('');
  const [consultClientNameInput, setConsultClientNameInput] = useState<string>('');
  const [consultClientEmailInput, setConsultClientEmailInput] = useState<string>('');
  const [consultDateIsoInput, setConsultDateIsoInput] = useState<string>(() =>
    addDaysIso(todayIso, 1)
  );
  const [consultStartTimeInput, setConsultStartTimeInput] = useState<string>('10:00');
  const [consultLocationInput, setConsultLocationInput] = useState<string>(
    '10 Park Road, Raunds, Wellingborough NN9 6JL'
  );
  const [consultNotesInput, setConsultNotesInput] = useState<string>('');
  const [consultBookSaving, setConsultBookSaving] = useState<boolean>(false);
  const [consultBookFeedback, setConsultBookFeedback] = useState<string | null>(null);
  const [comprehensiveProfiles, setComprehensiveProfiles] = useState<
    Record<string, ClientComprehensiveProfileData>
  >({});

  useEffect(() => {
    setOpenMobileDayIso(null);
  }, [windowStartIso]);

  // Sender email settings state (allows Admin to configure JSC PT & Performance Gmail address; defaults to jsc.pt.performance@gmail.com)
  const [senderConfig, setSenderConfig] = useState(() => loadBookingSenderEmailConfig());
  const [senderInputEmail, setSenderInputEmail] = useState(
    () => loadBookingSenderEmailConfig().senderEmail
  );
  const [senderEmailFeedback, setSenderEmailFeedback] = useState<string | null>(null);
  const [sentEmailLogs, setSentEmailLogs] = useState(() => loadSentBookingConfirmationEmails());

  // Studio Unavailability & Holiday Blockouts State
  const [unavailabilityBlocks, setUnavailabilityBlocks] = useState<AdminUnavailabilityBlock[]>(() =>
    loadAdminUnavailabilityBlocks()
  );
  const [blockPeriodType, setBlockPeriodType] =
    useState<AdminUnavailabilityPeriodType>('full_day');
  const [blockStartDateIso, setBlockStartDateIso] = useState<string>(todayIso);
  const [blockEndDateIso, setBlockEndDateIso] = useState<string>(addDaysIso(todayIso, 4));
  const [blockCustomStartHour, setBlockCustomStartHour] = useState<string>('09:00');
  const [blockCustomEndHour, setBlockCustomEndHour] = useState<string>('15:00');
  const [blockReasonLabel, setBlockReasonLabel] = useState<string>('');
  const [unavailabilityFeedback, setUnavailabilityFeedback] = useState<string | null>(null);

  useEffect(() => {
    setComprehensiveProfiles(loadAllClientComprehensiveProfiles(members));
    const refreshProfiles = () => {
      setComprehensiveProfiles(loadAllClientComprehensiveProfiles(members));
    };
    const refreshEmails = () => {
      setSentEmailLogs(loadSentBookingConfirmationEmails());
      setSenderConfig(loadBookingSenderEmailConfig());
    };
    const refreshUnavailability = () => {
      setUnavailabilityBlocks(loadAdminUnavailabilityBlocks());
    };
    window.addEventListener('jsc-weekly-statistics-updated', refreshProfiles);
    window.addEventListener('jsc-booking-email-sent', refreshEmails);
    window.addEventListener('jsc-booking-sender-email-updated', refreshEmails);
    window.addEventListener(ADMIN_UNAVAILABILITY_UPDATED_EVENT, refreshUnavailability);
    return () => {
      window.removeEventListener('jsc-weekly-statistics-updated', refreshProfiles);
      window.removeEventListener('jsc-booking-email-sent', refreshEmails);
      window.removeEventListener('jsc-booking-sender-email-updated', refreshEmails);
      window.removeEventListener(ADMIN_UNAVAILABILITY_UPDATED_EVENT, refreshUnavailability);
    };
  }, [members]);

  const showTempUnavailabilityFeedback = (msg: string) => {
    setUnavailabilityFeedback(msg);
    window.setTimeout(() => {
      setUnavailabilityFeedback((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleAddUnavailabilityOrHolidayBlock = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveEndDateIso =
      blockPeriodType === 'holiday_range' || blockEndDateIso > blockStartDateIso
        ? blockEndDateIso >= blockStartDateIso
          ? blockEndDateIso
          : blockStartDateIso
        : blockStartDateIso;

    let startHour = '06:00';
    let endHour = '20:00';
    let defaultLabel = 'Unavailable — Full Day';

    if (blockPeriodType === 'custom_hours') {
      startHour =
        blockCustomStartHour <= blockCustomEndHour ? blockCustomStartHour : blockCustomEndHour;
      endHour =
        blockCustomEndHour >= blockCustomStartHour ? blockCustomEndHour : blockCustomStartHour;
      defaultLabel = `Unavailable (${formatHourSlotAmPm(startHour)} – ${formatHourSlotAmPm(endHour)})`;
    } else {
      const meta = PERIOD_TIME_WINDOWS[blockPeriodType];
      startHour = meta.startHour;
      endHour = meta.endHour;
      defaultLabel =
        blockPeriodType === 'holiday_range'
          ? 'Studio Holiday / Time Off'
          : `Unavailable — ${meta.shortLabel}`;
    }

    const finalLabel = blockReasonLabel.trim() || defaultLabel;
    const updated = addAdminUnavailabilityBlock({
      startDateIso: blockStartDateIso,
      endDateIso: effectiveEndDateIso,
      periodType: blockPeriodType,
      startHour,
      endHour,
      label: finalLabel,
    });
    setUnavailabilityBlocks(updated);
    setBlockReasonLabel('');
    showTempUnavailabilityFeedback(
      effectiveEndDateIso !== blockStartDateIso
        ? `Blocked out ${finalLabel} from ${formatDayHeading(blockStartDateIso, todayIso).shortDate} to ${formatDayHeading(effectiveEndDateIso, todayIso).shortDate}. Clients can no longer book slots during this period.`
        : `Blocked out ${finalLabel} on ${formatDayHeading(blockStartDateIso, todayIso).shortDate} (${formatHourSlotAmPm(startHour)} – ${formatHourSlotAmPm(endHour)}).`
    );
  };

  const handleQuickToggleDayPeriod = (
    dateIso: string,
    periodType: 'full_day' | 'morning' | 'afternoon' | 'evening'
  ) => {
    const res = toggleSingleDayPeriodUnavailability(dateIso, periodType);
    setUnavailabilityBlocks(res.blocks);
    const meta = PERIOD_TIME_WINDOWS[periodType];
    const dayHead = formatDayHeading(dateIso, todayIso);
    showTempUnavailabilityFeedback(
      res.added
        ? `Marked ${dayHead.weekday} ${dayHead.shortDate} (${meta.shortLabel}) as Unavailable.`
        : `Re-opened ${dayHead.weekday} ${dayHead.shortDate} (${meta.shortLabel}) for client bookings.`
    );
  };

  const handleRemoveUnavailabilityBlock = (id: string, label: string) => {
    const updated = removeAdminUnavailabilityBlock(id);
    setUnavailabilityBlocks(updated);
    showTempUnavailabilityFeedback(`Removed "${label}" blockout — studio slots re-opened.`);
  };

  const sevenDayDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => addDaysIso(windowStartIso, idx));
  }, [windowStartIso]);

  const allDiaryBookings = useMemo<DiaryBookingEntry[]>(() => {
    const entries: DiaryBookingEntry[] = [];
    const seenIds = new Set<string>();

    bookings
      .filter((b) => b.status !== 'cancelled')
      .forEach((b) => {
        if (seenIds.has(b.id)) return;
        seenIds.add(b.id);
        const matchingSlot = slots.find((s) => s.id === b.slotId);
        const matchingMember =
          members.find((m) => m.uid === b.userId || m.id === b.userId) ||
          members.find(
            (m) => m.displayName.toLowerCase() === (b.userName || '').toLowerCase()
          );
        const profile = matchingMember
          ? comprehensiveProfiles[matchingMember.uid]
          : Object.values(comprehensiveProfiles).find(
              (p) => p.displayName.toLowerCase() === (b.userName || '').toLowerCase()
            );

        const isClass =
          (matchingSlot?.maxCapacity && matchingSlot.maxCapacity >= 5) ||
          b.offerTitle.toLowerCase().includes('introduction to') ||
          b.offerTitle.toLowerCase().includes('group') ||
          b.bookingType === 'group';

        const isIntroPackage =
          b.offerTitle.toLowerCase().includes('consultation') ||
          b.offerTitle.toLowerCase().includes('intro') ||
          b.offerTitle.toLowerCase().includes('4 hours');

        entries.push({
          id: b.id,
          bookingRef: b.paymentRef || `JSC-${b.id.slice(-6).toUpperCase()}`,
          dateIso: b.dateIso || matchingSlot?.dateIso || todayIso,
          timeLabel: b.startTime || matchingSlot?.startTime || '09:00',
          sessionTitle: b.offerTitle || matchingSlot?.offerTitle || 'Personal Training Session',
          categoryLabel:
            b.bookingType === 'duo'
              ? 'Duo Session (2 Clients)'
              : isClass
              ? 'Fitness Class / Group Session'
              : '1-to-1 Personal Training',
          location:
            matchingSlot?.location ||
            'Private Gym Studio — Keystone House, Boundary Road, Rushden NN10 0BW',
          clientName: b.userName || matchingMember?.displayName || 'Registered Client',
          clientEmail:
            profile?.email ||
            matchingMember?.email ||
            `${(b.userName || 'client').toLowerCase().replace(/[^a-z0-9]/g, '.')}@client.jscpt.co.uk`,
          clientPhone: profile?.phone || '07700 900412',
          memberUid: matchingMember?.uid || b.userId,
          spotsBooked: b.spotsBooked || 1,
          maxCapacity:
            matchingSlot?.maxCapacity ||
            (b.offerTitle.toLowerCase().includes('introduction to') ? 5 : 1),
          amountGbp: Number(((b.amountPaidPence || 0) / 100).toFixed(2)),
          paymentStatus: (b.amountPaidPence || 0) > 0 ? 'Paid & Confirmed' : 'Confirmed (Free / Package)',
          paymentReference: b.paymentRef,
          bookingSource: isIntroPackage
            ? 'Introductory Package'
            : isClass
            ? 'Fitness Class / Group'
            : '1-to-1 / Guided Booking',
          partnerName: b.partnerName || undefined,
          notes: matchingMember?.coachPersonalNote || matchingMember?.bio,
        });
      });

    // Also include any sent confirmation emails that aren't in bookings yet
    sentEmailLogs.forEach((emailRec) => {
      const alreadyExists = entries.some(
        (e) => e.bookingRef === emailRec.bookingReference
      );
      if (alreadyExists) return;
      const firstSlot = emailRec.sessionDatesAndTimes[0] || `${todayIso} · 10:00`;
      const dateMatch = firstSlot.match(/(\d{4}-\d{2}-\d{2})/);
      const timeMatch = firstSlot.match(/(\d{1,2}:\d{2})/);
      entries.push({
        id: `email-bk-${emailRec.id}`,
        bookingRef: emailRec.bookingReference,
        dateIso: dateMatch ? dateMatch[1] : todayIso,
        timeLabel: timeMatch ? timeMatch[1] : '10:00',
        sessionTitle: emailRec.sessionTitle,
        categoryLabel: emailRec.sessionCategory || '1-to-1 Personal Training',
        location:
          emailRec.location ||
          'Private Gym Studio — Keystone House, Boundary Road, Rushden NN10 0BW',
        clientName: emailRec.clientName,
        clientEmail: emailRec.clientEmail,
        clientPhone: emailRec.clientPhone || '07700 900412',
        spotsBooked: emailRec.spotsBooked || 1,
        maxCapacity: emailRec.sessionTitle.toLowerCase().includes('introduction to') ? 5 : 1,
        amountGbp: emailRec.amountPaidGbp || 0,
        paymentStatus: emailRec.paymentStatus || 'Confirmed',
        paymentReference: emailRec.paymentReference || emailRec.bookingReference,
        bookingSource: '1-to-1 / Guided Booking',
        notes: emailRec.notes,
      });
    });

    return entries.sort((a, b) => {
      if (a.dateIso !== b.dateIso) return a.dateIso.localeCompare(b.dateIso);
      return a.timeLabel.localeCompare(b.timeLabel);
    });
  }, [bookings, slots, members, comprehensiveProfiles, sentEmailLogs, todayIso]);

  const filteredBookingsByDate = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map: Record<string, DiaryBookingEntry[]> = {};
    sevenDayDates.forEach((d) => {
      map[d] = [];
    });

    allDiaryBookings.forEach((entry) => {
      if (!map[entry.dateIso]) return;
      if (
        q &&
        !entry.clientName.toLowerCase().includes(q) &&
        !entry.clientEmail.toLowerCase().includes(q) &&
        !entry.sessionTitle.toLowerCase().includes(q) &&
        !entry.bookingRef.toLowerCase().includes(q)
      ) {
        return;
      }
      map[entry.dateIso].push(entry);
    });
    return map;
  }, [allDiaryBookings, sevenDayDates, searchQuery]);

  const windowStats = useMemo(() => {
    const windowEntries = sevenDayDates.flatMap((d) => filteredBookingsByDate[d] || []);
    const uniqueClients = new Set(windowEntries.map((e) => e.clientName.toLowerCase())).size;
    const totalRevenue = windowEntries.reduce((sum, e) => sum + (Number(e.amountGbp) || 0), 0);
    const totalSpots = windowEntries.reduce((sum, e) => sum + (e.spotsBooked || 1), 0);
    return {
      totalBookings: windowEntries.length,
      uniqueClients,
      totalRevenue,
      totalSpots,
    };
  }, [sevenDayDates, filteredBookingsByDate]);

  // Associated Client Data lookup when a booking is clicked
  const selectedBookingClientDetails = useMemo(() => {
    if (!selectedBooking) return null;
    const member =
      members.find(
        (m) => m.uid === selectedBooking.memberUid || m.id === selectedBooking.memberUid
      ) ||
      members.find(
        (m) =>
          (m.email && m.email.toLowerCase() === selectedBooking.clientEmail.toLowerCase()) ||
          m.displayName.toLowerCase() === selectedBooking.clientName.toLowerCase()
      );

    const profile: ClientComprehensiveProfileData | undefined = member
      ? comprehensiveProfiles[member.uid]
      : Object.values(comprehensiveProfiles).find(
          (p) =>
            p.email.toLowerCase() === selectedBooking.clientEmail.toLowerCase() ||
            p.displayName.toLowerCase() === selectedBooking.clientName.toLowerCase()
        );

    const clientCheckins = progressCheckins
      .filter(
        (c) =>
          (member && c.userId === member.uid) ||
          c.userName.toLowerCase() === selectedBooking.clientName.toLowerCase()
      )
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

    const clientWorkouts = workoutLogs
      .filter(
        (w) =>
          (member && w.userId === member.uid) ||
          w.userName.toLowerCase() === selectedBooking.clientName.toLowerCase()
      )
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso))
      .slice(0, 6);

    const clientBookingHistory = allDiaryBookings.filter(
      (b) =>
        (member && b.memberUid === member.uid) ||
        b.clientEmail.toLowerCase() === selectedBooking.clientEmail.toLowerCase() ||
        b.clientName.toLowerCase() === selectedBooking.clientName.toLowerCase()
    );

    const confirmationEmailSent = sentEmailLogs.find(
      (log) =>
        log.bookingReference === selectedBooking.bookingRef ||
        log.clientEmail.toLowerCase() === selectedBooking.clientEmail.toLowerCase()
    );

    return {
      member,
      profile,
      clientCheckins,
      clientWorkouts,
      clientBookingHistory,
      confirmationEmailSent,
    };
  }, [
    selectedBooking,
    members,
    comprehensiveProfiles,
    progressCheckins,
    workoutLogs,
    allDiaryBookings,
    sentEmailLogs,
  ]);

  const handleSaveSenderEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = senderInputEmail.trim();
    const updated = saveBookingSenderEmailConfig({
      senderEmail: candidate || DEFAULT_JSC_SENDER_EMAIL,
      replyToEmail: candidate || DEFAULT_JSC_SENDER_EMAIL,
    });
    setSenderConfig(updated);
    setSenderInputEmail(updated.senderEmail);
    setSenderEmailFeedback(
      `Saved! All booking confirmation emails will be sent from ${updated.senderEmail}.`
    );
  };

  const isViewingDefaultNext7Days = windowStartIso === todayIso;
  const isHistoricalWindow = windowStartIso < todayIso;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Top Header & Date Window Scroll Controls */}
      <div className="rounded-2xl md:rounded-3xl bg-white text-slate-900 p-4 sm:p-6 md:p-7 border border-slate-200 shadow-sm">
        <div className="space-y-2.5 md:space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 md:gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 md:px-3 md:py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] md:text-xs font-bold uppercase tracking-wider mb-1.5 md:mb-2">
                <Calendar className="w-3.5 h-3.5" />
                Admin Default Overview · 7-Day Diary &amp; Client Bookings
              </div>
              <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
                <span className="block">7-Day Studio Diary Overview</span>
                <span className="block text-amber-600 mt-0.5 text-sm sm:text-xl md:text-[25px]">
                  {formatDayHeading(sevenDayDates[0], todayIso).shortDate} –{' '}
                  {formatDayHeading(sevenDayDates[6], todayIso).shortDate}
                </span>
              </h3>
            </div>

            {/* Scroll Backward & Forward Navigation Controls on the Same Line */}
            <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2 overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => setWindowStartIso((prev) => addDaysIso(prev, -7))}
                className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 border border-slate-200 transition-all cursor-pointer whitespace-nowrap shrink-0"
                title="Scroll backwards 7 days (Historical Dates)"
              >
                <ChevronLeft className="w-3.5 h-3.5 text-amber-600" />
                Prev 7d
              </button>

              <div className="flex items-center gap-1 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 whitespace-nowrap shrink-0">
                <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase">From:</span>
                <UkDateInput
                  value={windowStartIso}
                  onChange={(e) => {
                    if (e.target.value) setWindowStartIso(e.target.value);
                  }}
                  aria-label="Select diary start date"
                  className="bg-transparent text-slate-900 text-[11px] sm:text-xs font-bold focus:outline-none cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={() => setWindowStartIso((prev) => addDaysIso(prev, 7))}
                className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 border border-slate-200 transition-all cursor-pointer whitespace-nowrap shrink-0"
                title="Scroll forward 7 days (Future Dates)"
              >
                Next 7d
                <ChevronRight className="w-3.5 h-3.5 text-amber-600" />
              </button>

              {!isViewingDefaultNext7Days && (
                <button
                  type="button"
                  onClick={() => setWindowStartIso(todayIso)}
                  className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] sm:text-xs font-black inline-flex items-center gap-1 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Today
                </button>
              )}

              {onAdminBookConsultationInCalendar && (
                <button
                  type="button"
                  onClick={() => {
                    setShowBookConsultationForm((prev) => !prev);
                    setConsultBookFeedback(null);
                  }}
                  className={`px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    showBookConsultationForm
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-xs'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {showBookConsultationForm
                      ? 'Hide Consultation Booker'
                      : 'Book Consultation in Calendar'}
                  </span>
                </button>
              )}
            </div>
          </div>

          <p className="hidden md:block w-full text-xs sm:text-sm text-slate-600">
            Scroll backwards to inspect historical dates or forwards to future dates. Click on any
            booked slot below to view full booking information and associated client profile data,
            benchmarks, and weekly statistics.
          </p>
        </div>

        {/* Admin Quick-Book Free 30 Minute Consultation Into Studio Calendar */}
        {showBookConsultationForm && onAdminBookConsultationInCalendar && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const matchedMember = members.find(
                (m) => (m.uid || m.id) === consultClientSelectUid
              );
              const resolvedName = (
                consultClientNameInput.trim() ||
                matchedMember?.displayName ||
                ''
              ).trim();
              if (!resolvedName || !consultDateIsoInput || !consultStartTimeInput) return;

              setConsultBookSaving(true);
              try {
                await onAdminBookConsultationInCalendar({
                  clientUid: matchedMember ? matchedMember.uid || matchedMember.id : undefined,
                  clientEmail:
                    consultClientEmailInput.trim() ||
                    (matchedMember && 'email' in matchedMember
                      ? String((matchedMember as { email?: string }).email || '')
                      : undefined),
                  clientName: resolvedName,
                  dateIso: consultDateIsoInput,
                  startTime: consultStartTimeInput,
                  location: consultLocationInput.trim(),
                  notes: consultNotesInput.trim() || undefined,
                });
                setConsultBookFeedback(
                  `Consultation booked in calendar for ${resolvedName} on ${formatDayHeading(consultDateIsoInput, todayIso).shortDate} at ${consultStartTimeInput}. The client's 24-hour pending notice has been cleared.`
                );
                setConsultClientSelectUid('');
                setConsultClientNameInput('');
                setConsultClientEmailInput('');
                setConsultNotesInput('');
              } finally {
                setConsultBookSaving(false);
              }
            }}
            className="mt-4 p-4 sm:p-5 rounded-2xl bg-emerald-50/80 border-2 border-emerald-500 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider font-extrabold text-emerald-800">
                  Admin Calendar Confirmation · Free 30 Minute Consultation
                </p>
                <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Book Client&apos;s Free 30 Minute Consultation in the Calendar
                </h4>
              </div>
              <p className="text-[11px] text-emerald-900 font-medium">
                Booking here adds the slot to the diary &amp; clears the client&apos;s pending 24-hour confirmation banner.
              </p>
            </div>

            {consultBookFeedback && (
              <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-xs font-semibold text-emerald-950">
                {consultBookFeedback}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Select Registered Client (Optional)
                </label>
                <select
                  value={consultClientSelectUid}
                  onChange={(e) => {
                    const nextUid = e.target.value;
                    setConsultClientSelectUid(nextUid);
                    const picked = members.find((m) => (m.uid || m.id) === nextUid);
                    if (picked) {
                      setConsultClientNameInput(picked.displayName || '');
                      const maybeEmail =
                        'email' in picked
                          ? String((picked as { email?: string }).email || '')
                          : '';
                      if (maybeEmail) setConsultClientEmailInput(maybeEmail);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
                >
                  <option value="">-- Choose client or enter manually --</option>
                  {members.map((m) => {
                    const uidKey = m.uid || m.id;
                    return (
                      <option key={uidKey} value={uidKey}>
                        {m.displayName}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Client Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={consultClientNameInput}
                  onChange={(e) => setConsultClientNameInput(e.target.value)}
                  placeholder="e.g. Alex Taylor"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Client Email Address
                </label>
                <input
                  type="email"
                  value={consultClientEmailInput}
                  onChange={(e) => setConsultClientEmailInput(e.target.value)}
                  placeholder="client@email.com"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Confirmed Date *
                </label>
                <UkDateInput
                  value={consultDateIsoInput}
                  onChange={(e) => {
                    if (e.target.value) setConsultDateIsoInput(e.target.value);
                  }}
                  aria-label="Confirmed consultation date"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Confirmed Time *
                </label>
                <input
                  type="time"
                  required
                  value={consultStartTimeInput}
                  onChange={(e) => setConsultStartTimeInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-mono font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Location / Format
                </label>
                <input
                  type="text"
                  value={consultLocationInput}
                  onChange={(e) => setConsultLocationInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <input
                type="text"
                value={consultNotesInput}
                onChange={(e) => setConsultNotesInput(e.target.value)}
                placeholder="Optional note for calendar / confirmation email..."
                className="flex-1 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowBookConsultationForm(false)}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={consultBookSaving || !consultClientNameInput.trim()}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  {consultBookSaving ? 'Booking...' : 'Confirm & Book in Calendar'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mt-3.5 md:mt-6 pt-3.5 md:pt-5 border-t border-slate-200">
          <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {isHistoricalWindow ? 'Historical Bookings' : '7-Day Booked Slots'}
            </p>
            <p className="text-lg sm:text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{windowStats.totalBookings}</p>
            <p className="text-[10px] sm:text-[11px] text-emerald-700 font-semibold">
              {windowStats.totalSpots} spot{windowStats.totalSpots === 1 ? '' : 's'}
            </p>
          </div>
          <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Booked Clients
            </p>
            <p className="text-lg sm:text-2xl font-black text-amber-600 mt-0.5 tabular-nums">{windowStats.uniqueClients}</p>
            <p className="text-[10px] sm:text-[11px] text-slate-500">Unique clients</p>
          </div>
          <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-200">
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
              7-Day Value
            </p>
            <p className="text-lg sm:text-2xl font-black text-emerald-700 mt-0.5 tabular-nums">
              £{windowStats.totalRevenue.toFixed(2)}
            </p>
            <p className="text-[10px] sm:text-[11px] text-slate-500">PT &amp; Classes</p>
          </div>
          <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
            <label className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Search className="w-3 h-3 text-amber-600 shrink-0" />
              Filter Diary
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Client, ref, session..."
              className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>
      </div>

      {/* Studio Unavailability & Multi-Day Holiday Blockout Control Panel (Condensed Accordion on Mobile) */}
      <div className="rounded-2xl md:rounded-3xl bg-white border-2 border-slate-900 p-3.5 sm:p-6 shadow-sm">
        <button
          type="button"
          onClick={() => setShowMobileBlockoutPanel((prev) => !prev)}
          aria-expanded={showMobileBlockoutPanel}
          className="md:hidden w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-950 text-amber-400 shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black text-slate-900 truncate">
                Studio Availability &amp; Holiday Blockouts
              </p>
              <p className="text-[11px] text-slate-500">
                {unavailabilityBlocks.length} active blockout{unavailabilityBlocks.length === 1 ? '' : 's'} · Tap to {showMobileBlockoutPanel ? 'hide' : 'manage'}
              </p>
            </div>
          </div>
          <span className="p-1.5 rounded-lg bg-slate-100 text-slate-800 shrink-0">
            {showMobileBlockoutPanel ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        <div className={`${showMobileBlockoutPanel ? 'block mt-3.5 pt-3.5 border-t border-slate-200' : 'hidden'} md:block md:mt-0 md:pt-0 md:border-t-0 space-y-5`}>
        <div className="hidden md:flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-slate-950 text-amber-400 text-[11px] font-black uppercase tracking-wider mb-2">
              <ShieldAlert className="w-3.5 h-3.5" />
              Studio Availability, Time-Off &amp; Holiday Blockout Control
            </div>
            <h4 className="text-xl font-black text-slate-900">
              Block Out a Day, Morning, Afternoon, Evening or Multi-Day Holiday Period
            </h4>
            <p className="text-xs text-slate-600 mt-1 max-w-3xl">
              Control when you aren&apos;t available in the studio diary. Block out a single{' '}
              <strong className="text-slate-900">Full Day</strong>,{' '}
              <strong className="text-slate-900">Morning (6am–12pm)</strong>,{' '}
              <strong className="text-slate-900">Afternoon (12pm–5pm)</strong>,{' '}
              <strong className="text-slate-900">Evening (5pm–9pm)</strong>, or a{' '}
              <strong className="text-slate-900">
                Specified Multi-Day Period (e.g. Holidays for more than a few days)
              </strong>
              . You can also click the quick toggle buttons directly on any day column below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-slate-900 text-xs font-black">
              Active Blockouts / Holidays: {unavailabilityBlocks.length}
            </span>
          </div>
        </div>

        {unavailabilityFeedback && (
          <div className="p-3.5 rounded-xl bg-slate-950 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center justify-between gap-3">
            <span>{unavailabilityFeedback}</span>
            <button
              type="button"
              onClick={() => setUnavailabilityFeedback(null)}
              className="text-slate-400 hover:text-white underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <form onSubmit={handleAddUnavailabilityOrHolidayBlock} className="space-y-4">
          {/* Step 1: Choose Period Type */}
          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">
              1. Select Unavailability Period Type
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {(
                [
                  {
                    id: 'full_day',
                    title: 'Full Day',
                    sub: 'All Day (6am – 9pm)',
                  },
                  {
                    id: 'morning',
                    title: 'Morning',
                    sub: '6:00am – 12:00pm',
                  },
                  {
                    id: 'afternoon',
                    title: 'Afternoon',
                    sub: '12:00pm – 5:00pm',
                  },
                  {
                    id: 'evening',
                    title: 'Evening',
                    sub: '5:00pm – 9:00pm',
                  },
                  {
                    id: 'holiday_range',
                    title: 'Holiday / Multi-Day',
                    sub: 'Specified Date Range',
                  },
                  {
                    id: 'custom_hours',
                    title: 'Custom Hours',
                    sub: 'Pick Start & End Hour',
                  },
                ] as { id: AdminUnavailabilityPeriodType; title: string; sub: string }[]
              ).map((opt) => {
                const isSelected = blockPeriodType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setBlockPeriodType(opt.id);
                      if (opt.id !== 'holiday_range' && blockEndDateIso !== blockStartDateIso) {
                        setBlockEndDateIso(blockStartDateIso);
                      } else if (
                        opt.id === 'holiday_range' &&
                        blockEndDateIso <= blockStartDateIso
                      ) {
                        setBlockEndDateIso(addDaysIso(blockStartDateIso, 4));
                      }
                    }}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-950 text-white border-slate-950 ring-2 ring-amber-400'
                        : 'bg-slate-50 text-slate-900 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <p
                      className={`text-xs font-black ${
                        isSelected ? 'text-amber-400' : 'text-slate-900'
                      }`}
                    >
                      {opt.title}
                    </p>
                    <p
                      className={`text-[10px] mt-0.5 ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {opt.sub}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Date / Holiday Range & Reason */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div className="lg:col-span-3">
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1">
                {blockPeriodType === 'holiday_range' ? 'Holiday Start Date' : 'Date (or Start Date)'}
              </label>
              <UkDateInput
                value={blockStartDateIso}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  setBlockStartDateIso(val);
                  if (blockPeriodType !== 'holiday_range' || blockEndDateIso < val) {
                    setBlockEndDateIso(
                      blockPeriodType === 'holiday_range' ? addDaysIso(val, 4) : val
                    );
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
              />
            </div>

            <div className="lg:col-span-3">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600">
                  End Date (For Multi-Day / Holiday)
                </label>
              </div>
              <UkDateInput
                value={blockEndDateIso}
                min={blockStartDateIso}
                onChange={(e) => {
                  if (e.target.value) setBlockEndDateIso(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
              />
            </div>

            {blockPeriodType === 'custom_hours' && (
              <div className="lg:col-span-3 grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1">
                    From Hour
                  </label>
                  <select
                    value={blockCustomStartHour}
                    onChange={(e) => setBlockCustomStartHour(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
                  >
                    {ALL_HOURLY_SLOTS_6AM_TO_8PM.map((h) => (
                      <option key={h} value={h}>
                        {formatHourSlotAmPm(h)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1">
                    To Hour
                  </label>
                  <select
                    value={blockCustomEndHour}
                    onChange={(e) => setBlockCustomEndHour(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
                  >
                    {ALL_HOURLY_SLOTS_6AM_TO_8PM.map((h) => (
                      <option key={h} value={h}>
                        {formatHourSlotAmPm(h)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className={blockPeriodType === 'custom_hours' ? 'lg:col-span-3' : 'lg:col-span-4'}>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1">
                Reason / Note (Optional)
              </label>
              <input
                type="text"
                value={blockReasonLabel}
                onChange={(e) => setBlockReasonLabel(e.target.value)}
                placeholder={
                  blockPeriodType === 'holiday_range'
                    ? 'e.g. Annual Holiday / Studio Closed'
                    : 'e.g. Morning Appointment / Unavailable'
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900"
              />
            </div>

            <div className={blockPeriodType === 'custom_hours' ? 'lg:col-span-12' : 'lg:col-span-2'}>
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-amber-400 text-xs font-black transition-all cursor-pointer shadow-xs"
              >
                + Block Out Time
              </button>
            </div>
          </div>

          {/* Quick Multi-Day Holiday Duration Presets */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] font-bold text-slate-500 uppercase">
              Quick Holiday / Period Presets from {formatDayHeading(blockStartDateIso, todayIso).shortDate}:
            </span>
            {[
              { label: 'Single Day Only', days: 0, period: 'full_day' as const },
              { label: '3-Day Break', days: 2, period: 'holiday_range' as const },
              { label: '5-Day Break', days: 4, period: 'holiday_range' as const },
              { label: '1 Week Holiday (7 Days)', days: 6, period: 'holiday_range' as const },
              { label: '2 Weeks Holiday (14 Days)', days: 13, period: 'holiday_range' as const },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setBlockPeriodType(preset.period);
                  setBlockEndDateIso(addDaysIso(blockStartDateIso, preset.days));
                  if (preset.days > 0 && !blockReasonLabel) {
                    setBlockReasonLabel(preset.label);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-900 hover:text-amber-300 text-slate-700 text-[11px] font-bold border border-slate-200 transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </form>

        {/* Active Unavailability & Holiday Blockouts List */}
        {unavailabilityBlocks.length > 0 && (
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
              Scheduled Studio Unavailability &amp; Holiday Blockouts ({unavailabilityBlocks.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {unavailabilityBlocks.map((b) => {
                const isMultiDay = b.startDateIso !== b.endDateIso;
                const startHeading = formatDayHeading(b.startDateIso, todayIso);
                const endHeading = formatDayHeading(b.endDateIso, todayIso);
                return (
                  <div
                    key={b.id}
                    className="p-3 rounded-xl bg-slate-950 text-white border border-amber-500/40 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                          {isMultiDay
                            ? 'Holiday / Multi-Day'
                            : b.periodType === 'full_day'
                              ? 'Full Day'
                              : b.periodType === 'morning'
                                ? 'Morning'
                                : b.periodType === 'afternoon'
                                  ? 'Afternoon'
                                  : b.periodType === 'evening'
                                    ? 'Evening'
                                    : 'Custom Hours'}
                        </span>
                        <span className="text-xs font-black text-white truncate">{b.label}</span>
                      </div>
                      <p className="text-[11px] text-amber-300 font-mono mt-1">
                        {isMultiDay
                          ? `${startHeading.shortDate} → ${endHeading.shortDate}`
                          : `${startHeading.weekday}, ${startHeading.shortDate}`}{' '}
                        ·{' '}
                        {b.startHour <= '06:00' && b.endHour >= '20:00'
                          ? 'All Day'
                          : `${formatHourSlotAmPm(b.startHour)} – ${formatHourSlotAmPm(b.endHour)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveUnavailabilityBlock(b.id, b.label)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                      title="Remove blockout and re-open availability"
                    >
                      Re-Open
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Mobile Hint: Press Any Day to Open */}
      <div className="md:hidden flex items-center justify-between px-1 text-[11px] text-slate-600 font-semibold">
        <span>Tap any day below to open its booked slots &amp; availability</span>
        {openMobileDayIso && (
          <button
            type="button"
            onClick={() => setOpenMobileDayIso(null)}
            className="text-amber-800 font-bold underline cursor-pointer"
          >
            Collapse Day
          </button>
        )}
      </div>

      {/* 7-Day Interactive Diary Columns / Day Cards (Condensed Press-to-Open Rows in Mobile Mode) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-2 md:gap-4">
        {sevenDayDates.map((dateIso) => {
          const dayInfo = formatDayHeading(dateIso, todayIso);
          const dayBookings = filteredBookingsByDate[dateIso] || [];
          const dayUnavail = getDayUnavailabilitySummary(dateIso, unavailabilityBlocks);
          const isToday = dateIso === todayIso;
          const isPast = dateIso < todayIso;
          const isMobileOpen = openMobileDayIso === dateIso;
          const dayRevenueTotal = dayBookings.reduce((s, b) => s + (b.amountGbp || 0), 0);

          return (
            <div
              key={dateIso}
              className={`rounded-xl md:rounded-2xl border flex flex-col justify-between transition-all overflow-hidden ${
                dayUnavail.isFullDayBlocked
                  ? 'bg-rose-50/40 border-rose-300 shadow-xs'
                  : isToday
                    ? 'bg-amber-50/60 border-amber-400 shadow-sm ring-2 ring-amber-400/30'
                    : isPast
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-white border-slate-200 shadow-xs'
              }`}
            >
              <div>
                {/* Day Header: Interactive Press-to-Open Button on Mobile (<768px), Column Header on Tablet/Desktop */}
                <button
                  type="button"
                  onClick={() =>
                    setOpenMobileDayIso((prev) => (prev === dateIso ? null : dateIso))
                  }
                  aria-expanded={isMobileOpen}
                  className={`w-full text-left px-3.5 py-2.5 md:p-3.5 flex items-center justify-between gap-2 cursor-pointer md:cursor-default ${
                    isMobileOpen ? 'border-b' : 'md:border-b'
                  } ${
                    dayUnavail.isFullDayBlocked
                      ? 'bg-slate-950 text-white border-rose-500/40'
                      : isToday
                        ? 'bg-amber-500/15 border-amber-300'
                        : isPast
                          ? 'bg-slate-100 border-slate-200'
                          : 'bg-slate-900 text-white border-slate-800'
                  }`}
                >
                  <div className="flex items-center md:block gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-xs font-black uppercase tracking-wider ${
                          dayUnavail.isFullDayBlocked
                            ? 'text-rose-400'
                            : isToday
                              ? 'text-amber-900'
                              : isPast
                                ? 'text-slate-600'
                                : 'text-amber-400'
                        }`}
                      >
                        {dayInfo.weekday}
                      </span>
                      {dayInfo.relativeTag && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            isToday
                              ? 'bg-amber-500 text-slate-950'
                              : isPast
                                ? 'bg-slate-300 text-slate-800'
                                : 'bg-emerald-500 text-slate-950'
                          }`}
                        >
                          {dayInfo.relativeTag}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs md:text-sm font-black md:mt-0.5 tabular-nums truncate ${
                        dayUnavail.isFullDayBlocked
                          ? 'text-white'
                          : isToday
                            ? 'text-slate-950'
                            : isPast
                              ? 'text-slate-800'
                              : 'text-white'
                      }`}
                    >
                      {dayInfo.shortDate}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {dayRevenueTotal > 0 && (
                      <span
                        className={`md:hidden text-[11px] font-mono font-bold tabular-nums ${
                          isToday || isPast ? 'text-slate-800' : 'text-amber-300'
                        }`}
                      >
                        £{dayRevenueTotal.toFixed(0)}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 md:px-2.5 md:py-1 rounded-lg md:rounded-xl text-[11px] md:text-xs font-black tabular-nums ${
                        dayUnavail.isFullDayBlocked
                          ? 'bg-rose-600 text-white'
                          : dayBookings.length > 0
                            ? isToday
                              ? 'bg-slate-900 text-amber-300'
                              : 'bg-emerald-500 text-slate-950'
                            : isPast
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {dayUnavail.isFullDayBlocked
                        ? 'Closed'
                        : `${dayBookings.length} ${dayBookings.length === 1 ? 'Slot' : 'Slots'}`}
                    </span>
                    <span
                      className={`md:hidden p-0.5 rounded ${
                        dayUnavail.isFullDayBlocked || (!isToday && !isPast)
                          ? 'text-amber-300'
                          : 'text-slate-700'
                      }`}
                      aria-hidden="true"
                    >
                      {isMobileOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </div>
                </button>

                {/* Collapsible Day Content on Mobile; Always Open on Tablet/Desktop */}
                <div className={`${isMobileOpen ? 'block' : 'hidden'} md:block`}>
                  {/* Quick 1-Click Day / Morning / Afternoon / Evening Unavailability Toggles */}
                  <div className="px-2.5 py-2 bg-slate-100/90 border-b border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Set Unavailable:
                    </span>
                    {dayUnavail.matchingBlocks.length > 0 && (
                      <span className="text-[10px] font-bold text-rose-700">
                        {dayUnavail.isFullDayBlocked ? 'Full Day Off' : 'Partial Block'}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'full_day', label: 'Day', active: dayUnavail.isFullDayBlocked },
                        { id: 'morning', label: 'AM', active: dayUnavail.isMorningBlocked },
                        { id: 'afternoon', label: 'PM', active: dayUnavail.isAfternoonBlocked },
                        { id: 'evening', label: 'Eve', active: dayUnavail.isEveningBlocked },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleQuickToggleDayPeriod(dateIso, btn.id)}
                        title={`Toggle ${btn.label} unavailability on ${dayInfo.shortDate}`}
                        className={`py-1 px-1 rounded text-[10px] font-black uppercase transition-colors cursor-pointer border ${
                          btn.active
                            ? 'bg-slate-950 text-amber-400 border-slate-950'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Active Unavailability Blocks & Booked Slots List */}
                <div className="p-3 space-y-2.5">
                  {dayUnavail.matchingBlocks.map((blk) => (
                    <div
                      key={blk.id}
                      className="p-2.5 rounded-xl bg-slate-950 text-white border border-amber-500/40 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black uppercase">
                          {blk.startDateIso !== blk.endDateIso
                            ? 'Holiday'
                            : blk.periodType === 'full_day'
                              ? 'Full Day Off'
                              : blk.periodType.toUpperCase()}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveUnavailabilityBlock(blk.id, blk.label)}
                          className="text-[10px] font-bold text-amber-300 hover:underline cursor-pointer"
                        >
                          Re-Open
                        </button>
                      </div>
                      <p className="text-xs font-bold text-white leading-snug">{blk.label}</p>
                      <p className="text-[10px] font-mono text-slate-300">
                        {blk.startHour <= '06:00' && blk.endHour >= '20:00'
                          ? 'All Day (6am – 9pm)'
                          : `${formatHourSlotAmPm(blk.startHour)} – ${formatHourSlotAmPm(blk.endHour)}`}
                      </p>
                    </div>
                  ))}

                  {dayBookings.length === 0 ? (
                    dayUnavail.isFullDayBlocked ? (
                      <div className="py-5 px-3 text-center rounded-xl border border-dashed border-rose-200 bg-rose-50/40">
                        <p className="text-xs font-bold text-rose-900">Studio Unavailable</p>
                        <p className="text-[11px] text-rose-700 mt-0.5">
                          Blocked out in client booking diaries
                        </p>
                      </div>
                    ) : (
                      <div className="py-4 md:py-8 px-3 text-center rounded-xl border border-dashed border-slate-200 bg-white/60">
                        <Clock className="w-4 h-4 md:w-5 md:h-5 text-slate-400 mx-auto mb-1" />
                        <p className="text-xs font-bold text-slate-600">No Booked Slots</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {dayUnavail.matchingBlocks.length > 0
                            ? 'Remaining hours open'
                            : 'All studio slots open'}
                        </p>
                      </div>
                    )
                  ) : (
                    dayBookings.map((booking) => (
                      <button
                        key={booking.id}
                        type="button"
                        onClick={() => setSelectedBooking(booking)}
                        className="w-full text-left p-2.5 md:p-3 rounded-xl border border-slate-200 bg-white hover:border-slate-900 hover:shadow-md transition-all group cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-1.5 mb-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 text-[11px] font-black inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {booking.timeLabel}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                            £{booking.amountGbp.toFixed(0)} ·{' '}
                            {booking.paymentStatus.includes('Paid') ? 'Paid' : 'Booked'}
                          </span>
                        </div>

                        <p className="text-xs font-black text-slate-900 group-hover:text-amber-700 transition-colors line-clamp-2">
                          {booking.sessionTitle}
                        </p>

                        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="w-6 h-6 rounded-full bg-amber-100 border border-amber-300 text-amber-900 flex items-center justify-center text-[11px] font-black shrink-0">
                              {booking.clientName.slice(0, 1).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {booking.clientName}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {booking.bookingRef}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-amber-700 group-hover:translate-x-0.5 transition-transform shrink-0">
                            View →
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                  </div>
                </div>
              </div>

              <div
                className={`${
                  isMobileOpen ? 'flex' : 'hidden md:flex'
                } px-3.5 py-2.5 border-t border-slate-200/80 bg-slate-50/70 rounded-b-xl md:rounded-b-2xl items-center justify-between text-[11px] text-slate-500`}
              >
                <span>
                  {dayUnavail.isFullDayBlocked
                    ? 'Unavailable All Day'
                    : dayBookings.length > 0
                      ? 'Click slot for client file'
                      : 'Available'}
                </span>
                <span className="font-bold text-slate-700 tabular-nums">
                  £{dayRevenueTotal.toFixed(0)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Complete Chronological Table of Booked Slots in Selected 7-Day Window (Collapsible on Mobile) */}
      <div className="rounded-2xl md:rounded-3xl bg-white border border-slate-200 p-4 sm:p-6 shadow-sm">
        <button
          type="button"
          onClick={() => setShowMobileRegisterTable((prev) => !prev)}
          aria-expanded={showMobileRegisterTable}
          className="md:hidden w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div>
            <h4 className="text-sm font-black text-slate-900">
              Detailed 7-Day Booking Register ({windowStats.totalBookings})
            </h4>
            <p className="text-[11px] text-slate-500">
              Tap to {showMobileRegisterTable ? 'hide' : 'view'} full booking table
            </p>
          </div>
          <span className="p-1.5 rounded-lg bg-slate-100 text-slate-800 shrink-0">
            {showMobileRegisterTable ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        <div className={`${showMobileRegisterTable ? 'block mt-3 pt-3 border-t border-slate-200' : 'hidden'} md:block`}>
        <div className="hidden md:flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h4 className="text-lg font-black text-slate-900">
              Detailed 7-Day Booking Register ({windowStats.totalBookings} Booked Slot
              {windowStats.totalBookings === 1 ? '' : 's'})
            </h4>
            <p className="text-xs text-slate-600">
              Click any booking row to inspect the full booking breakdown and the client&apos;s
              complete profile, goals, and weekly statistics.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200">
              Confirmation Sender: <strong className="text-slate-900">{senderConfig.senderEmail}</strong>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-400">
                <th className="py-2.5 pr-3">Date &amp; Time</th>
                <th className="py-2.5 px-3">Booked By (Client)</th>
                <th className="py-2.5 px-3">Session / Class</th>
                <th className="py-2.5 px-3">Booking Ref</th>
                <th className="py-2.5 px-3">Spots / Value</th>
                <th className="py-2.5 pl-3 text-right">Client File &amp; Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {sevenDayDates.flatMap((d) => filteredBookingsByDate[d] || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                    No bookings found in this 7-day date range ({sevenDayDates[0]} to{' '}
                    {sevenDayDates[6]}). Use the Prev / Next 7 Days buttons above to scroll through
                    historical or future dates.
                  </td>
                </tr>
              ) : (
                sevenDayDates
                  .flatMap((d) => filteredBookingsByDate[d] || [])
                  .map((booking) => {
                    const dayHeading = formatDayHeading(booking.dateIso, todayIso);
                    return (
                      <tr
                        key={`row-${booking.id}`}
                        onClick={() => setSelectedBooking(booking)}
                        className="hover:bg-amber-50/60 transition-colors cursor-pointer"
                      >
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <p className="font-black text-slate-900">
                            {dayHeading.weekday}, {dayHeading.shortDate}
                          </p>
                          <p className="text-[11px] font-bold text-amber-700">{booking.timeLabel}</p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-bold text-slate-900">{booking.clientName}</p>
                          <p className="text-[11px] text-slate-500">
                            {booking.clientEmail} · {booking.clientPhone}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-bold text-slate-900">{booking.sessionTitle}</p>
                          <p className="text-[11px] text-slate-500">{booking.categoryLabel}</p>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] font-bold text-slate-700">
                          {booking.bookingRef}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-bold text-emerald-700">
                            £{booking.amountGbp.toFixed(2)}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {booking.spotsBooked} spot{booking.spotsBooked === 1 ? '' : 's'} ·{' '}
                            {booking.paymentStatus}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBooking(booking);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <User className="w-3.5 h-3.5 text-amber-400" />
                            Inspect Booking &amp; Client
                          </button>
                        </td>
                      </tr>
                    );
                  })
              )}
            </tbody>
          </table>
        </div>
        </div>
      </div>

      {/* Booking Confirmation Email Sender Configuration Card */}
      <div className="rounded-3xl bg-slate-50 border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-bold mb-1.5">
              <Mail className="w-3.5 h-3.5" />
              Automated Booking Confirmation Email Settings
            </div>
            <h4 className="text-base font-black text-slate-900">
              Outbound Booking Confirmation Email Address
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              Every session booking sends a confirmation email to the client from{' '}
              <code className="font-mono font-bold text-slate-900">{senderConfig.senderEmail}</code>.
              You can use <code className="font-mono font-bold text-slate-900">jsc.pt.performance@gmail.com</code>{' '}
              or enter another email address below.
            </p>
          </div>

          <form
            onSubmit={handleSaveSenderEmail}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto"
          >
            <input
              type="email"
              value={senderInputEmail}
              onChange={(e) => setSenderInputEmail(e.target.value)}
              placeholder="e.g. jsc.pt.performance@gmail.com"
              className="w-full sm:w-72 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:border-slate-900"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Update Sender Email
            </button>
          </form>
        </div>
        {senderEmailFeedback && (
          <p className="mt-2.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
            {senderEmailFeedback}
          </p>
        )}
      </div>

      {/* Modal: Full Booking Information & Associated Client Data */}
      {selectedBooking && selectedBookingClientDetails && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedBooking(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-4xl w-full border border-slate-200 shadow-2xl overflow-hidden my-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-slate-950 text-white p-6 flex items-start justify-between gap-4 border-b border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black uppercase">
                    Booking Ref: {selectedBooking.bookingRef}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold">
                    {selectedBooking.paymentStatus}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 text-[11px] font-semibold">
                    {selectedBooking.bookingSource}
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black">{selectedBooking.sessionTitle}</h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  Booked by <strong className="text-amber-300">{selectedBooking.clientName}</strong>{' '}
                  for{' '}
                  <strong>
                    {formatDayHeading(selectedBooking.dateIso, todayIso).weekday},{' '}
                    {formatDayHeading(selectedBooking.dateIso, todayIso).shortDate} at{' '}
                    {selectedBooking.timeLabel}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                aria-label="Close booking details modal"
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 max-h-[78vh] overflow-y-auto space-y-6">
              {/* Section 1: Complete Booking & Payment Information */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-amber-600" />
                    1. Booking &amp; Session Details
                  </h4>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-200/70">
                      <span className="text-slate-500 font-semibold">Session / Class:</span>
                      <span className="font-black text-slate-900 text-right">
                        {selectedBooking.sessionTitle}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/70">
                      <span className="text-slate-500 font-semibold">Category:</span>
                      <span className="font-bold text-slate-800">
                        {selectedBooking.categoryLabel}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/70">
                      <span className="text-slate-500 font-semibold">Date &amp; Time:</span>
                      <span className="font-black text-amber-700">
                        {formatDayHeading(selectedBooking.dateIso, todayIso).shortDate} · {selectedBooking.timeLabel}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/70">
                      <span className="text-slate-500 font-semibold">Location:</span>
                      <span className="font-semibold text-slate-800 text-right">
                        {selectedBooking.location}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/70">
                      <span className="text-slate-500 font-semibold">
                        Spots Booked / Max Capacity:
                      </span>
                      <span className="font-bold text-slate-900">
                        {selectedBooking.spotsBooked} / {selectedBooking.maxCapacity} people max
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/70">
                      <span className="text-slate-500 font-semibold">Amount &amp; Status:</span>
                      <span className="font-black text-emerald-700">
                        £{selectedBooking.amountGbp.toFixed(2)} ({selectedBooking.paymentStatus})
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500 font-semibold">
                        Confirmation Email Status:
                      </span>
                      <span className="font-bold text-emerald-700">
                        Sent from{' '}
                        {selectedBookingClientDetails.confirmationEmailSent?.senderEmail ||
                          senderConfig.senderEmail}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Section 2: Associated Client Contact & Membership Data */}
                <div className="p-5 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                      <User className="w-4 h-4 text-amber-600" />
                      2. Associated Client Record
                    </h4>
                    {onNavigateToClientProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetMemberUid = selectedBookingClientDetails.member?.uid;
                          setSelectedBooking(null);
                          onNavigateToClientProfile(targetMemberUid);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        Open Full Client Profile
                        <ExternalLink className="w-3 h-3 text-amber-400" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-amber-200/70">
                      <span className="text-slate-600 font-semibold">Client Full Name:</span>
                      <span className="font-black text-slate-900">
                        {selectedBooking.clientName}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-amber-200/70">
                      <span className="text-slate-600 font-semibold">Email Address:</span>
                      <a
                        href={`mailto:${selectedBooking.clientEmail}`}
                        className="font-bold text-amber-900 underline"
                      >
                        {selectedBooking.clientEmail}
                      </a>
                    </div>
                    <div className="flex justify-between py-1 border-b border-amber-200/70">
                      <span className="text-slate-600 font-semibold">Telephone / WhatsApp:</span>
                      <a
                        href={`tel:${selectedBooking.clientPhone}`}
                        className="font-bold text-slate-900 underline"
                      >
                        {selectedBooking.clientPhone}
                      </a>
                    </div>
                    <div className="flex justify-between py-1 border-b border-amber-200/70">
                      <span className="text-slate-600 font-semibold">Primary Goal / Squad:</span>
                      <span className="font-bold text-emerald-800">
                        {selectedBookingClientDetails.profile?.primaryGoal ||
                          selectedBookingClientDetails.member?.goal ||
                          'Strength & Conditioning'}{' '}
                        ·{' '}
                        {selectedBookingClientDetails.profile?.teamName ||
                          selectedBookingClientDetails.member?.teamName ||
                          'Iron Barbell Squad'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-amber-200/70">
                      <span className="text-slate-600 font-semibold">Emergency Contact:</span>
                      <span className="font-semibold text-slate-800 text-right">
                        {selectedBookingClientDetails.profile?.emergencyContactName
                          ? `${selectedBookingClientDetails.profile.emergencyContactName} (${selectedBookingClientDetails.profile.emergencyContactPhone})`
                          : 'Recorded on studio intake'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600 font-semibold">Sessions Completed:</span>
                      <span className="font-black text-slate-900">
                        {selectedBookingClientDetails.member?.sessionsCompleted ?? 1} session(s)
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Client Original Goals, Benchmarks & Latest Uploaded Weekly Statistics */}
              {selectedBookingClientDetails.profile ? (
                <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-emerald-600" />
                      3. Client Goals, Starting Benchmarks &amp; Latest Weekly Statistics
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                      {selectedBookingClientDetails.profile.weeklyCheckIns?.length || 0} Weekly
                      Statistics Upload(s)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-[10px] font-bold uppercase text-slate-400">
                        Primary Goal &amp; 12-Week Target
                      </p>
                      <p className="font-black text-slate-900 mt-1">
                        {selectedBookingClientDetails.profile.primaryGoal}
                      </p>
                      <p className="text-slate-600 mt-1">
                        {selectedBookingClientDetails.profile.specific12WeekTarget}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-[10px] font-bold uppercase text-slate-400">
                        Day-1 Starting Benchmarks
                      </p>
                      <p className="font-bold text-slate-900 mt-1">
                        Weight: {selectedBookingClientDetails.profile.baselineWeightKg} kg · Body
                        Fat: {selectedBookingClientDetails.profile.baselineBodyFatPct}% · Waist:{' '}
                        {selectedBookingClientDetails.profile.baselineWaistCm} cm
                      </p>
                      <p className="text-slate-600 mt-1">
                        Squat: {selectedBookingClientDetails.profile.baselineSquatKg}kg · Bench:{' '}
                        {selectedBookingClientDetails.profile.baselineBenchPressKg}kg · Deadlift:{' '}
                        {selectedBookingClientDetails.profile.baselineDeadliftKg}kg
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                      <p className="text-[10px] font-bold uppercase text-emerald-800">
                        Latest Uploaded Weekly Stats
                      </p>
                      {selectedBookingClientDetails.profile.weeklyCheckIns &&
                      selectedBookingClientDetails.profile.weeklyCheckIns.length > 0 ? (
                        (() => {
                          const latest = selectedBookingClientDetails.profile.weeklyCheckIns[0];
                          return (
                            <>
                              <p className="font-black text-slate-900 mt-1">
                                Logged {formatDayHeading(latest.loggedAtIso, todayIso).shortDate}: {latest.weightKg} kg · Waist{' '}
                                {latest.waistCm} cm
                              </p>
                              <p className="text-emerald-900 mt-1">
                                Squat {latest.squatBenchmarkKg}kg · Bench{' '}
                                {latest.benchPressBenchmarkKg}kg · Deadlift{' '}
                                {latest.deadliftBenchmarkKg}kg
                              </p>
                            </>
                          );
                        })()
                      ) : (
                        <p className="text-slate-600 mt-1">No weekly uploads recorded yet.</p>
                      )}
                    </div>
                  </div>

                  {/* Medical / Injury / Coaching Notes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
                      <p className="text-[10px] font-bold uppercase text-rose-800 flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Injuries / Joint Niggles &amp; Medical
                      </p>
                      <p className="text-slate-800 font-medium mt-1">
                        {selectedBookingClientDetails.profile.injuriesOrJointNiggles ||
                          'None reported'}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Trainer Evaluation &amp; Block Focus
                      </p>
                      <p className="text-slate-800 font-medium mt-1">
                        {selectedBookingClientDetails.profile.trainerEvaluationSummary ||
                          selectedBooking.notes ||
                          'Standard coaching progression.'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <p className="font-bold text-slate-900">Client Notes &amp; Booking Context:</p>
                  <p className="mt-1">
                    {selectedBooking.notes ||
                      selectedBookingClientDetails.member?.bio ||
                      'Booking confirmed via JSC PT & Performance online booking system.'}
                  </p>
                </div>
              )}

              {/* Section 4: Recent Logged Workouts & All Bookings for This Client */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-600 mb-3 flex items-center gap-1.5">
                    <Dumbbell className="w-3.5 h-3.5 text-amber-600" />
                    Recent Workouts ({selectedBookingClientDetails.clientWorkouts.length})
                  </h4>
                  {selectedBookingClientDetails.clientWorkouts.length === 0 ? (
                    <p className="text-xs text-slate-500">No recent workouts logged yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-44 overflow-y-auto">
                      {selectedBookingClientDetails.clientWorkouts.map((w) => (
                        <div
                          key={w.id}
                          className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs flex items-center justify-between gap-2"
                        >
                          <div>
                            <p className="font-bold text-slate-900">{w.exerciseName}</p>
                            <p className="text-[11px] text-slate-500">
                              {formatDayHeading(w.dateIso, todayIso).shortDate} · {w.sets}×{w.reps} @ {w.weightKg}kg
                            </p>
                          </div>
                          <span className="font-mono font-bold text-slate-700 text-[11px]">
                            {w.totalVolumeKg}kg vol
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-600 mb-3">
                    All Bookings for {selectedBooking.clientName} (
                    {selectedBookingClientDetails.clientBookingHistory.length})
                  </h4>
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {selectedBookingClientDetails.clientBookingHistory.map((hist) => (
                      <div
                        key={`hist-${hist.id}`}
                        className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                          hist.id === selectedBooking.id
                            ? 'bg-amber-50 border-amber-400 font-bold'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div>
                          <p className="font-bold text-slate-900">{hist.sessionTitle}</p>
                          <p className="text-[11px] text-slate-500">
                            {formatDayHeading(hist.dateIso, todayIso).shortDate} at {hist.timeLabel} · Ref: {hist.bookingRef}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold shrink-0">
                          £{hist.amountGbp.toFixed(0)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-600">
                Confirmation email sent from <strong>{senderConfig.senderEmail}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Close Booking Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
