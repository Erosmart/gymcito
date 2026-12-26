import { APP_COPY } from '../i18n/appCopy';
import type {
  AppLanguage,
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
  SessionBlock,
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

/** Número con separador decimal según idioma (coma en español, punto en inglés). */
export function formatNumber(
  v: number | null | undefined,
  language: AppLanguage = 'es',
  digits = 1
): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const fixed = v.toFixed(digits);
  return language === 'es' ? fixed.replace('.', ',') : fixed;
}

export function formatWeight(w: number | null, language: AppLanguage = 'es'): string {
  if (w === null || Number.isNaN(w)) return '—';
  if (w === 0) return APP_COPY[language].common.bodyweight;
  // Con discos de 1,25 hay pesos con dos decimales (61,25): redondeados se leería otro peso.
  const hundredths = Math.round(w * 100);
  const digits = hundredths % 100 === 0 ? 0 : hundredths % 10 === 0 ? 1 : 2;
  return `${formatNumber(w, language, digits)} kg`;
}

export function formatDateShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[2])}/${Number(parts[1])}/${parts[0].slice(2)}`;
}

export function formatDateLong(isoDate: string, language: AppLanguage = 'es'): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString(language === 'es' ? 'es-AR' : 'en-US', {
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

const FORGOTTEN_MS = 3 * 60 * 60 * 1000;

/** Si quedó abierta y se cierra horas después, la sesión terminó con su última serie. */
export function sessionEnd(session: Session, nowIso: string): string {
  const last = session.blocks
    .flatMap((b) => b.sets.map((st) => st.timestamp))
    .reduce((max, t) => (t > max ? t : max), '');
  const forgotten = new Date(nowIso).getTime() - new Date(last).getTime() > FORGOTTEN_MS;
  return forgotten && last > session.startTime ? last : nowIso;
}

const newestFirstCache = new WeakMap<Session[], Session[]>();

/** Sesiones de la más nueva a la más vieja. Se ordenan una vez por lista: se pide por ejercicio. */
function newestFirst(sessions: Session[]): Session[] {
  let sorted = newestFirstCache.get(sessions);
  if (!sorted) {
    sorted = [...sessions].sort((a, b) => b.startTime.localeCompare(a.startTime));
    newestFirstCache.set(sessions, sorted);
  }
  return sorted;
}

const setsOf = (session: Session, exerciseId: string): LoggedSet[] =>
  session.blocks.flatMap((b) => b.sets.filter((st) => st.exerciseId === exerciseId));

export function getExerciseHistory(
  exerciseId: string,
  sessions: Session[]
): { session: Session; sets: LoggedSet[] }[] {
  const result: { session: Session; sets: LoggedSet[] }[] = [];
  for (const s of newestFirst(sessions)) {
    const sets = setsOf(s, exerciseId);
    if (sets.length > 0) {
      result.push({ session: s, sets });
    }
  }
  return result;
}

export function getLastExercisePerformance(
  exerciseId: string,
  sessions: Session[],
  excludeSessionId?: string,
  /** Qué serie alcanza para tomar esa sesión en cuenta (por defecto, cualquiera). */
  isUseful: (set: LoggedSet) => boolean = () => true
): { session: Session; sets: LoggedSet[] } | null {
  for (const session of newestFirst(sessions)) {
    if (session.id === excludeSessionId) continue;
    const sets = setsOf(session, exerciseId);
    if (sets.some(isUseful)) return { session, sets };
  }
  return null;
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

/**
 * Próximo peso con mancuernas: los juegos reales van de 2,5 en 2,5 kg (2,5 · 5 · 7,5 · 10...),
 * así que se sube un escalón de 2,5 y se redondea a ese múltiplo.
 */
export function nextDumbbellWeight(current: number): number {
  const next = Math.round((current + 2.5) / 2.5) * 2.5;
  return next > current ? next : current + 2.5;
}

/** Calificación (esfuerzo 1–10 y gusto) del bloque donde se hizo un ejercicio en una sesión. */
export function getExerciseRatingInSession(
  session: Session,
  exerciseId: string
): Pick<SessionBlock, 'effort' | 'enjoyment'> | null {
  const rated = session.blocks.filter(
    (b) =>
      b.exerciseIds.includes(exerciseId) &&
      ((b.effort !== null && b.effort !== undefined) || Boolean(b.enjoyment))
  );
  const last = rated[rated.length - 1];
  return last ? { effort: last.effort ?? null, enjoyment: last.enjoyment ?? null } : null;
}

/** Promedio de la escala de esfuerzo de los bloques calificados de una sesión (null si no hay). */
export function getSessionAverageEffort(session: Session): number | null {
  const efforts = session.blocks
    .map((b) => b.effort)
    .filter((e): e is number => typeof e === 'number' && e >= 1 && e <= 10);
  if (efforts.length === 0) return null;
  return Math.round((efforts.reduce((a, e) => a + e, 0) / efforts.length) * 10) / 10;
}

/** Meta diaria de proteína recomendada: 1,6 a 2,2 g por kg de peso corporal. */
export function computeProteinRange(weightKg: number): { min: number; max: number } {
  return { min: Math.round(weightKg * 1.6), max: Math.round(weightKg * 2.2) };
}

export function computeExerciseSuggestion(
  exercise: Exercise,
  sessions: Session[],
  excludeSessionId?: string,
  language: AppLanguage = 'es'
): ExerciseSuggestion {
  const t = APP_COPY[language].suggestion;
  const fw = (w: number | null) => formatWeight(w, language);
  // Una sesión que quedó sin el dato principal (serie "a confirmar") no sirve para sugerir:
  // sin peso anotado, una máquina terminaba recomendada con "peso corporal".
  const last = getLastExercisePerformance(exercise.id, sessions, excludeSessionId, (s) =>
    exercise.measureType === 'time'
      ? s.durationSec !== null
      : exercise.equipment === 'peso_corporal'
        ? s.reps !== null
        : s.weightKg !== null
  );
  if (!last || last.sets.length === 0) {
    const repLabel =
      exercise.measureType === 'time'
        ? `${exercise.defaultTimeSec ?? 30} s`
        : t.repRange(exercise.defaultRepMin ?? 8, exercise.defaultRepMax ?? 12);
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: null,
      recommendedReps: repLabel,
      reason: t.noHistory,
      action: 'start',
    };
  }

  const targetMax = exercise.defaultRepMax ?? 12;
  const targetMin = exercise.defaultRepMin ?? 8;
  const sets = last.sets;
  const weightedSets = sets.filter((s) => s.weightKg !== null);
  const topWeight = weightedSets.reduce((max, s) => Math.max(max, s.weightKg ?? 0), 0);
  const hadPain = sets.some((s) => s.fatigue === 'pain');

  if (exercise.measureType === 'time') {
    const maxSec = sets.reduce((m, s) => Math.max(m, s.durationSec ?? 0), 0);
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: topWeight > 0 ? topWeight : null,
      recommendedReps: hadPain
        ? `${maxSec} s`
        : `${Math.max(maxSec + 5, exercise.defaultTimeSec ?? 30)} s`,
      reason: hadPain ? t.pain : t.time(maxSec),
      action: 'maintain',
    };
  }

  if (exercise.equipment === 'peso_corporal' && topWeight === 0) {
    const maxReps = sets.reduce((m, s) => Math.max(m, s.reps ?? 0), 0);
    if (hadPain) {
      return {
        exerciseId: exercise.id,
        recommendedWeightKg: 0,
        recommendedReps: t.reps(maxReps),
        reason: t.pain,
        action: 'maintain',
      };
    }
    // El consejo de asistidas y jalón es para dominadas, no para abdominales o step.
    const needsHelp =
      exercise.primaryMuscle === 'espalda' && maxReps < Math.min(5, exercise.defaultRepMin ?? 5);
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: 0,
      recommendedReps: needsHelp ? t.bodyweightAssisted : t.reps(maxReps + 1),
      reason: needsHelp ? t.bodyweightLow(maxReps) : t.bodyweightNext(maxReps),
      action: 'maintain',
    };
  }

  const setsAtTopWeight = sets.filter((s) => s.weightKg === topWeight);
  const hadFailedTop = setsAtTopWeight.some(
    (s) => s.rir === 'fail' || (s.reps !== null && s.reps < Math.max(4, targetMin - 3))
  );

  // Incremento inteligente según equipo y peso actual.
  // Mancuernas: siempre 2,5 kg (con 1,5 kg salían pesos que no existen, ej. 7,5 → 9).
  let step = 2.5;
  if (exercise.equipment === 'mancuernas') {
    step = 2.5;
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
      recommendedReps: t.repRange(targetMin, targetMax),
      reason: t.pain,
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
      recommendedReps: t.allSetsAt(targetMax),
      reason: t.failedTop(fw(topWeight), fw(safeWeight)),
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

  const nextWeight =
    exercise.equipment === 'mancuernas'
      ? nextDumbbellWeight(topWeight)
      : Math.round((topWeight + step) * 2) / 2;

  if (allHitTarget) {
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: nextWeight,
      recommendedReps: t.repRange(targetMin, targetMax),
      reason: t.allHitTarget(sets.length, targetMax, fw(topWeight)),
      action: 'increase',
    };
  }

  // Escala de esfuerzo: si el bloque se sintió liviano (5 o menos) y se completaron todas las
  // repeticiones planificadas, subir aunque no se haya llegado al tope del rango.
  const lastRating = getExerciseRatingInSession(last.session, exercise.id);
  const lastEffort = lastRating?.effort ?? null;
  const allRepsDone =
    sets.length >= 2 &&
    topWeight > 0 &&
    sets.every(
      (s) => s.reps !== null && s.reps >= targetMin && s.rir !== 'fail' && !s.toConfirm
    );
  if (lastEffort !== null && lastEffort <= 5 && allRepsDone) {
    return {
      exerciseId: exercise.id,
      recommendedWeightKg: nextWeight,
      recommendedReps: t.repRange(targetMin, targetMax),
      reason: t.lowEffort(lastEffort, fw(topWeight)),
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
      recommendedReps: t.ladderReps(sets.length, targetMax),
      reason: t.ladder(fw(topWeight)),
      action: 'maintain',
    };
  }

  return {
    exerciseId: exercise.id,
    recommendedWeightKg: topWeight,
    recommendedReps: t.repRange(targetMin, targetMax),
    reason: t.maintain(fw(topWeight), targetMax),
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
            entry.rirSum += Math.max(0, opt.numericValue); // fallo = 0 en reserva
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
  // 7 días contando el último: con "<=" entraba también el mismo día de la semana anterior.
  const weekEntries = sorted.filter((m) => latestDate - new Date(m.date).getTime() < 7 * 86400000);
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
  preferSplitUpperLower: boolean,
  language: AppLanguage = 'es'
): string | null {
  const t = APP_COPY[language].suggestion;
  const muscleName = APP_COPY[language].muscles[exercise.primaryMuscle].toLowerCase();
  // 1. Aviso si mezcla tren superior e inferior cuando la preferencia es no mezclar
  if (preferSplitUpperLower && session.splitGroup !== 'full') {
    const isUpper = UPPER_MUSCLES.includes(exercise.primaryMuscle);
    const isLower = LOWER_MUSCLES.includes(exercise.primaryMuscle);
    if (session.splitGroup === 'upper' && isLower) {
      return t.warnLowerOnUpperDay(exercise.name, muscleName);
    }
    if (session.splitGroup === 'lower' && isUpper) {
      return t.warnUpperOnLowerDay(exercise.name, muscleName);
    }
  }

  // 2. Aviso si ya hiciste este ejercicio hoy
  const alreadyDone = session.blocks.some((b) =>
    b.sets.some((s) => s.exerciseId === exercise.id)
  );
  if (alreadyDone) {
    return t.warnAlreadyDone(exercise.name);
  }

  // 3. Aviso si ya acumulaste mucho volumen para el mismo músculo en esta sesión
  const muscleCounts = getSessionSetsByMuscle(session, allExercises);
  const currentMuscleSets = muscleCounts[exercise.primaryMuscle] ?? 0;
  const limit = exercise.primaryMuscle === 'biceps' || exercise.primaryMuscle === 'triceps' ? 8 : 10;
  if (currentMuscleSets >= limit) {
    return t.warnHighVolume(currentMuscleSets, muscleName);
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
