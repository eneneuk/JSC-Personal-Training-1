import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  Filter,
  Landmark,
  Plus,
  PoundSterling,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { Booking, MemberProfile } from '../types';
import {
  EMAIL_AUTH_STATE_EVENT,
  loadLocalEmailAccounts,
  loadPayingSubscriberEmails,
} from '../firebase';
import {
  loadSentBookingConfirmationEmails,
  SentBookingEmailRecord,
} from '../utils/bookingConfirmationEmail';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';

export type IncomeLineCategory =
  | 'pt_1to1'
  | 'group_duo_intro'
  | 'training_block'
  | 'paid_access'
  | 'other_pt_income';

export type AccountPaymentStatus = 'paid' | 'pending' | 'refunded';

export type AccountPaymentMethod =
  | 'Card / Stripe'
  | 'Bank Transfer (BACS)'
  | 'Cash'
  | 'Subscription Auto-Bill'
  | 'Package Credit';

export interface ManualAccountLedgerEntry {
  id: string;
  dateIso: string;
  createdAtIso: string;
  clientName: string;
  clientEmail: string;
  lineCategory: IncomeLineCategory;
  description: string;
  paymentMethod: AccountPaymentMethod;
  paymentRef: string;
  amountPence: number;
  status: AccountPaymentStatus;
  notes?: string;
}

export interface UnifiedAccountLedgerRow {
  id: string;
  source: 'booking' | 'email_receipt' | 'paying_user_subscription' | 'manual_entry';
  dateIso: string;
  sortTimestampMs: number;
  clientName: string;
  clientEmail: string;
  lineCategory: IncomeLineCategory;
  description: string;
  paymentMethod: AccountPaymentMethod;
  paymentRef: string;
  amountPence: number;
  status: AccountPaymentStatus;
  notes?: string;
  spotsCount?: number;
  isRecurringMonthly?: boolean;
}

interface AdminAccountsPanelProps {
  bookings: Booking[];
  members: MemberProfile[];
  adminEmail: string;
  onNavigateToAdminTab?: (tab: 'diary_7day_overview' | 'user_access' | 'schedule_pricing') => void;
  onStatusNotice?: (message: string) => void;
}

const ACCOUNTS_MANUAL_LEDGER_STORAGE_KEY = 'jsc_admin_accounts_manual_ledger_v1';
const ACCOUNTS_STATUS_OVERRIDES_STORAGE_KEY = 'jsc_admin_accounts_status_overrides_v1';
export const ACCOUNTS_LEDGER_UPDATED_EVENT = 'jsc-accounts-ledger-updated';
const PAYING_USER_MONTHLY_PRICE_PENCE = 1299; // £12.99 / month

const INCOME_LINE_META: Record<
  IncomeLineCategory,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    barClass: string;
    description: string;
  }
> = {
  pt_1to1: {
    label: '1-to-1 Personal Training',
    shortLabel: '1-to-1 PT',
    badgeClass: 'bg-slate-900 text-amber-300 border-slate-800',
    barClass: 'bg-amber-500',
    description: 'Private 1-to-1 coaching sessions in Rushden / Raunds',
  },
  group_duo_intro: {
    label: 'Group, Duo & Intro Classes (£6/hr)',
    shortLabel: 'Group / Duo / Intro',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    barClass: 'bg-emerald-600',
    description: 'Raunds £6/hr classes, Introduction sessions, Duo & Run Club',
  },
  training_block: {
    label: 'Training Blocks & Coaching Packs',
    shortLabel: 'Training Blocks',
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
    barClass: 'bg-indigo-600',
    description: 'Prepaid multi-session blocks & transformation coaching packages',
  },
  paid_access: {
    label: 'Paid Access Income (£12.99/mo)',
    shortLabel: 'Paid Access (£12.99)',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    barClass: 'bg-rose-600',
    description: 'Monthly digital platform subscriptions (Meal Planner, Meal AI & GPS Trackers)',
  },
  other_pt_income: {
    label: 'Other / Manual Coaching Income',
    shortLabel: 'Other Income',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    barClass: 'bg-slate-700',
    description: 'Bespoke nutrition plans, cash top-ups, assessments & studio add-ons',
  },
};

