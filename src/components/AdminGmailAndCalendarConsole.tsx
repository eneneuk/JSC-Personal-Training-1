import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Inbox,
  KeyRound,
  Mail,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Booking, DiarySlot, MemberProfile } from '../types';
import { ADMIN_EMAIL, getAdminApiAuthToken } from '../firebase';

import { GoogleCalendarSyncPanel } from './GoogleCalendarSyncPanel';
import { formatDateTimeDdMmYyyy } from '../utils/dateFormat';

const SYSTEM_OUTBOUND_EMAIL = 'admin@jscpersonaltraining.co.uk';
const SYSTEM_MAIL_HOST = 'gukm1092.siteground.biz';
const SYSTEM_SMTP_PORT = 465;
const SYSTEM_IMAP_PORT = 993;

interface AdminGmailAndCalendarConsoleProps {
  currentUser: User | null;
  members: MemberProfile[];
  bookings: Booking[];
  slots: DiarySlot[];
  onGoogleSignedIn?: (user: User) => void;
}

interface MailboxMessageSummary {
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

interface ServerImapMessageDetail {
  id: string;
  mailboxPath?: string;
  uid?: number;
  threadId?: string;
  subject?: string;
  from?: string;
  to?: string;
  rawDateIso?: string;
  snippet?: string;
  bodyText?: string;
  isUnread?: boolean;
  labelIds?: string[];
}

type PendingEmailConfirmation =
  | {
      type: 'send_email';
      to: string;
      subject: string;
      body: string;
      threadId?: string;
    }
  | {
      type: 'trash_email';
      message: MailboxMessageSummary;
    }
  | {
      type: 'send_test_registration_email';
      to: string;
      from: string;
    };

interface EmailRelayStatus {
  connected: boolean;
  permanentMode: boolean;
  emailAddress: string | null;
  linkedAtIso: string | null;
  envEmailConfigured: boolean;
  imapConfigured: boolean;
  smtpVerified: boolean | null;
  smtpVerifiedAtIso: string | null;
  smtpError: string | null;
  imapVerified: boolean | null;
  imapVerifiedAtIso: string | null;
  imapError: string | null;
  smtpHost: string;
  smtpPort: number;
  imapHost: string;
  imapPort: number;
  serverEmailConfigured: boolean;
  activeSenderEmail: string;
  defaultSenderEmail: string;
}

interface ScheduledReminderItem {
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

function mapServerMessageToSummary(
  detail: ServerImapMessageDetail,
  fallbackMailbox: string
): MailboxMessageSummary {
  const rawDate = detail.rawDateIso ? new Date(detail.rawDateIso) : new Date();
  const validDate = Number.isFinite(rawDate.getTime()) ? rawDate : new Date();
  const bodyText = (detail.bodyText || detail.snippet || '').trim();
  const labelIds = Array.isArray(detail.labelIds) ? detail.labelIds : [];

  return {
    id: detail.id,
    threadId: detail.threadId || detail.id,
    subject: detail.subject || '(No Subject)',
    from: detail.from || 'Unknown Sender',
    to: detail.to || fallbackMailbox,
    dateFormatted: formatDateTimeDdMmYyyy(validDate),
    rawDateIso: validDate.toISOString(),
    snippet: detail.snippet || bodyText.slice(0, 140),
    bodyText,
    isUnread: Boolean(detail.isUnread) || labelIds.includes('UNREAD'),
    labelIds,
  };
}

export const AdminGmailAndCalendarConsole: React.FC<AdminGmailAndCalendarConsoleProps> = ({
  currentUser,
  members,
  bookings,
  slots,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'email_hub' | 'calendar_sync' | 'both'>('both');
  const [connectedMailboxEmail, setConnectedMailboxEmail] = useState<string>(SYSTEM_OUTBOUND_EMAIL);
  const [mailboxTotalMessages, setMailboxTotalMessages] = useState<number | null>(null);

  // Permanent IMAP Folder & Messages State
  const [activeFolder, setActiveFolder] = useState<'INBOX' | 'SENT' | 'ALL'>('INBOX');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [messages, setMessages] = useState<MailboxMessageSummary[]>([]);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(false);
  const [isMutatingEmail, setIsMutatingEmail] = useState<boolean>(false);
  const [isVerifyingConnection, setIsVerifyingConnection] = useState<boolean>(false);

  // Compose Email State
  const [composeTo, setComposeTo] = useState<string>('');
  const [composeSubject, setComposeSubject] = useState<string>('');
  const [composeBody, setComposeBody] = useState<string>('');

  // Mandatory Confirmation Modal State
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingEmailConfirmation | null>(null);

  // Status Notices
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Permanent Email Status (admin@jscpersonaltraining.co.uk IMAP 993 + SMTP 465)
  const [relayStatus, setRelayStatus] = useState<EmailRelayStatus>({
    connected: false,
    permanentMode: false,
    emailAddress: null,
    linkedAtIso: null,
    envEmailConfigured: false,
    imapConfigured: false,
    smtpVerified: null,
    smtpVerifiedAtIso: null,
    smtpError: null,
    imapVerified: null,
    imapVerifiedAtIso: null,
    imapError: null,
    smtpHost: SYSTEM_MAIL_HOST,
    smtpPort: SYSTEM_SMTP_PORT,
    imapHost: SYSTEM_MAIL_HOST,
    imapPort: SYSTEM_IMAP_PORT,
    serverEmailConfigured: false,
    activeSenderEmail: SYSTEM_OUTBOUND_EMAIL,
    defaultSenderEmail: SYSTEM_OUTBOUND_EMAIL,
  });
  const [isUpdatingRelay, setIsUpdatingRelay] = useState<boolean>(false);
  const [testRegRecipient, setTestRegRecipient] = useState<string>(SYSTEM_OUTBOUND_EMAIL);

  // Automated Client Appointment Reminders (24h & 2h via permanent admin@jscpersonaltraining.co.uk)
  const [remindersEnabled24h, setRemindersEnabled24h] = useState<boolean>(true);
  const [remindersEnabled2h, setRemindersEnabled2h] = useState<boolean>(true);
  const [scheduledReminders, setScheduledReminders] = useState<ScheduledReminderItem[]>([]);
  const [totalAutomatedRemindersSent, setTotalAutomatedRemindersSent] = useState<number>(0);
  const [isSyncingReminders, setIsSyncingReminders] = useState<boolean>(false);
  const [sendingReminderId, setSendingReminderId] = useState<string | null>(null);

  const buildSyncableAppointmentsPayload = useCallback(() => {
    const memberByUid = new Map<string, MemberProfile>();
    members.forEach((m) => {
      if (m.uid) memberByUid.set(m.uid, m);
      if (m.id) memberByUid.set(m.id, m);
    });
    const slotById = new Map<string, DiarySlot>();
    slots.forEach((s) => slotById.set(s.id, s));

    return bookings
      .map((b) => {
        const matchedMember = memberByUid.get(b.userId);
        const clientEmail = (matchedMember?.email || '').trim();
        if (!clientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) return null;
        const matchedSlot = slotById.get(b.slotId);
        return {
          bookingId: b.id,
          bookingReference: b.paymentRef || b.id.slice(0, 10).toUpperCase(),
          clientName: b.userName || matchedMember?.displayName || 'Client',
          clientEmail,
          sessionTitle: b.offerTitle || matchedSlot?.offerTitle || 'Personal Training Session',
          dateIso: b.dateIso || matchedSlot?.dateIso || '',
          startTime: b.startTime || matchedSlot?.startTime || '09:00',
          location: matchedSlot?.location || '10 Park Road, Raunds, Northamptonshire NN9 6JL',
          status: b.status,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [bookings, members, slots]);

  const syncAppointmentReminders = useCallback(async () => {
    const adminToken = getAdminApiAuthToken();
    if (!adminToken) return;
    setIsSyncingReminders(true);
    try {
      const appointments = buildSyncableAppointmentsPayload();
      const resp = await fetch('/api/admin/appointment-reminders/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ appointments }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          enabled24h?: boolean;
          enabled2h?: boolean;
          totalAutomatedSent?: number;
          reminders?: ScheduledReminderItem[];
        };
        if (typeof data.enabled24h === 'boolean') setRemindersEnabled24h(data.enabled24h);
        if (typeof data.enabled2h === 'boolean') setRemindersEnabled2h(data.enabled2h);
        if (typeof data.totalAutomatedSent === 'number') {
          setTotalAutomatedRemindersSent(data.totalAutomatedSent);
        }
        if (Array.isArray(data.reminders)) {
          setScheduledReminders(data.reminders);
        }
      }
    } catch {
      // Ignore transient sync errors
    } finally {
      setIsSyncingReminders(false);
    }
  }, [buildSyncableAppointmentsPayload]);

  useEffect(() => {
    void syncAppointmentReminders();
  }, [syncAppointmentReminders]);

  const handleToggleReminderWindow = async (field: 'enabled24h' | 'enabled2h') => {
    const adminToken = getAdminApiAuthToken();
    if (!adminToken) return;
    const next24 = field === 'enabled24h' ? !remindersEnabled24h : remindersEnabled24h;
    const next2 = field === 'enabled2h' ? !remindersEnabled2h : remindersEnabled2h;
    setRemindersEnabled24h(next24);
    setRemindersEnabled2h(next2);
    try {
      const resp = await fetch('/api/admin/appointment-reminders/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ enabled24h: next24, enabled2h: next2 }),
      });
      if (resp.ok) {
        setSuccessBanner(
          `Automated appointment reminders updated (${next24 ? '24h ON' : '24h OFF'} · ${next2 ? '2h ON' : '2h OFF'}) via ${SYSTEM_OUTBOUND_EMAIL}.`
        );
      }
    } catch {
      // ignore
    }
  };

  const handleSendAppointmentReminderNow = async (reminder: ScheduledReminderItem) => {
    const adminToken = getAdminApiAuthToken();
    if (!adminToken) return;
    setSendingReminderId(reminder.id);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const resp = await fetch('/api/admin/appointment-reminders/send-now', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ reminderId: reminder.id }),
      });
      const data = (await resp.json().catch(() => ({}))) as { error?: string; senderEmail?: string };
      if (!resp.ok) {
        setErrorBanner(data.error || 'Could not dispatch appointment reminder right now.');
      } else {
        setSuccessBanner(
          `Appointment reminder sent to ${reminder.clientName} (${reminder.clientEmail}) from ${data.senderEmail || SYSTEM_OUTBOUND_EMAIL}.`
        );
        void syncAppointmentReminders();
      }
    } catch {
      setErrorBanner('Network error while dispatching appointment reminder.');
    } finally {
      setSendingReminderId(null);
    }
  };

