import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import {
  DEFAULT_SYSTEM_EMAIL_SENDER,
  escapeHtml,
  isServerEmailConfigured,
  sendSystemEmail,
} from './authSystem';

export interface ScheduledAppointmentReminder {
  id: string;
  bookingId: string;
  bookingReference: string;
  clientName: string;
  clientEmail: string;
  sessionTitle: string;
  sessionStartIso: string;
  displayDateTime: string;
  location: string;
  status: 'scheduled' | 'cancelled';
  sent24hAtIso: string | null;
  sent2hAtIso: string | null;
  lastManualSentAtIso: string | null;
  lastError: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AppointmentReminderStore {
  enabled24h: boolean;
  enabled2h: boolean;
  lastTickAtIso: string | null;
  totalAutomatedSent: number;
  reminders: ScheduledAppointmentReminder[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const REMINDERS_STORE_PATH = path.resolve(DATA_DIR, 'appointment-reminders.json');
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STUDIO_DEFAULT_LOCATION = '10 Park Road, Raunds, Northamptonshire NN9 6JL';
const COACH_PHONE_DISPLAY = '07338 875 237';

let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let isProcessingReminders = false;

function defaultStore(): AppointmentReminderStore {
  return {
    enabled24h: true,
    enabled2h: true,
    lastTickAtIso: null,
    totalAutomatedSent: 0,
    reminders: [],
  };
}

function loadReminderStore(): AppointmentReminderStore {
  try {
    if (!fs.existsSync(REMINDERS_STORE_PATH)) {
      return defaultStore();
    }
    const raw = fs.readFileSync(REMINDERS_STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppointmentReminderStore>;
    return {
      enabled24h: typeof parsed.enabled24h === 'boolean' ? parsed.enabled24h : true,
      enabled2h: typeof parsed.enabled2h === 'boolean' ? parsed.enabled2h : true,
      lastTickAtIso: typeof parsed.lastTickAtIso === 'string' ? parsed.lastTickAtIso : null,
      totalAutomatedSent:
        typeof parsed.totalAutomatedSent === 'number' && Number.isFinite(parsed.totalAutomatedSent)
          ? parsed.totalAutomatedSent
          : 0,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
    };
  } catch {
    return defaultStore();
  }
}

function saveReminderStore(store: AppointmentReminderStore): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    // Prune very old completed/cancelled entries (> 30 days past session start) to keep file compact
    const cutoffMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const pruned = store.reminders
      .filter((r) => {
        const ts = Date.parse(r.sessionStartIso);
        return !Number.isFinite(ts) || ts >= cutoffMs;
      })
      .slice(0, 500);
    const payload: AppointmentReminderStore = {
      ...store,
      reminders: pruned,
    };
    fs.writeFileSync(REMINDERS_STORE_PATH, JSON.stringify(payload, null, 2), 'utf-8');
  } catch (err) {
    console.error('[Appointment Reminders] Failed to persist store:', err);
  }
}

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw || '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Parses either an explicit YYYY-MM-DD + HH:MM pair or human-readable date strings
 * such as "Monday 21-12-2026 at 09:00" / "2026-12-21 09:00" into an ISO timestamp.
 */
export function parseSessionDateTimeToIso(
  dateIsoOrLabel: string,
  explicitStartTime?: string
): { iso: string; display: string } | null {
  const raw = String(dateIsoOrLabel || '').trim();
  const timeOverride = String(explicitStartTime || '').trim();

  // Case 1: Explicit YYYY-MM-DD + HH:MM
  const isoDateMatch = /(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  const dmyDateMatch = /(\d{2})[-/](\d{2})[-/](\d{4})/.exec(raw);
  const timeMatch = /(\d{1,2}):(\d{2})/.exec(timeOverride || raw);

  let year: number | null = null;
  let month: number | null = null;
  let day: number | null = null;

  if (isoDateMatch) {
    year = Number(isoDateMatch[1]);
    month = Number(isoDateMatch[2]);
    day = Number(isoDateMatch[3]);
  } else if (dmyDateMatch) {
    day = Number(dmyDateMatch[1]);
    month = Number(dmyDateMatch[2]);
    year = Number(dmyDateMatch[3]);
  }

  if (year && month && day) {
    const hour = timeMatch ? Math.min(23, Math.max(0, Number(timeMatch[1]))) : 9;
    const minute = timeMatch ? Math.min(59, Math.max(0, Number(timeMatch[2]))) : 0;
    const dt = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
    if (Number.isFinite(dt.getTime())) {
      const dd = String(day).padStart(2, '0');
      const mm = String(month).padStart(2, '0');
      const hh = String(hour).padStart(2, '0');
      const min = String(minute).padStart(2, '0');
      return {
        iso: dt.toISOString(),
        display: `${dd}-${mm}-${year} at ${hh}:${min}`,
      };
    }
  }

  const parsedMs = Date.parse(raw);
  if (Number.isFinite(parsedMs)) {
    const dt = new Date(parsedMs);
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = dt.getUTCFullYear();
    const hh = String(dt.getUTCHours()).padStart(2, '0');
    const min = String(dt.getUTCMinutes()).padStart(2, '0');
    return {
      iso: dt.toISOString(),
      display: `${dd}-${mm}-${yyyy} at ${hh}:${min}`,
    };
  }

  return null;
}

function buildAppointmentReminderEmail(
  reminder: ScheduledAppointmentReminder,
  kind: '24h' | '2h' | 'manual'
): { subject: string; text: string; html: string } {
  const headline =
    kind === '2h'
      ? 'Starting Soon — 2-Hour Appointment Reminder'
      : kind === '24h'
        ? 'Tomorrow — 24-Hour Appointment Reminder'
        : 'Upcoming Training Session Reminder';

  const leadLine =
    kind === '2h'
      ? `Just a quick reminder that your ${reminder.sessionTitle} session starts in about 2 hours.`
      : kind === '24h'
        ? `This is a friendly reminder that you have ${reminder.sessionTitle} booked with JSC Personal Training in 24 hours.`
        : `This is a friendly reminder about your upcoming ${reminder.sessionTitle} session with JSC Personal Training.`;

  const subject = `${headline}: ${reminder.sessionTitle} (${reminder.displayDateTime}) — JSC Personal Training`;

  const text = [
    `Hi ${reminder.clientName},`,
    ``,
    leadLine,
    ``,
    `Session: ${reminder.sessionTitle}`,
    `Date & Time: ${reminder.displayDateTime}`,
    `Location: ${reminder.location || STUDIO_DEFAULT_LOCATION}`,
    reminder.bookingReference ? `Booking Reference: ${reminder.bookingReference}` : null,
    ``,
    `Please bring water, a towel, and comfortable training kit. If you need to rearrange or have any questions, reply directly to ${DEFAULT_SYSTEM_EMAIL_SENDER} or call/WhatsApp ${COACH_PHONE_DISPLAY}.`,
    ``,
    `See you soon,`,
    `JSC Personal Training`,
    `${DEFAULT_SYSTEM_EMAIL_SENDER}`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
      <p style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #e11d48; font-weight: 700; margin: 0 0 8px;">JSC Personal Training &middot; ${escapeHtml(headline)}</p>
      <h2 style="margin: 0 0 12px; font-size: 20px; color: #0f172a;">${escapeHtml(reminder.sessionTitle)}</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 16px;">Hi ${escapeHtml(reminder.clientName)},<br /><br />${escapeHtml(leadLine)}</p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; margin: 0 0 16px; font-size: 13px; line-height: 1.65; color: #0f172a;">
        <div><strong>Session:</strong> ${escapeHtml(reminder.sessionTitle)}</div>
        <div><strong>Date &amp; Time:</strong> ${escapeHtml(reminder.displayDateTime)}</div>
        <div><strong>Location:</strong> ${escapeHtml(reminder.location || STUDIO_DEFAULT_LOCATION)}</div>
        ${reminder.bookingReference ? `<div><strong>Reference:</strong> ${escapeHtml(reminder.bookingReference)}</div>` : ''}
      </div>
      <p style="font-size: 13px; line-height: 1.6; color: #475569; margin: 0 0 16px;">
        Please bring water, a towel, and comfortable training kit. Need to rearrange or have a question? Reply directly to <strong>${escapeHtml(DEFAULT_SYSTEM_EMAIL_SENDER)}</strong> or call/WhatsApp <strong>${COACH_PHONE_DISPLAY}</strong>.
      </p>
      <p style="font-size: 13px; font-weight: 700; color: #0f172a; margin: 0;">See you soon,<br />JSC Personal Training</p>
    </div>
  `;

  return { subject, text, html };
}

/**
 * Registers one or more appointment reminders automatically when a booking confirmation is dispatched.
 */
export function registerAppointmentReminderFromBooking(params: {
  bookingReference: string;
  clientName: string;
  clientEmail: string;
  sessionTitle: string;
  sessionDatesAndTimes?: string[];
  location?: string;
}): number {
  const email = cleanText(params.clientEmail, 160).toLowerCase();
  if (!EMAIL_REGEX.test(email) || email === 'client@jscptperformance.co.uk') {
    return 0;
  }
  const slots = Array.isArray(params.sessionDatesAndTimes) ? params.sessionDatesAndTimes : [];
  if (slots.length === 0) return 0;

  const store = loadReminderStore();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  let addedOrUpdated = 0;

  slots.slice(0, 12).forEach((slotLabel, idx) => {
    const parsed = parseSessionDateTimeToIso(slotLabel);
    if (!parsed) return;
    const startMs = Date.parse(parsed.iso);
    if (!Number.isFinite(startMs) || startMs <= nowMs + 10 * 60 * 1000) return;

    const bookingKey = `${cleanText(params.bookingReference, 64) || 'booking'}_${idx}_${parsed.iso.slice(0, 16)}`;
    const existing = store.reminders.find(
      (r) =>
        r.bookingId === bookingKey ||
        (r.clientEmail.toLowerCase() === email &&
          r.sessionStartIso === parsed.iso &&
          r.sessionTitle.toLowerCase() === cleanText(params.sessionTitle, 140).toLowerCase())
    );

    if (existing) {
      existing.status = 'scheduled';
      existing.location = cleanText(params.location, 180) || existing.location;
      existing.updatedAtIso = nowIso;
      addedOrUpdated += 1;
      return;
    }

    store.reminders.unshift({
      id: `rem_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      bookingId: bookingKey,
      bookingReference: cleanText(params.bookingReference, 64),
      clientName: cleanText(params.clientName, 120) || 'Client',
      clientEmail: email,
      sessionTitle: cleanText(params.sessionTitle, 140) || 'Personal Training Session',
      sessionStartIso: parsed.iso,
      displayDateTime: parsed.display,
      location: cleanText(params.location, 180) || STUDIO_DEFAULT_LOCATION,
      status: 'scheduled',
      sent24hAtIso: null,
      sent2hAtIso: null,
      lastManualSentAtIso: null,
      lastError: null,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
    addedOrUpdated += 1;
  });

  if (addedOrUpdated > 0) {
    saveReminderStore(store);
  }
  return addedOrUpdated;
}

/**
 * Background scheduler tick: checks all scheduled appointments and automatically sends
 * 24-hour and 2-hour reminder emails from admin@jscpersonaltraining.co.uk.
 */
export async function processDueAppointmentReminders(): Promise<{
  checked: number;
  sent: number;
}> {
  if (isProcessingReminders) return { checked: 0, sent: 0 };
  isProcessingReminders = true;

  try {
    const store = loadReminderStore();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    store.lastTickAtIso = nowIso;

    if (!isServerEmailConfigured()) {
      saveReminderStore(store);
      return { checked: store.reminders.length, sent: 0 };
    }

    let sentCount = 0;
    let mutated = false;

    for (const reminder of store.reminders) {
      if (reminder.status !== 'scheduled') continue;
      if (!EMAIL_REGEX.test(reminder.clientEmail)) continue;

      const startMs = Date.parse(reminder.sessionStartIso);
      if (!Number.isFinite(startMs)) continue;

      const msUntilStart = startMs - nowMs;
      if (msUntilStart <= 10 * 60 * 1000) {
        // Past or imminent (< 10m away)
        continue;
      }

      const twoHoursMs = 2 * 60 * 60 * 1000;
      const twoHalfHoursMs = 2.5 * 60 * 60 * 1000;
      const twentyFourHoursMs = 24 * 60 * 60 * 1000;

      // 24-hour reminder window: between 24h and 2.5h before session start
      if (
        store.enabled24h &&
        !reminder.sent24hAtIso &&
        msUntilStart <= twentyFourHoursMs &&
        msUntilStart > twoHalfHoursMs
      ) {
        const msg = buildAppointmentReminderEmail(reminder, '24h');
        const delivery = await sendSystemEmail({
          to: reminder.clientEmail,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
        });
        mutated = true;
        if (delivery.delivered) {
          reminder.sent24hAtIso = nowIso;
          reminder.lastError = null;
          reminder.updatedAtIso = nowIso;
          store.totalAutomatedSent += 1;
          sentCount += 1;
        } else {
          reminder.lastError = delivery.error || 'SMTP delivery failed';
          reminder.updatedAtIso = nowIso;
        }
        continue;
      }

      // 2-hour reminder window: between 2h and 10m before session start
      if (store.enabled2h && !reminder.sent2hAtIso && msUntilStart <= twoHoursMs) {
        const msg = buildAppointmentReminderEmail(reminder, '2h');
        const delivery = await sendSystemEmail({
          to: reminder.clientEmail,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
        });
        mutated = true;
        if (delivery.delivered) {
          reminder.sent2hAtIso = nowIso;
          reminder.lastError = null;
          reminder.updatedAtIso = nowIso;
          store.totalAutomatedSent += 1;
          sentCount += 1;
        } else {
          reminder.lastError = delivery.error || 'SMTP delivery failed';
          reminder.updatedAtIso = nowIso;
        }
      }
    }

    if (mutated || store.reminders.length > 0) {
      saveReminderStore(store);
    }
    return { checked: store.reminders.length, sent: sentCount };
  } finally {
    isProcessingReminders = false;
  }
}

export function startAppointmentReminderScheduler(): void {
  if (schedulerTimer) return;
  // Initial check 12 seconds after server boot, then every 60 seconds
  setTimeout(() => {
    void processDueAppointmentReminders();
  }, 12_000);
  schedulerTimer = setInterval(() => {
    void processDueAppointmentReminders();
  }, 60_000);
}

type AdminAuthorizer = (req: Request) => Promise<{
  authorized: boolean;
  email?: string;
  error?: string;
}>;

export function registerAppointmentReminderRoutes(
  app: Express,
  authorizeAdminRequest: AdminAuthorizer
): void {
  startAppointmentReminderScheduler();

  app.get('/api/admin/appointment-reminders', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can view appointment reminders.',
      });
      return;
    }