function formatGBPFromPence(pence: number): string {
  const value = (pence || 0) / 100;
  return `£${value.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function classifyBookingIncomeLine(booking: Booking): IncomeLineCategory {
  const titleLower = (booking.offerTitle || '').toLowerCase();
  const paidPence = booking.amountPaidPence || 0;

  if (
    titleLower.includes('block') ||
    titleLower.includes('pack') ||
    titleLower.includes('10-session') ||
    titleLower.includes('8-week') ||
    titleLower.includes('6-session') ||
    paidPence >= 9500
  ) {
    return 'training_block';
  }

  if (
    booking.bookingType === 'duo' ||
    booking.bookingType === 'group' ||
    titleLower.includes('raunds') ||
    titleLower.includes('intro') ||
    titleLower.includes('group') ||
    titleLower.includes('duo') ||
    titleLower.includes('circuit') ||
    titleLower.includes('run club') ||
    titleLower.includes('parkrun') ||
    paidPence === 600
  ) {
    return 'group_duo_intro';
  }

  return 'pt_1to1';
}

function classifyEmailReceiptIncomeLine(rec: SentBookingEmailRecord): IncomeLineCategory {
  const titleLower = `${rec.sessionTitle || ''} ${rec.sessionCategory || ''}`.toLowerCase();
  const amountPence = Math.round((rec.amountPaidGbp || 0) * 100);
  if (titleLower.includes('paid access') || titleLower.includes('subscription') || amountPence === 1299) {
    return 'paid_access';
  }
  if (titleLower.includes('block') || titleLower.includes('pack') || amountPence >= 9500) {
    return 'training_block';
  }
  if (
    titleLower.includes('raunds') ||
    titleLower.includes('group') ||
    titleLower.includes('duo') ||
    titleLower.includes('intro') ||
    amountPence === 600
  ) {
    return 'group_duo_intro';
  }
  return 'pt_1to1';
}

function loadManualLedgerEntries(): ManualAccountLedgerEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_MANUAL_LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveManualLedgerEntries(entries: ManualAccountLedgerEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACCOUNTS_MANUAL_LEDGER_STORAGE_KEY, JSON.stringify(entries));
    window.dispatchEvent(new CustomEvent(ACCOUNTS_LEDGER_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

function loadStatusOverrides(): Record<string, AccountPaymentStatus> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STATUS_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveStatusOverrides(overrides: Record<string, AccountPaymentStatus>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACCOUNTS_STATUS_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore storage errors
  }
}

export const AdminAccountsPanel: React.FC<AdminAccountsPanelProps> = ({
  bookings,
  members,
  adminEmail,
  onNavigateToAdminTab,
  onStatusNotice,
}) => {
  const [refreshTick, setRefreshTick] = useState(0);
  const [manualEntries, setManualEntries] = useState<ManualAccountLedgerEntry[]>(() =>
    loadManualLedgerEntries()
  );
  const [statusOverrides, setStatusOverrides] = useState<Record<string, AccountPaymentStatus>>(() =>
    loadStatusOverrides()
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [periodFilter, setPeriodFilter] = useState<
    'all' | 'this_month' | 'last_30_days' | 'last_7_days'
  >('all');
  const [lineFilter, setLineFilter] = useState<'all' | IncomeLineCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountPaymentStatus>('all');
  const [includeZeroValueBookings, setIncludeZeroValueBookings] = useState<boolean>(false);

  // Log Payment Composer
  const [showAddIncomeForm, setShowAddIncomeForm] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newLineCategory, setNewLineCategory] = useState<IncomeLineCategory>('paid_access');
  const [newDescription, setNewDescription] = useState('Monthly Paid Access Subscription (£12.99/mo)');
  const [newAmountGbp, setNewAmountGbp] = useState('12.99');
  const [newPaymentMethod, setNewPaymentMethod] =
    useState<AccountPaymentMethod>('Card / Stripe');
  const [newPaymentRef, setNewPaymentRef] = useState('');
  const [newDateIso, setNewDateIso] = useState<string>(() => getTodayIsoLocal());
  const [newPaymentStatus, setNewPaymentStatus] = useState<AccountPaymentStatus>('paid');
  const [newNotes, setNewNotes] = useState('');
  const [localBanner, setLocalBanner] = useState<string | null>(null);

  useEffect(() => {
    const syncAll = () => {
      setManualEntries(loadManualLedgerEntries());
      setStatusOverrides(loadStatusOverrides());
      setRefreshTick((t) => t + 1);
    };
    window.addEventListener(EMAIL_AUTH_STATE_EVENT, syncAll);
    window.addEventListener('jsc-booking-email-sent', syncAll);
    window.addEventListener(ACCOUNTS_LEDGER_UPDATED_EVENT, syncAll);
    return () => {
      window.removeEventListener(EMAIL_AUTH_STATE_EVENT, syncAll);
      window.removeEventListener('jsc-booking-email-sent', syncAll);
      window.removeEventListener(ACCOUNTS_LEDGER_UPDATED_EVENT, syncAll);
    };
  }, []);

  const flashNotice = (msg: string) => {
    setLocalBanner(msg);
    onStatusNotice?.(msg);
    window.setTimeout(() => {
      setLocalBanner((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  // Discover all active Paying Users (£12.99/month Paid Access subscribers) across members & auth accounts
  const activePayingSubscribers = useMemo(() => {
    const accounts = loadLocalEmailAccounts();
    const payingSubscriberEmails = new Set(
      loadPayingSubscriberEmails().map((e) => e.trim().toLowerCase())
    );
    const byEmail = new Map<
      string,
      { uid: string; displayName: string; email: string; joinedIso: string }
    >();

    const todayIso = getTodayIsoLocal();

    accounts.forEach((acc) => {
      const cleanEmail = (acc.email || '').trim().toLowerCase();
      if (!cleanEmail) return;
      if (acc.accessTier === 'paying_user' || payingSubscriberEmails.has(cleanEmail)) {
        const d = new Date(acc.verifiedAt || acc.createdAt || Date.now());
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        byEmail.set(cleanEmail, {
          uid: acc.uid,
          displayName: acc.displayName || cleanEmail.split('@')[0],
          email: cleanEmail,
          joinedIso: iso || todayIso,
        });
      }
    });

    members.forEach((m) => {
      const cleanEmail = (m.email || '').trim().toLowerCase();
      if (
        m.accessTier === 'paying_user' ||
        (cleanEmail && payingSubscriberEmails.has(cleanEmail))
      ) {
        const key = cleanEmail || m.uid;
        if (!byEmail.has(key)) {
          byEmail.set(key, {
            uid: m.uid,
            displayName: m.displayName || 'Paying Subscriber',
            email: cleanEmail || 'subscriber@collettpt.co.uk',
            joinedIso: todayIso,
          });
        }
      }
    });

    payingSubscriberEmails.forEach((cleanEmail) => {
      if (!cleanEmail || byEmail.has(cleanEmail)) return;
      byEmail.set(cleanEmail, {
        uid: `sub_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`,
        displayName: cleanEmail.split('@')[0],
        email: cleanEmail,
        joinedIso: todayIso,
      });
    });

    return Array.from(byEmail.values());
  }, [members, refreshTick]);

  // Unified accounting ledger combining Bookings, Booking Payment Receipts, Active Paid Access Subscriptions & Manual Entries
  const allLedgerRows = useMemo<UnifiedAccountLedgerRow[]>(() => {
    const rows: UnifiedAccountLedgerRow[] = [];
    const seenPaymentRefs = new Set<string>();

    const memberByUid = new Map<string, MemberProfile>();
    const memberByName = new Map<string, MemberProfile>();
    members.forEach((m) => {
      memberByUid.set(m.uid, m);
      if (m.displayName) {
        memberByName.set(m.displayName.toLowerCase(), m);
      }
    });

    // 1. All Bookings
    bookings.forEach((b) => {
      const amountPence = Math.max(0, Math.round(b.amountPaidPence || 0));
      const matchedMember =
        memberByUid.get(b.userId) || memberByName.get((b.userName || '').toLowerCase());
      const defaultStatus: AccountPaymentStatus =
        b.status === 'cancelled'
          ? 'refunded'
          : amountPence > 0
            ? 'paid'
            : 'paid';

      const rowId = `acc_bk_${b.id}`;
      const effectiveStatus = statusOverrides[rowId] || defaultStatus;
      const lineCategory = classifyBookingIncomeLine(b);
      const refUpper = String(b.paymentRef || b.id || 'BK').toUpperCase();
      seenPaymentRefs.add(refUpper);

      const dateIso = b.dateIso || getTodayIsoLocal();
      const ts = new Date(`${dateIso}T${String(b.startTime || '09:00').slice(0, 5)}:00`).getTime();

      rows.push({
        id: rowId,
        source: 'booking',
        dateIso,
        sortTimestampMs: Number.isFinite(ts) ? ts : Date.now(),
        clientName: b.userName || matchedMember?.displayName || 'Booked Client',
        clientEmail: matchedMember?.email || '',
        lineCategory,
        description: `${b.offerTitle || 'Training Session'}${
          (b.spotsBooked || 1) > 1 ? ` (${b.spotsBooked} spots)` : ''
        }${b.partnerName ? ` · Partner: ${b.partnerName}` : ''}`,
        paymentMethod: amountPence > 0 ? 'Card / Stripe' : 'Package Credit',
        paymentRef: refUpper,
        amountPence,
        status: effectiveStatus,
        spotsCount: b.spotsBooked || 1,
        notes: `${String(b.bookingType || 'individual').toUpperCase()} booking · ${b.startTime || 'Scheduled'}`,
      });
    });

    // 2. Sent Booking Confirmation Email Receipts (catches any checkout payments not matched in `bookings`)
    const emailReceipts = loadSentBookingConfirmationEmails();
    emailReceipts.forEach((rec) => {
      const refUpper = (rec.paymentReference || rec.bookingReference || rec.id).toUpperCase();
      if (seenPaymentRefs.has(refUpper)) return;
      const amountPence = Math.round((rec.amountPaidGbp || 0) * 100);
      if (amountPence <= 0) return;

      const rowId = `acc_rcp_${rec.id}`;
      const defaultStatus: AccountPaymentStatus = rec.paymentStatus?.toLowerCase().includes('refund')
        ? 'refunded'
        : rec.paymentStatus?.toLowerCase().includes('pending')
          ? 'pending'
          : 'paid';
      const effectiveStatus = statusOverrides[rowId] || defaultStatus;
      const sentDateIso = (rec.sentAtIso || '').slice(0, 10) || getTodayIsoLocal();
      const ts = new Date(rec.sentAtIso || Date.now()).getTime();

      rows.push({
        id: rowId,
        source: 'email_receipt',
        dateIso: sentDateIso,
        sortTimestampMs: Number.isFinite(ts) ? ts : Date.now(),
        clientName: rec.clientName || 'Client',
        clientEmail: rec.clientEmail || '',
        lineCategory: classifyEmailReceiptIncomeLine(rec),
        description: rec.sessionTitle || 'Booked Coaching Session',
        paymentMethod: 'Card / Stripe',
        paymentRef: refUpper,
        amountPence,
        status: effectiveStatus,
        spotsCount: rec.spotsBooked || 1,
        notes: rec.location || 'Payment confirmation receipt logged',
      });
    });

    // 3. Manual / Logged Payments & Paid Access Ledger Entries
    const loggedPaidAccessEmails = new Set<string>();
    manualEntries.forEach((entry) => {
      const rowId = `acc_man_${entry.id}`;
      const effectiveStatus = statusOverrides[rowId] || entry.status;
      if (entry.lineCategory === 'paid_access' && entry.clientEmail) {
        loggedPaidAccessEmails.add(entry.clientEmail.trim().toLowerCase());
      }
      const ts = new Date(`${entry.dateIso || getTodayIsoLocal()}T12:00:00`).getTime();
      rows.push({
        id: rowId,
        source: 'manual_entry',
        dateIso: entry.dateIso || getTodayIsoLocal(),
        sortTimestampMs: Number.isFinite(ts) ? ts : Date.now(),
        clientName: entry.clientName,
        clientEmail: entry.clientEmail,
        lineCategory: entry.lineCategory,
        description: entry.description,
        paymentMethod: entry.paymentMethod,
        paymentRef: entry.paymentRef || entry.id.toUpperCase(),
        amountPence: Math.max(0, Math.round(entry.amountPence || 0)),
        status: effectiveStatus,
        notes: entry.notes,
        isRecurringMonthly: entry.lineCategory === 'paid_access',
      });
    });

    // 4. Auto-Synced Paying User (£12.99/mo Paid Access) Subscribers not yet represented in manual entries
    activePayingSubscribers.forEach((sub) => {
      if (sub.email && loggedPaidAccessEmails.has(sub.email.toLowerCase())) return;
      const rowId = `acc_sub_${sub.uid}`;
      const effectiveStatus = statusOverrides[rowId] || 'paid';
      const ts = new Date(`${sub.joinedIso}T10:00:00`).getTime();
      rows.push({
        id: rowId,
        source: 'paying_user_subscription',
        dateIso: sub.joinedIso,
        sortTimestampMs: Number.isFinite(ts) ? ts : Date.now(),
        clientName: sub.displayName,
        clientEmail: sub.email,
        lineCategory: 'paid_access',
        description: 'Monthly Paid Access Membership (£12.99/month · AI Meal Planner, Tracker & GPS)',
        paymentMethod: 'Subscription Auto-Bill',
        paymentRef: `SUB-${sub.uid.slice(-6).toUpperCase()}`,
        amountPence: PAYING_USER_MONTHLY_PRICE_PENCE,
        status: effectiveStatus,
        notes: 'Active £12.99/month digital Paying User subscription',
        isRecurringMonthly: true,
      });
    });

    return rows.sort((a, b) => b.sortTimestampMs - a.sortTimestampMs);
  }, [bookings, members, manualEntries, statusOverrides, activePayingSubscribers, refreshTick]);

  // Period-filtered base rows (before line/status filters)
  const periodFilteredRows = useMemo(() => {
    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);

    return allLedgerRows.filter((row) => {
      if (!includeZeroValueBookings && row.amountPence === 0 && row.source === 'booking') {
        return false;
      }
      if (periodFilter === 'this_month') {
        return row.dateIso.startsWith(currentMonthPrefix);
      }
      if (periodFilter === 'last_7_days') {
        const d = new Date(`${row.dateIso}T12:00:00`);
        return !Number.isNaN(d.getTime()) && d >= sevenDaysAgo;
      }
      if (periodFilter === 'last_30_days') {
        const d = new Date(`${row.dateIso}T12:00:00`);
        return !Number.isNaN(d.getTime()) && d >= thirtyDaysAgo;
      }
      return true;
    });
  }, [allLedgerRows, periodFilter, includeZeroValueBookings]);

  // Financial summaries across all lines of income (respecting date period)
  const incomeSummary = useMemo(() => {
    const byLine: Record<
      IncomeLineCategory,
      { paidPence: number; paidCount: number; pendingPence: number; refundedPence: number }
    > = {
      pt_1to1: { paidPence: 0, paidCount: 0, pendingPence: 0, refundedPence: 0 },
      group_duo_intro: { paidPence: 0, paidCount: 0, pendingPence: 0, refundedPence: 0 },
      training_block: { paidPence: 0, paidCount: 0, pendingPence: 0, refundedPence: 0 },
      paid_access: { paidPence: 0, paidCount: 0, pendingPence: 0, refundedPence: 0 },
      other_pt_income: { paidPence: 0, paidCount: 0, pendingPence: 0, refundedPence: 0 },
    };

    const byPaymentMethod = new Map<AccountPaymentMethod, { pence: number; count: number }>();

    let totalPaidPence = 0;
    let totalPaidCount = 0;
    let totalPendingPence = 0;
    let totalPendingCount = 0;
    let totalRefundedPence = 0;
    let totalRefundedCount = 0;

    periodFilteredRows.forEach((row) => {
      const bucket = byLine[row.lineCategory];
      if (row.status === 'paid') {
        bucket.paidPence += row.amountPence;
        bucket.paidCount += 1;
        totalPaidPence += row.amountPence;
        totalPaidCount += 1;

        const currMethod = byPaymentMethod.get(row.paymentMethod) || { pence: 0, count: 0 };
        byPaymentMethod.set(row.paymentMethod, {
          pence: currMethod.pence + row.amountPence,
          count: currMethod.count + 1,
        });
      } else if (row.status === 'pending') {
        bucket.pendingPence += row.amountPence;
        totalPendingPence += row.amountPence;
        totalPendingCount += 1;
      } else {
        bucket.refundedPence += row.amountPence;
        totalRefundedPence += row.amountPence;
        totalRefundedCount += 1;
      }
    });

    const activePayingSubscribersCount = activePayingSubscribers.length;
    const paidAccessMrrPence = activePayingSubscribersCount * PAYING_USER_MONTHLY_PRICE_PENCE;

    return {
      byLine,
      byPaymentMethod: Array.from(byPaymentMethod.entries()).sort((a, b) => b[1].pence - a[1].pence),
      totalPaidPence,
      totalPaidCount,
      totalPendingPence,
      totalPendingCount,
      totalRefundedPence,
      totalRefundedCount,
      activePayingSubscribersCount,
      paidAccessMrrPence,
    };
  }, [periodFilteredRows, activePayingSubscribers.length]);

  // Final filtered rows for the ledger table
  const filteredTableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodFilteredRows.filter((row) => {
      if (lineFilter !== 'all' && row.lineCategory !== lineFilter) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (q) {
        const haystack = [
          row.clientName,
          row.clientEmail,
          row.description,
          row.paymentRef,
          row.paymentMethod,
          INCOME_LINE_META[row.lineCategory].label,
          row.notes || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [periodFilteredRows, lineFilter, statusFilter, searchQuery]);

  const handleSelectPresetIncomeLine = (cat: IncomeLineCategory) => {
    setNewLineCategory(cat);
    if (cat === 'paid_access') {
      setNewAmountGbp('12.99');
      setNewDescription('Monthly Paid Access Membership (£12.99/mo)');
      setNewPaymentMethod('Subscription Auto-Bill');
    } else if (cat === 'pt_1to1') {
      setNewAmountGbp('25.00');
      setNewDescription('1-to-1 Personal Training Session');
      setNewPaymentMethod('Card / Stripe');
    } else if (cat === 'group_duo_intro') {
      setNewAmountGbp('6.00');
      setNewDescription('Raunds £6/hr Group / Intro Session');
      setNewPaymentMethod('Card / Stripe');
    } else if (cat === 'training_block') {
      setNewAmountGbp('160.00');
      setNewDescription('1-to-1 Training Block Package');
      setNewPaymentMethod('Bank Transfer (BACS)');
    } else {
      setNewAmountGbp('35.00');
      setNewDescription('Custom Nutrition / PT Coaching Add-On');
      setNewPaymentMethod('Cash');
    }
  };

  const handleAddManualPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedGbp = Number.parseFloat(newAmountGbp);
    if (!Number.isFinite(parsedGbp) || parsedGbp < 0) return;

    const cleanName = newClientName.trim() || 'Client Payment';
    const cleanEmail = newClientEmail.trim().toLowerCase();
    const amountPence = Math.round(parsedGbp * 100);
    const entry: ManualAccountLedgerEntry = {
      id: `man_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dateIso: newDateIso || getTodayIsoLocal(),
      createdAtIso: new Date().toISOString(),
      clientName: cleanName,
      clientEmail: cleanEmail,
      lineCategory: newLineCategory,
      description: newDescription.trim() || INCOME_LINE_META[newLineCategory].label,
      paymentMethod: newPaymentMethod,
      paymentRef:
        newPaymentRef.trim().toUpperCase() ||
        `JSC-${Date.now().toString().slice(-6)}`,
      amountPence,
      status: newPaymentStatus,
      notes: newNotes.trim() || `Logged by ${adminEmail}`,
    };

    const next = [entry, ...manualEntries];
    setManualEntries(next);
    saveManualLedgerEntries(next);

    setNewClientName('');
    setNewClientEmail('');
    setNewPaymentRef('');
    setNewNotes('');
    setShowAddIncomeForm(false);
    flashNotice(
      `Recorded ${formatGBPFromPence(amountPence)} (${INCOME_LINE_META[newLineCategory].shortLabel}) for ${cleanName}.`
    );
  };

  const handleChangeRowStatus = (row: UnifiedAccountLedgerRow, nextStatus: AccountPaymentStatus) => {
    if (row.source === 'manual_entry') {
      const rawId = row.id.replace(/^acc_man_/, '');
      const updated = manualEntries.map((item) =>
        item.id === rawId ? { ...item, status: nextStatus } : item
      );
      setManualEntries(updated);
      saveManualLedgerEntries(updated);
    } else {
      const nextOverrides = { ...statusOverrides, [row.id]: nextStatus };
      setStatusOverrides(nextOverrides);
      saveStatusOverrides(nextOverrides);
    }
    flashNotice(`Updated payment ${row.paymentRef} status to ${nextStatus.toUpperCase()}.`);
  };

  const handleDeleteManualEntry = (row: UnifiedAccountLedgerRow) => {
    if (row.source !== 'manual_entry') return;
    const rawId = row.id.replace(/^acc_man_/, '');
    const updated = manualEntries.filter((item) => item.id !== rawId);
    setManualEntries(updated);
    saveManualLedgerEntries(updated);
    flashNotice(`Removed manual payment entry ${row.paymentRef}.`);
  };

  const handleExportAccountsCsv = () => {
    const header = [
      'Date',
      'Payment Reference',
      'Client / Member',
      'Email',
      'Line of Income',
      'Description',
      'Source',
      'Payment Method',
      'Status',
      'Amount (GBP)',
    ];
    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const lines = [
      header.map(escapeCsv).join(','),
      ...filteredTableRows.map((row) =>
        [
          formatDateDdMmYyyy(row.dateIso),
          row.paymentRef,
          row.clientName,
          row.clientEmail || '-',
          INCOME_LINE_META[row.lineCategory].label,
          row.description,
          row.source.replace(/_/g, ' '),
          row.paymentMethod,
          row.status.toUpperCase(),
          (row.amountPence / 100).toFixed(2),
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jsc_pt_accounts_ledger_${getTodayIsoLocal()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    flashNotice(`Exported ${filteredTableRows.length} income & booking ledger rows to CSV.`);
  };

  const maxLinePaidPence = Math.max(
    1,
    ...(Object.keys(INCOME_LINE_META) as IncomeLineCategory[]).map(
      (cat) => incomeSummary.byLine[cat].paidPence
    )
  );

  return (
    <section id="accounts" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider font-bold text-emerald-700 mb-1">
            <Landmark className="w-3.5 h-3.5" />
            <span>Trainer Financial Ledger · All Bookings, Payments &amp; Paid Access Income</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">
            Accounts &amp; Income Ledger
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl">
            Live accounting register tracking every paid session booking, training block, group &amp;
            Raunds £6/hr reservation, £12.99/month Paid Access digital subscription, and manual cash
            or BACS payment across all lines of income.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigateToAdminTab && (
            <button
              type="button"
              onClick={() => onNavigateToAdminTab('user_access')}
              className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Users className="w-3.5 h-3.5 text-amber-600" />
              <span>Manage Paying Users</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportAccountsCsv}
            className="px-3.5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Ledger CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddIncomeForm((prev) => !prev)}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{showAddIncomeForm ? 'Close Income Form' : 'Log Payment / Income'}</span>
          </button>
        </div>
      </div>

      {localBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{localBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setLocalBanner(null)}
            className="text-emerald-800 underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Collapsible Log Payment / Subscription Income Composer */}
      {showAddIncomeForm && (
        <form
          onSubmit={handleAddManualPayment}
          className="border-2 border-slate-900 rounded-2xl p-5 sm:p-6 bg-white shadow-sm space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-amber-700">
                Record Offline, BACS, Card or Paid Access Payment
              </span>
              <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
                Log New Income Entry
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowAddIncomeForm(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 self-end sm:self-auto cursor-pointer"
              aria-label="Close income form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-600 mr-1">Quick Preset:</span>
            {(Object.keys(INCOME_LINE_META) as IncomeLineCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleSelectPresetIncomeLine(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  newLineCategory === cat
                    ? 'bg-slate-900 text-amber-300 border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {INCOME_LINE_META[cat].shortLabel}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Client / Subscriber Name *
              </label>
              <input
                type="text"
                required
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="e.g., Jordan Smith"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Client Email (Optional)
              </label>
              <input
                type="email"
                value={newClientEmail}
                onChange={(e) => setNewClientEmail(e.target.value)}
                placeholder="client@email.co.uk"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Line of Income *
              </label>
              <select
                value={newLineCategory}
                onChange={(e) => handleSelectPresetIncomeLine(e.target.value as IncomeLineCategory)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              >
                {(Object.keys(INCOME_LINE_META) as IncomeLineCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {INCOME_LINE_META[cat].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Amount (£ GBP) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={newAmountGbp}
                onChange={(e) => setNewAmountGbp(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Description / Booking or Subscription Details *
              </label>
              <input
                type="text"
                required
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="e.g., Monthly Paid Access (£12.99) or 5-Session 1-to-1 PT Block"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Payment Method
              </label>
              <select
                value={newPaymentMethod}
                onChange={(e) => setNewPaymentMethod(e.target.value as AccountPaymentMethod)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="Card / Stripe">Card / Stripe</option>
                <option value="Bank Transfer (BACS)">Bank Transfer (BACS)</option>
                <option value="Cash">Cash</option>
                <option value="Subscription Auto-Bill">Subscription Auto-Bill</option>
                <option value="Package Credit">Package Credit</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Payment Date
              </label>
              <UkDateInput
                value={newDateIso}
                onChange={(e) => setNewDateIso(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Reference (Auto if blank)
              </label>
              <input
                type="text"
                value={newPaymentRef}
                onChange={(e) => setNewPaymentRef(e.target.value)}
                placeholder="e.g., BACS-2401"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Status
              </label>
              <select
                value={newPaymentStatus}
                onChange={(e) => setNewPaymentStatus(e.target.value as AccountPaymentStatus)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-mono uppercase font-bold text-slate-600 mb-1">
                Accountant Notes
              </label>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Optional invoice or coaching note..."
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddIncomeForm(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Payment to Ledger</span>
            </button>
          </div>
        </form>
      )}

      {/* Top 5 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl bg-slate-900 text-white p-5 border border-slate-800 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-amber-300 font-bold">
            <span>Gross Collected Income</span>
            <PoundSterling className="w-4 h-4 text-amber-400" />
          </div>
          <p className="font-display text-3xl font-bold text-white tracking-tight">
            {formatGBPFromPence(incomeSummary.totalPaidPence)}
          </p>
          <p className="text-xs text-slate-300 font-mono">
            {incomeSummary.totalPaidCount} confirmed payment{incomeSummary.totalPaidCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-600 font-bold">
            <span>1-to-1 &amp; Block PT</span>
            <TrendingUp className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {formatGBPFromPence(
              incomeSummary.byLine.pt_1to1.paidPence + incomeSummary.byLine.training_block.paidPence
            )}
          </p>
          <p className="text-xs text-slate-600 font-mono">
            {incomeSummary.byLine.pt_1to1.paidCount + incomeSummary.byLine.training_block.paidCount} PT / block payments
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-emerald-700 font-bold">
            <span>Group, Duo &amp; Intro (£6/hr)</span>
            <Calendar className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {formatGBPFromPence(incomeSummary.byLine.group_duo_intro.paidPence)}
          </p>
          <p className="text-xs text-slate-600 font-mono">
            {incomeSummary.byLine.group_duo_intro.paidCount} class / duo bookings
          </p>
        </div>

        <div className="rounded-2xl bg-rose-50/70 p-5 border border-rose-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-rose-800 font-bold">
            <span>Paid Access (£12.99/mo)</span>
            <Sparkles className="w-4 h-4 text-rose-600" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-bold text-rose-950 tracking-tight">
            {formatGBPFromPence(incomeSummary.byLine.paid_access.paidPence)}
          </p>
          <p className="text-xs text-rose-800 font-mono">
            {incomeSummary.activePayingSubscribersCount} active sub
            {incomeSummary.activePayingSubscribersCount === 1 ? '' : 's'} · MRR{' '}
            {formatGBPFromPence(incomeSummary.paidAccessMrrPence)}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-600 font-bold">
            <span>Pending / Refunded</span>
            <RefreshCw className="w-4 h-4 text-slate-500" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {formatGBPFromPence(incomeSummary.totalPendingPence)}
          </p>
          <p className="text-xs text-slate-600 font-mono">
            {incomeSummary.totalPendingCount} pending · {formatGBPFromPence(incomeSummary.totalRefundedPence)} refunded
          </p>
        </div>
      </div>

      {/* All Lines of Income Breakdown & Payment Method Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-amber-700">
                Revenue Stream Analytics
              </span>
              <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
                All Lines of Income Breakdown
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-600">
              Click any stream to filter ledger below
            </span>
          </div>

          <div className="space-y-3">
            {(Object.keys(INCOME_LINE_META) as IncomeLineCategory[]).map((cat) => {
              const meta = INCOME_LINE_META[cat];
              const stat = incomeSummary.byLine[cat];
              const pctOfTotal =
                incomeSummary.totalPaidPence > 0
                  ? Math.round((stat.paidPence / incomeSummary.totalPaidPence) * 100)
                  : 0;
              const barWidth = Math.max(
                stat.paidPence > 0 ? 4 : 0,
                Math.round((stat.paidPence / maxLinePaidPence) * 100)
              );
              const isSelected = lineFilter === cat;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setLineFilter((prev) => (prev === cat ? 'all' : cat))}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-slate-900 bg-amber-50/60 shadow-xs'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase ${meta.badgeClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {meta.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono text-xs">
                      <span className="text-slate-500">
                        {stat.paidCount} txn{stat.paidCount === 1 ? '' : 's'} ({pctOfTotal}%)
                      </span>
                      <span className="font-bold text-slate-900 text-sm">
                        {formatGBPFromPence(stat.paidPence)}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1.5">{meta.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Payment Methods & Active Paid Access Subscribers */}
        <div className="border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-5">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-indigo-700">
              Channel &amp; Recurring Subscriptions
            </span>
            <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
              Methods &amp; Paid Access
            </h3>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-slate-500" />
              <span>Income by Payment Method</span>
            </p>
            {incomeSummary.byPaymentMethod.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
                No paid transactions match the active date period.
              </p>
            ) : (
              <div className="space-y-1.5">
                {incomeSummary.byPaymentMethod.map(([method, info]) => (
                  <div
                    key={method}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{method}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {info.count} payment{info.count === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-slate-900">
                      {formatGBPFromPence(info.pence)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-rose-600" />
                <span>Active Paid Access Subscribers</span>
              </p>
              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-mono text-[10px] font-bold">
                £12.99/mo
              </span>
            </div>

            {activePayingSubscribers.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2">
                <p>
                  No active £12.99/month Paying User accounts detected yet. Any user upgraded to the{' '}
                  <strong>Paying User (£12.99/mo)</strong> tier automatically feeds Paid Access
                  income here.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    handleSelectPresetIncomeLine('paid_access');
                    setShowAddIncomeForm(true);
                  }}
                  className="text-xs font-bold text-rose-700 hover:text-rose-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>+ Log Paid Access Subscription Payment</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {activePayingSubscribers.map((sub) => (
                  <div
                    key={sub.uid}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-50/60 border border-rose-200 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{sub.displayName}</p>
                      <p className="text-[11px] font-mono text-slate-600 truncate">{sub.email}</p>
                    </div>
                    <span className="font-mono font-bold text-rose-900 shrink-0">£12.99/mo</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Detailed Chronological Payments, Bookings & Subscriptions Table */}
      <div className="border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-emerald-700">
              Audit-Ready Financial Register
            </span>
            <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
              All Logged Payments, Bookings &amp; Paid Access Transactions
            </h3>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={includeZeroValueBookings}
              onChange={(e) => setIncludeZeroValueBookings(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Include £0 / Complimentary Bookings</span>
          </label>
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search client, email, ref, session..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={periodFilter}
              onChange={(e) =>
                setPeriodFilter(
                  e.target.value as 'all' | 'this_month' | 'last_30_days' | 'last_7_days'
                )
              }
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="all">Period: All Time</option>
              <option value="this_month">Period: This Calendar Month</option>
              <option value="last_30_days">Period: Last 30 Days</option>
              <option value="last_7_days">Period: Last 7 Days</option>
            </select>
          </div>

          <select
            value={lineFilter}
            onChange={(e) => setLineFilter(e.target.value as 'all' | IncomeLineCategory)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="all">Income Line: All Streams</option>
            {(Object.keys(INCOME_LINE_META) as IncomeLineCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {INCOME_LINE_META[cat].label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountPaymentStatus)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="all">Status: All Statuses</option>
            <option value="paid">Status: Paid Only</option>
            <option value="pending">Status: Pending Only</option>
            <option value="refunded">Status: Refunded Only</option>
          </select>
        </div>

        {/* Ledger Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-900 text-slate-200 uppercase font-mono text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-3 whitespace-nowrap">Date</th>
                <th className="py-3 px-3 whitespace-nowrap">Ref</th>
                <th className="py-3 px-3">Client / Member</th>
                <th className="py-3 px-3">Line of Income</th>
                <th className="py-3 px-3">Description / Item</th>
                <th className="py-3 px-3 whitespace-nowrap">Method</th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Amount</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {filteredTableRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500 text-xs">
                    No matching payments, bookings, or Paid Access transactions found for these
                    filters.
                  </td>
                </tr>
              ) : (
                filteredTableRows.map((row) => {
                  const meta = INCOME_LINE_META[row.lineCategory];
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/90 transition-colors">
                      <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {formatDateDdMmYyyy(row.dateIso)}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] font-bold text-slate-800 whitespace-nowrap">
                        {row.paymentRef}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-slate-900">{row.clientName}</p>
                        {row.clientEmail && (
                          <p className="text-[11px] font-mono text-slate-500">{row.clientEmail}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase ${meta.badgeClass}`}
                        >
                          {meta.shortLabel}
                        </span>
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <p className="font-semibold text-slate-800">{row.description}</p>
                        {row.notes && (
                          <p className="text-[11px] text-slate-500 truncate">{row.notes}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {row.paymentMethod}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border ${
                            row.status === 'paid'
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : row.status === 'pending'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-rose-100 text-rose-900 border-rose-300'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono font-bold whitespace-nowrap ${
                          row.status === 'refunded'
                            ? 'text-rose-700 line-through'
                            : row.status === 'pending'
                              ? 'text-amber-800'
                              : 'text-slate-900'
                        }`}
                      >
                        {formatGBPFromPence(row.amountPence)}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <select
                            aria-label={`Change status for ${row.paymentRef}`}
                            value={row.status}
                            onChange={(e) =>
                              handleChangeRowStatus(row, e.target.value as AccountPaymentStatus)
                            }
                            className="px-2 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded-md cursor-pointer"
                          >
                            <option value="paid">Paid</option>
                            <option value="pending">Pending</option>
                            <option value="refunded">Refunded</option>
                          </select>
                          {row.source === 'manual_entry' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteManualEntry(row)}
                              title="Delete manual payment entry"
                              className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