  const handleRemoveScheduledReminder = async (reminderId: string) => {
    const adminToken = getAdminApiAuthToken();
    if (!adminToken) return;
    try {
      const resp = await fetch(`/api/admin/appointment-reminders/${encodeURIComponent(reminderId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (resp.ok) {
        setScheduledReminders((prev) => prev.filter((r) => r.id !== reminderId));
      }
    } catch {
      // ignore
    }
  };

  const fetchRelayStatus = useCallback(async (forceVerify = false) => {
    try {
      const url = forceVerify
        ? '/api/admin/gmail-sender-bridge/status?verify=1'
        : '/api/admin/gmail-sender-bridge/status';
      const resp = await fetch(url);
      if (resp.ok) {
        const data = (await resp.json()) as Partial<EmailRelayStatus>;
        const nextStatus: EmailRelayStatus = {
          connected: Boolean(data.connected),
          permanentMode: Boolean(data.permanentMode),
          emailAddress: data.emailAddress || null,
          linkedAtIso: data.linkedAtIso || null,
          envEmailConfigured: Boolean(data.envEmailConfigured),
          imapConfigured: Boolean(data.imapConfigured),
          smtpVerified: typeof data.smtpVerified === 'boolean' ? data.smtpVerified : null,
          smtpVerifiedAtIso: data.smtpVerifiedAtIso || null,
          smtpError: data.smtpError || null,
          imapVerified: typeof data.imapVerified === 'boolean' ? data.imapVerified : null,
          imapVerifiedAtIso: data.imapVerifiedAtIso || null,
          imapError: data.imapError || null,
          smtpHost: data.smtpHost || SYSTEM_MAIL_HOST,
          smtpPort: typeof data.smtpPort === 'number' ? data.smtpPort : SYSTEM_SMTP_PORT,
          imapHost: data.imapHost || SYSTEM_MAIL_HOST,
          imapPort: typeof data.imapPort === 'number' ? data.imapPort : SYSTEM_IMAP_PORT,
          serverEmailConfigured: Boolean(data.serverEmailConfigured),
          activeSenderEmail: data.activeSenderEmail || SYSTEM_OUTBOUND_EMAIL,
          defaultSenderEmail: data.defaultSenderEmail || SYSTEM_OUTBOUND_EMAIL,
        };
        setRelayStatus(nextStatus);
        if (nextStatus.activeSenderEmail) {
          setConnectedMailboxEmail(nextStatus.activeSenderEmail);
        }
        return nextStatus;
      }
    } catch {
      // ignore transient status poll error
    }
    return null;
  }, []);

  useEffect(() => {
    void fetchRelayStatus(false);
  }, [fetchRelayStatus]);

  const activeMailboxAddress = relayStatus.activeSenderEmail || SYSTEM_OUTBOUND_EMAIL;
  const isMailboxCredentialRejected = Boolean(
    relayStatus.envEmailConfigured &&
      (relayStatus.smtpVerified === false || relayStatus.imapVerified === false)
  );
  const hasPermanentInboxSync = Boolean(
    relayStatus.envEmailConfigured && relayStatus.imapConfigured && !isMailboxCredentialRejected
  );
  const canSendEmails = Boolean(
    relayStatus.envEmailConfigured || relayStatus.serverEmailConfigured
  );

  const fetchMailboxMessages = useCallback(
    async (folder: 'INBOX' | 'SENT' | 'ALL', queryText: string) => {
      setIsLoadingMessages(true);
      setErrorBanner(null);
      try {
        const adminBearer = await getAdminApiAuthToken();
        if (!adminBearer) {
          throw new Error(
            'Admin session expired. Please sign in again as Trainer Admin to view synced messages.'
          );
        }

        const params = new URLSearchParams({ folder });
        if (queryText.trim()) params.set('q', queryText.trim());

        const proxyRes = await fetch(
          `/api/admin/gmail-sender-bridge/messages?${params.toString()}`,
          {
            headers: { Authorization: `Bearer ${adminBearer}` },
          }
        );

        const proxyData = (await proxyRes.json().catch(() => ({}))) as {
          ok?: boolean;
          needsSecretSetup?: boolean;
          error?: string;
          emailAddress?: string;
          messagesTotal?: number | null;
          messages?: ServerImapMessageDetail[];
        };

        if (!proxyRes.ok) {
          if (proxyRes.status === 401 || proxyData.needsSecretSetup) {
            await fetchRelayStatus(false);
          }
          throw new Error(
            proxyData.error ||
              `Could not sync messages for ${activeMailboxAddress} (HTTP ${proxyRes.status}).`
          );
        }

        const resolvedMailbox = proxyData.emailAddress || activeMailboxAddress;
        setConnectedMailboxEmail(resolvedMailbox);
        if (typeof proxyData.messagesTotal === 'number') {
          setMailboxTotalMessages(proxyData.messagesTotal);
        }

        const resolvedMessages = (proxyData.messages || []).map((detail) =>
          mapServerMessageToSummary(detail, resolvedMailbox)
        );
        setMessages(resolvedMessages);
        setSelectedMessageId((prev) =>
          prev && resolvedMessages.some((m) => m.id === prev)
            ? prev
            : resolvedMessages[0]?.id || null
        );
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : `Unable to sync ${activeMailboxAddress} inbox messages.`
        );
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [activeMailboxAddress, fetchRelayStatus]
  );

  useEffect(() => {
    if (hasPermanentInboxSync) {
      void fetchMailboxMessages(activeFolder, searchQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPermanentInboxSync, activeFolder]);

  const handleVerifyAndRefreshMailbox = async () => {
    setIsVerifyingConnection(true);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const updated = await fetchRelayStatus(true);
      if (updated?.envEmailConfigured && updated.imapVerified !== false) {
        await fetchMailboxMessages(activeFolder, searchQuery);
        if (updated.smtpVerified !== false) {
          setSuccessBanner(
            `Permanent login verified for ${updated.activeSenderEmail} (${updated.imapHost} · IMAP ${updated.imapPort} / SMTP ${updated.smtpPort}).`
          );
        }
      }
    } finally {
      setIsVerifyingConnection(false);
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
        rawEmail !== SYSTEM_OUTBOUND_EMAIL.toLowerCase() &&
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
      setErrorBanner(
        `Add ADMIN_EMAIL_PASSWORD for ${SYSTEM_OUTBOUND_EMAIL} (${SYSTEM_MAIL_HOST}:${SYSTEM_SMTP_PORT}) in Settings → Secrets or hosting Environment Variables before sending emails.`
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

    setPendingConfirmation({
      type: 'send_email',
      to: cleanTo,
      subject: cleanSubject,
      body: cleanBody,
    });
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingConfirmation) return;
    const action = pendingConfirmation;
    setPendingConfirmation(null);

    const adminBearer = await getAdminApiAuthToken();
    if (!adminBearer) {
      setErrorBanner('Please sign in as an admin before performing this action.');
      return;
    }

    setIsMutatingEmail(true);
    setErrorBanner(null);
    setSuccessBanner(null);

    try {
      if (action.type === 'send_email') {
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
          }),
        });
        const sendData = (await sendRes.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          message?: string;
          senderEmail?: string;
        };
        if (!sendRes.ok || !sendData.ok) {
          throw new Error(sendData.error || `Could not send email from ${SYSTEM_OUTBOUND_EMAIL}.`);
        }
        setSuccessBanner(
          sendData.message ||
            `Email "${action.subject}" sent to ${action.to} from ${sendData.senderEmail || SYSTEM_OUTBOUND_EMAIL}!`
        );
        setComposeSubject('');
        setComposeBody('');
        if (hasPermanentInboxSync && (activeFolder === 'SENT' || activeFolder === 'ALL')) {
          await fetchMailboxMessages(activeFolder, searchQuery);
        }
      } else if (action.type === 'trash_email') {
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
          throw new Error(
            trashData.error || `Could not move email to Trash (HTTP ${trashRes.status}).`
          );
        }
        setSuccessBanner(`Moved "${action.message.subject}" to Trash.`);
        await fetchMailboxMessages(activeFolder, searchQuery);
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
          await fetchRelayStatus(false);
          setSuccessBanner(
            testData.message ||
              `Test registration & password-setup email sent from ${action.from} to ${action.to}!`
          );
          if (hasPermanentInboxSync) {
            await fetchMailboxMessages(activeFolder, searchQuery);
          }
        } finally {
          setIsUpdatingRelay(false);
        }
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Email operation failed.');
    } finally {
      setIsMutatingEmail(false);
    }
  };

  const handlePrepareReply = (msg: MailboxMessageSummary) => {
    const emailMatch = msg.from.match(/<([^>]+)>/);
    const replyAddress = emailMatch ? emailMatch[1] : msg.from;
    setComposeTo(replyAddress);
    setComposeSubject(
      msg.subject.toLowerCase().startsWith('re:') ? msg.subject : `Re: ${msg.subject}`
    );
    setComposeBody(
      `\n\n--- On ${msg.dateFormatted}, ${msg.from} wrote: ---\n${msg.bodyText.slice(0, 600)}`
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Admin Email & Calendar Command Header */}
      <div className="rounded-2xl border-2 border-slate-900 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col gap-4 pb-4 border-b border-slate-100">
          <div className="w-full space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-mono uppercase tracking-wider font-extrabold">
                <Mail className="w-3.5 h-3.5" />
                <span>Admin Email Hub</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-mono font-bold">
                <KeyRound className="w-3 h-3 text-rose-600" />
                <span>Permanent Mailbox: {activeMailboxAddress}</span>
              </span>
              {relayStatus.envEmailConfigured && !isMailboxCredentialRejected ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-100" />
                  <span>
                    Permanent 24/7 IMAP + SMTP Active ({activeMailboxAddress})
                  </span>
                </span>
              ) : isMailboxCredentialRejected ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                  <span>ADMIN_EMAIL_PASSWORD Rejected — Check Secret</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Add ADMIN_EMAIL_PASSWORD in Secrets to Sync {SYSTEM_OUTBOUND_EMAIL}</span>
                </span>
              )}
            </div>

            <h3 className="w-full font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
              Email Inbox, Dispatch ({activeMailboxAddress}) &amp; Calendar Sync
            </h3>
            <p className="w-full text-xs text-slate-600">
              Permanently logged into <strong className="font-mono">{activeMailboxAddress}</strong>{' '}
              via SiteGround <span className="font-mono">{relayStatus.imapHost}</span> (Incoming
              IMAP Port <span className="font-mono">{relayStatus.imapPort}</span> · Outgoing SMTP
              Port <span className="font-mono">{relayStatus.smtpPort}</span>). Every registration,
              password reset, booking confirmation, inbox reply, and client email stays connected
              24/7 with no 60-minute Google OAuth expiration.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => void handleVerifyAndRefreshMailbox()}
              disabled={isVerifyingConnection || isLoadingMessages}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border-2 border-slate-900 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isVerifyingConnection || isLoadingMessages ? 'animate-spin' : ''
                }`}
              />
              <span>
                {isVerifyingConnection
                  ? 'Verifying IMAP & SMTP...'
                  : 'Verify Connection & Sync Inbox'}
              </span>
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
                Email + Calendar
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('email_hub')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeSubTab === 'email_hub'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Email Only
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

        {/* Active Mailbox Bar */}
        <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Permanent Mailbox Login:</span>
              <code className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-slate-900 font-bold">
                {activeMailboxAddress}
              </code>
              <span className="text-[11px] text-slate-500 font-mono">
                ({relayStatus.imapHost} · IMAP {relayStatus.imapPort} / SMTP {relayStatus.smtpPort})
              </span>
            </span>
          </div>

          {mailboxTotalMessages !== null && hasPermanentInboxSync && (
            <span className="font-mono text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md font-bold">
              Synced · {mailboxTotalMessages.toLocaleString()} Messages in Folder
            </span>
          )}
        </div>

        {/* Automated New-User Registration & Generic Communications Email Status */}
        <div
          className={`mt-3 p-4 rounded-xl border space-y-3 text-xs ${
            relayStatus.serverEmailConfigured && !isMailboxCredentialRejected
              ? 'bg-emerald-50/70 border-emerald-200'
              : isMailboxCredentialRejected
                ? 'bg-rose-50/80 border-rose-200'
                : 'bg-amber-50/80 border-amber-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 font-bold text-slate-900">
                {relayStatus.serverEmailConfigured && !isMailboxCredentialRejected ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : isMailboxCredentialRejected ? (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span>Permanent Inbox Sync &amp; Automated Sender:</span>
                {relayStatus.envEmailConfigured && !isMailboxCredentialRejected ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-mono uppercase tracking-wider">
                    Permanent 24/7 Active ({activeMailboxAddress})
                  </span>
                ) : isMailboxCredentialRejected ? (
                  <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono uppercase tracking-wider">
                    Mailbox Password Rejected
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-mono uppercase tracking-wider">
                    Pre-Configured: {SYSTEM_OUTBOUND_EMAIL} (Awaiting Password Secret)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">
                {isMailboxCredentialRejected ? (
                  <span className="text-rose-800 font-semibold">
                    {relayStatus.imapError ||
                      relayStatus.smtpError ||
                      `Mail server (${relayStatus.imapHost}) rejected ADMIN_EMAIL_PASSWORD for ${activeMailboxAddress}. Update it in Settings → Secrets or hosting Environment Variables.`}
                  </span>
                ) : relayStatus.envEmailConfigured ? (
                  <>
                    <strong className="font-mono">{activeMailboxAddress}</strong> is permanently
                    logged in over TLS on{' '}
                    <span className="font-mono">
                      {relayStatus.imapHost} (IMAP {relayStatus.imapPort} &amp; SMTP{' '}
                      {relayStatus.smtpPort})
                    </span>
                    . New user signups, password resets, booking confirmations, and inbox/sent sync
                    stay active 24/7.
                  </>
                ) : (
                  <>
                    Incoming server <span className="font-mono">{SYSTEM_MAIL_HOST}</span> (IMAP{' '}
                    <span className="font-mono">{SYSTEM_IMAP_PORT}</span>), outgoing server{' '}
                    <span className="font-mono">{SYSTEM_MAIL_HOST}</span> (SMTP{' '}
                    <span className="font-mono">{SYSTEM_SMTP_PORT}</span>), and address{' '}
                    <strong className="font-mono">{SYSTEM_OUTBOUND_EMAIL}</strong> are pre-filled.
                    Add <code className="font-mono font-bold">ADMIN_EMAIL_PASSWORD</code> in{' '}
                    <strong>Settings → Secrets</strong> and{' '}
                    <strong>SiteGround → Environment Variables</strong> with just your mailbox
                    password to activate permanent Inbox &amp; automated sending.
                  </>
                )}
              </p>
            </div>

            {relayStatus.serverEmailConfigured && (
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className="text-[10px] font-mono text-slate-600">
                  From: <strong className="text-slate-900">{activeMailboxAddress}</strong> → Send Test To:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="email"
                    value={testRegRecipient}
                    onChange={(e) => setTestRegRecipient(e.target.value)}
                    placeholder="recipient@example.com"
                    aria-label="Test registration email recipient"
                    className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg w-56 focus:outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    disabled={isUpdatingRelay || isMutatingEmail || !testRegRecipient.includes('@')}
                    onClick={() =>
                      setPendingConfirmation({
                        type: 'send_test_registration_email',
                        to: testRegRecipient.trim(),
                        from: activeMailboxAddress,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3 h-3" />
                    <span>Send Test Setup Link</span>
                  </button>
                </div>
              </div>
            )}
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

      {/* SECTION 1: PERMANENT MAILBOX INBOX, READING PANE & COMPOSE PANEL */}
      {(activeSubTab === 'both' || activeSubTab === 'email_hub') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: Inbox / Sent List + Message Reader */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Inbox className="w-4 h-4 text-rose-600" />
                <h4 className="text-base font-extrabold text-slate-900">
                  Inbox &amp; Sent Messages ({connectedMailboxEmail})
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

                {hasPermanentInboxSync && (
                  <button
                    type="button"
                    onClick={() => void fetchMailboxMessages(activeFolder, searchQuery)}
                    disabled={isLoadingMessages}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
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
                if (hasPermanentInboxSync) {
                  void fetchMailboxMessages(activeFolder, searchQuery);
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
                  placeholder={`Search ${connectedMailboxEmail} messages (e.g. client name, booking, registration)...`}
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={!hasPermanentInboxSync || isLoadingMessages}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Search
              </button>
            </form>

            {!hasPermanentInboxSync ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-left">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <KeyRound className="w-5 h-5 text-amber-600 shrink-0" />
                  <span>
                    {isMailboxCredentialRejected
                      ? `Check ADMIN_EMAIL_PASSWORD for ${activeMailboxAddress}`
                      : `Permanent Mailbox Pre-Configured (${SYSTEM_OUTBOUND_EMAIL})`}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isMailboxCredentialRejected
                    ? relayStatus.imapError ||
                      relayStatus.smtpError ||
                      `The mail server at ${relayStatus.imapHost} rejected the password stored in ADMIN_EMAIL_PASSWORD. Update it in Settings → Secrets / SiteGround Environment Variables, then click Verify Connection & Sync Inbox.`
                    : `All server settings for ${SYSTEM_OUTBOUND_EMAIL} are pre-filled below. Add ADMIN_EMAIL_PASSWORD to Settings → Secrets (and SiteGround Environment Variables on your live server) so this panel stays permanently logged in.`}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono bg-white p-3 rounded-lg border border-slate-200 text-slate-700">
                  <div>
                    <strong>Mailbox:</strong> {SYSTEM_OUTBOUND_EMAIL}
                  </div>
                  <div>
                    <strong>Secret Key:</strong> ADMIN_EMAIL_PASSWORD
                  </div>
                  <div>
                    <strong>Incoming IMAP:</strong> {SYSTEM_MAIL_HOST}:{SYSTEM_IMAP_PORT} (TLS)
                  </div>
                  <div>
                    <strong>Outgoing SMTP:</strong> {SYSTEM_MAIL_HOST}:{SYSTEM_SMTP_PORT} (TLS)
                  </div>
                </div>
              </div>
            ) : isLoadingMessages ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Syncing messages from {connectedMailboxEmail} ({activeFolder})...
              </div>
            ) : messages.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                No messages found in {activeFolder} for {connectedMailboxEmail}.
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

          {/* Right 5 Columns: Compose & Send Email via admin@jscpersonaltraining.co.uk */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-rose-600" />
                <h4 className="text-base font-extrabold text-slate-900">
                  Compose &amp; Send Client Email
                </h4>
              </div>
              <span className="text-[11px] font-mono text-slate-600 font-semibold">
                {activeMailboxAddress}
              </span>
            </div>

            {/* Quick Template Buttons */}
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
                  {isMutatingEmail
                    ? 'Sending Email...'
                    : `Review & Send from ${activeMailboxAddress}`}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SECTION 1B: AUTOMATED CLIENT APPOINTMENT REMINDERS (24/7 via admin@jscpersonaltraining.co.uk) */}
      {(activeSubTab === 'both' || activeSubTab === 'email_hub') && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-900 text-amber-300 text-[11px] font-mono uppercase tracking-wider font-bold">
                  <Bell className="w-3.5 h-3.5" />
                  <span>24/7 Appointment Reminders</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                  <Clock className="w-3 h-3" />
                  <span>{totalAutomatedRemindersSent} auto-sent</span>
                </span>
              </div>
              <h4 className="text-base font-extrabold text-slate-900">
                Automated Client Appointment Reminders ({activeMailboxAddress})
              </h4>
              <p className="text-xs text-slate-600">
                Runs continuously on the server using your permanent{' '}
                <strong className="font-mono">{SYSTEM_OUTBOUND_EMAIL}</strong> SMTP pool (
                <span className="font-mono">
                  {SYSTEM_MAIL_HOST}:{SYSTEM_SMTP_PORT}
                </span>
                ) to email clients automatically 24 hours and 2 hours before every booked session.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleReminderWindow('enabled24h')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  remindersEnabled24h
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-slate-100 text-slate-600 border-slate-300'
                }`}
              >
                24h Auto-Reminder: {remindersEnabled24h ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => void handleToggleReminderWindow('enabled2h')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  remindersEnabled2h
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-slate-100 text-slate-600 border-slate-300'
                }`}
              >
                2h Auto-Reminder: {remindersEnabled2h ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => void syncAppointmentReminders()}
                disabled={isSyncingReminders}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingReminders ? 'animate-spin' : ''}`} />
                <span>Sync Diary Bookings</span>
              </button>
            </div>
          </div>

          {scheduledReminders.filter((r) => r.status === 'scheduled').length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              No upcoming booked client appointments are currently queued. Any new client booking
              or synced diary appointment with a client email is automatically added here for
              24-hour and 2-hour email reminders from{' '}
              <strong className="font-mono">{SYSTEM_OUTBOUND_EMAIL}</strong>.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {scheduledReminders
                .filter((r) => r.status === 'scheduled')
                .slice(0, 12)
                .map((rem) => (
                  <div
                    key={rem.id}
                    className="p-3.5 bg-white hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          {rem.clientName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {rem.clientEmail}
                        </span>
                      </div>
                      <div className="text-xs text-slate-700 font-semibold">
                        {rem.sessionTitle} · <span className="font-mono">{rem.displayDateTime}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-bold">
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            rem.sent24hAtIso
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {rem.sent24hAtIso ? '24h Sent' : '24h Queued'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            rem.sent2hAtIso
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {rem.sent2hAtIso ? '2h Sent' : '2h Queued'}
                        </span>
                        {rem.lastManualSentAtIso && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                            Manual Reminder Sent
                          </span>
                        )}
                        {rem.lastError && (
                          <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 truncate max-w-xs">
                            {rem.lastError}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={sendingReminderId === rem.id}
                        onClick={() => void handleSendAppointmentReminderNow(rem)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3 h-3" />
                        <span>
                          {sendingReminderId === rem.id ? 'Sending...' : 'Send Reminder Now'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveScheduledReminder(rem.id)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
                        title="Remove from reminder queue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: TRAINER ADMIN GOOGLE CALENDAR SYNC */}
      {(activeSubTab === 'both' || activeSubTab === 'calendar_sync') && (
        <GoogleCalendarSyncPanel
          currentUser={currentUser}
          bookings={bookings}
          slots={slots}
          defaultLoginHint={ADMIN_EMAIL}
        />
      )}

      {/* MANDATORY CONFIRMATION MODAL BEFORE SENDING OR TRASHING MESSAGES */}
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
                    ? 'Confirm Sending Client Email?'
                    : pendingConfirmation.type === 'trash_email'
                      ? 'Move Email to Trash?'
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
                  <strong className="text-slate-900 font-mono">{activeMailboxAddress}</strong>:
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
                  Are you sure you want to move this email to Trash in{' '}
                  <strong className="font-mono text-slate-900">{connectedMailboxEmail}</strong>?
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
