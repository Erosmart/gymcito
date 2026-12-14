import type {
  BodyMeasurement,
  Exercise,
  ExerciseRecord,
  ExerciseSuggestion,
  FatigueType,
  LoggedSet,
  MuscleGroup,
  RirOption,
  Routine,
  Session,
} from '../types/gym';

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  pecho: 'Pecho',
  espalda: 'Espalda',
  hombros: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebrazo: 'Antebrazo',
  cuadriceps: 'Cuádriceps',
  isquios: 'Isquios',
  gluteos: 'Glúteos',
  pantorrillas: 'Pantorrillas',
  aductores: 'Aductores',
  abductores: 'Abductores',
  core: 'Core',
};

export const UPPER_MUSCLES: MuscleGroup[] = [
  'pecho',
  'espalda',
  'hombros',
  'biceps',
  'triceps',
  'antebrazo',
];

export const LOWER_MUSCLES: MuscleGroup[] = [
  'cuadriceps',
  'isquios',
  'gluteos',
  'pantorrillas',
  'aductores',
  'abductores',
];

export const EQUIPMENT_LABELS: Record<string, string> = {
  maquina: 'Máquina',
  mancuernas: 'Mancuernas',
  barra: 'Barra',
  polea: 'Polea',
  peso_corporal: 'Peso corporal',
  smith: 'Smith',
  banco: 'Banco',
};

export const RIR_OPTIONS: {
  value: RirOption;
  label: string;
  shortLabel: string;
  numericValue: number;
  hint: string;
}[] = [
  { value: '3+', label: 'Me sobró', shortLabel: 'RIR 3+', numericValue: 3.5, hint: '3 o más en reserva' },
  { value: '2', label: 'Bien', shortLabel: 'RIR 2', numericValue: 2, hint: '2 en reserva' },
  { value: '1', label: 'Llegué justo', shortLabel: 'RIR 1', numericValue: 1, hint: '1 en reserva' },
  { value: '0', label: 'Llegué raspando', shortLabel: 'RIR 0', numericValue: 0, hint: '0 en reserva' },
  { value: 'fail', label: 'No llegué', shortLabel: 'Fallo', numericValue: -1, hint: 'Fallo muscular' },
];

export const FATIGUE_OPTIONS: {
  value: FatigueType;
  label: string;
  isWarning?: boolean;
}[] = [
  { value: 'none', label: 'Nada' },
  { value: 'strength', label: 'Faltó fuerza' },
  { value: 'breath', label: 'Falta de aire' },
  { value: 'burn', label: 'Ardor' },
  { value: 'pain', label: 'Molestia o dolor', isWarning: true },
];

