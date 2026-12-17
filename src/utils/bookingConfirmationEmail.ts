export interface BookingConfirmationEmailPayload {
  bookingReference: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  sessionTitle: string;
  sessionCategory?: string;
  sessionDatesAndTimes: string[];
  location: string;
  spotsBooked?: number;
  amountPaidGbp?: number;
  paymentReference?: string;
  paymentStatus?: string;
  notes?: string;
}

export interface SentBookingEmailRecord extends BookingConfirmationEmailPayload {
  id: string;
  sentAtIso: string;
  senderEmail: string;
  senderDisplayName: string;
  replyToEmail: string;
  subject: string;
  bodyText: string;
  deliveryStatus: 'sent' | 'logged_awaiting_smtp';
}

const SENDER_EMAIL_STORAGE_KEY = 'jsc_booking_sender_email_config_v2';
const SENT_EMAILS_LOG_STORAGE_KEY = 'jsc_booking_confirmation_emails_log_v1';

export const DEFAULT_JSC_SENDER_EMAIL = 'admin@jscpersonaltraining.co.uk';
export const DEFAULT_JSC_SENDER_NAME = 'JSC Personal Training';

export interface BookingSenderEmailConfig {
  senderEmail: string;
  senderName: string;
  replyToEmail: string;
  updatedAtIso: string;
}

/**
 * Validates and normalizes the outbound sender or reply-to email address.
 */
export function sanitizeJscSenderEmail(candidateEmail?: string | null): string {
  const trimmed = (candidateEmail || '').trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'jsc.pt.performance@gmail.com' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
  ) {
    return DEFAULT_JSC_SENDER_EMAIL;
  }
  return trimmed;
}

export function loadBookingSenderEmailConfig(): BookingSenderEmailConfig {
  if (typeof window === 'undefined') {
    return {
      senderEmail: DEFAULT_JSC_SENDER_EMAIL,
      senderName: DEFAULT_JSC_SENDER_NAME,
      replyToEmail: DEFAULT_JSC_SENDER_EMAIL,
      updatedAtIso: new Date().toISOString(),
    };
  }
  try {
    const raw = window.localStorage.getItem(SENDER_EMAIL_STORAGE_KEY);
    if (!raw) {
      return {
        senderEmail: DEFAULT_JSC_SENDER_EMAIL,
        senderName: DEFAULT_JSC_SENDER_NAME,
        replyToEmail: DEFAULT_JSC_SENDER_EMAIL,
        updatedAtIso: new Date().toISOString(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<BookingSenderEmailConfig>;
    const cleanSender = sanitizeJscSenderEmail(parsed.senderEmail);
    const cleanReplyTo = sanitizeJscSenderEmail(parsed.replyToEmail || cleanSender);
    return {
      senderEmail: cleanSender,
      senderName: (parsed.senderName || DEFAULT_JSC_SENDER_NAME).trim() || DEFAULT_JSC_SENDER_NAME,
      replyToEmail: cleanReplyTo,
      updatedAtIso: parsed.updatedAtIso || new Date().toISOString(),
    };
  } catch {
    return {
      senderEmail: DEFAULT_JSC_SENDER_EMAIL,
      senderName: DEFAULT_JSC_SENDER_NAME,
      replyToEmail: DEFAULT_JSC_SENDER_EMAIL,
      updatedAtIso: new Date().toISOString(),
    };
  }
}

export function saveBookingSenderEmailConfig(config: Partial<BookingSenderEmailConfig>): BookingSenderEmailConfig {
  const current = loadBookingSenderEmailConfig();
  const next: BookingSenderEmailConfig = {
    senderEmail: sanitizeJscSenderEmail(config.senderEmail ?? current.senderEmail),
    senderName: (config.senderName ?? current.senderName).trim() || DEFAULT_JSC_SENDER_NAME,
    replyToEmail: sanitizeJscSenderEmail(config.replyToEmail ?? config.senderEmail ?? current.replyToEmail),
    updatedAtIso: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SENDER_EMAIL_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('jsc-booking-sender-email-updated', { detail: next }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function loadSentBookingConfirmationEmails(): SentBookingEmailRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SENT_EMAILS_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function sendBookingConfirmationEmail(
  payload: BookingConfirmationEmailPayload
): Promise<SentBookingEmailRecord> {
  const senderConfig = loadBookingSenderEmailConfig();
  const safeSenderEmail = sanitizeJscSenderEmail(senderConfig.senderEmail);
  const safeReplyToEmail = sanitizeJscSenderEmail(senderConfig.replyToEmail);
  const recipientEmail = (payload.clientEmail || '').trim() || 'client@jscptperformance.co.uk';
  const clientName = (payload.clientName || 'Client').trim();

  const subject = `Thank you for your booking! Confirmation (${payload.bookingReference}) — JSC PT & Performance`;
  const slotsFormatted =
    payload.sessionDatesAndTimes.length > 0
      ? payload.sessionDatesAndTimes.map((s, idx) => `  ${idx + 1}. ${s}`).join('\n')
      : '  • Scheduled session confirmed';

  const bodyText = [
    `Hi ${clientName},`,
    ``,
    `Thank you for your booking with JSC PT & Performance!`,
    `Your session booking is confirmed. Here are your booking details:`,
    ``,
    `Booking Reference: ${payload.bookingReference}`,
    `Session / Package: ${payload.sessionTitle}`,
    `Confirmed Date(s) & Time(s):`,
    slotsFormatted,
    `Location: ${payload.location || 'Private Gym Studio — Keystone House, Boundary Road, Rushden NN10 0BW'}`,
    payload.spotsBooked ? `Participants / Spots Booked: ${payload.spotsBooked}` : null,
    typeof payload.amountPaidGbp === 'number'
      ? `Amount Paid: £${payload.amountPaidGbp.toFixed(2)} (${payload.paymentStatus || 'Confirmed'})`
      : null,
    payload.paymentReference ? `Payment Reference: ${payload.paymentReference}` : null,
    ``,
    `If you need to reschedule or have any questions prior to your session, please reply to ${safeReplyToEmail} or call/WhatsApp 07338 875 237.`,
    ``,
    `See you in the studio,`,
    `${senderConfig.senderName}`,
    `From: ${safeSenderEmail}`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  let deliveryStatus: 'sent' | 'logged_awaiting_smtp' = 'sent';

  try {
    const response = await fetch('/api/bookings/send-confirmation-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        clientEmail: recipientEmail,
        senderEmail: safeSenderEmail,
        senderName: senderConfig.senderName,
        replyToEmail: safeReplyToEmail,
        subject,
        bodyText,
      }),
    });
    if (response.ok) {
      const data = await response.json().catch(() => null);
      if (data?.deliveryStatus === 'logged_awaiting_smtp') {
        deliveryStatus = 'logged_awaiting_smtp';
      }
    }
  } catch {
    // Fallback to client-side record if offline
  }

  const record: SentBookingEmailRecord = {
    ...payload,
    clientEmail: recipientEmail,
    id: `email-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sentAtIso: new Date().toISOString(),
    senderEmail: safeSenderEmail,
    senderDisplayName: senderConfig.senderName,
    replyToEmail: safeReplyToEmail,
    subject,
    bodyText,
    deliveryStatus,
  };

  if (typeof window !== 'undefined') {
    try {
      const existing = loadSentBookingConfirmationEmails();
      const updated = [record, ...existing].slice(0, 200);
      window.localStorage.setItem(SENT_EMAILS_LOG_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('jsc-booking-email-sent', { detail: record }));
    } catch {
      // Ignore storage errors
    }
  }

  return record;
}
