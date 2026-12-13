import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Copy,
  Dumbbell,
  Edit3,
  ExternalLink,
  FolderPlus,
  Layers,
  Link2,
  Play,
  Plus,
  Repeat,
  Save,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_CONSTRAINTS,
  CommonExerciseName,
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
  MUSCLE_GROUP_EXERCISES,
  MuscleGroupExercisePreset,
} from '../data/muscleGroupExercises';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';
import {
  readStoredCustomWorkoutTemplatesFromStorage,
  recordWorkoutTemplateUsage,
  syncDeleteWorkoutTemplateFromCloud,
  syncUpsertWorkoutTemplateToCloud,
  WORKOUT_TEMPLATES_STORAGE_KEY,
  WORKOUT_TEMPLATES_UPDATED_EVENT,
  writeStoredCustomWorkoutTemplatesToStorage,
} from '../utils/workoutTemplatesSync';

export type { WorkoutTemplate, WorkoutTemplateExerciseItem };

export { WORKOUT_TEMPLATES_STORAGE_KEY };
export const TRAINER_VIDEO_OVERRIDES_STORAGE_KEY = 'collett_trainer_video_tips_v1';

export interface TrainerVideoTipMeta {
  videoUrl: string;
  formCue: string;
  durationLabel: string;
  checkpoints: [string, string, string];
}

export const DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE: Record<
  CommonExerciseName,
  TrainerVideoTipMeta
> = {
  'Trap-Bar Deadlift': {
    videoUrl: 'https://www.youtube.com/watch?v=Wz421v576tw',
    formCue: 'Center shins inside the hex frame, wedge hips between knees and shoulders, and push the floor away.',
    durationLabel: '0:45 Trainer Form Clip',
    checkpoints: [
      'Pack lats ("protect your armpits") before initiating the pull off the floor.',
      'Maintain a neutral cervical spine—avoid cranking your neck upward at setup.',
      'Finish with crisp glute lockout without hyperextending your lumbar spine.',
    ],
  },
  'Barbell Back Squat': {
    videoUrl: 'https://www.youtube.com/watch?v=bEv6CCg2BC8',
    formCue: '360-degree core brace, tripod foot pressure, and controlled 3-second descent below parallel.',
    durationLabel: '0:50 Trainer Form Clip',
    checkpoints: [
      'Set the bar securely on your upper traps/rear delts and pull elbows down under the bar.',
      'Break at hips and knees simultaneously while tracking knees over mid-toes.',
      'Drive upper back into the bar out of the hole while keeping heels planted.',
    ],
  },
  'Barbell Bench Press': {
    videoUrl: 'https://www.youtube.com/watch?v=vcBig73ojpE',
    formCue: 'Retract and depress shoulder blades into the bench, plant feet firmly, and touch lower sternum.',
    durationLabel: '0:48 Trainer Form Clip',
    checkpoints: [
      'Stack wrists directly above elbows at the bottom of the press.',
      'Use a controlled 1-second pause on the chest—never bounce the barbell.',
      'Press slightly back toward the rack J-hooks while maintaining upper-back tightness.',
    ],
  },
  'Overhead Barbell Press': {
    videoUrl: 'https://www.youtube.com/watch?v=2yjwXTZQDDI',
    formCue: 'Squeeze glutes and quads hard, tuck chin slightly as the bar clears your forehead, and lock out stacked.',
    durationLabel: '0:40 Trainer Form Clip',
    checkpoints: [
      'Start with forearms vertical and bar resting on the heel of your palm/clavicle shelf.',
      'Keep ribs stacked over pelvis—prevent lower-back arch as the weight rises.',
      'Push head slightly "through the window" once the bar passes forehead height.',
    ],
  },
  'Romanian Deadlift (RDL)': {
    videoUrl: 'https://www.youtube.com/watch?v=JCXUYuzwNrM',
    formCue: 'Soften knees 15°, push hips straight back toward the wall, and shave the bar along your thighs/shins.',
    durationLabel: '0:42 Trainer Form Clip',
    checkpoints: [
      'Keep the barbell in light contact with your legs throughout the entire hinge.',
      'Stop your descent the moment your hips stop moving backward (mid-shin).',
      'Snap hips forward smoothly using hamstrings and glutes rather than lower back.',
    ],
  },
  'Kettlebell Front Rack Squat': {
    videoUrl: 'https://www.youtube.com/watch?v=nbf2c22ks8Y',
    formCue: 'Tuck thumbs near collarbones, keep elbows ribbed-in, and maintain an upright thoracic posture.',
    durationLabel: '0:38 Trainer Form Clip',
    checkpoints: [
      'Rest the kettlebell bells between forearm and bicep with straight, neutral wrists.',
      'Inhale into your abdominal wall before descending into the squat.',
      'Exhale through the sticking point while preventing elbows from dropping forward.',
    ],
  },
  'Weighted Pull-Ups': {
    videoUrl: 'https://www.youtube.com/watch?v=eGo4IYlbE5g',
    formCue: 'Start from a full dead hang, depress scapulae first, and drive elbows down toward your hips.',
    durationLabel: '0:35 Trainer Form Clip',
    checkpoints: [
      'Secure the dip belt plate between crossed ankles to prevent swinging.',
      'Lead the pull with your chest toward the bar rather than rounding shoulders forward.',
      'Control the 2-second lowering phase all the way to full elbow extension.',
    ],
  },
  'Dumbbell Bulgarian Split Squat': {
    videoUrl: 'https://www.youtube.com/watch?v=2C-uNgKwPLE',
    formCue: 'Laces-down on rear bench pad, 85% weight on front foot, and slight forward torso lean for glute/quad drive.',
    durationLabel: '0:44 Trainer Form Clip',
    checkpoints: [
      'Stand roughly two foot-lengths in front of the rear support pad.',
      'Lower your back knee slightly backward and down under control.',
      'Keep your front knee tracking straight—avoid valgus inward collapse.',
    ],
  },
  'Barbell Hip Thrust': {
    videoUrl: 'https://www.youtube.com/watch?v=xDmFkJxPzeM',
    formCue: 'Hinge around bottom of shoulder blades on the bench, keep chin tucked, and hold top lockout for 2s.',
    durationLabel: '0:40 Trainer Form Clip',
    checkpoints: [
      'Position feet so shins are strictly vertical (90° knee angle) at top lockout.',
      'Keep eyes forward and ribs down to isolate glutes over lumbar spine.',
      'Pause for a full 2-second isometric squeeze at peak hip extension.',
    ],
  },
  '5K Tempo Treadmill / Track Run': {
    videoUrl: 'https://www.youtube.com/watch?v=_kGESn8ArrU',
    formCue: 'Tall posture with slight ankle lean, 175+ cadence footstrike under center of mass, and relaxed shoulders.',
    durationLabel: '0:55 Trainer Pacing Clip',
    checkpoints: [
      'Land mid-foot directly underneath your hips rather than overstriding.',
      'Drive elbows straight back at 90° without crossing arms across your midline.',
      'Hold rhythmic 3:2 or 2:2 nasal/mouth breathing cadence on threshold intervals.',
    ],
  },
};

export interface ExerciseVideoOverrideMap {
  [key: string]: {
    trainerVideoUrl: string;
    trainerFormCue: string;
  };
}

