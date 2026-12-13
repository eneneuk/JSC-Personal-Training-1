import { getAdminApiAuthToken } from '../firebase';
import { loadSharedClientContactInfo } from './sharedClientContactInfo';

export interface AdminCalendarConsultationBooking {
  id: string;
  clientUid?: string;
  clientEmail?: string;
  clientName: string;
  dateIso: string;
  startTime: string;
  location: string;
  notes?: string;
  bookedByAdminEmail?: string;
  bookedAtIso: string;
  alertId?: string;
}

export const ADMIN_CALENDAR_CONSULTATIONS_STORAGE_KEY =
  'collett_admin_calendar_booked_consultations_v1';
export const ADMIN_CALENDAR_CONSULTATIONS_UPDATED_EVENT =
  'collett-admin-calendar-consultations-updated';

function normalizeEmailValue(raw?: string | null): string {
  const cleaned = (raw || '').trim().toLowerCase();
  if (
    !cleaned ||
    cleaned === 'not provided' ||
    cleaned === 'client@jscptperformance.co.uk' ||
    cleaned.includes('booked via')
  ) {
    return '';
  }
  return cleaned;
}

function normalizeNameValue(raw?: string | null): string {
  const cleaned = (raw || '').trim().toLowerCase();
  if (
    !cleaned ||
    cleaned === 'guest visitor' ||
    cleaned === 'valued client' ||
    cleaned === 'free user' ||
    cleaned === 'club member'
  ) {
    return '';
  }
  return cleaned;
}

export function loadAdminBookedConsultationsLocal(): AdminCalendarConsultationBooking[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ADMIN_CALENDAR_CONSULTATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminCalendarConsultationBooking[]) : [];
  } catch {
    return [];
  }
}

