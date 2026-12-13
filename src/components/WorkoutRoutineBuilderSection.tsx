import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Dumbbell,
  Layers,
  Loader2,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_CONSTRAINTS,
  CommonExerciseName,
  MemberGoal,
  WorkoutLog,
  WorkoutTemplate,
  WorkoutTemplateFocusCategory,
} from '../types';
import { COMMON_EXERCISES, formatLocalIsoDate } from '../data/seedData';
import { ALL_MUSCLE_FOCUS_CATEGORIES } from '../data/muscleGroupExercises';
import {
  readAllSavedWorkoutTemplates,
  saveExerciseAsWorkoutTemplate,
  saveMultiExerciseWorkoutRoutine,
  WORKOUT_TEMPLATES_STORAGE_KEY,
} from './WorkoutTemplatesPanel';
import { loadClientGoalMacroProfile } from '../utils/clientGoalMacroProfile';
import {
  loadWorkoutMasterConfig,
  WORKOUT_MASTER_UPDATED_EVENT,
  WorkoutMasterConfig,
} from '../utils/workoutMasterConfig';
import { formatDateDdMmYyyy } from '../utils/dateFormat';
import { UkDateInput } from './UkDateInput';

export interface RoutineExerciseRow {
  id: string;
  exerciseName: CommonExerciseName;
  variationLabel: string;
  sets: number;
  reps: number;
  weightKg: number;
  restSeconds: number;
  notes: string;
  weeklyWeightIncreaseKg?: number;
  weekProgression?: {
    week1Kg: number;
    week2Kg: number;
    week3Kg: number;
    week4Kg: number;
  };
}

export interface PresetWorkoutSplitOption {
  id: string;
  label: string;
  shortTag: string;
  defaultGoal: string;
  focusCategory: WorkoutTemplateFocusCategory;
  description: string;
  defaultExercises: Omit<RoutineExerciseRow, 'id'>[];
}

export const PRESET_WORKOUT_GOAL_SPLITS: PresetWorkoutSplitOption[] = [
  {
    id: 'chest_and_arms',
    label: 'Chest & Arms',
    shortTag: 'Upper Hypertrophy & Pump',
    defaultGoal: 'Build Muscle & Hypertrophy',
    focusCategory: 'Strength Training',
    description:
      'Targeted chest pressing paired with bicep peak chin-ups/curls and close-grip tricep lockouts.',
    defaultExercises: [
      {
        exerciseName: 'Barbell Bench Press',
        variationLabel: 'Flat Barbell Bench Press (Primary Chest Compound)',
        sets: 4,
        reps: 8,
        weightKg: 75,
        restSeconds: 90,
        notes: 'Chest & Arms · Flat paused press on lower sternum · Explosive drive',
      },
      {
        exerciseName: 'Overhead Barbell Press',
        variationLabel: 'Incline Upper-Chest & Anterior Delt Press',
        sets: 4,
        reps: 10,
        weightKg: 47,
        restSeconds: 90,
        notes: 'Chest & Arms · Upper pectoral & anterior deltoid hypertrophy focus',
      },
      {
        exerciseName: 'Weighted Pull-Ups',
        variationLabel: 'Underhand Close-Grip Chin-Ups & EZ-Bar Bicep Curl Superset',
        sets: 4,
        reps: 10,
        weightKg: 15,
        restSeconds: 75,
        notes: 'Chest & Arms · Supinated bicep peak squeeze + controlled 3s eccentric',
      },
      {
        exerciseName: 'Barbell Bench Press',
        variationLabel: 'Close-Grip Bench Press & Tricep Rope Pushdown Finisher',
        sets: 4,
        reps: 12,
        weightKg: 60,
        restSeconds: 60,
        notes: 'Chest & Arms · Elbows tucked for lateral & long-head tricep overload',
      },
    ],
  },
  {
    id: 'back_and_shoulders',
    label: 'Back & Shoulders',
    shortTag: 'V-Taper & Overhead Power',
    defaultGoal: 'Build Muscle & Hypertrophy',
    focusCategory: 'Strength Training',
    description:
      'Vertical pulling, strict overhead pressing, posterior hinge rows, and upper-trap carries.',
    defaultExercises: [
      {
        exerciseName: 'Weighted Pull-Ups',
        variationLabel: 'Wide-Grip Weighted Pull-Ups (Lat Width)',
        sets: 4,
        reps: 8,
        weightKg: 15,
        restSeconds: 90,
        notes: 'Back & Shoulders · Full dead hang to chest-to-bar pull',
      },
      {
        exerciseName: 'Overhead Barbell Press',
        variationLabel: 'Strict Standing Overhead Barbell Press',
        sets: 4,
        reps: 8,
        weightKg: 50,
        restSeconds: 90,
        notes: 'Back & Shoulders · Braced core & glutes · Stacked overhead lockout',
      },
      {
        exerciseName: 'Romanian Deadlift (RDL)',
        variationLabel: 'Bent-Over Barbell Row & Posterior Hinge Complex',
        sets: 4,
        reps: 10,
        weightKg: 80,
        restSeconds: 90,
        notes: 'Back & Shoulders · Upper-back rhomboid retraction & lats thickness',
      },
      {
        exerciseName: 'Trap-Bar Deadlift',
        variationLabel: 'Heavy Trap-Bar Shrug & Farmer Carry Finisher',
        sets: 3,
        reps: 10,
        weightKg: 115,
        restSeconds: 90,
        notes: 'Back & Shoulders · 2-second top trap squeeze & grip endurance',
      },
    ],
  },
  {
    id: 'legs_and_glutes',
    label: 'Legs & Glutes',
    shortTag: 'Lower Body & Posterior Chain',
    defaultGoal: 'Build Muscle & Hypertrophy',
    focusCategory: 'Strength Training',
    description:
      'Complete quad, hamstring, and glute development with squats, RDLs, hip thrusts, and split squats.',
    defaultExercises: [
      {
        exerciseName: 'Barbell Back Squat',
        variationLabel: 'High-Bar Barbell Back Squat (Quad & Glute Drive)',
        sets: 4,
        reps: 8,
        weightKg: 95,
        restSeconds: 120,
        notes: 'Legs & Glutes · 3-second eccentric below parallel',
      },
      {
        exerciseName: 'Romanian Deadlift (RDL)',
        variationLabel: 'Barbell Romanian Deadlift (Hamstring Stretch)',
        sets: 4,
        reps: 10,
        weightKg: 85,
        restSeconds: 90,
        notes: 'Legs & Glutes · Shave bar along thighs · Neutral spine hinge',
      },
      {
        exerciseName: 'Barbell Hip Thrust',
        variationLabel: 'Paused Barbell Hip Thrust (Glute Max Lockout)',
        sets: 4,
        reps: 12,
        weightKg: 105,
        restSeconds: 75,
        notes: 'Legs & Glutes · 2-second isometric glute squeeze at top',
      },
      {
        exerciseName: 'Dumbbell Bulgarian Split Squat',
        variationLabel: 'Rear-Foot Elevated Bulgarian Split Squat',
        sets: 3,
        reps: 10,
        weightKg: 24,
        restSeconds: 75,
        notes: 'Legs & Glutes · Unilateral stability & deep glute/quad drive',
      },
    ],
  },
  {
    id: 'full_body_strength',
    label: 'Full-Body Strength',
    shortTag: '5×5 Compound Power',
    defaultGoal: 'Maximal Strength & Power',
    focusCategory: 'Strength Training',
    description:
      'Heavy multi-joint barbell compounds targeting total-body force production and progressive overload.',
    defaultExercises: [
      {
        exerciseName: 'Trap-Bar Deadlift',
        variationLabel: 'Heavy Trap-Bar Deadlift (Primary Hinge)',
        sets: 5,
        reps: 5,
        weightKg: 130,
        restSeconds: 150,
        notes: 'Full-Body Strength · Brace lats & drive floor away @ RPE 8.5',
      },
      {
        exerciseName: 'Barbell Bench Press',
        variationLabel: 'Competition Paused Barbell Bench Press',
        sets: 5,
        reps: 5,
        weightKg: 82,
        restSeconds: 120,
        notes: 'Full-Body Strength · Crisp 1s pause on chest · Leg drive',
      },
      {
        exerciseName: 'Barbell Back Squat',
        variationLabel: 'Barbell Back Squat (Primary Squat)',
        sets: 4,
        reps: 6,
        weightKg: 102,
        restSeconds: 120,
        notes: 'Full-Body Strength · Full depth below parallel',
      },
      {
        exerciseName: 'Weighted Pull-Ups',
        variationLabel: 'Weighted Pull-Ups (Upper Back & Arm Strength)',
        sets: 4,
        reps: 6,
        weightKg: 17,
        restSeconds: 90,
        notes: 'Full-Body Strength · Controlled lowering to full elbow extension',
      },
    ],
  },
  {
    id: 'fat_loss_metabolic',
    label: 'Fat-Loss & Core Circuit',
    shortTag: 'High Calorie Burn & Toning',
    defaultGoal: 'Lose Body Fat & Toning',
    focusCategory: 'Weight Loss & Nutrition',
    description:
      'High-density compound stations with short rest periods to maximise caloric burn while retaining lean muscle.',
    defaultExercises: [
      {
        exerciseName: 'Trap-Bar Deadlift',
        variationLabel: 'Dynamic Trap-Bar Deadlift Station',
        sets: 4,
        reps: 12,
        weightKg: 95,
        restSeconds: 60,
        notes: 'Fat-Loss Circuit · High metabolic output compound hinge',
      },
      {
        exerciseName: 'Kettlebell Front Rack Squat',
        variationLabel: 'Double Kettlebell Front Rack Squat to Press',
        sets: 4,
        reps: 12,
        weightKg: 32,
        restSeconds: 45,
        notes: 'Fat-Loss Circuit · Anterior core brace & full-body conditioning',
      },
      {
        exerciseName: 'Dumbbell Bulgarian Split Squat',
        variationLabel: 'Alternating Split Squat Lunge Block',
        sets: 3,
        reps: 12,
        weightKg: 20,
        restSeconds: 45,
        notes: 'Fat-Loss Circuit · Continuous tension · Minimal transition rest',
      },
      {
        exerciseName: '5K Tempo Treadmill / Track Run',
        variationLabel: 'Threshold Run / Conditioning Intervals',
        sets: 1,
        reps: 5,
        weightKg: 75,
        restSeconds: 60,
        notes: 'Fat-Loss Circuit · 5×1km Zone 4 threshold intervals',
      },
    ],
  },
  {
    id: 'hyrox_engine',
    label: 'Hyrox & Conditioning',
    shortTag: 'Run + Functional Stations',
    defaultGoal: 'Endurance & Conditioning',
    focusCategory: 'Running Club',
    description:
      'Compromised running intervals paired with heavy sled/kettlebell front-rack and lunging stamina.',
    defaultExercises: [
      {
        exerciseName: '5K Tempo Treadmill / Track Run',
        variationLabel: '1km Compromised Run + SkiErg Pace Block',
        sets: 1,
        reps: 5,
        weightKg: 75,
        restSeconds: 45,
        notes: 'Hyrox Engine · 5×1km race pace intervals between functional stations',
      },
      {
        exerciseName: 'Kettlebell Front Rack Squat',
        variationLabel: 'Heavy Kettlebell Thruster & Wall-Ball Prep',
        sets: 4,
        reps: 15,
        weightKg: 28,
        restSeconds: 45,
        notes: 'Hyrox Engine · Rhythmic breathing at top lockout',
      },
      {
        exerciseName: 'Dumbbell Bulgarian Split Squat',
        variationLabel: 'Sandbag / Dumbbell Walking Lunge Volume Block',
        sets: 4,
        reps: 15,
        weightKg: 20,
        restSeconds: 45,
        notes: 'Hyrox Engine · Postural endurance under leg fatigue',
      },
      {
        exerciseName: 'Trap-Bar Deadlift',
        variationLabel: 'Heavy Farmer Carry & Sled Pull Simulation',
        sets: 4,
        reps: 12,
        weightKg: 105,
        restSeconds: 60,
        notes: 'Hyrox Engine · Posterior chain & grip stamina under fatigue',
      },
    ],
  },
];

