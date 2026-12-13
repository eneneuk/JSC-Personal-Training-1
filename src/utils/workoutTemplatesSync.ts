import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  commitWithOfflineResilience,
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from '../firebase';
import {
  BLUEPRINT_CONSTRAINTS,
  sanitizeId,
  WorkoutTemplate,
  WorkoutTemplateExerciseItem,
} from '../types';

export const WORKOUT_TEMPLATES_STORAGE_KEY = 'collett_workout_templates_v1';
export const WORKOUT_TEMPLATES_UPDATED_EVENT = 'collett-workout-templates-updated';

const cloudTemplateIds = new Set<string>();

export function registerCloudWorkoutTemplateIds(ids: string[]): void {
  cloudTemplateIds.clear();
  ids.forEach((id) => cloudTemplateIds.add(id));
}

export function sortWorkoutTemplates(templates: WorkoutTemplate[]): WorkoutTemplate[] {
  return templates.slice().sort((a, b) => {
    const aRec = a.isRecurring ? 1 : 0;
    const bRec = b.isRecurring ? 1 : 0;
    if (aRec !== bRec) return bRec - aRec;
    const aLast = a.lastUsedDateIso || '';
    const bLast = b.lastUsedDateIso || '';
    if (aLast !== bLast) return bLast.localeCompare(aLast);
    return (b.createdAtIso || '').localeCompare(a.createdAtIso || '');
  });
}

export function normalizeWorkoutTemplateForPersistence(
  tpl: WorkoutTemplate,
  fallbackUserId?: string | null
): WorkoutTemplate {
  const cleanExercises: WorkoutTemplateExerciseItem[] = (tpl.exercises || [])
    .slice(0, 20)
    .map((ex, idx) => ({
      id: sanitizeId(ex.id || `ex_${idx + 1}`),
      exerciseName: ex.exerciseName,
      sets: Math.max(1, Math.min(20, Math.round(Number(ex.sets) || 1))),
      reps: Math.max(1, Math.min(100, Math.round(Number(ex.reps) || 1))),
      weightKg: Math.max(0, Math.min(500, Math.round(Number(ex.weightKg) || 0))),
      notes: (ex.notes || '').trim().slice(0, BLUEPRINT_CONSTRAINTS.WORKOUT_NOTES_MAX),
      ...(ex.trainerVideoUrl
        ? { trainerVideoUrl: ex.trainerVideoUrl.trim().slice(0, 300) }
        : {}),
      ...(ex.trainerFormCue
        ? { trainerFormCue: ex.trainerFormCue.trim().slice(0, 240) }
        : {}),
    }));

  const safeDateIso = BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(tpl.createdAtIso || '')
    ? tpl.createdAtIso
    : new Date().toISOString().slice(0, 10);

  const safeLastUsedIso =
    tpl.lastUsedDateIso && BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(tpl.lastUsedDateIso)
      ? tpl.lastUsedDateIso
      : '';

  return {
    id: sanitizeId(tpl.id || `tpl_custom_${Date.now()}`),
    userId: tpl.userId || fallbackUserId || auth.currentUser?.uid || undefined,
    name: (tpl.name || 'Custom Workout').trim().slice(0, 80) || 'Custom Workout',
    focusCategory: tpl.focusCategory || 'Custom Routine',
    description: (tpl.description || '').trim().slice(0, 220),
    exercises: cleanExercises,
    isCustom: true,
    isRecurring: Boolean(tpl.isRecurring),
    recurringScheduleLabel: tpl.isRecurring
      ? (tpl.recurringScheduleLabel || 'Weekly Routine').trim().slice(0, 60)
      : (tpl.recurringScheduleLabel || '').trim().slice(0, 60),
    usageCount: Math.max(0, Math.min(100000, Math.round(Number(tpl.usageCount) || 0))),
    lastUsedDateIso: safeLastUsedIso,
    createdAtIso: safeDateIso,
  };
}

export function readStoredCustomWorkoutTemplatesFromStorage(): WorkoutTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WORKOUT_TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortWorkoutTemplates(
      parsed.map((item) => normalizeWorkoutTemplateForPersistence(item as WorkoutTemplate))
    );
  } catch {
    return [];
  }
}