export function estimate1RM(weightKg: number | null, reps: number | null): number {
  if (!weightKg || weightKg <= 0 || !reps || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  // Fórmula de Epley
  const est = weightKg * (1 + reps / 30);
  return Math.round(est * 10) / 10;
}

export function formatWeight(w: number | null): string {
  if (w === null || Number.isNaN(w)) return '—';
  if (w === 0) return 'Corporal';
  return `${Number.isInteger(w) ? w : w.toFixed(1).replace('.', ',')} kg`;
}

export function formatDateShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[2])}/${Number(parts[1])}/${parts[0].slice(2)}`;
}

export function formatDateLong(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimeHM(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatSeconds(sec: number): string {
  const clamped = Math.max(0, Math.round(sec));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getExerciseHistory(
  exerciseId: string,
  sessions: Session[]
): { session: Session; sets: LoggedSet[] }[] {
  const result: { session: Session; sets: LoggedSet[] }[] = [];
  const sorted = [...sessions].sort((a, b) => b.startTime.localeCompare(a.startTime));
  for (const s of sorted) {
    const sets = s.blocks.flatMap((b) => b.sets.filter((st) => st.exerciseId === exerciseId));
    if (sets.length > 0) {
      result.push({ session: s, sets });
    }
  }
  return result;
}

export function getLastExercisePerformance(
  exerciseId: string,
  sessions: Session[],
  excludeSessionId?: string
): { session: Session; sets: LoggedSet[] } | null {
  const filtered = excludeSessionId
    ? sessions.filter((s) => s.id !== excludeSessionId)
    : sessions;
  const history = getExerciseHistory(exerciseId, filtered);
  return history.length > 0 ? history[0] : null;
}

export function computeExerciseRecords(sessions: Session[]): Record<string, ExerciseRecord> {
  const map: Record<string, ExerciseRecord> = {};
  const chronological = [...sessions].sort((a, b) => a.startTime.localeCompare(b.startTime));

  for (const session of chronological) {
    for (const block of session.blocks) {
      for (const set of block.sets) {
        if (set.weightKg === null || set.weightKg <= 0) continue;
        // Ignorar series fallidas de muy pocas repeticiones al probar un peso que quedó grande
        if (set.rir === 'fail' && set.reps !== null && set.reps <= 3) continue;

        const reps = set.reps ?? 0;
        const est1RM = reps > 0 ? estimate1RM(set.weightKg, reps) : 0;
        const current = map[set.exerciseId];

        if (!current) {
          map[set.exerciseId] = {
            exerciseId: set.exerciseId,
            bestWeightKg: set.weightKg,
            bestWeightReps: reps,
            bestWeightDate: session.date,
            best1RM: est1RM,
            best1RMDate: session.date,
          };
        } else {
          if (
            set.weightKg > current.bestWeightKg ||
            (set.weightKg === current.bestWeightKg && reps > current.bestWeightReps)
          ) {
            current.bestWeightKg = set.weightKg;
            current.bestWeightReps = reps;
            current.bestWeightDate = session.date;
          }
          if (est1RM > current.best1RM) {
            current.best1RM = est1RM;
            current.best1RMDate = session.date;
          }
        }
      }
    }
  }
  return map;
}

export function computeExerciseSuggestion(
  exercise: Exercise,
  sessions: Session[],
  excludeSessionId?: string
): ExerciseSuggestion {
  const last = getLastExercisePerformance(exercise.id, sessions, excludeSessionId);
  if (!last || last.sets.length === 0) {
    const repLabel =
      exercise.measureType === 'time'
        ? `${exercise.defaultTimeSec ?? 30} s`
        : `${exercise.defaultRepMin ?? 8}–${exercise.defaultRepMax ?? 12} reps`;
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: null,
      recommendedReps: repLabel,
      reason: 'Sin registros previos. Empezá con un peso que te deje 2 reps en reserva.',
      action: 'start',
    };
  }

  const targetMax = exercise.defaultRepMax ?? 12;
  const targetMin = exercise.defaultRepMin ?? 8;
  const sets = last.sets;
  const weightedSets = sets.filter((s) => s.weightKg !== null);
  const topWeight = weightedSets.reduce((max, s) => Math.max(max, s.weightKg ?? 0), 0);

  if (exercise.measureType === 'time') {
    const maxSec = sets.reduce((m, s) => Math.max(m, s.durationSec ?? 0), 0);
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: topWeight > 0 ? topWeight : null,
      recommendedReps: `${Math.max(maxSec + 5, exercise.defaultTimeSec ?? 30)} s`,
      reason: `Última vez hiciste hasta ${maxSec} s. Buscá sumar 5 s manteniendo técnica.`,
      action: 'maintain',
    };
  }

  if (exercise.equipment === 'peso_corporal' && topWeight === 0) {
    const maxReps = sets.reduce((m, s) => Math.max(m, s.reps ?? 0), 0);
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: 0,
      recommendedReps: maxReps < 5 ? 'Asistidas o negativas (3×6–8)' : `${maxReps + 1} reps`,
      reason:
        maxReps < 5
          ? `Último registro: ${maxReps} reps. Sumá jalón al pecho y dominadas negativas para progresar.`
          : `Último máximo: ${maxReps} reps. Intentá sumar 1 rep más en la primera serie.`,
      action: 'maintain',
    };
  }

  const setsAtTopWeight = sets.filter((s) => s.weightKg === topWeight);
  const hadPain = sets.some((s) => s.fatigue === 'pain');
  const hadFailedTop = setsAtTopWeight.some(
    (s) => s.rir === 'fail' || (s.reps !== null && s.reps < Math.max(4, targetMin - 3))
  );

  // Incremento inteligente según equipo y peso actual
  let step = 2.5;
  if (exercise.equipment === 'mancuernas') {
    step = topWeight < 10 ? 1.5 : 2.5;
  } else if (exercise.equipment === 'maquina' && topWeight >= 70) {
    step = 10;
  } else if (topWeight >= 60) {
    step = 5;
  } else if (exercise.equipment === 'maquina' && topWeight >= 15) {
    step = 5;
  }

  if (hadPain) {
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: topWeight,
      recommendedReps: `${targetMin}–${targetMax} reps`,
      reason: 'Hubo molestia/dolor en la última sesión. Mantené o bajá un punto y controlá técnica.',
      action: 'maintain',
    };
  }

  if (hadFailedTop) {
    const workingWeights = weightedSets
      .filter((s) => (s.reps ?? 0) >= targetMin && s.rir !== 'fail')
      .map((s) => s.weightKg ?? 0);
    const safeWeight =
      workingWeights.length > 0 ? Math.max(...workingWeights) : Math.max(0, topWeight - step);
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: safeWeight,
      recommendedReps: `Todas las series a ${targetMax} reps`,
      reason: `${formatWeight(topWeight)} todavía quedó pesado. Consolidá ${formatWeight(safeWeight)} hasta completar todas las series.`,
      action: 'maintain',
    };
  }

  // Regla del plan: se sube peso solo cuando TODAS las series completan el tope de repeticiones
  const allSetsAtTopWeight = setsAtTopWeight.length === sets.length && sets.length >= 2;
  const allHitTarget =
    allSetsAtTopWeight &&
    setsAtTopWeight.every(
      (s) => s.reps !== null && s.reps >= targetMax && s.rir !== 'fail' && !s.toConfirm
    );

  if (allHitTarget) {
    const nextWeight = Math.round((topWeight + step) * 2) / 2;
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: nextWeight,
      recommendedReps: `${targetMin}–${targetMax} reps`,
      reason: `Completaste las ${sets.length} series al tope (${targetMax} reps) con ${formatWeight(topWeight)}. Listo para subir.`,
      action: 'increase',
    };
  }

  // Si hizo escalera (ej. 20, 20, 25, 25) y llegó bien con el peso más alto
  const validTopSets = setsAtTopWeight.filter((s) => s.reps !== null);
  const goodAtTop =
    validTopSets.length > 0 &&
    validTopSets.every((s) => (s.reps ?? 0) >= targetMin && s.rir !== 'fail');
  if (goodAtTop && setsAtTopWeight.length < sets.length) {
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: topWeight,
      recommendedReps: `${sets.length}×${targetMax} desde la serie 1`,
      reason: `Ya llegaste bien con ${formatWeight(topWeight)}. Arrancá directo con ${formatWeight(topWeight)} en todas las series.`,
      action: 'maintain',
    };
  }

  return {
    exerciseId: exercise.id,
    recommendedWeightKg: topWeight,
    recommendedReps: `${targetMin}–${targetMax} reps`,
    reason: `Mantené ${formatWeight(topWeight)} hasta completar todas las series al tope (${targetMax} reps).`,
    action: 'maintain',
  };
}

export function detectPlateauExercises(
  exercises: Exercise[],
  sessions: Session[]
): { exercise: Exercise; sessionsCount: number; last1RM: number }[] {
  const plateaus: { exercise: Exercise; sessionsCount: number; last1RM: number }[] = [];

  for (const ex of exercises) {
    if (ex.measureType === 'time') continue;
    const hist = getExerciseHistory(ex.id, sessions);
    if (hist.length < 3) continue;

    const recent3 = hist.slice(0, 3);
    const scores = recent3.map((entry) =>
      entry.sets.reduce((m, s) => Math.max(m, estimate1RM(s.weightKg, s.reps)), 0)
    );
    // Estancado si el 1RM más reciente no supera a los 2 anteriores
    if (scores[0] > 0 && scores[0] <= scores[1] && scores[0] <= scores[2]) {
      plateaus.push({
        exercise: ex,
        sessionsCount: recent3.length,
        last1RM: scores[0],
      });
    }
  }
  return plateaus;
}

export function getSessionSetsByMuscle(
  session: Session,
  exercises: Exercise[]
): Record<MuscleGroup, number> {
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const counts: Record<MuscleGroup, number> = {
    pecho: 0,
    espalda: 0,
    hombros: 0,
    biceps: 0,
    triceps: 0,
    antebrazo: 0,
    cuadriceps: 0,
    isquios: 0,
    gluteos: 0,
    pantorrillas: 0,
    aductores: 0,
    abductores: 0,
    core: 0,
  };

  for (const block of session.blocks) {
    for (const set of block.sets) {
      const ex = exMap.get(set.exerciseId);
      if (ex) {
        counts[ex.primaryMuscle] += 1;
      }
    }
  }
  return counts;
}

export function getWeeklySetsByMuscle(
  sessions: Session[],
  exercises: Exercise[],
  daysBack = 7
): { muscle: MuscleGroup; sets: number; avgRir: number | null }[] {
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const latestTimestamp = sessions.reduce((max, s) => {
    const t = new Date(s.startTime).getTime();
    return Number.isNaN(t) ? max : Math.max(max, t);
  }, Date.now());
  const refTime = Math.max(Date.now(), latestTimestamp);
  const windowEnd = Date.now() - latestTimestamp > 7 * 86400000 ? latestTimestamp : refTime;
  const windowStart = windowEnd - daysBack * 86400000;

  const stats = new Map<MuscleGroup, { sets: number; rirSum: number; rirCount: number }>();
  (Object.keys(MUSCLE_LABELS) as MuscleGroup[]).forEach((m) =>
    stats.set(m, { sets: 0, rirSum: 0, rirCount: 0 })
  );

  for (const s of sessions) {
    const t = new Date(s.startTime).getTime();
    if (t < windowStart || t > windowEnd + 86400000) continue;
    for (const b of s.blocks) {
      for (const set of b.sets) {
        const ex = exMap.get(set.exerciseId);
        if (!ex) continue;
        const entry = stats.get(ex.primaryMuscle)!;
        entry.sets += 1;
        if (set.rir) {
          const opt = RIR_OPTIONS.find((r) => r.value === set.rir);
          if (opt) {
            entry.rirSum += opt.numericValue;
            entry.rirCount += 1;
          }
        }
      }
    }
  }

  return Array.from(stats.entries())
    .map(([muscle, v]) => ({
      muscle,
      sets: v.sets,
      avgRir: v.rirCount > 0 ? Math.round((v.rirSum / v.rirCount) * 10) / 10 : null,
    }))
    .filter((item) => item.sets > 0)
    .sort((a, b) => b.sets - a.sets);
}

export function getRoutinePlannedSetsByMuscle(
  routine: Routine,
  exercises: Exercise[]
): { muscle: MuscleGroup; sets: number }[] {
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const counts = new Map<MuscleGroup, number>();
  for (const day of routine.days) {
    for (const p of day.exercises) {
      const ex = exMap.get(p.exerciseId);
      if (!ex) continue;
      counts.set(ex.primaryMuscle, (counts.get(ex.primaryMuscle) ?? 0) + p.sets);
    }
  }
  return Array.from(counts.entries())
    .map(([muscle, sets]) => ({ muscle, sets }))
    .sort((a, b) => b.sets - a.sets);
}

export function getWeeklyWeightAverage(measurements: BodyMeasurement[]): {
  average: number | null;
  count: number;
  fastedOnly: boolean;
} {
  const sorted = [...measurements]
    .filter((m) => m.weightKg !== null)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (sorted.length === 0) return { average: null, count: 0, fastedOnly: false };

  const latestDate = new Date(sorted[0].date).getTime();
  const weekEntries = sorted.filter((m) => latestDate - new Date(m.date).getTime() <= 7 * 86400000);
  const fastedEntries = weekEntries.filter((m) => m.conditions.fasting && m.conditions.morning);
  const source = fastedEntries.length > 0 ? fastedEntries : weekEntries;

  const avg = source.reduce((acc, m) => acc + (m.weightKg ?? 0), 0) / source.length;
  return {
    average: Math.round(avg * 100) / 100,
    count: source.length,
    fastedOnly: fastedEntries.length > 0,
  };
}

export function getExerciseCriteriaWarning(
  exercise: Exercise,
  session: Session,
  allExercises: Exercise[],
  preferSplitUpperLower: boolean
): string | null {
  // 1. Aviso si mezcla tren superior e inferior cuando la preferencia es no mezclar
  if (preferSplitUpperLower && session.splitGroup !== 'full') {
    const isUpper = UPPER_MUSCLES.includes(exercise.primaryMuscle);
    const isLower = LOWER_MUSCLES.includes(exercise.primaryMuscle);
    if (session.splitGroup === 'upper' && isLower) {
      return `${exercise.name} trabaja ${MUSCLE_LABELS[exercise.primaryMuscle].toLowerCase()} (tren inferior) y hoy estás haciendo tren superior.`;
    }
    if (session.splitGroup === 'lower' && isUpper) {
      return `${exercise.name} trabaja ${MUSCLE_LABELS[exercise.primaryMuscle].toLowerCase()} (tren superior) y hoy estás haciendo tren inferior.`;
    }
  }

  // 2. Aviso si ya hiciste este ejercicio hoy
  const alreadyDone = session.blocks.some((b) =>
    b.sets.some((s) => s.exerciseId === exercise.id)
  );
  if (alreadyDone) {
    return `Ya cargaste series de ${exercise.name} en esta sesión.`;
  }

  // 3. Aviso si ya acumulaste mucho volumen para el mismo músculo en esta sesión
  const muscleCounts = getSessionSetsByMuscle(session, allExercises);
  const currentMuscleSets = muscleCounts[exercise.primaryMuscle] ?? 0;
  const limit = exercise.primaryMuscle === 'biceps' || exercise.primaryMuscle === 'triceps' ? 8 : 10;
  if (currentMuscleSets >= limit) {
    return `Ya llevás ${currentMuscleSets} series de ${MUSCLE_LABELS[exercise.primaryMuscle].toLowerCase()} hoy. Sumar otro ejercicio puede pasarse de volumen útil.`;
  }

  return null;
}

/** Escala de esfuerzo percibido (1 a 10) que se pregunta al terminar cada ejercicio. */
export const EFFORT_LABELS: Record<number, string> = {
  1: 'Muy fácil',
  2: 'Fácil',
  3: 'Liviano',
  4: 'Cómodo',
  5: 'Moderado',
  6: 'Algo duro',
  7: 'Duro',
  8: 'Muy duro',
  9: 'Casi al límite',
  10: 'Máximo',
};

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