interface WorkoutRoutineBuilderSectionProps {
  currentUserId?: string | null;
  workoutLogs: WorkoutLog[];
  selectedDateIso: string;
  onChangeDateIso?: (nextDateIso: string) => void;
  onLogExercise: (entry: {
    exerciseName: CommonExerciseName;
    dateIso: string;
    sets: number;
    reps: number;
    weightKg: number;
    notes: string;
  }) => void | Promise<void>;
  onDeleteExercise?: (workoutId: string) => void;
}

export const WorkoutRoutineBuilderSection: React.FC<WorkoutRoutineBuilderSectionProps> = ({
  currentUserId,
  workoutLogs,
  selectedDateIso,
  onChangeDateIso,
  onLogExercise,
  onDeleteExercise,
}) => {
  const savedProfile = useMemo(() => loadClientGoalMacroProfile(), []);

  // Saved Workout Templates / Routines synced with Fitness Tracker
  const [savedWorkoutTemplates, setSavedWorkoutTemplates] = useState<WorkoutTemplate[]>(() =>
    readAllSavedWorkoutTemplates()
  );

  useEffect(() => {
    const syncTemplates = () => {
      setSavedWorkoutTemplates(readAllSavedWorkoutTemplates());
    };
    window.addEventListener('collett-workout-templates-updated', syncTemplates);
    window.addEventListener('collett-external-workout-template-saved', syncTemplates);
    window.addEventListener('storage', syncTemplates);
    return () => {
      window.removeEventListener('collett-workout-templates-updated', syncTemplates);
      window.removeEventListener('collett-external-workout-template-saved', syncTemplates);
      window.removeEventListener('storage', syncTemplates);
    };
  }, []);

  // Workout Master Config & Active Preset Split / AI Calculator Parameters
  const [workoutMasterConfig, setWorkoutMasterConfig] = useState<WorkoutMasterConfig>(() =>
    loadWorkoutMasterConfig()
  );
  useEffect(() => {
    const syncMaster = () => setWorkoutMasterConfig(loadWorkoutMasterConfig());
    window.addEventListener(WORKOUT_MASTER_UPDATED_EVENT, syncMaster);
    window.addEventListener('storage', syncMaster);
    return () => {
      window.removeEventListener(WORKOUT_MASTER_UPDATED_EVENT, syncMaster);
      window.removeEventListener('storage', syncMaster);
    };
  }, []);

  const [selectedPresetId, setSelectedPresetId] = useState<string>('chest_and_arms');
  const [selectedWorkoutGoal, setSelectedWorkoutGoal] = useState<string>(() => {
    if (savedProfile?.primaryGoal === 'lose_weight') return 'Lose Body Fat & Toning';
    if (savedProfile?.primaryGoal === 'athletic_endurance') return 'Endurance & Conditioning';
    return 'Build Muscle & Hypertrophy';
  });
  const [selectedMultiGoals, setSelectedMultiGoals] = useState<string[]>(() => {
    const mapGoalLabel = (g?: string) => {
      if (g === 'lose_weight' || g === 'Weight Loss & Nutrition') return 'Lose Body Fat & Toning';
      if (g === 'athletic_endurance' || g === 'Running Club') return 'Endurance & Conditioning';
      if (g === 'build_muscle' || g === 'Strength Training') return 'Build Muscle & Hypertrophy';
      return 'Build Muscle & Hypertrophy';
    };
    const arr = (savedProfile?.selectedGoals || []).map(mapGoalLabel);
    const unique = Array.from(new Set(arr.filter(Boolean)));
    return unique.length > 0 ? unique : [mapGoalLabel(savedProfile?.primaryGoal)];
  });
  const [experienceLevel, setExperienceLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>(
    'Intermediate'
  );
  const [lifterBodyweightKg, setLifterBodyweightKg] = useState<number>(
    () => savedProfile?.currentWeightKg || 78
  );
  const [lifterSex, setLifterSex] = useState<'Male' | 'Female' | 'Prefer not to say'>(() =>
    savedProfile?.sex === 'female' ? 'Female' : savedProfile?.sex === 'male' ? 'Male' : 'Male'
  );
  const [lifterHeightCm, setLifterHeightCm] = useState<number>(
    () => savedProfile?.heightCm || 175
  );
  const [trainingDaysPerWeek, setTrainingDaysPerWeek] = useState<number>(
    () => savedProfile?.weeklyWorkoutTarget || 3
  );
  const [aiCustomPrompt, setAiCustomPrompt] = useState<string>('');
  const [isCalculatingAi, setIsCalculatingAi] = useState<boolean>(false);
  const [aiCoachSummary, setAiCoachSummary] = useState<string>(
    'Selected "Chest & Arms" preset routine. Click "AI Calculate Sets, Reps & Weights" anytime to tailor loads and rep ranges to your bodyweight, experience level, and training goal.'
  );
  const [usedLiveAiBadge, setUsedLiveAiBadge] = useState<boolean>(false);

  // Active Multi-Exercise Routine Set State
  const [routineName, setRoutineName] = useState<string>(
    'Chest & Arms — Build Muscle & Hypertrophy'
  );
  const [routineFocusCategory, setRoutineFocusCategory] =
    useState<WorkoutTemplateFocusCategory>('Strength Training');
  const [routineExercises, setRoutineExercises] = useState<RoutineExerciseRow[]>(() =>
    PRESET_WORKOUT_GOAL_SPLITS[0].defaultExercises.map((ex, idx) => ({
      ...ex,
      id: `routine_init_${idx}`,
    }))
  );
  const [activeLoadedTemplateId, setActiveLoadedTemplateId] = useState<string>('');

  // Single Exercise Logger State (preserved from Fitness Tracker page)
  const [workoutDateIso, setWorkoutDateIso] = useState<string>(
    () => selectedDateIso || formatLocalIsoDate(new Date())
  );
  const [workoutExercise, setWorkoutExercise] =
    useState<CommonExerciseName>('Barbell Bench Press');
  const [workoutVariationNote, setWorkoutVariationNote] = useState<string>(
    'Flat Barbell Bench Press (Primary Chest Compound)'
  );
  const [workoutSets, setWorkoutSets] = useState<string>('4');
  const [workoutReps, setWorkoutReps] = useState<string>('8');
  const [workoutWeightKg, setWorkoutWeightKg] = useState<string>('75');
  const [workoutNotes, setWorkoutNotes] = useState<string>(
    'Chest & Arms · Flat paused press on lower sternum · Explosive drive'
  );

  // Feedback & Logging States
  const [isLoggingRoutine, setIsLoggingRoutine] = useState<boolean>(false);
  const [isLoggingSingle, setIsLoggingSingle] = useState<boolean>(false);
  const [loggedRowIds, setLoggedRowIds] = useState<Record<string, boolean>>({});
  const [statusNotice, setStatusNotice] = useState<{
    type: 'saved' | 'logged' | 'ai';
    message: string;
  } | null>(null);
  const [selectedWorkoutLogIds, setSelectedWorkoutLogIds] = useState<string[]>([]);

  useEffect(() => {
    if (selectedDateIso) {
      setWorkoutDateIso(selectedDateIso);
    }
  }, [selectedDateIso]);

  const handleDateChange = (nextDate: string) => {
    setWorkoutDateIso(nextDate);
    onChangeDateIso?.(nextDate);
  };

  // Calculate total routine volume & sets
  const routineStats = useMemo(() => {
    const totalSets = routineExercises.reduce((sum, ex) => sum + (Number(ex.sets) || 0), 0);
    const totalReps = routineExercises.reduce(
      (sum, ex) => sum + (Number(ex.sets) || 0) * (Number(ex.reps) || 0),
      0
    );
    const totalVolumeKg = routineExercises.reduce(
      (sum, ex) =>
        sum +
        Math.max(1, Number(ex.sets) || 1) *
          Math.max(1, Number(ex.reps) || 1) *
          Math.max(0, Number(ex.weightKg) || 0),
      0
    );
    return { totalSets, totalReps, totalVolumeKg };
  }, [routineExercises]);

  const singleExerciseLiveVolumeKg = useMemo(() => {
    const s = Math.max(1, parseInt(workoutSets || '0', 10) || 0);
    const r = Math.max(1, parseInt(workoutReps || '0', 10) || 0);
    const w = Math.max(0, Math.round(parseFloat(workoutWeightKg || '0') || 0));
    return s * r * w;
  }, [workoutSets, workoutReps, workoutWeightKg]);

  // Call Server AI Endpoint to calculate sets, reps, weights, and coaching notes
  const runAiWorkoutCalculation = async (options?: {
    overridePresetId?: string;
    overridePresetLabel?: string;
    overrideGoal?: string;
    overrideSelectedGoals?: string[];
    overrideLevel?: 'Beginner' | 'Intermediate' | 'Advanced';
    overrideSex?: 'Male' | 'Female' | 'Prefer not to say';
    overrideHeightCm?: number;
    overrideDays?: number;
    recalculateCurrentSet?: boolean;
  }) => {
    const targetPresetId = options?.overridePresetId || selectedPresetId;
    const presetObj = PRESET_WORKOUT_GOAL_SPLITS.find((p) => p.id === targetPresetId);
    const targetPresetLabel =
      options?.overridePresetLabel || presetObj?.label || routineName || 'Custom Split';
    const targetGoal = options?.overrideGoal || selectedWorkoutGoal;
    const targetGoalsList =
      options?.overrideSelectedGoals && options.overrideSelectedGoals.length > 0
        ? options.overrideSelectedGoals
        : selectedMultiGoals.length > 0
          ? selectedMultiGoals
          : [targetGoal];
    const targetLevel = options?.overrideLevel || experienceLevel;
    const targetSex = options?.overrideSex || lifterSex;
    const targetHeightCm = options?.overrideHeightCm || lifterHeightCm;
    const targetDays = options?.overrideDays || trainingDaysPerWeek;

    setIsCalculatingAi(true);
    try {
      const response = await fetch('/api/workout-routine-ai/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          presetId: options?.recalculateCurrentSet ? 'recalculate_current' : targetPresetId,
          presetLabel: targetPresetLabel,
          workoutGoal: targetGoal,
          selectedGoals: targetGoalsList,
          experienceLevel: targetLevel,
          bodyweightKg: lifterBodyweightKg,
          sex: targetSex,
          heightCm: targetHeightCm,
          age: savedProfile?.age || 32,
          trainingDaysPerWeek: targetDays,
          customPrompt: aiCustomPrompt.trim(),
          currentExercises: routineExercises,
          workoutMasterConfig,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to calculate AI workout routine');
      }

      const data = await response.json();
      if (Array.isArray(data.exercises) && data.exercises.length > 0) {
        const nextRows: RoutineExerciseRow[] = data.exercises.map(
          (ex: Record<string, unknown>, idx: number) => ({
            id: `ai_ex_${Date.now()}_${idx}`,
            exerciseName: (COMMON_EXERCISES.includes(ex.exerciseName as CommonExerciseName)
              ? ex.exerciseName
              : 'Barbell Bench Press') as CommonExerciseName,
            variationLabel: String(ex.variationLabel || ex.exerciseName || 'Working Set'),
            sets: Math.max(1, Math.min(20, Number(ex.sets) || 4)),
            reps: Math.max(1, Math.min(100, Number(ex.reps) || 8)),
            weightKg: Math.max(0, Math.min(500, Math.round(Number(ex.weightKg) || 0))),
            restSeconds: Math.max(30, Math.min(300, Number(ex.restSeconds) || 90)),
            notes: String(ex.notes || ''),
            weeklyWeightIncreaseKg:
              typeof ex.weeklyWeightIncreaseKg === 'number'
                ? ex.weeklyWeightIncreaseKg
                : undefined,
            weekProgression:
              ex.weekProgression && typeof ex.weekProgression === 'object'
                ? (ex.weekProgression as RoutineExerciseRow['weekProgression'])
                : undefined,
          })
        );

        setRoutineExercises(nextRows);
        setLoggedRowIds({});
        if (data.routineName) {
          setRoutineName(String(data.routineName));
        }
        if (data.focusCategory) {
          setRoutineFocusCategory(data.focusCategory);
        }
        if (data.aiCoachSummary) {
          setAiCoachSummary(String(data.aiCoachSummary));
        }
        setUsedLiveAiBadge(Boolean(data.usedLiveAi));

        // Sync first exercise into single logger preview as well
        const first = nextRows[0];
        if (first) {
          setWorkoutExercise(first.exerciseName);
          setWorkoutVariationNote(first.variationLabel);
          setWorkoutSets(String(first.sets));
          setWorkoutReps(String(first.reps));
          setWorkoutWeightKg(String(first.weightKg));
          setWorkoutNotes(first.notes);
        }

        setStatusNotice({
          type: 'ai',
          message: `AI calculated sets, reps & weights for "${data.routineName || targetPresetLabel}" (${nextRows.length} exercises)!`,
        });
      }
    } catch {
      // Fallback local calculation if offline
      if (presetObj) {
        const fallbackRows = presetObj.defaultExercises.map((ex, idx) => ({
          ...ex,
          id: `fallback_ex_${Date.now()}_${idx}`,
        }));
        setRoutineExercises(fallbackRows);
        setRoutineName(`${presetObj.label} — ${targetGoal}`);
      }
    } finally {
      setIsCalculatingAi(false);
    }
  };

  // Select a Preset Workout Split (e.g., Chest & Arms, Legs & Glutes, etc.)
  const handleSelectPresetSplit = (preset: PresetWorkoutSplitOption) => {
    setSelectedPresetId(preset.id);
    setActiveLoadedTemplateId('');
    setRoutineFocusCategory(preset.focusCategory);
    setRoutineName(`${preset.label} — ${selectedWorkoutGoal}`);

    // Immediately populate preset exercises and run AI calculation to scale weights/reps for the user
    const initialRows: RoutineExerciseRow[] = preset.defaultExercises.map((ex, idx) => ({
      ...ex,
      id: `preset_${preset.id}_${Date.now()}_${idx}`,
    }));
    setRoutineExercises(initialRows);
    setLoggedRowIds({});

    if (initialRows[0]) {
      setWorkoutExercise(initialRows[0].exerciseName);
      setWorkoutVariationNote(initialRows[0].variationLabel);
      setWorkoutSets(String(initialRows[0].sets));
      setWorkoutReps(String(initialRows[0].reps));
      setWorkoutWeightKg(String(initialRows[0].weightKg));
      setWorkoutNotes(initialRows[0].notes);
    }

    void runAiWorkoutCalculation({
      overridePresetId: preset.id,
      overridePresetLabel: preset.label,
      overrideGoal: selectedWorkoutGoal,
    });
  };

  // Load a Saved Workout Routine / Template into the Builder
  const handleLoadSavedTemplate = (tpl: WorkoutTemplate) => {
    setActiveLoadedTemplateId(tpl.id);
    setRoutineName(tpl.name);
    setRoutineFocusCategory(tpl.focusCategory);
    const loadedRows: RoutineExerciseRow[] = tpl.exercises.map((ex, idx) => ({
      id: `tpl_row_${tpl.id}_${Date.now()}_${idx}`,
      exerciseName: ex.exerciseName,
      variationLabel: ex.notes?.split('·')[0]?.trim() || ex.exerciseName,
      sets: ex.sets,
      reps: ex.reps,
      weightKg: ex.weightKg,
      restSeconds: 90,
      notes: ex.notes || `Routine: ${tpl.name}`,
    }));
    setRoutineExercises(loadedRows);
    setLoggedRowIds({});

    const firstEx = loadedRows[0];
    if (firstEx) {
      setWorkoutExercise(firstEx.exerciseName);
      setWorkoutVariationNote(firstEx.variationLabel);
      setWorkoutSets(String(firstEx.sets));
      setWorkoutReps(String(firstEx.reps));
      setWorkoutWeightKg(String(firstEx.weightKg));
      setWorkoutNotes(firstEx.notes);
    }

    setStatusNotice({
      type: 'saved',
      message: `Loaded workout routine "${tpl.name}" (${loadedRows.length} exercises) into the builder.`,
    });
  };

  // Delete a custom saved workout routine
  const handleDeleteSavedRoutine = (tplId: string, tplName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(WORKOUT_TEMPLATES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        const nextCustom = parsed.filter((t: WorkoutTemplate) => t.id !== tplId);
        window.localStorage.setItem(WORKOUT_TEMPLATES_STORAGE_KEY, JSON.stringify(nextCustom));
        window.dispatchEvent(new CustomEvent('collett-workout-templates-updated'));
        setSavedWorkoutTemplates(readAllSavedWorkoutTemplates());
        setStatusNotice({
          type: 'saved',
          message: `Deleted saved workout routine "${tplName}".`,
        });
      }
    } catch {
      // ignore storage errors
    }
  };

  // Update a row in the active routine set
  const handleUpdateRoutineRow = (rowId: string, patch: Partial<RoutineExerciseRow>) => {
    setRoutineExercises((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, ...patch } : row))
    );
  };

  // Remove a row from the active routine set
  const handleRemoveRoutineRow = (rowId: string) => {
    setRoutineExercises((prev) => prev.filter((row) => row.id !== rowId));
  };

  // Add a new exercise row to the active routine set
  const handleAddExerciseToRoutine = () => {
    const newRow: RoutineExerciseRow = {
      id: `routine_added_${Date.now()}_${routineExercises.length}`,
      exerciseName: workoutExercise,
      variationLabel: workoutVariationNote.trim() || workoutExercise,
      sets: Math.max(1, Math.min(20, parseInt(workoutSets || '4', 10) || 4)),
      reps: Math.max(1, Math.min(100, parseInt(workoutReps || '8', 10) || 8)),
      weightKg: Math.max(0, Math.min(500, Math.round(parseFloat(workoutWeightKg || '0') || 0))),
      restSeconds: 90,
      notes: workoutNotes.trim() || `${routineName} working sets`,
    };
    setRoutineExercises((prev) => [...prev, newRow]);
    setStatusNotice({
      type: 'saved',
      message: `Added "${newRow.variationLabel}" (${newRow.sets}×${newRow.reps} @ ${newRow.weightKg}kg) to the "${routineName}" routine set.`,
    });
  };

  // Save the entire set of exercises as a named Workout Routine
  const handleSaveSetAsWorkoutRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRoutineName = routineName.trim() || 'Custom Studio Workout Routine';
    const exercisesToSave =
      routineExercises.length > 0
        ? routineExercises.map((row) => ({
            exerciseName: row.exerciseName,
            sets: row.sets,
            reps: row.reps,
            weightKg: row.weightKg,
            notes:
              row.variationLabel && !row.notes.includes(row.variationLabel)
                ? `${row.variationLabel} · ${row.notes}`
                : row.notes || row.variationLabel,
          }))
        : [
            {
              exerciseName: workoutExercise,
              sets: Math.max(1, parseInt(workoutSets || '4', 10) || 4),
              reps: Math.max(1, parseInt(workoutReps || '8', 10) || 8),
              weightKg: Math.max(0, Math.round(parseFloat(workoutWeightKg || '0') || 0)),
              notes: workoutNotes,
            },
          ];

    const savedTemplate = saveMultiExerciseWorkoutRoutine({
      routineName: cleanRoutineName,
      focusCategory: routineFocusCategory,
      description: `${cleanRoutineName} (${selectedWorkoutGoal} · ${experienceLevel}) — ${exercisesToSave.length} exercises (${routineStats.totalVolumeKg.toLocaleString()} kg target volume).`,
      exercises: exercisesToSave,
    });

    setSavedWorkoutTemplates(readAllSavedWorkoutTemplates());
    setActiveLoadedTemplateId(savedTemplate.id);
    setStatusNotice({
      type: 'saved',
      message: `Saved "${savedTemplate.name}" (${savedTemplate.exercises.length} exercises · ${routineStats.totalVolumeKg.toLocaleString()} kg volume) to your Saved Workout Routines!`,
    });
  };

  // Log a single exercise row from the routine table
  const handleLogRoutineRow = async (row: RoutineExerciseRow) => {
    setIsLoggingSingle(true);
    try {
      const noteText = [
        `Routine: ${routineName.trim() || 'Workout Set'}`,
        row.variationLabel && row.variationLabel !== row.exerciseName ? row.variationLabel : '',
        row.notes,
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);

      await onLogExercise({
        exerciseName: row.exerciseName,
        dateIso: workoutDateIso,
        sets: row.sets,
        reps: row.reps,
        weightKg: row.weightKg,
        notes: noteText,
      });

      setLoggedRowIds((prev) => ({ ...prev, [row.id]: true }));
      setStatusNotice({
        type: 'logged',
        message: `Logged ${row.variationLabel || row.exerciseName} (${row.sets}×${row.reps} @ ${row.weightKg}kg) to your Exercise Log for ${formatDateDdMmYyyy(workoutDateIso)}!`,
      });
    } finally {
      setIsLoggingSingle(false);
    }
  };

  // Log the entire multi-exercise workout routine with 1 click
  const handleLogEntireRoutine = async () => {
    if (routineExercises.length === 0) return;
    setIsLoggingRoutine(true);
    try {
      const nextLogged: Record<string, boolean> = { ...loggedRowIds };
      for (const row of routineExercises) {
        const noteText = [
          `Routine: ${routineName.trim() || 'Workout Set'}`,
          row.variationLabel && row.variationLabel !== row.exerciseName ? row.variationLabel : '',
          row.notes,
        ]
          .filter(Boolean)
          .join(' · ')
          .slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);

        await onLogExercise({
          exerciseName: row.exerciseName,
          dateIso: workoutDateIso,
          sets: row.sets,
          reps: row.reps,
          weightKg: row.weightKg,
          notes: noteText,
        });
        nextLogged[row.id] = true;
      }
      setLoggedRowIds(nextLogged);
      setStatusNotice({
        type: 'logged',
        message: `Logged all ${routineExercises.length} exercises from "${routineName}" (${routineStats.totalVolumeKg.toLocaleString()} kg total volume) for ${formatDateDdMmYyyy(workoutDateIso)}!`,
      });
    } finally {
      setIsLoggingRoutine(false);
    }
  };

  // Single-exercise form submission (copied from Fitness Tracker page)
  const handleLogSingleExerciseForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingSingle(true);
    try {
      const setsNum = Math.max(1, Math.min(20, parseInt(workoutSets || '4', 10) || 4));
      const repsNum = Math.max(1, Math.min(100, parseInt(workoutReps || '8', 10) || 8));
      const weightNum = Math.max(
        0,
        Math.min(500, Math.round(parseFloat(workoutWeightKg || '0') || 0))
      );
      const combinedNotes = [
        workoutVariationNote.trim() && workoutVariationNote.trim() !== workoutExercise
          ? workoutVariationNote.trim()
          : '',
        workoutNotes.trim(),
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX);

      await onLogExercise({
        exerciseName: workoutExercise,
        dateIso: workoutDateIso,
        sets: setsNum,
        reps: repsNum,
        weightKg: weightNum,
        notes: combinedNotes,
      });

      setStatusNotice({
        type: 'logged',
        message: `Logged ${workoutVariationNote || workoutExercise} (${setsNum} sets × ${repsNum} reps @ ${weightNum} kg = ${(setsNum * repsNum * weightNum).toLocaleString()} kg volume)!`,
      });
    } finally {
      setIsLoggingSingle(false);
    }
  };

  const handleSaveSingleAsTemplate = () => {
    const setsNum = Math.max(1, Math.min(20, parseInt(workoutSets || '4', 10) || 4));
    const repsNum = Math.max(1, Math.min(100, parseInt(workoutReps || '8', 10) || 8));
    const weightNum = Math.max(
      0,
      Math.min(500, Math.round(parseFloat(workoutWeightKg || '0') || 0))
    );
    const tpl = saveExerciseAsWorkoutTemplate({
      exerciseName: workoutExercise,
      sets: setsNum,
      reps: repsNum,
      weightKg: weightNum,
      notes: workoutNotes,
      templateName:
        workoutVariationNote.trim() || `${workoutExercise} (${setsNum}×${repsNum} @ ${weightNum}kg)`,
    });
    setSavedWorkoutTemplates(readAllSavedWorkoutTemplates());
    setActiveLoadedTemplateId(tpl.id);
    setStatusNotice({
      type: 'saved',
      message: `Saved "${tpl.name}" to your reusable Workout Routines!`,
    });
  };

  // User's recent logged exercises for bulk selection & deletion
  const userWorkoutLogs = useMemo(() => {
    if (!currentUserId) return workoutLogs;
    const mine = workoutLogs.filter(
      (w) => w.userId === currentUserId || w.userId === 'collett_trainer'
    );
    return mine.length > 0 ? mine : workoutLogs;
  }, [workoutLogs, currentUserId]);

  const selectedUserLogIds = useMemo(
    () => selectedWorkoutLogIds.filter((id) => userWorkoutLogs.some((w) => w.id === id)),
    [selectedWorkoutLogIds, userWorkoutLogs]
  );

  const allUserLogsSelected =
    userWorkoutLogs.length > 0 && selectedUserLogIds.length === userWorkoutLogs.length;

  const handleToggleSelectWorkoutLog = (id: string) => {
    setSelectedWorkoutLogIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDeleteSelectedWorkoutLogs = () => {
    if (!onDeleteExercise || selectedUserLogIds.length === 0) return;
    selectedUserLogIds.forEach((id) => onDeleteExercise(id));
    setSelectedWorkoutLogIds([]);
  };

  return (
    <section
      id="ft2-fullwidth-common-exercises-routine-builder"
      className="w-full border border-slate-200 rounded-2xl p-5 sm:p-6 bg-white shadow-xs space-y-6"
    >
      {/* Top Header — Matches Fitness Tracker 'Log Daily Sets, Reps & Weights for Common Exercises' + Full-Width Routine Scope */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-rose-600">
            <Dumbbell className="w-3.5 h-3.5" />
            <span>User Profile · Daily Strength &amp; Conditioning Log &amp; AI Routine Builder</span>
            <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 font-mono text-[10px] text-rose-800">
              Full-Width Multi-Exercise Routine Scope
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            Log Daily Sets, Reps &amp; Weights for Common Exercises
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Select a preset body-part or goal split (such as{' '}
            <strong className="text-slate-900">Chest &amp; Arms</strong>,{' '}
            <strong className="text-slate-900">Back &amp; Shoulders</strong>, or{' '}
            <strong className="text-slate-900">Legs &amp; Glutes</strong>), use{' '}
            <strong className="text-slate-900">AI to calculate sets, reps &amp; weights</strong>,
            and name &amp; save your whole set of exercises as a reusable{' '}
            <strong className="text-slate-900">Workout Routine</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-center">
          <div className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-mono tabular-nums">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Active Routine Volume ({routineExercises.length} Exercises)
            </div>
            <div className="text-sm font-bold text-emerald-400">
              {routineStats.totalSets} Sets · {routineStats.totalReps} Reps ·{' '}
              {routineStats.totalVolumeKg.toLocaleString()} kg
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <label htmlFor="ft2-routine-workout-date" className="text-xs font-semibold text-slate-700">
              Workout Date:
            </label>
            <UkDateInput
              id="ft2-routine-workout-date"
              value={workoutDateIso}
              onChange={(e) => handleDateChange(e.target.value)}
              className="px-2.5 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Status Notice Banner */}
      {statusNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            statusNotice.type === 'ai'
              ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
              : statusNotice.type === 'saved'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {statusNotice.type === 'ai' ? (
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            ) : (
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            )}
            <span>{statusNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="p-1 opacity-75 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ============================================================================
          STEP 1: PRESET WORKOUT GOAL & BODY-PART SPLIT SELECTOR + AI CALCULATOR
         ============================================================================ */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700">
              <Wand2 className="w-3.5 h-3.5" />
              <span>Preset Exercise Sets &amp; AI Sets / Reps / Weight Calculator</span>
            </div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-0.5">
              1. Select a Preset Workout Split (Chest &amp; Arms, Legs &amp; Glutes, etc.) &amp; Calculate with AI
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isCalculatingAi}
              onClick={() => runAiWorkoutCalculation({ recalculateCurrentSet: false })}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              {isCalculatingAi ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>AI Calculating Sets, Reps &amp; Weights...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI Calculate Sets, Reps &amp; Weights</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isCalculatingAi || routineExercises.length === 0}
              onClick={() => runAiWorkoutCalculation({ recalculateCurrentSet: true })}
              className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Recalculate sets, reps, and weights for the exercises currently in your list below"
            >
              <Wand2 className="w-3.5 h-3.5 text-indigo-600" />
              <span>AI Recalculate Current Exercise List</span>
            </button>
          </div>
        </div>

        {/* Preset Split Option Buttons (Chest & Arms, Back & Shoulders, Legs & Glutes, etc.) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {PRESET_WORKOUT_GOAL_SPLITS.map((preset) => {
            const isSelected = selectedPresetId === preset.id && !activeLoadedTemplateId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPresetSplit(preset)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900 ring-2 ring-indigo-500/40'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300 hover:bg-slate-100/70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold">{preset.label}</span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        isSelected
                          ? 'bg-indigo-500/30 text-indigo-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {preset.defaultExercises.length} ex
                    </span>
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 font-medium ${
                      isSelected ? 'text-emerald-300' : 'text-indigo-700'
                    }`}
                  >
                    {preset.shortTag}
                  </div>
                </div>
                <p
                  className={`text-[10px] line-clamp-2 leading-snug ${
                    isSelected ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* AI Parameters Bar: Multi-Goal Selection, Sex, Height, Bodyweight, Days/Wk & Custom Prompt */}
        <div className="space-y-3 pt-2 border-t border-slate-200/80">
          {/* Multi-Goal Blend Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-700">
              Training Goals ({workoutMasterConfig.questionnaireSettings.allowMultipleGoals ? `Select up to ${workoutMasterConfig.questionnaireSettings.maxSelectableGoals}` : 'Single Goal'}):
            </span>
            {[
              'Build Muscle & Hypertrophy',
              'Maximal Strength & Power',
              'Lose Body Fat & Toning',
              'Endurance & Conditioning',
            ].map((goalLabel) => {
              const active = selectedMultiGoals.includes(goalLabel);
              const isPrimary = selectedMultiGoals[0] === goalLabel;
              return (
                <button
                  key={goalLabel}
                  type="button"
                  onClick={() => {
                    const allowMulti = workoutMasterConfig.questionnaireSettings.allowMultipleGoals;
                    const maxG = Math.max(1, workoutMasterConfig.questionnaireSettings.maxSelectableGoals || 3);
                    let nextGoals: string[];
                    if (!allowMulti) {
                      nextGoals = [goalLabel];
                    } else if (active) {
                      nextGoals =
                        selectedMultiGoals.length > 1
                          ? selectedMultiGoals.filter((g) => g !== goalLabel)
                          : [goalLabel];
                    } else {
                      nextGoals =
                        selectedMultiGoals.length >= maxG
                          ? [...selectedMultiGoals.slice(0, maxG - 1), goalLabel]
                          : [...selectedMultiGoals, goalLabel];
                    }
                    setSelectedMultiGoals(nextGoals);
                    setSelectedWorkoutGoal(nextGoals[0]);
                    const presetObj = PRESET_WORKOUT_GOAL_SPLITS.find(
                      (p) => p.id === selectedPresetId
                    );
                    if (presetObj) {
                      setRoutineName(`${presetObj.label} — ${nextGoals.join(' + ')}`);
                    }
                    void runAiWorkoutCalculation({
                      overrideGoal: nextGoals[0],
                      overrideSelectedGoals: nextGoals,
                    });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    active
                      ? isPrimary
                        ? 'bg-slate-900 text-amber-300 border-slate-900'
                        : 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {goalLabel}
                  {active && selectedMultiGoals.length > 1 ? (isPrimary ? ' (Primary)' : ' (Blend)') : ''}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Sex Calibration
              </label>
              <select
                value={lifterSex}
                onChange={(e) => {
                  const nextSex = e.target.value as 'Male' | 'Female' | 'Prefer not to say';
                  setLifterSex(nextSex);
                  void runAiWorkoutCalculation({ overrideSex: nextSex });
                }}
                className="w-full px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Prefer not to say">Neutral</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Lifter Experience
              </label>
              <select
                value={experienceLevel}
                onChange={(e) => {
                  const nextLevel = e.target.value as 'Beginner' | 'Intermediate' | 'Advanced';
                  setExperienceLevel(nextLevel);
                  void runAiWorkoutCalculation({ overrideLevel: nextLevel });
                }}
                className="w-full px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>

            <div className="lg:col-span-1">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Weight (kg)
              </label>
              <input
                type="number"
                min={35}
                max={220}
                value={lifterBodyweightKg}
                onChange={(e) => setLifterBodyweightKg(Number(e.target.value) || 75)}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg tabular-nums"
              />
            </div>

            <div className="lg:col-span-1">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Height (cm)
              </label>
              <input
                type="number"
                min={135}
                max={225}
                value={lifterHeightCm}
                onChange={(e) => setLifterHeightCm(Number(e.target.value) || 175)}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg tabular-nums"
              />
            </div>

            <div className="lg:col-span-1">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Days/Wk
              </label>
              <select
                value={trainingDaysPerWeek}
                onChange={(e) => {
                  const d = Number(e.target.value) || 3;
                  setTrainingDaysPerWeek(d);
                  void runAiWorkoutCalculation({ overrideDays: d });
                }}
                className="w-full px-2 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg tabular-nums"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <option key={d} value={d}>
                    {d}d
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-4 lg:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Optional AI Focus Note (e.g. &ldquo;Extra bicep &amp; tricep volume&rdquo; or &ldquo;Protect lower back&rdquo;)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={aiCustomPrompt}
                  onChange={(e) => setAiCustomPrompt(e.target.value)}
                  placeholder="e.g., Focus on Chest & Arms hypertrophy with 90s rest..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={isCalculatingAi}
                  onClick={() => runAiWorkoutCalculation()}
                  className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Apply AI
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* AI Coach Prescription Summary Box */}
        <div className="p-3.5 rounded-xl bg-indigo-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <Sparkles className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-indigo-200">
                  AI Sets, Reps &amp; Weight Prescription
                </span>
                <span className="px-2 py-0.5 rounded bg-indigo-900 border border-indigo-700 font-mono text-[10px] text-emerald-300">
                  {usedLiveAiBadge ? 'Live Gemini AI Calibrated' : 'Biomechanical AI Calibrated'}
                </span>
              </div>
              <p className="text-slate-200 mt-1 leading-relaxed">{aiCoachSummary}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================================
          STEP 2: SAVED WORKOUT ROUTINES & TEMPLATES 1-CLICK LOADER BAR
         ============================================================================ */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-emerald-700" />
              <span>Saved Workout Routines &amp; Studio Templates ({savedWorkoutTemplates.length})</span>
            </div>
            <div className="text-[11px] text-slate-500">
              Click any saved workout routine below to load its entire exercise set, sets, reps, and weights
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {savedWorkoutTemplates.map((tpl) => {
            const isLoaded = activeLoadedTemplateId === tpl.id;
            return (
              <div
                key={tpl.id}
                className={`inline-flex items-center rounded-lg border transition-colors ${
                  isLoaded
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleLoadSavedTemplate(tpl)}
                  className="px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isLoaded ? (
                    <BookmarkCheck className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Play className="w-3 h-3 text-emerald-600" />
                  )}
                  <span>{tpl.name}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
                      isLoaded ? 'bg-slate-800 text-emerald-300' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tpl.exercises.length} ex
                  </span>
                </button>
                {tpl.isCustom && (
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSavedRoutine(tpl.id, tpl.name, e)}
                    title={`Delete saved routine "${tpl.name}"`}
                    className={`pr-2 pl-1 py-1.5 hover:text-rose-500 cursor-pointer ${
                      isLoaded ? 'text-slate-400' : 'text-slate-400'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ============================================================================
          STEP 3: EXPANDED MULTI-EXERCISE ROUTINE BUILDER — NAME & SAVE WHOLE SET AS A WORKOUT ROUTINE
         ============================================================================ */}
      <div className="border-2 border-slate-900/15 rounded-2xl p-4 sm:p-5 bg-white space-y-4">
        <form
          onSubmit={handleSaveSetAsWorkoutRoutine}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-4 border-b border-slate-200"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 flex-1">
            <div className="sm:col-span-7">
              <label
                htmlFor="ft2-workout-routine-name-input"
                className="block text-xs font-bold text-slate-900 mb-1"
              >
                2. Name Your Set of Exercises (Workout Routine Name)
              </label>
              <input
                id="ft2-workout-routine-name-input"
                type="text"
                required
                maxLength={80}
                value={routineName}
                onChange={(e) => setRoutineName(e.target.value)}
                placeholder="e.g., Monday Chest & Arms Hypertrophy Routine"
                className="w-full px-3.5 py-2 text-sm font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="ft2-workout-routine-category"
                className="block text-xs font-bold text-slate-900 mb-1"
              >
                Routine Goal Category
              </label>
              <select
                id="ft2-workout-routine-category"
                value={routineFocusCategory}
                onChange={(e) =>
                  setRoutineFocusCategory(e.target.value as WorkoutTemplateFocusCategory)
                }
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
              >
                <optgroup label="Muscle Groups">
                  {ALL_MUSCLE_FOCUS_CATEGORIES.map((muscle) => (
                    <option key={muscle} value={muscle}>
                      {muscle}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Training Goals">
                  <option value="Custom Routine">Custom Workout Routine</option>
                  <option value="Strength Training">Strength &amp; Hypertrophy</option>
                  <option value="Weight Loss & Nutrition">Weight Loss &amp; Metabolic</option>
                  <option value="Duo Sessions">Duo / Partner Routine</option>
                  <option value="Running Club">Running &amp; Hyrox Conditioning</option>
                </optgroup>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Set as Workout Routine</span>
            </button>

            <button
              type="button"
              disabled={isLoggingRoutine || routineExercises.length === 0}
              onClick={handleLogEntireRoutine}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {isLoggingRoutine
                  ? 'Logging Entire Routine...'
                  : `Log All ${routineExercises.length} Exercises in Routine`}
              </span>
            </button>
          </div>
        </form>

        {/* Full-Width Multi-Exercise Routine Table */}
        {routineExercises.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl text-xs text-slate-600">
            No exercises in this routine set yet. Select a preset split above (like{' '}
            <strong className="text-slate-900">Chest &amp; Arms</strong>) or use{' '}
            <strong className="text-slate-900">+ Add Exercise to Routine Set</strong> below.
          </div>
        ) : (
          <div className="space-y-2.5">
            {routineExercises.map((row, idx) => {
              const rowVol =
                Math.max(1, row.sets) * Math.max(1, row.reps) * Math.max(0, row.weightKg);
              const isRowLogged = Boolean(loggedRowIds[row.id]);

              return (
                <div
                  key={row.id}
                  className={`p-3.5 rounded-xl border transition-colors ${
                    isRowLogged
                      ? 'bg-emerald-50/60 border-emerald-300'
                      : 'bg-slate-50/80 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                    {/* Exercise Dropdown & Specific Variation Name */}
                    <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-0.5">
                          #{idx + 1} Core Exercise
                        </label>
                        <select
                          value={row.exerciseName}
                          onChange={(e) => {
                            const nextEx = e.target.value as CommonExerciseName;
                            handleUpdateRoutineRow(row.id, {
                              exerciseName: nextEx,
                              variationLabel: nextEx,
                            });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs font-bold text-slate-900 bg-white border border-slate-300 rounded-lg"
                        >
                          {COMMON_EXERCISES.map((ex) => (
                            <option key={ex} value={ex}>
                              {ex}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-0.5">
                          Specific Variation / Target Muscle
                        </label>
                        <input
                          type="text"
                          value={row.variationLabel}
                          onChange={(e) =>
                            handleUpdateRoutineRow(row.id, { variationLabel: e.target.value })
                          }
                          placeholder="e.g., Incline Chest Press / EZ-Bar Bicep Curl"
                          className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    {/* Sets, Reps & Weight (kg) */}
                    <div className="lg:col-span-4 grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-0.5">
                          Sets
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={row.sets}
                          onChange={(e) =>
                            handleUpdateRoutineRow(row.id, {
                              sets: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-0.5">
                          Reps / Set
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={row.reps}
                          onChange={(e) =>
                            handleUpdateRoutineRow(row.id, {
                              reps: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-0.5">
                          Weight (kg)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={row.weightKg}
                          onChange={(e) =>
                            handleUpdateRoutineRow(row.id, {
                              weightKg: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                    </div>

                    {/* Volume & Actions */}
                    <div className="lg:col-span-3 flex items-center justify-between lg:justify-end gap-2 pt-1 lg:pt-4">
                      <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                        {rowVol.toLocaleString()} kg Vol
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isLoggingSingle || isLoggingRoutine}
                          onClick={() => handleLogRoutineRow(row)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            isRowLogged
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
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
                          onClick={() => handleRemoveRoutineRow(row.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
                          title="Remove exercise from routine set"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Coaching cue / notes + weekly progression line */}
                  <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-600">
                    <input
                      type="text"
                      value={row.notes}
                      onChange={(e) => handleUpdateRoutineRow(row.id, { notes: e.target.value })}
                      placeholder="Coaching cue / tempo / rest notes..."
                      className="w-full bg-transparent text-[11px] text-slate-600 focus:text-slate-900 focus:outline-none"
                    />
                    {typeof row.weeklyWeightIncreaseKg === 'number' &&
                      row.weeklyWeightIncreaseKg > 0 &&
                      row.weekProgression && (
                        <span className="shrink-0 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-mono text-[10px] font-bold tabular-nums">
                          +{row.weeklyWeightIncreaseKg}kg/wk · Wk1 {row.weekProgression.week1Kg}→Wk3 {row.weekProgression.week3Kg}kg
                        </span>
                      )}
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      Rest: {row.restSeconds}s
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ============================================================================
          STEP 4: ADD EXERCISE TO ROUTINE SET OR LOG SINGLE COMMON EXERCISE DIRECTLY
         ============================================================================ */}
      <form
        onSubmit={handleLogSingleExerciseForm}
        className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              3. Add Another Exercise to Routine Set — Or Log a Single Exercise Directly
            </h3>
            <p className="text-[11px] text-slate-500">
              Configure any common exercise or custom variation below and either add it to your
              routine above or log it immediately
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
            Single Exercise Volume: {singleExerciseLiveVolumeKg.toLocaleString()} kg
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Common Exercise
            </label>
            <select
              value={workoutExercise}
              onChange={(e) => {
                const next = e.target.value as CommonExerciseName;
                setWorkoutExercise(next);
                setWorkoutVariationNote(next);
              }}
              className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
            >
              {COMMON_EXERCISES.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Exercise Variation / Muscle Focus (Optional)
            </label>
            <input
              type="text"
              value={workoutVariationNote}
              onChange={(e) => setWorkoutVariationNote(e.target.value)}
              placeholder="e.g., Incline Dumbbell Press / EZ-Bar Bicep Curl"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div className="lg:col-span-4 grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sets (1–20)</label>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={workoutSets}
                onChange={(e) => setWorkoutSets(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reps (1–100)</label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={workoutReps}
                onChange={(e) => setWorkoutReps(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Weight (kg)</label>
              <input
                type="number"
                min={0}
                max={500}
                required
                value={workoutWeightKg}
                onChange={(e) => setWorkoutWeightKg(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1">
            <input
              type="text"
              maxLength={BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX}
              value={workoutNotes}
              onChange={(e) => setWorkoutNotes(e.target.value)}
              placeholder="Session Note / Spotter Mate (e.g., Felt strong on set 4 · Spotted by Sam)"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAddExerciseToRoutine}
              className="px-3.5 py-2 text-xs font-bold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-700" />
              <span>+ Add Exercise to Routine Set</span>
            </button>

            <button
              type="button"
              onClick={handleSaveSingleAsTemplate}
              className="px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-emerald-700" />
              <span>Save Single as Template</span>
            </button>

            <button
              type="submit"
              disabled={isLoggingSingle}
              className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              {isLoggingSingle ? 'Logging...' : 'Log Single Exercise'}
            </button>
          </div>
        </div>
      </form>

      {/* ============================================================================
          STEP 5: RECENT LOGGED EXERCISES LIST (With Select All & Delete Selected)
         ============================================================================ */}
      <div className="pt-3 border-t border-slate-200 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {userWorkoutLogs.length > 0 && onDeleteExercise && (
              <input
                type="checkbox"
                aria-label="Select all logged exercises"
                checked={allUserLogsSelected}
                onChange={() => {
                  if (allUserLogsSelected) {
                    setSelectedWorkoutLogIds([]);
                  } else {
                    setSelectedWorkoutLogIds(userWorkoutLogs.map((w) => w.id));
                  }
                }}
                className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
              />
            )}
            <span className="font-semibold text-slate-900">
              Your Recent Logged Exercises ({userWorkoutLogs.length})
            </span>
          </div>

          {onDeleteExercise && (
            <button
              type="button"
              disabled={selectedUserLogIds.length === 0}
              onClick={handleDeleteSelectedWorkoutLogs}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                selectedUserLogIds.length > 0
                  ? 'bg-rose-600 text-white hover:bg-rose-700 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              Delete Selected
              {selectedUserLogIds.length > 0 ? ` (${selectedUserLogIds.length})` : ''}
            </button>
          )}
        </div>

        {userWorkoutLogs.length === 0 ? (
          <p className="text-xs text-slate-500">
            No exercises logged yet. Select a preset routine above or log an exercise to track your
            sets, reps, and volume!
          </p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto pr-1">
            {userWorkoutLogs.slice(0, 20).map((log) => {
              const isSelected = selectedWorkoutLogIds.includes(log.id);
              return (
                <div
                  key={log.id}
                  className={`py-2 flex items-center justify-between gap-3 text-xs transition-colors ${
                    isSelected ? 'bg-rose-50/60 px-2 rounded' : ''
                  }`}
                >
                  <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                    {onDeleteExercise && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelectWorkoutLog(log.id)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer shrink-0"
                      />
                    )}
                    <div className="truncate">
                      <span className="font-semibold text-slate-900">{log.exerciseName}</span>{' '}
                      <span className="font-mono tabular-nums text-slate-700">
                        · {log.sets} sets × {log.reps} reps @ {log.weightKg} kg (
                        {log.totalVolumeKg.toLocaleString()} kg Vol)
                      </span>
                      {log.notes && (
                        <span className="text-slate-500"> · {log.notes}</span>
                      )}
                    </div>
                  </label>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {formatDateDdMmYyyy(log.dateIso)}
                    </span>
                    {onDeleteExercise && (
                      <button
                        type="button"
                        onClick={() => onDeleteExercise(log.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete exercise log"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
