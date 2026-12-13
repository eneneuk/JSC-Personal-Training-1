import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Dumbbell,
  Edit3,
  FolderPlus,
  Layers,
  Play,
  Plus,
  Repeat,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_CONSTRAINTS,
  CommonExerciseName,
  MuscleFocusCategory,
  WorkoutLog,
  WorkoutTemplate,
  WorkoutTemplateExerciseItem,
  WorkoutTemplateFocusCategory,
} from '../types';
import { COMMON_EXERCISES, formatLocalIsoDate } from '../data/seedData';
import {
  ALL_MUSCLE_EXERCISE_PRESETS,
  ALL_MUSCLE_FOCUS_CATEGORIES,
  findMuscleExercisePresetByName,
  getExercisesForMuscleGroup,
  isMuscleFocusCategory,
  MUSCLE_GROUP_EXERCISES,
  MuscleGroupExercisePreset,
} from '../data/muscleGroupExercises';
import {
  DEFAULT_STUDIO_WORKOUT_TEMPLATES,
  DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE,
} from './WorkoutTemplatesPanel';
import { UkDateInput } from './UkDateInput';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import {
  readStoredCustomWorkoutTemplatesFromStorage,
  recordWorkoutTemplateUsage,
  syncDeleteWorkoutTemplateFromCloud,
  syncUpsertWorkoutTemplateToCloud,
  WORKOUT_TEMPLATES_UPDATED_EVENT,
  writeStoredCustomWorkoutTemplatesToStorage,
} from '../utils/workoutTemplatesSync';

export const TEMPLATE_FOCUS_CATEGORIES: MuscleFocusCategory[] = ALL_MUSCLE_FOCUS_CATEGORIES;

export const RECURRING_SCHEDULE_PRESETS = [
  'Weekly Routine',
  'Mon / Wed / Fri',
  'Tue / Thu / Sat',
  'Every Upper Day',
  'Every Lower Day',
  'Daily Mobility & Core',
] as const;

export interface StagedDailyTemplateExercise extends WorkoutTemplateExerciseItem {
  customExerciseLabel?: string;
  recorded?: boolean;
}

export function readStoredCustomWorkoutTemplates(): WorkoutTemplate[] {
  return readStoredCustomWorkoutTemplatesFromStorage();
}

export function persistCustomWorkoutTemplates(
  nextCustom: WorkoutTemplate[],
  newlySavedTemplate?: WorkoutTemplate
): void {
  writeStoredCustomWorkoutTemplatesToStorage(nextCustom, newlySavedTemplate);
}

function calcTemplateTotalSets(exercises: WorkoutTemplateExerciseItem[]): number {
  return exercises.reduce((sum, ex) => sum + Math.max(1, Math.round(Number(ex.sets) || 1)), 0);
}

function calcTemplateTotalVolumeKg(exercises: WorkoutTemplateExerciseItem[]): number {
  return exercises.reduce((sum, ex) => {
    const s = Math.max(1, Math.round(Number(ex.sets) || 1));
    const r = Math.max(1, Math.round(Number(ex.reps) || 1));
    const w = Math.max(0, Math.round(Number(ex.weightKg) || 0));
    return sum + s * r * w;
  }, 0);
}

function extractCustomExerciseLabelFromNotes(notes: string): {
  customLabel: string;
  cleanNotes: string;
} {
  const raw = (notes || '').trim();
  const prefix = 'Custom Exercise:';
  if (!raw.startsWith(prefix)) {
    return { customLabel: '', cleanNotes: raw };
  }
  const parts = raw.split(' · ');
  const first = parts[0].slice(prefix.length).trim();
  const rest = parts.slice(1).join(' · ').trim();
  return { customLabel: first, cleanNotes: rest };
}

function composeExerciseNotes(customLabel: string, notes: string): string {
  const cleanCustom = customLabel.trim();
  const cleanNotes = notes.trim();
  const combined = [cleanCustom ? `Custom Exercise: ${cleanCustom}` : '', cleanNotes]
    .filter(Boolean)
    .join(' · ');
  return combined.slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);
}

interface DraftBuilderRow {
  id: string;
  exerciseName: CommonExerciseName;
  customLabel: string;
  sets: string;
  reps: string;
  weightKg: string;
  notes: string;
}

function createRowFromMusclePreset(
  preset: MuscleGroupExercisePreset,
  index = 0
): DraftBuilderRow {
  const isCoreName = (COMMON_EXERCISES as string[]).includes(preset.name);
  return {
    id: `builder_row_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    exerciseName: preset.mappedCommonExercise,
    customLabel: isCoreName ? '' : preset.name,
    sets: String(preset.defaultSets),
    reps: String(preset.defaultReps),
    weightKg: String(preset.defaultWeightKg),
    notes: preset.defaultNotes,
  };
}

function createDefaultBuilderRow(
  index = 0,
  category: WorkoutTemplateFocusCategory = 'Glutes'
): DraftBuilderRow {
  const musclePresets = getExercisesForMuscleGroup(category);
  const preset = musclePresets[index % musclePresets.length];
  if (preset) {
    return createRowFromMusclePreset(preset, index);
  }
  const exerciseName = COMMON_EXERCISES[index % COMMON_EXERCISES.length];
  return {
    id: `builder_row_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    exerciseName,
    customLabel: '',
    sets: '4',
    reps: '8',
    weightKg: exerciseName === 'Weighted Pull-Ups' ? '15' : '60',
    notes: 'Controlled tempo · Full range of motion',
  };
}

function createStarterRowsForMuscle(category: WorkoutTemplateFocusCategory): DraftBuilderRow[] {
  const musclePresets = getExercisesForMuscleGroup(category);
  return musclePresets.slice(0, 3).map((preset, idx) => createRowFromMusclePreset(preset, idx));
}

