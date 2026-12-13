export interface SharedClientContactInfo {
  fullName: string;
  email: string;
  phone: string;
  updatedAtIso?: string;
  source?: 'consultation' | 'questionnaire';
}

export const SHARED_CLIENT_CONTACT_STORAGE_KEY = 'collett_shared_client_contact_info_v1';
export const SHARED_CLIENT_CONTACT_UPDATED_EVENT = 'collett-shared-client-contact-updated';

const SAVED_QUESTIONNAIRE_STORAGE_KEY = 'collett_saved_original_questionnaire_v1';

const IGNORED_PLACEHOLDER_VALUES = new Set<string>([
  'not provided',
  'valued client',
  'guest visitor',
  'free user',
  'club member',
  'client@jscptperformance.co.uk',
  'booked via homepage consultation diary',
]);

function sanitizeContactField(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (IGNORED_PLACEHOLDER_VALUES.has(trimmed.toLowerCase())) return '';
  return trimmed;
}

export function loadSharedClientContactInfo(): SharedClientContactInfo {
  const empty: SharedClientContactInfo = { fullName: '', email: '', phone: '' };
  if (typeof window === 'undefined') return empty;

  let stored: Partial<SharedClientContactInfo> = {};
  try {
    const raw = window.localStorage.getItem(SHARED_CLIENT_CONTACT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SharedClientContactInfo>;
      if (parsed && typeof parsed === 'object') {
        stored = parsed;
      }
    }
  } catch {
    stored = {};
  }

  let fullName = sanitizeContactField(stored.fullName);
  let email = sanitizeContactField(stored.email);
  let phone = sanitizeContactField(stored.phone);

  // Backfill any missing fields from a previously completed questionnaire if present
  if (!fullName || !email || !phone) {
    try {
      const rawQ = window.localStorage.getItem(SAVED_QUESTIONNAIRE_STORAGE_KEY);
      if (rawQ) {
        const parsedQ = JSON.parse(rawQ) as {
          clientName?: string;
          clientEmail?: string;
          clientContact?: string;
        };
        if (parsedQ && typeof parsedQ === 'object') {
          if (!fullName) fullName = sanitizeContactField(parsedQ.clientName);
          if (!email) email = sanitizeContactField(parsedQ.clientEmail);
          if (!phone) phone = sanitizeContactField(parsedQ.clientContact);
        }
      }
    } catch {
      // ignore parse errors
    }
  }

  return {
    fullName,
    email,
    phone,
    updatedAtIso: stored.updatedAtIso,
    source: stored.source,
  };
}

export function saveSharedClientContactInfo(partial: {
  fullName?: string;
  email?: string;
  phone?: string;
  source?: 'consultation' | 'questionnaire';
}): SharedClientContactInfo {
  const existing = loadSharedClientContactInfo();
  const nextFullName = sanitizeContactField(partial.fullName) || existing.fullName;
  const nextEmail = sanitizeContactField(partial.email) || existing.email;
  const nextPhone = sanitizeContactField(partial.phone) || existing.phone;

  const merged: SharedClientContactInfo = {
    fullName: nextFullName,
    email: nextEmail,
    phone: nextPhone,
    updatedAtIso: new Date().toISOString(),
    source: partial.source || existing.source,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SHARED_CLIENT_CONTACT_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(SHARED_CLIENT_CONTACT_UPDATED_EVENT, { detail: merged }));
  }

  return merged;
}
