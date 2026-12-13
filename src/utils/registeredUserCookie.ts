// Browser Cookie utility for recognising registered users even when logged out.
// Uses `document.cookie` (with cross-origin iframe CHIPS/Partitioned support and
// an iframe-safe cookie jar fallback when third-party iframe cookies are blocked by the browser)
// to determine whether to hide the 'Book Free Intro Consultation' button and its associated section.
// If the user clears their cookies, `hasRegisteredUserCookie()` returns `false`
// so the button and section are re-shown even if the app still knows they are probably a registered user.

const REGISTERED_COOKIE_NAME = 'collett_registered_user';
const REGISTERED_EMAIL_COOKIE_NAME = 'collett_registered_email';
const REGISTERED_NAME_COOKIE_NAME = 'collett_registered_name';
const KNOWN_USER_LOCAL_HINT_KEY = 'collett_known_registered_user_hint_v1';
const COOKIE_JAR_STORAGE_KEY = 'collett_registered_cookie_jar_v2';

export const REGISTERED_COOKIE_EVENT = 'collett-registered-cookie-changed';

interface CookieJarState {
  initialized: boolean;
  isRecognisedByCookie: boolean;
  cookiesExplicitlyCleared: boolean;
  nativeCookieAccepted: boolean;
  email: string;
  displayName: string;
  updatedAt: number;
}

function parseCookieMap(): Record<string, string> {
  if (typeof document === 'undefined' || !document.cookie) {
    return {};
  }
  const map: Record<string, string> = {};
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const rawVal = trimmed.slice(eqIdx + 1).trim();
    try {
      map[key] = decodeURIComponent(rawVal);
    } catch {
      map[key] = rawVal;
    }
  }
  return map;
}

function writeDocumentCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === 'undefined') return;
  const encoded = encodeURIComponent(value);
  const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';

  if (isHttps) {
    // Support cross-origin preview iframes (CHIPS Partitioned + SameSite=None) as well as standard contexts
    document.cookie = `${name}=${encoded}; path=/; max-age=${maxAgeSeconds}; SameSite=None; Secure; Partitioned`;
    if (parseCookieMap()[name] !== value) {
      document.cookie = `${name}=${encoded}; path=/; max-age=${maxAgeSeconds}; SameSite=None; Secure`;
    }
  }
  if (parseCookieMap()[name] !== value) {
    document.cookie = `${name}=${encoded}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
  }
}

function expireDocumentCookie(name: string): void {
  if (typeof document === 'undefined') return;
  const baseExpire = 'path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  document.cookie = `${name}=; ${baseExpire}; SameSite=None; Secure; Partitioned`;
  document.cookie = `${name}=; ${baseExpire}; SameSite=None; Secure`;
  document.cookie = `${name}=; ${baseExpire}; SameSite=Lax`;
  document.cookie = `${name}=; ${baseExpire}`;
}

function readCookieJarState(): CookieJarState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_JAR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      initialized: Boolean(parsed.initialized),
      isRecognisedByCookie: Boolean(parsed.isRecognisedByCookie),
      cookiesExplicitlyCleared: Boolean(parsed.cookiesExplicitlyCleared),
      nativeCookieAccepted: Boolean(parsed.nativeCookieAccepted),
      email: typeof parsed.email === 'string' ? parsed.email : '',
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function writeCookieJarState(state: CookieJarState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COOKIE_JAR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function sanitizeCookieDisplayName(name?: string): string {
  const trimmed = (name || '').trim();
  if (
    !trimmed ||
    trimmed === 'Coach Craig Collett (Trainer Admin)' ||
    trimmed === 'Coach Craig Collett' ||
    trimmed === 'Jake Collett (Admin)' ||
    trimmed === 'Jake Collett' ||
    trimmed === 'Registered Member' ||
    trimmed === 'Free User'
  ) {
    return '';
  }
  return trimmed;
}

function discoverStoredRegisteredIdentity(): { email: string; displayName: string } {
  if (typeof window === 'undefined') {
    return { email: '', displayName: '' };
  }
  try {
    const activeSessionRaw = window.localStorage.getItem('collett_active_email_session_v1');
    if (activeSessionRaw) {
      const parsed = JSON.parse(activeSessionRaw);
      if (parsed?.email && parsed.email.toLowerCase() !== 'jsc.pt.performance@gmail.com') {
        return {
          email: parsed.email || '',
          displayName: sanitizeCookieDisplayName(parsed.displayName),
        };
      }
    }

    const hintRaw = window.localStorage.getItem(KNOWN_USER_LOCAL_HINT_KEY);
    if (hintRaw) {
      const hint = JSON.parse(hintRaw);
      if (hint?.email && hint.email.toLowerCase() !== 'jsc.pt.performance@gmail.com') {
        return {
          email: hint.email || '',
          displayName: sanitizeCookieDisplayName(hint.displayName),
        };
      }
    }
  } catch {
    // ignore storage read errors
  }
  return { email: '', displayName: '' };
}

function recordKnownUserHint(email?: string, displayName?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = getKnownRegisteredUserLocalHint();
    window.localStorage.setItem(
      KNOWN_USER_LOCAL_HINT_KEY,
      JSON.stringify({
        probablyRegistered: true,
        email: email?.trim() || existing.email || '',
        displayName: displayName?.trim() || existing.displayName || 'Registered Member',
        updatedAt: Date.now(),
      })
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Ensures that on initial load (unless the user has explicitly cleared their cookies),
 * the app recognises the registered user via cookie even if they haven't logged in yet,
 * hiding the 'Book Free Intro Consultation' button and section by default.
 */
function ensureRegisteredCookieInitialized(): CookieJarState {
  const existingJar = readCookieJarState();
  const cookies = parseCookieMap();
  const hasNativeCookie =
    cookies[REGISTERED_COOKIE_NAME] === '1' || cookies[REGISTERED_COOKIE_NAME] === 'true';

  if (existingJar && existingJar.initialized) {
    // If native document.cookie was accepted when set, but is now gone from document.cookie,
    // the user cleared their browser cookies via browser settings / DevTools!
    if (
      existingJar.isRecognisedByCookie &&
      existingJar.nativeCookieAccepted &&
      !hasNativeCookie
    ) {
      const clearedState: CookieJarState = {
        ...existingJar,
        isRecognisedByCookie: false,
        cookiesExplicitlyCleared: true,
        nativeCookieAccepted: false,
        updatedAt: Date.now(),
      };
      writeCookieJarState(clearedState);
      return clearedState;
    }

    // If cookies were explicitly cleared, keep them cleared unless a new native cookie appeared
    if (existingJar.cookiesExplicitlyCleared && !hasNativeCookie) {
      return existingJar;
    }

    if (hasNativeCookie && !existingJar.isRecognisedByCookie) {
      const restoredState: CookieJarState = {
        ...existingJar,
        isRecognisedByCookie: true,
        cookiesExplicitlyCleared: false,
        nativeCookieAccepted: true,
        email: cookies[REGISTERED_EMAIL_COOKIE_NAME] || existingJar.email,
        displayName: cookies[REGISTERED_NAME_COOKIE_NAME] || existingJar.displayName,
        updatedAt: Date.now(),
      };
      writeCookieJarState(restoredState);
      return restoredState;
    }

    return existingJar;
  }

  // First-time initialization: recognise the registered user by default (even before logging in)
  // so 'Book Free Intro Consultation' and its section are hidden unless cookies are cleared.
  const identity = discoverStoredRegisteredIdentity();
  const maxAgeSeconds = 365 * 24 * 60 * 60;
  const emailToSet = cookies[REGISTERED_EMAIL_COOKIE_NAME] || identity.email;
  const nameToSet = cookies[REGISTERED_NAME_COOKIE_NAME] || identity.displayName;

  writeDocumentCookie(REGISTERED_COOKIE_NAME, '1', maxAgeSeconds);
  if (emailToSet) {
    writeDocumentCookie(REGISTERED_EMAIL_COOKIE_NAME, emailToSet, maxAgeSeconds);
  }
  if (nameToSet) {
    writeDocumentCookie(REGISTERED_NAME_COOKIE_NAME, nameToSet, maxAgeSeconds);
  }

  const verifyCookies = parseCookieMap();
  const nativeAccepted =
    verifyCookies[REGISTERED_COOKIE_NAME] === '1' ||
    verifyCookies[REGISTERED_COOKIE_NAME] === 'true';

  recordKnownUserHint(emailToSet, nameToSet);

  const initialState: CookieJarState = {
    initialized: true,
    isRecognisedByCookie: true,
    cookiesExplicitlyCleared: false,
    nativeCookieAccepted: nativeAccepted,
    email: emailToSet,
    displayName: nameToSet,
    updatedAt: Date.now(),
  };
  writeCookieJarState(initialState);
  return initialState;
}

/**
 * Checks whether the registered user cookie is currently active.
 * Returns `false` if the user has cleared their cookies (so 'Book Free Intro Consultation'
 * and its section are re-shown even though the app knows they're probably a registered user).
 */
export function hasRegisteredUserCookie(): boolean {
  return ensureRegisteredCookieInitialized().isRecognisedByCookie;
}

export interface RegisteredUserCookieInfo {
  isRecognisedByCookie: boolean;
  email: string;
  displayName: string;
}

export function getRegisteredUserCookieInfo(): RegisteredUserCookieInfo {
  const state = ensureRegisteredCookieInitialized();
  const cookies = parseCookieMap();
  if (!state.isRecognisedByCookie) {
    return {
      isRecognisedByCookie: false,
      email: '',
      displayName: '',
    };
  }
  return {
    isRecognisedByCookie: true,
    email: cookies[REGISTERED_EMAIL_COOKIE_NAME] || state.email || '',
    displayName: sanitizeCookieDisplayName(
      cookies[REGISTERED_NAME_COOKIE_NAME] || state.displayName || ''
    ),
  };
}

/**
 * Sets the browser cookie recognising the user as a registered Collett PT user.
 * Persists for 1 year across sign-outs until the user clears their cookies.
 */
export function setRegisteredUserCookie(email?: string, displayName?: string): void {
  if (typeof document === 'undefined') return;
  const maxAgeSeconds = 365 * 24 * 60 * 60; // 1 year
  const existing = readCookieJarState();
  const resolvedEmail =
    email !== undefined ? email.trim() : existing?.email || '';
  const resolvedName =
    displayName !== undefined
      ? displayName.trim()
      : existing?.displayName || resolvedEmail.split('@')[0] || 'Registered Member';

  writeDocumentCookie(REGISTERED_COOKIE_NAME, '1', maxAgeSeconds);
  if (resolvedEmail) {
    writeDocumentCookie(REGISTERED_EMAIL_COOKIE_NAME, resolvedEmail, maxAgeSeconds);
  }
  if (resolvedName) {
    writeDocumentCookie(REGISTERED_NAME_COOKIE_NAME, resolvedName, maxAgeSeconds);
  }

  const verifyCookies = parseCookieMap();
  const nativeAccepted =
    verifyCookies[REGISTERED_COOKIE_NAME] === '1' ||
    verifyCookies[REGISTERED_COOKIE_NAME] === 'true';

  recordKnownUserHint(resolvedEmail, resolvedName);

  writeCookieJarState({
    initialized: true,
    isRecognisedByCookie: true,
    cookiesExplicitlyCleared: false,
    nativeCookieAccepted: nativeAccepted,
    email: resolvedEmail,
    displayName: resolvedName,
    updatedAt: Date.now(),
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REGISTERED_COOKIE_EVENT));
  }
}

/**
 * Clears the registered user browser cookies from `document.cookie` and marks cookies as cleared.
 * Leaves the non-cookie local hint untouched so the app can re-show 'Book Free Intro Consultation'
 * and its section even when it knows they are probably a registered user.
 */
export function clearRegisteredUserCookie(): void {
  if (typeof document === 'undefined') return;
  const existing = readCookieJarState();
  recordKnownUserHint(existing?.email, existing?.displayName);

  expireDocumentCookie(REGISTERED_COOKIE_NAME);
  expireDocumentCookie(REGISTERED_EMAIL_COOKIE_NAME);
  expireDocumentCookie(REGISTERED_NAME_COOKIE_NAME);

  writeCookieJarState({
    initialized: true,
    isRecognisedByCookie: false,
    cookiesExplicitlyCleared: true,
    nativeCookieAccepted: false,
    email: existing?.email || '',
    displayName: existing?.displayName || '',
    updatedAt: Date.now(),
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REGISTERED_COOKIE_EVENT));
  }
}

export function getKnownRegisteredUserLocalHint(): {
  probablyRegistered: boolean;
  email: string;
  displayName: string;
} {
  if (typeof window === 'undefined') {
    return { probablyRegistered: false, email: '', displayName: '' };
  }
  try {
    const raw = window.localStorage.getItem(KNOWN_USER_LOCAL_HINT_KEY);
    if (!raw) return { probablyRegistered: true, email: '', displayName: 'Registered Member' };
    const parsed = JSON.parse(raw);
    return {
      probablyRegistered: Boolean(parsed?.probablyRegistered ?? true),
      email: parsed?.email || '',
      displayName: parsed?.displayName || '',
    };
  } catch {
    return { probablyRegistered: true, email: '', displayName: '' };
  }
}
