import React, { useState } from 'react';
import {
  Award,
  Check,
  ChevronRight,
  Crown,
  Dumbbell,
  Flame,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ClientProgressionLevel,
  MemberGoal,
  MemberProfile,
  SiteModuleKey,
  TeamSquadName,
} from '../types';

export interface LevelDefinition {
  level: ClientProgressionLevel;
  title: string;
  badgeLabel: string;
  minSessions: number;
  nextLevelSessions: number | null;
  tagline: string;
  defaultModules: SiteModuleKey[];
  accentBg: string;
  accentText: string;
  accentBorder: string;
}

export const SITE_MODULE_CATALOG: {
  key: SiteModuleKey;
  label: string;
  shortLabel: string;
  minLevelDefault: ClientProgressionLevel;
  sectionTarget: string;
  description: string;
}[] = [
  {
    key: 'home_and_raunds',
    label: 'Home & £6 Raunds Group Timetable',
    shortLabel: 'Home & Raunds £6 PT',
    minLevelDefault: 1,
    sectionTarget: '#home',
    description: 'General PT homepage, 1-to-1 goal builder, and £6/hr Raunds Mon–Fri group booking.',
  },
  {
    key: 'booking_diary',
    label: 'Interactive Training Calendar Diary',
    shortLabel: 'Booking Diary',
    minLevelDefault: 1,
    sectionTarget: '#diary',
    description: 'Core 5-week training diary and solo/group slot reservations.',
  },
  {
    key: 'free_parkrun',
    label: 'Free Saturday Irchester parkrun Squad',
    shortLabel: 'Free Saturday Parkrun',
    minLevelDefault: 1,
    sectionTarget: '#free-parkrun',
    description: 'Saturday 08:40 Irchester Country parkrun pace groups & free attendance roster.',
  },
  {
    key: 'meal_photo_ai',
    label: 'AI Meal Photo Scanner & Nutrition Correction',
    shortLabel: 'AI Meal Scanner',
    minLevelDefault: 2,
    sectionTarget: '#meal-photo-ai',
    description: 'Gemini AI plate recognition, portion editing, and >900 kcal alert system.',
  },
  {
    key: 'fitness_hub_macros',
    label: 'Client Fitness Hub, Daily Macros & 7-Day Trend Chart',
    shortLabel: 'Fitness Hub & 7-Day Trends',
    minLevelDefault: 2,
    sectionTarget: '#fitness-hub',
    description: 'Personal macro targets, progress bar, meal schedule uploader, and 7-day trend chart.',
  },
  {
    key: 'booking_diary_2',
    label: 'Booking Diary 2 (3-Week Calendar & 5am–8pm Ledger)',
    shortLabel: 'Booking Diary 2',
    minLevelDefault: 3,
    sectionTarget: '#booking-diary-2',
    description: 'Advanced 5:00am–8:00pm hourly availability ledger for regular squad athletes.',
  },
  {
    key: 'community_hub',
    label: 'Direct Client Messaging, Forum & Daily Exercise Logger',
    shortLabel: 'Messages, Forum & Exercise Log',
    minLevelDefault: 3,
    sectionTarget: '#community',
    description: '1-on-1 mate messaging, informal meetup forum, and sets/reps/weight workout logger.',
  },
  {
    key: 'booking_system_3',
    label: 'Booking System 3 (Express Cart, Multi-Session Packs & Duo Split)',
    shortLabel: 'Booking System 3 (Express)',
    minLevelDefault: 4,
    sectionTarget: '#booking-system-3',
    description: 'Express multi-session booking cart, pack discounts & duo split.',
  },
  {
    key: 'social_and_badges',
    label: 'Achievement Badges, PB Board & Social Highlights Feed',
    shortLabel: 'Badges & Social Feed',
    minLevelDefault: 4,
    sectionTarget: '#social-badges',
    description: 'Claim club milestone badges, log verified PBs, and syndicate workouts to the feed.',
  },
];

export const CLIENT_LEVEL_DEFINITIONS: Record<ClientProgressionLevel, LevelDefinition> = {
  1: {
    level: 1,
    title: 'Level 1 · Foundation Starter',
    badgeLabel: 'LVL 1 · FOUNDATION',
    minSessions: 0,
    nextLevelSessions: 5,
    tagline: 'Mastering movement foundations, Raunds £6 group sessions, and your first studio bookings.',
    defaultModules: ['home_and_raunds', 'booking_diary', 'free_parkrun'],
    accentBg: 'bg-slate-800',
    accentText: 'text-slate-800',
    accentBorder: 'border-slate-300',
  },
  2: {
    level: 2,
    title: 'Level 2 · Consistent Mover',
    badgeLabel: 'LVL 2 · CONSISTENT MOVER',
    minSessions: 5,
    nextLevelSessions: 12,
    tagline: 'Unlocks AI Meal Photo Scanner, Personal Macro Targets, and 7-Day Bodyweight/Macro Trend Charts.',
    defaultModules: [
      'home_and_raunds',
      'booking_diary',
      'free_parkrun',
      'meal_photo_ai',
      'fitness_hub_macros',
    ],
    accentBg: 'bg-emerald-700',
    accentText: 'text-emerald-700',
    accentBorder: 'border-emerald-300',
  },
  3: {
    level: 3,
    title: 'Level 3 · Squad Athlete',
    badgeLabel: 'LVL 3 · SQUAD ATHLETE',
    minSessions: 12,
    nextLevelSessions: 25,
    tagline: 'Unlocks Booking Diary 2 (5am–8pm Ledger), 1-on-1 Direct Client Messaging, Club Forum & Workout Logger.',
    defaultModules: [
      'home_and_raunds',
      'booking_diary',
      'free_parkrun',
      'meal_photo_ai',
      'fitness_hub_macros',
      'booking_diary_2',
      'community_hub',
    ],
    accentBg: 'bg-rose-700',
    accentText: 'text-rose-700',
    accentBorder: 'border-rose-300',
  },
  4: {
    level: 4,
    title: 'Level 4 · Elite Performance Leader',
    badgeLabel: 'LVL 4 · ELITE LEADER',
    minSessions: 25,
    nextLevelSessions: null,
    tagline: 'Full site access: Express Multi-Session Scheduler (Booking System 3), PB Badges & Social Feed.',
    defaultModules: [
      'home_and_raunds',
      'booking_diary',
      'free_parkrun',
      'meal_photo_ai',
      'fitness_hub_macros',
      'booking_diary_2',
      'community_hub',
      'booking_system_3',
      'social_and_badges',
    ],
    accentBg: 'bg-amber-600',
    accentText: 'text-amber-700',
    accentBorder: 'border-amber-300',
  },
};

