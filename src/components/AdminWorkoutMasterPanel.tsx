import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  Copy,
  Dumbbell,
  Edit3,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { CommonExerciseName, MemberGoal, MemberProfile } from '../types';
import { COMMON_EXERCISES } from '../data/seedData';
import {
  ALL_DAYS_OF_WEEK,
  ClientAddedExerciseRecord,
  DayOfWeekName,
  EXERCISE_GROUP_CATEGORIES,
  ExerciseGroupCategory,
  getDefaultSelectedTrainingDays,
  loadAllClientAddedExercises,
  loadGlobalPreselectedExercises,
  mapCategoryToDefaultCommonExercise,
  PreselectedExercisePreset,
  ROUTINE_EXERCISES_UPDATED_EVENT,
  saveAllClientAddedExercises,
  saveGlobalPreselectedExercises,
} from './ClientWorkoutRoutinePlannerTab';
import {
  applyGoalAssumedWorkoutScheduleToStore,
  CLIENT_PROFILES_STORAGE_KEY,
  ClientComprehensiveProfileData,
  loadAllClientComprehensiveProfiles,
  saveAllClientComprehensiveProfiles,
} from './ClientProfilePage';
import {
  buildBespokeWeeklyRoutineForUser,
  DEFAULT_EXERCISE_PROGRESSION_MAP,
  deleteExerciseFromCatalogAndMaster,
  ExerciseWeightProgressionConfig,
  getExerciseProgressionConfig,
  inferExperienceTierFromProfile,
  loadWorkoutMasterConfig,
  MultiGoalBlendingStrategy,
  resetWorkoutMasterConfigToDefaults,
  saveUpdatedExerciseWithProgression,
  saveWorkoutMasterConfig,
  WORKOUT_MASTER_UPDATED_EVENT,
  WorkoutMasterConfig,
  WorkoutMasterSuggestedTemplate,
} from '../utils/workoutMasterConfig';

interface AdminWorkoutMasterPanelProps {
  members: MemberProfile[];
  onShowStatus?: (message: string) => void;
}

const ALL_MEMBER_GOALS: MemberGoal[] = [
  'Strength Training',
  'Weight Loss & Nutrition',
  'Running Club',
  'Duo Sessions',
];

type WorkoutMasterSubTab =
  | 'ai_parameters'
  | 'suggested_workouts'
  | 'exercises_progression'
  | 'client_simulator';

