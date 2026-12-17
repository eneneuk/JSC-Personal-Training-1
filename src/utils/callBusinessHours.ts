export interface CallBusinessHoursConfig {
  acceptingCallsEnabled: boolean;
  scheduleMode: 'scheduled' | 'always_on' | 'always_off';
  weekdayEnabled: boolean;
  weekdayStart: string; // "HH:MM" 24h format, e.g. "05:00"
  weekdayEnd: string;   // "HH:MM" 24h format, e.g. "20:00"
  saturdayEnabled: boolean;
  saturdayStart: string; // e.g. "06:00"
  saturdayEnd: string;   // e.g. "14:00"
  sundayEnabled: boolean;
  sundayStart: string;   // e.g. "10:00"
  sundayEnd: string;     // e.g. "15:00"
  phoneNumberDisplay: string;
  phoneNumberDial: string;
}

export const CALL_BUSINESS_HOURS_STORAGE_KEY = 'collett_trainer_call_business_hours_v2';

export const DEFAULT_CALL_BUSINESS_HOURS: CallBusinessHoursConfig = {
  acceptingCallsEnabled: true,
  scheduleMode: 'always_on',
  weekdayEnabled: true,
  weekdayStart: '05:00',
  weekdayEnd: '20:00',
  saturdayEnabled: true,
  saturdayStart: '06:00',
  saturdayEnd: '14:00',
  sundayEnabled: true,
  sundayStart: '10:00',
  sundayEnd: '15:00',
  phoneNumberDisplay: '07338 875 237',
  phoneNumberDial: '07338875237',
};

export function loadCallBusinessHoursConfig(): CallBusinessHoursConfig {
  if (typeof window === 'undefined') {
    return DEFAULT_CALL_BUSINESS_HOURS;
  }
  try {
    const raw = window.localStorage.getItem(CALL_BUSINESS_HOURS_STORAGE_KEY);
    if (!raw) return DEFAULT_CALL_BUSINESS_HOURS;
    const parsed = JSON.parse(raw);
    const rawDisplay =
      typeof parsed.phoneNumberDisplay === 'string' ? parsed.phoneNumberDisplay.trim() : '';
    const rawDial =
      typeof parsed.phoneNumberDial === 'string' ? parsed.phoneNumberDial.trim() : '';
    return {
      acceptingCallsEnabled:
        typeof parsed.acceptingCallsEnabled === 'boolean'
          ? parsed.acceptingCallsEnabled
          : DEFAULT_CALL_BUSINESS_HOURS.acceptingCallsEnabled,
      scheduleMode:
        parsed.scheduleMode === 'scheduled' ||
        parsed.scheduleMode === 'always_on' ||
        parsed.scheduleMode === 'always_off'
          ? parsed.scheduleMode
          : DEFAULT_CALL_BUSINESS_HOURS.scheduleMode,
      weekdayEnabled:
        typeof parsed.weekdayEnabled === 'boolean'
          ? parsed.weekdayEnabled
          : DEFAULT_CALL_BUSINESS_HOURS.weekdayEnabled,
      weekdayStart:
        typeof parsed.weekdayStart === 'string' && /^\d{2}:\d{2}$/.test(parsed.weekdayStart)
          ? parsed.weekdayStart
          : DEFAULT_CALL_BUSINESS_HOURS.weekdayStart,
      weekdayEnd:
        typeof parsed.weekdayEnd === 'string' && /^\d{2}:\d{2}$/.test(parsed.weekdayEnd)
          ? parsed.weekdayEnd
          : DEFAULT_CALL_BUSINESS_HOURS.weekdayEnd,
      saturdayEnabled:
        typeof parsed.saturdayEnabled === 'boolean'
          ? parsed.saturdayEnabled
          : DEFAULT_CALL_BUSINESS_HOURS.saturdayEnabled,
      saturdayStart:
        typeof parsed.saturdayStart === 'string' && /^\d{2}:\d{2}$/.test(parsed.saturdayStart)
          ? parsed.saturdayStart
          : DEFAULT_CALL_BUSINESS_HOURS.saturdayStart,
      saturdayEnd:
        typeof parsed.saturdayEnd === 'string' && /^\d{2}:\d{2}$/.test(parsed.saturdayEnd)
          ? parsed.saturdayEnd
          : DEFAULT_CALL_BUSINESS_HOURS.saturdayEnd,
      sundayEnabled:
        typeof parsed.sundayEnabled === 'boolean'
          ? parsed.sundayEnabled
          : DEFAULT_CALL_BUSINESS_HOURS.sundayEnabled,
      sundayStart:
        typeof parsed.sundayStart === 'string' && /^\d{2}:\d{2}$/.test(parsed.sundayStart)
          ? parsed.sundayStart
          : DEFAULT_CALL_BUSINESS_HOURS.sundayStart,
      sundayEnd:
        typeof parsed.sundayEnd === 'string' && /^\d{2}:\d{2}$/.test(parsed.sundayEnd)
          ? parsed.sundayEnd
          : DEFAULT_CALL_BUSINESS_HOURS.sundayEnd,
      phoneNumberDisplay:
        rawDisplay && rawDisplay !== '07770 777 777' && rawDisplay !== '07425 252 351'
          ? rawDisplay
          : DEFAULT_CALL_BUSINESS_HOURS.phoneNumberDisplay,
      phoneNumberDial:
        rawDial && rawDial !== '07770777777' && rawDial !== '07425252351'
          ? rawDial
          : DEFAULT_CALL_BUSINESS_HOURS.phoneNumberDial,
    };
  } catch {
    return DEFAULT_CALL_BUSINESS_HOURS;
  }
}

