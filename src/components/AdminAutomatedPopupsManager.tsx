import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Flame,
  Layers,
  MousePointerClick,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  AUTOMATED_POPUP_CONFIG_UPDATED_EVENT,
  AutomatedPopupGlobalConfig,
  AutomatedPopupId,
  AutomatedPopupRuleConfig,
  BUILT_IN_POPUP_IDS,
  DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG,
  DEFAULT_AUTOMATED_POPUP_RULES,
  POPUP_AUDIENCE_OPTIONS,
  POPUP_FREQUENCY_OPTIONS,
  POPUP_PAGE_OPTIONS,
  POPUP_TRIGGER_OPTIONS,
  PopupFrequencyMode,
  PopupImpressionRecord,
  PopupTargetAudience,
  PopupTargetPage,
  PopupTriggerType,
  loadAllPopupImpressionRecords,
  loadAutomatedPopupConfig,
  resetAllPopupImpressions,
  saveAutomatedPopupConfig,
} from '../utils/automatedPopupSettings';
import { AdminVisitorTrialBannerControls } from './AdminVisitorTrialBannerControls';

interface AdminAutomatedPopupsManagerProps {
  adminEmail: string;
  onPreviewPopup: (popupId: AutomatedPopupId) => void;
  onStatusNotice?: (message: string) => void;
}

interface PopupGeneratorBriefState {
  campaignTopic: string;
  offerOrPriceTag: string;
  toneStyle: string;
  keyDetails: string;
  preferredCtaLabel: string;
  ctaTargetPage: PopupTargetPage;
  audience: PopupTargetAudience;
  pages: PopupTargetPage[];
  triggerType: PopupTriggerType;
  delaySeconds: number;
  scrollThresholdPx: number;
  autoCloseSeconds: number;
  frequencyMode: PopupFrequencyMode;
  maxTimesPerVisit: number;
  cooldownMinutes: number;
  enabledOnCreate: boolean;
}

interface GeneratedPopupDraft {
  editingExistingId: AutomatedPopupId | null;
  name: string;
  badgeCategory: string;
  description: string;
  customHeadline: string;
  customSubheadline: string;
  customOfferPriceTag: string;
  customBody: string;
  customHighlights: string[];
  customCtaLabel: string;
  customCtaTargetPage: PopupTargetPage;
  customFootnote: string;
  usedLiveAi?: boolean;
}

const PRESET_CAMPAIGN_TOPICS = [
  {
    label: '6-Week Transformation Block',
    campaignTopic: '6-Week Strength & Fat-Loss Transformation Block',
    offerOrPriceTag: 'Free 30 Min Consultation + £25 Per 1-to-1 Session',
    keyDetails:
      'Structured progressive strength training at our private Rushden studio, personalised daily macro targets, and weekly Sunday body composition check-ins.',
    ctaTargetPage: 'diary' as PopupTargetPage,
  },
  {
    label: 'New Morning 1-to-1 PT Slots',
    campaignTopic: 'Early Morning & Evening 1-to-1 Personal Training Slots Now Live',
    offerOrPriceTag: '1-to-1 Personal Training · £25 / Hour (5 & 10 Session Discounts)',
    keyDetails:
      'Train before or after work in our private gym studio at Keystone House, Rushden. Flexible 7-day diary booking with instant confirmation.',
    ctaTargetPage: 'diary' as PopupTargetPage,
  },
  {
    label: 'Small Group Coaching Promo',
    campaignTopic: 'Small Group Strength & Conditioning Sessions in Rushden',
    offerOrPriceTag: 'High-Energy Group Coaching · Book Individual or Block Slots',
    keyDetails:
      'Join our supportive small group strength, metabolic conditioning, and Hyrox prep sessions with coached barbell technique and community accountability.',
    ctaTargetPage: 'diary' as PopupTargetPage,
  },
  {
    label: 'AI Meal & Macro Audit',
    campaignTopic: 'Track Your Nutrition Instantly With Our AI Meal Scanner',
    offerOrPriceTag: 'Included With Your JSC PT & Performance Member Account',
    keyDetails:
      'Snap a photo of any meal to get instant UK portion weights, calories, protein, carbs, fats, and traffic-light coaching feedback.',
    ctaTargetPage: 'meal-photo-ai' as PopupTargetPage,
  },
];

const TONE_STYLE_OPTIONS = [
  'High-Impact Performance & Results',
  'Exclusive Limited-Spaces Studio Offer',
  'Supportive, Welcoming & Beginner-Friendly',
  'Direct, Data-Driven & Coaching Focused',
];