export const AdminWorkoutMasterPanel: React.FC<AdminWorkoutMasterPanelProps> = ({
  members,
  onShowStatus,
}) => {
  const [subTab, setSubTab] = useState<WorkoutMasterSubTab>('ai_parameters');
  const [config, setConfig] = useState<WorkoutMasterConfig>(() => loadWorkoutMasterConfig());
  const [catalog, setCatalog] = useState<PreselectedExercisePreset[]>(() =>
    loadGlobalPreselectedExercises()
  );
  const [clientAddedExercises, setClientAddedExercises] = useState<ClientAddedExerciseRecord[]>(
    () => loadAllClientAddedExercises()
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    const syncCatalog = () => {
      setCatalog(loadGlobalPreselectedExercises());
      setClientAddedExercises(loadAllClientAddedExercises());
    };
    const syncMaster = () => {
      setConfig(loadWorkoutMasterConfig());
    };
    window.addEventListener(ROUTINE_EXERCISES_UPDATED_EVENT, syncCatalog);
    window.addEventListener(WORKOUT_MASTER_UPDATED_EVENT, syncMaster);
    return () => {
      window.removeEventListener(ROUTINE_EXERCISES_UPDATED_EVENT, syncCatalog);
      window.removeEventListener(WORKOUT_MASTER_UPDATED_EVENT, syncMaster);
    };
  }, []);

  const notify = (msg: string) => {
    setStatusNotice(msg);
    if (onShowStatus) onShowStatus(msg);
  };

  const commitConfig = (next: WorkoutMasterConfig, message?: string) => {
    const saved = saveWorkoutMasterConfig(next);
    setConfig(saved);
    if (message) notify(message);
  };

  // =========================================================================
  // SUBTAB 2: SUGGESTED WORKOUTS MANAGER STATE
  // =========================================================================
  const [templateGoalFilter, setTemplateGoalFilter] = useState<MemberGoal | 'ALL'>('ALL');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [showAddTemplateForm, setShowAddTemplateForm] = useState<boolean>(false);

  const [tplName, setTplName] = useState('');
  const [tplFocusTitle, setTplFocusTitle] = useState('');
  const [tplCoachingNote, setTplCoachingNote] = useState('');
  const [tplTargetGoals, setTplTargetGoals] = useState<MemberGoal[]>(['Strength Training']);
  const [tplDaysPerWeek, setTplDaysPerWeek] = useState<number[]>([2, 3, 4, 5]);
  const [tplSexFocus, setTplSexFocus] = useState<'all' | 'Male' | 'Female'>('all');
  const [tplMinBwKg, setTplMinBwKg] = useState<string>('');
  const [tplMaxBwKg, setTplMaxBwKg] = useState<string>('');
  const [tplMinHeightCm, setTplMinHeightCm] = useState<string>('');
  const [tplMaxHeightCm, setTplMaxHeightCm] = useState<string>('');
  const [tplIntensityBiasPct, setTplIntensityBiasPct] = useState<string>('100');
  const [tplPresetIds, setTplPresetIds] = useState<string[]>([
    'lg_barbell_back_squat',
    'ca_bench_press',
    'bs_weighted_pullups',
  ]);
  const [tplIsActive, setTplIsActive] = useState<boolean>(true);

  const resetTemplateForm = () => {
    setEditingTemplateId(null);
    setTplName('');
    setTplFocusTitle('');
    setTplCoachingNote('');
    setTplTargetGoals(['Strength Training']);
    setTplDaysPerWeek([2, 3, 4, 5]);
    setTplSexFocus('all');
    setTplMinBwKg('');
    setTplMaxBwKg('');
    setTplMinHeightCm('');
    setTplMaxHeightCm('');
    setTplIntensityBiasPct('100');
    setTplPresetIds(['lg_barbell_back_squat', 'ca_bench_press', 'bs_weighted_pullups']);
    setTplIsActive(true);
  };

  const startEditTemplate = (tpl: WorkoutMasterSuggestedTemplate) => {
    setEditingTemplateId(tpl.id);
    setShowAddTemplateForm(true);
    setTplName(tpl.name);
    setTplFocusTitle(tpl.focusTitle);
    setTplCoachingNote(tpl.coachingNote);
    setTplTargetGoals(tpl.targetGoals.length > 0 ? tpl.targetGoals : ['Strength Training']);
    setTplDaysPerWeek(
      tpl.recommendedDaysPerWeek.length > 0 ? tpl.recommendedDaysPerWeek : [2, 3, 4]
    );
    setTplSexFocus(tpl.sexFocus || 'all');
    setTplMinBwKg(typeof tpl.minBodyweightKg === 'number' ? String(tpl.minBodyweightKg) : '');
    setTplMaxBwKg(typeof tpl.maxBodyweightKg === 'number' ? String(tpl.maxBodyweightKg) : '');
    setTplMinHeightCm(typeof tpl.minHeightCm === 'number' ? String(tpl.minHeightCm) : '');
    setTplMaxHeightCm(typeof tpl.maxHeightCm === 'number' ? String(tpl.maxHeightCm) : '');
    setTplIntensityBiasPct(String(tpl.intensityBiasPct || 100));
    setTplPresetIds(tpl.presetIds.length > 0 ? tpl.presetIds : []);
    setTplIsActive(tpl.isActive !== false);
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplFocusTitle.trim() || tplPresetIds.length === 0) return;
    const record: WorkoutMasterSuggestedTemplate = {
      id: editingTemplateId || `wm_tpl_custom_${Date.now()}`,
      name: tplName.trim(),
      focusTitle: tplFocusTitle.trim(),
      coachingNote:
        tplCoachingNote.trim() || 'Bespoke template defined in Admin Workout Master.',
      targetGoals: tplTargetGoals.length > 0 ? tplTargetGoals : ['Strength Training'],
      recommendedDaysPerWeek:
        tplDaysPerWeek.length > 0 ? [...tplDaysPerWeek].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7],
      sexFocus: tplSexFocus,
      minBodyweightKg: tplMinBwKg.trim() ? Number(tplMinBwKg) : undefined,
      maxBodyweightKg: tplMaxBwKg.trim() ? Number(tplMaxBwKg) : undefined,
      minHeightCm: tplMinHeightCm.trim() ? Number(tplMinHeightCm) : undefined,
      maxHeightCm: tplMaxHeightCm.trim() ? Number(tplMaxHeightCm) : undefined,
      presetIds: tplPresetIds,
      intensityBiasPct: Math.max(60, Math.min(130, Number(tplIntensityBiasPct) || 100)),
      isActive: tplIsActive,
      isCustom: !editingTemplateId || editingTemplateId.startsWith('wm_tpl_custom_'),
    };

    const exists = config.suggestedWorkouts.some((t) => t.id === record.id);
    const nextList = exists
      ? config.suggestedWorkouts.map((t) => (t.id === record.id ? record : t))
      : [record, ...config.suggestedWorkouts];

    commitConfig(
      { ...config, suggestedWorkouts: nextList },
      `${exists ? 'Updated' : 'Added'} suggested workout template "${record.name}".`
    );
    setShowAddTemplateForm(false);
    resetTemplateForm();
  };

  const handleDeleteTemplate = (id: string, name: string) => {
    const nextList = config.suggestedWorkouts.filter((t) => t.id !== id);
    commitConfig(
      { ...config, suggestedWorkouts: nextList },
      `Removed suggested workout "${name}" from Workout Master.`
    );
  };

  const handleDuplicateTemplate = (tpl: WorkoutMasterSuggestedTemplate) => {
    const copy: WorkoutMasterSuggestedTemplate = {
      ...tpl,
      id: `wm_tpl_custom_${Date.now()}`,
      name: `${tpl.name} (Copy)`,
      isCustom: true,
    };
    commitConfig(
      { ...config, suggestedWorkouts: [copy, ...config.suggestedWorkouts] },
      `Duplicated "${tpl.name}".`
    );
  };

  // =========================================================================
  // SUBTAB 3: EXERCISES, WEIGHT LEVELS & WEEKLY INCREASES STATE
  // =========================================================================
  const [exCatFilter, setExCatFilter] = useState<ExerciseGroupCategory | 'ALL'>('ALL');
  const [editingExId, setEditingExId] = useState<string | null>(null);
  const [showAddExForm, setShowAddExForm] = useState<boolean>(false);

  const [exTitle, setExTitle] = useState('');
  const [exGroup, setExGroup] = useState<ExerciseGroupCategory>('Chest & Arms');
  const [exMappedCommon, setExMappedCommon] = useState<CommonExerciseName>('Barbell Bench Press');
  const [exGoals, setExGoals] = useState<MemberGoal[]>(['Strength Training']);
  const [exSets, setExSets] = useState('4');
  const [exReps, setExReps] = useState('8');
  const [exRestSec, setExRestSec] = useState('90');
  const [exCue, setExCue] = useState('');
  const [exWeightBegKg, setExWeightBegKg] = useState('30');
  const [exWeightIntKg, setExWeightIntKg] = useState('55');
  const [exWeightAdvKg, setExWeightAdvKg] = useState('85');
  const [exBwRatio, setExBwRatio] = useState('0.70');
  const [exProgMode, setExProgMode] = useState<'kg_per_week' | 'pct_per_week'>('kg_per_week');
  const [exWeeklyIncKg, setExWeeklyIncKg] = useState('2.5');
  const [exWeeklyIncPct, setExWeeklyIncPct] = useState('2.5');
  const [exDeloadWeeks, setExDeloadWeeks] = useState('4');

  const resetExForm = () => {
    setEditingExId(null);
    setExTitle('');
    setExGroup('Chest & Arms');
    setExMappedCommon('Barbell Bench Press');
    setExGoals(['Strength Training']);
    setExSets('4');
    setExReps('8');
    setExRestSec('90');
    setExCue('');
    setExWeightBegKg('30');
    setExWeightIntKg('55');
    setExWeightAdvKg('85');
    setExBwRatio('0.70');
    setExProgMode('kg_per_week');
    setExWeeklyIncKg('2.5');
    setExWeeklyIncPct('2.5');
    setExDeloadWeeks('4');
  };

  const startEditExercise = (preset: PreselectedExercisePreset) => {
    const prog = getExerciseProgressionConfig(preset.presetId, preset, config);
    setEditingExId(preset.presetId);
    setShowAddExForm(true);
    setExTitle(preset.title);
    setExGroup(preset.groupCategory);
    setExMappedCommon(preset.mappedCommonExercise);
    setExGoals(
      preset.recommendedGoals.length > 0 ? preset.recommendedGoals : ['Strength Training']
    );
    setExSets(String(preset.defaultSets));
    setExReps(String(preset.defaultReps));
    setExRestSec(String(preset.defaultRestSeconds));
    setExCue(preset.coachingCue);
    setExWeightBegKg(String(prog.weightLevelBeginnerKg));
    setExWeightIntKg(String(prog.weightLevelIntermediateKg));
    setExWeightAdvKg(String(prog.weightLevelAdvancedKg));
    setExBwRatio(String(prog.bodyweightRatio));
    setExProgMode(prog.progressionMode);
    setExWeeklyIncKg(String(prog.weeklyIncreaseKg));
    setExWeeklyIncPct(String(prog.weeklyIncreasePct));
    setExDeloadWeeks(String(prog.deloadEveryWeeks));
  };

  const handleSaveExercise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exTitle.trim()) return;
    const presetId = editingExId || `wm_ex_${Date.now()}`;
    const intermediateKg = Math.max(0, Number(exWeightIntKg) || 0);

    const updatedPreset: PreselectedExercisePreset = {
      presetId,
      title: exTitle.trim(),
      mappedCommonExercise: exMappedCommon,
      groupCategory: exGroup,
      recommendedGoals: exGoals.length > 0 ? exGoals : ['Strength Training'],
      defaultSets: Math.max(1, Math.min(15, parseInt(exSets, 10) || 4)),
      defaultReps: Math.max(1, Math.min(100, parseInt(exReps, 10) || 8)),
      defaultRestSeconds: Math.max(15, Math.min(300, parseInt(exRestSec, 10) || 90)),
      weightScalingType: intermediateKg <= 0 ? 'bodyweight' : 'fixed_kg',
      weightFactor: intermediateKg,
      defaultWeightKgOverride: intermediateKg > 0 ? intermediateKg : undefined,
      coachingCue:
        exCue.trim() ||
        'Maintain controlled eccentric tempo, braced trunk, and progressive weekly overload.',
    };

    const progression: ExerciseWeightProgressionConfig = {
      presetId,
      weightLevelBeginnerKg: Math.max(0, Number(exWeightBegKg) || 0),
      weightLevelIntermediateKg: intermediateKg,
      weightLevelAdvancedKg: Math.max(0, Number(exWeightAdvKg) || 0),
      bodyweightRatio: Math.max(0, Number(exBwRatio) || 0),
      progressionMode: exProgMode,
      weeklyIncreaseKg: Math.max(0, Number(exWeeklyIncKg) || 0),
      weeklyIncreasePct: Math.max(0, Number(exWeeklyIncPct) || 0),
      deloadEveryWeeks: Math.max(2, Math.min(12, parseInt(exDeloadWeeks, 10) || 4)),
      aiSelectable: true,
    };

    saveUpdatedExerciseWithProgression(updatedPreset, progression, catalog);
    setCatalog(loadGlobalPreselectedExercises());
    setConfig(loadWorkoutMasterConfig());
    notify(
      `${editingExId ? 'Updated' : 'Added'} exercise "${updatedPreset.title}" (Beg ${progression.weightLevelBeginnerKg}kg / Int ${progression.weightLevelIntermediateKg}kg / Adv ${progression.weightLevelAdvancedKg}kg · +${
        progression.progressionMode === 'kg_per_week'
          ? `${progression.weeklyIncreaseKg}kg/wk`
          : `${progression.weeklyIncreasePct}%/wk`
      }).`
    );
    setShowAddExForm(false);
    resetExForm();
  };

  const handlePromoteClientAddedExercise = (item: ClientAddedExerciseRecord) => {
    const promoted: PreselectedExercisePreset = {
      ...item,
      isClientAddedOnly: false,
    };
    const defaultProg = getExerciseProgressionConfig(item.presetId, promoted, config);
    saveUpdatedExerciseWithProgression(promoted, defaultProg, catalog);
    const remaining = clientAddedExercises.filter((c) => c.presetId !== item.presetId);
    saveAllClientAddedExercises(remaining);
    setClientAddedExercises(remaining);
    setCatalog(loadGlobalPreselectedExercises());
    setConfig(loadWorkoutMasterConfig());
    notify(`Promoted "${item.title}" to Admin Workout Master Exercise Catalog.`);
  };

  // =========================================================================
  // SUBTAB 4: BESPOKE CLIENT SIMULATOR & PUSH TO DIARY STATE
  // =========================================================================
  const allClientProfiles = useMemo(
    () => loadAllClientComprehensiveProfiles(members),
    [members, subTab]
  );
  const selectableMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.uid &&
          (m as MemberProfile & { role?: string }).role !== 'admin' &&
          m.uid !== 'admin_craig_collett'
      ),
    [members]
  );
  const [simUid, setSimUid] = useState<string>(
    () => selectableMembers[0]?.uid || 'collett_personal_user'
  );
  const [simSex, setSimSex] = useState<'Male' | 'Female' | 'Prefer not to say'>('Male');
  const [simWeightKg, setSimWeightKg] = useState<number>(80);
  const [simHeightCm, setSimHeightCm] = useState<number>(178);
  const [simAge, setSimAge] = useState<number>(32);
  const [simDaysCount, setSimDaysCount] = useState<number>(3);
  const [simGoals, setSimGoals] = useState<MemberGoal[]>(['Strength Training']);
  const [aiPreviewResult, setAiPreviewResult] = useState<{
    routineName: string;
    aiCoachSummary: string;
    usedLiveAi: boolean;
    exercises: Array<{
      exerciseName: string;
      variationLabel?: string;
      sets: number;
      reps: number;
      weightKg: number;
      restSeconds?: number;
      notes?: string;
    }>;
  } | null>(null);
  const [isCallingAiPreview, setIsCallingAiPreview] = useState(false);

  const handleSelectSimulatorMember = (uid: string) => {
    setSimUid(uid);
    const prof = allClientProfiles[uid];
    if (prof) {
      setSimSex(prof.sex && prof.sex !== 'Unknown' ? prof.sex : 'Prefer not to say');
      setSimWeightKg(prof.baselineWeightKg || 78);
      setSimHeightCm(prof.heightCm || 175);
      setSimAge(prof.age || 32);
      setSimDaysCount(prof.preferredTrainingDaysPerWeek || 3);
      setSimGoals(
        Array.isArray(prof.selectedGoals) && prof.selectedGoals.length > 0
          ? prof.selectedGoals
          : [prof.primaryGoal || 'Strength Training']
      );
    }
    setAiPreviewResult(null);
  };

  const simTrainingDays = useMemo(
    () => getDefaultSelectedTrainingDays(simDaysCount),
    [simDaysCount]
  );

  const simProfileInput = useMemo(() => {
    const existing = allClientProfiles[simUid];
    return {
      ...(existing || {}),
      uid: simUid,
      displayName: existing?.displayName || 'Simulated Member',
      sex: simSex,
      baselineWeightKg: simWeightKg,
      heightCm: simHeightCm,
      age: simAge,
      primaryGoal: simGoals[0] || 'Strength Training',
      selectedGoals: simGoals,
      preferredTrainingDaysPerWeek: simDaysCount,
    };
  }, [allClientProfiles, simUid, simSex, simWeightKg, simHeightCm, simAge, simGoals, simDaysCount]);

  const simulatedWeeklyDiary = useMemo(
    () =>
      buildBespokeWeeklyRoutineForUser({
        profile: simProfileInput,
        trainingDays: simTrainingDays,
        selectedGoalsOverride: simGoals,
        config,
        catalog,
      }),
    [simProfileInput, simTrainingDays, simGoals, config, catalog]
  );

  const handleRunServerAiSimulation = async () => {
    setIsCallingAiPreview(true);
    try {
      const expTier = inferExperienceTierFromProfile(simProfileInput);
      const response = await fetch('/api/workout-routine-ai/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          presetId: simGoals.includes('Running Club')
            ? 'hyrox_engine'
            : simGoals.includes('Weight Loss & Nutrition')
              ? 'fat_loss_metabolic'
              : 'full_body_strength',
          presetLabel: `${simGoals.join(' + ')} (${simDaysCount}-Day Bespoke Split)`,
          workoutGoal: simGoals.join(' + '),
          selectedGoals: simGoals,
          experienceLevel: expTier,
          bodyweightKg: simWeightKg,
          heightCm: simHeightCm,
          sex: simSex,
          age: simAge,
          trainingDaysPerWeek: simDaysCount,
          workoutMasterConfig: config,
          customPrompt: `Admin Workout Master Simulation for ${simSex}, ${simWeightKg}kg, ${simHeightCm}cm, Age ${simAge}, Goals: ${simGoals.join(' + ')}`,
        }),
      });
      if (!response.ok) throw new Error('AI simulation request failed');
      const data = await response.json();
      setAiPreviewResult({
        routineName: String(data.routineName || 'Bespoke AI Routine'),
        aiCoachSummary: String(data.aiCoachSummary || ''),
        usedLiveAi: Boolean(data.usedLiveAi),
        exercises: Array.isArray(data.exercises) ? data.exercises : [],
      });
      notify(`Simulated AI prescription generated using live Workout Master variable parameters.`);
    } catch {
      notify('Offline fallback active — previewing local deterministic Workout Master prescription.');
    } finally {
      setIsCallingAiPreview(false);
    }
  };

  const handlePushBespokeRoutineToClientDiary = () => {
    const memberObj = members.find((m) => m.uid === simUid);
    const updated = applyGoalAssumedWorkoutScheduleToStore({
      uid: simUid,
      displayName: memberObj?.displayName || simProfileInput.displayName,
      memberGoal: simGoals[0] || 'Strength Training',
      selectedGoals: simGoals,
      weeklySessionsCount: simDaysCount,
      sex: simSex,
      heightCm: simHeightCm,
      currentWeightKg: simWeightKg,
      source: 'admin_workout_master_push',
      markBaselineSuggested: true,
    });

    if (updated && typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(CLIENT_PROFILES_STORAGE_KEY);
        const store: Record<string, ClientComprehensiveProfileData> = raw ? JSON.parse(raw) : {};
        if (store[simUid]) {
          store[simUid].plannedWeeklyRoutine = simulatedWeeklyDiary;
          store[simUid].sex = simSex;
          store[simUid].heightCm = simHeightCm;
          store[simUid].baselineWeightKg = simWeightKg;
          store[simUid].age = simAge;
          store[simUid].selectedGoals = simGoals;
          store[simUid].selectedTrainingDays = simTrainingDays;
          store[simUid].preferredTrainingDaysPerWeek = simDaysCount;
          saveAllClientComprehensiveProfiles(store);
        }
      } catch {
        // ignore storage errors
      }
    }

    notify(
      `Assigned unique ${simDaysCount}-day bespoke Workout Diary (${simGoals.join(
        ' + '
      )} · ${simSex}, ${simWeightKg}kg, ${simHeightCm}cm) to ${
        memberObj?.displayName || simUid
      }!`
    );
  };

  const filteredTemplates = useMemo(
    () =>
      templateGoalFilter === 'ALL'
        ? config.suggestedWorkouts
        : config.suggestedWorkouts.filter((t) => t.targetGoals.includes(templateGoalFilter)),
    [config.suggestedWorkouts, templateGoalFilter]
  );

  const filteredCatalogExercises = useMemo(
    () =>
      exCatFilter === 'ALL' ? catalog : catalog.filter((p) => p.groupCategory === exCatFilter),
    [catalog, exCatFilter]
  );

  return (
    <section className="border border-slate-200 rounded-2xl bg-white p-5 sm:p-6 shadow-xs space-y-6">
      {/* Admin Console Section Header — Matches Standard White Admin Panels */}
      <div className="border-b border-slate-200 pb-4 space-y-3">
        <div className="space-y-1.5 w-full">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-amber-700">
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600" />
            <span>Workout Master · AI Biometric Rules, Multi-Goal Settings &amp; Exercise Overload</span>
          </div>
          <h2 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
            Workout Master — Suggested Workouts, Biometric AI Rules &amp; Exercise Progression
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed w-full">
            Configure multi-goal Questionnaire permissions, fine-tune the AI parameters that scale every client&rsquo;s routine by{' '}
            <strong>sex, weight, height, age &amp; experience</strong>, re-define/add/remove Suggested Workouts, add new exercises with Beginner/Intermediate/Advanced weight levels &amp;{' '}
            <strong>weekly weight increases</strong>, and assign unique bespoke routines to each member&rsquo;s Workout Diary.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('ai_parameters')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                subTab === 'ai_parameters'
                  ? 'bg-slate-900 text-amber-300 shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>AI Variables &amp; Questionnaire Settings</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('suggested_workouts')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                subTab === 'suggested_workouts'
                  ? 'bg-slate-900 text-amber-300 shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Suggested Workouts ({config.suggestedWorkouts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('exercises_progression')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                subTab === 'exercises_progression'
                  ? 'bg-slate-900 text-amber-300 shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Exercises, Weight Levels &amp; Weekly +kg ({catalog.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('client_simulator')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                subTab === 'client_simulator'
                  ? 'bg-slate-900 text-amber-300 shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Client Simulator &amp; Push to Diary</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const reset = resetWorkoutMasterConfigToDefaults();
              setConfig(reset);
              notify('Reset Workout Master parameters & suggested workouts back to Coach Collett defaults.');
            }}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Master Defaults</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBTAB 1: AI BIOMETRIC PARAMETERS & QUESTIONNAIRE MULTI-GOAL SETTINGS */}
      {/* ===================================================================== */}
      {subTab === 'ai_parameters' && (
        <div className="space-y-6">
          {/* A. Questionnaire Multi-Goal Settings */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 uppercase font-display flex items-center gap-2">
                  <Target className="w-4 h-4 text-amber-600" />
                  <span>Questionnaire Settings — Multi-Goal Selection &amp; Blending</span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Allow clients to pick more than 1 goal on the Macro Questionnaire, Intake Discovery &amp; Client Profile Questionnaire. Multiple goals automatically reshape their example workout routine &amp; Workout Diary.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  commitConfig(config, 'Saved Questionnaire Multi-Goal & AI Biometric Parameters!')
                }
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Parameters</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.questionnaireSettings.allowMultipleGoals}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      questionnaireSettings: {
                        ...prev.questionnaireSettings,
                        allowMultipleGoals: e.target.checked,
                      },
                    }))
                  }
                  className="mt-0.5 rounded border-slate-300 text-slate-900"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Allow Multiple Goals (&gt;1 Goal)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    When enabled, users can combine multiple goals in Questionnaires &amp; Routine Builder.
                  </div>
                </div>
              </label>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <label className="block text-xs font-bold text-slate-900">
                  Max Goals Selectable Per Client
                </label>
                <select
                  value={config.questionnaireSettings.maxSelectableGoals}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      questionnaireSettings: {
                        ...prev.questionnaireSettings,
                        maxSelectableGoals: Number(e.target.value) || 4,
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold bg-white"
                >
                  <option value={2}>Up to 2 Goals</option>
                  <option value={3}>Up to 3 Goals</option>
                  <option value={4}>All 4 Goals</option>
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <label className="block text-xs font-bold text-slate-900">
                  Multi-Goal Blending Strategy
                </label>
                <select
                  value={config.questionnaireSettings.multiGoalBlendingStrategy}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      questionnaireSettings: {
                        ...prev.questionnaireSettings,
                        multiGoalBlendingStrategy: e.target.value as MultiGoalBlendingStrategy,
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold bg-white"
                >
                  <option value="balanced_split">Balanced 50/50 Day Rotation &amp; Volume</option>
                  <option value="primary_70_secondary_30">70% Primary Goal / 30% Secondary</option>
                  <option value="hybrid_circuit">Hybrid Day Blend (Primary + Secondary Finisher)</option>
                </select>
              </div>

              <label className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.questionnaireSettings.autoRegenerateDiaryOnSave}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      questionnaireSettings: {
                        ...prev.questionnaireSettings,
                        autoRegenerateDiaryOnSave: e.target.checked,
                      },
                    }))
                  }
                  className="mt-0.5 rounded border-slate-300 text-slate-900"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Auto-Set Unique Workout Diary
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Automatically rebuilds the client&rsquo;s Workout Diary whenever they save Questionnaire goals or training days.
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* B. Biological Sex, Bodyweight & Height Leverage Multipliers */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Sex Multipliers */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>Sex Scaling Factors (Load / Vol / Rest)</span>
              </div>
              {(['Male', 'Female', 'Prefer not to say'] as const).map((sexKey) => {
                const mod = config.aiBiometricParameters.sexMultipliers[sexKey];
                return (
                  <div key={sexKey} className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1.5">
                    <div className="text-xs font-bold text-slate-800">{sexKey}</div>
                    <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                      <div>
                        <span className="block text-[9px] text-slate-500">Load ×</span>
                        <input
                          type="number"
                          step="0.02"
                          min="0.4"
                          max="1.4"
                          value={mod.loadMultiplier}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              aiBiometricParameters: {
                                ...prev.aiBiometricParameters,
                                sexMultipliers: {
                                  ...prev.aiBiometricParameters.sexMultipliers,
                                  [sexKey]: { ...mod, loadMultiplier: Number(e.target.value) || 1 },
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-bold"
                        />
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-500">Volume ×</span>
                        <input
                          type="number"
                          step="0.02"
                          min="0.6"
                          max="1.5"
                          value={mod.volumeMultiplier}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              aiBiometricParameters: {
                                ...prev.aiBiometricParameters,
                                sexMultipliers: {
                                  ...prev.aiBiometricParameters.sexMultipliers,
                                  [sexKey]: { ...mod, volumeMultiplier: Number(e.target.value) || 1 },
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-bold"
                        />
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-500">Rest ×</span>
                        <input
                          type="number"
                          step="0.05"
                          min="0.6"
                          max="1.5"
                          value={mod.restMultiplier}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              aiBiometricParameters: {
                                ...prev.aiBiometricParameters,
                                sexMultipliers: {
                                  ...prev.aiBiometricParameters.sexMultipliers,
                                  [sexKey]: { ...mod, restMultiplier: Number(e.target.value) || 1 },
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-bold"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bodyweight & Height Leverage Scaling */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                <span>Weight (kg) &amp; Height (cm) Leverage Curves</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Ref Bodyweight (kg)
                  </label>
                  <input
                    type="number"
                    value={config.aiBiometricParameters.bodyweightScaling.referenceWeightKg}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        aiBiometricParameters: {
                          ...prev.aiBiometricParameters,
                          bodyweightScaling: {
                            ...prev.aiBiometricParameters.bodyweightScaling,
                            referenceWeightKg: Number(e.target.value) || 78,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Lower-Body BW Slope
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    value={config.aiBiometricParameters.bodyweightScaling.lowerBodyScaleSlope}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        aiBiometricParameters: {
                          ...prev.aiBiometricParameters,
                          bodyweightScaling: {
                            ...prev.aiBiometricParameters.bodyweightScaling,
                            lowerBodyScaleSlope: Number(e.target.value) || 0.85,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Upper-Body BW Slope
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    value={config.aiBiometricParameters.bodyweightScaling.upperBodyScaleSlope}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        aiBiometricParameters: {
                          ...prev.aiBiometricParameters,
                          bodyweightScaling: {
                            ...prev.aiBiometricParameters.bodyweightScaling,
                            upperBodyScaleSlope: Number(e.target.value) || 0.72,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Tall Height Threshold (cm)
                  </label>
                  <input
                    type="number"
                    value={config.aiBiometricParameters.heightLeverageScaling.tallThresholdCm}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        aiBiometricParameters: {
                          ...prev.aiBiometricParameters,
                          heightLeverageScaling: {
                            ...prev.aiBiometricParameters.heightLeverageScaling,
                            tallThresholdCm: Number(e.target.value) || 185,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Tall Hinge/Squat Load ×
                  </label>
                  <input
                    type="number"
                    step="0.02"
                    value={
                      config.aiBiometricParameters.heightLeverageScaling
                        .tallSquatDeadliftLoadModifier
                    }
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        aiBiometricParameters: {
                          ...prev.aiBiometricParameters,
                          heightLeverageScaling: {
                            ...prev.aiBiometricParameters.heightLeverageScaling,
                            tallSquatDeadliftLoadModifier: Number(e.target.value) || 0.94,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Short Threshold Strength ×
                  </label>
                  <input
                    type="number"
                    step="0.02"
                    value={config.aiBiometricParameters.heightLeverageScaling.shortStrengthBonus}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        aiBiometricParameters: {
                          ...prev.aiBiometricParameters,
                          heightLeverageScaling: {
                            ...prev.aiBiometricParameters.heightLeverageScaling,
                            shortStrengthBonus: Number(e.target.value) || 1.04,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Experience & Age Modifiers */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
                <Dumbbell className="w-4 h-4 text-rose-600" />
                <span>Experience Tier &amp; Age Recovery Multipliers</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {(['Beginner', 'Intermediate', 'Advanced'] as const).map((tier) => (
                  <div key={tier}>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                      {tier} ×
                    </label>
                    <input
                      type="number"
                      step="0.02"
                      value={config.aiBiometricParameters.experienceMultipliers[tier]}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          aiBiometricParameters: {
                            ...prev.aiBiometricParameters,
                            experienceMultipliers: {
                              ...prev.aiBiometricParameters.experienceMultipliers,
                              [tier]: Number(e.target.value) || 1,
                            },
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono font-bold"
                    />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Age &lt;30 Rest Mult
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    value={config.aiBiometricParameters.ageRecoveryModifiers.under30RestMult}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        aiBiometricParameters: {
                          ...prev.aiBiometricParameters,
                          ageRecoveryModifiers: {
                            ...prev.aiBiometricParameters.ageRecoveryModifiers,
                            under30RestMult: Number(e.target.value) || 0.95,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Age 45+ Rest Mult
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    value={config.aiBiometricParameters.ageRecoveryModifiers.over45RestMult}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        aiBiometricParameters: {
                          ...prev.aiBiometricParameters,
                          ageRecoveryModifiers: {
                            ...prev.aiBiometricParameters.ageRecoveryModifiers,
                            over45RestMult: Number(e.target.value) || 1.15,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Age 45+ Volume Mult
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    value={config.aiBiometricParameters.ageRecoveryModifiers.over45VolumeMult}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        aiBiometricParameters: {
                          ...prev.aiBiometricParameters,
                          ageRecoveryModifiers: {
                            ...prev.aiBiometricParameters.ageRecoveryModifiers,
                            over45VolumeMult: Number(e.target.value) || 0.9,
                          },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono font-bold"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* C. Per-Goal AI Sets / Reps / Rest / Intensity Profiles */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Per-Goal AI Prescription Rules (Blended Automatically When Multiple Goals Selected)
              </div>
              <button
                type="button"
                onClick={() =>
                  commitConfig(config, 'Saved Per-Goal Sets, Reps, Rest & Load Intensity Rules!')
                }
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save All AI Rules</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {ALL_MEMBER_GOALS.map((goalKey) => {
                const gp = config.aiBiometricParameters.goalParameterProfiles[goalKey];
                return (
                  <div key={goalKey} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-900">{goalKey}</div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div>
                        <span className="block text-[9px] text-slate-500">Sets (Min-Max)</span>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            value={gp.setsMin}
                            onChange={(e) =>
                              setConfig((prev) => ({
                                ...prev,
                                aiBiometricParameters: {
                                  ...prev.aiBiometricParameters,
                                  goalParameterProfiles: {
                                    ...prev.aiBiometricParameters.goalParameterProfiles,
                                    [goalKey]: { ...gp, setsMin: Number(e.target.value) || 3 },
                                  },
                                },
                              }))
                            }
                            className="w-1/2 rounded border border-slate-300 bg-white px-1.5 py-1 font-bold text-center"
                          />
                          <input
                            type="number"
                            value={gp.setsMax}
                            onChange={(e) =>
                              setConfig((prev) => ({
                                ...prev,
                                aiBiometricParameters: {
                                  ...prev.aiBiometricParameters,
                                  goalParameterProfiles: {
                                    ...prev.aiBiometricParameters.goalParameterProfiles,
                                    [goalKey]: { ...gp, setsMax: Number(e.target.value) || 4 },
                                  },
                                },
                              }))
                            }
                            className="w-1/2 rounded border border-slate-300 bg-white px-1.5 py-1 font-bold text-center"
                          />
                        </div>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-500">Reps (Min-Max)</span>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            value={gp.repsMin}
                            onChange={(e) =>
                              setConfig((prev) => ({
                                ...prev,
                                aiBiometricParameters: {
                                  ...prev.aiBiometricParameters,
                                  goalParameterProfiles: {
                                    ...prev.aiBiometricParameters.goalParameterProfiles,
                                    [goalKey]: { ...gp, repsMin: Number(e.target.value) || 8 },
                                  },
                                },
                              }))
                            }
                            className="w-1/2 rounded border border-slate-300 bg-white px-1.5 py-1 font-bold text-center"
                          />
                          <input
                            type="number"
                            value={gp.repsMax}
                            onChange={(e) =>
                              setConfig((prev) => ({
                                ...prev,
                                aiBiometricParameters: {
                                  ...prev.aiBiometricParameters,
                                  goalParameterProfiles: {
                                    ...prev.aiBiometricParameters.goalParameterProfiles,
                                    [goalKey]: { ...gp, repsMax: Number(e.target.value) || 12 },
                                  },
                                },
                              }))
                            }
                            className="w-1/2 rounded border border-slate-300 bg-white px-1.5 py-1 font-bold text-center"
                          />
                        </div>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-500">Rest (sec)</span>
                        <input
                          type="number"
                          step="5"
                          value={gp.restSeconds}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              aiBiometricParameters: {
                                ...prev.aiBiometricParameters,
                                goalParameterProfiles: {
                                  ...prev.aiBiometricParameters.goalParameterProfiles,
                                  [goalKey]: { ...gp, restSeconds: Number(e.target.value) || 60 },
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 font-bold"
                        />
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-500">Load Factor ×</span>
                        <input
                          type="number"
                          step="0.02"
                          value={gp.loadIntensityFactor}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              aiBiometricParameters: {
                                ...prev.aiBiometricParameters,
                                goalParameterProfiles: {
                                  ...prev.aiBiometricParameters.goalParameterProfiles,
                                  [goalKey]: {
                                    ...gp,
                                    loadIntensityFactor: Number(e.target.value) || 1,
                                  },
                                },
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-1.5 py-1 font-bold"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBTAB 2: ADMIN SUGGESTED WORKOUTS MANAGER                            */}
      {/* ===================================================================== */}
      {subTab === 'suggested_workouts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTemplateGoalFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  templateGoalFilter === 'ALL'
                    ? 'bg-slate-900 text-amber-300'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Goals ({config.suggestedWorkouts.length})
              </button>
              {ALL_MEMBER_GOALS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setTemplateGoalFilter(g)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    templateGoalFilter === g
                      ? 'bg-slate-900 text-amber-300'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                resetTemplateForm();
                setShowAddTemplateForm((prev) => !prev);
              }}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddTemplateForm ? 'Close Template Editor' : 'Add Suggested Workout'}</span>
            </button>
          </div>

          {showAddTemplateForm && (
            <form
              onSubmit={handleSaveTemplate}
              className="rounded-2xl border-2 border-slate-900 bg-slate-50 p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h3 className="text-sm font-bold text-slate-900 uppercase">
                  {editingTemplateId ? 'Re-Define Suggested Workout' : 'Create New Suggested Workout'}
                </h3>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplIsActive}
                    onChange={(e) => setTplIsActive(e.target.checked)}
                  />
                  <span>Active for Client AI Generation</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Internal Template Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="e.g., Female Glute & Upper Strength Hybrid"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Workout Day Focus Title (Shown in Diary) *
                  </label>
                  <input
                    type="text"
                    required
                    value={tplFocusTitle}
                    onChange={(e) => setTplFocusTitle(e.target.value)}
                    placeholder="e.g., Lower Glute Sculpt + Back Strength"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Intensity Bias (%) &amp; Sex Target
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={60}
                      max={130}
                      value={tplIntensityBiasPct}
                      onChange={(e) => setTplIntensityBiasPct(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono font-bold"
                    />
                    <select
                      value={tplSexFocus}
                      onChange={(e) =>
                        setTplSexFocus(e.target.value as 'all' | 'Male' | 'Female')
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-semibold"
                    >
                      <option value="all">All Sexes</option>
                      <option value="Male">Male Only</option>
                      <option value="Female">Female Only</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Min Bodyweight kg (Opt)
                  </label>
                  <input
                    type="number"
                    value={tplMinBwKg}
                    onChange={(e) => setTplMinBwKg(e.target.value)}
                    placeholder="Any"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Max Bodyweight kg (Opt)
                  </label>
                  <input
                    type="number"
                    value={tplMaxBwKg}
                    onChange={(e) => setTplMaxBwKg(e.target.value)}
                    placeholder="Any"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Min Height cm (Opt)
                  </label>
                  <input
                    type="number"
                    value={tplMinHeightCm}
                    onChange={(e) => setTplMinHeightCm(e.target.value)}
                    placeholder="Any"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Max Height cm (Opt)
                  </label>
                  <input
                    type="number"
                    value={tplMaxHeightCm}
                    onChange={(e) => setTplMaxHeightCm(e.target.value)}
                    placeholder="Any"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Target Goals &amp; Recommended Days/Week
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_MEMBER_GOALS.map((g) => {
                    const active = tplTargetGoals.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() =>
                          setTplTargetGoals((prev) =>
                            prev.includes(g)
                              ? prev.length > 1
                                ? prev.filter((x) => x !== g)
                                : prev
                              : [...prev, g]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-amber-300 border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                  <span className="text-slate-300 self-center">|</span>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                    const active = tplDaysPerWeek.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          setTplDaysPerWeek((prev) =>
                            prev.includes(d)
                              ? prev.length > 1
                                ? prev.filter((x) => x !== d)
                                : prev
                              : [...prev, d]
                          )
                        }
                        className={`px-2 py-1 rounded-lg border text-xs font-mono font-bold cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-300'
                        }`}
                      >
                        {d}d
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Coaching Note
                </label>
                <input
                  type="text"
                  value={tplCoachingNote}
                  onChange={(e) => setTplCoachingNote(e.target.value)}
                  placeholder="Explains purpose & pacing..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Select Exercises in This Suggested Workout ({tplPresetIds.length} Selected) *
                </label>
                <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 p-2 rounded-xl border border-slate-200 bg-white">
                  {catalog.map((ex) => {
                    const checked = tplPresetIds.includes(ex.presetId);
                    return (
                      <button
                        key={ex.presetId}
                        type="button"
                        onClick={() =>
                          setTplPresetIds((prev) =>
                            prev.includes(ex.presetId)
                              ? prev.filter((id) => id !== ex.presetId)
                              : [...prev, ex.presetId]
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-semibold flex items-center justify-between gap-1 cursor-pointer ${
                          checked
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <span className="truncate">{ex.title}</span>
                        {checked && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddTemplateForm(false);
                    resetTemplateForm();
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingTemplateId ? 'Save Changes' : 'Add Suggested Workout'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className={`rounded-xl border p-4 space-y-2.5 transition-all ${
                  tpl.isActive
                    ? 'border-slate-200 bg-white'
                    : 'border-dashed border-slate-300 bg-slate-50 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      {tpl.targetGoals.map((g) => (
                        <span
                          key={g}
                          className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 text-[10px] font-bold"
                        >
                          {g}
                        </span>
                      ))}
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-mono font-bold">
                        {tpl.sexFocus === 'all' ? 'All Sexes' : `${tpl.sexFocus} Focus`} ·{' '}
                        {tpl.intensityBiasPct}% Load
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">{tpl.name}</h4>
                    <div className="text-xs font-semibold text-indigo-700">{tpl.focusTitle}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditTemplate(tpl)}
                      title="Re-define template"
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateTemplate(tpl)}
                      title="Duplicate template"
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(tpl.id, tpl.name)}
                      title="Remove template"
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600">{tpl.coachingNote}</p>

                <div className="flex flex-wrap gap-1 pt-1">
                  {tpl.presetIds.map((pid) => {
                    const ex = catalog.find((c) => c.presetId === pid);
                    return (
                      <span
                        key={pid}
                        className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-800"
                      >
                        {ex?.title || pid}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBTAB 3: EXERCISES, WEIGHT LEVELS & WEEKLY INCREASES MANAGER         */}
      {/* ===================================================================== */}
      {subTab === 'exercises_progression' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setExCatFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  exCatFilter === 'ALL'
                    ? 'bg-slate-900 text-amber-300'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Categories ({catalog.length})
              </button>
              {EXERCISE_GROUP_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setExCatFilter(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    exCatFilter === c.id
                      ? 'bg-slate-900 text-amber-300'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                resetExForm();
                setShowAddExForm((prev) => !prev);
              }}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddExForm ? 'Close Exercise Editor' : 'Add New Exercise & Progression'}</span>
            </button>
          </div>

          {showAddExForm && (
            <form
              onSubmit={handleSaveExercise}
              className="rounded-2xl border-2 border-slate-900 bg-slate-50 p-4 sm:p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-slate-900 uppercase border-b border-slate-200 pb-2">
                {editingExId
                  ? 'Edit Exercise Weight Levels & Weekly Progression'
                  : 'Add New Exercise with Weight Levels & Weekly Increase'}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Exercise Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={exTitle}
                    onChange={(e) => setExTitle(e.target.value)}
                    placeholder="e.g., Seated Cable Row"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Muscle / Goal Group
                  </label>
                  <select
                    value={exGroup}
                    onChange={(e) => {
                      const nextCat = e.target.value as ExerciseGroupCategory;
                      setExGroup(nextCat);
                      if (!editingExId) {
                        setExMappedCommon(mapCategoryToDefaultCommonExercise(nextCat));
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {EXERCISE_GROUP_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Firestore Log Category Mapping
                  </label>
                  <select
                    value={exMappedCommon}
                    onChange={(e) => setExMappedCommon(e.target.value as CommonExerciseName)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {COMMON_EXERCISES.map((ce) => (
                      <option key={ce} value={ce}>
                        {ce}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Default Sets / Reps / Rest(s)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={exSets}
                      onChange={(e) => setExSets(e.target.value)}
                      placeholder="Sets"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-mono font-bold text-center"
                    />
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={exReps}
                      onChange={(e) => setExReps(e.target.value)}
                      placeholder="Reps"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-mono font-bold text-center"
                    />
                    <input
                      type="number"
                      step={5}
                      min={15}
                      max={300}
                      value={exRestSec}
                      onChange={(e) => setExRestSec(e.target.value)}
                      placeholder="Rest"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-mono font-bold text-center"
                    />
                  </div>
                </div>
              </div>

              {/* Weight Levels & Weekly Progression Increments */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 space-y-3">
                <div className="text-xs font-bold text-indigo-950 uppercase">
                  Weight Levels by Ability &amp; Weekly Overload Progression
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Beginner (kg)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={exWeightBegKg}
                      onChange={(e) => setExWeightBegKg(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Intermediate (kg)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={exWeightIntKg}
                      onChange={(e) => setExWeightIntKg(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Advanced (kg)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={exWeightAdvKg}
                      onChange={(e) => setExWeightAdvKg(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      BW Ratio (× kg)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      value={exBwRatio}
                      onChange={(e) => setExBwRatio(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Progression Mode
                    </label>
                    <select
                      value={exProgMode}
                      onChange={(e) =>
                        setExProgMode(e.target.value as 'kg_per_week' | 'pct_per_week')
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold"
                    >
                      <option value="kg_per_week">Fixed kg / wk</option>
                      <option value="pct_per_week">% Increase / wk</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-800 mb-0.5">
                      Weekly +kg
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min={0}
                      value={exWeeklyIncKg}
                      onChange={(e) => setExWeeklyIncKg(e.target.value)}
                      className="w-full rounded-lg border border-emerald-400 bg-white px-2 py-1.5 font-mono font-bold text-emerald-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-800 mb-0.5">
                      Weekly +%
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={exWeeklyIncPct}
                      onChange={(e) => setExWeeklyIncPct(e.target.value)}
                      className="w-full rounded-lg border border-emerald-400 bg-white px-2 py-1.5 font-mono font-bold text-emerald-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Deload Every Wks
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={12}
                      value={exDeloadWeeks}
                      onChange={(e) => setExDeloadWeeks(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-700">Recommended Goals:</span>
                {ALL_MEMBER_GOALS.map((g) => {
                  const active = exGoals.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() =>
                        setExGoals((prev) =>
                          prev.includes(g)
                            ? prev.length > 1
                              ? prev.filter((x) => x !== g)
                              : prev
                            : [...prev, g]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-amber-300 border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Coaching Form Cue
                </label>
                <input
                  type="text"
                  value={exCue}
                  onChange={(e) => setExCue(e.target.value)}
                  placeholder="Key biomechanics & breathing cues..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddExForm(false);
                    resetExForm();
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingExId ? 'Update Exercise & Progression' : 'Add Exercise'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredCatalogExercises.map((preset) => {
              const prog = getExerciseProgressionConfig(preset.presetId, preset, config);
              return (
                <div
                  key={preset.presetId}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-mono font-bold mb-1">
                          {preset.groupCategory}
                        </span>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                          {preset.title}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditExercise(preset)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                          title="Edit weight levels & weekly increases"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteExerciseFromCatalogAndMaster(preset.presetId, catalog);
                            setCatalog(loadGlobalPreselectedExercises());
                            setConfig(loadWorkoutMasterConfig());
                            notify(`Removed "${preset.title}" from Exercise Catalog.`);
                          }}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                          title="Remove exercise"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] text-center">
                      <div className="rounded bg-slate-50 border border-slate-200 py-1">
                        <span className="block text-slate-500">Beginner</span>
                        <span className="font-bold text-slate-900">
                          {prog.weightLevelBeginnerKg > 0 ? `${prog.weightLevelBeginnerKg}kg` : 'BW'}
                        </span>
                      </div>
                      <div className="rounded bg-indigo-50 border border-indigo-200 py-1">
                        <span className="block text-indigo-600">Interm</span>
                        <span className="font-bold text-indigo-950">
                          {prog.weightLevelIntermediateKg > 0
                            ? `${prog.weightLevelIntermediateKg}kg`
                            : 'BW'}
                        </span>
                      </div>
                      <div className="rounded bg-amber-50 border border-amber-200 py-1">
                        <span className="block text-amber-800">Advanced</span>
                        <span className="font-bold text-amber-950">
                          {prog.weightLevelAdvancedKg > 0 ? `${prog.weightLevelAdvancedKg}kg` : 'BW'}
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 flex items-center justify-between">
                      <span>
                        Weekly Increase:{' '}
                        {prog.progressionMode === 'kg_per_week'
                          ? `+${prog.weeklyIncreaseKg} kg/wk`
                          : `+${prog.weeklyIncreasePct}%/wk`}
                      </span>
                      <span className="text-slate-500">Deload Wk{prog.deloadEveryWeeks}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {clientAddedExercises.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
              <div className="text-xs font-bold uppercase text-amber-950">
                Client-Added Custom Exercises ({clientAddedExercises.length}) — Promote to Global
                Workout Master Catalog
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {clientAddedExercises.map((ce) => (
                  <div
                    key={ce.presetId}
                    className="rounded-xl border border-amber-200 bg-white p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">{ce.title}</div>
                      <div className="text-[11px] text-slate-500">
                        By {ce.createdByClientName} · {ce.groupCategory} ({ce.defaultSets}×
                        {ce.defaultReps})
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePromoteClientAddedExercise(ce)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-amber-300 text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Promote
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUBTAB 4: CLIENT SIMULATOR & PUSH UNIQUE ROUTINE TO WORKOUT DIARY     */}
      {/* ===================================================================== */}
      {subTab === 'client_simulator' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 uppercase font-display flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-indigo-600" />
                  <span>Client Biometric Simulator &amp; Workout Diary Assignment</span>
                </h3>
                <p className="text-xs text-slate-600">
                  Test how multi-goal selection, sex, weight, height, age, and training days generate a unique routine, then apply it directly to the client&rsquo;s Workout Diary.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isCallingAiPreview}
                  onClick={() => void handleRunServerAiSimulation()}
                  className="px-3.5 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isCallingAiPreview ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>Test Live AI Endpoint</span>
                </button>
                <button
                  type="button"
                  onClick={handlePushBespokeRoutineToClientDiary}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>Set Unique Routine in Client&rsquo;s Workout Diary</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Select Member Profile
                </label>
                <select
                  value={simUid}
                  onChange={(e) => handleSelectSimulatorMember(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {selectableMembers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.goal})
                    </option>
                  ))}
                  {selectableMembers.length === 0 && (
                    <option value="collett_personal_user">Default Member Profile</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Sex</label>
                <select
                  value={simSex}
                  onChange={(e) =>
                    setSimSex(e.target.value as 'Male' | 'Female' | 'Prefer not to say')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Weight (kg)
                </label>
                <input
                  type="number"
                  value={simWeightKg}
                  onChange={(e) => setSimWeightKg(Number(e.target.value) || 75)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Height (cm)
                </label>
                <input
                  type="number"
                  value={simHeightCm}
                  onChange={(e) => setSimHeightCm(Number(e.target.value) || 175)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Days / Week
                </label>
                <select
                  value={simDaysCount}
                  onChange={(e) => setSimDaysCount(Number(e.target.value) || 3)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono font-bold"
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {d} Days/Wk
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">Selected Goal(s):</span>
              {ALL_MEMBER_GOALS.map((g) => {
                const active = simGoals.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() =>
                      setSimGoals((prev) =>
                        prev.includes(g)
                          ? prev.length > 1
                            ? prev.filter((x) => x !== g)
                            : prev
                          : [...prev, g]
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-amber-300 border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          {aiPreviewResult && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-indigo-950">
                  Live AI Endpoint Preview: {aiPreviewResult.routineName} (
                  {aiPreviewResult.usedLiveAi ? 'Live Gemini AI' : 'Workout Master Biometric Engine'})
                </div>
              </div>
              <p className="text-xs text-slate-700">{aiPreviewResult.aiCoachSummary}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {aiPreviewResult.exercises.map((ex, i) => (
                  <div key={i} className="rounded-xl bg-white border border-indigo-200 p-2.5 text-xs">
                    <div className="font-bold text-slate-900">
                      {ex.variationLabel || ex.exerciseName}
                    </div>
                    <div className="font-mono text-indigo-800 mt-0.5">
                      {ex.sets} × {ex.reps} @ {ex.weightKg} kg
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Simulated Weekly Diary Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {simTrainingDays.map((dayName) => {
              const dayPlan = simulatedWeeklyDiary[dayName];
              return (
                <div
                  key={dayName}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-xs font-bold">
                      {dayName}
                    </span>
                    <span className="text-[11px] font-bold text-slate-700 truncate max-w-[200px]">
                      {dayPlan?.focusTitle}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {(dayPlan?.exercises || []).map((ex) => (
                      <div
                        key={ex.id}
                        className="rounded-lg bg-slate-50 border border-slate-200 p-2 text-[11px]"
                      >
                        <div className="font-bold text-slate-900">{ex.title}</div>
                        <div className="font-mono text-slate-700 flex items-center justify-between mt-0.5">
                          <span>
                            {ex.sets} × {ex.reps} @ {ex.weightKg > 0 ? `${ex.weightKg}kg` : 'Pace'}
                          </span>
                          {ex.weightProgressionWeeks && ex.weightKg > 0 && (
                            <span className="text-emerald-700 font-bold">
                              +{ex.weeklyWeightIncreaseKg || 0}kg/wk
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