export interface FitnessHubWorkoutTemplatesSectionProps {
  workoutLogs: WorkoutLog[];
  currentUserId?: string | null;
  selectedDateIso: string;
  onChangeSelectedDateIso: (nextDateIso: string) => void;
  activeLoadedTemplate: WorkoutTemplate | null;
  onLoadTemplateIntoDailyLog: (template: WorkoutTemplate, navigateToDiary?: boolean) => void;
  onQuickRecordTemplate: (template: WorkoutTemplate, dateIso: string) => Promise<void>;
  hideDefaultStudioTemplates?: boolean;
}

export const FitnessHubWorkoutTemplatesSection: React.FC<
  FitnessHubWorkoutTemplatesSectionProps
> = ({
  workoutLogs,
  currentUserId,
  selectedDateIso,
  onChangeSelectedDateIso,
  activeLoadedTemplate,
  hideDefaultStudioTemplates = false,
}) => {
  const [customTemplates, setCustomTemplates] = useState<WorkoutTemplate[]>(() =>
    readStoredCustomWorkoutTemplates()
  );
  const [filterCategory, setFilterCategory] = useState<
    'all' | 'recurring' | 'custom' | WorkoutTemplateFocusCategory
  >('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isBuilderOpen, setIsBuilderOpen] = useState<boolean>(true);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [hasEditedRowsManually, setHasEditedRowsManually] = useState<boolean>(false);

  // Builder form state
  const [templateName, setTemplateName] = useState<string>('');
  const [focusCategory, setFocusCategory] = useState<WorkoutTemplateFocusCategory>('Glutes');
  const [templateDescription, setTemplateDescription] = useState<string>('');
  const [isRecurringRoutine, setIsRecurringRoutine] = useState<boolean>(true);
  const [recurringScheduleLabel, setRecurringScheduleLabel] = useState<string>('Weekly Routine');
  const [builderRows, setBuilderRows] = useState<DraftBuilderRow[]>(() =>
    createStarterRowsForMuscle('Glutes')
  );

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<{
    tone: 'success' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    const syncFromStorage = () => {
      setCustomTemplates(readStoredCustomWorkoutTemplates());
    };
    window.addEventListener(WORKOUT_TEMPLATES_UPDATED_EVENT, syncFromStorage);
    window.addEventListener('collett-external-workout-template-saved', syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      window.removeEventListener(WORKOUT_TEMPLATES_UPDATED_EVENT, syncFromStorage);
      window.removeEventListener('collett-external-workout-template-saved', syncFromStorage);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, []);

  const recurringCustomTemplates = useMemo(
    () => customTemplates.filter((t) => Boolean(t.isRecurring)),
    [customTemplates]
  );

  const allTemplates = useMemo(
    () =>
      hideDefaultStudioTemplates
        ? [...customTemplates]
        : [...customTemplates, ...DEFAULT_STUDIO_WORKOUT_TEMPLATES],
    [customTemplates, hideDefaultStudioTemplates]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTemplates.filter((tpl) => {
      if (filterCategory === 'recurring' && !tpl.isRecurring) return false;
      if (filterCategory === 'custom' && !tpl.isCustom) return false;
      if (
        filterCategory !== 'all' &&
        filterCategory !== 'recurring' &&
        filterCategory !== 'custom' &&
        tpl.focusCategory !== filterCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.focusCategory.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        (tpl.recurringScheduleLabel || '').toLowerCase().includes(q) ||
        tpl.exercises.some(
          (ex) =>
            ex.exerciseName.toLowerCase().includes(q) || ex.notes.toLowerCase().includes(q)
        )
      );
    });
  }, [allTemplates, filterCategory, searchQuery]);

  const logsForImport = useMemo(() => {
    const userLogs = currentUserId
      ? workoutLogs.filter((w) => w.userId === currentUserId)
      : workoutLogs;
    const sourceLogs = userLogs.length > 0 ? userLogs : workoutLogs;
    const exactDateLogs = sourceLogs.filter((w) => w.dateIso === selectedDateIso);
    if (exactDateLogs.length > 0) {
      return { dateIso: selectedDateIso, logs: exactDateLogs };
    }
    if (sourceLogs.length === 0) {
      return { dateIso: selectedDateIso, logs: [] };
    }
    const sortedDates = Array.from(new Set(sourceLogs.map((w) => w.dateIso))).sort((a, b) =>
      b.localeCompare(a)
    );
    const latestDate = sortedDates[0];
    return {
      dateIso: latestDate,
      logs: sourceLogs.filter((w) => w.dateIso === latestDate),
    };
  }, [workoutLogs, currentUserId, selectedDateIso]);

  const builderPreviewTotals = useMemo(() => {
    let totalSets = 0;
    let totalVolumeKg = 0;
    for (const row of builderRows) {
      const s = Math.max(1, Math.min(20, parseInt(row.sets || '1', 10) || 1));
      const r = Math.max(1, Math.min(100, parseInt(row.reps || '1', 10) || 1));
      const w = Math.max(0, Math.min(500, Math.round(parseFloat(row.weightKg || '0') || 0)));
      totalSets += s;
      totalVolumeKg += s * r * w;
    }
    return { totalSets, totalVolumeKg };
  }, [builderRows]);

  const activeMuscleExercises = useMemo(
    () => getExercisesForMuscleGroup(focusCategory),
    [focusCategory]
  );

  const handleSelectFocusCategoryChange = (nextCategory: WorkoutTemplateFocusCategory) => {
    setFocusCategory(nextCategory);
    if (!editingTemplateId && !hasEditedRowsManually) {
      setBuilderRows(createStarterRowsForMuscle(nextCategory));
    }
  };

  const handleAddMuscleExercisePresetToBuilder = (preset: MuscleGroupExercisePreset) => {
    setHasEditedRowsManually(true);
    setBuilderRows((prev) => [...prev, createRowFromMusclePreset(preset, prev.length)]);
  };

  const handleResetBuilder = () => {
    setEditingTemplateId(null);
    setHasEditedRowsManually(false);
    setTemplateName('');
    setFocusCategory('Glutes');
    setTemplateDescription('');
    setIsRecurringRoutine(true);
    setRecurringScheduleLabel('Weekly Routine');
    setBuilderRows(createStarterRowsForMuscle('Glutes'));
  };

  const handleImportLogsIntoBuilder = () => {
    if (logsForImport.logs.length === 0) return;
    const importedRows: DraftBuilderRow[] = logsForImport.logs.slice(0, 12).map((log, idx) => {
      const { customLabel, cleanNotes } = extractCustomExerciseLabelFromNotes(log.notes);
      return {
        id: `imp_${Date.now()}_${idx}`,
        exerciseName: log.exerciseName,
        customLabel,
        sets: String(Math.max(1, Math.min(20, log.sets))),
        reps: String(Math.max(1, Math.min(100, log.reps))),
        weightKg: String(Math.max(0, Math.min(500, Math.round(log.weightKg)))),
        notes: cleanNotes || 'Imported from logged workout',
      };
    });
    setHasEditedRowsManually(true);
    setBuilderRows(importedRows);
    if (!templateName.trim()) {
      setTemplateName(`Session Routine (${formatDateDdMmYyyy(logsForImport.dateIso)})`);
    }
    setIsBuilderOpen(true);
    setBannerNotice({
      tone: 'info',
      text: `Imported ${importedRows.length} logged ${
        importedRows.length === 1 ? 'exercise' : 'exercises'
      } from ${formatDateDdMmYyyy(logsForImport.dateIso)} into the template builder.`,
    });
  };

  const handleEditTemplate = (tpl: WorkoutTemplate, duplicateAsNew = false) => {
    setEditingTemplateId(duplicateAsNew || !tpl.isCustom ? null : tpl.id);
    setHasEditedRowsManually(true);
    setTemplateName(
      duplicateAsNew || !tpl.isCustom ? `${tpl.name} (Custom)` : tpl.name
    );
    setFocusCategory(tpl.focusCategory);
    setTemplateDescription(tpl.description);
    setIsRecurringRoutine(duplicateAsNew || !tpl.isCustom ? true : Boolean(tpl.isRecurring));
    setRecurringScheduleLabel(tpl.recurringScheduleLabel || 'Weekly Routine');
    setBuilderRows(
      tpl.exercises.map((ex, idx) => {
        const { customLabel, cleanNotes } = extractCustomExerciseLabelFromNotes(ex.notes);
        return {
          id: `edit_row_${Date.now()}_${idx}`,
          exerciseName: ex.exerciseName,
          customLabel,
          sets: String(ex.sets),
          reps: String(ex.reps),
          weightKg: String(ex.weightKg),
          notes: cleanNotes,
        };
      })
    );
    setIsBuilderOpen(true);
  };

  const handleMoveBuilderRow = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= builderRows.length) return;
    setBuilderRows((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleSaveCustomTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = templateName.trim().slice(0, 80);
    if (!cleanTitle || builderRows.length === 0) return;

    const exerciseItems: WorkoutTemplateExerciseItem[] = builderRows.map((row, idx) => {
      const sets = Math.max(1, Math.min(20, parseInt(row.sets || '4', 10) || 4));
      const reps = Math.max(1, Math.min(100, parseInt(row.reps || '8', 10) || 8));
      const weightKg = Math.max(
        0,
        Math.min(500, Math.round(parseFloat(row.weightKg || '0') || 0))
      );
      const defaultTip =
        DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[row.exerciseName] ||
        DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE['Barbell Back Squat'];
      return {
        id: `tpl_ex_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        exerciseName: row.exerciseName,
        sets,
        reps,
        weightKg,
        notes:
          composeExerciseNotes(row.customLabel, row.notes) ||
          'Working sets · Controlled tempo',
        trainerVideoUrl: defaultTip.videoUrl,
        trainerFormCue: defaultTip.formCue,
      };
    });

    const totalVolumeKg = calcTemplateTotalVolumeKg(exerciseItems);
    const existingEditing = editingTemplateId
      ? customTemplates.find((t) => t.id === editingTemplateId)
      : undefined;

    const savedTemplate: WorkoutTemplate = {
      id: editingTemplateId || `tpl_custom_${Date.now()}`,
      userId: currentUserId || existingEditing?.userId || undefined,
      name: cleanTitle,
      focusCategory,
      description:
        templateDescription.trim().slice(0, 220) ||
        `Custom ${exerciseItems.length}-exercise routine (${totalVolumeKg.toLocaleString()} kg target volume).`,
      exercises: exerciseItems,
      isCustom: true,
      isRecurring: isRecurringRoutine,
      recurringScheduleLabel: isRecurringRoutine
        ? (recurringScheduleLabel || 'Weekly Routine').trim().slice(0, 60)
        : '',
      usageCount: existingEditing?.usageCount || 0,
      lastUsedDateIso: existingEditing?.lastUsedDateIso || '',
      createdAtIso: existingEditing?.createdAtIso || formatLocalIsoDate(new Date()),
    };

    const nextCustom = editingTemplateId
      ? customTemplates.map((t) => (t.id === editingTemplateId ? savedTemplate : t))
      : [savedTemplate, ...customTemplates];

    setCustomTemplates(nextCustom);
    persistCustomWorkoutTemplates(nextCustom, savedTemplate);
    void syncUpsertWorkoutTemplateToCloud(savedTemplate);

    const wasEditing = Boolean(editingTemplateId);
    handleResetBuilder();
    setBannerNotice({
      tone: 'success',
      text: wasEditing
        ? `Updated custom template "${savedTemplate.name}" (${exerciseItems.length} exercises · ${totalVolumeKg.toLocaleString()} kg target volume).`
        : `Saved ${savedTemplate.isRecurring ? 'recurring ' : ''}workout template "${savedTemplate.name}". Apply it anytime from the Daily Log or templates below.`,
    });
  };

  const handleToggleRecurringTemplate = (tpl: WorkoutTemplate) => {
    if (!tpl.isCustom) return;
    const nextRecurring = !tpl.isRecurring;
    const updated: WorkoutTemplate = {
      ...tpl,
      isRecurring: nextRecurring,
      recurringScheduleLabel: nextRecurring
        ? tpl.recurringScheduleLabel || 'Weekly Routine'
        : '',
    };
    const nextCustom = customTemplates.map((t) => (t.id === tpl.id ? updated : t));
    setCustomTemplates(nextCustom);
    persistCustomWorkoutTemplates(nextCustom);
    void syncUpsertWorkoutTemplateToCloud(updated);
    setBannerNotice({
      tone: 'info',
      text: nextRecurring
        ? `Pinned "${tpl.name}" as a Recurring Routine for quick access in Daily Log.`
        : `Unpinned "${tpl.name}" from Recurring Routines.`,
    });
  };

  const handleConfirmDeleteTemplate = (templateId: string) => {
    const target = customTemplates.find((t) => t.id === templateId);
    const nextCustom = customTemplates.filter((t) => t.id !== templateId);
    setCustomTemplates(nextCustom);
    persistCustomWorkoutTemplates(nextCustom);
    void syncDeleteWorkoutTemplateFromCloud(templateId);
    setConfirmDeleteId(null);
    if (editingTemplateId === templateId) {
      handleResetBuilder();
    }
    if (target) {
      setBannerNotice({
        tone: 'info',
        text: `Removed custom workout template "${target.name}".`,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Target Daily Log Date Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-emerald-700 font-bold">
              <Layers className="w-3.5 h-3.5" />
              <span>Fitness Hub · Custom Workout Templates</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Create, Save &amp; Load Workout Templates into Your Daily Log
            </h2>
            <p className="text-xs text-slate-600 max-w-3xl">
              Build reusable multi-exercise routines with your target sets, reps, and weights, then
              load any template straight into your Daily Log for quick session recording.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
              <label
                htmlFor="ft2-tpl-target-date"
                className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-semibold whitespace-nowrap"
              >
                Daily Log Date
              </label>
              <UkDateInput
                id="ft2-tpl-target-date"
                value={selectedDateIso}
                onChange={(e) => onChangeSelectedDateIso(e.target.value)}
                className="text-xs font-mono font-bold tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg px-2 py-1"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (isBuilderOpen && editingTemplateId) {
                  handleResetBuilder();
                } else {
                  setIsBuilderOpen((prev) => !prev);
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <FolderPlus className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {isBuilderOpen ? 'Hide Template Builder' : '+ Create Custom Template'}
              </span>
            </button>
          </div>
        </div>

        {bannerNotice && (
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
              bannerNotice.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{bannerNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Custom Workout Template Builder Form */}
        {isBuilderOpen && (
          <form
            onSubmit={handleSaveCustomTemplate}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {editingTemplateId
                    ? 'Edit Saved Custom Workout Template'
                    : 'Build a New Custom Workout Template'}
                </h3>
                <p className="text-xs text-slate-600">
                  Add exercises in session order and set your default working sets, reps, and load.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {logsForImport.logs.length > 0 && (
                  <button
                    type="button"
                    onClick={handleImportLogsIntoBuilder}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5 text-emerald-700" />
                    <span>
                      Import {logsForImport.logs.length} Logged{' '}
                      {logsForImport.logs.length === 1 ? 'Exercise' : 'Exercises'} (
                      {formatDateDdMmYyyy(logsForImport.dateIso)})
                    </span>
                  </button>
                )}

                {editingTemplateId && (
                  <button
                    type="button"
                    onClick={handleResetBuilder}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel Edit</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Template Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder={`e.g., ${focusCategory} Strength & Hypertrophy`}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Focus Category (Muscle Group)
                </label>
                <select
                  value={focusCategory}
                  onChange={(e) =>
                    handleSelectFocusCategoryChange(e.target.value as WorkoutTemplateFocusCategory)
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-medium"
                >
                  {TEMPLATE_FOCUS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  {!isMuscleFocusCategory(focusCategory) && (
                    <option value={focusCategory}>{focusCategory} (Legacy)</option>
                  )}
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Routine Notes / Description (Optional)
                </label>
                <input
                  type="text"
                  maxLength={220}
                  value={templateDescription}
                  onChange={(e) => setTemplateDescription(e.target.value)}
                  placeholder="e.g., 45-min compound strength session · RPE 8"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
            </div>

            {/* Recurring Routine Pin & Schedule Cadence */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <label className="inline-flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isRecurringRoutine}
                  onChange={(e) => setIsRecurringRoutine(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <Repeat className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Pin as Recurring Routine</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Keeps this routine pinned at the top of your Daily Logging Form for 1-click apply.
                  </p>
                </div>
              </label>

              {isRecurringRoutine && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Recurring routine schedule preset"
                    value={
                      (RECURRING_SCHEDULE_PRESETS as readonly string[]).includes(
                        recurringScheduleLabel
                      )
                        ? recurringScheduleLabel
                        : 'custom'
                    }
                    onChange={(e) => {
                      if (e.target.value !== 'custom') {
                        setRecurringScheduleLabel(e.target.value);
                      }
                    }}
                    className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-medium"
                  >
                    {RECURRING_SCHEDULE_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                    <option value="custom">Custom Cadence...</option>
                  </select>
                  <input
                    type="text"
                    maxLength={60}
                    value={recurringScheduleLabel}
                    onChange={(e) => setRecurringScheduleLabel(e.target.value)}
                    placeholder="e.g., Mon / Wed / Fri"
                    className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 w-44"
                  />
                </div>
              )}
            </div>

            {/* Exercises for Selected Muscle Group */}
            <div className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-800 font-bold">
                    Exercises for {focusCategory} ({activeMuscleExercises.length})
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Click any {focusCategory.toLowerCase()} exercise below to add it directly to
                    your template, or load the full {focusCategory.toLowerCase()} starter set.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHasEditedRowsManually(false);
                    setBuilderRows(createStarterRowsForMuscle(focusCategory));
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Load {focusCategory} Starter Set
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {activeMuscleExercises.map((preset) => {
                  const matchCount = builderRows.filter(
                    (row) =>
                      (row.customLabel || row.exerciseName).toLowerCase() ===
                      preset.name.toLowerCase()
                  ).length;

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleAddMuscleExercisePresetToBuilder(preset)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        matchCount > 0
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                      }`}
                      title={`Add ${preset.name} (${preset.defaultSets}×${preset.defaultReps} @ ${preset.defaultWeightKg}kg)`}
                    >
                      {matchCount > 0 ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                      <span>{preset.name}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {preset.defaultSets}×{preset.defaultReps}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Exercise Rows */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-slate-600 font-bold">
                  Template Exercises ({builderRows.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setHasEditedRowsManually(true);
                    setBuilderRows((prev) => [
                      ...prev,
                      createDefaultBuilderRow(prev.length, focusCategory),
                    ]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Exercise Row</span>
                </button>
              </div>

              <div className="space-y-2">
                {builderRows.map((row, idx) => {
                  const rowSets = Math.max(1, Math.min(20, parseInt(row.sets || '1', 10) || 1));
                  const rowReps = Math.max(1, Math.min(100, parseInt(row.reps || '1', 10) || 1));
                  const rowWeight = Math.max(
                    0,
                    Math.min(500, Math.round(parseFloat(row.weightKg || '0') || 0))
                  );
                  const rowVol = rowSets * rowReps * rowWeight;
                  const activeDisplayLabel = (row.customLabel || row.exerciseName).trim();
                  const matchedPreset = findMuscleExercisePresetByName(activeDisplayLabel);
                  const selectValue = matchedPreset
                    ? `preset:${matchedPreset.id}`
                    : `common:${row.exerciseName}`;

                  return (
                    <div
                      key={row.id}
                      className="p-3 rounded-xl bg-white border border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end"
                    >
                      <div className="lg:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          #{idx + 1} Exercise ({focusCategory})
                        </label>
                        <select
                          value={selectValue}
                          onChange={(e) => {
                            const val = e.target.value;
                            setHasEditedRowsManually(true);
                            if (val.startsWith('preset:')) {
                              const presetId = val.slice('preset:'.length);
                              const preset = ALL_MUSCLE_EXERCISE_PRESETS.find(
                                (p) => p.id === presetId
                              );
                              if (preset) {
                                const isCoreName = (COMMON_EXERCISES as string[]).includes(
                                  preset.name
                                );
                                setBuilderRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? {
                                          ...r,
                                          exerciseName: preset.mappedCommonExercise,
                                          customLabel: isCoreName ? '' : preset.name,
                                          sets: String(preset.defaultSets),
                                          reps: String(preset.defaultReps),
                                          weightKg: String(preset.defaultWeightKg),
                                          notes: preset.defaultNotes,
                                        }
                                      : r
                                  )
                                );
                              }
                            } else if (val.startsWith('common:')) {
                              const commonName = val.slice(
                                'common:'.length
                              ) as CommonExerciseName;
                              setBuilderRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, exerciseName: commonName, customLabel: '' }
                                    : r
                                )
                              );
                            }
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 font-medium"
                        >
                          <optgroup label={`${focusCategory} Exercises`}>
                            {activeMuscleExercises.map((preset) => (
                              <option key={preset.id} value={`preset:${preset.id}`}>
                                {preset.name}
                              </option>
                            ))}
                          </optgroup>
                          {ALL_MUSCLE_FOCUS_CATEGORIES.filter((m) => m !== focusCategory).map(
                            (muscle) => (
                              <optgroup key={muscle} label={`${muscle} Exercises`}>
                                {MUSCLE_GROUP_EXERCISES[muscle].map((preset) => (
                                  <option key={preset.id} value={`preset:${preset.id}`}>
                                    {preset.name}
                                  </option>
                                ))}
                              </optgroup>
                            )
                          )}
                          <optgroup label="All Studio Core Lifts">
                            {COMMON_EXERCISES.map((ex) => (
                              <option key={`common_${ex}`} value={`common:${ex}`}>
                                {ex}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Custom Variant (Opt.)
                        </label>
                        <input
                          type="text"
                          value={row.customLabel}
                          onChange={(e) =>
                            setBuilderRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, customLabel: e.target.value } : r
                              )
                            )
                          }
                          placeholder="e.g., Pause Squat"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2 lg:col-span-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Sets
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            required
                            value={row.sets}
                            onChange={(e) =>
                              setBuilderRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, sets: e.target.value } : r
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Reps
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            required
                            value={row.reps}
                            onChange={(e) =>
                              setBuilderRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, reps: e.target.value } : r
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Weight (kg)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            required
                            value={row.weightKg}
                            onChange={(e) =>
                              setBuilderRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, weightKg: e.target.value } : r
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900"
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Cues / Notes
                        </label>
                        <input
                          type="text"
                          value={row.notes}
                          onChange={(e) =>
                            setBuilderRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, notes: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Working sets"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                        />
                      </div>

                      <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-1.5 pt-1 lg:pt-0">
                        <span className="text-[11px] font-mono font-semibold text-emerald-800 tabular-nums whitespace-nowrap">
                          {rowVol.toLocaleString()} kg
                        </span>
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveBuilderRow(idx, -1)}
                            className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="Move exercise up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === builderRows.length - 1}
                            onClick={() => handleMoveBuilderRow(idx, 1)}
                            className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="Move exercise down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={builderRows.length <= 1}
                            onClick={() =>
                              setBuilderRows((prev) => prev.filter((r) => r.id !== row.id))
                            }
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                            title="Remove exercise row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Builder Footer Summary & Save CTA */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-700 tabular-nums">
                <span>
                  Exercises: <strong className="text-slate-900">{builderRows.length}</strong>
                </span>
                <span>
                  Working Sets:{' '}
                  <strong className="text-slate-900">{builderPreviewTotals.totalSets}</strong>
                </span>
                <span>
                  Target Volume:{' '}
                  <strong className="text-emerald-800">
                    {builderPreviewTotals.totalVolumeKg.toLocaleString()} kg
                  </strong>
                </span>
              </div>

              <button
                type="submit"
                disabled={!templateName.trim() || builderRows.length === 0}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                <span>
                  {editingTemplateId ? 'Update Custom Template' : 'Save Custom Workout Template'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Saved Templates Filter & Search Controls */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All Templates (${allTemplates.length})` },
                { id: 'recurring', label: `Recurring (${recurringCustomTemplates.length})` },
                { id: 'custom', label: `My Custom (${customTemplates.length})` },
                ...ALL_MUSCLE_FOCUS_CATEGORIES.map((muscle) => ({
                  id: muscle,
                  label: muscle,
                })),
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterCategory(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  filterCategory === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search templates or lifts..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
          </div>
        </div>

        {/* Saved Templates Grid */}
        {filteredTemplates.length === 0 ? (
          <div className="p-8 rounded-xl border border-slate-200 bg-slate-50 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              No workout templates match this filter.
            </p>
            <p className="text-xs text-slate-500">
              Use the builder above to save your first custom workout template or switch back to All
              Templates.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredTemplates.map((tpl) => {
              const totalSets = calcTemplateTotalSets(tpl.exercises);
              const totalVol = calcTemplateTotalVolumeKg(tpl.exercises);
              const isLoaded = activeLoadedTemplate?.id === tpl.id;
              const isDeleting = confirmDeleteId === tpl.id;

              return (
                <div
                  key={tpl.id}
                  className={`rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                    isLoaded
                      ? 'border-emerald-500 bg-emerald-50/30'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500">
                          <span className="font-bold uppercase text-slate-800">
                            {tpl.isCustom ? 'Custom Template' : 'Studio Template'}
                          </span>
                          <span>·</span>
                          <span>{tpl.focusCategory}</span>
                          {tpl.isRecurring && (
                            <>
                              <span>·</span>
                              <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                                <Repeat className="w-3 h-3" />
                                <span>{tpl.recurringScheduleLabel || 'Recurring'}</span>
                              </span>
                            </>
                          )}
                          {(tpl.usageCount || 0) > 0 && (
                            <>
                              <span>·</span>
                              <span>Applied {tpl.usageCount}×</span>
                            </>
                          )}
                          {isLoaded && (
                            <>
                              <span>·</span>
                              <span className="font-bold text-emerald-700">
                                Loaded in Daily Log
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-slate-900 leading-snug">
                          {tpl.name}
                        </h3>
                        <p className="text-xs text-slate-600 line-clamp-2">{tpl.description}</p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {tpl.isCustom ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleRecurringTemplate(tpl)}
                              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                tpl.isRecurring
                                  ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                  : 'text-slate-400 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                              title={
                                tpl.isRecurring
                                  ? 'Unpin from Recurring Routines'
                                  : 'Pin as Recurring Routine'
                              }
                            >
                              <Repeat className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditTemplate(tpl, false)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                              title="Edit custom template"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditTemplate(tpl, true)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                              title="Duplicate template"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteId((prev) => (prev === tpl.id ? null : tpl.id))
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete custom template"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleEditTemplate(tpl, true)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            title="Copy into builder as a custom template"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Customise</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isDeleting && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs text-rose-950">
                        <span className="font-medium">Delete &ldquo;{tpl.name}&rdquo;?</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmDeleteTemplate(tpl.id)}
                            className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Template Metrics Strip */}
                    <div className="grid grid-cols-3 gap-2 py-2 px-3 rounded-lg bg-slate-50 border border-slate-100 text-xs font-mono tabular-nums">
                      <div>
                        <div className="text-[10px] uppercase text-slate-500">Exercises</div>
                        <div className="font-bold text-slate-900">{tpl.exercises.length}</div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-500">Total Sets</div>
                        <div className="font-bold text-slate-900">{totalSets} sets</div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-500">Target Vol</div>
                        <div className="font-bold text-emerald-800">
                          {totalVol.toLocaleString()} kg
                        </div>
                      </div>
                    </div>

                    {/* Exercise Breakdown */}
                    <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg bg-white">
                      {tpl.exercises.map((ex, i) => {
                        const { customLabel } = extractCustomExerciseLabelFromNotes(ex.notes);
                        return (
                          <div
                            key={ex.id}
                            className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-medium text-slate-800 truncate">
                              <span className="font-mono text-slate-400 mr-1.5">{i + 1}.</span>
                              {customLabel || ex.exerciseName}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                              {ex.sets} × {ex.reps} @ {ex.weightKg} kg
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   DAILY LOG TEMPLATE QUICK-LOADER & STAGED RECORDING QUEUE
   Mounted directly inside Diary View above the Daily Exercise Logger
   ============================================================================ */
export interface DailyLogTemplateQuickLoaderProps {
  selectedDateIso: string;
  onChangeSelectedDateIso: (nextDateIso: string) => void;
  loadedTemplate: WorkoutTemplate | null;
  stagedExercises: StagedDailyTemplateExercise[];
  onSelectTemplateToLoad: (template: WorkoutTemplate) => void;
  onUpdateStagedExercise: (
    rowId: string,
    patch: Partial<StagedDailyTemplateExercise>
  ) => void;
  onRemoveStagedExercise: (rowId: string) => void;
  onClearLoadedTemplate: () => void;
  onPopulateSingleExerciseForm: (item: StagedDailyTemplateExercise) => void;
  onRecordSingleStagedExercise: (rowId: string) => Promise<void>;
  onRecordAllStagedExercises: () => Promise<void>;
  onSaveStagedQueueAsTemplate: (templateName: string) => void;
  onOpenTemplatesWorkspace: () => void;
  hideDefaultStudioTemplates?: boolean;
}

export const DailyLogTemplateQuickLoader: React.FC<DailyLogTemplateQuickLoaderProps> = ({
  selectedDateIso,
  onChangeSelectedDateIso,
  loadedTemplate,
  stagedExercises,
  onSelectTemplateToLoad,
  onUpdateStagedExercise,
  onRemoveStagedExercise,
  onClearLoadedTemplate,
  onPopulateSingleExerciseForm,
  onRecordSingleStagedExercise,
  onRecordAllStagedExercises,
  onSaveStagedQueueAsTemplate,
  onOpenTemplatesWorkspace,
  hideDefaultStudioTemplates = false,
}) => {
  const [customTemplates, setCustomTemplates] = useState<WorkoutTemplate[]>(() =>
    readStoredCustomWorkoutTemplates()
  );
  const [selectedDropdownId, setSelectedDropdownId] = useState<string>(
    () => loadedTemplate?.id || ''
  );
  const [recordingRowId, setRecordingRowId] = useState<string | null>(null);
  const [isRecordingAll, setIsRecordingAll] = useState<boolean>(false);
  const [isSavePromptOpen, setIsSavePromptOpen] = useState<boolean>(false);
  const [saveAsNameInput, setSaveAsNameInput] = useState<string>('');
  const [isQueueExpanded, setIsQueueExpanded] = useState<boolean>(true);

  useEffect(() => {
    const syncFromStorage = () => {
      setCustomTemplates(readStoredCustomWorkoutTemplates());
    };
    window.addEventListener(WORKOUT_TEMPLATES_UPDATED_EVENT, syncFromStorage);
    window.addEventListener('collett-external-workout-template-saved', syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      window.removeEventListener(WORKOUT_TEMPLATES_UPDATED_EVENT, syncFromStorage);
      window.removeEventListener('collett-external-workout-template-saved', syncFromStorage);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, []);

  useEffect(() => {
    if (loadedTemplate?.id) {
      setSelectedDropdownId(loadedTemplate.id);
      setIsQueueExpanded(true);
    }
  }, [loadedTemplate?.id]);

  const recurringCustomTemplates = useMemo(
    () => customTemplates.filter((t) => Boolean(t.isRecurring)),
    [customTemplates]
  );

  const nonRecurringCustomTemplates = useMemo(
    () => customTemplates.filter((t) => !t.isRecurring),
    [customTemplates]
  );

  const allTemplates = useMemo(
    () =>
      hideDefaultStudioTemplates
        ? [...customTemplates]
        : [...customTemplates, ...DEFAULT_STUDIO_WORKOUT_TEMPLATES],
    [customTemplates, hideDefaultStudioTemplates]
  );

  const effectiveDropdownId = selectedDropdownId || allTemplates[0]?.id || '';
  const unrecordedCount = stagedExercises.filter((ex) => !ex.recorded).length;

  const handleApplyTemplateSelection = (tpl: WorkoutTemplate) => {
    void recordWorkoutTemplateUsage(tpl, selectedDateIso);
    onSelectTemplateToLoad(tpl);
  };

  const handleLoadFromDropdown = () => {
    const found = allTemplates.find((t) => t.id === effectiveDropdownId);
    if (found) {
      handleApplyTemplateSelection(found);
    }
  };

  return (
    <div
      id="ft2-daily-log-template-loader"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4"
    >
      {/* Top Bar: Select & Load Workout Template into Daily Log */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-emerald-700 font-bold">
            <Layers className="w-3.5 h-3.5" />
            <span>Workout Templates · Quick Daily Log Loader</span>
          </div>
          <p className="text-xs text-slate-600">
            Apply a pinned recurring routine or saved workout template into your Daily Log (
            <span className="font-mono font-semibold text-slate-900">
              {formatDateDdMmYyyy(selectedDateIso)}
            </span>
            ) to adjust weights and record in seconds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select workout template to load into daily log"
            value={effectiveDropdownId}
            onChange={(e) => setSelectedDropdownId(e.target.value)}
            className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-medium min-w-[230px]"
          >
            {recurringCustomTemplates.length > 0 && (
              <optgroup label="Pinned Recurring Routines">
                {recurringCustomTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.exercises.length} lifts
                    {tpl.recurringScheduleLabel ? ` · ${tpl.recurringScheduleLabel}` : ''})
                  </option>
                ))}
              </optgroup>
            )}
            {nonRecurringCustomTemplates.length > 0 && (
              <optgroup label="My Custom Workout Templates">
                {nonRecurringCustomTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.exercises.length} lifts)
                  </option>
                ))}
              </optgroup>
            )}
            {!hideDefaultStudioTemplates && (
              <optgroup label="Studio Starter Templates">
                {DEFAULT_STUDIO_WORKOUT_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.exercises.length} lifts)
                  </option>
                ))}
              </optgroup>
            )}
            {allTemplates.length === 0 && (
              <option value="">No saved templates yet — Complete Questionnaire or create one</option>
            )}
          </select>

          <button
            type="button"
            onClick={handleLoadFromDropdown}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 text-emerald-400" />
            <span>Load into Daily Log</span>
          </button>

          <button
            type="button"
            onClick={onOpenTemplatesWorkspace}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5 text-emerald-700" />
            <span>Create / Manage Templates ({customTemplates.length})</span>
          </button>
        </div>
      </div>

      {/* 1-Click Pinned Recurring & Custom Shortcuts */}
      {customTemplates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 font-bold inline-flex items-center gap-1 mr-1">
            <Repeat className="w-3 h-3 text-emerald-700" />
            <span>Quick-Apply Routines:</span>
          </span>
          {(recurringCustomTemplates.length > 0
            ? recurringCustomTemplates
            : customTemplates
          )
            .slice(0, 5)
            .map((tpl) => {
              const isActive = loadedTemplate?.id === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplateSelection(tpl)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-slate-50 hover:bg-emerald-50 border-slate-200 hover:border-emerald-300 text-slate-800'
                  }`}
                  title={`Apply ${tpl.name} (${tpl.exercises.length} exercises)`}
                >
                  <Play
                    className={`w-3 h-3 shrink-0 ${
                      isActive ? 'text-white' : 'text-emerald-600'
                    }`}
                  />
                  <span>{tpl.name}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      isActive ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    {tpl.exercises.length}×
                  </span>
                </button>
              );
            })}
        </div>
      )}

      {/* Active Staged Workout Queue when a Template is Loaded */}
      {stagedExercises.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2.5 border-b border-emerald-200/70">
            <div className="flex items-center gap-2 min-w-0">
              <Dumbbell className="w-4 h-4 text-emerald-700 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  Loaded Template: {loadedTemplate?.name || 'Custom Daily Workout Set'}
                </div>
                <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                  {stagedExercises.length} exercises ·{' '}
                  {calcTemplateTotalSets(stagedExercises)} sets ·{' '}
                  {calcTemplateTotalVolumeKg(stagedExercises).toLocaleString()} kg target volume
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <UkDateInput
                aria-label="Target daily log date"
                value={selectedDateIso}
                onChange={(e) => onChangeSelectedDateIso(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900"
              />

              <button
                type="button"
                disabled={isRecordingAll || stagedExercises.length === 0}
                onClick={async () => {
                  setIsRecordingAll(true);
                  try {
                    await onRecordAllStagedExercises();
                  } finally {
                    setIsRecordingAll(false);
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>
                  {isRecordingAll
                    ? 'Recording...'
                    : unrecordedCount > 0
                      ? `Record All (${unrecordedCount}) to Daily Log`
                      : 'Record Template Again'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSaveAsNameInput(
                    loadedTemplate?.name ? `${loadedTemplate.name} (Updated)` : 'My Custom Workout'
                  );
                  setIsSavePromptOpen((prev) => !prev);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5 text-slate-700" />
                <span>Save Queue as Template</span>
              </button>

              <button
                type="button"
                onClick={() => setIsQueueExpanded((prev) => !prev)}
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
                title={isQueueExpanded ? 'Collapse exercise rows' : 'Expand exercise rows'}
              >
                {isQueueExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={onClearLoadedTemplate}
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-600 cursor-pointer"
                title="Clear loaded template from daily log"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {isSavePromptOpen && (
            <div className="p-3 rounded-lg bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                maxLength={80}
                value={saveAsNameInput}
                onChange={(e) => setSaveAsNameInput(e.target.value)}
                placeholder="Enter custom template name..."
                className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!saveAsNameInput.trim()}
                  onClick={() => {
                    onSaveStagedQueueAsTemplate(saveAsNameInput.trim());
                    setIsSavePromptOpen(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Save Template
                </button>
                <button
                  type="button"
                  onClick={() => setIsSavePromptOpen(false)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {isQueueExpanded && (
            <div className="space-y-2">
              {stagedExercises.map((item, idx) => {
                const { customLabel } = extractCustomExerciseLabelFromNotes(item.notes);
                const displayName = item.customExerciseLabel || customLabel || item.exerciseName;
                const isRowRecording = recordingRowId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`p-2.5 sm:p-3 rounded-xl border grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center ${
                      item.recorded
                        ? 'bg-emerald-50/90 border-emerald-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="lg:col-span-4 min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        <span className="font-mono text-slate-400 mr-1.5">{idx + 1}.</span>
                        {displayName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{item.notes}</div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 lg:col-span-4">
                      <label className="flex items-center gap-1.5 text-[11px] font-mono text-slate-600">
                        <span>Sets</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={item.sets}
                          onChange={(e) =>
                            onUpdateStagedExercise(item.id, {
                              sets: Math.max(1, Math.min(20, parseInt(e.target.value || '1', 10) || 1)),
                              recorded: false,
                            })
                          }
                          className="w-full px-2 py-1 text-xs font-mono font-bold tabular-nums bg-slate-50 border border-slate-300 rounded text-slate-900"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] font-mono text-slate-600">
                        <span>Reps</span>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={item.reps}
                          onChange={(e) =>
                            onUpdateStagedExercise(item.id, {
                              reps: Math.max(
                                1,
                                Math.min(100, parseInt(e.target.value || '1', 10) || 1)
                              ),
                              recorded: false,
                            })
                          }
                          className="w-full px-2 py-1 text-xs font-mono font-bold tabular-nums bg-slate-50 border border-slate-300 rounded text-slate-900"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] font-mono text-slate-600">
                        <span>kg</span>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={item.weightKg}
                          onChange={(e) =>
                            onUpdateStagedExercise(item.id, {
                              weightKg: Math.max(
                                0,
                                Math.min(500, Math.round(parseFloat(e.target.value || '0') || 0))
                              ),
                              recorded: false,
                            })
                          }
                          className="w-full px-2 py-1 text-xs font-mono font-bold tabular-nums bg-slate-50 border border-slate-300 rounded text-slate-900"
                        />
                      </label>
                    </div>

                    <div className="lg:col-span-4 flex flex-wrap items-center justify-between lg:justify-end gap-1.5">
                      <span className="text-[11px] font-mono font-semibold text-slate-700 tabular-nums mr-1 whitespace-nowrap">
                        {(item.sets * item.reps * item.weightKg).toLocaleString()} kg
                      </span>

                      <button
                        type="button"
                        onClick={() => onPopulateSingleExerciseForm(item)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                        title="Load this exercise into the detailed logger form below"
                      >
                        Fill Form
                      </button>

                      <button
                        type="button"
                        disabled={isRowRecording}
                        onClick={async () => {
                          setRecordingRowId(item.id);
                          try {
                            await onRecordSingleStagedExercise(item.id);
                          } finally {
                            setRecordingRowId(null);
                          }
                        }}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          item.recorded
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        {item.recorded ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Recorded</span>
                          </>
                        ) : (
                          <span>{isRowRecording ? 'Saving...' : 'Record'}</span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveStagedExercise(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Remove from staged queue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