export function saveAdminBookedConsultationsLocal(
  records: AdminCalendarConsultationBooking[]
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADMIN_CALENDAR_CONSULTATIONS_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new CustomEvent(ADMIN_CALENDAR_CONSULTATIONS_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function upsertAdminBookedConsultationLocal(
  record: AdminCalendarConsultationBooking
): AdminCalendarConsultationBooking[] {
  const existing = loadAdminBookedConsultationsLocal();
  const filtered = existing.filter((item) => item.id !== record.id);
  const next = [record, ...filtered].slice(0, 300);
  saveAdminBookedConsultationsLocal(next);
  return next;
}

export function findMatchingAdminBookedConsultation(
  records: AdminCalendarConsultationBooking[],
  identity: {
    uid?: string | null;
    email?: string | null;
    clientName?: string | null;
    isRegisteredClient?: boolean;
  }
): AdminCalendarConsultationBooking | null {
  if (!Array.isArray(records) || records.length === 0) return null;

  const targetUid = identity.isRegisteredClient ? (identity.uid || '').trim() : '';
  const sharedContact = loadSharedClientContactInfo();
  const targetEmails = new Set<string>();
  const primaryEmail = normalizeEmailValue(identity.email);
  const sharedEmail = normalizeEmailValue(sharedContact.email);
  if (primaryEmail) targetEmails.add(primaryEmail);
  if (!identity.isRegisteredClient && sharedEmail) {
    targetEmails.add(sharedEmail);
  }

  const targetNames = new Set<string>();
  const primaryName = normalizeNameValue(identity.clientName);
  const sharedName = normalizeNameValue(sharedContact.fullName);
  if (primaryName) targetNames.add(primaryName);
  if (!identity.isRegisteredClient && sharedName) {
    targetNames.add(sharedName);
  }

  for (const rec of records) {
    if (targetUid && rec.clientUid && rec.clientUid.trim() === targetUid) {
      return rec;
    }
    const recEmail = normalizeEmailValue(rec.clientEmail);
    if (recEmail && targetEmails.has(recEmail)) {
      return rec;
    }
    if (!identity.isRegisteredClient && targetEmails.size === 0 && targetNames.size > 0) {
      const recName = normalizeNameValue(rec.clientName);
      if (recName && targetNames.has(recName)) {
        return rec;
      }
    }
  }

  return null;
}

async function getOptionalAdminBearerHeader(): Promise<Record<string, string>> {
  try {
    const token = await getAdminApiAuthToken();
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // Fallback to unauthenticated local save
  }
  return {};
}

export async function fetchCurrentUserConsultationCalendarStatus(identity: {
  uid?: string | null;
  email?: string | null;
  clientName?: string | null;
  isRegisteredClient?: boolean;
}): Promise<AdminCalendarConsultationBooking | null> {
  const sharedContact = loadSharedClientContactInfo();
  const uid = identity.isRegisteredClient ? (identity.uid || '').trim() : '';
  const email =
    normalizeEmailValue(identity.email) ||
    (!identity.isRegisteredClient ? normalizeEmailValue(sharedContact.email) : '');
  const clientName =
    normalizeNameValue(identity.clientName) ||
    (!identity.isRegisteredClient ? normalizeNameValue(sharedContact.fullName) : '');

  if (!uid && !email && !clientName) return null;

  try {
    const params = new URLSearchParams();
    if (uid) params.set('uid', uid);
    if (email) params.set('email', email);
    if (!uid && !email && clientName) params.set('name', clientName);

    const res = await fetch(`/api/consultations/calendar-status?${params.toString()}`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      bookedInCalendar?: boolean;
      booking?: AdminCalendarConsultationBooking | null;
    };
    if (data.ok && data.bookedInCalendar && data.booking) {
      return data.booking;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchAllAdminBookedConsultationsFromServer(): Promise<
  AdminCalendarConsultationBooking[] | null
> {
  try {
    const authHeaders = await getOptionalAdminBearerHeader();
    const res = await fetch('/api/admin/consultations/calendar-bookings', {
      method: 'GET',
      credentials: 'include',
      headers: {
        ...authHeaders,
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      bookings?: AdminCalendarConsultationBooking[];
    };
    if (data.ok && Array.isArray(data.bookings)) {
      const local = loadAdminBookedConsultationsLocal();
      const byId = new Map<string, AdminCalendarConsultationBooking>();
      for (const item of data.bookings) byId.set(item.id, item);
      for (const item of local) {
        if (!byId.has(item.id)) byId.set(item.id, item);
      }
      const merged = Array.from(byId.values()).sort((a, b) =>
        (b.bookedAtIso || '').localeCompare(a.bookedAtIso || '')
      );
      saveAdminBookedConsultationsLocal(merged);
      return merged;
    }
    return null;
  } catch {
    return null;
  }
}

export async function recordAdminBookedConsultationOnServer(payload: {
  clientUid?: string;
  clientEmail?: string;
  clientName: string;
  dateIso: string;
  startTime: string;
  location?: string;
  notes?: string;
  alertId?: string;
  bookedByAdminEmail?: string;
}): Promise<AdminCalendarConsultationBooking> {
  const localRecord: AdminCalendarConsultationBooking = {
    id: `admin_consult_cal_${Date.now()}`,
    clientUid: payload.clientUid?.trim() || undefined,
    clientEmail: normalizeEmailValue(payload.clientEmail) || undefined,
    clientName: payload.clientName.trim() || 'Client',
    dateIso: payload.dateIso,
    startTime: payload.startTime,
    location:
      (payload.location || '').trim() || '10 Park Road, Raunds, Wellingborough NN9 6JL',
    notes: payload.notes?.trim() || undefined,
    bookedByAdminEmail: payload.bookedByAdminEmail,
    bookedAtIso: new Date().toISOString(),
    alertId: payload.alertId,
  };

  upsertAdminBookedConsultationLocal(localRecord);

  try {
    const authHeaders = await getOptionalAdminBearerHeader();
    const res = await fetch('/api/admin/consultations/calendar-bookings', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(localRecord),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        booking?: AdminCalendarConsultationBooking;
      };
      if (data.ok && data.booking) {
        upsertAdminBookedConsultationLocal(data.booking);
        return data.booking;
      }
    }
  } catch {
    // Local record already persisted as immediate fallback
  }

  return localRecord;
}
