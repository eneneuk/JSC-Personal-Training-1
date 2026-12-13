import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Inbox,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { Booking, DiarySlot, MemberProfile } from '../types';
import {
  ADMIN_EMAIL,
  getAccessToken,
  getAdminApiAuthToken,
  googleSignIn,
  initAuth,
  subscribeAccessToken,
  syncAdminGmailBridgeToServer,
} from '../firebase';

import { GoogleCalendarSyncPanel } from './GoogleCalendarSyncPanel';
import { formatDateTimeDdMmYyyy } from '../utils/dateFormat';

const ACTIVE_GMAIL_EMAIL = ADMIN_EMAIL;

interface AdminGmailAndCalendarConsoleProps {
  currentUser: User | null;
  members: MemberProfile[];
  bookings: Booking[];
  slots: DiarySlot[];
  onGoogleSignedIn?: (user: User) => void;
}

interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  dateFormatted: string;
  rawDateIso: string;
  snippet: string;
  bodyText: string;
  isUnread: boolean;
  labelIds: string[];
}

interface GmailMimePart {
  mimeType?: string;
  body?: {
    data?: string;
  };
  parts?: GmailMimePart[];
}

interface GmailApiMessageDetail {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: {
    headers?: Array<{ name?: string; value?: string }>;
    mimeType?: string;
    body?: {
      data?: string;
    };
    parts?: GmailMimePart[];
  };
}

type PendingGmailConfirmation =
  | {
      type: 'send_email';
      to: string;
      subject: string;
      body: string;
      threadId?: string;
    }
  | {
      type: 'trash_email';
      message: GmailMessageSummary;
    }
  | {
      type: 'activate_registration_relay';
      email: string;
    }
  | {
      type: 'send_test_registration_email';
      to: string;
      from: string;
    };

interface RegistrationRelayStatus {
  connected: boolean;
  permanentMode: boolean;
  emailAddress: string | null;
  linkedAtIso: string | null;
  expiresInMinutes: number;
  envEmailConfigured: boolean;
  smtpVerified: boolean | null;
  smtpVerifiedAtIso: string | null;
  smtpError: string | null;
  serverEmailConfigured: boolean;
  activeSenderEmail: string;
  defaultSenderEmail: string;
}

const QUICK_EMAIL_TEMPLATES = [
  {
    id: 'session_confirmation',
    label: 'PT Session Reminder & Prep',
    subject: 'JSC PT & Performance — Upcoming Training Session Confirmation',
    body: `Hi there,\n\nLooking forward to our upcoming personal training session at JSC PT & Performance!\n\nPlease remember to bring water, a towel, and log your pre-workout nutrition in the AI Meal Scanner beforehand.\n\nLet me know if you have any questions before we get started.\n\nBest regards,\nJake Collett\nJSC PT & Performance`,
  },
  {
    id: 'weekly_checkin',
    label: 'Weekly Macro & Check-In Review',
    subject: 'JSC PT & Performance — Weekly Progress & Macro Review',
    body: `Hi there,\n\nI've reviewed your latest workout volume and daily macro logs in the JSC PT & Performance app. Great consistency this week!\n\nPlease make sure to log your latest bodyweight and readiness check-in before our next session so we can adjust your targets.\n\nBest regards,\nJake Collett\nJSC PT & Performance`,
  },
  {
    id: 'block_availability',
    label: '1-to-1 Block Diary Availability',
    subject: 'JSC PT & Performance — New 1-to-1 Diary Slots Open',
    body: `Hi there,\n\nNew 1-to-1 and Duo Personal Training slots have just been published in the JSC PT & Performance booking diary for the coming week.\n\nYou can reserve your preferred times directly in the Booking System and sync them to your Google Calendar.\n\nBest regards,\nJake Collett\nJSC PT & Performance`,
  },
];