export function saveCallBusinessHoursConfig(config: CallBusinessHoursConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CALL_BUSINESS_HOURS_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

function parseTimeToMinutes(time24: string): number {
  const [hh, mm] = time24.split(':').map((n) => parseInt(n, 10));
  const h = Number.isFinite(hh) ? hh : 0;
  const m = Number.isFinite(mm) ? mm : 0;
  return h * 60 + m;
}

export function formatTime12Hour(time24: string): string {
  const [hh, mm] = time24.split(':').map((n) => parseInt(n, 10));
  if (!Number.isFinite(hh)) return time24;
  const m = Number.isFinite(mm) ? mm : 0;
  const suffix = hh >= 12 ? 'pm' : 'am';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  if (m === 0) {
    return `${hour12}${suffix}`;
  }
  return `${hour12}:${String(m).padStart(2, '0')}${suffix}`;
}

export interface CallBusinessHoursEvaluation {
  isOpen: boolean;
  statusHeadline: string;
  statusDetail: string;
  currentTimeLabel: string;
  currentDayLabel: string;
  todayWindowLabel: string;
  weekdaySummaryLabel: string;
  saturdaySummaryLabel: string;
  sundaySummaryLabel: string;
}

export function evaluateCallBusinessHours(
  config: CallBusinessHoursConfig,
  now: Date = new Date()
): CallBusinessHoursEvaluation {
  const dayOfWeek = now.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const currentDayLabel = dayNames[dayOfWeek] || 'Today';
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const currentTimeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  const weekdaySummaryLabel = config.weekdayEnabled
    ? `${formatTime12Hour(config.weekdayStart)} to ${formatTime12Hour(config.weekdayEnd)}`
    : 'Closed';
  const saturdaySummaryLabel = config.saturdayEnabled
    ? `${formatTime12Hour(config.saturdayStart)} to ${formatTime12Hour(config.saturdayEnd)}`
    : 'Closed';
  const sundaySummaryLabel = config.sundayEnabled
    ? `${formatTime12Hour(config.sundayStart)} to ${formatTime12Hour(config.sundayEnd)}`
    : 'Closed';

  let todayEnabled = false;
  let todayStart = '09:00';
  let todayEnd = '17:00';

  if (dayOfWeek >= 1 && dayOfWeek <= 5) {
    todayEnabled = config.weekdayEnabled;
    todayStart = config.weekdayStart;
    todayEnd = config.weekdayEnd;
  } else if (dayOfWeek === 6) {
    todayEnabled = config.saturdayEnabled;
    todayStart = config.saturdayStart;
    todayEnd = config.saturdayEnd;
  } else {
    todayEnabled = config.sundayEnabled;
    todayStart = config.sundayStart;
    todayEnd = config.sundayEnd;
  }

  const todayWindowLabel = todayEnabled
    ? `${formatTime12Hour(todayStart)} – ${formatTime12Hour(todayEnd)} (${todayStart}–${todayEnd})`
    : 'Closed Today';

  if (!config.acceptingCallsEnabled || config.scheduleMode === 'always_off') {
    return {
      isOpen: false,
      statusHeadline: 'Call Me Now Switched Off',
      statusDetail: 'Phone line is currently switched off in the Trainer Admin Panel.',
      currentTimeLabel,
      currentDayLabel,
      todayWindowLabel,
      weekdaySummaryLabel,
      saturdaySummaryLabel,
      sundaySummaryLabel,
    };
  }

  if (config.scheduleMode === 'always_on') {
    return {
      isOpen: true,
      statusHeadline: 'Open for Calls Now',
      statusDetail: `Trainer phone line is active (${todayWindowLabel}).`,
      currentTimeLabel,
      currentDayLabel,
      todayWindowLabel,
      weekdaySummaryLabel,
      saturdaySummaryLabel,
      sundaySummaryLabel,
    };
  }

  if (!todayEnabled) {
    return {
      isOpen: false,
      statusHeadline: 'Outside Call Business Hours',
      statusDetail: `No calls taken on ${currentDayLabel}s per Trainer Admin business hours.`,
      currentTimeLabel,
      currentDayLabel,
      todayWindowLabel,
      weekdaySummaryLabel,
      saturdaySummaryLabel,
      sundaySummaryLabel,
    };
  }

  const startMins = parseTimeToMinutes(todayStart);
  const endMins = parseTimeToMinutes(todayEnd);
  const isWithinWindow = currentMinutes >= startMins && currentMinutes < endMins;

  if (isWithinWindow) {
    return {
      isOpen: true,
      statusHeadline: 'Within Business Hours · Taking Calls Now',
      statusDetail: `Open today (${currentDayLabel}) from ${formatTime12Hour(
        todayStart
      )} to ${formatTime12Hour(todayEnd)}.`,
      currentTimeLabel,
      currentDayLabel,
      todayWindowLabel,
      weekdaySummaryLabel,
      saturdaySummaryLabel,
      sundaySummaryLabel,
    };
  }

  return {
    isOpen: false,
    statusHeadline: 'Outside Business Hours · Call Button Switched Off',
    statusDetail: `Current time (${currentTimeLabel}) is outside ${currentDayLabel} call hours (${formatTime12Hour(
      todayStart
    )} to ${formatTime12Hour(todayEnd)}).`,
    currentTimeLabel,
    currentDayLabel,
    todayWindowLabel,
    weekdaySummaryLabel,
    saturdaySummaryLabel,
    sundaySummaryLabel,
  };
}