export function writeStoredCustomWorkoutTemplatesToStorage(
  nextCustom: WorkoutTemplate[],
  newlySavedTemplate?: WorkoutTemplate
): WorkoutTemplate[] {
  const normalized = sortWorkoutTemplates(
    nextCustom.map((item) => normalizeWorkoutTemplateForPersistence(item))
  );
  if (typeof window === 'undefined') return normalized;
  try {
    window.localStorage.setItem(WORKOUT_TEMPLATES_STORAGE_KEY, JSON.stringify(normalized));
    if (newlySavedTemplate) {
      window.dispatchEvent(
        new CustomEvent('collett-external-workout-template-saved', {
          detail: {
            newTemplate: newlySavedTemplate,
            customTemplates: normalized,
          },
        })
      );
    }
    window.dispatchEvent(new CustomEvent(WORKOUT_TEMPLATES_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function mergeCloudAndLocalWorkoutTemplates(
  cloudTemplates: WorkoutTemplate[]
): WorkoutTemplate[] {
  const local = readStoredCustomWorkoutTemplatesFromStorage();
  const byId = new Map<string, WorkoutTemplate>();
  for (const item of local) {
    byId.set(item.id, normalizeWorkoutTemplateForPersistence(item));
  }
  for (const cloudItem of cloudTemplates) {
    byId.set(cloudItem.id, normalizeWorkoutTemplateForPersistence(cloudItem));
  }
  const merged = sortWorkoutTemplates(Array.from(byId.values()));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(WORKOUT_TEMPLATES_STORAGE_KEY, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent(WORKOUT_TEMPLATES_UPDATED_EVENT));
    } catch {
      // Ignore storage quota errors
    }
  }
  return merged;
}

export async function syncUpsertWorkoutTemplateToCloud(
  rawTemplate: WorkoutTemplate
): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const tpl = normalizeWorkoutTemplateForPersistence(rawTemplate, firebaseUser.uid);
  const templateId = sanitizeId(tpl.id);
  if (!templateId || tpl.exercises.length === 0) return;

  const serializedExercises = tpl.exercises.map((ex) => ({
    id: ex.id,
    exerciseName: ex.exerciseName,
    sets: ex.sets,
    reps: ex.reps,
    weightKg: ex.weightKg,
    notes: ex.notes,
    ...(ex.trainerVideoUrl ? { trainerVideoUrl: ex.trainerVideoUrl } : {}),
    ...(ex.trainerFormCue ? { trainerFormCue: ex.trainerFormCue } : {}),
  }));

  const docRef = doc(db, 'workoutTemplates', templateId);
  const existsInCloud = cloudTemplateIds.has(templateId);

  try {
    if (existsInCloud) {
      await commitWithOfflineResilience(
        updateDoc(docRef, {
          name: tpl.name,
          focusCategory: tpl.focusCategory,
          description: tpl.description,
          isRecurring: Boolean(tpl.isRecurring),
          recurringScheduleLabel: tpl.recurringScheduleLabel || '',
          usageCount: tpl.usageCount || 0,
          lastUsedDateIso: tpl.lastUsedDateIso || '',
          exercises: serializedExercises,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await commitWithOfflineResilience(
        setDoc(docRef, {
          userId: firebaseUser.uid,
          name: tpl.name,
          focusCategory: tpl.focusCategory,
          description: tpl.description,
          isRecurring: Boolean(tpl.isRecurring),
          recurringScheduleLabel: tpl.recurringScheduleLabel || '',
          usageCount: tpl.usageCount || 0,
          lastUsedDateIso: tpl.lastUsedDateIso || '',
          createdAtIso: tpl.createdAtIso,
          exercises: serializedExercises,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      cloudTemplateIds.add(templateId);
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(
      error,
      existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
      `workoutTemplates/${templateId}`
    );
  }
}

export async function syncDeleteWorkoutTemplateFromCloud(templateIdRaw: string): Promise<void> {
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || !firebaseUser.emailVerified) return;

  const templateId = sanitizeId(templateIdRaw);
  if (!templateId) return;

  try {
    await commitWithOfflineResilience(deleteDoc(doc(db, 'workoutTemplates', templateId)));
    cloudTemplateIds.delete(templateId);
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.DELETE, `workoutTemplates/${templateId}`);
  }
}

export async function recordWorkoutTemplateUsage(
  template: WorkoutTemplate,
  usedDateIso: string
): Promise<WorkoutTemplate | null> {
  if (!template.isCustom) return null;
  const currentList = readStoredCustomWorkoutTemplatesFromStorage();
  const targetIdx = currentList.findIndex((t) => t.id === template.id);
  if (targetIdx === -1) return null;

  const existing = currentList[targetIdx];
  const updated: WorkoutTemplate = {
    ...existing,
    usageCount: (existing.usageCount || 0) + 1,
    lastUsedDateIso: BLUEPRINT_CONSTRAINTS.DATE_ISO_PATTERN.test(usedDateIso)
      ? usedDateIso
      : new Date().toISOString().slice(0, 10),
  };

  const nextList = currentList.map((t) => (t.id === existing.id ? updated : t));
  writeStoredCustomWorkoutTemplatesToStorage(nextList);
  void syncUpsertWorkoutTemplateToCloud(updated);
  return updated;
}
