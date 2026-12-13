import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { Booking, DiarySlot } from '../types';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  subscribeAccessToken,
} from '../firebase';
import { formatDateTimeDdMmYyyy, formatDateWithWeekdayDdMmYyyy } from '../utils/dateFormat';

interface GoogleCalendarSyncPanelProps {
  currentUser: User | null;
  bookings: Booking[];
  slots: DiarySlot[];
  externalSyncRequestBookingId?: string | null;
  onClearExternalSyncRequest?: () => void;
  defaultLoginHint?: string;
}

interface GoogleCalendarEventItem {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: {
    dateTime?: string;
    date?: string;
  };
  end?: {
    dateTime?: string;
    date?: string;
  };
  extendedProperties?: {
    private?: {
      collettBookingId?: string;
      collettSlotId?: string;
    };
  };
}

interface EnrichedBookingSession {
  booking: Booking;
  slot?: DiarySlot;
  title: string;
  dateIso: string;
  startTime: string;
  endTime: string;
  location: string;
  trainerName: string;
  startIsoDateTime: string;
  endIsoDateTime: string;
  syncedEvent?: GoogleCalendarEventItem;
}

type PendingConfirmationAction =
  | {
      type: 'sync_single';
      session: EnrichedBookingSession;
    }
  | {
      type: 'sync_bulk';
      sessions: EnrichedBookingSession[];
    }
  | {
      type: 'delete_single';
      session: EnrichedBookingSession;
      calendarEventId: string;
    };

function computeEndTimeFromStart(startTime: string, fallbackDurationMins = 60): string {
  const parts = startTime.split(':').map((n) => parseInt(n, 10));
  const hours = Number.isFinite(parts[0]) ? parts[0] : 9;
  const mins = Number.isFinite(parts[1]) ? parts[1] : 0;
  const totalMins = hours * 60 + mins + fallbackDurationMins;
  const endHours = Math.floor(totalMins / 60) % 24;
  const endMins = totalMins % 60;
  return `${String(endHours).padStart(2, '0')}:${String(endMins).padStart(2, '0')}`;
}

function buildLocalDateTimeIso(dateIso: string, timeHHMM: string): string {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateIso)
    ? dateIso
    : new Date().toISOString().slice(0, 10);
  const cleanTime = /^\d{2}:\d{2}$/.test(timeHHMM) ? timeHHMM : '09:00';
  const localDate = new Date(`${cleanDate}T${cleanTime}:00`);
  if (Number.isNaN(localDate.getTime())) {
    return `${cleanDate}T${cleanTime}:00Z`;
  }
  return localDate.toISOString();
}

function formatReadableDate(dateIso: string): string {
  return formatDateWithWeekdayDdMmYyyy(dateIso);
}

export interface OneClickCalendarSessionInput {
  bookingId?: string;
  slotId?: string;
  title: string;
  dateIso: string;
  startTime: string;
  durationMinutes?: number;
  location?: string;
  description?: string;
}

export interface OneClickCalendarSyncResult {
  syncedCount: number;
  htmlLink?: string;
  eventIds: string[];
}