    const store = loadReminderStore();
    const sorted = [...store.reminders].sort(
      (a, b) => Date.parse(a.sessionStartIso) - Date.parse(b.sessionStartIso)
    );

    res.status(200).json({
      ok: true,
      senderEmail: DEFAULT_SYSTEM_EMAIL_SENDER,
      emailConfigured: isServerEmailConfigured(),
      enabled24h: store.enabled24h,
      enabled2h: store.enabled2h,
      lastTickAtIso: store.lastTickAtIso,
      totalAutomatedSent: store.totalAutomatedSent,
      reminders: sorted,
    });
  });

  app.post('/api/admin/appointment-reminders/config', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can update reminder settings.',
      });
      return;
    }

    const body = (req.body || {}) as {
      enabled24h?: boolean;
      enabled2h?: boolean;
    };

    const store = loadReminderStore();
    if (typeof body.enabled24h === 'boolean') store.enabled24h = body.enabled24h;
    if (typeof body.enabled2h === 'boolean') store.enabled2h = body.enabled2h;
    saveReminderStore(store);

    res.status(200).json({
      ok: true,
      enabled24h: store.enabled24h,
      enabled2h: store.enabled2h,
    });
  });

  app.post('/api/admin/appointment-reminders/sync', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can sync appointment reminders.',
      });
      return;
    }

    const body = (req.body || {}) as {
      appointments?: Array<{
        bookingId?: string;
        bookingReference?: string;
        clientName?: string;
        clientEmail?: string;
        sessionTitle?: string;
        dateIso?: string;
        startTime?: string;
        location?: string;
        status?: string;
      }>;
    };

    const incoming = Array.isArray(body.appointments) ? body.appointments.slice(0, 250) : [];
    const store = loadReminderStore();
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    let upserted = 0;

    for (const item of incoming) {
      const email = cleanText(item.clientEmail, 160).toLowerCase();
      if (!EMAIL_REGEX.test(email) || email === 'client@jscptperformance.co.uk') continue;

      const parsed = parseSessionDateTimeToIso(
        cleanText(item.dateIso, 40),
        cleanText(item.startTime, 20)
      );
      if (!parsed) continue;

      const bookingId =
        cleanText(item.bookingId, 96) ||
        `${email}_${parsed.iso.slice(0, 16)}_${cleanText(item.sessionTitle, 40)}`;
      const isCancelled = cleanText(item.status, 24).toLowerCase() === 'cancelled';

      const existing = store.reminders.find((r) => r.bookingId === bookingId);
      if (existing) {
        existing.clientName = cleanText(item.clientName, 120) || existing.clientName;
        existing.clientEmail = email;
        existing.sessionTitle = cleanText(item.sessionTitle, 140) || existing.sessionTitle;
        existing.sessionStartIso = parsed.iso;
        existing.displayDateTime = parsed.display;
        existing.location = cleanText(item.location, 180) || existing.location;
        existing.status = isCancelled ? 'cancelled' : 'scheduled';
        existing.updatedAtIso = nowIso;
        upserted += 1;
        continue;
      }

      if (isCancelled) continue;
      const startMs = Date.parse(parsed.iso);
      if (!Number.isFinite(startMs) || startMs <= nowMs - 2 * 60 * 60 * 1000) continue;

      store.reminders.push({
        id: `rem_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        bookingId,
        bookingReference: cleanText(item.bookingReference, 64),
        clientName: cleanText(item.clientName, 120) || 'Client',
        clientEmail: email,
        sessionTitle: cleanText(item.sessionTitle, 140) || 'Personal Training Session',
        sessionStartIso: parsed.iso,
        displayDateTime: parsed.display,
        location: cleanText(item.location, 180) || STUDIO_DEFAULT_LOCATION,
        status: 'scheduled',
        sent24hAtIso: null,
        sent2hAtIso: null,
        lastManualSentAtIso: null,
        lastError: null,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
      upserted += 1;
    }

    saveReminderStore(store);
    // Run an immediate check in case any synced appointment is already inside the 24h or 2h window
    const tickRes = await processDueAppointmentReminders();
    const refreshed = loadReminderStore();
    const sorted = [...refreshed.reminders].sort(
      (a, b) => Date.parse(a.sessionStartIso) - Date.parse(b.sessionStartIso)
    );

    res.status(200).json({
      ok: true,
      upserted,
      automatedSentNow: tickRes.sent,
      enabled24h: refreshed.enabled24h,
      enabled2h: refreshed.enabled2h,
      lastTickAtIso: refreshed.lastTickAtIso,
      totalAutomatedSent: refreshed.totalAutomatedSent,
      reminders: sorted,
    });
  });

  app.post('/api/admin/appointment-reminders/send-now', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can dispatch appointment reminders.',
      });
      return;
    }

    const body = (req.body || {}) as {
      reminderId?: string;
      clientEmail?: string;
      clientName?: string;
      sessionTitle?: string;
      displayDateTime?: string;
      location?: string;
      bookingReference?: string;
    };

    const store = loadReminderStore();
    const target = body.reminderId
      ? store.reminders.find((r) => r.id === String(body.reminderId).trim())
      : undefined;

    const reminderObj: ScheduledAppointmentReminder | null = target
      ? target
      : EMAIL_REGEX.test(cleanText(body.clientEmail, 160))
        ? {
            id: `manual_${Date.now()}`,
            bookingId: `manual_${Date.now()}`,
            bookingReference: cleanText(body.bookingReference, 64),
            clientName: cleanText(body.clientName, 120) || 'Client',
            clientEmail: cleanText(body.clientEmail, 160).toLowerCase(),
            sessionTitle: cleanText(body.sessionTitle, 140) || 'Personal Training Session',
            sessionStartIso: new Date().toISOString(),
            displayDateTime: cleanText(body.displayDateTime, 80) || 'Upcoming Session',
            location: cleanText(body.location, 180) || STUDIO_DEFAULT_LOCATION,
            status: 'scheduled',
            sent24hAtIso: null,
            sent2hAtIso: null,
            lastManualSentAtIso: null,
            lastError: null,
            createdAtIso: new Date().toISOString(),
            updatedAtIso: new Date().toISOString(),
          }
        : null;

    if (!reminderObj) {
      res.status(400).json({
        ok: false,
        error: 'A valid reminder ID or client email address is required.',
      });
      return;
    }

    const msg = buildAppointmentReminderEmail(reminderObj, 'manual');
    const delivery = await sendSystemEmail({
      to: reminderObj.clientEmail,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    });

    if (!delivery.delivered) {
      if (target) {
        target.lastError = delivery.error || 'SMTP delivery failed';
        target.updatedAtIso = new Date().toISOString();
        saveReminderStore(store);
      }
      res.status(503).json({
        ok: false,
        error:
          delivery.error ||
          `Add ADMIN_EMAIL_PASSWORD for ${DEFAULT_SYSTEM_EMAIL_SENDER} in Settings → Secrets to send appointment reminders.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    if (target) {
      target.lastManualSentAtIso = nowIso;
      target.lastError = null;
      target.updatedAtIso = nowIso;
      saveReminderStore(store);
    }

    res.status(200).json({
      ok: true,
      senderEmail: delivery.senderEmail || DEFAULT_SYSTEM_EMAIL_SENDER,
      recipientEmail: reminderObj.clientEmail,
      sentAtIso: nowIso,
    });
  });

  app.delete('/api/admin/appointment-reminders/:id', async (req: Request, res: Response) => {
    const authCheck = await authorizeAdminRequest(req);
    if (!authCheck.authorized) {
      res.status(403).json({
        ok: false,
        error: authCheck.error || 'Only authorized admins can remove appointment reminders.',
      });
      return;
    }

    const id = String(req.params.id || '').trim();
    const store = loadReminderStore();
    const before = store.reminders.length;
    store.reminders = store.reminders.filter((r) => r.id !== id);
    if (store.reminders.length !== before) {
      saveReminderStore(store);
    }
    res.status(200).json({ ok: true, removed: before !== store.reminders.length });
  });
}
