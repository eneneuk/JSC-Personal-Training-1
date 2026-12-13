import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  MapPin,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { Booking, DiarySlot, OfferCategory } from '../types';
import {
  ALL_ONE_TO_ONE_OFFERS_WITH_MAIN,
  BESPOKE_SCHEDULE_UPDATED_EVENT,
  BespokeScheduleItem,
  DAYS_OF_WEEK_META,
  DayOfWeekKey,
  DEFAULT_FOUR_ONE_TO_ONE_OFFERS,
  getDateForWeekAndDayIndex,
  loadAdminEditModeUnlocked,
  loadBespokeSchedule,
  loadOneToOneAdminConfig,
  MAIN_ONE_TO_ONE_OFFER,
  MAIN_ONE_TO_ONE_OFFER_ID,
  materializeOneToOneBlockAsDiarySlot,
  OfferAdminConfigItem,
  OneToOneAdminConfigStore,
  removeSlotFromBespokeSchedule,
  resetOneToOneAdminConfigToDefaults,
  saveAdminEditModeUnlocked,
  saveOneToOneAdminConfig,
  toggleSlotInBespokeSchedule,
  TrainingBlockAvailabilityStatus,
  TrainingBlockId,
  TrainingBlockSlotConfig,
} from '../utils/oneToOneAvailability';

function formatGBPFromPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

interface OneToOneOfferDiaryAvailabilityPanelProps {
  offerId: string;
  category: OfferCategory;
  bookings?: Booking[];
  isTrainerAdmin?: boolean;
  canBookSlot?: boolean;
  onBookSlot: (slot: DiarySlot) => void;
  onVisitorBookRequiresConsultation?: (
    sessionTitle: string,
    dayLabel: string,
    timeLabel: string
  ) => void;
  onOpenFullDiaryForOffer?: (category: OfferCategory) => void;
  onOpenMultiBookingPay?: () => void;
  onPersistOfferToFirestore?: (updatedConfig: OfferAdminConfigItem) => Promise<void> | void;
  defaultExpanded?: boolean;
}

export const OneToOneOfferDiaryAvailabilityPanel: React.FC<
  OneToOneOfferDiaryAvailabilityPanelProps