export async function syncSessionsToGoogleCalendarOneClick(
  sessions: OneClickCalendarSessionInput[]
): Promise<OneClickCalendarSyncResult> {
  if (!sessions.length) {
    throw new Error('No session selected to sync.');
  }

  let activeToken = await getAccessToken();
  if (!activeToken) {
    const signInResult = await googleSignIn();
    activeToken = signInResult?.accessToken || null;
  }

  if (!activeToken) {
    throw new Error('Google Calendar authorization was not completed.');
  }

  const userTimeZone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London';

  const postSessionEvent = async (
    session: OneClickCalendarSessionInput,
    bearerToken: string
  ) => {
    const endTime = computeEndTimeFromStart(
      session.startTime,
      session.durationMinutes || 60
    );
    const startIsoDateTime = buildLocalDateTimeIso(
      session.dateIso,
      session.startTime
    );
    const endIsoDateTime = buildLocalDateTimeIso(session.dateIso, endTime);

    const summary = session.title.startsWith('Collett PT:')
      ? session.title
      : `Collett PT: ${session.title}`;

    const eventBody = {
      summary,
      location:
        session.location || 'JSC PT & Performance Studio, Raunds NN9',
      description:
        session.description ||
        [
          'JSC PT & Performance Session',
          'Coach: Jake Collett',
          `Date: ${formatReadableDate(session.dateIso)} at ${session.startTime}`,
          session.bookingId ? `Booking Ref: ${session.bookingId}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      start: {
        dateTime: startIsoDateTime,
        timeZone: userTimeZone,
      },
      end: {
        dateTime: endIsoDateTime,
        timeZone: userTimeZone,
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'popup', minutes: 120 },
          { method: 'popup', minutes: 30 },
        ],
      },
      extendedProperties: {
        private: {
          collettBookingId: session.bookingId || `manual_${Date.now()}`,
          collettSlotId: session.slotId || '',
        },
      },
    };

    return fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(eventBody),
      }
    );
  };

  const eventIds: string[] = [];
  let firstHtmlLink: string | undefined;

  for (const session of sessions) {
    let res = await postSessionEvent(session, activeToken);
    if (res.status === 401 || res.status === 403) {
      const refreshed = await googleSignIn();
      if (!refreshed?.accessToken) {
        throw new Error(
          'Your Google Calendar session expired. Please authorize Google Calendar access.'
        );
      }
      activeToken = refreshed.accessToken;
      res = await postSessionEvent(session, activeToken);
    }

    if (!res.ok) {
      throw new Error('Could not create event in your Google Calendar.');
    }

    const created: GoogleCalendarEventItem = await res.json();
    if (created.id) {
      eventIds.push(created.id);
    }
    if (!firstHtmlLink && created.htmlLink) {
      firstHtmlLink = created.htmlLink;
    }
  }

  return {
    syncedCount: eventIds.length || sessions.length,
    htmlLink: firstHtmlLink,
    eventIds,
  };
}

export const GoogleCalendarSyncPanel: React.FC<GoogleCalendarSyncPanelProps> = ({
  currentUser,
  bookings,
  slots,
  externalSyncRequestBookingId,
  onClearExternalSyncRequest,
  defaultLoginHint,
}) => {
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [isLoadingEvents, setIsLoadingEvents] = useState<boolean>(false);
  const [isMutatingCalendar, setIsMutatingCalendar] = useState<boolean>(false);
  const [calendarEvents, setCalendarEvents] = useState<GoogleCalendarEventItem[]>([]);
  const [statusNotice, setStatusNotice] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmationAction | null>(null);

  // Initialize auth and subscribe to in-memory access token changes
  useEffect(() => {
    const unsubAuth = initAuth(
      (_user, accessToken) => {
        setToken(accessToken);
        setNeedsAuth(false);
      },
      () => {
        setToken(null);
        setNeedsAuth(true);
      }
    );

    const unsubToken = subscribeAccessToken((nextToken) => {
      setToken(nextToken);
      setNeedsAuth(!nextToken);
    });

    return () => {
      unsubAuth();
      unsubToken();
    };
  }, []);

  // Fetch upcoming events from the user's primary Google Calendar
  const fetchPrimaryCalendarEvents = useCallback(
    async (overrideToken?: string | null) => {
      const activeToken = overrideToken || (await getAccessToken());
      if (!activeToken) {
        setNeedsAuth(true);
        return;
      }

      setIsLoadingEvents(true);
      try {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const params = new URLSearchParams({
          timeMin: sevenDaysAgo.toISOString(),
          singleEvents: 'true',
          orderBy: 'startTime',
          maxResults: '40',
        });

        const res = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${activeToken}`,
            },
          }
        );

        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          setToken(null);
          return;
        }

        if (!res.ok) {
          throw new Error('Unable to load events from Google Calendar.');
        }

        const data = await res.json();
        const items: GoogleCalendarEventItem[] = Array.isArray(data.items)
          ? data.items
          : [];
        setCalendarEvents(items);
      } catch (err) {
        setStatusNotice({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Could not load Google Calendar events.',
        });
      } finally {
        setIsLoadingEvents(false);
      }
    },
    []
  );

  useEffect(() => {
    if (token && !needsAuth) {
      void fetchPrimaryCalendarEvents(token);
    }
  }, [token, needsAuth, fetchPrimaryCalendarEvents]);

  const handleGoogleCalendarLogin = async () => {
    setIsLoggingIn(true);
    setStatusNotice(null);
    try {
      const result = await googleSignIn(
        defaultLoginHint ? { loginHint: defaultLoginHint } : undefined
      );
      if (result?.accessToken) {
        setToken(result.accessToken);
        setNeedsAuth(false);
        setStatusNotice({
          type: 'success',
          text: 'Connected to Google Calendar! You can now sync your booked sessions.',
        });
        await fetchPrimaryCalendarEvents(result.accessToken);
      }
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Google Calendar sign-in was cancelled or failed.',
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Determine the user's confirmed bookings (or show sample confirmed bookings if they haven't booked one under their UID yet)
  const userBookings = useMemo(() => {
    const confirmed = bookings.filter((b) => b.status === 'confirmed');
    if (currentUser) {
      const mine = confirmed.filter((b) => b.userId === currentUser.uid);
      if (mine.length > 0) return mine;
    }
    return confirmed.slice(0, 6);
  }, [bookings, currentUser]);

  // Enrich each booking with slot times, trainer, location, and matched Google Calendar event
  const enrichedSessions = useMemo<EnrichedBookingSession[]>(() => {
    return userBookings.map((booking) => {
      const slot = slots.find((s) => s.id === booking.slotId);
      const startTime = booking.startTime || slot?.startTime || '09:00';
      const endTime = computeEndTimeFromStart(startTime, slot?.durationMinutes || 60);
      const location = slot?.location || 'JSC PT & Performance Studio, Raunds NN9';
      const trainerName = 'Jake Collett';
      const title = `Collett PT: ${booking.offerTitle}`;

      const startIsoDateTime = buildLocalDateTimeIso(booking.dateIso, startTime);
      const endIsoDateTime = buildLocalDateTimeIso(booking.dateIso, endTime);

      const syncedEvent = calendarEvents.find((ev) => {
        if (ev.extendedProperties?.private?.collettBookingId === booking.id) {
          return true;
        }
        const summaryMatch =
          ev.summary &&
          (ev.summary.toLowerCase().includes(booking.offerTitle.toLowerCase()) ||
            ev.summary.toLowerCase().includes('collett pt'));
        const dateMatch =
          ev.start?.dateTime?.startsWith(booking.dateIso) ||
          ev.start?.date === booking.dateIso;
        return Boolean(summaryMatch && dateMatch);
      });

      return {
        booking,
        slot,
        title,
        dateIso: booking.dateIso,
        startTime,
        endTime,
        location,
        trainerName,
        startIsoDateTime,
        endIsoDateTime,
        syncedEvent,
      };
    });
  }, [userBookings, slots, calendarEvents]);

  const unsyncedSessions = useMemo(
    () => enrichedSessions.filter((s) => !s.syncedEvent),
    [enrichedSessions]
  );

  // Handle external sync button clicks from the main Diary Bookings cards
  useEffect(() => {
    if (!externalSyncRequestBookingId) return;
    const targetSession = enrichedSessions.find(
      (s) => s.booking.id === externalSyncRequestBookingId
    );
    if (targetSession) {
      setPendingConfirmation({
        type: 'sync_single',
        session: targetSession,
      });
    }
    onClearExternalSyncRequest?.();
  }, [externalSyncRequestBookingId, enrichedSessions, onClearExternalSyncRequest]);

  // Execute confirmed Google Calendar mutation (Create single, Create bulk, or Delete single)
  const handleExecuteConfirmedAction = async () => {
    if (!pendingConfirmation) return;

    let activeToken = token || (await getAccessToken());
    if (!activeToken) {
      try {
        setIsLoggingIn(true);
        const signInResult = await googleSignIn(
          defaultLoginHint ? { loginHint: defaultLoginHint } : undefined
        );
        activeToken = signInResult?.accessToken || null;
        if (activeToken) {
          setToken(activeToken);
          setNeedsAuth(false);
        }
      } catch {
        setNeedsAuth(true);
        setPendingConfirmation(null);
        setIsLoggingIn(false);
        return;
      } finally {
        setIsLoggingIn(false);
      }
    }

    if (!activeToken) {
      setNeedsAuth(true);
      setPendingConfirmation(null);
      return;
    }

    setIsMutatingCalendar(true);
    setStatusNotice(null);

    try {
      const userTimeZone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London';

      if (pendingConfirmation.type === 'sync_single') {
        const s = pendingConfirmation.session;
        const eventBody = {
          summary: s.title,
          location: s.location,
          description: [
            `JSC PT & Performance Session (${s.booking.bookingType.toUpperCase()})`,
            `Coach: ${s.trainerName}`,
            `Member: ${s.booking.userName}`,
            `Training Partner: ${s.booking.partnerName || 'Solo / Squad Session'}`,
            `Spots Booked: ${s.booking.spotsBooked}`,
            `Booking Ref: ${s.booking.paymentRef}`,
          ].join('\n'),
          start: {
            dateTime: s.startIsoDateTime,
            timeZone: userTimeZone,
          },
          end: {
            dateTime: s.endIsoDateTime,
            timeZone: userTimeZone,
          },
          extendedProperties: {
            private: {
              collettBookingId: s.booking.id,
              collettSlotId: s.booking.slotId,
            },
          },
        };

        const res = await fetch(
          'https://www.googleapis.com/calendar/v3/calendars/primary/events',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${activeToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(eventBody),
          }
        );

        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          setToken(null);
          throw new Error('Google Calendar session expired. Please sign in again.');
        }

        if (!res.ok) {
          throw new Error('Failed to create event in Google Calendar.');
        }

        const createdEvent: GoogleCalendarEventItem = await res.json();
        setCalendarEvents((prev) => [...prev, createdEvent]);
        setStatusNotice({
          type: 'success',
          text: `Synced "${s.booking.offerTitle}" (${formatReadableDate(s.dateIso)} at ${s.startTime}) to your Google Calendar!`,
        });
      } else if (pendingConfirmation.type === 'sync_bulk') {
        const sessionsToSync = pendingConfirmation.sessions;
        const newlyCreated: GoogleCalendarEventItem[] = [];

        for (const s of sessionsToSync) {
          const eventBody = {
            summary: s.title,
            location: s.location,
            description: [
              `JSC PT & Performance Session (${s.booking.bookingType.toUpperCase()})`,
              `Coach: ${s.trainerName}`,
              `Member: ${s.booking.userName}`,
              `Training Partner: ${s.booking.partnerName || 'Solo / Squad Session'}`,
              `Spots Booked: ${s.booking.spotsBooked}`,
              `Booking Ref: ${s.booking.paymentRef}`,
            ].join('\n'),
            start: {
              dateTime: s.startIsoDateTime,
              timeZone: userTimeZone,
            },
            end: {
              dateTime: s.endIsoDateTime,
              timeZone: userTimeZone,
            },
            extendedProperties: {
              private: {
                collettBookingId: s.booking.id,
                collettSlotId: s.booking.slotId,
              },
            },
          };

          const res = await fetch(
            'https://www.googleapis.com/calendar/v3/calendars/primary/events',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${activeToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(eventBody),
            }
          );

          if (res.ok) {
            const created: GoogleCalendarEventItem = await res.json();
            newlyCreated.push(created);
          }
        }

        setCalendarEvents((prev) => [...prev, ...newlyCreated]);
        setStatusNotice({
          type: 'success',
          text: `Synced ${newlyCreated.length} JSC PT & Performance session(s) directly to your Google Calendar!`,
        });
      } else if (pendingConfirmation.type === 'delete_single') {
        const { session, calendarEventId } = pendingConfirmation;
        const res = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(
            calendarEventId
          )}`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${activeToken}`,
            },
          }
        );

        if (res.status === 401 || res.status === 403) {
          setNeedsAuth(true);
          setToken(null);
          throw new Error('Google Calendar session expired. Please sign in again.');
        }

        if (!res.ok && res.status !== 204 && res.status !== 410) {
          throw new Error('Failed to remove event from Google Calendar.');
        }

        setCalendarEvents((prev) => prev.filter((ev) => ev.id !== calendarEventId));
        setStatusNotice({
          type: 'info',
          text: `Removed "${session.booking.offerTitle}" (${formatReadableDate(
            session.dateIso
          )}) from your Google Calendar.`,
        });
      }
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'An error occurred while communicating with Google Calendar.',
      });
    } finally {
      setIsMutatingCalendar(false);
      setPendingConfirmation(null);
    }
  };

  return (
    <div
      id="google-calendar-sync-hub"
      className="mt-8 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-blue-50/40 p-5 sm:p-6 shadow-xs"
    >
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-600/10 border border-blue-500/20 text-blue-700 text-[11px] font-extrabold uppercase tracking-wider">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              Google Calendar Sync Integration
            </span>
            {!needsAuth && token ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Google Calendar Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                Sign in with Google to Enable 1-Click Calendar Sync
              </span>
            )}
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
            Sync Your Booked Collett PT Sessions to Google Calendar
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            Add your confirmed strength, duo, nutrition group, and running club sessions directly
            into your personal Google Calendar with trainer details, studio location, and start/end
            times.
          </p>
        </div>

        {/* Right Controls: Official Sign in with Google button OR Bulk Sync + Refresh */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {needsAuth || !token ? (
            <button
              type="button"
              disabled={isLoggingIn}
              onClick={() => void handleGoogleCalendarLogin()}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-state"></div>
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    xmlnsXlink="http://www.w3.org/1999/xlink"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    ></path>
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    ></path>
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    ></path>
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    ></path>
                    <path fill="none" d="M0 0h48v48H0z"></path>
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn ? 'Connecting Google Calendar...' : 'Sign in with Google'}
                </span>
                <span style={{ display: 'none' }}>Sign in with Google</span>
              </div>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isLoadingEvents || isMutatingCalendar}
                onClick={() => void fetchPrimaryCalendarEvents(token)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingEvents ? 'animate-spin text-blue-600' : ''}`}
                />
                <span>Refresh Calendar</span>
              </button>

              {unsyncedSessions.length > 0 && (
                <button
                  type="button"
                  disabled={isMutatingCalendar}
                  onClick={() =>
                    setPendingConfirmation({
                      type: 'sync_bulk',
                      sessions: unsyncedSessions,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    Sync All Unsynced Sessions ({unsyncedSessions.length})
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Status Notice Banner */}
      {statusNotice && (
        <div
          className={`mt-4 px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            statusNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : statusNotice.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Booked Sessions Grid with Individual Google Calendar Sync Actions */}
      <div className="mt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
            {currentUser &&
            bookings.some((b) => b.userId === currentUser.uid && b.status === 'confirmed')
              ? `Your Confirmed Collett PT Sessions (${enrichedSessions.length})`
              : `Upcoming Club Sessions Ready for Calendar Sync (${enrichedSessions.length})`}
          </div>
          <div className="text-[11px] text-slate-500">
            Every calendar update asks for your confirmation before adding or removing events
          </div>
        </div>

        {enrichedSessions.length === 0 ? (
          <div className="p-6 rounded-xl border border-slate-200 bg-white text-center text-xs text-slate-500">
            No confirmed sessions found yet. Book any session slot in the Diary above to sync it to
            your Google Calendar.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {enrichedSessions.map((session) => {
              const isSynced = Boolean(session.syncedEvent);
              return (
                <div
                  key={session.booking.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                    isSynced
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-white border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${
                          isSynced
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isSynced ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" />
                            Synced to Calendar
                          </>
                        ) : (
                          'Ready to Sync'
                        )}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {session.booking.bookingType.toUpperCase()} · {session.booking.spotsBooked}{' '}
                        spot{session.booking.spotsBooked > 1 ? 's' : ''}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">
                        {session.booking.offerTitle}
                      </h4>
                      <div className="mt-1 space-y-1 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5 font-mono text-slate-800 font-semibold">
                          <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>
                            {formatReadableDate(session.dateIso)} · {session.startTime}–
                            {session.endTime}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          <span className="truncate">{session.location}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>
                            {session.trainerName} · Partner: {session.booking.partnerName}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Action Buttons */}
                  <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                    {isSynced && session.syncedEvent ? (
                      <>
                        {session.syncedEvent.htmlLink ? (
                          <a
                            href={session.syncedEvent.htmlLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
                          >
                            <span>Open in Google Calendar</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700">
                            On Primary Calendar
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={isMutatingCalendar}
                          onClick={() =>
                            setPendingConfirmation({
                              type: 'delete_single',
                              session,
                              calendarEventId: session.syncedEvent!.id,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isMutatingCalendar}
                        onClick={() =>
                          setPendingConfirmation({
                            type: 'sync_single',
                            session,
                          })
                        }
                        className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Sync Session to Google Calendar</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upcoming Personal Google Calendar Events Preview (When Connected) */}
      {!needsAuth && token && calendarEvents.length > 0 && (
        <div className="mt-6 pt-5 border-t border-slate-200">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>Your Upcoming Google Calendar Schedule ({calendarEvents.length} Events)</span>
            </h4>
            <span className="text-[11px] text-slate-500">
              Live from your primary Google Calendar
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {calendarEvents.slice(0, 8).map((ev) => {
              const rawStart = ev.start?.dateTime || ev.start?.date || '';
              const formattedStart = rawStart
                ? ev.start?.dateTime
                  ? formatDateTimeDdMmYyyy(rawStart)
                  : formatDateWithWeekdayDdMmYyyy(rawStart)
                : 'Scheduled';
              const isCollettEvent =
                Boolean(ev.extendedProperties?.private?.collettBookingId) ||
                Boolean(ev.summary?.toLowerCase().includes('collett pt'));

              return (
                <div
                  key={ev.id}
                  className={`p-3 rounded-lg border text-xs ${
                    isCollettEvent
                      ? 'bg-blue-50/70 border-blue-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-mono text-[10px] font-bold text-slate-500">
                      {formattedStart}
                    </span>
                    {isCollettEvent && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-extrabold uppercase">
                        Collett PT
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-slate-900 truncate mt-1">
                    {ev.summary || 'Busy / Calendar Event'}
                  </div>
                  {ev.location && (
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {ev.location}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mandatory User Confirmation Dialog Before Creating or Deleting Google Calendar Events */}
      {pendingConfirmation && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gcal-confirm-modal-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    pendingConfirmation.type === 'delete_single'
                      ? 'bg-rose-100 text-rose-600'
                      : 'bg-blue-100 text-blue-600'
                  }`}
                >
                  {pendingConfirmation.type === 'delete_single' ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <Calendar className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3
                    id="gcal-confirm-modal-title"
                    className="text-base font-extrabold text-slate-900"
                  >
                    {pendingConfirmation.type === 'sync_single' &&
                      'Confirm Adding Session to Google Calendar'}
                    {pendingConfirmation.type === 'sync_bulk' &&
                      `Confirm Adding ${pendingConfirmation.sessions.length} Sessions to Google Calendar`}
                    {pendingConfirmation.type === 'delete_single' &&
                      'Confirm Removing Event from Google Calendar'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Please review and confirm this change to your personal Google Calendar
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isMutatingCalendar}
                onClick={() => setPendingConfirmation(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingConfirmation.type === 'sync_single' && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                <div className="font-extrabold text-slate-900 text-sm">
                  {pendingConfirmation.session.title}
                </div>
                <div className="font-mono text-slate-700">
                  Date &amp; Time: {formatReadableDate(pendingConfirmation.session.dateIso)} ·{' '}
                  {pendingConfirmation.session.startTime}–{pendingConfirmation.session.endTime}
                </div>
                <div className="text-slate-600">
                  Location: {pendingConfirmation.session.location}
                </div>
                <div className="text-slate-600">
                  Coach: {pendingConfirmation.session.trainerName} · Partner:{' '}
                  {pendingConfirmation.session.booking.partnerName}
                </div>
              </div>
            )}

            {pendingConfirmation.type === 'sync_bulk' && (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                <p className="text-xs text-slate-600">
                  The following{' '}
                  <strong className="text-slate-900">
                    {pendingConfirmation.sessions.length} booked session(s)
                  </strong>{' '}
                  will be created on your primary Google Calendar:
                </p>
                {pendingConfirmation.sessions.map((s) => (
                  <div
                    key={s.booking.id}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                  >
                    <div className="font-bold text-slate-900">{s.title}</div>
                    <div className="font-mono text-[11px] text-slate-600">
                      {formatReadableDate(s.dateIso)} · {s.startTime}–{s.endTime} · {s.location}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pendingConfirmation.type === 'delete_single' && (
              <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1.5 text-xs">
                <p className="text-rose-900 font-semibold">
                  Are you sure you want to delete this synced session from your personal Google
                  Calendar?
                </p>
                <div className="font-bold text-slate-900">
                  {pendingConfirmation.session.title}
                </div>
                <div className="font-mono text-slate-700">
                  {formatReadableDate(pendingConfirmation.session.dateIso)} ·{' '}
                  {pendingConfirmation.session.startTime}–{pendingConfirmation.session.endTime}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isMutatingCalendar}
                onClick={() => setPendingConfirmation(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMutatingCalendar}
                onClick={() => void handleExecuteConfirmedAction()}
                className={`px-4 py-2 rounded-xl text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  pendingConfirmation.type === 'delete_single'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isMutatingCalendar ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Updating Google Calendar...</span>
                  </>
                ) : pendingConfirmation.type === 'delete_single' ? (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm &amp; Delete Event</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm &amp; Add to Google Calendar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