export const AdminAutomatedPopupsManager: React.FC<AdminAutomatedPopupsManagerProps> = ({
  adminEmail,
  onPreviewPopup,
  onStatusNotice,
}) => {
  const [config, setConfig] = useState<AutomatedPopupGlobalConfig>(() =>
    loadAutomatedPopupConfig()
  );
  const [impressions, setImpressions] = useState<Record<AutomatedPopupId, PopupImpressionRecord>>(
    () => loadAllPopupImpressionRecords()
  );
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<'all' | 'enabled' | 'disabled'>('all');

  // Generate New Popup Modal Window State
  const [showGenerateModal, setShowGenerateModal] = useState<boolean>(false);
  const [isGeneratingWithGemini, setIsGeneratingWithGemini] = useState<boolean>(false);
  const [generatorStatusNote, setGeneratorStatusNote] = useState<string | null>(null);
  const [newHighlightInput, setNewHighlightInput] = useState<string>('');

  const [brief, setBrief] = useState<PopupGeneratorBriefState>({
    campaignTopic: '6-Week Strength & Fat-Loss Transformation Block',
    offerOrPriceTag: 'Free 30 Min Consultation + 1-to-1 Coaching from £25/hr',
    toneStyle: 'High-Impact Performance & Results',
    keyDetails:
      'Train in our private gym studio at Keystone House, Boundary Road, Rushden NN10 0BW. Includes personalised macro targets, weekly benchmark tracking, and flexible 7-day diary booking.',
    preferredCtaLabel: 'Reserve Your Training Slot →',
    ctaTargetPage: 'diary',
    audience: 'all_users',
    pages: ['home', 'diary'],
    triggerType: 'time_on_page',
    delaySeconds: 10,
    scrollThresholdPx: 120,
    autoCloseSeconds: 0,
    frequencyMode: 'once_per_visit',
    maxTimesPerVisit: 1,
    cooldownMinutes: 60,
    enabledOnCreate: true,
  });

  const [generatedDraft, setGeneratedDraft] = useState<GeneratedPopupDraft | null>(null);

  useEffect(() => {
    const refresh = () => {
      setConfig(loadAutomatedPopupConfig());
      setImpressions(loadAllPopupImpressionRecords());
    };
    window.addEventListener(AUTOMATED_POPUP_CONFIG_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(AUTOMATED_POPUP_CONFIG_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const flashNotice = (msg: string) => {
    setSaveNotice(msg);
    if (onStatusNotice) {
      onStatusNotice(msg);
    }
    window.setTimeout(() => {
      setSaveNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const commitConfigUpdate = (
    updater: (prev: AutomatedPopupGlobalConfig) => AutomatedPopupGlobalConfig,
    noticeMessage?: string
  ) => {
    setConfig((prev) => {
      const next = updater(prev);
      const stamped: AutomatedPopupGlobalConfig = {
        ...next,
        updatedAtIso: new Date().toISOString(),
        updatedByEmail: adminEmail || 'jsc.pt.performance@gmail.com',
      };
      saveAutomatedPopupConfig(stamped);
      return stamped;
    });
    if (noticeMessage) {
      flashNotice(noticeMessage);
    }
  };

  const handleToggleMaster = () => {
    commitConfigUpdate(
      (prev) => ({
        ...prev,
        masterEnabled: !prev.masterEnabled,
      }),
      !config.masterEnabled
        ? 'Master Automated Popups Engine ENABLED across the site.'
        : 'Master Automated Popups Engine PAUSED (no automatic popups will fire).'
    );
  };

  const handleUpdateRule = (
    popupId: AutomatedPopupId,
    patch: Partial<AutomatedPopupRuleConfig>,
    notice?: string
  ) => {
    commitConfigUpdate((prev) => {
      const existing = prev.rules[popupId] || DEFAULT_AUTOMATED_POPUP_RULES[popupId];
      if (!existing) return prev;
      return {
        ...prev,
        rules: {
          ...prev.rules,
          [popupId]: {
            ...existing,
            ...patch,
          },
        },
      };
    }, notice);
  };

  const handleDeleteCustomPopup = (popupId: AutomatedPopupId, popupName: string) => {
    commitConfigUpdate((prev) => {
      const nextRules = { ...prev.rules };
      delete nextRules[popupId];
      return {
        ...prev,
        rules: nextRules,
      };
    }, `Deleted generated popup "${popupName}".`);
  };

  const handleToggleRulePage = (popupId: AutomatedPopupId, page: PopupTargetPage) => {
    const rule = config.rules[popupId];
    if (!rule) return;
    let nextPages: PopupTargetPage[] = [];

    if (page === 'all_pages') {
      nextPages = ['all_pages'];
    } else {
      const withoutAll = rule.pages.filter((p) => p !== 'all_pages');
      if (withoutAll.includes(page)) {
        nextPages = withoutAll.filter((p) => p !== page);
        if (nextPages.length === 0) {
          nextPages = ['home'];
        }
      } else {
        nextPages = [...withoutAll, page];
      }
    }

    handleUpdateRule(
      popupId,
      { pages: nextPages },
      `Updated target pages for "${rule.name}".`
    );
  };

  const handleToggleBriefPage = (page: PopupTargetPage) => {
    setBrief((prev) => {
      if (page === 'all_pages') {
        return { ...prev, pages: ['all_pages'] };
      }
      const withoutAll = prev.pages.filter((p) => p !== 'all_pages');
      if (withoutAll.includes(page)) {
        const filtered = withoutAll.filter((p) => p !== page);
        return { ...prev, pages: filtered.length > 0 ? filtered : ['home'] };
      }
      return { ...prev, pages: [...withoutAll, page] };
    });
  };

  const handleRestoreDefaults = () => {
    const fresh: AutomatedPopupGlobalConfig = {
      ...DEFAULT_AUTOMATED_POPUP_GLOBAL_CONFIG,
      updatedAtIso: new Date().toISOString(),
      updatedByEmail: adminEmail || 'jsc.pt.performance@gmail.com',
    };
    setConfig(fresh);
    saveAutomatedPopupConfig(fresh);
    flashNotice('Restored all automated popup rules to default studio settings.');
  };

  const handleResetImpressions = (popupId?: AutomatedPopupId) => {
    resetAllPopupImpressions(popupId);
    setImpressions(loadAllPopupImpressionRecords());
    if (popupId) {
      const name = config.rules[popupId]?.name || popupId;
      flashNotice(`Reset browser session & lifetime impression counters for "${name}".`);
    } else {
      flashNotice('Reset all popup impression counters & cooldown timers for this browser.');
    }
  };

  // Open the Generate New Popup modal clean
  const handleOpenNewGeneratorModal = () => {
    setGeneratorStatusNote(null);
    setGeneratedDraft(null);
    setShowGenerateModal(true);
  };

  // Open an existing custom or generated popup inside the full Generator & Live Preview Window to adjust it
  const handleOpenExistingPopupInEditorModal = (rule: AutomatedPopupRuleConfig) => {
    setBrief({
      campaignTopic: rule.customHeadline || rule.name,
      offerOrPriceTag: rule.customOfferPriceTag || rule.badgeCategory,
      toneStyle: 'High-Impact Performance & Results',
      keyDetails: rule.customBody || rule.description,
      preferredCtaLabel: rule.customCtaLabel || 'Reserve Your Training Slot →',
      ctaTargetPage: rule.customCtaTargetPage || 'diary',
      audience: rule.audience,
      pages: rule.pages,
      triggerType: rule.triggerType,
      delaySeconds: rule.delaySeconds,
      scrollThresholdPx: rule.scrollThresholdPx,
      autoCloseSeconds: rule.autoCloseSeconds,
      frequencyMode: rule.frequencyMode,
      maxTimesPerVisit: rule.maxTimesPerVisit,
      cooldownMinutes: rule.cooldownMinutes,
      enabledOnCreate: rule.enabled,
    });
    setGeneratedDraft({
      editingExistingId: rule.id,
      name: rule.name,
      badgeCategory: rule.badgeCategory || 'JSC PT & Performance · Studio Offer',
      description: rule.description,
      customHeadline: rule.customHeadline || rule.name,
      customSubheadline:
        rule.customSubheadline ||
        'Coached at Private Gym Studio · Keystone House, Boundary Road, Rushden NN10 0BW',
      customOfferPriceTag:
        rule.customOfferPriceTag || 'Limited Studio Coaching Spaces Available',
      customBody: rule.customBody || rule.description,
      customHighlights:
        Array.isArray(rule.customHighlights) && rule.customHighlights.length > 0
          ? rule.customHighlights
          : [
              'Structured 1-to-1 & Small Group coaching tailored to your goals',
              'Flexible 7-Day Studio Diary booking with instant email confirmation',
              'Full access to AI Meal Scanner, Fitness Tracker & Weekly Check-Ins',
            ],
      customCtaLabel: rule.customCtaLabel || 'Reserve Your Training Slot →',
      customCtaTargetPage: rule.customCtaTargetPage || 'diary',
      customFootnote:
        rule.customFootnote ||
        'Private Gym Studio · Keystone House, Boundary Road, Rushden NN10 0BW',
      usedLiveAi: true,
    });
    setGeneratorStatusNote(
      `Adjusting "${rule.name}". Edit any text or operating parameter below and click Save.`
    );
    setShowGenerateModal(true);
  };

  // Call Gemini via server-side route /api/gemini/generate-popup
  const handleGeneratePopupWithGemini = async () => {
    if (!brief.campaignTopic.trim()) {
      setGeneratorStatusNote('Please enter a Campaign Topic or Popup Purpose first.');
      return;
    }

    setIsGeneratingWithGemini(true);
    setGeneratorStatusNote('Generating bespoke JSC PT & Performance popup with Gemini AI...');

    try {
      const audienceObj = POPUP_AUDIENCE_OPTIONS.find((a) => a.id === brief.audience);
      const triggerObj = POPUP_TRIGGER_OPTIONS.find((t) => t.id === brief.triggerType);
      const freqObj = POPUP_FREQUENCY_OPTIONS.find((f) => f.id === brief.frequencyMode);
      const pagesLabel = brief.pages
        .map((p) => POPUP_PAGE_OPTIONS.find((o) => o.id === p)?.shortLabel || p)
        .join(', ');

      const response = await fetch('/api/gemini/generate-popup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaignTopic: brief.campaignTopic.trim(),
          offerOrPriceTag: brief.offerOrPriceTag.trim(),
          toneStyle: brief.toneStyle,
          keyDetails: brief.keyDetails.trim(),
          ctaTargetPage: brief.ctaTargetPage,
          preferredCtaLabel: brief.preferredCtaLabel.trim(),
          audienceLabel: audienceObj?.label || brief.audience,
          pagesLabel,
          triggerLabel: `${triggerObj?.label || brief.triggerType} (${brief.delaySeconds}s delay)`,
          frequencyLabel: freqObj?.label || brief.frequencyMode,
        }),
      });

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`);
      }

      const data = await response.json();

      setGeneratedDraft((prev) => ({
        editingExistingId: prev?.editingExistingId || null,
        name: String(data.name || `${brief.campaignTopic.slice(0, 45)} Popup`),
        badgeCategory: String(
          data.badgeCategory || 'JSC PT & Performance · Exclusive Studio Offer'
        ),
        description: String(
          data.description ||
            `Gemini-generated popup for ${audienceObj?.label || 'visitors'} on ${pagesLabel}.`
        ),
        customHeadline: String(data.customHeadline || brief.campaignTopic.toUpperCase()),
        customSubheadline: String(
          data.customSubheadline ||
            'Structured Coaching at Private Gym Studio, Keystone House, Rushden'
        ),
        customOfferPriceTag: String(
          data.customOfferPriceTag ||
            brief.offerOrPriceTag ||
            'Limited Spaces Available This Week'
        ),
        customBody: String(data.customBody || brief.keyDetails),
        customHighlights:
          Array.isArray(data.customHighlights) && data.customHighlights.length > 0
            ? data.customHighlights.map((h: unknown) => String(h))
            : [
                'Personalised 1-to-1 and Small Group coaching at Keystone House, Rushden',
                brief.offerOrPriceTag || 'Flexible 7-day booking diary with instant confirmation',
                'Full access to the AI Meal Scanner, Fitness Tracker & Weekly Benchmark Check-Ins',
              ],
        customCtaLabel: String(
          data.customCtaLabel || brief.preferredCtaLabel || 'Reserve Your Training Slot →'
        ),
        customCtaTargetPage: brief.ctaTargetPage,
        customFootnote: String(
          data.customFootnote ||
            'Private Gym Studio · Keystone House, Boundary Road, Rushden NN10 0BW'
        ),
        usedLiveAi: Boolean(data.usedLiveAi),
      }));

      setGeneratorStatusNote(
        'Popup generated by Gemini! Review the live theme preview and adjust any copy or parameters below before saving.'
      );
    } catch (error) {
      console.error('Failed to generate popup via Gemini:', error);
      setGeneratedDraft((prev) => ({
        editingExistingId: prev?.editingExistingId || null,
        name: `${brief.campaignTopic.slice(0, 50)} Popup`,
        badgeCategory: 'JSC PT & Performance · Exclusive Studio Offer',
        description: `Generated popup targeting ${brief.audience} on ${brief.pages.join(', ')}.`,
        customHeadline: brief.campaignTopic.toUpperCase(),
        customSubheadline:
          brief.offerOrPriceTag ||
          'Bespoke Personal Training & Performance Coaching in Rushden',
        customOfferPriceTag:
          brief.offerOrPriceTag || 'Limited Coaching Spaces Available',
        customBody:
          brief.keyDetails ||
          'Take your strength, conditioning, and body composition to the next level at JSC PT & Performance. Book your preferred slot in our 7-Day Studio Diary.',
        customHighlights: [
          'Bespoke 1-to-1 & Small Group coaching tailored to your exact fitness goals',
          brief.offerOrPriceTag || 'Flexible morning, afternoon & evening diary slots',
          'Includes AI Meal Scanner, Fitness Tracker & Weekly Benchmark Check-Ins',
          'Private Gym Studio · Keystone House, Boundary Road, Rushden NN10 0BW',
        ],
        customCtaLabel: brief.preferredCtaLabel || 'Reserve Your Training Slot →',
        customCtaTargetPage: brief.ctaTargetPage,
        customFootnote:
          'Private Gym Studio · Keystone House, Boundary Road, Rushden NN10 0BW · Instant Confirmation',
        usedLiveAi: false,
      }));
      setGeneratorStatusNote(
        'Popup draft generated! You can adjust all headlines, bullet points, and operating parameters below.'
      );
    } finally {
      setIsGeneratingWithGemini(false);
    }
  };

  // Save the newly generated (or adjusted) popup into AutomatedPopupGlobalConfig
  const handleSaveGeneratedPopup = (openLivePreviewAfterSave = false) => {
    if (!generatedDraft) return;

    const targetPopupId: AutomatedPopupId =
      generatedDraft.editingExistingId || `custom_ai_popup_${Date.now()}`;

    const newRule: AutomatedPopupRuleConfig = {
      id: targetPopupId,
      name: generatedDraft.name.trim() || 'Custom Gemini Studio Popup',
      description:
        generatedDraft.description.trim() ||
        'Gemini AI generated promotional popup following the JSC PT & Performance Black & Gold theme.',
      badgeCategory:
        generatedDraft.badgeCategory.trim() || 'JSC PT & Performance · Studio Offer',
      enabled: brief.enabledOnCreate,
      audience: brief.audience,
      excludeAdmins: true,
      pages: brief.pages.length > 0 ? brief.pages : ['home'],
      triggerType: brief.triggerType,
      delaySeconds: Math.max(0, Number(brief.delaySeconds) || 0),
      scrollThresholdPx: Math.max(0, Number(brief.scrollThresholdPx) || 0),
      autoCloseSeconds: Math.max(0, Number(brief.autoCloseSeconds) || 0),
      frequencyMode: brief.frequencyMode,
      maxTimesPerVisit: Math.max(1, Number(brief.maxTimesPerVisit) || 1),
      cooldownMinutes: Math.max(0, Number(brief.cooldownMinutes) || 0),
      customHeadline: generatedDraft.customHeadline.trim(),
      customSubheadline: generatedDraft.customSubheadline.trim(),
      customOfferPriceTag: generatedDraft.customOfferPriceTag.trim(),
      customBody: generatedDraft.customBody.trim(),
      customHighlights: generatedDraft.customHighlights
        .map((h) => h.trim())
        .filter(Boolean),
      customCtaLabel: generatedDraft.customCtaLabel.trim() || 'Reserve Your Training Slot →',
      customCtaTargetPage: generatedDraft.customCtaTargetPage,
      customFootnote:
        generatedDraft.customFootnote.trim() ||
        'Private Gym Studio · Keystone House, Boundary Road, Rushden NN10 0BW',
      isCustomGenerated: targetPopupId !== 'custom_admin_announcement',
      createdAtIso: new Date().toISOString(),
      generationPromptSummary: brief.campaignTopic.trim(),
    };

    commitConfigUpdate(
      (prev) => ({
        ...prev,
        rules: {
          ...prev.rules,
          [targetPopupId]: newRule,
        },
      }),
      generatedDraft.editingExistingId
        ? `Saved adjustments to "${newRule.name}".`
        : `Generated & saved new popup "${newRule.name}" to Auto Popups!`
    );

    setShowGenerateModal(false);
    if (openLivePreviewAfterSave) {
      window.setTimeout(() => {
        onPreviewPopup(targetPopupId);
      }, 120);
    }
  };

  // Put custom generated popups first so newly generated popups are immediately visible at the top, followed by built-in popups
  const orderedPopupIds = useMemo<AutomatedPopupId[]>(() => {
    const customIds = Object.keys(config.rules)
      .filter((id) => !BUILT_IN_POPUP_IDS.includes(id as never))
      .sort((a, b) => {
        const aTime = config.rules[a]?.createdAtIso || '';
        const bTime = config.rules[b]?.createdAtIso || '';
        return bTime.localeCompare(aTime);
      });
    return [...customIds, ...BUILT_IN_POPUP_IDS];
  }, [config.rules]);

  const filteredPopupIds = useMemo(() => {
    return orderedPopupIds.filter((id) => {
      const rule = config.rules[id];
      if (!rule) return false;
      if (activeFilter === 'enabled') return rule.enabled;
      if (activeFilter === 'disabled') return !rule.enabled;
      return true;
    });
  }, [orderedPopupIds, config.rules, activeFilter]);

  const enabledCount = useMemo(() => {
    return orderedPopupIds.filter((id) => config.rules[id]?.enabled).length;
  }, [orderedPopupIds, config.rules]);

  const customGeneratedCount = useMemo(() => {
    return orderedPopupIds.filter((id) => !BUILT_IN_POPUP_IDS.includes(id as never)).length;
  }, [orderedPopupIds]);

  return (
    <div className="space-y-6">
      {/* Top Control Header */}
      <div className="bg-white text-slate-900 rounded-2xl p-5 sm:p-6 border-2 border-amber-400/80 shadow-sm">
        <div className="flex flex-col gap-4">
          <div className="w-full space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
              <Bell className="w-3.5 h-3.5" />
              <span>Admin Automated Popups &amp; Gemini Popup Generator</span>
            </div>
            <h3 className="w-full font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
              Control Who Sees Each Popup, On Which Page, After What Duration &amp; How Often
            </h3>
            <p className="w-full text-xs sm:text-sm text-slate-600 leading-relaxed">
              Manage every automatic modal, promotional banner, and onboarding popup from one place,
              or click <strong className="text-amber-700">Generate New Popup</strong> to create a
              brand-new JSC PT &amp; Performance Black &amp; Gold themed popup powered by Gemini AI.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Primary Button: Generate New Popup */}
            <button
              type="button"
              onClick={handleOpenNewGeneratorModal}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs uppercase tracking-wider inline-flex items-center gap-2 shadow-sm border-2 border-amber-300 cursor-pointer transition-all"
            >
              <Sparkles className="w-4 h-4 text-slate-950" />
              <span>Generate New Popup</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMaster}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors border ${
                config.masterEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Master Auto-Popups: {config.masterEnabled ? 'ACTIVE' : 'PAUSED'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleResetImpressions()}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              title="Clear browser impression history so you can re-test once-per-visit popups immediately"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-600" />
              <span>Reset My Test Impressions</span>
            </button>

            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
              <span>Restore Defaults</span>
            </button>
          </div>
        </div>

        {/* Quick Status Strip */}
        <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
              Active Rules
            </div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {enabledCount} / {orderedPopupIds.length} Enabled
            </div>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-300 p-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-800">
              AI Generated Popups
            </div>
            <div className="text-lg font-bold text-amber-900 mt-0.5">
              {customGeneratedCount} Custom {customGeneratedCount === 1 ? 'Popup' : 'Popups'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
              Intro Offer (£100)
            </div>
            <div className="text-sm font-bold text-amber-700 mt-0.5">
              {config.rules.intro_6_session_package_offer.delaySeconds}s on Booking Diary
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
              Test Data Flash Banner
            </div>
            <div className="text-sm font-bold text-emerald-700 mt-0.5">
              Fitness Tracker · {config.rules.test_data_flash.autoCloseSeconds}s
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
              Last Updated
            </div>
            <div className="text-xs font-mono text-slate-700 mt-1 truncate">
              {new Date(config.updatedAtIso).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Save Toast Banner */}
      {saveNotice && (
        <div
          role="status"
          className="rounded-xl bg-slate-900 border-2 border-amber-400 px-4 py-3 flex items-center justify-between gap-3 text-white text-xs sm:text-sm font-semibold shadow-md"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{saveNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveNotice(null)}
            className="text-xs font-mono underline text-amber-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Unique Visitor Trial Pass Banner Scroll-Trigger & Parameter Controls */}
      <AdminVisitorTrialBannerControls onStatusNotice={onStatusNotice} />

      {/* Filter Bar & Secondary Generate Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5 mr-1">
            <Filter className="w-3.5 h-3.5 text-slate-700" />
            Filter Popups:
          </span>
          {(
            [
              { id: 'all', label: `All Popups (${orderedPopupIds.length})` },
              { id: 'enabled', label: `Enabled (${enabledCount})` },
              {
                id: 'disabled',
                label: `Disabled (${orderedPopupIds.length - enabledCount})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeFilter === tab.id
                  ? 'bg-slate-900 text-amber-300 border border-amber-400'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleOpenNewGeneratorModal}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Generate New Popup</span>
          </button>
        </div>
      </div>

      {/* Individual Popup Rule Cards */}
      <div className="space-y-5">
        {filteredPopupIds.map((popupId, index) => {
          const rule = config.rules[popupId];
          if (!rule) return null;
          const imp = impressions[popupId] || {
            sessionCount: 0,
            totalCount: 0,
            lastShownAtMs: 0,
            lastShownDateIso: '',
          };
          const isCustomEditablePopup =
            Boolean(rule.isCustomGenerated) ||
            popupId === 'custom_admin_announcement' ||
            !BUILT_IN_POPUP_IDS.includes(popupId as never);

          return (
            <div
              key={popupId}
              className={`rounded-2xl border-2 transition-all bg-white shadow-xs overflow-hidden ${
                rule.enabled
                  ? isCustomEditablePopup && rule.isCustomGenerated
                    ? 'border-amber-400'
                    : 'border-slate-300'
                  : 'border-slate-200 opacity-85 bg-slate-50/60'
              }`}
            >
              {/* Card Header */}
              <div
                className={`px-5 py-4 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  rule.enabled
                    ? isCustomEditablePopup && rule.isCustomGenerated
                      ? 'bg-slate-950 text-white border-amber-400/50'
                      : 'bg-slate-900 text-white border-slate-800'
                    : 'bg-slate-100 text-slate-800 border-slate-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider font-extrabold ${
                        rule.enabled
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-300 text-slate-700'
                      }`}
                    >
                      Popup #{index + 1} · {rule.badgeCategory}
                    </span>
                    {rule.isCustomGenerated && (
                      <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/50 text-[10px] font-mono uppercase tracking-wider font-bold inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        Gemini AI Generated
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider font-bold ${
                        rule.enabled
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : 'bg-rose-100 text-rose-700 border border-rose-300'
                      }`}
                    >
                      {rule.enabled ? 'ENABLED' : 'DISABLED'}
                    </span>
                    <span
                      className={`text-[11px] font-mono ${
                        rule.enabled ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Shown this visit: <strong>{imp.sessionCount}</strong> · Lifetime:{' '}
                      <strong>{imp.totalCount}</strong>
                    </span>
                  </div>
                  <h4
                    className={`font-display text-lg sm:text-xl font-bold tracking-tight ${
                      rule.enabled ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {rule.name}
                  </h4>
                  <p
                    className={`text-xs leading-relaxed ${
                      rule.enabled ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {rule.description}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPreviewPopup(popupId)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      rule.enabled
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View / Preview Popup</span>
                  </button>

                  {isCustomEditablePopup && (
                    <button
                      type="button"
                      onClick={() => handleOpenExistingPopupInEditorModal(rule)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                        rule.enabled
                          ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-amber-400/60'
                          : 'bg-white hover:bg-slate-100 text-slate-900 border-slate-300'
                      }`}
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Adjust in Popup Studio</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleResetImpressions(popupId)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border ${
                      rule.enabled
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                    title="Reset session and lifetime impression count for this popup"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reset Count</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateRule(
                        popupId,
                        { enabled: !rule.enabled },
                        `${!rule.enabled ? 'Enabled' : 'Disabled'} "${rule.name}".`
                      )
                    }
                    className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                      rule.enabled
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {rule.enabled ? 'Disable Popup' : 'Enable Popup'}
                  </button>

                  {rule.isCustomGenerated && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomPopup(popupId, rule.name)}
                      className="p-2 rounded-xl bg-rose-950/60 hover:bg-rose-700 text-rose-200 hover:text-white border border-rose-500/40 cursor-pointer transition-colors"
                      title="Delete this custom generated popup"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Card Body: 4 Structured Columns for Who, Where, When/Duration, How Often */}
              <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                {/* 1. WHO SEES IT (TARGET AUDIENCE) */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900">
                    <Users className="w-4 h-4 text-rose-600" />
                    <span>1. Who Sees It (Audience)</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Target User Segment
                    </label>
                    <select
                      value={rule.audience}
                      onChange={(e) =>
                        handleUpdateRule(
                          popupId,
                          { audience: e.target.value as PopupTargetAudience },
                          `Updated target audience for "${rule.name}".`
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                    >
                      {POPUP_AUDIENCE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">
                      {
                        POPUP_AUDIENCE_OPTIONS.find((o) => o.id === rule.audience)
                          ?.description
                      }
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-200/80 text-slate-700 text-[11px] font-semibold">
                      <ShieldAlert className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                      <span>
                        Never auto-shown to Admin (use &ldquo;View / Preview Popup&rdquo; above)
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. ON WHICH PAGE(S) */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900">
                    <Layers className="w-4 h-4 text-emerald-600" />
                    <span>2. On Which Page(s)</span>
                  </div>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {POPUP_PAGE_OPTIONS.map((pageOpt) => {
                      const isChecked =
                        rule.pages.includes('all_pages')
                          ? pageOpt.id === 'all_pages'
                          : rule.pages.includes(pageOpt.id);
                      return (
                        <label
                          key={pageOpt.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleRulePage(popupId, pageOpt.id)}
                            className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                          />
                          <span className="truncate">{pageOpt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* 3. AFTER WHAT DURATION / TRIGGER */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span>3. Trigger &amp; Duration</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Trigger Event / Condition
                    </label>
                    <select
                      value={rule.triggerType}
                      onChange={(e) =>
                        handleUpdateRule(
                          popupId,
                          { triggerType: e.target.value as PopupTriggerType },
                          `Updated trigger condition for "${rule.name}".`
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                    >
                      {POPUP_TRIGGER_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Delay on Page (sec)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={600}
                        value={rule.delaySeconds}
                        onChange={(e) =>
                          handleUpdateRule(popupId, {
                            delaySeconds: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Auto-Close (sec)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={300}
                        value={rule.autoCloseSeconds}
                        onChange={(e) =>
                          handleUpdateRule(popupId, {
                            autoCloseSeconds: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                        title="0 = stays open until the user closes it"
                      />
                    </div>
                  </div>

                  {rule.triggerType === 'scroll_depth' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Scroll Depth Threshold (px)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        step={20}
                        value={rule.scrollThresholdPx}
                        onChange={(e) =>
                          handleUpdateRule(popupId, {
                            scrollThresholdPx: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                      />
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500 leading-snug">
                    {rule.autoCloseSeconds > 0
                      ? `Automatically dismisses after ${rule.autoCloseSeconds} second(s).`
                      : 'Stays open until the visitor clicks close or completes action.'}
                  </p>
                </div>

                {/* 4. HOW MANY TIMES PER VISIT / FREQUENCY */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900">
                    <MousePointerClick className="w-4 h-4 text-indigo-600" />
                    <span>4. Frequency &amp; Caps</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Display Frequency Rule
                    </label>
                    <select
                      value={rule.frequencyMode}
                      onChange={(e) =>
                        handleUpdateRule(
                          popupId,
                          { frequencyMode: e.target.value as PopupFrequencyMode },
                          `Updated frequency rule for "${rule.name}".`
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                    >
                      {POPUP_FREQUENCY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Max Per Visit
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={
                          rule.frequencyMode === 'once_per_visit'
                            ? 1
                            : rule.maxTimesPerVisit
                        }
                        disabled={rule.frequencyMode === 'once_per_visit'}
                        onChange={(e) =>
                          handleUpdateRule(popupId, {
                            maxTimesPerVisit: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 text-xs font-mono font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Cooldown (mins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10080}
                        value={rule.cooldownMinutes}
                        onChange={(e) =>
                          handleUpdateRule(popupId, {
                            cooldownMinutes: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                        title="Minimum minutes between repeat displays (0 = no extra cooldown)"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-snug">
                    {
                      POPUP_FREQUENCY_OPTIONS.find((o) => o.id === rule.frequencyMode)
                        ?.description
                    }
                  </p>
                </div>
              </div>

              {/* Adjustable Content Editor for Custom / Gemini Generated Popups */}
              {isCustomEditablePopup && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-200 bg-amber-50/40">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      <span>
                        Adjust Popup Content &amp; Theme Copy (JSC PT &amp; Performance Black &amp; Gold Theme)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenExistingPopupInEditorModal(rule)}
                      className="text-xs font-bold text-slate-900 bg-amber-300 hover:bg-amber-400 px-3 py-1 rounded-lg border border-amber-500 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Open Full Generator &amp; Live Theme Preview</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Popup Headline
                      </label>
                      <input
                        type="text"
                        value={rule.customHeadline || ''}
                        onChange={(e) =>
                          handleUpdateRule(popupId, { customHeadline: e.target.value })
                        }
                        placeholder="e.g. New 6-Week Strength Block Now Open!"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Gold Badge Category / Offer Tag
                      </label>
                      <input
                        type="text"
                        value={rule.customOfferPriceTag || rule.badgeCategory || ''}
                        onChange={(e) =>
                          handleUpdateRule(popupId, {
                            customOfferPriceTag: e.target.value,
                            badgeCategory: e.target.value || rule.badgeCategory,
                          })
                        }
                        placeholder="e.g. Free 30m Consult + £25/hr 1-to-1 PT"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          CTA Button Label
                        </label>
                        <input
                          type="text"
                          value={rule.customCtaLabel || ''}
                          onChange={(e) =>
                            handleUpdateRule(popupId, { customCtaLabel: e.target.value })
                          }
                          placeholder="View Slots →"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          CTA Target Page
                        </label>
                        <select
                          value={rule.customCtaTargetPage || 'diary'}
                          onChange={(e) =>
                            handleUpdateRule(popupId, {
                              customCtaTargetPage: e.target.value as PopupTargetPage,
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                        >
                          {POPUP_PAGE_OPTIONS.filter((p) => p.id !== 'all_pages').map(
                            (p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Popup Subheadline
                      </label>
                      <input
                        type="text"
                        value={rule.customSubheadline || ''}
                        onChange={(e) =>
                          handleUpdateRule(popupId, { customSubheadline: e.target.value })
                        }
                        placeholder="Supporting subheadline shown directly underneath the main title..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Studio Footer Note
                      </label>
                      <input
                        type="text"
                        value={rule.customFootnote || ''}
                        onChange={(e) =>
                          handleUpdateRule(popupId, { customFootnote: e.target.value })
                        }
                        placeholder="Private Gym Studio · Keystone House, Rushden"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Popup Body Copy
                      </label>
                      <textarea
                        rows={2}
                        value={rule.customBody || ''}
                        onChange={(e) =>
                          handleUpdateRule(popupId, { customBody: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                      />
                    </div>
                    {Array.isArray(rule.customHighlights) && rule.customHighlights.length > 0 && (
                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Key Bullet Points (One per line)
                        </label>
                        <textarea
                          rows={3}
                          value={rule.customHighlights.join('\n')}
                          onChange={(e) =>
                            handleUpdateRule(popupId, {
                              customHighlights: e.target.value
                                .split('\n')
                                .map((line) => line.trim())
                                .filter(Boolean),
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 font-medium"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {popupId === 'fat_bastard_meal_alert' && (
                <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-red-600" />
                      <span>
                        Single-Meal Calorie Trigger Limit:{' '}
                        <strong className="font-mono text-red-600">
                          {rule.calorieThresholdKcal ?? 900} kcal
                        </strong>
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      When enabled, meals over this calorie limit automatically open the Fat Bastard Alert popup on the AI Meal Scanner.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[900, 1000, 1100, 1200, 1500].map((presetKcal) => {
                      const currentLimit = rule.calorieThresholdKcal ?? 900;
                      return (
                        <button
                          key={presetKcal}
                          type="button"
                          onClick={() =>
                            handleUpdateRule(
                              popupId,
                              { calorieThresholdKcal: presetKcal },
                              `Updated Fat Bastard Alert limit to >${presetKcal} kcal.`
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer transition ${
                            currentLimit === presetKcal
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          {presetKcal} kcal
                        </button>
                      );
                    })}
                    <input
                      type="number"
                      min={300}
                      max={10000}
                      step={50}
                      value={rule.calorieThresholdKcal ?? 900}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!Number.isNaN(val) && val >= 300) {
                          handleUpdateRule(popupId, { calorieThresholdKcal: val });
                        }
                      }}
                      aria-label="Fat Bastard Alert Calorie Threshold"
                      className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* =====================================================================
          GENERATE NEW POPUP MODAL WINDOW (JSC PT & PERFORMANCE BLACK & GOLD THEME)
         ===================================================================== */}
      {showGenerateModal && (
        <div
          onClick={() => setShowGenerateModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="generate-new-popup-modal-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-slate-950 rounded-2xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl my-auto"
          >
            {/* Modal Header */}
            <div className="bg-slate-950 text-white px-5 py-4 border-b-2 border-amber-400 flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px] font-mono uppercase tracking-wider font-extrabold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>JSC PT &amp; Performance · Gemini AI Popup Studio</span>
                </div>
                <h2
                  id="generate-new-popup-modal-title"
                  className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight text-white"
                >
                  {generatedDraft?.editingExistingId
                    ? `Adjust Generated Popup: ${generatedDraft.name}`
                    : 'Generate New Popup & Operating Parameters'}
                </h2>
                <p className="text-xs text-slate-300">
                  Detail the campaign brief and operating parameters below, click{' '}
                  <strong className="text-amber-300">Generate Popup</strong> to build it with
                  Gemini, and adjust every headline, bullet point, and rule in real time.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                aria-label="Close popup generator window"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 bg-white">
              {/* Quick Campaign Templates Bar */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 inline-flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-amber-600" />
                  Quick-Fill Studio Templates:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {PRESET_CAMPAIGN_TOPICS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setBrief((prev) => ({
                          ...prev,
                          campaignTopic: preset.campaignTopic,
                          offerOrPriceTag: preset.offerOrPriceTag,
                          keyDetails: preset.keyDetails,
                          ctaTargetPage: preset.ctaTargetPage,
                        }))
                      }
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-50 text-slate-900 border border-slate-300 hover:border-amber-400 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* STEP 1 & STEP 2: Campaign Information + Operating Parameters */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left 6 Cols: Step 1 — Popup Campaign & Content Information */}
                <div className="lg:col-span-6 rounded-2xl border-2 border-slate-900 bg-white overflow-hidden shadow-xs">
                  <div className="bg-slate-900 text-white px-4 py-3 border-b border-amber-400/50 flex items-center justify-between">
                    <span className="text-xs font-mono uppercase tracking-wider font-extrabold text-amber-400">
                      Step 1 · Popup Topic, Offer &amp; Theme Information
                    </span>
                    <span className="text-[11px] text-slate-300">Black, White &amp; Gold Theme</span>
                  </div>

                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-900 mb-1">
                        Popup Topic / Campaign Goal *
                      </label>
                      <input
                        type="text"
                        value={brief.campaignTopic}
                        onChange={(e) =>
                          setBrief((prev) => ({ ...prev, campaignTopic: e.target.value }))
                        }
                        placeholder="e.g. 6-Week Summer Strength & Conditioning Transformation Block"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-900 mb-1">
                          Offer / Price / Incentive Highlight
                        </label>
                        <input
                          type="text"
                          value={brief.offerOrPriceTag}
                          onChange={(e) =>
                            setBrief((prev) => ({ ...prev, offerOrPriceTag: e.target.value }))
                          }
                          placeholder="e.g. Free 30m Consult + £25/hr 1-to-1 PT"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-900 mb-1">
                          Tone &amp; Copy Style
                        </label>
                        <select
                          value={brief.toneStyle}
                          onChange={(e) =>
                            setBrief((prev) => ({ ...prev, toneStyle: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                        >
                          {TONE_STYLE_OPTIONS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-900 mb-1">
                        Key Details, Benefits &amp; Specific Instructions for Gemini
                      </label>
                      <textarea
                        rows={3}
                        value={brief.keyDetails}
                        onChange={(e) =>
                          setBrief((prev) => ({ ...prev, keyDetails: e.target.value }))
                        }
                        placeholder="Describe any specific benefits, dates, session details, or instructions you want Gemini to include in the popup..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 leading-relaxed focus:outline-none focus:border-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-900 mb-1">
                          CTA Button Destination Page
                        </label>
                        <select
                          value={brief.ctaTargetPage}
                          onChange={(e) => {
                            const nextPage = e.target.value as PopupTargetPage;
                            setBrief((prev) => ({ ...prev, ctaTargetPage: nextPage }));
                            if (generatedDraft) {
                              setGeneratedDraft((prev) =>
                                prev ? { ...prev, customCtaTargetPage: nextPage } : prev
                              );
                            }
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                        >
                          {POPUP_PAGE_OPTIONS.filter((p) => p.id !== 'all_pages').map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-900 mb-1">
                          Preferred CTA Button Text
                        </label>
                        <input
                          type="text"
                          value={brief.preferredCtaLabel}
                          onChange={(e) =>
                            setBrief((prev) => ({
                              ...prev,
                              preferredCtaLabel: e.target.value,
                            }))
                          }
                          placeholder="e.g. Reserve Your Training Slot →"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right 6 Cols: Step 2 — Operating Parameters */}
                <div className="lg:col-span-6 rounded-2xl border-2 border-slate-900 bg-white overflow-hidden shadow-xs">
                  <div className="bg-slate-900 text-white px-4 py-3 border-b border-amber-400/50 flex items-center justify-between">
                    <span className="text-xs font-mono uppercase tracking-wider font-extrabold text-amber-400">
                      Step 2 · Operating Parameters (Audience, Pages, Timing &amp; Frequency)
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={brief.enabledOnCreate}
                        onChange={(e) =>
                          setBrief((prev) => ({ ...prev, enabledOnCreate: e.target.checked }))
                        }
                        className="rounded border-slate-600 text-amber-400 focus:ring-amber-400"
                      />
                      <span>Enable Immediately</span>
                    </label>
                  </div>

                  <div className="p-4 space-y-4">
                    {/* Audience */}
                    <div>
                      <label className="block text-xs font-bold text-slate-900 mb-1">
                        1. Who Sees It (Target Audience)
                      </label>
                      <select
                        value={brief.audience}
                        onChange={(e) =>
                          setBrief((prev) => ({
                            ...prev,
                            audience: e.target.value as PopupTargetAudience,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                      >
                        {POPUP_AUDIENCE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Target Pages */}
                    <div>
                      <label className="block text-xs font-bold text-slate-900 mb-1.5">
                        2. On Which Page(s) Should This Popup Operate?
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {POPUP_PAGE_OPTIONS.map((pageOpt) => {
                          const isChecked =
                            brief.pages.includes('all_pages')
                              ? pageOpt.id === 'all_pages'
                              : brief.pages.includes(pageOpt.id);
                          return (
                            <label
                              key={pageOpt.id}
                              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                                isChecked
                                  ? 'bg-slate-900 text-amber-300 border-slate-900 font-bold'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleBriefPage(pageOpt.id)}
                                className="rounded border-slate-300 text-amber-500"
                              />
                              <span className="truncate">{pageOpt.shortLabel}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Trigger & Timing */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-bold text-slate-900 mb-1">
                          3. Trigger Condition &amp; Timing
                        </label>
                        <select
                          value={brief.triggerType}
                          onChange={(e) =>
                            setBrief((prev) => ({
                              ...prev,
                              triggerType: e.target.value as PopupTriggerType,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
                        >
                          {POPUP_TRIGGER_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Delay on Page (sec)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={600}
                          value={brief.delaySeconds}
                          onChange={(e) =>
                            setBrief((prev) => ({
                              ...prev,
                              delaySeconds: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Scroll Threshold (px)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={5000}
                          step={20}
                          value={brief.scrollThresholdPx}
                          onChange={(e) =>
                            setBrief((prev) => ({
                              ...prev,
                              scrollThresholdPx: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Auto-Close (0 = manual)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={300}
                          value={brief.autoCloseSeconds}
                          onChange={(e) =>
                            setBrief((prev) => ({
                              ...prev,
                              autoCloseSeconds: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                        />
                      </div>
                    </div>

                    {/* Frequency & Caps */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-900 mb-1">
                          4. Frequency Rule
                        </label>
                        <select
                          value={brief.frequencyMode}
                          onChange={(e) =>
                            setBrief((prev) => ({
                              ...prev,
                              frequencyMode: e.target.value as PopupFrequencyMode,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                        >
                          {POPUP_FREQUENCY_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Max Per Visit
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={
                            brief.frequencyMode === 'once_per_visit'
                              ? 1
                              : brief.maxTimesPerVisit
                          }
                          disabled={brief.frequencyMode === 'once_per_visit'}
                          onChange={(e) =>
                            setBrief((prev) => ({
                              ...prev,
                              maxTimesPerVisit: Math.max(1, Number(e.target.value) || 1),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 text-xs font-mono font-bold text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Cooldown (mins)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={10080}
                          value={brief.cooldownMinutes}
                          onChange={(e) =>
                            setBrief((prev) => ({
                              ...prev,
                              cooldownMinutes: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Generate Popup Action Bar */}
              <div className="rounded-2xl bg-slate-950 text-white p-4 border-2 border-amber-400 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-0.5 text-center sm:text-left">
                  <div className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
                    Ready to Build with Gemini AI
                  </div>
                  <p className="text-xs text-slate-300">
                    {generatorStatusNote ||
                      'Click "Generate Popup" to have Gemini write a full JSC PT & Performance Black & Gold popup tailored to your parameters.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isGeneratingWithGemini}
                  onClick={handleGeneratePopupWithGemini}
                  className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-xs sm:text-sm uppercase tracking-wider inline-flex items-center gap-2 shadow-lg cursor-pointer transition-all shrink-0"
                >
                  {isGeneratingWithGemini ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Generating Popup with Gemini...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {generatedDraft ? 'Regenerate Popup with Gemini' : 'Generate Popup'}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* STEP 3: Adjust Generated Popup & Live JSC PT & Performance Theme Preview */}
              {generatedDraft && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2 border-t-2 border-slate-200">
                  {/* Left 6 Cols: Adjust Newly Generated Popup Fields */}
                  <div className="lg:col-span-6 rounded-2xl border-2 border-slate-900 bg-slate-50 p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                      <div>
                        <span className="text-[11px] font-mono uppercase tracking-wider font-extrabold text-amber-700">
                          Step 3 · Adjust Newly Generated Popup
                        </span>
                        <h3 className="font-display text-lg font-bold uppercase text-slate-900">
                          Fine-Tune Headlines, Copy &amp; Highlights
                        </h3>
                      </div>
                      <span className="px-2.5 py-1 rounded bg-slate-900 text-amber-300 text-[10px] font-mono uppercase font-bold">
                        Live Editable
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Internal Admin Rule Title
                        </label>
                        <input
                          type="text"
                          value={generatedDraft.name}
                          onChange={(e) =>
                            setGeneratedDraft((prev) =>
                              prev ? { ...prev, name: e.target.value } : prev
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Top Gold Badge Category
                        </label>
                        <input
                          type="text"
                          value={generatedDraft.badgeCategory}
                          onChange={(e) =>
                            setGeneratedDraft((prev) =>
                              prev ? { ...prev, badgeCategory: e.target.value } : prev
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Main Display Headline
                      </label>
                      <input
                        type="text"
                        value={generatedDraft.customHeadline}
                        onChange={(e) =>
                          setGeneratedDraft((prev) =>
                            prev ? { ...prev, customHeadline: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Supporting Subheadline
                      </label>
                      <input
                        type="text"
                        value={generatedDraft.customSubheadline}
                        onChange={(e) =>
                          setGeneratedDraft((prev) =>
                            prev ? { ...prev, customSubheadline: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Gold Offer / Price Callout Banner
                      </label>
                      <input
                        type="text"
                        value={generatedDraft.customOfferPriceTag}
                        onChange={(e) =>
                          setGeneratedDraft((prev) =>
                            prev ? { ...prev, customOfferPriceTag: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Main Popup Body Copy
                      </label>
                      <textarea
                        rows={3}
                        value={generatedDraft.customBody}
                        onChange={(e) =>
                          setGeneratedDraft((prev) =>
                            prev ? { ...prev, customBody: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 leading-relaxed"
                      />
                    </div>

                    {/* Editable Bullet Points */}
                    <div className="space-y-2">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Key Highlights / Bullet Points
                      </label>
                      {generatedDraft.customHighlights.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const val = e.target.value;
                              setGeneratedDraft((prev) => {
                                if (!prev) return prev;
                                const next = [...prev.customHighlights];
                                next[idx] = val;
                                return { ...prev, customHighlights: next };
                              });
                            }}
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setGeneratedDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      customHighlights: prev.customHighlights.filter(
                                        (_, i) => i !== idx
                                      ),
                                    }
                                  : prev
                              )
                            }
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                            title="Remove bullet point"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={newHighlightInput}
                          onChange={(e) => setNewHighlightInput(e.target.value)}
                          placeholder="Add another bullet highlight..."
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newHighlightInput.trim()) return;
                            setGeneratedDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    customHighlights: [
                                      ...prev.customHighlights,
                                      newHighlightInput.trim(),
                                    ],
                                  }
                                : prev
                            );
                            setNewHighlightInput('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold cursor-pointer"
                        >
                          + Add Bullet
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          CTA Button Label
                        </label>
                        <input
                          type="text"
                          value={generatedDraft.customCtaLabel}
                          onChange={(e) =>
                            setGeneratedDraft((prev) =>
                              prev ? { ...prev, customCtaLabel: e.target.value } : prev
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          CTA Destination Page
                        </label>
                        <select
                          value={generatedDraft.customCtaTargetPage}
                          onChange={(e) => {
                            const nextTarget = e.target.value as PopupTargetPage;
                            setGeneratedDraft((prev) =>
                              prev ? { ...prev, customCtaTargetPage: nextTarget } : prev
                            );
                            setBrief((prev) => ({ ...prev, ctaTargetPage: nextTarget }));
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                        >
                          {POPUP_PAGE_OPTIONS.filter((p) => p.id !== 'all_pages').map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Footer Note
                      </label>
                      <input
                        type="text"
                        value={generatedDraft.customFootnote}
                        onChange={(e) =>
                          setGeneratedDraft((prev) =>
                            prev ? { ...prev, customFootnote: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  {/* Right 6 Cols: Live JSC PT & Performance Black, White & Gold Theme Preview */}
                  <div className="lg:col-span-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono uppercase tracking-wider font-extrabold text-slate-900">
                        Live Popup Theme Preview (JSC PT &amp; Performance Black, White &amp; Gold)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Updates automatically as you edit
                      </span>
                    </div>

                    {/* Simulated Backdrop & Actual Popup Card */}
                    <div className="rounded-2xl bg-slate-950/90 p-4 sm:p-6 border-2 border-slate-900 flex items-center justify-center">
                      <div className="bg-white border-2 border-amber-400 rounded-2xl w-full overflow-hidden shadow-2xl">
                        {/* Popup Black & Gold Header */}
                        <div className="bg-slate-950 text-white px-5 py-4 border-b-2 border-amber-400 flex items-start justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-mono uppercase tracking-wider font-extrabold">
                              <Sparkles className="w-3 h-3" />
                              <span>{generatedDraft.badgeCategory}</span>
                            </div>
                            <h4 className="font-display text-lg sm:text-xl font-bold uppercase tracking-tight text-white leading-tight">
                              {generatedDraft.customHeadline}
                            </h4>
                            {generatedDraft.customSubheadline && (
                              <p className="text-xs text-amber-300 font-medium leading-snug">
                                {generatedDraft.customSubheadline}
                              </p>
                            )}
                          </div>
                          <span className="p-1 rounded-lg text-slate-400 bg-slate-900 shrink-0">
                            <X className="w-4 h-4" />
                          </span>
                        </div>

                        {/* Popup White Body with Black & Gold Accents */}
                        <div className="p-5 space-y-4 bg-white">
                          {generatedDraft.customOfferPriceTag && (
                            <div className="rounded-xl bg-slate-950 text-amber-300 border border-amber-400 px-3.5 py-2.5 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-mono uppercase tracking-wider font-extrabold">
                                Featured Offer
                              </span>
                              <span className="text-xs sm:text-sm font-extrabold text-white">
                                {generatedDraft.customOfferPriceTag}
                              </span>
                            </div>
                          )}

                          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                            {generatedDraft.customBody}
                          </p>

                          {generatedDraft.customHighlights.length > 0 && (
                            <div className="rounded-xl bg-amber-50/70 border border-amber-300 p-3.5 space-y-2">
                              <div className="text-[11px] font-mono uppercase tracking-wider font-extrabold text-slate-900">
                                What&apos;s Included:
                              </div>
                              <ul className="space-y-1.5">
                                {generatedDraft.customHighlights.map((bullet, i) => (
                                  <li
                                    key={i}
                                    className="flex items-start gap-2 text-xs text-slate-800 font-medium"
                                  >
                                    <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                    <span>{bullet}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {generatedDraft.customFootnote && (
                            <p className="text-[11px] text-slate-500 font-medium">
                              {generatedDraft.customFootnote}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                            <span className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700">
                              Dismiss
                            </span>
                            <span className="px-4 py-2 rounded-xl bg-slate-950 text-amber-300 border border-amber-400 text-xs font-extrabold uppercase tracking-wide">
                              {generatedDraft.customCtaLabel}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Summary of Operating Parameters */}
                    <div className="rounded-xl bg-slate-100 border border-slate-300 p-3.5 space-y-1 text-xs text-slate-700">
                      <div className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                        Configured Operating Parameters:
                      </div>
                      <div>
                        • <strong>Audience:</strong>{' '}
                        {POPUP_AUDIENCE_OPTIONS.find((a) => a.id === brief.audience)?.label}
                      </div>
                      <div>
                        • <strong>Target Pages:</strong>{' '}
                        {brief.pages
                          .map(
                            (p) =>
                              POPUP_PAGE_OPTIONS.find((o) => o.id === p)?.shortLabel || p
                          )
                          .join(', ')}
                      </div>
                      <div>
                        • <strong>Trigger &amp; Timing:</strong>{' '}
                        {POPUP_TRIGGER_OPTIONS.find((t) => t.id === brief.triggerType)?.label} (
                        {brief.delaySeconds}s delay
                        {brief.autoCloseSeconds > 0
                          ? ` · auto-closes after ${brief.autoCloseSeconds}s`
                          : ' · manual dismiss'}
                        )
                      </div>
                      <div>
                        • <strong>Frequency:</strong>{' '}
                        {
                          POPUP_FREQUENCY_OPTIONS.find((f) => f.id === brief.frequencyMode)
                            ?.label
                        }
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-100 px-5 py-3.5 border-t border-slate-300 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {generatedDraft && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSaveGeneratedPopup(true)}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-400 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Save &amp; Preview Live Popup</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveGeneratedPopup(false)}
                      className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 border-2 border-slate-950 text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {generatedDraft.editingExistingId
                          ? 'Save Adjusted Popup'
                          : 'Save & Add to Auto Popups'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