> = ({
  offerId,
  category,
  bookings = [],
  isTrainerAdmin = false,
  canBookSlot = false,
  onBookSlot,
  onVisitorBookRequiresConsultation,
  onOpenFullDiaryForOffer,
  onOpenMultiBookingPay,
  onPersistOfferToFirestore,
  defaultExpanded = false,
}) => {
  const [adminStore, setAdminStore] = useState<OneToOneAdminConfigStore>(() =>
    loadOneToOneAdminConfig()
  );
  const [localAdminUnlocked, setLocalAdminUnlocked] = useState<boolean>(() =>
    loadAdminEditModeUnlocked()
  );
  const [bespokeScheduleItems, setBespokeScheduleItems] = useState<BespokeScheduleItem[]>(() =>
    loadBespokeSchedule()
  );

  useEffect(() => {
    const syncStore = () => setAdminStore(loadOneToOneAdminConfig());
    const syncMode = () => setLocalAdminUnlocked(loadAdminEditModeUnlocked());
    const syncBespoke = () => setBespokeScheduleItems(loadBespokeSchedule());
    window.addEventListener('collett-1to1-config-updated', syncStore);
    window.addEventListener('collett-admin-mode-updated', syncMode);
    window.addEventListener(BESPOKE_SCHEDULE_UPDATED_EVENT, syncBespoke);
    window.addEventListener('storage', syncStore);
    window.addEventListener('storage', syncBespoke);
    return () => {
      window.removeEventListener('collett-1to1-config-updated', syncStore);
      window.removeEventListener('collett-admin-mode-updated', syncMode);
      window.removeEventListener(BESPOKE_SCHEDULE_UPDATED_EVENT, syncBespoke);
      window.removeEventListener('storage', syncStore);
      window.removeEventListener('storage', syncBespoke);
    };
  }, []);

  const offerConfig: OfferAdminConfigItem = useMemo(() => {
    const byId = adminStore.offersById[offerId];
    if (byId) return byId;
    const byCat = Object.values(adminStore.offersById).find((o) => o.category === category);
    if (byCat) return byCat;
    return (
      DEFAULT_FOUR_ONE_TO_ONE_OFFERS.find((o) => o.category === category) ||
      DEFAULT_FOUR_ONE_TO_ONE_OFFERS[0]
    );
  }, [adminStore, offerId, category]);

  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [selectedDayKey, setSelectedDayKey] = useState<DayOfWeekKey>(
    () => offerConfig.signatureDayKey
  );
  const [showInlineAdminEditor, setShowInlineAdminEditor] = useState<boolean>(false);
  const [draftHourlyGBP, setDraftHourlyGBP] = useState<string>(() =>
    (offerConfig.pricePence / 100).toFixed(2)
  );
  const [draftBlockPackGBP, setDraftBlockPackGBP] = useState<string>(() =>
    (offerConfig.fourWeekBlockPricePence / 100).toFixed(2)
  );
  const [draftDurationMins, setDraftDurationMins] = useState<string>(() =>
    String(offerConfig.durationMinutes)
  );
  const [draftDescription, setDraftDescription] = useState<string>(() => offerConfig.description);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  useEffect(() => {
    setDraftHourlyGBP((offerConfig.pricePence / 100).toFixed(2));
    setDraftBlockPackGBP((offerConfig.fourWeekBlockPricePence / 100).toFixed(2));
    setDraftDurationMins(String(offerConfig.durationMinutes));
    setDraftDescription(offerConfig.description);
  }, [offerConfig]);

  const selectedDayMeta = useMemo(
    () => DAYS_OF_WEEK_META.find((d) => d.key === selectedDayKey) || DAYS_OF_WEEK_META[1],
    [selectedDayKey]
  );

  const selectedDateInfo = useMemo(
    () => getDateForWeekAndDayIndex(weekOffset, selectedDayMeta.dayIndex),
    [weekOffset, selectedDayMeta]
  );

  const dayBlocks: TrainingBlockSlotConfig[] = useMemo(() => {
    return (
      offerConfig.weeklyBlocksByDay[selectedDayKey] ||
      offerConfig.weeklyBlocksByDay[offerConfig.signatureDayKey] ||
      []
    );
  }, [offerConfig, selectedDayKey]);

  // Count open blocks per day of week so the day tabs clearly show open block counts
  const openBlocksCountByDay = useMemo(() => {
    const counts: Record<DayOfWeekKey, number> = {
      mon: 0,
      tue: 0,
      wed: 0,
      thu: 0,
      fri: 0,
      sat: 0,
      sun: 0,
    };
    DAYS_OF_WEEK_META.forEach((d) => {
      const blocks = offerConfig.weeklyBlocksByDay[d.key] || [];
      counts[d.key] = blocks.filter((b) => b.status === 'open').length;
    });
    return counts;
  }, [offerConfig]);

  const canEditAsAdmin = Boolean(isTrainerAdmin);

  const handleCycleBlockStatus = (blockId: TrainingBlockId) => {
    const nextOrder: Record<TrainingBlockAvailabilityStatus, TrainingBlockAvailabilityStatus> = {
      open: 'full',
      full: 'closed',
      closed: 'open',
    };

    const currentBlocks = offerConfig.weeklyBlocksByDay[selectedDayKey] || [];
    const updatedBlocks = currentBlocks.map((b) =>
      b.blockId === blockId ? { ...b, status: nextOrder[b.status] } : b
    );

    const updatedOffer: OfferAdminConfigItem = {
      ...offerConfig,
      weeklyBlocksByDay: {
        ...offerConfig.weeklyBlocksByDay,
        [selectedDayKey]: updatedBlocks,
      },
    };

    const nextStore: OneToOneAdminConfigStore = {
      ...adminStore,
      offersById: {
        ...adminStore.offersById,
        [offerConfig.offerId]: updatedOffer,
      },
    };

    setAdminStore(nextStore);
    saveOneToOneAdminConfig(nextStore);
    setSavedToast(`Updated ${selectedDayMeta.fullLabel} block availability`);
    window.setTimeout(() => setSavedToast(null), 2200);
  };

  const handleUpdateBlockStartTime = (blockId: TrainingBlockId, newTime: string) => {
    if (!/^\d{2}:\d{2}$/.test(newTime)) return;
    const currentBlocks = offerConfig.weeklyBlocksByDay[selectedDayKey] || [];
    const updatedBlocks = currentBlocks.map((b) =>
      b.blockId === blockId ? { ...b, startTime: newTime } : b
    );

    const updatedOffer: OfferAdminConfigItem = {
      ...offerConfig,
      weeklyBlocksByDay: {
        ...offerConfig.weeklyBlocksByDay,
        [selectedDayKey]: updatedBlocks,
      },
    };

    const nextStore: OneToOneAdminConfigStore = {
      ...adminStore,
      offersById: {
        ...adminStore.offersById,
        [offerConfig.offerId]: updatedOffer,
      },
    };
    setAdminStore(nextStore);
    saveOneToOneAdminConfig(nextStore);
  };

  const handleSaveOfferPricingAndDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPricePence = Math.max(
      500,
      Math.min(100000, Math.round((parseFloat(draftHourlyGBP) || 25) * 100))
    );
    const parsedBlockPackPence = Math.max(
      1500,
      Math.min(400000, Math.round((parseFloat(draftBlockPackGBP) || 90) * 100))
    );
    const parsedDuration = Math.max(30, Math.min(180, parseInt(draftDurationMins || '60', 10) || 60));
    const cleanDesc = draftDescription.trim() || offerConfig.description;

    const updatedOffer: OfferAdminConfigItem = {
      ...offerConfig,
      pricePence: parsedPricePence,
      fourWeekBlockPricePence: parsedBlockPackPence,
      durationMinutes: parsedDuration,
      description: cleanDesc,
    };

    const nextStore: OneToOneAdminConfigStore = {
      ...adminStore,
      offersById: {
        ...adminStore.offersById,
        [offerConfig.offerId]: updatedOffer,
      },
    };

    setAdminStore(nextStore);
    saveOneToOneAdminConfig(nextStore);
    if (onPersistOfferToFirestore) {
      await onPersistOfferToFirestore(updatedOffer);
    }
    setSavedToast(
      `Saved ${offerConfig.title}: ${formatGBPFromPence(parsedPricePence)}/hr`
    );
    window.setTimeout(() => setSavedToast(null), 2600);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/90 overflow-hidden self-start w-full">
      {/* Header Bar: Diary Availability by Training Day */}
      <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex items-center gap-2 text-left cursor-pointer"
        >
          <Calendar className="w-4 h-4 text-rose-400 shrink-0" />
          <div>
            <span className="text-xs font-bold uppercase tracking-wide block">
              Diary Availability by Training Day
            </span>
            <span className="text-[11px] font-mono text-slate-300">
              Featured: {DAYS_OF_WEEK_META.find((d) => d.key === offerConfig.signatureDayKey)?.fullLabel}s ·{' '}
              {formatGBPFromPence(offerConfig.pricePence)}/hr · Maximum of{' '}
              {offerConfig.maxParticipants || 5} people
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {isTrainerAdmin && (
            <button
              type="button"
              onClick={() => {
                setShowInlineAdminEditor((prev) => !prev);
                setIsExpanded(true);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                showInlineAdminEditor
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }`}
              title="Admin: Set Diary Availability & Adjust Costs"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{showInlineAdminEditor ? 'Close Admin Edit' : 'Admin: Availability & Cost'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{isExpanded ? 'Hide Availability' : 'Show Availability'}</span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {savedToast && (
        <div className="px-4 py-2 bg-emerald-900 text-emerald-100 text-xs font-medium flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            {savedToast}
          </span>
          <span className="font-mono text-[10px] uppercase text-emerald-300">Live Updated</span>
        </div>
      )}

      {isExpanded && (
        <div className="p-3.5 sm:p-4 space-y-3.5">
          {/* Inline Admin Cost & Availability Editor Drawer (Strictly Admin Only) */}
          {isTrainerAdmin && showInlineAdminEditor && (
            <form
              onSubmit={handleSaveOfferPricingAndDetails}
              className="p-3.5 rounded-xl bg-white border-2 border-slate-900 space-y-3 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  <span>Admin Controls · {offerConfig.title}</span>
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  Click any block status pill below to toggle Open / Full / Closed
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    1-to-1 Hourly Rate (£/hr)
                  </label>
                  <input
                    type="number"
                    step="0.50"
                    min="5"
                    max="500"
                    value={draftHourlyGBP}
                    onChange={(e) => setDraftHourlyGBP(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    4-Week Training Block (£)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="15"
                    max="2000"
                    value={draftBlockPackGBP}
                    onChange={(e) => setDraftBlockPackGBP(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Block Duration (Mins)
                  </label>
                  <input
                    type="number"
                    step="5"
                    min="30"
                    max="180"
                    value={draftDurationMins}
                    onChange={(e) => setDraftDurationMins(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Offer Short Description
                </label>
                <textarea
                  rows={2}
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const openAll = (
                        offerConfig.weeklyBlocksByDay[selectedDayKey] || []
                      ).map((b) => ({ ...b, status: 'open' as const }));
                      const updatedOffer: OfferAdminConfigItem = {
                        ...offerConfig,
                        weeklyBlocksByDay: {
                          ...offerConfig.weeklyBlocksByDay,
                          [selectedDayKey]: openAll,
                        },
                      };
                      const nextStore: OneToOneAdminConfigStore = {
                        ...adminStore,
                        offersById: {
                          ...adminStore.offersById,
                          [offerConfig.offerId]: updatedOffer,
                        },
                      };
                      setAdminStore(nextStore);
                      saveOneToOneAdminConfig(nextStore);
                      setSavedToast(`Opened all 4 blocks on ${selectedDayMeta.fullLabel}`);
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                  >
                    Open All {selectedDayMeta.shortLabel} Blocks
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftHourlyGBP('25.00');
                      setDraftBlockPackGBP('90.00');
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    Reset £25/hr Default
                  </button>
                </div>

                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                >
                  Save Cost &amp; Details
                </button>
              </div>
            </form>
          )}

          {/* Row 1: Week Selector + Day-of-Week Selector Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            {/* Week Tabs */}
            <div className="inline-flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 self-start">
              {[
                { offset: 0, label: 'This Week' },
                { offset: 1, label: 'Next Week' },
                { offset: 2, label: 'In 2 Weeks' },
              ].map((wk) => (
                <button
                  key={wk.offset}
                  type="button"
                  onClick={() => setWeekOffset(wk.offset)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    weekOffset === wk.offset
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {wk.label}
                </button>
              ))}
            </div>

            <span className="text-[11px] font-mono text-slate-600">
              Showing: <strong className="text-slate-900">{selectedDateInfo.fullDateLabel}</strong>
            </span>
          </div>

          {/* 7-Day Selector Strip (Ordered Chronologically by Future Date) */}
          <div className="grid grid-cols-7 gap-1">
            {[...DAYS_OF_WEEK_META]
              .map((day) => ({
                day,
                dayDate: getDateForWeekAndDayIndex(weekOffset, day.dayIndex),
              }))
              .sort((a, b) => a.dayDate.dateIso.localeCompare(b.dayDate.dateIso))
              .map(({ day, dayDate }) => {
                const isSelected = day.key === selectedDayKey;
                const isSignature = day.key === offerConfig.signatureDayKey;
                const openCount = openBlocksCountByDay[day.key];

                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => setSelectedDayKey(day.key)}
                    className={`p-1.5 sm:p-2 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center justify-between ${
                      isSelected
                        ? 'timeslot-card-picked bg-slate-900 text-white border-slate-900 shadow-2xs'
                        : isSignature
                          ? 'timeslot-card-open bg-rose-50/90 text-slate-900 border-rose-300 hover:border-rose-500'
                          : 'timeslot-card-open bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-0.5">
                      <span className="text-[11px] font-bold uppercase">{day.shortLabel}</span>
                      {isSignature && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-rose-400' : 'bg-rose-600'
                          }`}
                          title="Primary Featured Day for this 1-to-1 Offer"
                        />
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-mono ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {dayDate.shortDateLabel}
                    </span>
                    <span
                      className={`mt-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold ${
                        openCount > 0
                          ? isSelected
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : 'bg-emerald-50 text-emerald-800'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {openCount} open
                    </span>
                  </button>
                );
              })}
          </div>

          {/* 4 Training Blocks Grid for Selected Day */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {dayBlocks.map((block) => {
              const slotObj = materializeOneToOneBlockAsDiarySlot(
                offerConfig,
                selectedDayKey,
                selectedDateInfo.dateIso,
                block,
                0
              );

              const confirmedForSlot = bookings.filter(
                (b) =>
                  b.status === 'confirmed' &&
                  (b.slotId === slotObj.id ||
                    (b.dateIso === slotObj.dateIso &&
                      b.startTime === slotObj.startTime &&
                      b.offerTitle.toLowerCase().includes(offerConfig.title.toLowerCase().slice(0, 10))))
              );
              const totalBookedSpots = confirmedForSlot.reduce(
                (sum, b) => sum + (b.spotsBooked || 1),
                0
              );

              const effectiveStatus: TrainingBlockAvailabilityStatus =
                block.status === 'closed'
                  ? 'closed'
                  : block.status === 'full' || totalBookedSpots >= slotObj.maxCapacity
                    ? 'full'
                    : 'open';

              const isInBespokeSchedule = bespokeScheduleItems.some(
                (item) => item.slot.id === slotObj.id
              );
              const cleanTimePeriodLabel = block.blockLabel
                .replace(/^Block \d+ · /, '')
                .replace(/\s*Block$/i, '');

              return (
                <div
                  key={block.blockId}
                  className={`p-3 rounded-xl border-2 flex flex-col justify-between gap-2.5 transition-colors ${
                    isInBespokeSchedule
                      ? 'timeslot-card-picked bg-rose-50/70 border-rose-400 ring-1 ring-rose-400/50'
                      : effectiveStatus === 'open'
                        ? 'timeslot-card-open bg-white border-slate-200 hover:border-slate-400'
                        : effectiveStatus === 'full'
                          ? 'timeslot-card-closed bg-amber-50/50 border-amber-200'
                          : 'timeslot-card-closed bg-slate-100/70 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-mono font-bold text-slate-800">
                        {cleanTimePeriodLabel}
                      </span>

                      {showInlineAdminEditor ? (
                        <button
                          type="button"
                          onClick={() => handleCycleBlockStatus(block.blockId)}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase cursor-pointer border ${
                            effectiveStatus === 'open'
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : effectiveStatus === 'full'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-slate-200 text-slate-700 border-slate-300'
                          }`}
                          title="Click to cycle status: Open → Full → Closed"
                        >
                          {effectiveStatus === 'open'
                            ? '● Open (Click to Change)'
                            : effectiveStatus === 'full'
                              ? '◐ Full (Click to Change)'
                              : '○ Closed (Click to Change)'}
                        </button>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                            isInBespokeSchedule
                              ? 'bg-rose-100 text-rose-900'
                              : effectiveStatus === 'open'
                                ? 'bg-emerald-100 text-emerald-900'
                                : effectiveStatus === 'full'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {isInBespokeSchedule
                            ? 'In Bespoke Schedule'
                            : effectiveStatus === 'open'
                              ? 'Available'
                              : effectiveStatus === 'full'
                                ? 'Booked / Full'
                                : 'Unavailable'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-900">
                        <Clock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        {showInlineAdminEditor ? (
                          <input
                            type="time"
                            value={block.startTime}
                            onChange={(e) =>
                              handleUpdateBlockStartTime(block.blockId, e.target.value)
                            }
                            className="px-1.5 py-0.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded"
                          />
                        ) : (
                          <span>
                            {block.startTime} ({offerConfig.durationMinutes}m)
                          </span>
                        )}
                      </div>

                      <span className="font-mono text-xs font-bold text-rose-700 tabular-nums">
                        {formatGBPFromPence(slotObj.pricePence)}/hr
                      </span>
                    </div>

                    <div className="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{block.studioZone}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-slate-600">
                      {effectiveStatus === 'open'
                        ? `${Math.max(0, slotObj.maxCapacity - totalBookedSpots)} of ${slotObj.maxCapacity} spots open (Max ${slotObj.maxCapacity} people)`
                        : effectiveStatus === 'full'
                          ? `Booked (${slotObj.maxCapacity}/${slotObj.maxCapacity} Full)`
                          : 'Off-Diary'}
                    </span>

                    {effectiveStatus === 'open' && canBookSlot ? (
                      <button
                        type="button"
                        onClick={() => {
                          const { added } = toggleSlotInBespokeSchedule(slotObj, {
                            stationLabel: block.studioZone,
                          });
                          if (added) {
                            setSavedToast(
                              `Added ${selectedDateInfo.shortDateLabel} ${block.startTime} to your Bespoke Schedule for Multi-Booking`
                            );
                            window.setTimeout(() => setSavedToast(null), 2600);
                            onBookSlot(slotObj);
                          } else {
                            setSavedToast(
                              `Removed ${selectedDateInfo.shortDateLabel} ${block.startTime} from your Bespoke Schedule`
                            );
                            window.setTimeout(() => setSavedToast(null), 2000);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          isInBespokeSchedule
                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        {isInBespokeSchedule
                          ? `✓ In Schedule (${block.startTime})`
                          : `Book ${block.startTime}`}
                      </button>
                    ) : effectiveStatus === 'open' && !canBookSlot && !isTrainerAdmin ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (onVisitorBookRequiresConsultation) {
                            onVisitorBookRequiresConsultation(
                              offerConfig.title,
                              selectedDateInfo.fullDateLabel,
                              block.startTime
                            );
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer shadow-xs"
                      >
                        Book {block.startTime}
                      </button>
                    ) : showInlineAdminEditor ? (
                      <button
                        type="button"
                        onClick={() => handleCycleBlockStatus(block.blockId)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Re-Open Slot
                      </button>
                    ) : effectiveStatus !== 'open' ? (
                      <span className="text-[11px] font-semibold text-slate-400">
                        Select another time
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bespoke Multi-Booking Schedule Summary Bar (when Registered user has added 1+ slots) */}
          {canBookSlot && bespokeScheduleItems.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-900 text-white space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-rose-400 font-bold block">
                    Your Bespoke Schedule · Multi-Booking
                  </span>
                  <span className="text-xs font-bold text-white">
                    {bespokeScheduleItems.length}{' '}
                    {bespokeScheduleItems.length === 1 ? 'Session' : 'Sessions'} Added · Total:{' '}
                    <span className="font-mono text-emerald-400">
                      {formatGBPFromPence(
                        bespokeScheduleItems.reduce((acc, i) => acc + i.slot.pricePence, 0)
                      )}
                    </span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (onOpenMultiBookingPay) {
                      onOpenMultiBookingPay();
                    } else if (onOpenFullDiaryForOffer) {
                      onOpenFullDiaryForOffer(offerConfig.category);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  Pay in Multi-Booking ({bespokeScheduleItems.length}) →
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800">
                {bespokeScheduleItems.map((item) => (
                  <span
                    key={item.slot.id}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-slate-800 text-[11px] font-mono text-slate-200"
                  >
                    <span>
                      {item.slot.dateIso.slice(5)} · {item.slot.startTime} (
                      {formatGBPFromPence(item.slot.pricePence)})
                    </span>
                    <button
                      type="button"
                      onClick={() => removeSlotFromBespokeSchedule(item.slot.id)}
                      className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="Remove from Bespoke Schedule"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Bar: Full Week Summary & Direct Jump */}
          <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">
              <strong className="text-slate-900">{offerConfig.title}:</strong>{' '}
              {formatGBPFromPence(offerConfig.pricePence)} per hour · 4-Week Pack:{' '}
              <strong className="font-mono text-emerald-700">
                {formatGBPFromPence(offerConfig.fourWeekBlockPricePence)}
              </strong>
            </span>

            {canBookSlot && onOpenFullDiaryForOffer && (
              <button
                type="button"
                onClick={() => onOpenFullDiaryForOffer(offerConfig.category)}
                className="font-semibold text-rose-700 hover:underline cursor-pointer"
              >
                Open Full Multi-Booking Scheduler →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface OneToOneAdminAvailabilityManagerProps {
  isTrainerAdmin: boolean;
  onSignInRequest?: () => void;
  onPersistOfferToFirestore?: (updatedConfig: OfferAdminConfigItem) => Promise<void> | void;
}

export const OneToOneAdminAvailabilityManager: React.FC<
  OneToOneAdminAvailabilityManagerProps
> = ({ isTrainerAdmin, onPersistOfferToFirestore }) => {
  const [adminStore, setAdminStore] = useState<OneToOneAdminConfigStore>(() =>
    loadOneToOneAdminConfig()
  );
  const [adminEditUnlocked, setAdminEditUnlocked] = useState<boolean>(() =>
    loadAdminEditModeUnlocked()
  );
  const [selectedOfferId, setSelectedOfferId] = useState<string>(MAIN_ONE_TO_ONE_OFFER_ID);
  const [selectedDayKey, setSelectedDayKey] = useState<DayOfWeekKey>('mon');
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  useEffect(() => {
    const syncStore = () => setAdminStore(loadOneToOneAdminConfig());
    const syncMode = () => setAdminEditUnlocked(loadAdminEditModeUnlocked());
    window.addEventListener('collett-1to1-config-updated', syncStore);
    window.addEventListener('collett-admin-mode-updated', syncMode);
    return () => {
      window.removeEventListener('collett-1to1-config-updated', syncStore);
      window.removeEventListener('collett-admin-mode-updated', syncMode);
    };
  }, []);

  const mainOneToOneOffer = useMemo<OfferAdminConfigItem>(() => {
    return adminStore.offersById[MAIN_ONE_TO_ONE_OFFER_ID] || MAIN_ONE_TO_ONE_OFFER;
  }, [adminStore]);

  const [mainOneToOnePriceInput, setMainOneToOnePriceInput] = useState<string>(() =>
    (mainOneToOneOffer.pricePence / 100).toFixed(2)
  );
  const [mainOneToOneBlockPriceInput, setMainOneToOneBlockPriceInput] = useState<string>(() =>
    (mainOneToOneOffer.fourWeekBlockPricePence / 100).toFixed(2)
  );

  useEffect(() => {
    setMainOneToOnePriceInput((mainOneToOneOffer.pricePence / 100).toFixed(2));
    setMainOneToOneBlockPriceInput((mainOneToOneOffer.fourWeekBlockPricePence / 100).toFixed(2));
  }, [mainOneToOneOffer.pricePence, mainOneToOneOffer.fourWeekBlockPricePence]);

  const allConfigurableOffers = useMemo(() => {
    return ALL_ONE_TO_ONE_OFFERS_WITH_MAIN.map(
      (def) => adminStore.offersById[def.offerId] || def
    );
  }, [adminStore]);

  const activeOffer = useMemo(
    () =>
      allConfigurableOffers.find((o) => o.offerId === selectedOfferId) ||
      allConfigurableOffers[0],
    [allConfigurableOffers, selectedOfferId]
  );

  // Sync selectedDayKey to the newly selected offer's signature day when switching offer tabs
  const handleSelectOfferTab = (offer: OfferAdminConfigItem) => {
    setSelectedOfferId(offer.offerId);
    setSelectedDayKey(offer.signatureDayKey);
  };

  const canModify = Boolean(isTrainerAdmin);

  const handleSaveMainOneToOnePrice = async (
    overrideSessionPence?: number,
    overrideBlockPence?: number
  ) => {
    const parsedSessionPence =
      typeof overrideSessionPence === 'number'
        ? overrideSessionPence
        : Math.max(500, Math.min(200000, Math.round((parseFloat(mainOneToOnePriceInput) || 25) * 100)));
    const parsedBlockPence =
      typeof overrideBlockPence === 'number'
        ? overrideBlockPence
        : Math.max(
            1500,
            Math.min(500000, Math.round((parseFloat(mainOneToOneBlockPriceInput) || 90) * 100))
          );

    const updatedMain: OfferAdminConfigItem = {
      ...mainOneToOneOffer,
      pricePence: parsedSessionPence,
      fourWeekBlockPricePence: parsedBlockPence,
    };

    const nextStore: OneToOneAdminConfigStore = {
      ...adminStore,
      offersById: {
        ...adminStore.offersById,
        [MAIN_ONE_TO_ONE_OFFER_ID]: updatedMain,
      },
    };

    setAdminStore(nextStore);
    saveOneToOneAdminConfig(nextStore);
    setMainOneToOnePriceInput((parsedSessionPence / 100).toFixed(2));
    setMainOneToOneBlockPriceInput((parsedBlockPence / 100).toFixed(2));

    if (onPersistOfferToFirestore) {
      await onPersistOfferToFirestore(updatedMain);
    }

    setSaveBanner(
      `Updated 1-to-1 Personal Training Session Price to ${formatGBPFromPence(parsedSessionPence)}/session (4-Session Block: ${formatGBPFromPence(parsedBlockPence)}).`
    );
    window.setTimeout(() => setSaveBanner(null), 3500);
  };

  const handleUpdateActiveOfferField = <K extends keyof OfferAdminConfigItem>(
    field: K,
    value: OfferAdminConfigItem[K]
  ) => {
    const updated: OfferAdminConfigItem = {
      ...activeOffer,
      [field]: value,
    };
    const nextStore: OneToOneAdminConfigStore = {
      ...adminStore,
      offersById: {
        ...adminStore.offersById,
        [activeOffer.offerId]: updated,
      },
    };
    setAdminStore(nextStore);
    saveOneToOneAdminConfig(nextStore);
  };

  const handleUpdateBlockField = (
    dayKey: DayOfWeekKey,
    blockId: TrainingBlockId,
    patch: Partial<TrainingBlockSlotConfig>
  ) => {
    const dayBlocks = activeOffer.weeklyBlocksByDay[dayKey] || [];
    const nextBlocks = dayBlocks.map((b) => (b.blockId === blockId ? { ...b, ...patch } : b));
    const updatedOffer: OfferAdminConfigItem = {
      ...activeOffer,
      weeklyBlocksByDay: {
        ...activeOffer.weeklyBlocksByDay,
        [dayKey]: nextBlocks,
      },
    };
    const nextStore: OneToOneAdminConfigStore = {
      ...adminStore,
      offersById: {
        ...adminStore.offersById,
        [activeOffer.offerId]: updatedOffer,
      },
    };
    setAdminStore(nextStore);
    saveOneToOneAdminConfig(nextStore);
  };

  const handlePersistOffer = async () => {
    saveOneToOneAdminConfig(adminStore);
    if (onPersistOfferToFirestore) {
      await onPersistOfferToFirestore(activeOffer);
    }
    setSaveBanner(
      `Saved availability blocks & pricing (${formatGBPFromPence(activeOffer.pricePence)}/hr) for "${activeOffer.title}".`
    );
    window.setTimeout(() => setSaveBanner(null), 3000);
  };

  if (!isTrainerAdmin) {
    return null;
  }

  return (
    <div className="border-2 border-slate-900 rounded-2xl p-6 bg-white shadow-xs space-y-6 mb-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-700 font-bold">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>1-to-1 Training &amp; Classes · Admin Pricing &amp; Scheduling Control</span>
          </div>
          <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
            Manage 1-to-1 Session Price, Introduction Classes &amp; Training Blocks
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            Change the price charged for a{' '}
            <strong className="text-slate-900">1-to-1 Personal Training Session</strong> (currently{' '}
            <strong className="text-slate-900">
              {formatGBPFromPence(mainOneToOneOffer.pricePence)}
            </strong>
            ), as well as the 4 Introduction classes (default{' '}
            <strong className="text-slate-900">£15</strong>) and daily Training Block availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const defaults = resetOneToOneAdminConfigToDefaults();
              setAdminStore(defaults);
              setSaveBanner(
                'Reset 1-to-1 Personal Training (£25) and all 4 Introduction offers (£15) to default pricing and availability.'
              );
              window.setTimeout(() => setSaveBanner(null), 3000);
            }}
            className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults (£25 1-to-1 / £15 Intro)</span>
          </button>
        </div>
      </div>

      {saveBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-950 text-emerald-100 border border-emerald-700 flex items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-2 font-medium">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            {saveBanner}
          </span>
          <button
            type="button"
            onClick={() => setSaveBanner(null)}
            className="text-emerald-300 hover:text-white underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* DEDICATED 1-TO-1 PERSONAL TRAINING SESSION PRICE CONTROL CARD */}
      <div className="rounded-2xl bg-white text-slate-900 p-5 sm:p-6 border-2 border-amber-400/80 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px] font-black uppercase tracking-wider">
              Flagship 1-to-1 Rate Control
            </div>
            <h4 className="text-lg sm:text-xl font-black text-slate-900">
              1-to-1 Personal Training Session Price (Currently{' '}
              <span className="text-amber-600">
                {formatGBPFromPence(mainOneToOneOffer.pricePence)}
              </span>{' '}
              / hr)
            </h4>
            <p className="text-xs text-slate-600 max-w-2xl">
              Update the standard price charged for a 1-to-1 Personal Training session across the
              Booking Page, 7-Day 1-to-1 Diary, and Checkout.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-800 mb-1">
                1-to-1 Session Price (£ GBP)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono font-bold text-slate-500">
                  £
                </span>
                <input
                  type="number"
                  step="0.50"
                  min="5"
                  max="500"
                  disabled={!canModify}
                  value={mainOneToOnePriceInput}
                  onChange={(e) => setMainOneToOnePriceInput(e.target.value)}
                  aria-label="1-to-1 Personal Training Session Price in GBP"
                  className="w-36 pl-7 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-sm font-mono font-black focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                4-Session Block Rate (£ GBP)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono font-bold text-slate-500">
                  £
                </span>
                <input
                  type="number"
                  step="1"
                  min="15"
                  max="2000"
                  disabled={!canModify}
                  value={mainOneToOneBlockPriceInput}
                  onChange={(e) => setMainOneToOneBlockPriceInput(e.target.value)}
                  aria-label="4-Session Block Rate in GBP"
                  className="w-36 pl-7 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-sm font-mono font-black focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveMainOneToOnePrice()}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition-all cursor-pointer shadow-xs"
            >
              Save 1-to-1 Session Price
            </button>
          </div>
        </div>

        {/* Quick Preset Price Buttons */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
              Quick Set 1-to-1 Rate:
            </span>
            {[20, 25, 30, 35, 40, 45, 50].map((gbp) => {
              const isCurrent = Math.round(mainOneToOneOffer.pricePence) === gbp * 100;
              return (
                <button
                  key={gbp}
                  type="button"
                  onClick={() =>
                    void handleSaveMainOneToOnePrice(gbp * 100, Math.round(gbp * 4 * 0.9 * 100))
                  }
                  className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold transition-colors cursor-pointer border ${
                    isCurrent
                      ? 'bg-amber-400 text-slate-950 border-amber-400'
                      : 'bg-slate-50 text-slate-800 border-slate-300 hover:border-amber-500'
                  }`}
                >
                  £{gbp}/hr
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-slate-500">
            Updates live across the Booking Page, 7-Day 1-to-1 Diary &amp; Multi-Session Checkout
          </span>
        </div>
      </div>

      {/* All 5 Configurable Offerings Selector Tabs (1-to-1 Personal Training + 4 Introduction Classes) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {allConfigurableOffers.map((offer) => {
          const isSelected = offer.offerId === activeOffer.offerId;
          const isMainOneToOne = offer.offerId === MAIN_ONE_TO_ONE_OFFER_ID;
          const totalWeeklyOpenBlocks = DAYS_OF_WEEK_META.reduce(
            (acc, d) =>
              acc +
              (offer.weeklyBlocksByDay[d.key] || []).filter((b) => b.status === 'open').length,
            0
          );
          return (
            <button
              key={offer.offerId}
              type="button"
              onClick={() => handleSelectOfferTab(offer)}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                isSelected
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs ring-2 ring-amber-400'
                  : 'bg-slate-50 text-slate-900 border-slate-200 hover:border-slate-400'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span
                    className={
                      isSelected ? 'text-amber-400 font-bold' : 'text-amber-700 font-bold'
                    }
                  >
                    {isMainOneToOne
                      ? 'Daily · Mon–Sun'
                      : `${DAYS_OF_WEEK_META.find((d) => d.key === offer.signatureDayKey)?.fullLabel}s`}
                  </span>
                  <span className="font-bold">{formatGBPFromPence(offer.pricePence)}/hr</span>
                </div>
                <div className="font-display text-base font-bold uppercase mt-1 leading-snug">
                  {offer.title}
                </div>
              </div>
              <div
                className={`text-[11px] font-mono pt-2 border-t flex items-center justify-between ${
                  isSelected
                    ? 'border-slate-800 text-slate-300'
                    : 'border-slate-200 text-slate-500'
                }`}
              >
                <span>{totalWeeklyOpenBlocks} weekly blocks open</span>
                <span>Edit →</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Offer Pricing, Cost & Description Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2">
        {/* Left 5 Columns: Cost, Duration, Capacity & Description */}
        <div className="lg:col-span-5 p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <span className="text-[11px] font-mono uppercase text-rose-700 font-bold">
              Step 1 · Offer Cost &amp; Details
            </span>
            <h4 className="font-display text-lg font-bold text-slate-900 uppercase mt-0.5">
              {activeOffer.title}
            </h4>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                1-to-1 Offer Title
              </label>
              <input
                type="text"
                disabled={!canModify}
                value={activeOffer.title}
                onChange={(e) => handleUpdateActiveOfferField('title', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hourly Cost (£ GBP / hr)
                </label>
                <input
                  type="number"
                  step="0.50"
                  min="5"
                  max="500"
                  disabled={!canModify}
                  value={(activeOffer.pricePence / 100).toFixed(2)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isNaN(val)) {
                      handleUpdateActiveOfferField(
                        'pricePence',
                        Math.max(500, Math.round(val * 100))
                      );
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-mono font-bold bg-white border border-slate-300 rounded-lg tabular-nums disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  4-Week Block Rate (£)
                </label>
                <input
                  type="number"
                  step="1"
                  min="15"
                  max="2000"
                  disabled={!canModify}
                  value={(activeOffer.fourWeekBlockPricePence / 100).toFixed(2)}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isNaN(val)) {
                      handleUpdateActiveOfferField(
                        'fourWeekBlockPricePence',
                        Math.max(1500, Math.round(val * 100))
                      );
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-mono font-bold bg-white border border-slate-300 rounded-lg tabular-nums disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Session Duration (Mins)
                </label>
                <input
                  type="number"
                  step="5"
                  min="30"
                  max="180"
                  disabled={!canModify}
                  value={activeOffer.durationMinutes}
                  onChange={(e) =>
                    handleUpdateActiveOfferField(
                      'durationMinutes',
                      Math.max(30, parseInt(e.target.value || '60', 10) || 60)
                    )
                  }
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg tabular-nums disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Featured Day
                </label>
                <select
                  disabled={!canModify}
                  value={activeOffer.signatureDayKey}
                  onChange={(e) =>
                    handleUpdateActiveOfferField(
                      'signatureDayKey',
                      e.target.value as DayOfWeekKey
                    )
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg disabled:opacity-60"
                >
                  {DAYS_OF_WEEK_META.map((d) => (
                    <option key={d.key} value={d.key}>
                      Every {d.fullLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Short Section Description
              </label>
              <textarea
                rows={3}
                disabled={!canModify}
                value={activeOffer.description}
                onChange={(e) => handleUpdateActiveOfferField('description', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg leading-relaxed disabled:opacity-60"
              />
            </div>

            <button
              type="button"
              onClick={() => void handlePersistOffer()}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs"
            >
              Save {activeOffer.title} Pricing &amp; Availability
            </button>
          </div>
        </div>

        {/* Right 7 Columns: Day-by-Day Training Block Availability Matrix */}
        <div className="lg:col-span-7 p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <span className="text-[11px] font-mono uppercase text-rose-700 font-bold">
                Step 2 · Set Diary Availability per Training Block &amp; Day
              </span>
              <h4 className="font-display text-lg font-bold text-slate-900 uppercase mt-0.5">
                {activeOffer.title} — Daily Training Blocks
              </h4>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const currentBlocks = activeOffer.weeklyBlocksByDay[selectedDayKey] || [];
                  const allOpen = currentBlocks.map((b) => ({ ...b, status: 'open' as const }));
                  handleUpdateActiveOfferField('weeklyBlocksByDay', {
                    ...activeOffer.weeklyBlocksByDay,
                    [selectedDayKey]: allOpen,
                  });
                }}
                className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-100 text-emerald-900 rounded-md hover:bg-emerald-200 cursor-pointer"
              >
                Open All 4 Blocks
              </button>
              <button
                type="button"
                onClick={() => {
                  const currentBlocks = activeOffer.weeklyBlocksByDay[selectedDayKey] || [];
                  const allClosed = currentBlocks.map((b) => ({ ...b, status: 'closed' as const }));
                  handleUpdateActiveOfferField('weeklyBlocksByDay', {
                    ...activeOffer.weeklyBlocksByDay,
                    [selectedDayKey]: allClosed,
                  });
                }}
                className="px-2.5 py-1 text-[11px] font-semibold bg-slate-200 text-slate-700 rounded-md hover:bg-slate-300 cursor-pointer"
              >
                Close Day
              </button>
            </div>
          </div>

          {/* Day Selector Tabs */}
          <div className="grid grid-cols-7 gap-1.5">
            {DAYS_OF_WEEK_META.map((d) => {
              const isSelected = d.key === selectedDayKey;
              const isSignature = d.key === activeOffer.signatureDayKey;
              const openCount = (activeOffer.weeklyBlocksByDay[d.key] || []).filter(
                (b) => b.status === 'open'
              ).length;

              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setSelectedDayKey(d.key)}
                  className={`py-2 px-1.5 rounded-lg border text-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : isSignature
                        ? 'bg-rose-50 text-rose-900 border-rose-300'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div className="text-xs font-bold">{d.shortLabel}</div>
                  <div
                    className={`text-[10px] font-mono ${
                      isSelected ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  >
                    {openCount}/4 open
                  </div>
                </button>
              );
            })}
          </div>

          {/* 4 Training Blocks Editor Rows for Selected Day */}
          <div className="space-y-2.5">
            {(activeOffer.weeklyBlocksByDay[selectedDayKey] || []).map((block) => (
              <div
                key={block.blockId}
                className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{block.blockLabel}</span>
                    <span className="text-[11px] font-mono text-slate-500">
                      ({block.blockWindow})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">{block.studioZone}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Start Time Picker */}
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-500">Start:</span>
                    <input
                      type="time"
                      disabled={!canModify}
                      value={block.startTime}
                      onChange={(e) =>
                        handleUpdateBlockField(selectedDayKey, block.blockId, {
                          startTime: e.target.value,
                        })
                      }
                      className="px-2 py-1 text-xs font-mono font-bold bg-slate-50 border border-slate-300 rounded-md"
                    />
                  </div>

                  {/* Block Status Radio Pills */}
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                    {(
                      [
                        { id: 'open', label: 'Open' },
                        { id: 'full', label: 'Booked/Full' },
                        { id: 'closed', label: 'Closed' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        disabled={!canModify}
                        onClick={() =>
                          handleUpdateBlockField(selectedDayKey, block.blockId, {
                            status: st.id,
                          })
                        }
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                          block.status === st.id
                            ? st.id === 'open'
                              ? 'bg-emerald-600 text-white'
                              : st.id === 'full'
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-800 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