export function getLevelFromSessions(sessions: number): ClientProgressionLevel {
  if (sessions >= 25) return 4;
  if (sessions >= 12) return 3;
  if (sessions >= 5) return 2;
  return 1;
}

export function getEffectiveUnlockedModules(member: MemberProfile | null, isAdmin: boolean): SiteModuleKey[] {
  if (isAdmin) {
    return SITE_MODULE_CATALOG.map((m) => m.key);
  }
  if (!member) {
    // Guests can browse Level 1 foundation + preview sections before logging in
    return CLIENT_LEVEL_DEFINITIONS[1].defaultModules;
  }
  if (member.unlockedModules && member.unlockedModules.length > 0) {
    return member.unlockedModules;
  }
  const lvl = member.level || getLevelFromSessions(member.sessionsCompleted || 0);
  return CLIENT_LEVEL_DEFINITIONS[lvl].defaultModules;
}

export const SEED_CLIENT_PROFILES: MemberProfile[] = [
  {
    id: 'client_sam_carter',
    uid: 'client_sam_carter',
    displayName: 'Sam Carter',
    email: 'sam@collett.pt',
    goal: 'Weight Loss & Nutrition',
    bio: 'Week 2 starter at 10 Park Rd Raunds — building consistency on Monday & Wednesday mornings!',
    sessionsCompleted: 2,
    level: 1,
    unlockedModules: [...CLIENT_LEVEL_DEFINITIONS[1].defaultModules],
    coachPersonalNote:
      'Welcome to Level 1, Sam! Focus on hitting 2 Raunds studio sessions this week and Saturday Irchester parkrun. Complete 3 more sessions to unlock the AI Meal Photo Scanner & Macro Hub at Level 2.',
    challengesCompleted: 0,
    personalBestsCount: 1,
    latestPbSummary: '60kg Goblet Squat Technique Check · First Week Complete',
    socialConsentGranted: true,
    socialPlatform: 'Instagram',
    socialHandle: '@sam_trains_raunds',
    teamName: 'Fat-Loss & Macro Titans',
    specificGoalTarget: 'Complete first 5 studio sessions & drop 3kg over the next 6 weeks',
    targetDailyCalories: 2050,
    targetProteinGrams: 155,
    targetCarbsGrams: 190,
    targetFatGrams: 65,
    currentWeightKg: 89,
    targetWeightKg: 82,
    shareBookingsWithCommunity: true,
    allowDirectMessages: true,
    shareMealsWithCommunity: true,
    shareProgressWithCommunity: true,
    visibility: 'community',
  },
  {
    id: 'client_priya_patel',
    uid: 'client_priya_patel',
    displayName: 'Priya Patel',
    email: 'priya@collett.pt',
    goal: 'Weight Loss & Nutrition',
    bio: 'Tracking daily protein & meal photos — loving the Tuesday 7pm toning & Thursday Run Club!',
    sessionsCompleted: 8,
    level: 2,
    unlockedModules: [...CLIENT_LEVEL_DEFINITIONS[2].defaultModules],
    coachPersonalNote:
      'Brilliant 8-session streak, Priya! Your Level 2 AI Meal Scanner and 7-Day Macro Trend Chart are unlocked. Keep protein above 145g/day—4 more sessions unlocks Level 3 Direct Messaging & Forum.',
    challengesCompleted: 2,
    personalBestsCount: 2,
    latestPbSummary: '7-Day Macro Target Streak · 26:40 Irchester 5K',
    socialConsentGranted: true,
    socialPlatform: 'Instagram',
    socialHandle: '@priya_runs_lifts',
    teamName: 'Fat-Loss & Macro Titans',
    specificGoalTarget: 'Hit 145g daily protein for 21 days & reach 64kg lean bodyweight',
    targetDailyCalories: 1900,
    targetProteinGrams: 145,
    targetCarbsGrams: 185,
    targetFatGrams: 60,
    currentWeightKg: 68,
    targetWeightKg: 64,
    shareBookingsWithCommunity: true,
    allowDirectMessages: true,
    shareMealsWithCommunity: true,
    shareProgressWithCommunity: true,
    visibility: 'community',
  },
  {
    id: 'client_liam_henderson',
    uid: 'client_liam_henderson',
    displayName: 'Liam Henderson',
    email: 'liam@collett.pt',
    goal: 'Strength Training',
    bio: '06:30 Morning Barbell Regular — always up for Duo heavy squat or deadlift sessions.',
    sessionsCompleted: 18,
    level: 3,
    unlockedModules: [...CLIENT_LEVEL_DEFINITIONS[3].defaultModules],
    coachPersonalNote:
      'Level 3 Squad Athlete unlocked! You have full access to Booking Diary 2 (5am–8pm Ledger), 1-on-1 Direct Client Messaging, and the Daily Exercise Logger. Push for 155kg Trap-Bar Deadlift this cycle.',
    challengesCompleted: 4,
    personalBestsCount: 5,
    latestPbSummary: '147.5kg Trap-Bar Deadlift × 5 · 115kg Back Squat',
    socialConsentGranted: true,
    socialPlatform: 'Strava',
    socialHandle: '@liam_barbell_club',
    teamName: 'Iron Barbell Squad',
    specificGoalTarget: 'Hit 160kg Deadlift, log 3x weekly lifts & reach Level 4 at 25 sessions',
    targetDailyCalories: 2650,
    targetProteinGrams: 195,
    targetCarbsGrams: 280,
    targetFatGrams: 80,
    currentWeightKg: 84,
    targetWeightKg: 81,
    shareBookingsWithCommunity: true,
    allowDirectMessages: true,
    shareMealsWithCommunity: true,
    shareProgressWithCommunity: true,
    visibility: 'community',
  },
  {
    id: 'client_chloe_davies',
    uid: 'client_chloe_davies',
    displayName: 'Chloe Davies',
    email: 'chloe@collett.pt',
    goal: 'Duo Sessions',
    bio: 'Level 4 Captain · Hyrox & Duo Strength Partner · Pacing sub-23m at Saturday parkrun!',
    sessionsCompleted: 31,
    level: 4,
    unlockedModules: [...CLIENT_LEVEL_DEFINITIONS[4].defaultModules],
    coachPersonalNote:
      'Level 4 Elite Performance Leader! Every section of the Collett PT platform is unlocked for you—including Express Multi-Session Booking and the PB Badge Board.',
    challengesCompleted: 7,
    personalBestsCount: 9,
    latestPbSummary: '110kg Hip Thrust × 8 · 22:15 Irchester parkrun PB',
    socialConsentGranted: true,
    socialPlatform: 'Instagram',
    socialHandle: '@chloe_hyrox_pt',
    teamName: 'Duo Accountability Chargers',
    specificGoalTarget: 'Lead Friday 06:30 Core & Hyrox squad + sub-22:00 5K PB',
    targetDailyCalories: 2350,
    targetProteinGrams: 170,
    targetCarbsGrams: 245,
    targetFatGrams: 70,
    currentWeightKg: 65,
    targetWeightKg: 64,
    shareBookingsWithCommunity: true,
    allowDirectMessages: true,
    shareMealsWithCommunity: true,
    shareProgressWithCommunity: true,
    visibility: 'community',
  },
];

