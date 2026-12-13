import { loadSharedClientContactInfo } from './sharedClientContactInfo';

export const INTRO_OFFER_REDEEMED_STORAGE_KEY = 'collett_intro_100_offer_redeemed_v1';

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

export function loadIntroOfferRedeemedMapLocal(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(INTRO_OFFER_REDEEMED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function saveIntroOfferRedeemedMapLocal(map: Record<string, boolean>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INTRO_OFFER_REDEEMED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function isIntroOfferRedeemedLocally(
  map: Record<string, boolean>,
  identity: {
    uid?: string | null;
    email?: string | null;
    isRegisteredClient?: boolean;
  }
): boolean {
  if (identity.isRegisteredClient) {
    const uid = (identity.uid || '').trim();
    const email = normalizeEmailValue(identity.email);
    if (uid && map[uid]) return true;
    if (email && map[email]) return true;
    return false;
  }

  if (map['visitor_browser']) return true;
  const shared = loadSharedClientContactInfo();
  const sharedEmail = normalizeEmailValue(shared.email);
  if (sharedEmail && map[sharedEmail]) return true;
  return false;
}

export function markIntroOfferRedeemedLocally(
  prev: Record<string, boolean>,
  identity: {
    uid?: string | null;
    email?: string | null;
    extraEmail?: string | null;
    isRegisteredClient?: boolean;
  }
): Record<string, boolean> {
  const next: Record<string, boolean> = { ...prev };
  const uid = (identity.uid || '').trim();
  const primaryEmail = normalizeEmailValue(identity.email);
  const extraEmail = normalizeEmailValue(identity.extraEmail);

  if (identity.isRegisteredClient && uid) {
    next[uid] = true;
    if (primaryEmail) next[primaryEmail] = true;
    if (extraEmail) next[extraEmail] = true;
  } else {
    next['visitor_browser'] = true;
    if (extraEmail) next[extraEmail] = true;
    if (primaryEmail) next[primaryEmail] = true;
  }

  saveIntroOfferRedeemedMapLocal(next);
  return next;
}

export async function fetchIntroOfferRedeemedStatusFromServer(identity: {
  uid?: string | null;
  email?: string | null;
  isRegisteredClient?: boolean;
}): Promise<boolean> {
  const uid = identity.isRegisteredClient ? (identity.uid || '').trim() : '';
  const shared = loadSharedClientContactInfo();
  const email =
    normalizeEmailValue(identity.email) ||
    (!identity.isRegisteredClient ? normalizeEmailValue(shared.email) : '');

  if (!uid && !email) return false;

  try {
    const params = new URLSearchParams();
    if (uid) params.set('uid', uid);
    if (email) params.set('email', email);
    const res = await fetch(`/api/intro-offer/status?${params.toString()}`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean; redeemed?: boolean };
    return Boolean(data.ok && data.redeemed);
  } catch {
    return false;
  }
}

export async function recordIntroOfferRedeemedOnServer(payload: {
  clientUid?: string;
  clientEmail?: string;
  clientName?: string;
  paymentChoice?: 'full' | 'deposit';
}): Promise<void> {
  const validUid = (payload.clientUid || '').trim();
  const validEmail = normalizeEmailValue(payload.clientEmail);
  if (!validUid && !validEmail) return;

  try {
    await fetch('/api/intro-offer/redeemed', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(validUid ? { clientUid: validUid } : {}),
        ...(validEmail ? { clientEmail: validEmail } : {}),
        ...(payload.clientName ? { clientName: payload.clientName.trim().slice(0, 120) } : {}),
        paymentChoice: payload.paymentChoice || 'full',
      }),
    });
  } catch {
    // Local record is already saved as immediate fallback
  }
}