function readTrainerVideoOverrides(): ExerciseVideoOverrideMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TRAINER_VIDEO_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getEmbedUrlFromVideoLink(rawUrl?: string): {
  type: 'youtube' | 'vimeo' | 'direct_video' | 'external';
  embedUrl: string;
  originalUrl: string;
} {
  const clean = (rawUrl || '').trim();
  if (!clean) {
    return {
      type: 'external',
      embedUrl: '',
      originalUrl: '',
    };
  }

  // YouTube watch?v=, youtu.be/, or youtube.com/shorts/
  const ytMatch =
    clean.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{6,15})/);
  if (ytMatch && ytMatch[1]) {
    return {
      type: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`,
      originalUrl: clean,
    };
  }

  // Vimeo
  const vimeoMatch = clean.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      originalUrl: clean,
    };
  }

  // Direct .mp4 / .webm
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(clean)) {
    return {
      type: 'direct_video',
      embedUrl: clean,
      originalUrl: clean,
    };
  }

  return {
    type: 'external',
    embedUrl: clean,
    originalUrl: clean,
  };
}

export function readAllSavedWorkoutTemplates(): WorkoutTemplate[] {
  const stored = readStoredCustomWorkoutTemplatesFromStorage();
  return [...stored, ...DEFAULT_STUDIO_WORKOUT_TEMPLATES];
}

export function saveExerciseAsWorkoutTemplate(input: {
  exerciseName: CommonExerciseName;
  sets: number;
  reps: number;
  weightKg: number;
  notes?: string;
  focusCategory?: WorkoutTemplateFocusCategory;
  templateName?: string;
  isRecurring?: boolean;
  recurringScheduleLabel?: string;
  userId?: string;
}): WorkoutTemplate {
  const cleanSets = Math.max(1, Math.min(20, Math.round(Number(input.sets) || 4)));
  const cleanReps = Math.max(1, Math.min(100, Math.round(Number(input.reps) || 8)));
  const cleanWeightKg = Math.max(0, Math.min(500, Math.round(Number(input.weightKg) || 0)));
  const cleanNotes = (input.notes || '')
    .trim()
    .slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);
  const defaultTip =
    DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[input.exerciseName] ||
    DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE['Trap-Bar Deadlift'];
  const overrides = readTrainerVideoOverrides();
  const resolvedVideoUrl =
    overrides[input.exerciseName]?.trainerVideoUrl || defaultTip.videoUrl;
  const resolvedFormCue =
    overrides[input.exerciseName]?.trainerFormCue || defaultTip.formCue;

  const exerciseItem: WorkoutTemplateExerciseItem = {
    id: `custom_ex_${Date.now()}_0`,
    exerciseName: input.exerciseName,
    sets: cleanSets,
    reps: cleanReps,
    weightKg: cleanWeightKg,
    notes: cleanNotes || 'Saved from User Profile Exercise Log',
    trainerVideoUrl: resolvedVideoUrl,
    trainerFormCue: resolvedFormCue,
  };

  const totalVolumeKg = cleanSets * cleanReps * cleanWeightKg;
  const cleanTemplateName = (
    input.templateName?.trim() ||
    `${input.exerciseName} (${cleanSets}×${cleanReps} @ ${cleanWeightKg}kg)`
  ).slice(0, 80);

  const isRecurring = Boolean(input.isRecurring);
  const newTemplate: WorkoutTemplate = {
    id: `tpl_custom_${Date.now()}`,
    userId: input.userId,
    name: cleanTemplateName,
    focusCategory: input.focusCategory || 'Custom Routine',
    description: cleanNotes
      ? `Saved from Daily Exercise Logger · ${cleanNotes} (${totalVolumeKg.toLocaleString()} kg target volume)`
      : `Reusable ${input.exerciseName} template (${cleanSets} sets × ${cleanReps} reps @ ${cleanWeightKg} kg · ${totalVolumeKg.toLocaleString()} kg target volume).`,
    exercises: [exerciseItem],
    isCustom: true,
    isRecurring,
    recurringScheduleLabel: isRecurring
      ? (input.recurringScheduleLabel || 'Weekly Routine').trim().slice(0, 60)
      : '',
    usageCount: 0,
    lastUsedDateIso: '',
    createdAtIso: formatLocalIsoDate(new Date()),
  };

  const existingCustom = readStoredCustomWorkoutTemplatesFromStorage();
  const nextCustom = [newTemplate, ...existingCustom];
  writeStoredCustomWorkoutTemplatesToStorage(nextCustom, newTemplate);
  void syncUpsertWorkoutTemplateToCloud(newTemplate);

  return newTemplate;
}

export function saveMultiExerciseWorkoutRoutine(input: {
  routineName: string;
  focusCategory?: WorkoutTemplateFocusCategory;
  description?: string;
  isRecurring?: boolean;
  recurringScheduleLabel?: string;
  userId?: string;
  exercises: Array<{
    exerciseName: CommonExerciseName;
    sets: number;
    reps: number;
    weightKg: number;
    notes?: string;
  }>;
}): WorkoutTemplate {
  const overrides = readTrainerVideoOverrides();
  const exerciseItems: WorkoutTemplateExerciseItem[] = input.exercises.map((ex, idx) => {
    const cleanSets = Math.max(1, Math.min(20, Math.round(Number(ex.sets) || 4)));
    const cleanReps = Math.max(1, Math.min(100, Math.round(Number(ex.reps) || 8)));
    const cleanWeightKg = Math.max(0, Math.min(500, Math.round(Number(ex.weightKg) || 0)));
    const cleanNotes = (ex.notes || '')
      .trim()
      .slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);
    const defaultTip =
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[ex.exerciseName] ||
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE['Trap-Bar Deadlift'];
    const resolvedVideoUrl =
      overrides[ex.exerciseName]?.trainerVideoUrl || defaultTip.videoUrl;
    const resolvedFormCue =
      overrides[ex.exerciseName]?.trainerFormCue || defaultTip.formCue;

    return {
      id: `routine_ex_${Date.now()}_${idx}`,
      exerciseName: ex.exerciseName,
      sets: cleanSets,
      reps: cleanReps,
      weightKg: cleanWeightKg,
      notes: cleanNotes || 'Saved Workout Routine Set',
      trainerVideoUrl: resolvedVideoUrl,
      trainerFormCue: resolvedFormCue,
    };
  });

  const totalVolumeKg = exerciseItems.reduce(
    (sum, item) => sum + item.sets * item.reps * item.weightKg,
    0
  );
  const cleanName = (input.routineName || 'Custom Workout Routine').trim().slice(0, 80);
  const isRecurring = Boolean(input.isRecurring);

  const newTemplate: WorkoutTemplate = {
    id: `tpl_routine_${Date.now()}`,
    userId: input.userId,
    name: cleanName,
    focusCategory: input.focusCategory || 'Custom Routine',
    description:
      input.description?.trim().slice(0, 220) ||
      `Saved ${exerciseItems.length}-exercise workout routine (${totalVolumeKg.toLocaleString()} kg target volume).`,
    exercises: exerciseItems,
    isCustom: true,
    isRecurring,
    recurringScheduleLabel: isRecurring
      ? (input.recurringScheduleLabel || 'Weekly Routine').trim().slice(0, 60)
      : '',
    usageCount: 0,
    lastUsedDateIso: '',
    createdAtIso: formatLocalIsoDate(new Date()),
  };

  const existingCustom = readStoredCustomWorkoutTemplatesFromStorage();
  const filteredExisting = existingCustom.filter(
    (t) => t.name.toLowerCase() !== cleanName.toLowerCase()
  );
  const nextCustom = [newTemplate, ...filteredExisting];
  writeStoredCustomWorkoutTemplatesToStorage(nextCustom, newTemplate);
  void syncUpsertWorkoutTemplateToCloud(newTemplate);

  return newTemplate;
}

function buildStudioExercisesFromMuscle(
  muscle: keyof typeof MUSCLE_GROUP_EXERCISES,
  limit = 3
): WorkoutTemplateExerciseItem[] {
  return MUSCLE_GROUP_EXERCISES[muscle].slice(0, limit).map((preset, idx) => {
    const defaultTip =
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[preset.mappedCommonExercise] ||
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE['Barbell Back Squat'];
    const isCoreName = (COMMON_EXERCISES as string[]).includes(preset.name);
    const notes = isCoreName
      ? preset.defaultNotes
      : `Custom Exercise: ${preset.name} · ${preset.defaultNotes}`;
    return {
      id: `ex_studio_${muscle.toLowerCase().replace(/\s+/g, '_')}_${idx + 1}`,
      exerciseName: preset.mappedCommonExercise,
      sets: preset.defaultSets,
      reps: preset.defaultReps,
      weightKg: preset.defaultWeightKg,
      notes: notes.slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
      trainerVideoUrl: defaultTip.videoUrl,
      trainerFormCue: defaultTip.formCue,
    };
  });
}

export const DEFAULT_STUDIO_WORKOUT_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'tpl_glute_kb_duo_circuit',
    name: 'Glute Sculpt & Hip Drive',
    focusCategory: 'Glutes',
    description:
      'High-tension glute builders combining heavy barbell hip thrusts, RDL hip hinges, and split squats.',
    isCustom: false,
    createdAtIso: '2025-02-14',
    exercises: buildStudioExercisesFromMuscle('Glutes', 4),
  },
  {
    id: 'tpl_lower_barbell_posterior',
    name: 'Hamstrings & Posterior Chain',
    focusCategory: 'Hamstrings',
    description:
      'Foundational posterior-chain block focusing on Romanian deadlifts, leg curls, and hamstring eccentric control.',
    isCustom: false,
    createdAtIso: '2025-02-10',
    exercises: buildStudioExercisesFromMuscle('Hamstrings', 4),
  },
  {
    id: 'tpl_hybrid_run_strength',
    name: 'Quad Strength & Squat Depth',
    focusCategory: 'Quads',
    description:
      'High-bar back squats, front-rack squats, and quad-bias unilateral drive for lower-body power.',
    isCustom: false,
    createdAtIso: '2025-02-15',
    exercises: buildStudioExercisesFromMuscle('Quads', 4),
  },
  {
    id: 'tpl_muscle_calves',
    name: 'Calves Size & Ankle Stability',
    focusCategory: 'Calves',
    description:
      'Standing gastrocnemius raises paired with bent-knee soleus work for lower-leg strength.',
    isCustom: false,
    createdAtIso: '2025-02-16',
    exercises: buildStudioExercisesFromMuscle('Calves', 3),
  },
  {
    id: 'tpl_muscle_abdominals',
    name: 'Core Bracing & Abdominals',
    focusCategory: 'Abdominals',
    description:
      'Loaded abdominal flexion and anti-extension trunk stability drills.',
    isCustom: false,
    createdAtIso: '2025-02-17',
    exercises: buildStudioExercisesFromMuscle('Abdominals', 3),
  },
  {
    id: 'tpl_muscle_side_abdominals',
    name: 'Side Abdominals & Oblique Stability',
    focusCategory: 'Side Abdominals',
    description:
      'Rotational woodchoppers, heavy suitcase carries, and lateral core conditioning.',
    isCustom: false,
    createdAtIso: '2025-02-18',
    exercises: buildStudioExercisesFromMuscle('Side Abdominals', 3),
  },
  {
    id: 'tpl_upper_push_pull_strength',
    name: 'Chest Press & Upper Pec Hypertrophy',
    focusCategory: 'Chest',
    description:
      'Flat barbell bench, 30° incline dumbbell pressing, and standing cable flyes.',
    isCustom: false,
    createdAtIso: '2025-02-12',
    exercises: buildStudioExercisesFromMuscle('Chest', 4),
  },
  {
    id: 'tpl_muscle_triceps',
    name: 'Triceps Lockout & Long-Head Sweep',
    focusCategory: 'Triceps',
    description:
      'Rope pushdowns, overhead extensions, and close-grip pressing for full tricep development.',
    isCustom: false,
    createdAtIso: '2025-02-19',
    exercises: buildStudioExercisesFromMuscle('Triceps', 3),
  },
  {
    id: 'tpl_muscle_biceps',
    name: 'Biceps Peak & Arm Thickness',
    focusCategory: 'Biceps',
    description:
      'Barbell curls, incline stretch curls, and hammer curls with controlled negatives.',
    isCustom: false,
    createdAtIso: '2025-02-20',
    exercises: buildStudioExercisesFromMuscle('Biceps', 3),
  },
  {
    id: 'tpl_muscle_shoulders',
    name: 'Shoulders Overhead & Medial Delt Caps',
    focusCategory: 'Shoulders',
    description:
      'Strict overhead barbell presses paired with high-rep dumbbell and cable lateral raises.',
    isCustom: false,
    createdAtIso: '2025-02-21',
    exercises: buildStudioExercisesFromMuscle('Shoulders', 3),
  },
  {
    id: 'tpl_muscle_rear_delts',
    name: 'Rear Delts & Shoulder Posture Health',
    focusCategory: 'Rear Delts',
    description:
      'Reverse cable flyes, rope face pulls, and external rotation work for balanced shoulders.',
    isCustom: false,
    createdAtIso: '2025-02-22',
    exercises: buildStudioExercisesFromMuscle('Rear Delts', 3),
  },
  {
    id: 'tpl_muscle_traps',
    name: 'Traps Thickness & Heavy Carries',
    focusCategory: 'Traps',
    description:
      'Heavy barbell and dumbbell shrugs paired with trap-bar farmer’s carries.',
    isCustom: false,
    createdAtIso: '2025-02-23',
    exercises: buildStudioExercisesFromMuscle('Traps', 3),
  },
  {
    id: 'tpl_muscle_back',
    name: 'Back Width & Mid-Back Density',
    focusCategory: 'Back',
    description:
      'Weighted pull-ups, wide-grip lat pulldowns, and chest-supported rows.',
    isCustom: false,
    createdAtIso: '2025-02-24',
    exercises: buildStudioExercisesFromMuscle('Back', 4),
  },
];

function computeTemplateVolumeKg(exercises: WorkoutTemplateExerciseItem[]): number {
  return exercises.reduce(
    (sum, item) =>
      sum + Math.max(1, item.sets) * Math.max(1, item.reps) * Math.max(0, item.weightKg),
    0
  );
}

function computeTemplateTotalSets(exercises: WorkoutTemplateExerciseItem[]): number {
  return exercises.reduce((sum, item) => sum + Math.max(1, item.sets), 0);
}

interface WorkoutTemplatesPanelProps {
  workoutLogs: WorkoutLog[];
  currentUserId?: string | null;
  selectedDateIso: string;
  onLogSingleExercise?: (entry: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }) => Promise<void>;
  onSyncWithExternalLogger?: (entry: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
    templateName?: string;
  }) => void;
}

export const WorkoutTemplatesPanel: React.FC<WorkoutTemplatesPanelProps> = ({
  workoutLogs,
  currentUserId,
  selectedDateIso,
  onLogSingleExercise,
  onSyncWithExternalLogger,
}) => {
  // Custom templates persisted in localStorage + Firestore cloud sync
  const [customTemplates, setCustomTemplates] = useState<WorkoutTemplate[]>(() =>
    readStoredCustomWorkoutTemplatesFromStorage()
  );

  // Per-exercise Trainer Video Tip overrides persisted in localStorage
  const [videoOverrides, setVideoOverrides] = useState<ExerciseVideoOverrideMap>(() =>
    readTrainerVideoOverrides()
  );

  const updateCustomTemplates = (
    updater: (prev: WorkoutTemplate[]) => WorkoutTemplate[],
    newlySaved?: WorkoutTemplate
  ) => {
    setCustomTemplates((prev) => {
      const next = updater(prev);
      return writeStoredCustomWorkoutTemplatesToStorage(next, newlySaved);
    });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleTemplatesUpdated = () => {
      setCustomTemplates(readStoredCustomWorkoutTemplatesFromStorage());
    };
    const handleExternalTemplateSaved = (event: Event) => {
      const customEvt = event as CustomEvent<{
        newTemplate?: WorkoutTemplate;
        customTemplates?: WorkoutTemplate[];
      }>;
      if (customEvt.detail?.customTemplates) {
        setCustomTemplates(customEvt.detail.customTemplates);
      } else {
        setCustomTemplates(readStoredCustomWorkoutTemplatesFromStorage());
      }
      if (customEvt.detail?.newTemplate) {
        const savedTpl = customEvt.detail.newTemplate;
        setActiveLoadedTemplateId(savedTpl.id);
        setLoadedTemplateTitle(savedTpl.name);
        setStagedLoggerExercises(savedTpl.exercises);
        setStatusFeedback({
          type: 'saved',
          message: `Saved reusable Workout Template "${savedTpl.name}" into your Fitness Hub library.`,
        });
      }
    };
    const handleStorageSync = (event: StorageEvent) => {
      if (event.key === WORKOUT_TEMPLATES_STORAGE_KEY) {
        setCustomTemplates(readStoredCustomWorkoutTemplatesFromStorage());
      }
    };
    window.addEventListener(WORKOUT_TEMPLATES_UPDATED_EVENT, handleTemplatesUpdated);
    window.addEventListener(
      'collett-external-workout-template-saved',
      handleExternalTemplateSaved
    );
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener(WORKOUT_TEMPLATES_UPDATED_EVENT, handleTemplatesUpdated);
      window.removeEventListener(
        'collett-external-workout-template-saved',
        handleExternalTemplateSaved
      );
      window.removeEventListener('storage', handleStorageSync);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        TRAINER_VIDEO_OVERRIDES_STORAGE_KEY,
        JSON.stringify(videoOverrides)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [videoOverrides]);

  const resolveExerciseVideoTip = (
    item: WorkoutTemplateExerciseItem
  ): { videoUrl: string; formCue: string; checkpoints: [string, string, string]; durationLabel: string } => {
    const defaultMeta =
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[item.exerciseName] ||
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE['Trap-Bar Deadlift'];
    const overrideById = videoOverrides[item.id];
    const overrideByName = videoOverrides[item.exerciseName];

    const videoUrl =
      overrideById?.trainerVideoUrl ||
      item.trainerVideoUrl ||
      overrideByName?.trainerVideoUrl ||
      defaultMeta.videoUrl;
    const formCue =
      overrideById?.trainerFormCue ||
      item.trainerFormCue ||
      overrideByName?.trainerFormCue ||
      defaultMeta.formCue;

    return {
      videoUrl,
      formCue,
      checkpoints: defaultMeta.checkpoints,
      durationLabel: defaultMeta.durationLabel,
    };
  };

  const allTemplates = useMemo(
    () => [...customTemplates, ...DEFAULT_STUDIO_WORKOUT_TEMPLATES],
    [customTemplates]
  );

  const recurringCustomTemplates = useMemo(
    () => customTemplates.filter((t) => Boolean(t.isRecurring)),
    [customTemplates]
  );

  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'recurring' | 'custom' | WorkoutTemplateFocusCategory
  >('all');

  const filteredTemplates = useMemo(() => {
    if (categoryFilter === 'all') return allTemplates;
    if (categoryFilter === 'recurring') return recurringCustomTemplates;
    if (categoryFilter === 'custom') return customTemplates;
    return allTemplates.filter((t) => t.focusCategory === categoryFilter);
  }, [allTemplates, recurringCustomTemplates, customTemplates, categoryFilter]);

  // Currently loaded template ID & staged exercise queue in the Daily Exercise Logger
  const [activeLoadedTemplateId, setActiveLoadedTemplateId] = useState<string>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].id
  );
  const [loadedTemplateTitle, setLoadedTemplateTitle] = useState<string>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].name
  );
  const [stagedLoggerExercises, setStagedLoggerExercises] = useState<WorkoutTemplateExerciseItem[]>(
    () =>
      DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises.map((ex) => ({
        ...ex,
      }))
  );

  // Active exercise inspected in the 'Trainer Video Tip' section
  const [activeVideoTipExercise, setActiveVideoTipExercise] = useState<WorkoutTemplateExerciseItem>(
    () => DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises[0]
  );
  const [editingVideoUrlInput, setEditingVideoUrlInput] = useState<string>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises[0].trainerVideoUrl ||
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE['Trap-Bar Deadlift'].videoUrl
  );
  const [editingFormCueInput, setEditingFormCueInput] = useState<string>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises[0].trainerFormCue ||
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE['Trap-Bar Deadlift'].formCue
  );
  const [showEmbedPlayer, setShowEmbedPlayer] = useState<boolean>(false);
  const [inlineEditingStagedVideoRowId, setInlineEditingStagedVideoRowId] = useState<string | null>(
    null
  );

  // Single-exercise active form inside the Daily Exercise Logger
  const [loggerDateIso, setLoggerDateIso] = useState<string>(
    () => selectedDateIso || formatLocalIsoDate(new Date())
  );
  const [loggerExerciseName, setLoggerExerciseName] = useState<CommonExerciseName>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises[0].exerciseName
  );
  const [loggerSets, setLoggerSets] = useState<number>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises[0].sets
  );
  const [loggerReps, setLoggerReps] = useState<number>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises[0].reps
  );
  const [loggerWeightKg, setLoggerWeightKg] = useState<number>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises[0].weightKg
  );
  const [loggerNotes, setLoggerNotes] = useState<string>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises[0].notes
  );
  const [loggerTrainerVideoUrl, setLoggerTrainerVideoUrl] = useState<string>(
    DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises[0].trainerVideoUrl ||
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE['Trap-Bar Deadlift'].videoUrl
  );

  // Save-as-Template / Create-Template builder state
  const [isCreatingTemplate, setIsCreatingTemplate] = useState<boolean>(false);
  const [editingCustomTemplateId, setEditingCustomTemplateId] = useState<string | null>(null);
  const [newTemplateName, setNewTemplateName] = useState<string>('');
  const [newTemplateCategory, setNewTemplateCategory] =
    useState<WorkoutTemplateFocusCategory>('Glutes');
  const [newTemplateDescription, setNewTemplateDescription] = useState<string>('');
  const [newTemplateIsRecurring, setNewTemplateIsRecurring] = useState<boolean>(true);
  const [newTemplateRecurringSchedule, setNewTemplateRecurringSchedule] =
    useState<string>('Weekly Routine');
  const [draftTemplateExercises, setDraftTemplateExercises] = useState<
    WorkoutTemplateExerciseItem[]
  >([]);

  // Status feedback states
  const [isLoggingExercise, setIsLoggingExercise] = useState<boolean>(false);
  const [isLoggingAllStaged, setIsLoggingAllStaged] = useState<boolean>(false);
  const [loggedRowIds, setLoggedRowIds] = useState<Record<string, boolean>>({});
  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'loaded' | 'saved' | 'logged';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (selectedDateIso) {
      setLoggerDateIso(selectedDateIso);
    }
  }, [selectedDateIso]);

  const showTransientFeedback = (type: 'loaded' | 'saved' | 'logged', message: string) => {
    setStatusFeedback({ type, message });
    window.setTimeout(() => {
      setStatusFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  // Focus an exercise inside the 'Trainer Video Tip' section
  const handleSelectExerciseForVideoTip = (
    item: WorkoutTemplateExerciseItem,
    autoScroll = false
  ) => {
    const resolved = resolveExerciseVideoTip(item);
    setActiveVideoTipExercise(item);
    setEditingVideoUrlInput(resolved.videoUrl);
    setEditingFormCueInput(resolved.formCue);
    if (autoScroll && typeof document !== 'undefined') {
      const el = document.getElementById('trainer-video-tip-section');
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  // Save or attach a Trainer Video Link to the active exercise in the template & overrides
  const handleSaveTrainerVideoTipForExercise = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = editingVideoUrlInput.trim();
    const cleanCue =
      editingFormCueInput.trim() ||
      DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[activeVideoTipExercise.exerciseName]?.formCue ||
      'Maintain braced core and controlled tempo throughout each working set.';

    // 1. Save in localStorage video overrides (by exercise ID and exerciseName)
    setVideoOverrides((prev) => ({
      ...prev,
      [activeVideoTipExercise.id]: {
        trainerVideoUrl: cleanUrl,
        trainerFormCue: cleanCue,
      },
      [activeVideoTipExercise.exerciseName]: {
        trainerVideoUrl: cleanUrl,
        trainerFormCue: cleanCue,
      },
    }));

    // 2. Update staged exercises in the Daily Exercise Logger
    setStagedLoggerExercises((prev) =>
      prev.map((row) =>
        row.id === activeVideoTipExercise.id ||
        row.exerciseName === activeVideoTipExercise.exerciseName
          ? {
              ...row,
              trainerVideoUrl: cleanUrl,
              trainerFormCue: cleanCue,
            }
          : row
      )
    );

    // 3. Update any saved custom templates that contain this exercise
    updateCustomTemplates((prev) =>
      prev.map((tpl) => {
        const hasMatch = tpl.exercises.some(
          (ex) =>
            ex.id === activeVideoTipExercise.id ||
            ex.exerciseName === activeVideoTipExercise.exerciseName
        );
        if (!hasMatch) return tpl;
        const updatedTpl: WorkoutTemplate = {
          ...tpl,
          exercises: tpl.exercises.map((ex) =>
            ex.id === activeVideoTipExercise.id ||
            ex.exerciseName === activeVideoTipExercise.exerciseName
              ? {
                  ...ex,
                  trainerVideoUrl: cleanUrl,
                  trainerFormCue: cleanCue,
                }
              : ex
          ),
        };
        void syncUpsertWorkoutTemplateToCloud(updatedTpl);
        return updatedTpl;
      })
    );

    setActiveVideoTipExercise((prev) => ({
      ...prev,
      trainerVideoUrl: cleanUrl,
      trainerFormCue: cleanCue,
    }));

    showTransientFeedback(
      'saved',
      `Attached Trainer Video Tip link to "${activeVideoTipExercise.exerciseName}" across your workout templates!`
    );
  };

  const openTemplateBuilderFromStaged = (defaultTitle?: string) => {
    setEditingCustomTemplateId(null);
    setNewTemplateIsRecurring(true);
    setNewTemplateRecurringSchedule('Weekly Routine');
    const initialExercises: WorkoutTemplateExerciseItem[] =
      stagedLoggerExercises.length > 0
        ? stagedLoggerExercises.map((ex, i) => {
            const resolved = resolveExerciseVideoTip(ex);
            return {
              ...ex,
              id: `draft_ex_${Date.now()}_${i}`,
              trainerVideoUrl: resolved.videoUrl,
              trainerFormCue: resolved.formCue,
            };
          })
        : [
            {
              id: `draft_ex_${Date.now()}_0`,
              exerciseName: loggerExerciseName,
              sets: Math.max(1, Math.min(20, Math.round(loggerSets || 4))),
              reps: Math.max(1, Math.min(100, Math.round(loggerReps || 8))),
              weightKg: Math.max(0, Math.min(500, Math.round(loggerWeightKg || 0))),
              notes: loggerNotes.trim().slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
              trainerVideoUrl:
                loggerTrainerVideoUrl.trim() ||
                DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[loggerExerciseName].videoUrl,
              trainerFormCue: DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[loggerExerciseName].formCue,
            },
          ];
    setDraftTemplateExercises(initialExercises);
    if (!newTemplateName) {
      setNewTemplateName(
        defaultTitle ||
          (loadedTemplateTitle &&
          !loadedTemplateTitle.includes('Lower Body Barbell') &&
          loadedTemplateTitle !== 'Cleared Set'
            ? `${loadedTemplateTitle} (Custom)`
            : 'My Studio Strength Routine')
      );
    }
    setIsCreatingTemplate(true);
  };

  const handleEditCustomTemplate = (template: WorkoutTemplate) => {
    setEditingCustomTemplateId(template.id);
    setNewTemplateName(template.name);
    setNewTemplateCategory(template.focusCategory);
    setNewTemplateDescription(template.description || '');
    setNewTemplateIsRecurring(Boolean(template.isRecurring));
    setNewTemplateRecurringSchedule(template.recurringScheduleLabel || 'Weekly Routine');
    setDraftTemplateExercises(
      template.exercises.map((ex, i) => {
        const resolved = resolveExerciseVideoTip(ex);
        return {
          ...ex,
          id: ex.id || `draft_edit_${Date.now()}_${i}`,
          trainerVideoUrl: resolved.videoUrl,
          trainerFormCue: resolved.formCue,
        };
      })
    );
    setIsCreatingTemplate(true);
  };

  const handleDuplicateTemplate = (template: WorkoutTemplate) => {
    const duplicated: WorkoutTemplate = {
      ...template,
      id: `tpl_custom_${Date.now()}`,
      userId: currentUserId || template.userId,
      name: `${template.name} (Copy)`.slice(0, 80),
      isCustom: true,
      usageCount: 0,
      lastUsedDateIso: '',
      createdAtIso: formatLocalIsoDate(new Date()),
      exercises: template.exercises.map((ex, idx) => ({
        ...ex,
        id: `dup_ex_${Date.now()}_${idx}`,
      })),
    };
    updateCustomTemplates((prev) => [duplicated, ...prev]);
    void syncUpsertWorkoutTemplateToCloud(duplicated);
    setCategoryFilter('custom');
    showTransientFeedback(
      'saved',
      `Duplicated "${template.name}" into your editable custom templates.`
    );
  };

  const handleToggleTemplateRecurring = (template: WorkoutTemplate) => {
    const nextRecurring = !template.isRecurring;
    const nextSchedule = nextRecurring
      ? template.recurringScheduleLabel || 'Weekly Routine'
      : '';
    const updatedTpl: WorkoutTemplate = {
      ...template,
      isRecurring: nextRecurring,
      recurringScheduleLabel: nextSchedule,
    };
    updateCustomTemplates((prev) =>
      prev.map((t) => (t.id === template.id ? updatedTpl : t))
    );
    void syncUpsertWorkoutTemplateToCloud(updatedTpl);
    showTransientFeedback(
      'saved',
      nextRecurring
        ? `Pinned "${template.name}" as a recurring routine (${nextSchedule}).`
        : `Removed "${template.name}" from pinned recurring routines.`
    );
  };

  const handleAddDraftTemplateExerciseRow = () => {
    const usedNames = new Set(draftTemplateExercises.map((d) => d.exerciseName));
    const nextExerciseName =
      COMMON_EXERCISES.find((ex) => !usedNames.has(ex)) || COMMON_EXERCISES[0];
    const defaultTip = DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[nextExerciseName];
    setDraftTemplateExercises((prev) => [
      ...prev,
      {
        id: `draft_ex_${Date.now()}_${prev.length}`,
        exerciseName: nextExerciseName,
        sets: 4,
        reps: 8,
        weightKg: 60,
        notes: 'Working sets',
        trainerVideoUrl: defaultTip.videoUrl,
        trainerFormCue: defaultTip.formCue,
      },
    ]);
  };

  const handleUpdateDraftTemplateExerciseRow = (
    rowId: string,
    patch: Partial<WorkoutTemplateExerciseItem>
  ) => {
    setDraftTemplateExercises((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        const nextItem = { ...item, ...patch };
        // If user switched exerciseName and didn't provide a custom URL, sync default trainer video URL
        if (
          patch.exerciseName &&
          patch.exerciseName !== item.exerciseName &&
          (!item.trainerVideoUrl ||
            item.trainerVideoUrl ===
              DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[item.exerciseName]?.videoUrl)
        ) {
          nextItem.trainerVideoUrl =
            DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[patch.exerciseName].videoUrl;
          nextItem.trainerFormCue =
            DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[patch.exerciseName].formCue;
        }
        return nextItem;
      })
    );
  };

  const handleRemoveDraftTemplateExerciseRow = (rowId: string) => {
    setDraftTemplateExercises((prev) => prev.filter((item) => item.id !== rowId));
  };

  // ONE-CLICK: Load a Workout Template into the Daily Exercise Logger
  const handleLoadTemplateIntoLogger = (template: WorkoutTemplate) => {
    const clonedExercises = template.exercises.map((ex, idx) => {
      const resolved = resolveExerciseVideoTip(ex);
      return {
        ...ex,
        id: `${template.id}_row_${idx}_${Date.now()}`,
        trainerVideoUrl: resolved.videoUrl,
        trainerFormCue: resolved.formCue,
      };
    });

    setActiveLoadedTemplateId(template.id);
    setLoadedTemplateTitle(template.name);
    setStagedLoggerExercises(clonedExercises);
    setLoggedRowIds({});
    if (template.isCustom) {
      void recordWorkoutTemplateUsage(template, loggerDateIso);
    }

    const firstEx = clonedExercises[0];
    if (firstEx) {
      setLoggerExerciseName(firstEx.exerciseName);
      setLoggerSets(firstEx.sets);
      setLoggerReps(firstEx.reps);
      setLoggerWeightKg(firstEx.weightKg);
      setLoggerNotes(firstEx.notes || `Loaded from "${template.name}" workout template`);
      setLoggerTrainerVideoUrl(
        firstEx.trainerVideoUrl ||
          DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[firstEx.exerciseName].videoUrl
      );
      handleSelectExerciseForVideoTip(firstEx, false);

      onSyncWithExternalLogger?.({
        exerciseName: firstEx.exerciseName,
        dateIso: loggerDateIso,
        sets: firstEx.sets,
        reps: firstEx.reps,
        weightKg: firstEx.weightKg,
        notes: firstEx.notes || `Loaded from "${template.name}" workout template`,
        templateName: template.name,
      });
    }

    showTransientFeedback(
      'loaded',
      `Loaded "${template.name}" (${clonedExercises.length} exercises + Trainer Video Tips · ${computeTemplateVolumeKg(
        clonedExercises
      ).toLocaleString()} kg target volume) into the Daily Exercise Logger.`
    );
  };

  // Load a single exercise item from a template or staged row into the top active logger fields & Video Tip panel
  const handleSelectExerciseRowForSingleLogger = (
    item: WorkoutTemplateExerciseItem,
    sourceLabel?: string
  ) => {
    const resolved = resolveExerciseVideoTip(item);
    setLoggerExerciseName(item.exerciseName);
    setLoggerSets(item.sets);
    setLoggerReps(item.reps);
    setLoggerWeightKg(item.weightKg);
    setLoggerNotes(item.notes || (sourceLabel ? `Loaded from ${sourceLabel}` : 'Working sets'));
    setLoggerTrainerVideoUrl(resolved.videoUrl);
    handleSelectExerciseForVideoTip(item, false);

    onSyncWithExternalLogger?.({
      exerciseName: item.exerciseName,
      dateIso: loggerDateIso,
      sets: item.sets,
      reps: item.reps,
      weightKg: item.weightKg,
      notes: item.notes || (sourceLabel ? `Loaded from ${sourceLabel}` : 'Working sets'),
      templateName: sourceLabel,
    });
  };

  // Add the current single-exercise form values into the staged workout set
  const handleAddFormExerciseToStagedSet = () => {
    const defaultTip = DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[loggerExerciseName];
    const nextItem: WorkoutTemplateExerciseItem = {
      id: `staged_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      exerciseName: loggerExerciseName,
      sets: Math.max(1, Math.min(20, Math.round(loggerSets || 4))),
      reps: Math.max(1, Math.min(100, Math.round(loggerReps || 8))),
      weightKg: Math.max(0, Math.min(500, Math.round(loggerWeightKg || 0))),
      notes: loggerNotes.trim().slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
      trainerVideoUrl: loggerTrainerVideoUrl.trim() || defaultTip.videoUrl,
      trainerFormCue: defaultTip.formCue,
    };
    setStagedLoggerExercises((prev) => [...prev, nextItem]);
    setActiveLoadedTemplateId('custom_staged');
    if (!loadedTemplateTitle || loadedTemplateTitle === 'Cleared Set') {
      setLoadedTemplateTitle('Custom Daily Workout Set');
    }
    handleSelectExerciseForVideoTip(nextItem, false);
    showTransientFeedback(
      'loaded',
      `Added ${nextItem.exerciseName} (${nextItem.sets}×${nextItem.reps} @ ${nextItem.weightKg}kg) with Trainer Video Tip to the active workout set.`
    );
  };

  // Update a staged exercise row inline
  const handleUpdateStagedExerciseRow = (
    rowId: string,
    patch: Partial<WorkoutTemplateExerciseItem>
  ) => {
    setStagedLoggerExercises((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        const updated = { ...item, ...patch };
        if (patch.trainerVideoUrl !== undefined || patch.trainerFormCue !== undefined) {
          setVideoOverrides((ov) => ({
            ...ov,
            [item.id]: {
              trainerVideoUrl: updated.trainerVideoUrl || '',
              trainerFormCue:
                updated.trainerFormCue ||
                DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[updated.exerciseName].formCue,
            },
            [item.exerciseName]: {
              trainerVideoUrl: updated.trainerVideoUrl || '',
              trainerFormCue:
                updated.trainerFormCue ||
                DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[updated.exerciseName].formCue,
            },
          }));
          if (activeVideoTipExercise.id === item.id) {
            setActiveVideoTipExercise(updated);
            if (patch.trainerVideoUrl !== undefined) {
              setEditingVideoUrlInput(patch.trainerVideoUrl);
            }
          }
        }
        return updated;
      })
    );
  };

  // Remove an exercise row from the staged workout set
  const handleRemoveStagedExerciseRow = (rowId: string) => {
    setStagedLoggerExercises((prev) => prev.filter((item) => item.id !== rowId));
  };

  // Save the draft or staged exercises as a reusable Workout Template (create or update)
  const handleSaveNewWorkoutTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newTemplateName.trim().slice(0, 80);
    if (!cleanName) return;

    const sourceExercises =
      draftTemplateExercises.length > 0 ? draftTemplateExercises : stagedLoggerExercises;

    const exercisesToSave: WorkoutTemplateExerciseItem[] =
      sourceExercises.length > 0
        ? sourceExercises.map((ex, i) => {
            const defaultTip = DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[ex.exerciseName];
            return {
              ...ex,
              id: `custom_ex_${Date.now()}_${i}`,
              sets: Math.max(1, Math.min(20, Math.round(ex.sets || 4))),
              reps: Math.max(1, Math.min(100, Math.round(ex.reps || 8))),
              weightKg: Math.max(0, Math.min(500, Math.round(ex.weightKg || 0))),
              trainerVideoUrl: (ex.trainerVideoUrl || '').trim() || defaultTip.videoUrl,
              trainerFormCue: (ex.trainerFormCue || '').trim() || defaultTip.formCue,
            };
          })
        : [
            {
              id: `custom_ex_${Date.now()}_0`,
              exerciseName: loggerExerciseName,
              sets: Math.max(1, Math.min(20, Math.round(loggerSets || 4))),
              reps: Math.max(1, Math.min(100, Math.round(loggerReps || 8))),
              weightKg: Math.max(0, Math.min(500, Math.round(loggerWeightKg || 0))),
              notes: loggerNotes.trim().slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
              trainerVideoUrl:
                loggerTrainerVideoUrl.trim() ||
                DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[loggerExerciseName].videoUrl,
              trainerFormCue: DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[loggerExerciseName].formCue,
            },
          ];

    const existingEditing = editingCustomTemplateId
      ? customTemplates.find((t) => t.id === editingCustomTemplateId)
      : undefined;

    const savedTemplate: WorkoutTemplate = {
      id: existingEditing ? existingEditing.id : `tpl_custom_${Date.now()}`,
      userId: currentUserId || existingEditing?.userId,
      name: cleanName,
      focusCategory: newTemplateCategory,
      description:
        newTemplateDescription.trim().slice(0, 180) ||
        `Custom ${exercisesToSave.length}-exercise routine with Trainer Video Tips saved in the Fitness Hub (${computeTemplateVolumeKg(
          exercisesToSave
        ).toLocaleString()} kg target volume).`,
      exercises: exercisesToSave,
      isCustom: true,
      isRecurring: newTemplateIsRecurring,
      recurringScheduleLabel: newTemplateIsRecurring
        ? newTemplateRecurringSchedule.trim() || 'Weekly Routine'
        : '',
      usageCount: existingEditing?.usageCount || 0,
      lastUsedDateIso: existingEditing?.lastUsedDateIso || '',
      createdAtIso: existingEditing?.createdAtIso || formatLocalIsoDate(new Date()),
    };

    if (existingEditing) {
      updateCustomTemplates((prev) =>
        prev.map((t) => (t.id === existingEditing.id ? savedTemplate : t))
      );
    } else {
      updateCustomTemplates((prev) => [savedTemplate, ...prev]);
    }
    void syncUpsertWorkoutTemplateToCloud(savedTemplate);

    setActiveLoadedTemplateId(savedTemplate.id);
    setLoadedTemplateTitle(savedTemplate.name);
    setStagedLoggerExercises(exercisesToSave);
    if (exercisesToSave[0]) {
      handleSelectExerciseForVideoTip(exercisesToSave[0], false);
    }
    setEditingCustomTemplateId(null);
    setNewTemplateName('');
    setNewTemplateDescription('');
    setIsCreatingTemplate(false);

    showTransientFeedback(
      'saved',
      existingEditing
        ? `Updated Workout Template "${savedTemplate.name}" (${exercisesToSave.length} exercises).`
        : `Saved reusable Workout Template "${savedTemplate.name}" (${exercisesToSave.length} exercises + Trainer Video Tips). Load it anytime with one click!`
    );
  };

  const handleDeleteCustomTemplate = (templateId: string, templateName: string) => {
    updateCustomTemplates((prev) => prev.filter((t) => t.id !== templateId));
    void syncDeleteWorkoutTemplateFromCloud(templateId);
    showTransientFeedback('saved', `Removed custom template "${templateName}".`);
  };

  // Log the single active exercise form
  const handleSubmitSingleExerciseLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onLogSingleExercise) return;
    setIsLoggingExercise(true);
    try {
      const cleanSets = Math.max(1, Math.min(20, Math.round(loggerSets || 4)));
      const cleanReps = Math.max(1, Math.min(100, Math.round(loggerReps || 8)));
      const cleanWeight = Math.max(0, Math.min(500, Math.round(loggerWeightKg || 0)));
      const cleanVol = cleanSets * cleanReps * cleanWeight;

      await onLogSingleExercise({
        exerciseName: loggerExerciseName,
        dateIso: loggerDateIso,
        sets: cleanSets,
        reps: cleanReps,
        weightKg: cleanWeight,
        notes: loggerNotes.trim().slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
      });

      showTransientFeedback(
        'logged',
        `Logged ${loggerExerciseName} (${cleanSets} sets × ${cleanReps} reps @ ${cleanWeight} kg = ${cleanVol.toLocaleString()} kg) to your Daily Exercise History & 30-Day Volume Chart!`
      );
    } finally {
      setIsLoggingExercise(false);
    }
  };

  // Log a single row from the loaded template set
  const handleLogSingleStagedRow = async (row: WorkoutTemplateExerciseItem) => {
    if (!onLogSingleExercise) return;
    setIsLoggingExercise(true);
    try {
      await onLogSingleExercise({
        exerciseName: row.exerciseName,
        dateIso: loggerDateIso,
        sets: Math.max(1, Math.min(20, Math.round(row.sets))),
        reps: Math.max(1, Math.min(100, Math.round(row.reps))),
        weightKg: Math.max(0, Math.min(500, Math.round(row.weightKg))),
        notes: (row.notes || `From template: ${loadedTemplateTitle}`)
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
      });
      setLoggedRowIds((prev) => ({ ...prev, [row.id]: true }));
      showTransientFeedback(
        'logged',
        `Logged ${row.exerciseName} (${row.sets}×${row.reps} @ ${row.weightKg}kg) from "${loadedTemplateTitle}"!`
      );
    } finally {
      setIsLoggingExercise(false);
    }
  };

  // Log ALL exercises in the loaded template / staged workout queue with one click
  const handleLogEntireLoadedTemplate = async () => {
    if (!onLogSingleExercise || stagedLoggerExercises.length === 0) return;
    setIsLoggingAllStaged(true);
    try {
      const nextLoggedMap: Record<string, boolean> = { ...loggedRowIds };
      let totalVolLogged = 0;

      for (const row of stagedLoggerExercises) {
        const cleanSets = Math.max(1, Math.min(20, Math.round(row.sets)));
        const cleanReps = Math.max(1, Math.min(100, Math.round(row.reps)));
        const cleanWeight = Math.max(0, Math.min(500, Math.round(row.weightKg)));
        totalVolLogged += cleanSets * cleanReps * cleanWeight;

        await onLogSingleExercise({
          exerciseName: row.exerciseName,
          dateIso: loggerDateIso,
          sets: cleanSets,
          reps: cleanReps,
          weightKg: cleanWeight,
          notes: (row.notes || `Template: ${loadedTemplateTitle}`)
            .trim()
            .slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
        });
        nextLoggedMap[row.id] = true;
      }

      setLoggedRowIds(nextLoggedMap);
      const matchedCustom = customTemplates.find((t) => t.id === activeLoadedTemplateId);
      if (matchedCustom) {
        void recordWorkoutTemplateUsage(matchedCustom, loggerDateIso);
      }
      showTransientFeedback(
        'logged',
        `Logged all ${stagedLoggerExercises.length} exercises from "${loadedTemplateTitle}" (${totalVolLogged.toLocaleString()} kg total volume) to your Daily Exercise History!`
      );
    } finally {
      setIsLoggingAllStaged(false);
    }
  };

  const stagedTotalVolumeKg = useMemo(
    () => computeTemplateVolumeKg(stagedLoggerExercises),
    [stagedLoggerExercises]
  );

  const stagedTotalSets = useMemo(
    () => computeTemplateTotalSets(stagedLoggerExercises),
    [stagedLoggerExercises]
  );

  const recentUserLogs = useMemo(() => {
    const filtered = currentUserId
      ? workoutLogs.filter((w) => w.userId === currentUserId)
      : workoutLogs;
    return (filtered.length > 0 ? filtered : workoutLogs).slice(0, 5);
  }, [workoutLogs, currentUserId]);

  const activeResolvedVideoTip = resolveExerciseVideoTip(activeVideoTipExercise);
  const parsedEmbed = getEmbedUrlFromVideoLink(activeResolvedVideoTip.videoUrl);

  return (
    <div
      id="workout-templates-section"
      className="mb-8 border border-slate-200 rounded-2xl bg-white p-5 sm:p-6 shadow-2xs"
    >
      {/* Top Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-700 mb-1">
            <Layers className="w-3.5 h-3.5" />
            <span>Workout Templates</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-600">Trainer Video Form Tips</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-500">
              One-Click Load into Daily Exercise Logger
            </span>
          </div>
          <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 uppercase tracking-tight">
            Workout Templates, Trainer Video Tips &amp; One-Click Daily Logger
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl">
            Save your favourite sets of compound lifts as reusable workout templates, attach a{' '}
            <strong className="text-slate-900">Trainer Video Tip</strong> link to each exercise to
            verify strict technique and form cues, and load any template into the daily exercise
            logger with one click.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('trainer-video-tip-section');
              el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }}
            className="px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <Video className="w-3.5 h-3.5 text-emerald-700" />
            <span>Trainer Video Tips</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (isCreatingTemplate) {
                setIsCreatingTemplate(false);
                setEditingCustomTemplateId(null);
              } else {
                openTemplateBuilderFromStaged();
              }
            }}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {isCreatingTemplate
                ? 'Close Template Builder'
                : 'Create / Save Workout Template'}
            </span>
          </button>
        </div>
      </div>

      {/* Transient Status Banner for Template Load / Save / Log */}
      {statusFeedback && (
        <div
          className={`mt-4 p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            statusFeedback.type === 'logged'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : statusFeedback.type === 'saved'
                ? 'bg-slate-900 border-slate-800 text-white'
                : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            <Check
              className={`w-4 h-4 shrink-0 ${
                statusFeedback.type === 'logged'
                  ? 'text-emerald-600'
                  : statusFeedback.type === 'saved'
                    ? 'text-emerald-400'
                    : 'text-rose-600'
              }`}
            />
            <span>{statusFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Collapsible 'Create / Save Reusable Workout Template' Drawer (With Trainer Video Tip Links Per Exercise) */}
      {isCreatingTemplate && (
        <form
          onSubmit={handleSaveNewWorkoutTemplate}
          className="mt-4 p-4 sm:p-5 bg-emerald-50/50 border-2 border-emerald-600/80 rounded-xl space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-emerald-200/80">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <FolderPlus className="w-3.5 h-3.5" />
                <span>
                  {editingCustomTemplateId
                    ? 'Edit Custom Workout Template & Recurring Schedule'
                    : 'Create Reusable Workout Template + Attach Trainer Video Tips'}
                </span>
              </div>
              <h4 className="text-base font-bold text-slate-900 mt-0.5">
                {editingCustomTemplateId ? 'Update' : 'Build or Save'} a Set of Exercises (
                {draftTemplateExercises.length} Exercise
                {draftTemplateExercises.length === 1 ? '' : 's'}) with Trainer Form Video Links
              </h4>
              <p className="text-xs text-slate-600">
                Customize the exercises, sets, reps, target weights, and attach a short{' '}
                <strong className="text-slate-900">Trainer Video Tip link</strong> to each exercise
                below to ensure correct form when training.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsCreatingTemplate(false);
                setEditingCustomTemplateId(null);
              }}
              className="self-start sm:self-center px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label
                htmlFor="new-workout-template-name"
                className="block text-xs font-bold text-slate-900 mb-1"
              >
                Template Name
              </label>
              <input
                id="new-workout-template-name"
                type="text"
                required
                maxLength={80}
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="e.g., Friday Heavy Hinge & Bench Split"
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="new-workout-template-focus"
                className="block text-xs font-bold text-slate-900 mb-1"
              >
                Focus Category (Muscle Group)
              </label>
              <select
                id="new-workout-template-focus"
                value={newTemplateCategory}
                onChange={(e) => {
                  const nextMuscle = e.target.value as WorkoutTemplateFocusCategory;
                  setNewTemplateCategory(nextMuscle);
                  const muscleStarter = getExercisesForMuscleGroup(nextMuscle)
                    .slice(0, 3)
                    .map((preset: MuscleGroupExercisePreset, idx: number) => {
                      const defaultTip =
                        DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[preset.mappedCommonExercise];
                      const isCoreName = (COMMON_EXERCISES as string[]).includes(preset.name);
                      return {
                        id: `draft_ex_${Date.now()}_${idx}`,
                        exerciseName: preset.mappedCommonExercise,
                        sets: preset.defaultSets,
                        reps: preset.defaultReps,
                        weightKg: preset.defaultWeightKg,
                        notes: (isCoreName
                          ? preset.defaultNotes
                          : `Custom Exercise: ${preset.name} · ${preset.defaultNotes}`
                        ).slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
                        trainerVideoUrl: defaultTip.videoUrl,
                        trainerFormCue: defaultTip.formCue,
                      };
                    });
                  setDraftTemplateExercises(muscleStarter);
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              >
                {ALL_MUSCLE_FOCUS_CATEGORIES.map((muscle) => (
                  <option key={muscle} value={muscle}>
                    {muscle}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="new-workout-template-desc"
                className="block text-xs font-bold text-slate-900 mb-1"
              >
                Short Routine Note (Optional)
              </label>
              <input
                id="new-workout-template-desc"
                type="text"
                maxLength={180}
                value={newTemplateDescription}
                onChange={(e) => setNewTemplateDescription(e.target.value)}
                placeholder="e.g., Progressive overload main lifts + isolation finishers"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-3 bg-white border border-emerald-200 rounded-xl px-3.5 py-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newTemplateIsRecurring}
                  onChange={(e) => setNewTemplateIsRecurring(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <Repeat className="w-3.5 h-3.5 text-emerald-700" />
                <span>Pin as Recurring Routine (Quick-Apply in Daily Exercise Logger)</span>
              </label>

              {newTemplateIsRecurring && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">Cadence:</span>
                  <select
                    value={newTemplateRecurringSchedule}
                    onChange={(e) => setNewTemplateRecurringSchedule(e.target.value)}
                    className="px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
                  >
                    <option value="Weekly Routine">Weekly Routine</option>
                    <option value="Mon / Wed / Fri">Mon / Wed / Fri</option>
                    <option value="Tue / Thu / Sat">Tue / Thu / Sat</option>
                    <option value="Every Upper Day">Every Upper Day</option>
                    <option value="Every Lower Day">Every Lower Day</option>
                    <option value="Daily Mobility & Core">Daily Mobility &amp; Core</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Quick-Add Exercises for Selected Muscle Group */}
          <div className="bg-white border border-emerald-200 rounded-xl p-3 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider font-bold text-emerald-800">
              Exercises for {newTemplateCategory} — Click to Add
            </div>
            <div className="flex flex-wrap gap-1.5">
              {getExercisesForMuscleGroup(newTemplateCategory).map((preset) => {
                const defaultTip =
                  DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[preset.mappedCommonExercise];
                const isCoreName = (COMMON_EXERCISES as string[]).includes(preset.name);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setDraftTemplateExercises((prev) => [
                        ...prev,
                        {
                          id: `draft_ex_${Date.now()}_${prev.length}`,
                          exerciseName: preset.mappedCommonExercise,
                          sets: preset.defaultSets,
                          reps: preset.defaultReps,
                          weightKg: preset.defaultWeightKg,
                          notes: (isCoreName
                            ? preset.defaultNotes
                            : `Custom Exercise: ${preset.name} · ${preset.defaultNotes}`
                          ).slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
                          trainerVideoUrl: defaultTip.videoUrl,
                          trainerFormCue: defaultTip.formCue,
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-emerald-600" />
                    <span>{preset.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Exercise Set List inside the Template Builder (including Trainer Video Link per row) */}
          <div className="bg-white border border-emerald-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">
                Template Exercise Set &amp; Trainer Video Links ({draftTemplateExercises.length}{' '}
                Exercises · {computeTemplateVolumeKg(draftTemplateExercises).toLocaleString()} kg
                Target Volume)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {recentUserLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const imported = recentUserLogs.slice(0, 4).map((log, idx) => ({
                        id: `draft_imp_${Date.now()}_${idx}`,
                        exerciseName: log.exerciseName,
                        sets: log.sets,
                        reps: log.reps,
                        weightKg: log.weightKg,
                        notes: log.notes || 'Imported from recent workout log',
                        trainerVideoUrl:
                          DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[log.exerciseName].videoUrl,
                        trainerFormCue:
                          DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[log.exerciseName].formCue,
                      }));
                      setDraftTemplateExercises(imported);
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                  >
                    Import Recent Logged Exercises
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAddDraftTemplateExerciseRow}
                  className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Exercise to Template</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {draftTemplateExercises.map((ex, idx) => {
                const customMatch = (ex.notes || '').startsWith('Custom Exercise:')
                  ? (ex.notes || '').split(' · ')[0].slice('Custom Exercise:'.length).trim()
                  : '';
                const matchedPreset = customMatch
                  ? findMuscleExercisePresetByName(customMatch)
                  : findMuscleExercisePresetByName(ex.exerciseName);
                const selectVal = matchedPreset
                  ? `preset:${matchedPreset.id}`
                  : `common:${ex.exerciseName}`;

                return (
                <div
                  key={ex.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-5 flex items-center gap-1.5">
                      <span className="text-xs font-mono font-bold text-slate-500">
                        {idx + 1}.
                      </span>
                      <select
                        value={selectVal}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.startsWith('preset:')) {
                            const preset = ALL_MUSCLE_EXERCISE_PRESETS.find(
                              (p) => p.id === val.slice('preset:'.length)
                            );
                            if (preset) {
                              const isCoreName = (COMMON_EXERCISES as string[]).includes(
                                preset.name
                              );
                              handleUpdateDraftTemplateExerciseRow(ex.id, {
                                exerciseName: preset.mappedCommonExercise,
                                sets: preset.defaultSets,
                                reps: preset.defaultReps,
                                weightKg: preset.defaultWeightKg,
                                notes: (isCoreName
                                  ? preset.defaultNotes
                                  : `Custom Exercise: ${preset.name} · ${preset.defaultNotes}`
                                ).slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
                              });
                            }
                          } else if (val.startsWith('common:')) {
                            handleUpdateDraftTemplateExerciseRow(ex.id, {
                              exerciseName: val.slice('common:'.length) as CommonExerciseName,
                            });
                          }
                        }}
                        className="w-full px-2 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded"
                      >
                        <optgroup label={`${newTemplateCategory} Exercises`}>
                          {getExercisesForMuscleGroup(newTemplateCategory).map((preset) => (
                            <option key={preset.id} value={`preset:${preset.id}`}>
                              {preset.name}
                            </option>
                          ))}
                        </optgroup>
                        {ALL_MUSCLE_FOCUS_CATEGORIES.filter((m) => m !== newTemplateCategory).map(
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
                      </select>
                    </div>

                    <div className="sm:col-span-2 flex items-center gap-1 bg-white px-2 py-1 rounded border border-slate-200">
                      <span className="text-[10px] font-mono text-slate-500">Sets:</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={ex.sets}
                        onChange={(e) =>
                          handleUpdateDraftTemplateExerciseRow(ex.id, {
                            sets: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-full text-xs font-mono font-bold text-slate-900 focus:outline-none tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-2 flex items-center gap-1 bg-white px-2 py-1 rounded border border-slate-200">
                      <span className="text-[10px] font-mono text-slate-500">Reps:</span>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={ex.reps}
                        onChange={(e) =>
                          handleUpdateDraftTemplateExerciseRow(ex.id, {
                            reps: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-full text-xs font-mono font-bold text-slate-900 focus:outline-none tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-2 flex items-center gap-1 bg-white px-2 py-1 rounded border border-slate-200">
                      <span className="text-[10px] font-mono text-slate-500">Kg:</span>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={ex.weightKg}
                        onChange={(e) =>
                          handleUpdateDraftTemplateExerciseRow(ex.id, {
                            weightKg: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full text-xs font-mono font-bold text-slate-900 focus:outline-none tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      {draftTemplateExercises.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftTemplateExerciseRow(ex.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove exercise from template"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Trainer Video Tip Link & Form Cue Row inside Template Builder */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 border-t border-slate-200/70">
                    <div className="sm:col-span-6 flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded border border-emerald-200">
                      <Video className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <input
                        type="url"
                        value={ex.trainerVideoUrl || ''}
                        onChange={(e) =>
                          handleUpdateDraftTemplateExerciseRow(ex.id, {
                            trainerVideoUrl: e.target.value,
                          })
                        }
                        placeholder="Trainer Video Tip URL (YouTube / Vimeo / Loom / MP4)..."
                        className="w-full text-[11px] font-mono text-slate-800 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-6 flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded border border-slate-200">
                      <span className="text-[10px] font-semibold text-emerald-700 shrink-0">
                        Form Cue:
                      </span>
                      <input
                        type="text"
                        value={ex.trainerFormCue || ''}
                        onChange={(e) =>
                          handleUpdateDraftTemplateExerciseRow(ex.id, {
                            trainerFormCue: e.target.value,
                          })
                        }
                        placeholder="Key trainer form cue (e.g., neutral spine, 3s eccentric)..."
                        className="w-full text-[11px] text-slate-700 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-700 font-mono">
              Summary:{' '}
              <strong className="text-slate-900">
                {draftTemplateExercises
                  .map((ex) => `${ex.exerciseName} (${ex.sets}×${ex.reps}@${ex.weightKg}kg)`)
                  .join(' · ')}
              </strong>
            </div>

            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {editingCustomTemplateId
                  ? 'Update Workout Template'
                  : 'Save Reusable Workout Template'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Main 12-Column Split: Left 6 Cols = Reusable Templates Library | Right 6 Cols = One-Click Daily Exercise Logger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start mt-5">
        {/* LEFT 6 COLUMNS: Saved & Studio Workout Templates Library */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Saved Workout Templates ({filteredTemplates.length})
              </h4>
              <p className="text-[11px] text-slate-500">
                Click <strong className="text-slate-800">Load into Daily Logger</strong> to stage all
                sets, reps, weights, and trainer video tips in one click
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: `All (${allTemplates.length})` },
                  { id: 'recurring', label: `Recurring (${recurringCustomTemplates.length})` },
                  { id: 'custom', label: `My Saved (${customTemplates.length})` },
                  ...ALL_MUSCLE_FOCUS_CATEGORIES.map((muscle) => ({
                    id: muscle,
                    label: muscle,
                  })),
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                    categoryFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTemplates.length === 0 ? (
            <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-2">
              <p className="text-xs text-slate-600">
                No custom templates saved in this filter yet. Build your exercise set in the Daily
                Exercise Logger on the right and click{' '}
                <strong className="text-slate-900">Save as Template</strong>.
              </p>
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                View All Templates
              </button>
            </div>
          ) : (
            <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
              {filteredTemplates.map((template) => {
                const isLoaded = activeLoadedTemplateId === template.id;
                const totalVol = computeTemplateVolumeKg(template.exercises);
                const totalSets = computeTemplateTotalSets(template.exercises);

                return (
                  <div
                    key={template.id}
                    className={`p-4 rounded-xl border transition-all ${
                      isLoaded
                        ? 'border-slate-900 bg-slate-50/90 ring-1 ring-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        {/* Unboxed metadata line */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          {template.isRecurring && (
                            <>
                              <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                                <Repeat className="w-3 h-3" />
                                <span>{template.recurringScheduleLabel || 'Recurring'}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="font-semibold text-emerald-700">
                            {template.isCustom ? 'My Custom Template' : template.focusCategory}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-700 font-semibold">
                            {template.exercises.length} Exercises
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {totalSets} Working Sets
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-rose-700 font-semibold">
                            {totalVol.toLocaleString()} kg Vol
                          </span>
                          {template.usageCount && template.usageCount > 0 ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-slate-600">
                                Applied {template.usageCount}×
                              </span>
                            </>
                          ) : null}
                        </div>

                        <h5 className="text-base font-bold text-slate-900">{template.name}</h5>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {template.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadTemplateIntoLogger(template)}
                          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                            isLoaded
                              ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          {isLoaded ? (
                            <>
                              <BookmarkCheck className="w-3.5 h-3.5" />
                              <span>Loaded in Logger</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Load into Daily Logger</span>
                            </>
                          )}
                        </button>

                        {template.isCustom ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleTemplateRecurring(template)}
                              className={`p-2 border rounded-lg transition-colors cursor-pointer ${
                                template.isRecurring
                                  ? 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100'
                                  : 'bg-white border-slate-200 text-slate-400 hover:text-amber-600'
                              }`}
                              title={
                                template.isRecurring
                                  ? 'Unpin recurring routine'
                                  : 'Pin as recurring routine'
                              }
                            >
                              <Repeat className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditCustomTemplate(template)}
                              className="p-2 text-slate-500 hover:text-slate-900 bg-white border border-slate-200 rounded-lg hover:border-slate-300 transition-colors cursor-pointer"
                              title="Edit custom template"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicateTemplate(template)}
                              className="p-2 text-slate-500 hover:text-emerald-700 bg-white border border-slate-200 rounded-lg hover:border-emerald-200 transition-colors cursor-pointer"
                              title="Duplicate custom template"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomTemplate(template.id, template.name)}
                              className="p-2 text-slate-400 hover:text-rose-600 bg-white border border-slate-200 rounded-lg hover:border-rose-200 transition-colors cursor-pointer"
                              title="Delete custom template"
                              aria-label={`Delete ${template.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDuplicateTemplate(template)}
                            className="p-2 text-slate-500 hover:text-emerald-700 bg-white border border-slate-200 rounded-lg hover:border-emerald-200 transition-colors cursor-pointer"
                            title="Copy studio template into your editable templates"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Exercise rows inside the template (clickable to load single exercise + Trainer Video Tip button) */}
                    <div className="mt-3 pt-3 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {template.exercises.map((ex, idx) => {
                        const exVol = ex.sets * ex.reps * ex.weightKg;
                        const resolvedVideo = resolveExerciseVideoTip(ex);
                        const isVideoFocused =
                          activeVideoTipExercise.exerciseName === ex.exerciseName;

                        return (
                          <div
                            key={ex.id || idx}
                            className={`p-2.5 rounded-lg border transition-colors flex flex-col justify-between gap-2 ${
                              isVideoFocused
                                ? 'bg-emerald-50/50 border-emerald-300'
                                : 'bg-slate-50 border-slate-200/80 hover:bg-slate-100/80'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectExerciseRowForSingleLogger(ex, template.name)
                              }
                              className="text-left w-full flex items-center justify-between gap-2 cursor-pointer"
                              title="Click to load this exercise into the single-exercise fields"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 truncate">
                                  {idx + 1}.{' '}
                                  {(ex.notes || '').startsWith('Custom Exercise:')
                                    ? (ex.notes || '')
                                        .split(' · ')[0]
                                        .slice('Custom Exercise:'.length)
                                        .trim()
                                    : ex.exerciseName}
                                </div>
                                <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                                  {ex.sets} sets × {ex.reps} reps @ {ex.weightKg} kg
                                </div>
                              </div>
                              <span className="text-[11px] font-mono font-semibold text-emerald-700 tabular-nums shrink-0">
                                {exVol.toLocaleString()} kg
                              </span>
                            </button>

                            <div className="pt-1.5 border-t border-slate-200/70 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => handleSelectExerciseForVideoTip(ex, true)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer"
                              >
                                <Video className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span>Trainer Video Tip</span>
                              </button>

                              {resolvedVideo.videoUrl && (
                                <a
                                  href={resolvedVideo.videoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500 hover:text-slate-900"
                                  title="Open trainer form video link in new tab"
                                >
                                  <span>Form Clip</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT 6 COLUMNS: Daily Exercise Logger (Loaded Template Session + Single Exercise Logger) */}
        <div className="lg:col-span-6 border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/70 space-y-5">
          {/* Top Header of the Daily Exercise Logger */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                <Dumbbell className="w-3.5 h-3.5" />
                <span>Fitness Hub · Daily Exercise Logger</span>
              </div>
              <h4 className="text-base font-bold text-slate-900 mt-0.5">
                Active Loaded Template: {loadedTemplateTitle}
              </h4>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="hub-daily-logger-date" className="text-xs font-medium text-slate-600">
                Date:
              </label>
              <UkDateInput
                id="hub-daily-logger-date"
                value={loggerDateIso}
                onChange={(e) => setLoggerDateIso(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* PART A: Staged Multi-Exercise Queue (Populated with 1 Click from Any Template) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Loaded Template Exercises ({stagedLoggerExercises.length})
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {stagedTotalSets} total sets · {stagedTotalVolumeKg.toLocaleString()} kg combined
                  volume
                </div>
              </div>

              <div className="flex items-center gap-2">
                {stagedLoggerExercises.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStagedLoggerExercises([]);
                      setActiveLoadedTemplateId('none');
                      setLoadedTemplateTitle('Cleared Set');
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-rose-600 bg-slate-100 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                  >
                    Clear List
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openTemplateBuilderFromStaged()}
                  className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1"
                >
                  <BookmarkPlus className="w-3 h-3" />
                  <span>Save as Template</span>
                </button>
              </div>
            </div>

            {stagedLoggerExercises.length === 0 ? (
              <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-center text-xs text-slate-600">
                No exercises currently staged. Click{' '}
                <strong className="text-slate-900">Load into Daily Logger</strong> on any template
                on the left, or use <strong className="text-slate-900">+ Add to Set</strong> below
                to build a new routine.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {stagedLoggerExercises.map((row, idx) => {
                  const rowVolume =
                    Math.max(1, row.sets) * Math.max(1, row.reps) * Math.max(0, row.weightKg);
                  const isRowLogged = Boolean(loggedRowIds[row.id]);
                  const resolvedVideo = resolveExerciseVideoTip(row);
                  const isEditingThisRowVideo = inlineEditingStagedVideoRowId === row.id;

                  return (
                    <div
                      key={row.id}
                      className={`p-3 rounded-lg border transition-colors ${
                        isRowLogged
                          ? 'bg-emerald-50/60 border-emerald-300'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectExerciseRowForSingleLogger(row, loadedTemplateTitle)
                          }
                          className="text-xs font-bold text-slate-900 hover:text-rose-600 text-left cursor-pointer"
                        >
                          {idx + 1}. {row.exerciseName}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSelectExerciseForVideoTip(row, true)}
                            className="px-2 py-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors cursor-pointer inline-flex items-center gap-1"
                            title="View or edit Trainer Video Tip for this exercise"
                          >
                            <Video className="w-3 h-3 text-emerald-700" />
                            <span>Video Tip</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setInlineEditingStagedVideoRowId((prev) =>
                                prev === row.id ? null : row.id
                              )
                            }
                            className="px-2 py-1 text-[10px] font-medium text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded transition-colors cursor-pointer inline-flex items-center gap-1"
                            title="Attach or edit trainer video link for this exercise"
                          >
                            <Link2 className="w-3 h-3" />
                            <span>{isEditingThisRowVideo ? 'Done' : 'Link'}</span>
                          </button>

                          <span className="text-[11px] font-mono font-bold text-emerald-700 tabular-nums">
                            {rowVolume.toLocaleString()} kg
                          </span>
                          <button
                            type="button"
                            disabled={isLoggingExercise || isLoggingAllStaged}
                            onClick={() => handleLogSingleStagedRow(row)}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 ${
                              isRowLogged
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-900 text-white hover:bg-slate-800'
                            }`}
                          >
                            {isRowLogged ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Logged</span>
                              </>
                            ) : (
                              <span>Log Set</span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveStagedExerciseRow(row.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label={`Remove ${row.exerciseName} from staged set`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Editable Sets, Reps, Weight Kg */}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded border border-slate-200">
                          <span className="text-[10px] font-mono uppercase text-slate-500">
                            Sets:
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={row.sets}
                            onChange={(e) =>
                              handleUpdateStagedExerciseRow(row.id, {
                                sets: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-full text-xs font-mono font-bold text-slate-900 focus:outline-none tabular-nums"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded border border-slate-200">
                          <span className="text-[10px] font-mono uppercase text-slate-500">
                            Reps:
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={row.reps}
                            onChange={(e) =>
                              handleUpdateStagedExerciseRow(row.id, {
                                reps: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-full text-xs font-mono font-bold text-slate-900 focus:outline-none tabular-nums"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded border border-slate-200">
                          <span className="text-[10px] font-mono uppercase text-slate-500">
                            Kg:
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            value={row.weightKg}
                            onChange={(e) =>
                              handleUpdateStagedExerciseRow(row.id, {
                                weightKg: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full text-xs font-mono font-bold text-slate-900 focus:outline-none tabular-nums"
                          />
                        </div>
                      </div>

                      {/* Inline Trainer Video Tip Link Editor or Form Cue Preview */}
                      {isEditingThisRowVideo ? (
                        <div className="mt-2 pt-2 border-t border-slate-200 space-y-1.5">
                          <label className="block text-[10px] font-semibold text-emerald-800">
                            Attach Trainer Video Tip URL for {row.exerciseName}:
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="url"
                              value={row.trainerVideoUrl ?? resolvedVideo.videoUrl}
                              onChange={(e) =>
                                handleUpdateStagedExerciseRow(row.id, {
                                  trainerVideoUrl: e.target.value,
                                })
                              }
                              placeholder="https://www.youtube.com/watch?v=..."
                              className="w-full px-2.5 py-1 text-[11px] font-mono bg-white border border-emerald-300 rounded focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setInlineEditingStagedVideoRowId(null);
                                handleSelectExerciseForVideoTip(row, false);
                                showTransientFeedback(
                                  'saved',
                                  `Updated Trainer Video Tip link for ${row.exerciseName}.`
                                );
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded cursor-pointer shrink-0"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 pt-1.5 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px] text-slate-600">
                          <span className="truncate">
                            <strong className="text-slate-800">Form Tip:</strong>{' '}
                            {resolvedVideo.formCue}
                          </span>
                          {resolvedVideo.videoUrl && (
                            <a
                              href={resolvedVideo.videoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-700 hover:underline font-mono text-[10px] shrink-0 inline-flex items-center gap-0.5"
                            >
                              <span>Watch</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* One-Click Log All Loaded Exercises Button */}
            {stagedLoggerExercises.length > 0 && onLogSingleExercise && (
              <button
                type="button"
                disabled={isLoggingAllStaged || isLoggingExercise}
                onClick={handleLogEntireLoadedTemplate}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {isLoggingAllStaged
                    ? 'Logging All Loaded Exercises...'
                    : `Log All ${stagedLoggerExercises.length} Loaded Exercises (${stagedTotalVolumeKg.toLocaleString()} kg Total Volume)`}
                </span>
              </button>
            )}
          </div>

          {/* PART B: Single Exercise Daily Logger & Set Builder */}
          <form
            onSubmit={handleSubmitSingleExerciseLog}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">
                Single Exercise Daily Logger &amp; Template Builder
              </div>
              <span className="text-xs font-mono text-emerald-700 font-semibold tabular-nums">
                Volume: {Math.max(1, loggerSets)} × {Math.max(1, loggerReps)} ×{' '}
                {Math.max(0, loggerWeightKg)} kg ={' '}
                {(
                  Math.max(1, loggerSets) *
                  Math.max(1, loggerReps) *
                  Math.max(0, loggerWeightKg)
                ).toLocaleString()}{' '}
                kg
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Common Exercise
                </label>
                <select
                  value={loggerExerciseName}
                  onChange={(e) => {
                    const nextEx = e.target.value as CommonExerciseName;
                    setLoggerExerciseName(nextEx);
                    setLoggerTrainerVideoUrl(
                      videoOverrides[nextEx]?.trainerVideoUrl ||
                        DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[nextEx].videoUrl
                    );
                  }}
                  className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {COMMON_EXERCISES.map((ex) => (
                    <option key={ex} value={ex}>
                      {ex}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Sets</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={loggerSets}
                  onChange={(e) => setLoggerSets(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Reps</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={loggerReps}
                  onChange={(e) => setLoggerReps(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Weight (kg)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  required
                  value={loggerWeightKg}
                  onChange={(e) => setLoggerWeightKg(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-1">
                  Session Note
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX}
                  value={loggerNotes}
                  onChange={(e) => setLoggerNotes(e.target.value)}
                  placeholder="Session note (e.g., RPE 8, paused reps)"
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-emerald-700 mb-1">
                  Trainer Video Tip Link (Attached to Template Exercise)
                </label>
                <input
                  type="url"
                  value={loggerTrainerVideoUrl}
                  onChange={(e) => setLoggerTrainerVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddFormExerciseToStagedSet}
                  className="px-3 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Add Exercise to Active Template Set</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    saveExerciseAsWorkoutTemplate({
                      exerciseName: loggerExerciseName,
                      sets: loggerSets,
                      reps: loggerReps,
                      weightKg: loggerWeightKg,
                      notes: loggerNotes,
                    });
                  }}
                  className="px-3 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Save as Template</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isLoggingExercise}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {isLoggingExercise ? 'Logging Exercise...' : 'Log Single Exercise Now'}
                </span>
              </button>
            </div>
          </form>

          {/* Recent Daily Exercise Logs Strip */}
          {recentUserLogs.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-semibold text-slate-800">
                  Recent Logged Exercises in History
                </span>
                <span className="font-mono">{workoutLogs.length} total logs</span>
              </div>
              <div className="divide-y divide-slate-200/60">
                {recentUserLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-1.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="truncate">
                      <span className="font-semibold text-slate-900">{log.exerciseName}</span>
                      <span className="text-slate-400 mx-1" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {log.sets}×{log.reps} @ {log.weightKg}kg
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-emerald-700 tabular-nums shrink-0">
                      {(log.sets * log.reps * log.weightKg).toLocaleString()} kg ({formatDateDdMmYyyy(log.dateIso)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          DEDICATED 'TRAINER VIDEO TIP' SECTION WITHIN WORKOUT TEMPLATES
         ===================================================================== */}
      <div
        id="trainer-video-tip-section"
        className="mt-6 pt-6 border-t border-slate-200"
      >
        <div className="rounded-xl border border-slate-200 bg-slate-900 text-white p-5 sm:p-6">
          {/* Header & Exercise Selector Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-emerald-400 mb-1">
                <Video className="w-3.5 h-3.5" />
                <span>TRAINER VIDEO TIP · TECHNIQUE &amp; FORM VERIFICATION</span>
                <span aria-hidden="true">·</span>
                <span>{activeResolvedVideoTip.durationLabel}</span>
              </div>
              <h4 className="text-lg sm:text-xl font-bold text-white">
                Trainer Video Tip: {activeVideoTipExercise.exerciseName}
              </h4>
              <p className="text-xs text-slate-300 mt-0.5 max-w-3xl">
                Select any exercise in your active workout template below to watch Coach
                Collett&apos;s form breakdown or attach a custom short video link from your trainer
                to keep your lifting technique dialed in.
              </p>
            </div>

            {/* Quick Selector Tabs for Exercises in Active Template */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(stagedLoggerExercises.length > 0
                ? stagedLoggerExercises
                : DEFAULT_STUDIO_WORKOUT_TEMPLATES[0].exercises
              ).map((ex, i) => {
                const isSelected =
                  activeVideoTipExercise.id === ex.id ||
                  activeVideoTipExercise.exerciseName === ex.exerciseName;
                return (
                  <button
                    key={ex.id || i}
                    type="button"
                    onClick={() => handleSelectExerciseForVideoTip(ex, false)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-emerald-500 text-slate-950 shadow-xs'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    <Video className="w-3 h-3" />
                    <span>
                      {i + 1}. {ex.exerciseName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 12-Column Split: Left 7 Cols = Form Checkpoints & Attach Video Link Form | Right 5 Cols = Video Player Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-5 items-start">
            {/* Left 7 Cols: Coach Form Cues + Attach / Update Trainer Video Link */}
            <div className="lg:col-span-7 space-y-4">
              {/* Primary Coaching Cue */}
              <div className="p-4 rounded-xl bg-slate-800/90 border border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                    Primary Trainer Form Cue ({activeVideoTipExercise.sets} Sets ×{' '}
                    {activeVideoTipExercise.reps} Reps @ {activeVideoTipExercise.weightKg} kg)
                  </span>
                  {activeResolvedVideoTip.videoUrl && (
                    <a
                      href={activeResolvedVideoTip.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                    >
                      <span>Open Trainer Video Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <p className="text-sm font-medium text-white leading-relaxed">
                  &ldquo;{activeResolvedVideoTip.formCue}&rdquo;
                </p>

                {/* 3 Biomechanical Checkpoints */}
                <div className="pt-2 border-t border-slate-700/80 space-y-1.5">
                  <div className="text-[11px] font-mono uppercase text-slate-400">
                    3-Point Form Checklist Before Logging Your Set:
                  </div>
                  {activeResolvedVideoTip.checkpoints.map((cp, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 text-xs text-slate-200 leading-relaxed"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{cp}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Attach / Edit Short Video Link Form */}
              <form
                onSubmit={handleSaveTrainerVideoTipForExercise}
                className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/80 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      Attach or Update Trainer Video Link for {activeVideoTipExercise.exerciseName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const def =
                        DEFAULT_TRAINER_VIDEO_TIPS_BY_EXERCISE[activeVideoTipExercise.exerciseName];
                      setEditingVideoUrlInput(def.videoUrl);
                      setEditingFormCueInput(def.formCue);
                    }}
                    className="text-[11px] font-mono text-emerald-400 hover:underline cursor-pointer"
                  >
                    Reset to Coach Collett Default Clip
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-7">
                    <label
                      htmlFor="trainer-video-tip-url-input"
                      className="block text-[11px] font-mono text-slate-300 mb-1"
                    >
                      Short Video Link (YouTube, Shorts, Vimeo, Loom, or .mp4)
                    </label>
                    <input
                      id="trainer-video-tip-url-input"
                      type="url"
                      required
                      value={editingVideoUrlInput}
                      onChange={(e) => setEditingVideoUrlInput(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="w-full px-3 py-2 text-xs font-mono bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label
                      htmlFor="trainer-video-tip-cue-input"
                      className="block text-[11px] font-mono text-slate-300 mb-1"
                    >
                      Trainer Form Note / Cue
                    </label>
                    <input
                      id="trainer-video-tip-cue-input"
                      type="text"
                      maxLength={180}
                      value={editingFormCueInput}
                      onChange={(e) => setEditingFormCueInput(e.target.value)}
                      placeholder="e.g., 3s eccentric, neutral spine..."
                      className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-400">
                    Saved automatically to this exercise across your Workout Templates
                  </span>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-500 hover:bg-emerald-400 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Trainer Video Tip to Exercise</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Right 5 Cols: Embedded Video Player / Interactive Trainer Clip Card */}
            <div className="lg:col-span-5">
              <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">
                    {activeVideoTipExercise.exerciseName} — Form Guide
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {(parsedEmbed.type === 'youtube' ||
                      parsedEmbed.type === 'vimeo' ||
                      parsedEmbed.type === 'direct_video') && (
                      <button
                        type="button"
                        onClick={() => setShowEmbedPlayer((prev) => !prev)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/30 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Play className="w-3 h-3" />
                        <span>{showEmbedPlayer ? 'Hide Player' : 'Play Inline'}</span>
                      </button>
                    )}
                    {activeResolvedVideoTip.videoUrl && (
                      <a
                        href={activeResolvedVideoTip.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-slate-800 text-slate-200 hover:bg-slate-700 inline-flex items-center gap-1"
                      >
                        <span>Watch Clip</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {showEmbedPlayer &&
                parsedEmbed.embedUrl &&
                (parsedEmbed.type === 'youtube' || parsedEmbed.type === 'vimeo') ? (
                  <div className="aspect-video w-full bg-black">
                    <iframe
                      src={parsedEmbed.embedUrl}
                      title={`Trainer Video Tip: ${activeVideoTipExercise.exerciseName}`}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : showEmbedPlayer &&
                  parsedEmbed.embedUrl &&
                  parsedEmbed.type === 'direct_video' ? (
                  <div className="aspect-video w-full bg-black">
                    <video
                      src={parsedEmbed.embedUrl}
                      controls
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono text-emerald-400">
                        COACH COLLETT STUDIO FORM DEMONSTRATION
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {activeResolvedVideoTip.durationLabel}
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col items-center text-center space-y-3">
                      <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                        <Play className="w-5 h-5 fill-current" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white">
                          {activeVideoTipExercise.exerciseName}
                        </div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5 break-all">
                          {activeResolvedVideoTip.videoUrl}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {(parsedEmbed.type === 'youtube' ||
                          parsedEmbed.type === 'vimeo' ||
                          parsedEmbed.type === 'direct_video') && (
                          <button
                            type="button"
                            onClick={() => setShowEmbedPlayer(true)}
                            className="px-3.5 py-2 text-xs font-semibold text-slate-950 bg-emerald-500 hover:bg-emerald-400 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Play Video Tip Inline</span>
                          </button>
                        )}
                        <a
                          href={activeResolvedVideoTip.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1.5"
                        >
                          <span>Open Trainer Video in New Tab</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