// ============================================================================
// 1. CLIENT LOGIN & ADMIN LOGIN MODAL (Replaces Google Sign-In Completely)
// ============================================================================
interface ClientAdminLoginModalProps {
  isOpen: boolean;
  initialTab: 'client' | 'admin';
  members: MemberProfile[];
  activeSessionUid: string | null;
  isTrainerAdmin: boolean;
  onClose: () => void;
  onSelectClientProfile: (profile: MemberProfile) => void;
  onRegisterNewClient: (newProfile: MemberProfile) => void;
  onLoginAsAdmin: (email: string) => void;
}

export const ClientAdminLoginModal: React.FC<ClientAdminLoginModalProps> = ({
  isOpen,
  initialTab,
  members,
  activeSessionUid,
  isTrainerAdmin,
  onClose,
  onSelectClientProfile,
  onRegisterNewClient,
  onLoginAsAdmin,
}) => {
  const [tab, setTab] = useState<'client' | 'admin'>(initialTab);
  const [clientMode, setClientMode] = useState<'select_or_credentials' | 'register'>('select_or_credentials');
  const [emailInput, setEmailInput] = useState<string>('');
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [loginError, setLoginError] = useState<string | null>(null);

  // New Client Registration fields
  const [newName, setNewName] = useState<string>('');
  const [newEmail, setNewEmail] = useState<string>('');
  const [newGoal, setNewGoal] = useState<MemberGoal>('Strength Training');
  const [newSquad, setNewSquad] = useState<TeamSquadName>('Iron Barbell Squad');
  const [newTargetWeight, setNewTargetWeight] = useState<number>(75);
  const [newCurrentWeight, setNewCurrentWeight] = useState<number>(80);

  // Admin Login fields
  const [adminEmail, setAdminEmail] = useState<string>('jsc.pt.performance@gmail.com');
  const [adminPasscode, setAdminPasscode] = useState<string>('COLLETT-ADMIN');
  const [adminError, setAdminError] = useState<string | null>(null);

  React.useEffect(() => {
    setTab(initialTab);
    setLoginError(null);
    setAdminError(null);
  }, [initialTab, isOpen]);

  if (!isOpen) return null;

  const clientAccounts = members.length > 0 ? members : SEED_CLIENT_PROFILES;

  const handleClientEmailLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const cleaned = emailInput.trim().toLowerCase();
    if (!cleaned) {
      setLoginError('Please enter your client email or full name, or pick your profile below.');
      return;
    }
    const matched = clientAccounts.find(
      (m) =>
        (m.email && m.email.toLowerCase() === cleaned) ||
        m.displayName.toLowerCase().includes(cleaned)
    );
    if (matched) {
      onSelectClientProfile(matched);
      onClose();
    } else {
      setLoginError(
        'No client profile matched that email/name. Click "Create New Client Account" below or choose a profile card.'
      );
    }
  };

  const handleCreateClientSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (cleanName.length < 2) return;
    const cleanEmail =
      newEmail.trim().toLowerCase() ||
      `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '.')}@collett.pt`;
    const uid = `client_${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString().slice(-4)}`;

    const createdProfile: MemberProfile = {
      id: uid,
      uid,
      displayName: cleanName,
      email: cleanEmail,
      goal: newGoal,
      bio: `Training towards ${newGoal} with the ${newSquad}.`,
      sessionsCompleted: 1,
      level: 1,
      unlockedModules: [...CLIENT_LEVEL_DEFINITIONS[1].defaultModules],
      coachPersonalNote: `Welcome to JSC PT & Performance, ${cleanName.split(' ')[0]}! You are starting at Level 1 (Foundation Starter). Complete 5 sessions or ask Coach Collett in the Admin Panel to unlock higher-level site features.`,
      challengesCompleted: 0,
      personalBestsCount: 1,
      latestPbSummary: 'Initial Studio Assessment Completed',
      socialConsentGranted: true,
      socialPlatform: 'Instagram',
      socialHandle: `@${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      teamName: newSquad,
      specificGoalTarget: `Reach ${newTargetWeight}kg target weight & complete first 5 studio sessions`,
      targetDailyCalories: newGoal === 'Weight Loss & Nutrition' ? 1950 : 2400,
      targetProteinGrams: 165,
      targetCarbsGrams: 220,
      targetFatGrams: 68,
      currentWeightKg: newCurrentWeight,
      targetWeightKg: newTargetWeight,
      shareBookingsWithCommunity: true,
      allowDirectMessages: true,
      shareMealsWithCommunity: true,
      shareProgressWithCommunity: true,
      visibility: 'community',
    };

    onRegisterNewClient(createdProfile);
    onClose();
  };

  const handleAdminFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    if (!adminPasscode.trim()) {
      setAdminError('Please enter the Coach Collett Admin passcode.');
      return;
    }
    onLoginAsAdmin(adminEmail.trim() || 'jsc.pt.performance@gmail.com');
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="collett-auth-portal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Top Header */}
        <div className="shrink-0 px-4 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-rose-400">
              <KeyRound className="w-3.5 h-3.5" />
              <span>JSC PT &amp; Performance · Dedicated Account Portal</span>
            </div>
            <h2
              id="collett-auth-portal-title"
              className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight mt-0.5"
            >
              {tab === 'client'
                ? 'Client Login & Personalised Level Portal'
                : 'Trainer Admin Console Login'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-bold text-slate-900 bg-white hover:bg-slate-100 rounded-lg inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <span>Close</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs: Client Login vs Admin Login */}
        <div className="shrink-0 px-4 sm:px-6 py-3 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setTab('client')}
              className={`px-4 py-2 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                tab === 'client'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:text-slate-900 border border-slate-200'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Client Login (Levels 1–4)</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('admin')}
              className={`px-4 py-2 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                tab === 'admin'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:text-slate-900 border border-slate-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Login (Coach Collett)</span>
            </button>
          </div>
          <span className="hidden md:inline text-xs text-slate-500">
            Personalised UI &amp; Level-Based Site Access
          </span>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {tab === 'client' ? (
            <>
              {/* Sub-mode Toggle: Existing Client Profiles vs Register New Client */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {clientMode === 'select_or_credentials'
                      ? 'Choose Your Client Account or Sign In With Your Club Email'
                      : 'Create Your Personalised Client Profile (Starts at Level 1)'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Each client sees a personalised dashboard, targets, coach notes, and unlocked site modules for their level.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setClientMode((prev) =>
                      prev === 'select_or_credentials' ? 'register' : 'select_or_credentials'
                    )
                  }
                  className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {clientMode === 'select_or_credentials'
                      ? '+ New Client Registration'
                      : '← Back to Client Login'}
                  </span>
                </button>
              </div>

              {clientMode === 'select_or_credentials' ? (
                <div className="space-y-6">
                  {/* Instant Client Profile Cards Across Levels 1 to 4 */}
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                      1-Click Client Login — Test Personalised UI Across Progression Levels 1 to 4
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {clientAccounts.map((client) => {
                        const lvl =
                          client.level || getLevelFromSessions(client.sessionsCompleted || 0);
                        const lvlDef = CLIENT_LEVEL_DEFINITIONS[lvl];
                        const unlockedCount = getEffectiveUnlockedModules(client, false).length;
                        const isCurrent = activeSessionUid === client.uid && !isTrainerAdmin;

                        return (
                          <div
                            key={client.uid}
                            className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                              isCurrent
                                ? 'border-slate-900 bg-slate-900 text-white shadow-md'
                                : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded ${
                                    isCurrent
                                      ? 'bg-rose-500 text-white'
                                      : `${lvlDef.accentBg} text-white`
                                  }`}
                                >
                                  {lvlDef.badgeLabel}
                                </span>
                                <span
                                  className={`text-xs font-mono ${
                                    isCurrent ? 'text-slate-300' : 'text-slate-500'
                                  }`}
                                >
                                  {client.sessionsCompleted} sessions · {unlockedCount}/
                                  {SITE_MODULE_CATALOG.length} modules
                                </span>
                              </div>

                              <div className="mt-2 flex items-baseline justify-between gap-2">
                                <h4
                                  className={`text-base font-bold ${
                                    isCurrent ? 'text-white' : 'text-slate-900'
                                  }`}
                                >
                                  {client.displayName}
                                </h4>
                                <span
                                  className={`text-xs font-mono ${
                                    isCurrent ? 'text-slate-300' : 'text-slate-500'
                                  }`}
                                >
                                  {client.email || `${client.displayName.split(' ')[0].toLowerCase()}@collett.pt`}
                                </span>
                              </div>

                              <div
                                className={`text-xs mt-1 ${
                                  isCurrent ? 'text-slate-300' : 'text-slate-600'
                                }`}
                              >
                                <strong className={isCurrent ? 'text-white' : 'text-slate-800'}>
                                  {client.goal}
                                </strong>{' '}
                                · {client.teamName || 'Collett Squad'}
                              </div>

                              <p
                                className={`text-[11px] mt-1.5 leading-relaxed line-clamp-2 ${
                                  isCurrent ? 'text-slate-300' : 'text-slate-500'
                                }`}
                              >
                                {lvlDef.tagline}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                onSelectClientProfile(client);
                                onClose();
                              }}
                              className={`w-full py-2 px-3 text-xs font-bold rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                                isCurrent
                                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                                  : 'bg-slate-900 text-white hover:bg-slate-800'
                              }`}
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>
                                {isCurrent
                                  ? 'Currently Logged In (Continue)'
                                  : `Log In as ${client.displayName} (Level ${lvl})`}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Direct Email & Passcode Login Form */}
                  <form
                    onSubmit={handleClientEmailLogin}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                  >
                    <div className="text-xs font-bold text-slate-800">
                      Or Sign In With Your Client Email &amp; Club Passcode
                    </div>
                    {loginError && (
                      <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
                        {loginError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Client Email or Name
                        </label>
                        <input
                          type="text"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          placeholder="e.g., priya@collett.pt or Sam Carter"
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Client PIN / Passcode
                        </label>
                        <input
                          type="password"
                          value={passcodeInput}
                          onChange={(e) => setPasscodeInput(e.target.value)}
                          placeholder="••••"
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-end">
                        <button
                          type="submit"
                          className="w-full py-2 px-3 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                        >
                          Sign In
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              ) : (
                /* Create New Client Form */
                <form
                  onSubmit={handleCreateClientSubmit}
                  className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Your Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="e.g., Jordan Taylor"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Client Email Address
                      </label>
                      <input
                        type="email"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        placeholder="e.g., jordan@collett.pt"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Primary Personal Training Goal
                      </label>
                      <select
                        value={newGoal}
                        onChange={(e) => setNewGoal(e.target.value as MemberGoal)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="Strength Training">Strength Training</option>
                        <option value="Weight Loss & Nutrition">Weight Loss &amp; Nutrition</option>
                        <option value="Duo Sessions">Duo Sessions</option>
                        <option value="Running Club">Running Club</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Preferred Club Squad
                      </label>
                      <select
                        value={newSquad}
                        onChange={(e) => setNewSquad(e.target.value as TeamSquadName)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="Iron Barbell Squad">Iron Barbell Squad</option>
                        <option value="Fat-Loss & Macro Titans">Fat-Loss &amp; Macro Titans</option>
                        <option value="Duo Accountability Chargers">
                          Duo Accountability Chargers
                        </option>
                        <option value="Riverside Tempo Crew">Riverside Tempo Crew</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Current Bodyweight (kg)
                      </label>
                      <input
                        type="number"
                        min={35}
                        max={250}
                        value={newCurrentWeight}
                        onChange={(e) => setNewCurrentWeight(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Goal Bodyweight (kg)
                      </label>
                      <input
                        type="number"
                        min={35}
                        max={250}
                        value={newTargetWeight}
                        onChange={(e) => setNewTargetWeight(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Create My Personalised Client Account &amp; Sign In
                  </button>
                </form>
              )}
            </>
          ) : (
            /* ADMIN LOGIN TAB */
            <div className="space-y-5">
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  <span>Coach Collett Trainer Admin Portal</span>
                </div>
                <p className="text-xs text-rose-900/80 leading-relaxed">
                  Admin login unlocks the{' '}
                  <strong>Client Progression Level &amp; Site Access Control Matrix</strong>, live
                  offer price editing, diary availability publishing, and multi-network social
                  syndication.
                </p>
              </div>

              <form onSubmit={handleAdminFormSubmit} className="space-y-4">
                {adminError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
                    {adminError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Trainer Admin Email
                    </label>
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Admin Security Passcode
                    </label>
                    <input
                      type="password"
                      required
                      value={adminPasscode}
                      onChange={(e) => setAdminPasscode(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <span className="text-xs text-slate-500">
                    Verified Trainer Account: <code className="font-mono">jsc.pt.performance@gmail.com</code>
                  </span>
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Log In as Trainer Admin</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. PERSONALISED CLIENT BANNER & LEVEL PROGRESSION BAR (Below Sticky Header)
// ============================================================================
interface PersonalisedClientBannerProps {
  currentClient: MemberProfile | null;
  isTrainerAdmin: boolean;
  unlockedModules: SiteModuleKey[];
  onOpenAuthModal: (tab: 'client' | 'admin') => void;
  onNavigateToModule: (moduleKey: SiteModuleKey, sectionTarget: string) => void;
  onNavigateToAdminConsole: () => void;
  onIncrementClientSession: () => void;
  onSignOut: () => void;
}

export const PersonalisedClientBanner: React.FC<PersonalisedClientBannerProps> = ({
  currentClient,
  isTrainerAdmin,
  unlockedModules,
  onOpenAuthModal,
  onNavigateToModule,
  onNavigateToAdminConsole,
  onIncrementClientSession,
  onSignOut,
}) => {
  if (!currentClient && !isTrainerAdmin) {
    return (
      <div className="bg-slate-900 text-white border-b border-slate-800 px-4 sm:px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              <strong>Personalised Client Portal:</strong> Log in as a Client to view your tailored
              training dashboard, macro targets, and level-unlocked site features—or log in as
              Admin to manage client access levels.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuthModal('client')}
              className="px-3 py-1.5 font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-md cursor-pointer"
            >
              Client Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuthModal('admin')}
              className="px-3 py-1.5 font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-md cursor-pointer"
            >
              Admin Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isTrainerAdmin) {
    return (
      <div className="bg-slate-950 text-white border-b border-slate-800 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-rose-600 text-white font-mono font-bold uppercase">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>ADMIN MODE · COACH COLLETT</span>
            </span>
            <span className="text-slate-300">
              All {SITE_MODULE_CATALOG.length} site sections are unlocked. Use the{' '}
              <strong className="text-white">Admin Panel</strong> to promote client levels and
              grant/restrict client access to any part of the site.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateToAdminConsole}
              className="px-3 py-1.5 text-xs font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 rounded-lg cursor-pointer inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Manage Client Levels &amp; Site Access</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAuthModal('client')}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
            >
              Switch to Client View
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Logged-In Client Personalised Dashboard Strip
  const client = currentClient!;
  const levelNum: ClientProgressionLevel =
    client.level || getLevelFromSessions(client.sessionsCompleted || 0);
  const levelDef = CLIENT_LEVEL_DEFINITIONS[levelNum];
  const nextLevelDef = levelNum < 4 ? CLIENT_LEVEL_DEFINITIONS[(levelNum + 1) as ClientProgressionLevel] : null;
  const sessionsDone = client.sessionsCompleted || 0;
  const progressPercent = nextLevelDef
    ? Math.min(
        100,
        Math.max(
          8,
          Math.round(
            ((sessionsDone - levelDef.minSessions) /
              Math.max(1, nextLevelDef.minSessions - levelDef.minSessions)) *
              100
          )
        )
      )
    : 100;
  const sessionsRemaining = nextLevelDef ? Math.max(0, nextLevelDef.minSessions - sessionsDone) : 0;

  return (
    <section
      aria-label="Personalised Client Training & Level Dashboard"
      className="bg-slate-900 text-white border-b border-slate-800 px-4 sm:px-6 py-4"
    >
      <div className="max-w-7xl mx-auto space-y-3.5">
        {/* Top Row: Personalised Greeting, Level Badge, Targets & Account Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-0.5 text-[11px] font-mono font-bold uppercase rounded ${levelDef.accentBg} text-white`}
              >
                {levelDef.badgeLabel}
              </span>
              <span className="text-xs font-mono text-emerald-400">
                {client.teamName || 'Collett Barbell Squad'}
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs text-slate-300">
                Primary Focus: <strong className="text-white">{client.goal}</strong>
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">
              Welcome back, {client.displayName} — Your Personalised {levelDef.title} Hub
            </h2>

            {client.coachPersonalNote && (
              <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
                <strong className="text-rose-400">Coach Collett&apos;s Note for You:</strong>{' '}
                {client.coachPersonalNote}
              </p>
            )}
          </div>

          {/* Personal Macro & Weight Targets + Account Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="px-3 py-1.5 rounded-lg bg-slate-800/90 border border-slate-700 text-xs font-mono">
              <span className="text-slate-400">Daily Target: </span>
              <strong className="text-white">{client.targetDailyCalories || 2200} kcal</strong>
              <span className="text-emerald-400 ml-1.5">
                {client.targetProteinGrams || 165}g P
              </span>
              <span className="text-amber-300 ml-1.5">{client.targetCarbsGrams || 220}g C</span>
              <span className="text-rose-300 ml-1.5">{client.targetFatGrams || 68}g F</span>
            </div>

            <div className="px-3 py-1.5 rounded-lg bg-slate-800/90 border border-slate-700 text-xs font-mono">
              <span className="text-slate-400">Weight: </span>
              <strong className="text-white">{client.currentWeightKg || 80}kg</strong>
              <span className="text-slate-400"> → </span>
              <strong className="text-emerald-400">{client.targetWeightKg || 75}kg</strong>
            </div>

            <button
              type="button"
              onClick={onIncrementClientSession}
              className="px-3 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer inline-flex items-center gap-1"
              title="Log a completed session to advance toward the next client level"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>+1 Session ({sessionsDone})</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAuthModal('client')}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg cursor-pointer"
            >
              Switch Client
            </button>

            <button
              type="button"
              onClick={() => onOpenAuthModal('admin')}
              className="px-3 py-1.5 text-xs font-semibold bg-rose-600/90 hover:bg-rose-600 text-white rounded-lg cursor-pointer"
            >
              Admin Login
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Middle Row: Level Progression Bar & Unlocked vs Locked Site Modules */}
        <div className="pt-2.5 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Level Progress Bar (4 cols) */}
          <div className="lg:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Level {levelNum} Progression ({sessionsDone} Sessions Completed)
              </span>
              <span className="font-mono text-emerald-400">
                {nextLevelDef
                  ? `${sessionsRemaining} more to Level ${levelNum + 1}`
                  : 'Max Level 4 Reached'}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Site Modules Access Strip (8 cols) */}
          <div className="lg:col-span-8 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mr-1">
              Your Site Access ({unlockedModules.length}/{SITE_MODULE_CATALOG.length}):
            </span>
            {SITE_MODULE_CATALOG.map((mod) => {
              const isUnlocked = unlockedModules.includes(mod.key);
              return (
                <button
                  key={mod.key}
                  type="button"
                  onClick={() => onNavigateToModule(mod.key, mod.sectionTarget)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    isUnlocked
                      ? 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700'
                      : 'bg-slate-950/60 text-slate-500 border border-slate-800/80 hover:text-slate-300'
                  }`}
                  title={
                    isUnlocked
                      ? `Unlocked: Jump to ${mod.label}`
                      : `Locked (Requires Level ${mod.minLevelDefault} or Admin Override)`
                  }
                >
                  {isUnlocked ? (
                    <Unlock className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                  )}
                  <span>{mod.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

// ============================================================================
// 3. LEVEL-LOCKED SECTION GATE CARD (When a Client Has Not Unlocked a Module)
// ============================================================================
interface LevelLockedSectionGateProps {
  moduleKey: SiteModuleKey;
  currentClient: MemberProfile | null;
  onOpenAuthModal: (tab: 'client' | 'admin') => void;
  onIncrementClientSession: () => void;
}

export const LevelLockedSectionGate: React.FC<LevelLockedSectionGateProps> = ({
  moduleKey,
  currentClient,
  onOpenAuthModal,
  onIncrementClientSession,
}) => {
  const modInfo =
    SITE_MODULE_CATALOG.find((m) => m.key === moduleKey) || SITE_MODULE_CATALOG[0];
  const requiredLevel = modInfo.minLevelDefault;
  const requiredLevelDef = CLIENT_LEVEL_DEFINITIONS[requiredLevel];
  const clientLevel = currentClient
    ? currentClient.level || getLevelFromSessions(currentClient.sessionsCompleted || 0)
    : 1;
  const sessionsNeeded = Math.max(
    1,
    requiredLevelDef.minSessions - (currentClient?.sessionsCompleted || 0)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 sm:p-8 bg-slate-50 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-slate-900 text-white text-xs font-mono font-bold uppercase">
            <Lock className="w-3.5 h-3.5 text-rose-400" />
            <span>
              Unlocks at {requiredLevelDef.title} (or via Admin Access Grant)
            </span>
          </div>

          <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
            {modInfo.label} Is Locked for Your Current Level (Level {clientLevel})
          </h3>

          <p className="text-sm text-slate-600 leading-relaxed">
            {modInfo.description}{' '}
            {currentClient ? (
              <>
                You are currently logged in as{' '}
                <strong className="text-slate-900">{currentClient.displayName}</strong> at{' '}
                <strong className="text-slate-900">Level {clientLevel}</strong> (
                {currentClient.sessionsCompleted} sessions completed). Complete{' '}
                <strong className="text-rose-700">{sessionsNeeded} more session(s)</strong> to reach{' '}
                <strong className="text-slate-900">Level {requiredLevel}</strong>, or ask Coach
                Collett to unlock this module for your profile in the Admin Panel.
              </>
            ) : (
              <>Log in with a Level {requiredLevel}+ client account or Admin account to access this module.</>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {currentClient && (
            <button
              type="button"
              onClick={onIncrementClientSession}
              className="px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer inline-flex items-center gap-1.5"
            >
              <TrendingUp className="w-4 h-4" />
              <span>Log +1 Completed Session</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenAuthModal('client')}
            className="px-4 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            Switch Client Level
          </button>
          <button
            type="button"
            onClick={() => onOpenAuthModal('admin')}
            className="px-4 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
          >
            Admin Login to Unlock
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 4. ADMIN CLIENT LEVEL & SITE ACCESS CONTROL MATRIX (Inside Admin Panel)
// ============================================================================
interface AdminClientAccessManagerProps {
  members: MemberProfile[];
  onUpdateMemberAccess: (
    uid: string,
    updates: {
      level: ClientProgressionLevel;
      sessionsCompleted: number;
      unlockedModules: SiteModuleKey[];
      coachPersonalNote: string;
      goal?: MemberGoal;
      teamName?: TeamSquadName;
    }
  ) => void;
  onImpersonateClient: (profile: MemberProfile) => void;
}

export const AdminClientAccessManager: React.FC<AdminClientAccessManagerProps> = ({
  members,
  onUpdateMemberAccess,
  onImpersonateClient,
}) => {
  const clientList = members.length > 0 ? members : SEED_CLIENT_PROFILES;
  const [selectedClientUid, setSelectedClientUid] = useState<string>(
    clientList[0]?.uid || SEED_CLIENT_PROFILES[0].uid
  );

  const selectedClient =
    clientList.find((m) => m.uid === selectedClientUid) || clientList[0] || SEED_CLIENT_PROFILES[0];

  const currentLevel: ClientProgressionLevel =
    selectedClient.level || getLevelFromSessions(selectedClient.sessionsCompleted || 0);
  const currentModules = getEffectiveUnlockedModules(selectedClient, false);

  const [noteDraft, setNoteDraft] = useState<string>(selectedClient.coachPersonalNote || '');

  React.useEffect(() => {
    setNoteDraft(selectedClient.coachPersonalNote || '');
  }, [selectedClient.uid, selectedClient.coachPersonalNote]);

  const handleSetClientLevel = (newLevel: ClientProgressionLevel) => {
    const levelDef = CLIENT_LEVEL_DEFINITIONS[newLevel];
    const nextSessions = Math.max(selectedClient.sessionsCompleted || 0, levelDef.minSessions);
    onUpdateMemberAccess(selectedClient.uid, {
      level: newLevel,
      sessionsCompleted: nextSessions,
      unlockedModules: [...levelDef.defaultModules],
      coachPersonalNote:
        noteDraft ||
        `Promoted to ${levelDef.title}! ${levelDef.tagline}`,
    });
  };

  const handleToggleModuleForClient = (moduleKey: SiteModuleKey) => {
    const exists = currentModules.includes(moduleKey);
    const updated = exists
      ? currentModules.filter((k) => k !== moduleKey)
      : [...currentModules, moduleKey];
    onUpdateMemberAccess(selectedClient.uid, {
      level: currentLevel,
      sessionsCompleted: selectedClient.sessionsCompleted || 0,
      unlockedModules: updated,
      coachPersonalNote: noteDraft,
    });
  };

  const handleSaveCoachNote = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateMemberAccess(selectedClient.uid, {
      level: currentLevel,
      sessionsCompleted: selectedClient.sessionsCompleted || 0,
      unlockedModules: currentModules,
      coachPersonalNote: noteDraft,
    });
  };

  return (
    <div className="border-2 border-slate-900 rounded-2xl p-6 bg-white space-y-6 shadow-xs">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase text-rose-600">
            <Crown className="w-4 h-4" />
            <span>Admin Level Progression &amp; Granular Site Access Matrix</span>
          </div>
          <h3 className="font-display text-2xl font-bold text-slate-900 uppercase tracking-tight mt-0.5">
            Control Client Levels &amp; Unlock Site Features Per Client
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            Promote clients from <strong>Level 1 (Foundation Starter)</strong> through{' '}
            <strong>Level 4 (Elite Performance Leader)</strong> or toggle individual site modules
            on/off for each client. Click <strong>&ldquo;Preview Personalised UI as Client&rdquo;</strong>{' '}
            to test their exact view immediately.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onImpersonateClient(selectedClient)}
          className="px-4 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl inline-flex items-center gap-2 cursor-pointer shrink-0"
        >
          <UserCheck className="w-4 h-4 text-emerald-400" />
          <span>Preview Personalised UI as {selectedClient.displayName}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 4 Columns: Client Roster Selector */}
        <div className="lg:col-span-4 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            1. Select Client Account ({clientList.length} Clients)
          </div>
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {clientList.map((client) => {
              const lvl = client.level || getLevelFromSessions(client.sessionsCompleted || 0);
              const lvlDef = CLIENT_LEVEL_DEFINITIONS[lvl];
              const unlocked = getEffectiveUnlockedModules(client, false);
              const isSelected = client.uid === selectedClient.uid;

              return (
                <button
                  key={client.uid}
                  type="button"
                  onClick={() => setSelectedClientUid(client.uid)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm">{client.displayName}</span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded ${
                        isSelected ? 'bg-rose-600 text-white' : `${lvlDef.accentBg} text-white`
                      }`}
                    >
                      Level {lvl}
                    </span>
                  </div>
                  <div
                    className={`text-xs mt-1 flex items-center justify-between ${
                      isSelected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    <span>{client.goal}</span>
                    <span className="font-mono">
                      {unlocked.length}/{SITE_MODULE_CATALOG.length} modules
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 8 Columns: Level Selector, Module Checkboxes & Personalised Coach Note */}
        <div className="lg:col-span-8 space-y-6 bg-slate-50 p-5 rounded-xl border border-slate-200">
          {/* Level Promotion Bar */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                2. Set Progression Tier for {selectedClient.displayName} (Auto-Assigns Level Modules)
              </span>
              <span className="text-xs font-mono text-slate-600">
                Sessions Completed: <strong>{selectedClient.sessionsCompleted}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {([1, 2, 3, 4] as ClientProgressionLevel[]).map((lvl) => {
                const def = CLIENT_LEVEL_DEFINITIONS[lvl];
                const active = currentLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleSetClientLevel(lvl)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold">LEVEL {lvl}</span>
                      {active && <Check className="w-4 h-4 text-emerald-400" />}
                    </div>
                    <div className="text-xs font-bold mt-1">
                      {def.title.replace(`Level ${lvl} · `, '')}
                    </div>
                    <div
                      className={`text-[11px] font-mono mt-1 ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {def.minSessions}+ sessions · {def.defaultModules.length} modules
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Granular Site Module Checkboxes */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                3. Granular Site Section Access Overrides ({currentModules.length} of{' '}
                {SITE_MODULE_CATALOG.length} Unlocked)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMemberAccess(selectedClient.uid, {
                      level: currentLevel,
                      sessionsCompleted: selectedClient.sessionsCompleted,
                      unlockedModules: SITE_MODULE_CATALOG.map((m) => m.key),
                      coachPersonalNote: noteDraft,
                    })
                  }
                  className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Unlock All 9 Modules
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => handleSetClientLevel(currentLevel)}
                  className="text-xs font-semibold text-slate-600 hover:underline cursor-pointer"
                >
                  Reset to Level {currentLevel} Defaults
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SITE_MODULE_CATALOG.map((mod) => {
                const isChecked = currentModules.includes(mod.key);
                return (
                  <label
                    key={mod.key}
                    className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
                      isChecked
                        ? 'bg-white border-emerald-500/70'
                        : 'bg-slate-100/80 border-slate-200 opacity-75'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleModuleForClient(mod.key)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{mod.label}</span>
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 text-slate-600 rounded">
                          Lvl {mod.minLevelDefault}+
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{mod.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Personalised Coach Note Editor for This Client */}
          <form onSubmit={handleSaveCoachNote} className="space-y-2 pt-2 border-t border-slate-200">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              4. Personalised Coach Note Displayed on {selectedClient.displayName}&apos;s Dashboard
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write a personal coaching focus or milestone note for this client..."
                className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer shrink-0"
              >
                Save Personal Note
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