function decodeBase64UrlUtf8(base64Url: string): string {
  try {
    const normalized = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLength);
    const binary = window.atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64UrlUtf8(rawString: string): string {
  const bytes = new TextEncoder().encode(rawString);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window
    .btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function stripHtmlTags(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractPlainTextFromPayload(payload?: GmailApiMessageDetail['payload']): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64UrlUtf8(payload.body.data);
  }

  const findPart = (parts?: GmailMimePart[], targetMime = 'text/plain'): string => {
    if (!parts) return '';
    for (const part of parts) {
      if (part.mimeType === targetMime && part.body?.data) {
        return decodeBase64UrlUtf8(part.body.data);
      }
      if (part.parts && part.parts.length > 0) {
        const nested = findPart(part.parts, targetMime);
        if (nested) return nested;
      }
    }
    return '';
  };

  const plainFromParts = findPart(payload.parts, 'text/plain');
  if (plainFromParts) return plainFromParts;

  const htmlFromParts = findPart(payload.parts, 'text/html');
  if (htmlFromParts) return stripHtmlTags(htmlFromParts);

  if (payload.body?.data) {
    const raw = decodeBase64UrlUtf8(payload.body.data);
    return payload.mimeType === 'text/html' ? stripHtmlTags(raw) : raw;
  }

  return '';
}

function parseGmailMessageDetail(detail: GmailApiMessageDetail): GmailMessageSummary {
  const headers = detail.payload?.headers || [];
  const getHeader = (name: string): string => {
    const match = headers.find((h) => h.name?.toLowerCase() === name.toLowerCase());
    return match?.value || '';
  };

  const subject = getHeader('Subject') || '(No Subject)';
  const from = getHeader('From') || 'Unknown Sender';
  const to = getHeader('To') || ACTIVE_GMAIL_EMAIL;
  const dateHeader = getHeader('Date');
  const timestampMs = detail.internalDate ? Number(detail.internalDate) : Date.parse(dateHeader);
  const validDate =
    Number.isFinite(timestampMs) && timestampMs > 0 ? new Date(timestampMs) : new Date();
  const dateFormatted = formatDateTimeDdMmYyyy(validDate);
  const bodyText = extractPlainTextFromPayload(detail.payload) || detail.snippet || '';
  const labelIds = detail.labelIds || [];

  return {
    id: detail.id,
    threadId: detail.threadId,
    subject,
    from,
    to,
    dateFormatted,
    rawDateIso: validDate.toISOString(),
    snippet: detail.snippet || bodyText.slice(0, 140),
    bodyText,
    isUnread: labelIds.includes('UNREAD'),
    labelIds,
  };
}

export const AdminGmailAndCalendarConsole: React.FC<AdminGmailAndCalendarConsoleProps> = ({
  currentUser,
  members,
  bookings,
  slots,
  onGoogleSignedIn,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'gmail_hub' | 'calendar_sync' | 'both'>('both');
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [connectedGoogleEmail, setConnectedGoogleEmail] = useState<string>('');
  const [mailboxTotalMessages, setMailboxTotalMessages] = useState<number | null>(null);

  // Gmail Folder & Messages State
  const [activeFolder, setActiveFolder] = useState<'INBOX' | 'SENT' | 'ALL'>('INBOX');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(false);
  const [isMutatingEmail, setIsMutatingEmail] = useState<boolean>(false);

  // Compose Email State
  const [composeTo, setComposeTo] = useState<string>('');
  const [composeSubject, setComposeSubject] = useState<string>('');
  const [composeBody, setComposeBody] = useState<string>('');
  const [composeThreadId, setComposeThreadId] = useState<string | undefined>(undefined);

  // Mandatory Confirmation Modal State
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingGmailConfirmation | null>(null);

  // Status Notices
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Automated Registration & Password-Setup Email Relay Status
  const [relayStatus, setRelayStatus] = useState<RegistrationRelayStatus>({
    connected: false,
    permanentMode: false,
    emailAddress: null,
    linkedAtIso: null,
    expiresInMinutes: 0,
    envEmailConfigured: false,
    smtpVerified: null,
    smtpVerifiedAtIso: null,
    smtpError: null,
    serverEmailConfigured: false,
    activeSenderEmail: ACTIVE_GMAIL_EMAIL,
    defaultSenderEmail: ACTIVE_GMAIL_EMAIL,
  });
  const [isUpdatingRelay, setIsUpdatingRelay] = useState<boolean>(false);
  const [testRegRecipient, setTestRegRecipient] = useState<string>(ACTIVE_GMAIL_EMAIL);

  const fetchRelayStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/admin/gmail-sender-bridge/status');
      if (resp.ok) {
        const data = (await resp.json()) as Partial<RegistrationRelayStatus>;
        const nextStatus: RegistrationRelayStatus = {
          connected: Boolean(data.connected),
          permanentMode: Boolean(data.permanentMode),
          emailAddress: data.emailAddress || null,
          linkedAtIso: data.linkedAtIso || null,
          expiresInMinutes: typeof data.expiresInMinutes === 'number' ? data.expiresInMinutes : 0,
          envEmailConfigured: Boolean(data.envEmailConfigured),
          smtpVerified: typeof data.smtpVerified === 'boolean' ? data.smtpVerified : null,
          smtpVerifiedAtIso: data.smtpVerifiedAtIso || null,
          smtpError: data.smtpError || null,
          serverEmailConfigured: Boolean(data.serverEmailConfigured),
          activeSenderEmail: data.activeSenderEmail || ACTIVE_GMAIL_EMAIL,
          defaultSenderEmail: data.defaultSenderEmail || ACTIVE_GMAIL_EMAIL,
        };
        setRelayStatus(nextStatus);
        if (nextStatus.emailAddress) {
          setConnectedGoogleEmail((prev) => prev || nextStatus.emailAddress || ACTIVE_GMAIL_EMAIL);
        }
        return nextStatus;
      }
    } catch {
      // ignore transient status poll error
    }
    return null;
  }, []);

  useEffect(() => {
    void fetchRelayStatus();
  }, [fetchRelayStatus]);

  const hasLiveInboxSession = Boolean((token && !needsAuth) || relayStatus.connected);
  const canSendEmails = Boolean(
    hasLiveInboxSession || relayStatus.envEmailConfigured || relayStatus.serverEmailConfigured
  );

  useEffect(() => {
    const unsubAuth = initAuth(
      (u, accessToken) => {
        setToken(accessToken);
        setNeedsAuth(false);
        if (u.email) setConnectedGoogleEmail(u.email);
      },
      () => {
        setToken(null);
        setNeedsAuth(true);
      }
    );

    const unsubToken = subscribeAccessToken((latestToken) => {
      setToken(latestToken);
      setNeedsAuth(!latestToken);
    });

    getAccessToken().then((existing) => {
      if (existing) {
        setToken(existing);
        setNeedsAuth(false);
      }
    });

    return () => {
      unsubAuth();
      unsubToken();
    };
  }, []);

  const fetchGmailMessages = useCallback(
    async (accessToken: string | null, folder: 'INBOX' | 'SENT' | 'ALL', queryText: string) => {
      setIsLoadingMessages(true);
      setErrorBanner(null);
      try {
        // When browser RAM token is cleared after a page refresh, use the authenticated server bridge seamlessly
        if (!accessToken) {
          const adminBearer = await getAdminApiAuthToken();
          if (!adminBearer) {
            setNeedsAuth(true);
            return;
          }
          const params = new URLSearchParams({ folder });
          if (queryText.trim()) params.set('q', queryText.trim());
          const proxyRes = await fetch(
            `/api/admin/gmail-sender-bridge/messages?${params.toString()}`,
            {
              headers: { Authorization: `Bearer ${adminBearer}` },
            }
          );
          if (proxyRes.status === 401 || proxyRes.status === 403) {
            setNeedsAuth(true);
            await fetchRelayStatus();
            return;
          }
          if (!proxyRes.ok) {
            const errData = (await proxyRes.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || `Could not load Gmail messages (HTTP ${proxyRes.status}).`);
          }
          const proxyData = (await proxyRes.json()) as {
            emailAddress?: string;
            messagesTotal?: number | null;
            messages?: GmailApiMessageDetail[];
          };
          if (proxyData.emailAddress) {
            setConnectedGoogleEmail(proxyData.emailAddress);
          }
          if (typeof proxyData.messagesTotal === 'number') {
            setMailboxTotalMessages(proxyData.messagesTotal);
          }
          const resolvedProxy = (proxyData.messages || []).map((detail) =>
            parseGmailMessageDetail(detail)
          );
          setMessages(resolvedProxy);
          setSelectedMessageId((prev) =>
            prev && resolvedProxy.some((m) => m.id === prev) ? prev : resolvedProxy[0]?.id || null
          );
          return;
        }

        // 1. Fetch authenticated Gmail profile directly when browser token is in memory
        const profileRes = await fetch(
          'https://gmail.googleapis.com/gmail/v1/users/me/profile',
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (profileRes.status === 401 || profileRes.status === 403) {
          setNeedsAuth(true);
          setToken(null);
          throw new Error(
            `Please Sign in with Google (${ACTIVE_GMAIL_EMAIL}) to refresh live Gmail & Google Calendar permissions.`
          );
        }
        if (profileRes.ok) {
          const profileData = (await profileRes.json()) as {
            emailAddress?: string;
            messagesTotal?: number;
          };
          if (profileData.emailAddress) {
            setConnectedGoogleEmail(profileData.emailAddress);
          }
          if (typeof profileData.messagesTotal === 'number') {
            setMailboxTotalMessages(profileData.messagesTotal);
          }
        }

        // 2. List messages in selected folder / search query
        const params = new URLSearchParams({
          maxResults: '15',
        });
        if (folder !== 'ALL') {
          params.set('labelIds', folder);
        }
        if (queryText.trim()) {
          params.set('q', queryText.trim());
        }

        const listRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );

        if (!listRes.ok) {
          throw new Error(`Could not load Gmail messages (HTTP ${listRes.status}).`);
        }

        const listData = (await listRes.json()) as {
          messages?: Array<{ id: string; threadId: string }>;
        };
        const rawRefs = listData.messages || [];
        if (rawRefs.length === 0) {
          setMessages([]);
          setSelectedMessageId(null);
          return;
        }

        // 3. Fetch full details for top messages
        const detailPromises = rawRefs.slice(0, 12).map(async (ref) => {
          const detailRes = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
              ref.id
            )}?format=full`,
            {
              headers: { Authorization: `Bearer ${accessToken}` },
            }
          );
          if (!detailRes.ok) return null;
          const detailJson = (await detailRes.json()) as GmailApiMessageDetail;
          return parseGmailMessageDetail(detailJson);
        });

        const resolved = (await Promise.all(detailPromises)).filter(
          (item): item is GmailMessageSummary => item !== null
        );
        setMessages(resolved);
        setSelectedMessageId((prev) =>
          prev && resolved.some((m) => m.id === prev) ? prev : resolved[0]?.id || null
        );
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'Unable to fetch Gmail inbox messages.'
        );
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [fetchRelayStatus]
  );

  useEffect(() => {
    if (token && !needsAuth) {
      void fetchGmailMessages(token, activeFolder, searchQuery);
    } else if (relayStatus.connected) {
      void fetchGmailMessages(null, activeFolder, searchQuery);
    }
  }, [token, needsAuth, relayStatus.connected, activeFolder, fetchGmailMessages]);

  const handleAdminGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const result = await googleSignIn({
        loginHint: ACTIVE_GMAIL_EMAIL,
      });
      if (result) {
        setToken(result.accessToken);
        setNeedsAuth(false);
        if (result.user.email) {
          setConnectedGoogleEmail(result.user.email);
        }
        if (onGoogleSignedIn) {
          onGoogleSignedIn(result.user);
        }
        const signedInEmail = result.user.email || ACTIVE_GMAIL_EMAIL;
        // Automatically sync this authorized admin Gmail session to the server bridge so signup emails work immediately and survive browser reloads
        const bridged = await syncAdminGmailBridgeToServer(result.accessToken);
        await fetchRelayStatus();
        setSuccessBanner(
          bridged
            ? `Connected ${signedInEmail} — Gmail Inbox, Calendar Sync, and automated new-user signup emails are now active and stay synced across page refreshes!`
            : `Signed in with Google as ${signedInEmail}. Gmail Inbox/Send and Google Calendar Sync are active!`
        );
        await fetchGmailMessages(result.accessToken, activeFolder, searchQuery);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Google Sign-In was cancelled or could not be completed.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const selectedMessage = useMemo(
    () => messages.find((m) => m.id === selectedMessageId) || messages[0] || null,
    [messages, selectedMessageId]
  );

  const clientEmailSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ name: string; email: string }> = [];
    for (const m of members) {
      const rawEmail = (m.email || '').trim().toLowerCase();
      if (
        rawEmail &&
        rawEmail.includes('@') &&
        rawEmail !== ADMIN_EMAIL.toLowerCase() &&
        !seen.has(rawEmail)
      ) {
        seen.add(rawEmail);
        list.push({ name: m.displayName, email: rawEmail });
      }
    }
    return list;
  }, [members]);

  const handleRequestSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setSuccessBanner(null);

    if (!canSendEmails) {
      setNeedsAuth(true);
      setErrorBanner(
        `Please click "Sign in with Google" to connect ${ACTIVE_GMAIL_EMAIL} (or add GMAIL_APP_PASSWORD in Settings → Secrets for permanent 24/7 sending) before sending emails.`
      );
      return;
    }

    const cleanTo = composeTo.trim();
    const cleanSubject = composeSubject.trim();
    const cleanBody = composeBody.trim();

    if (!cleanTo || !cleanTo.includes('@')) {
      setErrorBanner('Please enter a valid recipient email address.');
      return;
    }
    if (!cleanSubject) {
      setErrorBanner('Please enter an email subject line.');
      return;
    }
    if (!cleanBody) {
      setErrorBanner('Please enter an email message body.');
      return;
    }

    // Open mandatory confirmation dialog before mutating/sending via Gmail API
    setPendingConfirmation({
      type: 'send_email',
      to: cleanTo,
      subject: cleanSubject,
      body: cleanBody,
      threadId: composeThreadId,
    });
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingConfirmation) return;
    const action = pendingConfirmation;
    setPendingConfirmation(null);

    const directGoogleToken = token || (await getAccessToken());
    const adminBearer = directGoogleToken || (await getAdminApiAuthToken());
    if (!adminBearer) {
      setNeedsAuth(true);
      setErrorBanner(
        `Please sign in as an admin or connect ${ACTIVE_GMAIL_EMAIL} before performing this action.`
      );
      return;
    }

    setIsMutatingEmail(true);
    setErrorBanner(null);
    setSuccessBanner(null);

    try {
      if (action.type === 'send_email') {
        if (directGoogleToken) {
          const stripCrlf = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();
          const senderAddress = stripCrlf(connectedGoogleEmail || ACTIVE_GMAIL_EMAIL);
          const rfc2822Lines = [
            `From: ${senderAddress}`,
            `To: ${stripCrlf(action.to)}`,
            `Subject: ${stripCrlf(action.subject)}`,
            'Content-Type: text/plain; charset="UTF-8"',
            'MIME-Version: 1.0',
            '',
            action.body,
          ];
          const rawBase64Url = encodeBase64UrlUtf8(rfc2822Lines.join('\r\n'));

          const sendRes = await fetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${directGoogleToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(
                action.threadId
                  ? { raw: rawBase64Url, threadId: action.threadId }
                  : { raw: rawBase64Url }
              ),
            }
          );

          if (!sendRes.ok) {
            const errText = await sendRes.text();
            throw new Error(`Gmail send failed (${sendRes.status}): ${errText}`);
          }

          setSuccessBanner(
            `Email "${action.subject}" sent to ${action.to} via ${senderAddress}!`
          );
          setComposeSubject('');
          setComposeBody('');
          setComposeThreadId(undefined);
          await fetchGmailMessages(directGoogleToken, activeFolder, searchQuery);
        } else {
          // Send via authenticated server permanent SMTP (GMAIL_APP_PASSWORD) or server-synced Gmail bridge
          const sendRes = await fetch('/api/admin/gmail-sender-bridge/send-email', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${adminBearer}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              to: action.to,
              subject: action.subject,
              body: action.body,
              threadId: action.threadId,
            }),
          });
          const sendData = (await sendRes.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            message?: string;
            senderEmail?: string;
          };
          if (!sendRes.ok || !sendData.ok) {
            throw new Error(sendData.error || 'Could not send email from server Gmail sender.');
          }
          setSuccessBanner(
            sendData.message ||
              `Email "${action.subject}" sent to ${action.to} from ${sendData.senderEmail || ACTIVE_GMAIL_EMAIL}!`
          );
          setComposeSubject('');
          setComposeBody('');
          setComposeThreadId(undefined);
          if (relayStatus.connected) {
            await fetchGmailMessages(null, activeFolder, searchQuery);
          }
        }
      } else if (action.type === 'trash_email') {
        if (directGoogleToken) {
          const trashRes = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
              action.message.id
            )}/trash`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${directGoogleToken}`,
              },
            }
          );
          if (!trashRes.ok) {
            throw new Error(`Could not move email to trash (HTTP ${trashRes.status}).`);
          }
          setSuccessBanner(`Moved "${action.message.subject}" to Gmail Trash.`);
          await fetchGmailMessages(directGoogleToken, activeFolder, searchQuery);
        } else {
          const trashRes = await fetch('/api/admin/gmail-sender-bridge/trash', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${adminBearer}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ messageId: action.message.id }),
          });
          const trashData = (await trashRes.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
          };
          if (!trashRes.ok || !trashData.ok) {
            throw new Error(trashData.error || `Could not move email to trash (HTTP ${trashRes.status}).`);
          }
          setSuccessBanner(`Moved "${action.message.subject}" to Gmail Trash.`);
          await fetchGmailMessages(null, activeFolder, searchQuery);
        }
      } else if (action.type === 'activate_registration_relay') {
        if (!directGoogleToken) {
          setNeedsAuth(true);
          throw new Error(`Please Sign in with Google (${ACTIVE_GMAIL_EMAIL}) first to activate the relay.`);
        }
        setIsUpdatingRelay(true);
        try {
          const bridgeRes = await fetch('/api/admin/gmail-sender-bridge', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${directGoogleToken}`,
            },
          });
          const bridgeData = (await bridgeRes.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            message?: string;
            emailAddress?: string;
          };
          if (!bridgeRes.ok || !bridgeData.ok) {
            throw new Error(
              bridgeData.error || 'Could not activate automated registration email relay.'
            );
          }
          await fetchRelayStatus();
          setSuccessBanner(
            bridgeData.message ||
              `Automated registration & password-setup emails are now active from ${bridgeData.emailAddress || action.email}!`
          );
        } finally {
          setIsUpdatingRelay(false);
        }
      } else if (action.type === 'send_test_registration_email') {
        setIsUpdatingRelay(true);
        try {
          const testRes = await fetch('/api/admin/gmail-sender-bridge/test-email', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${adminBearer}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              to: action.to,
              fullName: 'New Member Test',
            }),
          });
          const testData = (await testRes.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            message?: string;
          };
          if (!testRes.ok || !testData.ok) {
            throw new Error(
              testData.error || 'Could not send test registration & password-setup email.'
            );
          }
          await fetchRelayStatus();
          setSuccessBanner(
            testData.message ||
              `Test registration & password-setup email sent from ${action.from} to ${action.to}!`
          );
          if (hasLiveInboxSession) {
            await fetchGmailMessages(directGoogleToken, activeFolder, searchQuery);
          }
        } finally {
          setIsUpdatingRelay(false);
        }
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gmail operation failed.');
    } finally {
      setIsMutatingEmail(false);
    }
  };

  const handleDisconnectRegistrationRelay = async () => {
    const adminBearer = token || (await getAdminApiAuthToken());
    if (!adminBearer) {
      setErrorBanner('Sign in as an admin first to manage the registration email relay.');
      return;
    }
    setIsUpdatingRelay(true);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const resp = await fetch('/api/admin/gmail-sender-bridge', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${adminBearer}`,
        },
      });
      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Could not disconnect automated registration relay.');
      }
      await fetchRelayStatus();
      setSuccessBanner('Disconnected the temporary Google session relay.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to disconnect email relay.');
    } finally {
      setIsUpdatingRelay(false);
    }
  };

  const handlePrepareReply = (msg: GmailMessageSummary) => {
    const emailMatch = msg.from.match(/<([^>]+)>/);
    const replyAddress = emailMatch ? emailMatch[1] : msg.from;
    setComposeTo(replyAddress);
    setComposeSubject(
      msg.subject.toLowerCase().startsWith('re:') ? msg.subject : `Re: ${msg.subject}`
    );
    setComposeThreadId(msg.threadId);
    setComposeBody(
      `\n\n--- On ${msg.dateFormatted}, ${msg.from} wrote: ---\n${msg.bodyText.slice(0, 600)}`
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Trainer Admin Gmail & Google Calendar Command Header */}
      <div className="rounded-2xl border-2 border-slate-900 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col gap-4 pb-4 border-b border-slate-100">
          <div className="w-full space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-mono uppercase tracking-wider font-extrabold">
                <Mail className="w-3.5 h-3.5" />
                <span>Trainer Admin Gmail &amp; Google Calendar Plugin</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-mono font-bold">
                <KeyRound className="w-3 h-3 text-rose-600" />
                <span>Active Gmail Sender: {connectedGoogleEmail || ACTIVE_GMAIL_EMAIL}</span>
              </span>
              {relayStatus.envEmailConfigured && relayStatus.smtpVerified !== false ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-100" />
                  <span>
                    Permanent 24/7 Email Verified ({relayStatus.activeSenderEmail || ACTIVE_GMAIL_EMAIL})
                  </span>
                </span>
              ) : relayStatus.envEmailConfigured && relayStatus.smtpVerified === false ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  <span>GMAIL_APP_PASSWORD Rejected — Check Secret</span>
                </span>
              ) : hasLiveInboxSession ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    Google Connected ({connectedGoogleEmail || relayStatus.emailAddress || ACTIVE_GMAIL_EMAIL}
                    {relayStatus.expiresInMinutes > 0 ? ` · ~${relayStatus.expiresInMinutes}m left` : ''})
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Connect {ACTIVE_GMAIL_EMAIL} for Live Gmail &amp; Signup Emails</span>
                </span>
              )}
            </div>

            <h3 className="w-full font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
              Trainer Admin Gmail Inbox, Client Email Dispatch &amp; Google Calendar Sync
            </h3>
            <p className="w-full text-xs text-slate-600">
              Sign in with Google using <strong className="font-mono">{ACTIVE_GMAIL_EMAIL}</strong> to
              send and receive application and client emails directly through Gmail and synchronize your
              7-day PT studio diary with Google Calendar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Official Sign in with Google Button for Admin Users */}
            <button
              type="button"
              onClick={handleAdminGoogleSignIn}
              disabled={isLoggingIn}
              className="gsi-material-button inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-60"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper inline-flex items-center gap-2">
                <div className="gsi-material-button-icon w-4 h-4 shrink-0">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn
                    ? 'Connecting Google Account...'
                    : hasLiveInboxSession
                      ? 'Refresh / Switch Google Account'
                      : `Sign in with Google (${ACTIVE_GMAIL_EMAIL})`}
                </span>
              </div>
            </button>

            {/* View Switcher */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveSubTab('both')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeSubTab === 'both'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Gmail + Calendar
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('gmail_hub')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeSubTab === 'gmail_hub'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Gmail Only
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('calendar_sync')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeSubTab === 'calendar_sync'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Calendar Only
              </button>
            </div>
          </div>
        </div>

        {/* Admin Credentials & Status Bar */}
        <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Active Gmail Account:</span>
              <code className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-900 font-bold">
                {connectedGoogleEmail || ACTIVE_GMAIL_EMAIL}
              </code>
            </span>
          </div>

          {mailboxTotalMessages !== null && hasLiveInboxSession && (
            <span className="font-mono text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md font-bold">
              Mailbox Connected · {mailboxTotalMessages.toLocaleString()} Total Gmail Messages
            </span>
          )}
        </div>

        {/* Automated New-User Registration & Password-Setup Email Trigger Panel */}
        <div
          className={`mt-3 p-4 rounded-xl border space-y-3 text-xs ${
            relayStatus.serverEmailConfigured
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-amber-50/80 border-amber-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 font-bold text-slate-900">
                {relayStatus.serverEmailConfigured ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span>New-User Registration &amp; Password-Setup Email Sender:</span>
                {relayStatus.envEmailConfigured && relayStatus.smtpVerified !== false ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-mono uppercase tracking-wider">
                    Permanent 24/7 Verified ({relayStatus.activeSenderEmail})
                  </span>
                ) : relayStatus.envEmailConfigured && relayStatus.smtpVerified === false ? (
                  <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono uppercase tracking-wider">
                    App Password Auth Failed
                  </span>
                ) : relayStatus.connected && relayStatus.emailAddress ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-mono uppercase tracking-wider">
                    Active · Linked Session ({relayStatus.emailAddress}
                    {relayStatus.expiresInMinutes > 0 ? ` · ~${relayStatus.expiresInMinutes}m` : ''})
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-mono uppercase tracking-wider">
                    Default Locked: {ACTIVE_GMAIL_EMAIL} (Awaiting Connection)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">
                {relayStatus.envEmailConfigured && relayStatus.smtpVerified === false ? (
                  <span className="text-rose-800 font-semibold">
                    {relayStatus.smtpError ||
                      `Gmail rejected the saved GMAIL_APP_PASSWORD for ${relayStatus.activeSenderEmail}. Update it in Settings → Secrets.`}
                  </span>
                ) : relayStatus.envEmailConfigured ? (
                  <>
                    <strong className="font-mono">{relayStatus.activeSenderEmail}</strong> is
                    permanently connected and verified with Gmail on the server. Every new user
                    signup, password reset, and booking confirmation sends automatically 24/7 — even
                    after 60 minutes or when nobody is logged in.
                  </>
                ) : relayStatus.connected && relayStatus.emailAddress ? (
                  <>
                    New-user registration &amp; password-setup emails are actively sending from{' '}
                    <strong className="font-mono">{relayStatus.emailAddress}</strong> and stay
                    connected across page refreshes. Note: Google browser sessions expire after 60
                    minutes by Google&apos;s security rules — add{' '}
                    <code className="font-mono font-bold">GMAIL_APP_PASSWORD</code> in AI Studio{' '}
                    <strong>Settings → Secrets</strong> below to make{' '}
                    <strong className="font-mono">{ACTIVE_GMAIL_EMAIL}</strong> permanent 24/7
                    forever.
                  </>
                ) : (
                  <>
                    <strong className="font-mono">{ACTIVE_GMAIL_EMAIL}</strong> is permanently set
                    as the default application sender. Sign in with Google above for an immediate
                    session, or add a one-time <code className="font-mono font-bold">GMAIL_APP_PASSWORD</code>{' '}
                    in AI Studio <strong>Settings → Secrets</strong> so{' '}
                    <strong className="font-mono">{ACTIVE_GMAIL_EMAIL}</strong> stays permanently
                    connected 24/7 without ever needing to sign in again.
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!needsAuth && token && !relayStatus.connected && (
                <button
                  type="button"
                  disabled={isUpdatingRelay || isMutatingEmail}
                  onClick={() =>
                    setPendingConfirmation({
                      type: 'activate_registration_relay',
                      email: connectedGoogleEmail || ACTIVE_GMAIL_EMAIL,
                    })
                  }
                  className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Activate Registration Emails</span>
                </button>
              )}

              {relayStatus.serverEmailConfigured && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="email"
                    value={testRegRecipient}
                    onChange={(e) => setTestRegRecipient(e.target.value)}
                    placeholder="test@example.com"
                    aria-label="Test registration email recipient"
                    className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg w-44 focus:outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    disabled={isUpdatingRelay || isMutatingEmail || !testRegRecipient.includes('@')}
                    onClick={() =>
                      setPendingConfirmation({
                        type: 'send_test_registration_email',
                        to: testRegRecipient.trim(),
                        from:
                          relayStatus.activeSenderEmail ||
                          relayStatus.emailAddress ||
                          ACTIVE_GMAIL_EMAIL,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3 h-3" />
                    <span>Send Test Setup Link</span>
                  </button>
                </div>
              )}

              {relayStatus.connected && (
                <button
                  type="button"
                  disabled={isUpdatingRelay}
                  onClick={() => void handleDisconnectRegistrationRelay()}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Disconnect Session
                </button>
              )}
            </div>
          </div>
        </div>

        {errorBanner && (
          <div className="mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-600 hover:text-rose-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {successBanner && (
          <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
            <span className="font-semibold">{successBanner}</span>
            <button
              type="button"
              onClick={() => setSuccessBanner(null)}
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* SECTION 1: GMAIL INBOX, READING PANE & COMPOSE PANEL */}
      {(activeSubTab === 'both' || activeSubTab === 'gmail_hub') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: Gmail Inbox / Sent List + Message Reader */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Inbox className="w-4 h-4 text-rose-600" />
                <h4 className="text-base font-extrabold text-slate-900">
                  Gmail Inbox &amp; Sent Messages ({connectedGoogleEmail || ACTIVE_GMAIL_EMAIL})
                </h4>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                  {(['INBOX', 'SENT', 'ALL'] as const).map((folder) => (
                    <button
                      key={folder}
                      type="button"
                      onClick={() => setActiveFolder(folder)}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                        activeFolder === folder
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {folder === 'INBOX' ? 'Inbox' : folder === 'SENT' ? 'Sent' : 'All Mail'}
                    </button>
                  ))}
                </div>

                {hasLiveInboxSession && (
                  <button
                    type="button"
                    onClick={() => void fetchGmailMessages(token, activeFolder, searchQuery)}
                    disabled={isLoadingMessages}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isLoadingMessages ? 'animate-spin' : ''}`}
                    />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
            </div>

            {/* Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (hasLiveInboxSession) {
                  void fetchGmailMessages(token, activeFolder, searchQuery);
                }
              }}
              className="flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Gmail messages (e.g. client name, booking, consultation)..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={!hasLiveInboxSession || isLoadingMessages}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Search
              </button>
            </form>

            {!hasLiveInboxSession ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-3">
                <Mail className="w-8 h-8 text-rose-600 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-900">
                    {relayStatus.envEmailConfigured
                      ? `Permanent Outgoing Email Active (${ACTIVE_GMAIL_EMAIL})`
                      : `Connect Gmail (${ACTIVE_GMAIL_EMAIL})`}
                  </p>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    {relayStatus.envEmailConfigured
                      ? `Outgoing signup emails and Compose & Send on the right are permanently active 24/7 via ${ACTIVE_GMAIL_EMAIL}. Sign in with Google below only if you also want to browse your live Gmail Inbox.`
                      : 'Click Sign in with Google below to grant permission to read and send emails from your Gmail account and sync your Google Calendar.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAdminGoogleSignIn}
                  disabled={isLoggingIn}
                  className="gsi-material-button inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold shadow-xs cursor-pointer"
                >
                  <div className="gsi-material-button-state" />
                  <div className="gsi-material-button-content-wrapper inline-flex items-center gap-2">
                    <div className="gsi-material-button-icon w-4 h-4 shrink-0">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      Sign in with Google ({ACTIVE_GMAIL_EMAIL})
                    </span>
                  </div>
                </button>
              </div>
            ) : isLoadingMessages ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Loading messages from Gmail ({activeFolder})...
              </div>
            ) : messages.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                No Gmail messages found in {activeFolder}.
              </div>
            ) : (
              <div className="space-y-4">
                {/* Message List */}
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
                  {messages.map((msg) => {
                    const isSelected = selectedMessage?.id === msg.id;
                    return (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => setSelectedMessageId(msg.id)}
                        className={`w-full text-left p-3 transition-colors flex flex-col gap-1 cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white'
                            : msg.isUnread
                              ? 'bg-rose-50/40 hover:bg-slate-50 text-slate-900'
                              : 'bg-white hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold truncate">
                            {msg.isUnread && !isSelected && (
                              <span className="inline-block w-2 h-2 rounded-full bg-rose-600 mr-1.5" />
                            )}
                            {msg.from}
                          </span>
                          <span
                            className={`font-mono text-[10px] shrink-0 ${
                              isSelected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {msg.dateFormatted}
                          </span>
                        </div>
                        <div
                          className={`text-xs font-semibold truncate ${
                            isSelected ? 'text-amber-300' : 'text-slate-900'
                          }`}
                        >
                          {msg.subject}
                        </div>
                        <div
                          className={`text-[11px] truncate ${
                            isSelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {msg.snippet}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Message Reading Pane */}
                {selectedMessage && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-200">
                      <div className="space-y-0.5 min-w-0">
                        <h5 className="text-sm font-bold text-slate-900">
                          {selectedMessage.subject}
                        </h5>
                        <div className="text-[11px] text-slate-600">
                          <strong>From:</strong> {selectedMessage.from}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          <strong>To:</strong> {selectedMessage.to} ·{' '}
                          <span className="font-mono">{selectedMessage.dateFormatted}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePrepareReply(selectedMessage)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                          <span>Reply</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirmation({
                              type: 'trash_email',
                              message: selectedMessage,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Trash</span>
                        </button>
                      </div>
                    </div>

                    <div className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto bg-white p-3 rounded-lg border border-slate-200">
                      {selectedMessage.bodyText || selectedMessage.snippet}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right 5 Columns: Compose & Send Email via Gmail */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-rose-600" />
                <h4 className="text-base font-extrabold text-slate-900">
                  Compose &amp; Send Email via Gmail
                </h4>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {connectedGoogleEmail || ACTIVE_GMAIL_EMAIL}
              </span>
            </div>

            {/* Quick Template Pills */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                1-Click Coaching Email Templates:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_EMAIL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setComposeSubject(tpl.subject);
                      setComposeBody(tpl.body);
                    }}
                    className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3 h-3 inline mr-1 text-rose-600" />
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Client Recipient Selector */}
            {clientEmailSuggestions.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Quick-Select Studio Client Recipient:
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                  {clientEmailSuggestions.map((client) => (
                    <button
                      key={client.email}
                      type="button"
                      onClick={() => setComposeTo(client.email)}
                      className={`px-2 py-1 rounded text-[11px] font-mono border cursor-pointer ${
                        composeTo === client.email
                          ? 'bg-rose-600 text-white border-rose-600 font-bold'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {client.name} ({client.email})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleRequestSendEmail} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  To (Recipient Email Address)
                </label>
                <input
                  type="email"
                  required
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="client@example.com"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  required
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="JSC PT & Performance — Training Update"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Message Body
                </label>
                <textarea
                  rows={6}
                  required
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Write your message to the client..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={isMutatingEmail}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {isMutatingEmail ? 'Sending Email...' : 'Review & Send Email via Gmail'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SECTION 2: TRAINER ADMIN GOOGLE CALENDAR SYNC */}
      {(activeSubTab === 'both' || activeSubTab === 'calendar_sync') && (
        <GoogleCalendarSyncPanel
          currentUser={currentUser}
          bookings={bookings}
          slots={slots}
          defaultLoginHint={ACTIVE_GMAIL_EMAIL}
        />
      )}

      {/* MANDATORY CONFIRMATION MODAL BEFORE SENDING OR TRASHING GMAIL MESSAGES */}
      {pendingConfirmation && (
        <div
          onClick={() => setPendingConfirmation(null)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-slate-900 rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                {pendingConfirmation.type === 'trash_email' ? (
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                ) : (
                  <Send className="w-5 h-5 text-emerald-600 shrink-0" />
                )}
                <h4 className="text-base font-extrabold text-slate-900">
                  {pendingConfirmation.type === 'send_email'
                    ? 'Confirm Sending Gmail Message?'
                    : pendingConfirmation.type === 'trash_email'
                      ? 'Move Email to Gmail Trash?'
                      : pendingConfirmation.type === 'activate_registration_relay'
                        ? 'Activate Automated Registration Emails?'
                        : 'Send Test Password-Setup Email?'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirmation(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingConfirmation.type === 'send_email' && (
              <div className="space-y-2 text-xs text-slate-600">
                <p>
                  Please confirm that you want to send the following email from{' '}
                  <strong className="text-slate-900">
                    {connectedGoogleEmail || ACTIVE_GMAIL_EMAIL}
                  </strong>
                  :
                </p>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div>
                    <strong>To:</strong> <span className="font-mono">{pendingConfirmation.to}</span>
                  </div>
                  <div>
                    <strong>Subject:</strong> {pendingConfirmation.subject}
                  </div>
                  <div className="pt-1.5 border-t border-slate-200 whitespace-pre-wrap text-slate-700 max-h-40 overflow-y-auto">
                    {pendingConfirmation.body}
                  </div>
                </div>
              </div>
            )}

            {pendingConfirmation.type === 'trash_email' && (
              <div className="space-y-2 text-xs text-slate-600">
                <p>
                  Are you sure you want to move this email to your Gmail Trash?
                </p>
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 space-y-1 text-rose-950">
                  <div className="font-bold">{pendingConfirmation.message.subject}</div>
                  <div>From: {pendingConfirmation.message.from}</div>
                  <div className="font-mono text-[11px]">
                    {pendingConfirmation.message.dateFormatted}
                  </div>
                </div>
              </div>
            )}

            {pendingConfirmation.type === 'activate_registration_relay' && (
              <div className="space-y-2 text-xs text-slate-600">
                <p>
                  Allow JSC Personal Training to automatically send new-user registration
                  password-setup links and password reset emails from{' '}
                  <strong className="text-slate-900 font-mono">{pendingConfirmation.email}</strong>{' '}
                  using your connected Google session?
                </p>
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
                  <div>
                    <strong>Sender Account:</strong>{' '}
                    <span className="font-mono">{pendingConfirmation.email}</span>
                  </div>
                  <div>
                    <strong>Triggers Enabled:</strong> New user registration password-setup emails,
                    Forgot My Password links, and booking confirmations.
                  </div>
                  <div className="text-[11px] text-emerald-800 pt-1">
                    Your Google authorization token is held in server memory only and can be
                    disconnected at any time from this panel.
                  </div>
                </div>
              </div>
            )}

            {pendingConfirmation.type === 'send_test_registration_email' && (
              <div className="space-y-2 text-xs text-slate-600">
                <p>
                  Confirm sending a real test registration &amp; password-setup email link to verify
                  delivery?
                </p>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div>
                    <strong>From:</strong>{' '}
                    <span className="font-mono">{pendingConfirmation.from}</span>
                  </div>
                  <div>
                    <strong>To:</strong>{' '}
                    <span className="font-mono">{pendingConfirmation.to}</span>
                  </div>
                  <div>
                    <strong>Subject:</strong> Complete Your JSC Personal Training Registration
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPendingConfirmation(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmPendingAction()}
                className={`px-4 py-2 rounded-lg text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  pendingConfirmation.type === 'trash_email'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {pendingConfirmation.type === 'send_email'
                    ? 'Confirm & Send Email'
                    : pendingConfirmation.type === 'trash_email'
                      ? 'Confirm Move to Trash'
                      : pendingConfirmation.type === 'activate_registration_relay'
                        ? 'Confirm & Activate'
                        : 'Confirm & Send Test Link'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
